#!/usr/bin/env python3
"""Voice Agent - a small local server that turns English text into neural speech.

Run it with:  python server.py
It serves the web app from ./public and exposes a tiny JSON API:

    GET  /api/health
    GET  /api/elevenlabs/voices (X-Provider-API-Key header)
    POST /api/synthesize   { text, voice, rate, pitch, provider }
         ElevenLabs keys are passed in the X-Provider-API-Key header.
    GET  /api/audio/<id>          (also works as /api/audio/<id>.mp3)
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import binascii
import hashlib
import json
import mimetypes
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT / "public"
CACHE_DIR = ROOT / ".cache"

MAX_TEXT_LENGTH = 3000
MAX_BODY_BYTES = 64 * 1024
MAX_RATE = 100
MIN_RATE = -50
MAX_PITCH = 25
MIN_PITCH = -25
CACHE_LIMIT = 120
SYNTH_VERSION = "v2"

# Keep this list in sync with VOICE_CATALOG in public/app.js.
ALLOWED_VOICES = {
    "en-US-AvaNeural",
    "en-US-AndrewNeural",
    "en-US-EmmaNeural",
    "en-US-BrianNeural",
    "en-US-AriaNeural",
    "en-US-GuyNeural",
    "en-GB-HollieNeural",
    "en-GB-OliverNeural",
    "en-AU-NatashaNeural",
    "en-AU-WilliamMultilingualNeural",
    "en-CA-ClaraNeural",
    "en-CA-LiamNeural",
    "en-IE-EmilyNeural",
    "en-IN-NeerjaExpressiveNeural",
    "en-NZ-MollyNeural",
}

# Be polite to the speech service: at most a few synth jobs at once.
SYNTH_GATE = threading.BoundedSemaphore(3)

try:
    import edge_tts
except ImportError:  # pragma: no cover - handled for first-run friendliness
    edge_tts = None


class ValidationError(Exception):
    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.message = message
        self.status = status


# ---------------------------------------------------------------------------
# Text + timing helpers
# ---------------------------------------------------------------------------

def clean_text(raw: str) -> str:
    """Normalise line endings and strip control characters edge-tts dislikes."""
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _match_key(value: str) -> str:
    return re.sub(r"[^\w$%]+", "", value.lower())


def align_words(boundaries: list[dict], original_text: str) -> list[dict]:
    """Map edge-tts word boundaries back onto the user's own text.

    The speech service returns raw spoken tokens ("world", "p.m."). Matching
    them against the original script lets the live transcript keep the
    writer's capitalisation and punctuation ("world!", "p.m.").
    """
    chunks = original_text.split()
    words: list[dict] = []
    cursor = 0

    for boundary in boundaries:
        token = " ".join(str(boundary.get("text", "")).split())
        if not token:
            continue

        needle = _match_key(token)
        display = None
        max_span = min(4, len(chunks) - cursor)
        for span in range(1, max_span + 1):
            candidate = " ".join(chunks[cursor:cursor + span])
            haystack = _match_key(candidate)
            if needle and haystack and (needle in haystack or haystack in needle):
                display = candidate
                cursor += span
                break

        start_ms = int(round(int(boundary.get("offset", 0)) / 10_000))
        end_ms = int(round((int(boundary.get("offset", 0)) + int(boundary.get("duration", 0))) / 10_000))
        words.append({
            "t": display if display is not None else token,
            "s": max(0, start_ms),
            "e": max(start_ms, end_ms),
        })

    return words


def estimate_words(original_text: str, duration_ms: int) -> list[dict]:
    """Fallback timing when a voice returns no word boundaries."""
    tokens = original_text.split()
    if not tokens or duration_ms <= 0:
        return []
    step = duration_ms / len(tokens)
    return [
        {"t": token, "s": int(i * step), "e": int((i + 1) * step)}
        for i, token in enumerate(tokens)
    ]


def mp3_duration_ms(data: bytes) -> int | None:
    """Estimate duration of an MPEG Layer III file by walking its frames.

    Edge TTS returns CBR MP3 frames, so counting frames is accurate and keeps
    the app free of external audio tools such as ffprobe.
    """
    bitrate_tables = {
        1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
        2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
    }
    sample_rate_tables = {
        3: [44100, 48000, 32000],   # MPEG 1
        2: [22050, 24000, 16000],   # MPEG 2
        0: [11025, 12000, 8000],    # MPEG 2.5
    }

    start = 0
    if data[:3] == b"ID3" and len(data) > 10:
        size = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        start = min(len(data), 10 + size)

    i = start
    n = len(data)
    total_samples = 0
    sample_rate = 0
    frames = 0

    while i + 4 <= n:
        if data[i] != 0xFF or (data[i + 1] & 0xE0) != 0xE0:
            i += 1
            continue

        b1, b2 = data[i + 1], data[i + 2]
        version = (b1 >> 3) & 0x03
        layer = (b1 >> 1) & 0x03  # 01 == Layer III
        bitrate_index = (b2 >> 4) & 0x0F
        rate_index = (b2 >> 2) & 0x03
        padding = (b2 >> 1) & 0x01

        if version == 1 or layer != 1 or bitrate_index in (0, 15) or rate_index == 3:
            i += 1
            continue

        bitrate = bitrate_tables[1 if version == 3 else 2][bitrate_index] * 1000
        sr = sample_rate_tables[version][rate_index]
        samples_per_frame = 1152 if version == 3 else 576
        frame_size = (samples_per_frame // 8) * bitrate // sr + padding

        if frame_size < 24 or i + frame_size > n:
            break

        total_samples += samples_per_frame
        sample_rate = sr
        frames += 1
        i += frame_size

    if frames == 0 or sample_rate == 0:
        return None
    return int(round(total_samples / sample_rate * 1000))


# ---------------------------------------------------------------------------
# Synthesis + cache
# ---------------------------------------------------------------------------

async def _stream_speech(text: str, voice: str, rate: int, pitch: int):
    communicate = edge_tts.Communicate(
        text,
        voice,
        rate=f"{rate:+d}%",
        pitch=f"{pitch:+d}Hz",
        boundary="WordBoundary",
    )
    audio = bytearray()
    boundaries: list[dict] = []

    async for chunk in communicate.stream():
        kind = chunk.get("type")
        if kind == "audio":
            audio.extend(chunk["data"])
        elif kind == "WordBoundary":
            boundaries.append({
                "text": chunk.get("text", ""),
                "offset": chunk.get("offset", 0),
                "duration": chunk.get("duration", 0),
            })

    if not audio:
        raise RuntimeError("The speech service returned no audio.")
    return bytes(audio), boundaries


def run_synthesis(text: str, voice: str, rate: int, pitch: int):
    """Run edge-tts and retry once on a transient network hiccup."""
    last_error: Exception | None = None
    for attempt in range(2):
        try:
            return asyncio.run(_stream_speech(text, voice, rate, pitch))
        except Exception as exc:  # noqa: BLE001 - surfaced to the client cleanly
            last_error = exc
            if attempt == 0:
                time.sleep(0.4)
    raise last_error  # type: ignore[misc]


def _provider_response(request: urllib.request.Request, timeout: int = 60) -> dict:
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            data = response.read()
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            raise ValidationError("ElevenLabs rejected the API key. Check that it is valid and enabled.", status=401) from exc
        if exc.code == 429:
            raise ValidationError("ElevenLabs rate limit reached. Wait a moment and try again.", status=429) from exc
        if exc.code in (400, 404):
            raise ValidationError("ElevenLabs rejected the voice or request. Check the voice ID and try again.", status=422) from exc
        raise ValidationError("ElevenLabs could not complete the request. Try again later.", status=502) from exc
    except (TimeoutError, urllib.error.URLError) as exc:
        raise ValidationError("ElevenLabs could not be reached. Check your internet connection and try again.", status=502) from exc

    try:
        result = json.loads(data)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValidationError("ElevenLabs returned an invalid response.", status=502) from exc
    if not isinstance(result, dict):
        raise ValidationError("ElevenLabs returned an invalid response.", status=502)
    return result


def list_elevenlabs_voices(api_key: str) -> list[dict]:
    request = urllib.request.Request(
        "https://api.elevenlabs.io/v1/voices",
        headers={"xi-api-key": api_key, "Accept": "application/json"},
    )
    result = _provider_response(request, timeout=20)
    voices = result.get("voices")
    if not isinstance(voices, list):
        raise ValidationError("ElevenLabs returned an invalid voice list.", status=502)
    return [
        {"id": voice["voice_id"], "name": voice["name"]}
        for voice in voices
        if isinstance(voice, dict)
        and isinstance(voice.get("voice_id"), str)
        and isinstance(voice.get("name"), str)
    ]


def run_elevenlabs(text: str, voice: str, api_key: str) -> bytes:
    voice_id = urllib.parse.quote(voice, safe="")
    request = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps?output_format=mp3_44100_128",
        data=json.dumps({
            "text": text,
            "model_id": "eleven_multilingual_v2",
            "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
        }).encode("utf-8"),
        headers={
            "xi-api-key": api_key,
            "Accept": "application/json",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    result = _provider_response(request)
    audio_base64 = result.get("audio_base64")
    if not isinstance(audio_base64, str):
        raise ValidationError("ElevenLabs returned no audio.", status=502)
    try:
        audio = base64.b64decode(audio_base64, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValidationError("ElevenLabs returned invalid audio.", status=502) from exc
    if not audio:
        raise ValidationError("ElevenLabs returned no audio.", status=502)
    return audio


def cache_key(text: str, voice: str, rate: int, pitch: int, provider: str, api_key: str = "") -> str:
    key_fingerprint = hashlib.sha256(api_key.encode("utf-8")).hexdigest() if api_key else ""
    payload = f"{SYNTH_VERSION}|{provider}|{key_fingerprint}|{voice}|{rate}|{pitch}|{text}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()[:24]


def read_cached(key: str) -> dict | None:
    mp3_path = CACHE_DIR / f"{key}.mp3"
    meta_path = CACHE_DIR / f"{key}.json"
    if not (mp3_path.is_file() and meta_path.is_file()):
        return None
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if not isinstance(meta, dict) or not isinstance(meta.get("words"), list):
            return None
        return meta
    except (OSError, ValueError):
        return None


def prune_cache(limit: int = CACHE_LIMIT) -> None:
    """Keep the cached MP3 collection small; the most recent takes survive."""
    try:
        mp3s = sorted(CACHE_DIR.glob("*.mp3"), key=lambda p: p.stat().st_mtime, reverse=True)
    except OSError:
        return
    keep = {p.stem for p in mp3s[:limit]}
    for path in CACHE_DIR.iterdir():
        if path.suffix in (".mp3", ".json") and path.stem not in keep:
            try:
                path.unlink()
            except OSError:
                pass


def synthesize(payload: dict, api_key: str = "") -> dict:
    text = clean_text(str(payload.get("text", "")))
    if not text:
        raise ValidationError("Write a little something first, then generate your voice.")
    if not re.search(r"[A-Za-z0-9]", text):
        raise ValidationError("Add a few words - punctuation alone can't be read aloud.")
    if len(text) > MAX_TEXT_LENGTH:
        raise ValidationError(
            f"That script is {len(text):,} characters. The limit is {MAX_TEXT_LENGTH:,} - trim it down and try again."
        )

    provider = str(payload.get("provider", "edge")).strip().lower()
    if provider not in {"edge", "elevenlabs"}:
        raise ValidationError("Choose a supported speech provider.")

    voice = str(payload.get("voice", "")).strip()
    if provider == "edge" and voice not in ALLOWED_VOICES:
        raise ValidationError("That voice isn't in the English studio. Pick one from the voice panel.")
    if provider == "elevenlabs":
        if not api_key or len(api_key) > 512 or any(ord(char) < 33 for char in api_key):
            raise ValidationError("Enter your ElevenLabs API key in Settings → API Keys.")
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", voice):
            raise ValidationError("Load your ElevenLabs voices and select one before generating.")

    def int_field(name: str, default: int, low: int, high: int, label: str) -> int:
        value = payload.get(name, default)
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            try:
                value = float(value)
            except (TypeError, ValueError):
                raise ValidationError(f"{label} must be a number.") from None
        try:
            number = int(round(float(value)))
        except (TypeError, ValueError, OverflowError):
            raise ValidationError(f"{label} must be a number.") from None
        if number < low or number > high:
            raise ValidationError(f"{label} must stay between {low} and {high}.")
        return number

    rate = int_field("rate", 0, MIN_RATE, MAX_RATE, "Pace")
    pitch = int_field("pitch", 0, MIN_PITCH, MAX_PITCH, "Pitch")

    key = cache_key(text, voice, rate, pitch, provider, api_key)
    cached = read_cached(key)
    if cached is not None:
        return {**cached, "audioUrl": f"/api/audio/{key}", "cached": True}

    if provider == "edge" and edge_tts is None:
        raise ValidationError(
            "The edge-tts package is missing. Run: pip install -r requirements.txt",
            status=503,
        )

    if not SYNTH_GATE.acquire(timeout=100):
        raise ValidationError("The studio is busy right now. Give it a moment and try again.", status=503)

    try:
        # Another request may have completed while we waited for the gate.
        cached = read_cached(key)
        if cached is not None:
            return {**cached, "audioUrl": f"/api/audio/{key}", "cached": True}

        try:
            if provider == "elevenlabs":
                audio, boundaries = run_elevenlabs(text, voice, api_key), []
            else:
                audio, boundaries = run_synthesis(text, voice, rate, pitch)
        except ValidationError:
            raise
        except Exception as exc:  # noqa: BLE001
            print(f"[voice-agent] synthesis failed: {exc!r}", file=sys.stderr, flush=True)
            detail = f"{type(exc).__name__} {exc}".lower()
            if "noaudio" in detail or "no audio" in detail:
                raise ValidationError(
                    "The voice couldn't read that text aloud. Try adding a few words or rephrasing it.",
                    status=422,
                ) from exc
            raise ValidationError(
                "The neural voice service couldn't be reached. Check your internet connection and try again.",
                status=502,
            ) from exc

        words = align_words(boundaries, text)
        duration_ms = mp3_duration_ms(audio) or 0
        if duration_ms <= 0:
            duration_ms = (max((w["e"] for w in words), default=0) + 300) or 1000
        if not words:
            words = estimate_words(text, duration_ms)

        meta = {
            "id": key,
            "voice": voice,
            "provider": provider,
            "rate": rate,
            "pitch": pitch,
            "durationMs": duration_ms,
            "words": words,
            "createdAt": int(time.time() * 1000),
        }

        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        mp3_tmp = CACHE_DIR / f"{key}.{os.getpid()}.{threading.get_ident()}.mp3.tmp"
        meta_tmp = CACHE_DIR / f"{key}.{os.getpid()}.{threading.get_ident()}.json.tmp"
        mp3_path = CACHE_DIR / f"{key}.mp3"
        meta_path = CACHE_DIR / f"{key}.json"
        try:
            mp3_tmp.write_bytes(audio)
            meta_tmp.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
            os.replace(mp3_tmp, mp3_path)
            os.replace(meta_tmp, meta_path)
        finally:
            for leftover in (mp3_tmp, meta_tmp):
                try:
                    leftover.unlink()
                except OSError:
                    pass
        prune_cache()

        return {**meta, "audioUrl": f"/api/audio/{key}", "cached": False}
    finally:
        SYNTH_GATE.release()


# ---------------------------------------------------------------------------
# HTTP layer
# ---------------------------------------------------------------------------

STATIC_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}

AUDIO_NAME_RE = re.compile(r"^[a-f0-9]{24}(?:\.mp3)?$")


class VoiceAgentHandler(BaseHTTPRequestHandler):
    server_version = "VoiceAgent/1.0"
    protocol_version = "HTTP/1.1"

    # -- logging ----------------------------------------------------------
    def log_message(self, fmt: str, *args) -> None:  # noqa: A003
        # Keep the console calm and readable: only record API + errors.
        if self.path.startswith("/api/") or (args and str(args[1]).startswith(("4", "5"))):
            print(f"[voice-agent] {self.address_string()} {fmt % args}", flush=True)

    # -- response helpers -------------------------------------------------
    def _common_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._common_headers()
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def _send_bytes(
        self,
        status: int,
        body: bytes,
        content_type: str,
        *,
        cache_control: str = "no-cache",
        extra_headers: dict[str, str] | None = None,
        head_only: bool = False,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache_control)
        self._common_headers()
        for name, value in (extra_headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        if not head_only and self.command != "HEAD":
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def _serve_audio(self, name: str) -> None:
        if not AUDIO_NAME_RE.match(name):
            self._send_json(404, {"error": "Audio not found."})
            return

        path = CACHE_DIR / f"{name[:24]}.mp3"
        if not path.is_file():
            self._send_json(404, {"error": "That audio clip is no longer in the studio cache."})
            return

        try:
            data = path.read_bytes()
        except OSError:
            self._send_json(500, {"error": "Could not read the audio file."})
            return

        total = len(data)
        start, end = 0, total - 1
        status = 200
        range_header = self.headers.get("Range")
        if range_header and range_header.startswith("bytes="):
            spec = range_header[6:].split(",", 1)[0].strip()
            try:
                if spec.startswith("-"):
                    length = int(spec[1:])
                    if length > 0:
                        start, end = max(0, total - length), total - 1
                else:
                    first, _, last = spec.partition("-")
                    start = int(first)
                    end = int(last) if last else total - 1
                if start < 0 or start >= total or end < start:
                    raise ValueError
                end = min(end, total - 1)
                status = 206
            except ValueError:
                self._send_bytes(
                    416,
                    b"",
                    "audio/mpeg",
                    extra_headers={"Content-Range": f"bytes */{total}"},
                    head_only=True,
                )
                return

        body = data[start:end + 1]
        extra = {"Accept-Ranges": "bytes"}
        if status == 206:
            extra["Content-Range"] = f"bytes {start}-{end}/{total}"
        self._send_bytes(status, body, "audio/mpeg", cache_control="private, max-age=86400", extra_headers=extra)

    def _serve_static(self, raw_path: str) -> None:
        rel = unquote(raw_path).lstrip("/")
        if rel == "":
            rel = "index.html"
        try:
            candidate = (PUBLIC_DIR / rel).resolve()
            candidate.relative_to(PUBLIC_DIR.resolve())
        except (ValueError, OSError):
            self._send_json(403, {"error": "Forbidden."})
            return

        if not candidate.is_file():
            if not Path(rel).suffix:
                # Friendly single-page-style fallback for unknown app routes.
                candidate = PUBLIC_DIR / "index.html"
                if not candidate.is_file():
                    self._send_json(404, {"error": "Not found."})
                    return
            else:
                self._send_json(404, {"error": "Not found."})
                return

        content_type = STATIC_TYPES.get(candidate.suffix.lower()) or mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        try:
            data = candidate.read_bytes()
        except OSError:
            self._send_json(500, {"error": "Could not read file."})
            return
        self._send_bytes(200, data, content_type, cache_control="no-cache")

    # -- routes -----------------------------------------------------------
    def do_OPTIONS(self) -> None:  # noqa: N802
        self._send_bytes(204, b"", "text/plain", head_only=True)

    def do_HEAD(self) -> None:  # noqa: N802
        self.do_GET()

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path

        if path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "engine": "edge-tts",
                "voices": len(ALLOWED_VOICES),
                "edgeTtsAvailable": edge_tts is not None,
                "apiProviders": ["elevenlabs"],
            })
            return

        if path == "/api/elevenlabs/voices":
            api_key = (self.headers.get("X-Provider-API-Key") or "").strip()
            if not api_key or len(api_key) > 512 or any(ord(char) < 33 for char in api_key):
                self._send_json(422, {"error": "Enter a valid ElevenLabs API key first."})
                return
            try:
                voices = list_elevenlabs_voices(api_key)
            except ValidationError as exc:
                self._send_json(exc.status, {"error": exc.message})
                return
            except Exception as exc:  # noqa: BLE001
                print(f"[voice-agent] ElevenLabs voice lookup failed ({type(exc).__name__})", file=sys.stderr, flush=True)
                self._send_json(502, {"error": "Could not load ElevenLabs voices. Try again later."})
                return
            self._send_json(200, {"voices": voices})
            return

        if path.startswith("/api/audio/"):
            self._serve_audio(path[len("/api/audio/"):])
            return

        if path.startswith("/api/"):
            self._send_json(404, {"error": "Unknown API route."})
            return

        if path == "/favicon.ico":
            self._send_bytes(204, b"", "image/x-icon")
            return

        self._serve_static(path)

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path != "/api/synthesize":
            self._send_json(404, {"error": "Unknown API route."})
            return

        content_type = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
        if content_type != "application/json":
            self._send_json(415, {"error": "Send JSON with Content-Type: application/json."})
            return

        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = -1
        if length <= 0:
            self._send_json(400, {"error": "The request body was empty."})
            return
        if length > MAX_BODY_BYTES:
            self._send_json(413, {"error": "That script is too large. Keep it under 3,000 characters."})
            return

        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(400, {"error": "The request body wasn't valid JSON."})
            return
        if not isinstance(payload, dict):
            self._send_json(400, {"error": "Expected a JSON object."})
            return

        started = time.perf_counter()
        try:
            api_key = (self.headers.get("X-Provider-API-Key") or "").strip()
            result = synthesize(payload, api_key)
        except ValidationError as exc:
            self._send_json(exc.status, {"error": exc.message})
            return
        except Exception as exc:  # noqa: BLE001
            print(f"[voice-agent] unexpected error: {exc!r}", file=sys.stderr, flush=True)
            self._send_json(500, {"error": "Something went wrong in the studio. Please try again."})
            return

        elapsed_ms = int((time.perf_counter() - started) * 1000)
        print(
            f"[voice-agent] {'cache hit' if result.get('cached') else 'synthesized'} "
            f"{result['id']} in {elapsed_ms} ms",
            flush=True,
        )
        self._send_json(200, result)

class handler(VoiceAgentHandler):
    pass


class VoiceAgentServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address) -> None:
        # Browsers routinely drop idle keep-alive sockets; that is not a server error.
        exc = sys.exc_info()[1]
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError, TimeoutError)):
            return
        super().handle_error(request, client_address)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(description="Voice Agent - English text-to-speech studio")
    parser.add_argument("--host", default="127.0.0.1", help="Interface to bind (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=int(os.environ.get("VOICE_AGENT_PORT", "8765")),
                        help="Port to use (default: 8765)")
    parser.add_argument("--no-open", action="store_true", help="Don't open the browser automatically")
    args = parser.parse_args()

    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    prune_cache()

    preferred = args.port
    candidates = [0] if preferred == 0 else list(range(preferred, preferred + 12))
    server: VoiceAgentServer | None = None
    last_error: OSError | None = None
    for port in candidates:
        try:
            server = VoiceAgentServer((args.host, port), VoiceAgentHandler)
            break
        except OSError as exc:
            last_error = exc
            continue

    if server is None:
        print(f"[voice-agent] Could not bind a port near {preferred}: {last_error}", file=sys.stderr)
        print("[voice-agent] Try: python server.py --port 9000", file=sys.stderr)
        return 1

    actual_port = server.server_address[1]
    display_host = "localhost" if args.host in ("127.0.0.1", "0.0.0.0", "::1") else args.host
    url = f"http://{display_host}:{actual_port}"

    print()
    print("  VOICE AGENT  /  English text-to-speech studio")
    print("  --------------------------------------------")
    print(f"  Open in your browser:  {url}")
    print("  Press Ctrl+C to stop the studio.")
    if edge_tts is None:
        print()
        print("  ! edge-tts is not installed, so neural voices are unavailable.")
        print("    Run:  python -m pip install -r requirements.txt")
    print()

    if not args.no_open and not os.environ.get("VOICE_AGENT_NO_OPEN"):
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[voice-agent] Closing the studio. Goodbye!")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
