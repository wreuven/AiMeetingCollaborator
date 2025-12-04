#!/usr/bin/env python3
"""
Real audio transcription using OpenAI Whisper
Uses the installed whisper environment at ~/whisper_env
"""

import sys
import subprocess
import json
from pathlib import Path

def transcribe_audio(audio_file, model="base", output_format="json"):
    """
    Transcribe audio file using Whisper

    Args:
        audio_file: Path to audio file
        model: Whisper model size (tiny, base, small, medium, large)
        output_format: Output format (txt, json, srt, vtt)

    Returns:
        Transcription text or dict
    """
    audio_path = Path(audio_file)
    if not audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_file}")

    # Use the whisper environment
    whisper_bin = Path.home() / "whisper_env" / "bin" / "whisper"

    output_dir = audio_path.parent / "transcriptions"
    output_dir.mkdir(exist_ok=True)

    cmd = [
        str(whisper_bin),
        str(audio_path),
        "--model", model,
        "--output_dir", str(output_dir),
        "--output_format", output_format,
        "--language", "en"
    ]

    print(f"Transcribing: {audio_path.name}")
    print(f"Model: {model}")
    print(f"Running command: {' '.join(cmd)}")
    print()

    result = subprocess.run(cmd, capture_output=True, text=True)

    if result.returncode != 0:
        print("STDERR:", result.stderr)
        raise RuntimeError(f"Whisper failed: {result.stderr}")

    print("STDOUT:", result.stdout)

    # Read the output file
    output_file = output_dir / f"{audio_path.stem}.{output_format}"

    if output_format == "json":
        with open(output_file, 'r') as f:
            data = json.load(f)
        return data
    else:
        with open(output_file, 'r') as f:
            return f.read()

def main():
    if len(sys.argv) < 2:
        print("Usage: python transcribe-audio.py <audio_file> [model]")
        print("Models: tiny, base, small, medium, large")
        sys.exit(1)

    audio_file = sys.argv[1]
    model = sys.argv[2] if len(sys.argv) > 2 else "base"

    try:
        result = transcribe_audio(audio_file, model=model, output_format="json")

        print("\n" + "="*60)
        print("TRANSCRIPTION RESULT:")
        print("="*60)
        print(result['text'])
        print("\n" + "="*60)
        print(f"Language: {result.get('language', 'unknown')}")
        print(f"Segments: {len(result.get('segments', []))}")
        print("="*60)

    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
