#!/usr/bin/env python3
"""
Simple screen capture utility for AI Meeting Collaborator
Captures screenshots and detects significant changes using image hashing
"""

import hashlib
import time
from pathlib import Path
import sys

try:
    from PIL import Image, ImageGrab, ImageChops
except ImportError:
    print("PIL/Pillow not installed. Install with: pip install Pillow")
    sys.exit(1)


class ScreenCaptureManager:
    def __init__(self, output_dir="tests/slide-samples", similarity_threshold=0.95):
        """
        Initialize screen capture manager

        Args:
            output_dir: Directory to save screenshots
            similarity_threshold: Threshold for detecting slide changes (0.0-1.0)
        """
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.similarity_threshold = similarity_threshold
        self.last_image = None
        self.last_hash = None

    def capture_screenshot(self, bbox=None):
        """
        Capture screenshot of entire screen or specified bounding box

        Args:
            bbox: Optional (left, top, right, bottom) tuple to capture specific region

        Returns:
            PIL Image object
        """
        screenshot = ImageGrab.grab(bbox=bbox)
        return screenshot

    def compute_image_hash(self, image):
        """Compute MD5 hash of image for quick comparison"""
        return hashlib.md5(image.tobytes()).hexdigest()

    def compute_similarity(self, img1, img2):
        """
        Compute similarity ratio between two images using pixel difference

        Returns:
            Float between 0.0 (completely different) and 1.0 (identical)
        """
        if img1.size != img2.size:
            # Resize to same size for comparison
            img2 = img2.resize(img1.size, Image.Resampling.LANCZOS)

        # Convert to same mode
        if img1.mode != img2.mode:
            img2 = img2.convert(img1.mode)

        # Calculate difference
        diff = ImageChops.difference(img1, img2)

        # Calculate similarity (percentage of identical pixels)
        histogram = diff.histogram()
        total_pixels = sum(histogram)

        if total_pixels == 0:
            return 1.0

        # For RGB images, histogram has 256*channels entries
        # We consider pixels "same" if all channels have diff of 0
        identical_pixels = histogram[0]  # Pixels with 0 difference

        similarity = identical_pixels / (img1.size[0] * img1.size[1])
        return similarity

    def has_significant_change(self, new_image):
        """
        Check if new image is significantly different from last captured image

        Returns:
            Boolean indicating if this is a new slide worth processing
        """
        if self.last_image is None:
            return True

        # Quick hash check first
        new_hash = self.compute_image_hash(new_image)
        if new_hash == self.last_hash:
            return False

        # Detailed similarity check
        similarity = self.compute_similarity(self.last_image, new_image)

        return similarity < self.similarity_threshold

    def save_screenshot(self, image, prefix="slide"):
        """Save screenshot with timestamp"""
        timestamp = time.strftime("%Y%m%d_%H%M%S")
        filename = f"{prefix}_{timestamp}.png"
        filepath = self.output_dir / filename
        image.save(filepath)
        return filepath

    def capture_and_detect_change(self, bbox=None, save_if_new=True):
        """
        Capture screenshot and check if it's significantly different

        Returns:
            Tuple of (is_new, filepath or None, similarity_score)
        """
        screenshot = self.capture_screenshot(bbox=bbox)
        is_new = self.has_significant_change(screenshot)

        filepath = None
        similarity = 0.0

        if self.last_image is not None:
            similarity = self.compute_similarity(self.last_image, screenshot)

        if is_new and save_if_new:
            filepath = self.save_screenshot(screenshot)
            self.last_image = screenshot
            self.last_hash = self.compute_image_hash(screenshot)
            print(f"New slide detected! Saved to: {filepath} (similarity: {similarity:.2%})")
        else:
            print(f"No significant change detected (similarity: {similarity:.2%})")

        return is_new, filepath, similarity


def main():
    """Example usage"""
    import argparse

    parser = argparse.ArgumentParser(description="Capture screenshots and detect changes")
    parser.add_argument("--interval", type=int, default=5, help="Capture interval in seconds")
    parser.add_argument("--threshold", type=float, default=0.95, help="Similarity threshold (0.0-1.0)")
    parser.add_argument("--duration", type=int, default=60, help="Total duration in seconds")
    parser.add_argument("--output-dir", default="tests/slide-samples", help="Output directory")

    args = parser.parse_args()

    manager = ScreenCaptureManager(
        output_dir=args.output_dir,
        similarity_threshold=args.threshold
    )

    print(f"Starting screen capture monitoring...")
    print(f"Interval: {args.interval}s, Threshold: {args.threshold}, Duration: {args.duration}s")
    print("Monitoring for slide changes...\n")

    start_time = time.time()
    capture_count = 0

    try:
        while time.time() - start_time < args.duration:
            is_new, filepath, similarity = manager.capture_and_detect_change()

            if is_new:
                capture_count += 1

            time.sleep(args.interval)

        print(f"\nCompleted: Captured {capture_count} new slides in {args.duration} seconds")

    except KeyboardInterrupt:
        print(f"\nStopped: Captured {capture_count} new slides")


if __name__ == "__main__":
    main()
