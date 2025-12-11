#!/usr/bin/env python3
"""
Window Screenshot Capture - Capture screenshots from a specific window
Works with X11 on Linux, supports macOS and Windows
"""

import sys
import subprocess
import os
import time
import argparse
from pathlib import Path
import platform

class WindowScreenshotCapture:
    def __init__(self, window_id, output_dir="tests/screenshots", interval=30):
        self.window_id = window_id
        self.output_dir = Path(output_dir)
        self.interval = interval
        self.screenshot_count = 0
        self.system = platform.system()

        # Create output directory
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def capture_screenshot_linux(self):
        """Capture screenshot of specific window on Linux using import (ImageMagick)"""
        output_file = self.output_dir / f"chunk_{str(self.screenshot_count + 1).zfill(2)}_{self.screenshot_count * self.interval}s.jpg"

        try:
            # Use import from ImageMagick to capture window
            subprocess.run(
                ['import', '-window', self.window_id, str(output_file)],
                check=True,
                capture_output=True
            )
            self.screenshot_count += 1
            return output_file
        except FileNotFoundError:
            print("❌ Error: 'import' command not found. Install ImageMagick:")
            print("   sudo apt-get install imagemagick")
            sys.exit(1)
        except subprocess.CalledProcessError as e:
            print(f"❌ Error capturing screenshot: {e}")
            # Try alternative: xwd + convert
            return self.capture_screenshot_linux_xwd()

    def capture_screenshot_linux_xwd(self):
        """Alternative Linux capture using xwd"""
        output_file = self.output_dir / f"chunk_{str(self.screenshot_count + 1).zfill(2)}_{self.screenshot_count * self.interval}s.jpg"
        temp_xwd = self.output_dir / "temp.xwd"

        try:
            # Capture with xwd
            subprocess.run(
                ['xwd', '-id', self.window_id, '-out', str(temp_xwd)],
                check=True
            )

            # Convert to JPEG
            subprocess.run(
                ['convert', str(temp_xwd), str(output_file)],
                check=True
            )

            # Clean up temp file
            temp_xwd.unlink()

            self.screenshot_count += 1
            return output_file
        except FileNotFoundError:
            print("❌ Error: Required tools not found. Install:")
            print("   sudo apt-get install x11-apps imagemagick")
            sys.exit(1)
        except subprocess.CalledProcessError as e:
            print(f"❌ Error: {e}")
            return None

    def capture_screenshot_macos(self):
        """Capture screenshot on macOS"""
        # TODO: Implement macOS window capture
        print("macOS window capture coming soon")
        return None

    def capture_screenshot_windows(self):
        """Capture screenshot on Windows"""
        # TODO: Implement Windows window capture
        print("Windows window capture coming soon")
        return None

    def capture_screenshot(self):
        """Capture screenshot based on platform"""
        if self.system == "Linux":
            return self.capture_screenshot_linux()
        elif self.system == "Darwin":
            return self.capture_screenshot_macos()
        elif self.system == "Windows":
            return self.capture_screenshot_windows()
        else:
            print(f"Unsupported platform: {self.system}")
            return None

    def capture_rolling_screenshots(self, total_duration=None):
        """
        Capture screenshots at regular intervals
        If total_duration is None, captures indefinitely until interrupted
        """
        print(f"📸 Starting rolling screenshot capture (interval: {self.interval}s)")
        print(f"   Output: {self.output_dir}/")
        print(f"   Window ID: {self.window_id}")
        print(f"   Press Ctrl+C to stop\n")

        start_time = time.time()
        screenshots_created = []

        try:
            while True:
                # Check if we've reached total duration
                if total_duration:
                    elapsed = time.time() - start_time
                    if elapsed >= total_duration:
                        break

                # Capture screenshot
                print(f"  📷 Capturing screenshot {self.screenshot_count + 1}...")
                screenshot_file = self.capture_screenshot()

                if screenshot_file:
                    screenshots_created.append(screenshot_file)
                    print(f"  ✓ Saved: {screenshot_file.name}")
                else:
                    print(f"  ✗ Failed to capture screenshot")

                # Wait for next interval
                if total_duration:
                    elapsed = time.time() - start_time
                    remaining = total_duration - elapsed
                    wait_time = min(self.interval, remaining)
                    if wait_time <= 0:
                        break
                    time.sleep(wait_time)
                else:
                    time.sleep(self.interval)

        except KeyboardInterrupt:
            print("\n\n⚠️  Screenshot capture stopped by user")

        print(f"\n✅ Captured {len(screenshots_created)} screenshots")
        return screenshots_created

def main():
    parser = argparse.ArgumentParser(description='Capture rolling screenshots from a window')
    parser.add_argument('window_id', help='Window ID (X11) or window title')
    parser.add_argument('--output-dir', default='tests/screenshots', help='Output directory')
    parser.add_argument('--interval', type=int, default=30, help='Screenshot interval in seconds')
    parser.add_argument('--total-duration', type=int, help='Total capture duration (seconds)')

    args = parser.parse_args()

    print("=" * 70)
    print("WINDOW SCREENSHOT CAPTURE - Capturing window screenshots")
    print("=" * 70)
    print(f"Window ID: {args.window_id}")
    print(f"Interval: {args.interval}s")
    if args.total_duration:
        print(f"Total Duration: {args.total_duration}s")
    else:
        print("Total Duration: Indefinite (Ctrl+C to stop)")
    print("=" * 70 + "\n")

    capturer = WindowScreenshotCapture(
        window_id=args.window_id,
        output_dir=args.output_dir,
        interval=args.interval
    )

    # Capture rolling screenshots
    screenshots = capturer.capture_rolling_screenshots(total_duration=args.total_duration)

    print(f"\n📊 Summary:")
    print(f"   Screenshots created: {len(screenshots)}")
    print(f"   Output directory: {args.output_dir}")

if __name__ == "__main__":
    main()
