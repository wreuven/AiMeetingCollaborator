#!/bin/bash
# Extract screenshots from video at 30-second intervals

VIDEO="tests/YTDown.com_YouTube_Microsoft-Teams-Tutorial-in-10-min_Media_VDDPoYOQYfM_001_1080p.mp4"
OUTPUT_DIR="tests/screenshots"

mkdir -p "$OUTPUT_DIR"

echo "Extracting screenshots from video..."

for i in {0..19}; do
    time=$((i * 30))
    chunk=$((i + 1))
    output_file="$OUTPUT_DIR/chunk_$(printf '%02d' $chunk)_${time}s.jpg"

    echo "  Chunk $chunk at ${time}s..."
    ffmpeg -ss $time -i "$VIDEO" -frames:v 1 -q:v 2 "$output_file" -y 2>/dev/null
done

echo ""
echo "✅ Screenshots extracted:"
ls -lh "$OUTPUT_DIR/"
