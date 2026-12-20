#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
Verification Script for faster-whisper Integration in Local AI Studio.
Tests audio generation, ffmpeg decoding, faster-whisper transcription,
and automation_agent.py transcribe_audio action.
"""

import os
import sys
import json
import tempfile
import subprocess

if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

print("=" * 60)
print("🧪 VERIFYING FASTER-WHISPER INTEGRATION IN LOCAL AI STUDIO")
print("=" * 60)

# Step 1: Verify faster_whisper import
print("\n[1] Testing faster_whisper import...")
try:
    from faster_whisper import WhisperModel
    import numpy as np
    print("  ✅ faster_whisper and numpy imported successfully.")
except Exception as e:
    print(f"  ❌ Failed to import faster_whisper: {e}")
    sys.exit(1)

# Step 2: Test model initialization
print("\n[2] Testing WhisperModel('base', device='cpu', compute_type='int8')...")
try:
    model = WhisperModel("base", device="cpu", compute_type="int8")
    print("  ✅ faster-whisper base model loaded successfully.")
except Exception as e:
    print(f"  ❌ Model load failed: {e}")
    sys.exit(1)

# Step 3: Synthesize sample speech audio
print("\n[3] Synthesizing speech test audio via pyttsx3...")
temp_wav = tempfile.mktemp(suffix=".wav")
test_phrase = "Faster Whisper is now integrated into Local AI Studio."
try:
    import pyttsx3
    engine = pyttsx3.init()
    engine.save_to_file(test_phrase, temp_wav)
    engine.runAndWait()
    print(f"  ✅ Synthesized speech audio ({os.path.getsize(temp_wav)} bytes).")
except Exception as e:
    print(f"  ⚠️ pyttsx3 unavailable ({e}), generating sine tone instead...")
    ffmpeg_exe = os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0-full_build\bin\ffmpeg.exe")
    if not os.path.exists(ffmpeg_exe):
        ffmpeg_exe = "ffmpeg"
    subprocess.run([ffmpeg_exe, "-f", "lavfi", "-i", "sine=frequency=800:duration=1.5", "-y", temp_wav], check=True, capture_output=True)

# Step 4: Test automation_agent.py transcribe_audio action
print("\n[4] Executing automation_agent.py task_transcribe_audio...")
agent_py = os.path.join(os.path.dirname(__file__), "automation_agent.py")
try:
    py_exe = sys.executable
    payload = json.dumps({"audio_path": temp_wav})
    result = subprocess.run([py_exe, agent_py, "transcribe_audio", payload], capture_output=True, text=True, encoding="utf-8")
    print(f"  Agent Exit Code: {result.returncode}")
    print(f"  Raw Output:\n{result.stdout.strip()}")

    data = json.loads(result.stdout.strip())
    assert data.get("success") is True, "Expected success: true"
    assert data.get("action") == "transcribe_audio", "Expected action: transcribe_audio"
    assert "faster-whisper" in data.get("details", {}).get("model_used", ""), "Expected faster-whisper in model_used"
    print("\n  ✅ Verification PASSED: Transcribed text ->", repr(data.get("details", {}).get("transcription")))
    print("  ✅ Language detected ->", data.get("details", {}).get("language"))
    print("  ✅ Model verified ->", data.get("details", {}).get("model_used"))
finally:
    if os.path.exists(temp_wav):
        try:
            os.remove(temp_wav)
        except Exception:
            pass

print("\n" + "=" * 60)
print("🎉 ALL FASTER-WHISPER INTEGRATION CHECKS COMPLETED SUCCESSFULLY")
print("=" * 60)
