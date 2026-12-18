import base64
import json
import unittest
from unittest.mock import patch

import server


class FakeResponse:
    def __init__(self, data: bytes):
        self.data = data

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False

    def read(self):
        return self.data


class ElevenLabsTests(unittest.TestCase):
    def test_synthesis_forwards_key_and_decodes_audio(self):
        audio = b"fake-mp3-data"
        response = json.dumps({
            "audio_base64": base64.b64encode(audio).decode("ascii"),
        }).encode("utf-8")

        with patch("server.urllib.request.urlopen", return_value=FakeResponse(response)) as urlopen:
            result = server.run_elevenlabs("Hello there.", "voice_123", "test-api-key")

        request = urlopen.call_args.args[0]
        self.assertEqual(result, audio)
        self.assertEqual(request.get_header("Xi-api-key"), "test-api-key")
        self.assertIn("/text-to-speech/voice_123/with-timestamps", request.full_url)

    def test_elevenlabs_requires_a_key(self):
        with self.assertRaises(server.ValidationError):
            server.synthesize({
                "text": "Hello there.",
                "voice": "voice_123",
                "provider": "elevenlabs",
            })

    def test_cache_is_separate_for_each_user_key(self):
        first = server.cache_key("Hello.", "voice_123", 0, 0, "elevenlabs", "first-key")
        second = server.cache_key("Hello.", "voice_123", 0, 0, "elevenlabs", "second-key")

        self.assertNotEqual(first, second)


if __name__ == "__main__":
    unittest.main()
