#!/usr/bin/env python3
"""
Window Audio Capture - Capture audio from a specific window/application
Works with PulseAudio/PipeWire on Linux
"""

import sys
import subprocess
import os
import time
import signal
import argparse
from pathlib import Path

class WindowAudioCapture:
    def __init__(self, window_id=None, app_name=None, output_dir="audio-chunks", chunk_duration=30):
        self.window_id = window_id
        self.app_name = app_name
        self.output_dir = Path(output_dir)
        self.chunk_duration = chunk_duration
        self.chunk_count = 0
        self.recording_process = None

        # Create output directory
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def get_pulseaudio_sources(self):
        """List all PulseAudio audio sources"""
        try:
            result = subprocess.run(
                ['pactl', 'list', 'sources', 'short'],
                capture_output=True,
                text=True,
                check=True
            )
            return result.stdout
        except (FileNotFoundError, subprocess.CalledProcessError) as e:
            print(f"Error: PulseAudio not available: {e}")
            return None

    def get_application_sink(self):
        """Find the audio sink for a specific application"""
        try:
            # List sink inputs (applications playing audio)
            result = subprocess.run(
                ['pactl', 'list', 'sink-inputs'],
                capture_output=True,
                text=True,
                check=True
            )

            # Parse output to find application
            lines = result.stdout.split('\n')
            current_sink = None
            app_name_lower = self.app_name.lower() if self.app_name else ""

            for line in lines:
                if line.strip().startswith('Sink Input #'):
                    current_sink = line.strip().split('#')[1]
                elif 'application.name' in line.lower():
                    if app_name_lower in line.lower() or 'teams' in line.lower():
                        return current_sink

            return None
        except (FileNotFoundError, subprocess.CalledProcessError) as e:
            print(f"Error finding application sink: {e}")
            return None

    def capture_system_audio(self, duration_seconds=None):
        """
        Capture system audio (all audio) using PulseAudio
        Falls back to this if can't isolate specific app
        """
        output_file = self.output_dir / f"chunk_{str(self.chunk_count + 1).zfill(3)}.wav"

        # Use pacat to record from monitor (system audio)
        cmd = [
            'parecord',
            '--format=s16le',
            '--rate=16000',
            '--channels=1',
            str(output_file)
        ]

        if duration_seconds:
            # Run for specified duration
            self.recording_process = subprocess.Popen(cmd)
            time.sleep(duration_seconds)
            self.recording_process.terminate()
            self.recording_process.wait()
        else:
            # Run continuously (caller must stop)
            self.recording_process = subprocess.Popen(cmd)

        self.chunk_count += 1
        return output_file

    def capture_rolling_chunks(self, total_duration=None):
        """
        Capture audio in rolling chunks
        If total_duration is None, captures indefinitely until interrupted
        """
        print(f"🎤 Starting rolling audio capture (chunks: {self.chunk_duration}s)")
        print(f"   Output: {self.output_dir}/")
        print(f"   Press Ctrl+C to stop\n")

        start_time = time.time()
        chunks_created = []

        try:
            while True:
                # Check if we've reached total duration
                if total_duration and (time.time() - start_time) >= total_duration:
                    break

                # Calculate remaining time for this chunk
                remaining = None
                if total_duration:
                    elapsed = time.time() - start_time
                    remaining = min(self.chunk_duration, total_duration - elapsed)
                else:
                    remaining = self.chunk_duration

                if remaining <= 0:
                    break

                # Capture chunk
                print(f"  📼 Recording chunk {self.chunk_count + 1}... ({remaining:.0f}s)")
                chunk_file = self.capture_system_audio(duration_seconds=remaining)
                chunks_created.append(chunk_file)
                print(f"  ✓ Saved: {chunk_file.name}")

        except KeyboardInterrupt:
            print("\n\n⚠️  Recording stopped by user")
            if self.recording_process:
                self.recording_process.terminate()
                self.recording_process.wait()

        print(f"\n✅ Captured {len(chunks_created)} chunks")
        return chunks_created

def main():
    parser = argparse.ArgumentParser(description='Capture audio from window/application in rolling chunks')
    parser.add_argument('--window-id', help='X11 window ID')
    parser.add_argument('--app-name', default='teams', help='Application name (default: teams)')
    parser.add_argument('--output-dir', default='tests/audio-chunks', help='Output directory')
    parser.add_argument('--chunk-duration', type=int, default=30, help='Chunk duration in seconds')
    parser.add_argument('--total-duration', type=int, help='Total capture duration (seconds)')

    args = parser.parse_args()

    print("=" * 70)
    print("WINDOW AUDIO CAPTURE - Recording audio from application")
    print("=" * 70)
    print(f"App: {args.app_name}")
    print(f"Chunk Duration: {args.chunk_duration}s")
    if args.total_duration:
        print(f"Total Duration: {args.total_duration}s")
    else:
        print("Total Duration: Indefinite (Ctrl+C to stop)")
    print("=" * 70 + "\n")

    capturer = WindowAudioCapture(
        window_id=args.window_id,
        app_name=args.app_name,
        output_dir=args.output_dir,
        chunk_duration=args.chunk_duration
    )

    # Check PulseAudio availability
    if not capturer.get_pulseaudio_sources():
        print("⚠️  Warning: PulseAudio not available. Install with:")
        print("   sudo apt-get install pulseaudio pulseaudio-utils")
        sys.exit(1)

    # Capture rolling chunks
    chunks = capturer.capture_rolling_chunks(total_duration=args.total_duration)

    print(f"\n📊 Summary:")
    print(f"   Chunks created: {len(chunks)}")
    print(f"   Output directory: {args.output_dir}")

if __name__ == "__main__":
    main()
