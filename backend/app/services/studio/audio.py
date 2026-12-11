import asyncio
import io
import math
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile
from typing import Any
import wave

from app.config import get_settings


def _synthesize_tone_wav(turns: list[dict[str, Any]]) -> bytes:
    """
    Generate a clean valid PCM WAV buffer proportional to script turns
    as an offline fallback when TTS API keys or local Piper/Kokoro aren't installed.
    """
    sample_rate = 16000
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for idx, turn in enumerate(turns[:12]):
            # Distinct gentle pitch for Speaker A vs Speaker B
            freq = 330.0 if turn.get("speaker") == "A" else 440.0
            dur_s = min(0.6, max(0.2, len(str(turn.get("text", ""))) / 250.0))
            total_samples = int(sample_rate * dur_s)
            for n in range(total_samples):
                env = math.sin(math.pi * n / max(total_samples - 1, 1))
                val = int(4500 * env * math.sin(2.0 * math.pi * freq * n / sample_rate))
                frames.extend(struct.pack("<h", val))
            # Short 80ms silence gap between turns
            frames.extend(b"\x00\x00" * int(sample_rate * 0.08))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


async def _synthesize_gemini_tts(turns: list[dict[str, Any]]) -> bytes | None:
    """Attempt Gemini TTS synthesis if GEMINI_API_KEY and TTS_MODEL are configured."""
    settings = get_settings()
    if not settings.gemini_api_key or not settings.tts_model:
        return None
    try:
        from google import genai
        from google.genai import types

        script_text = "\n".join(f"Speaker {t['speaker']}: {t['text']}" for t in turns)
        client = genai.Client(api_key=settings.gemini_api_key)

        def _call() -> bytes | None:
            resp = client.models.generate_content(
                model=settings.tts_model,
                contents=f"Read this two-speaker study dialogue naturally:\n\n{script_text}",
                config=types.GenerateContentConfig(response_modalities=["AUDIO"]),
            )
            for cand in resp.candidates or []:
                for part in (cand.content.parts if cand.content else []):
                    if getattr(part, "inline_data", None) and part.inline_data.data:
                        return bytes(part.inline_data.data)
            return None

        return await asyncio.to_thread(_call)
    except Exception:
        return None


def _transcode_to_mp3_with_ffmpeg(wav_bytes: bytes) -> tuple[bytes, str]:
    """Transcode WAV to MP3 via ffmpeg if available; otherwise return WAV cleanly."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return wav_bytes, "wav"

    with tempfile.TemporaryDirectory() as tmpdir:
        in_path = Path(tmpdir) / "input.wav"
        out_path = Path(tmpdir) / "output.mp3"
        in_path.write_bytes(wav_bytes)
        proc = subprocess.run(
            [ffmpeg, "-y", "-i", str(in_path), "-codec:a", "libmp3lame", "-qscale:a", "4", str(out_path)],
            capture_output=True,
            timeout=60,
        )
        if proc.returncode == 0 and out_path.exists():
            return out_path.read_bytes(), "mp3"
    return wav_bytes, "wav"


async def render_audio_overview(turns: list[dict[str, Any]]) -> tuple[bytes, str, str]:
    """
    Synthesize audio overview script into MP3 (via ffmpeg) or WAV fallback.
    Returns (audio_bytes, file_ext, mime_type).
    """
    raw_audio = await _synthesize_gemini_tts(turns)
    if not raw_audio:
        raw_audio = await asyncio.to_thread(_synthesize_tone_wav, turns)

    final_bytes, ext = await asyncio.to_thread(_transcode_to_mp3_with_ffmpeg, raw_audio)
    mime = "audio/mpeg" if ext == "mp3" else "audio/wav"
    return final_bytes, ext, mime


async def transcribe_audio_clip(audio_bytes: bytes, mime: str = "audio/webm") -> str:
    """Transcribe a voice recording via Gemini STT (or return clean fallback note)."""
    settings = get_settings()
    if not settings.gemini_api_key or not (settings.llm_light or settings.llm_main):
        return ""
    try:
        from google import genai
        from google.genai import types

        model = settings.llm_light or settings.llm_main
        client = genai.Client(api_key=settings.gemini_api_key)

        def _call() -> str:
            resp = client.models.generate_content(
                model=model,
                contents=[
                    types.Part.from_bytes(data=audio_bytes, mime_type=mime),
                    "Transcribe this student voice question verbatim. Return only the text.",
                ],
            )
            return (resp.text or "").strip()

        return await asyncio.to_thread(_call)
    except Exception:
        return ""
