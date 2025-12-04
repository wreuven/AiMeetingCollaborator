#!/usr/bin/env python3
"""
Audio chunking utility - Simulates real-time audio capture by processing files in chunks
"""

import sys
import subprocess
from pathlib import Path
import json

def split_audio_into_chunks(audio_file, chunk_duration=30, output_dir="tests/audio-chunks"):
    """
    Split audio file into chunks (simulating real-time capture)

    Args:
        audio_file: Path to audio file
        chunk_duration: Chunk size in seconds (default 30)
        output_dir: Where to save chunks

    Returns:
        List of chunk file paths
    """
    audio_path = Path(audio_file)
    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)

    if not audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_file}")

    # Get audio duration using ffprobe
    cmd = [
        'ffprobe',
        '-v', 'error',
        '-show_entries', 'format=duration',
        '-of', 'json',
        str(audio_path)
    ]

    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {result.stderr}")

    data = json.loads(result.stdout)
    total_duration = float(data['format']['duration'])

    print(f"Audio duration: {total_duration:.1f} seconds")
    print(f"Chunk duration: {chunk_duration} seconds")
    print(f"Number of chunks: {int(total_duration / chunk_duration) + 1}")
    print()

    chunks = []
    chunk_num = 0
    start_time = 0

    while start_time < total_duration:
        chunk_num += 1
        chunk_file = output_path / f"chunk_{chunk_num:03d}.wav"

        # Extract chunk using ffmpeg
        cmd = [
            'ffmpeg',
            '-i', str(audio_path),
            '-ss', str(start_time),
            '-t', str(chunk_duration),
            '-ac', '1',  # mono
            '-ar', '16000',  # 16kHz
            '-y',  # overwrite
            str(chunk_file)
        ]

        result = subprocess.run(cmd, capture_output=True, text=True)

        if result.returncode == 0:
            chunk_size = chunk_file.stat().st_size / 1024  # KB
            print(f"✅ Created chunk {chunk_num}: {chunk_file.name} ({chunk_size:.1f} KB)")
            chunks.append(str(chunk_file))
        else:
            print(f"❌ Failed to create chunk {chunk_num}: {result.stderr}")

        start_time += chunk_duration

    print(f"\n✅ Created {len(chunks)} audio chunks in {output_dir}")
    return chunks


def capture_live_audio(duration=30, output_file="live_capture.wav"):
    """
    Capture live audio from system (for future use)

    This is a placeholder for real live capture.
    On Linux, would use: ffmpeg -f pulse -i default
    On macOS, would use: ffmpeg -f avfoundation
    """
    print("Live audio capture not yet implemented")
    print("Use split_audio_into_chunks() to simulate with a file")
    return None


def main():
    if len(sys.argv) < 2:
        print("Usage:")
        print("  python audio-capture.py <audio_file> [chunk_duration]")
        print()
        print("Example:")
        print("  python audio-capture.py meeting.wav 30")
        sys.exit(1)

    audio_file = sys.argv[1]
    chunk_duration = int(sys.argv[2]) if len(sys.argv) > 2 else 30

    try:
        chunks = split_audio_into_chunks(audio_file, chunk_duration)

        print(f"\n{'='*60}")
        print("CHUNK FILES CREATED:")
        print('='*60)
        for i, chunk in enumerate(chunks, 1):
            print(f"{i}. {chunk}")
        print('='*60)

    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
