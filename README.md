# Voice Agent — English Text-to-Speech Studio

A polished, local voice studio that turns anything you type into natural English speech. Use Microsoft Edge TTS without a key, or enter your own ElevenLabs API key in Settings. Pick a voice, follow along with a live transcript, and download your take as an MP3.

![Voice Agent](public/favicon.svg)

## Quick start

**Windows:** double-click **`start.bat`**.

The first run creates a local `.venv`, installs `edge-tts`, starts the server and opens `http://localhost:8765` in your browser. Later runs skip straight to launching.

**Terminal (any OS):**

```bash
cd voice-agent
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # Windows
# .venv/bin/python -m pip install -r requirements.txt     # macOS / Linux
.venv/Scripts/python server.py                             # Windows
# .venv/bin/python server.py                               # macOS / Linux
```

Or run `./start.sh` on macOS/Linux.

Requirements: Python 3.10+, a modern browser (Chrome or Edge recommended) and an internet connection for new neural takes.

## What it does

- **Text to voice, English** — up to 3,000 characters per take.
- **Text normalization preview** — flags common numbers, symbols, abbreviations and mixed-script words with optional spoken replacements. Suggestions are editable, never applied automatically, and the studio remains English-only.
- **15 neural voices** across American, British, Australian, Canadian, Irish, Indian and New Zealand English, with female and male options.
- **Delivery controls** — four presets (Natural, Storyteller, Bright, Calm) plus fine Pace (0.5×–1.5×) and Pitch (−15 to +15 Hz) sliders.
- **Studio player** — a live waveform shaped by the actual audio, click/drag seeking, ±5 second skips, play/pause/stop, and a word-by-word transcript you can click to jump around.
- **MP3 download** — save any studio take to your computer.
- **Recent takes** — the last 10 voices you generate are kept for quick replay.
- **Writing voice skill** — fill in a reusable guide to your own writing voice, autosaved in the browser, then copy it or download it as `SKILL.md` for any AI assistant.
- **Autosave** — your draft, selected voice, delivery settings and writing-voice skill survive a refresh.
- **Settings** — choose system, light or dark theme, reduce motion, or switch to ElevenLabs with your own API key and voice.
- **Bring your own key** — the key is held only in the current page's memory, sent to the local server for provider requests, and never written to browser storage or project files. Reloading clears it.
- **Browser fallback** — if the neural studio is unreachable, Voice Agent switches to your browser's built-in English speech engine automatically (playback and highlighting still work; MP3 downloads need studio mode).

## Using it

1. Type or paste a script. Use a **Quick start** chip if you want an instant example.
2. Pick a voice and, optionally, a delivery preset or slider tweak.
3. Click **Generate voice** (or press `Ctrl`/`Cmd` + `Enter`). The take starts playing as soon as it is ready.
4. Click any word in the transcript to jump there, drag along the waveform to seek, and hit **Download MP3** to keep the audio.

Click **Writing voice** in the top bar to open your writing-voice skill. Type your name to label the profile, then replace the bracketed prompts with your own rules, examples and channel notes. The document saves automatically; **Copy** puts the whole Markdown on your clipboard and **Download SKILL.md** saves it as a file. **Reset to template** (click twice) starts over from the bundled template.

Keyboard shortcuts:

| Action | Shortcut |
| --- | --- |
| Generate voice | `Ctrl`/`Cmd` + `Enter` |
| Play or pause (when focus is not in a field) | `Space` |
| Seek on the waveform | `←` / `→`, `Home`, `End` |

## How it works

- `server.py` is a small Python standard-library HTTP server. It serves the app from `public/` and exposes:
  - `GET /api/health`
  - `POST /api/synthesize` — `{ "text", "voice", "rate", "pitch", "provider" }`; ElevenLabs keys are sent in the `X-Provider-API-Key` header.
  - `GET /api/elevenlabs/voices` — loads the voices for the key in the `X-Provider-API-Key` header.
  - `GET /api/audio/<id>` — MP3 bytes (`/api/audio/<id>.mp3` works too)
- `edge-tts` streams audio and word boundaries from Microsoft's neural TTS service. ElevenLabs speech uses the API key entered by the current user; Google AI Studio, Hugging Face and OpenAI speech adapters are not connected yet.
- Generated MP3s and timing metadata are cached in `.cache/` (the 120 newest clips are kept), so replaying the same text, voice and settings is instant.
- Recent takes, the draft, settings and writing-voice skill live only in your browser's local storage. The bundled starting template is `public/skill-template.js`.

## Good to know

- **Internet:** new studio takes need an internet connection. The script is sent to the selected speech provider. With ElevenLabs, the entered key is forwarded by the local server and is not stored or logged by the app.
- **Cache:** `.cache/` is local and safe to delete at any time. If a recent take's audio was pruned, clicking it re-synthesizes it automatically when the studio is online.
- **Port in use:** the server tries the next few ports automatically. You can also pick one explicitly: `.venv\Scripts\python.exe server.py --port 9000`.
- **Browser fallback notice:** if the top-right pill says **Browser voice mode**, either the server is not running (for example, you opened `index.html` directly instead of using `start.bat`) or the neural service is unreachable. Start the server with `start.bat` to get neural voices and MP3 downloads.
- **No audio heard?** Check the system volume/output device, then press the black play button. Some browsers block autoplay after async work; pressing play always works.
- **Theme:** the interface wears a retro 1980s desktop skin — black, white and grey only, chunky 3px borders, solid offset shadows and the Baloo 2 typeface. The menu bar jumps to Studio, Voices, Delivery and Library; the overlapping "Notes from the studio" windows can be clicked to bring them to the front.

## Project layout

```
voice-agent/
├─ server.py          # local API + static file server
├─ public/
│  ├─ index.html      # app shell (retro desktop layout)
│  ├─ styles.css      # retro 1980s black/white/grey design system
│  ├─ app.js          # voice UI, player, waveform, fallback
│  ├─ retro.js        # menu highlight, notes desktop, quick links
│  ├─ assets/
│  │  └─ cat-typing.svg # hero cartoon
│  ├─ skill-template.js # starting writing-voice skill template
│  └─ favicon.svg
├─ requirements.txt   # edge-tts
├─ start.bat          # Windows one-click launcher
├─ start.sh           # macOS / Linux launcher
└─ README.md
```
