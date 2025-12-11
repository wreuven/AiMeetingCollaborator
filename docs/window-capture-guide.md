# Window Capture Guide

Complete guide for capturing audio and screenshots from a specific window (e.g., Microsoft Teams meeting).

## Overview

Window-based capture allows you to analyze live meetings by:
1. Selecting a specific window (Teams, Zoom, etc.)
2. Capturing audio from that window
3. Taking periodic screenshots
4. Processing in real-time chunks

## Prerequisites

### Linux (Ubuntu/Debian)
```bash
# Window management
sudo apt-get install wmctrl

# Audio capture
sudo apt-get install pulseaudio pulseaudio-utils

# Screenshot capture
sudo apt-get install imagemagick x11-apps

# Transcription (already installed)
# OpenAI Whisper in virtual environment
```

### macOS
```bash
# Coming soon - will use:
# - osascript for window selection
# - BlackHole/Soundflower for audio routing
# - screencapture for screenshots
```

### Windows
```bash
# Coming soon - will use:
# - PowerShell for window selection
# - WASAPI for audio capture
# - Win32 API for screenshots
```

## Usage Workflow

### Step 1: Select Window

First, identify the window you want to capture:

```bash
# Interactive window selector
python src/utils/window-selector.py
```

This will show all open windows. Example output:
```
======================================================================
🎯 Found 2 Microsoft Teams window(s):
======================================================================
ID              Title                                    Class
======================================================================
1   0x03400007   Microsoft Teams Meeting - John's Office  teams.Teams
2   0x03400008   Microsoft Teams - Chat                   teams.Teams
======================================================================

Select window number: 1

✅ Selected window:
   Title: Microsoft Teams Meeting - John's Office
   ID: 0x03400007
   Class: teams.Teams
```

Save the window ID (e.g., `0x03400007`) for next steps.

### Step 2: Start Audio Capture

Capture audio from the selected window in rolling chunks:

```bash
# Capture indefinitely (Ctrl+C to stop)
python src/utils/window-audio-capture.py \
  --app-name teams \
  --chunk-duration 30 \
  --output-dir tests/audio-chunks

# Or capture for specific duration (e.g., 5 minutes)
python src/utils/window-audio-capture.py \
  --app-name teams \
  --chunk-duration 30 \
  --total-duration 300 \
  --output-dir tests/audio-chunks
```

This creates audio files:
- `tests/audio-chunks/chunk_001.wav`
- `tests/audio-chunks/chunk_002.wav`
- etc.

### Step 3: Start Screenshot Capture

In a separate terminal, capture screenshots from the window:

```bash
# Use the window ID from Step 1
python src/utils/window-screenshot-capture.py 0x03400007 \
  --interval 30 \
  --output-dir tests/screenshots

# Or with duration limit
python src/utils/window-screenshot-capture.py 0x03400007 \
  --interval 30 \
  --total-duration 300 \
  --output-dir tests/screenshots
```

This creates screenshot files:
- `tests/screenshots/chunk_01_0s.jpg`
- `tests/screenshots/chunk_02_30s.jpg`
- etc.

### Step 4: Process Captured Data

Once you have audio chunks and screenshots, process them:

```bash
# Process all captured chunks
node src/orchestrator/meeting-monitor.js \
  --audio-dir tests/audio-chunks \
  --screenshot-dir tests/screenshots \
  --chunk-duration 30
```

## Integrated Workflow (Coming Soon)

Future versions will integrate all steps:

```bash
# Automatic window selection and capture
node src/orchestrator/meeting-monitor.js --window

# Or specify window ID directly
node src/orchestrator/meeting-monitor.js --window-id 0x03400007

# With duration limit
node src/orchestrator/meeting-monitor.js --window --duration 300
```

## Architecture

```
┌─────────────────────┐
│  Teams Meeting      │
│  Window (0x03..)    │
└──────┬──────┬───────┘
       │      │
   Audio│     │Screenshots
       │      │
       ▼      ▼
┌──────────────────────┐     ┌─────────────────┐
│  Audio Capture       │     │ Screenshot      │
│  (PulseAudio)        │     │ Capture (X11)   │
│  30s chunks          │     │ Every 30s       │
└──────┬───────────────┘     └────────┬────────┘
       │                              │
       │  chunk_001.wav              │  chunk_01_0s.jpg
       │  chunk_002.wav              │  chunk_02_30s.jpg
       │  ...                        │  ...
       │                              │
       ▼                              ▼
┌──────────────────────────────────────────────┐
│         Meeting Monitor Orchestrator          │
│                                               │
│  1. Transcribe audio (Whisper)               │
│  2. Analyze with vision AI (Claude)          │
│  3. Generate reports (MD + HTML)             │
└───────────────────────────────────────────────┘
```

## Tips

### Audio Quality
- Use headphones to prevent audio feedback
- Adjust system audio levels before recording
- Test audio capture before important meetings

### Screenshot Timing
- Align screenshot interval with audio chunk duration
- Use 30-second intervals for most meetings
- Use 15 seconds for fast-paced demos

### Window Selection
- Start capture BEFORE joining the meeting
- Keep Teams window visible (not minimized)
- Don't switch focus away during capture

### Privacy
- Audio captures ALL system audio by default
- Be mindful of sensitive information
- Clear captures after processing if needed

## Troubleshooting

### "PulseAudio not available"
```bash
# Check if PulseAudio is running
pulseaudio --check
pulseaudio --start

# Or restart it
pulseaudio --kill
pulseaudio --start
```

### "Window not found"
```bash
# List all windows to verify ID
wmctrl -l

# Make sure window is not minimized
# Click on the window to bring it to focus
```

### "import command not found"
```bash
# Install ImageMagick
sudo apt-get install imagemagick

# If still failing, check policy
sudo nano /etc/ImageMagick-6/policy.xml
# Comment out or remove restrictive policies
```

### Audio capture gets only silence
```bash
# Check audio sources
pactl list sources

# List active audio streams
pactl list sink-inputs

# Make sure Teams is playing audio
# Play a test sound in Teams
```

## Advanced Configuration

### Capture specific application audio (experimental)
```bash
# Monitor PulseAudio streams
pactl list sink-inputs

# Find Teams application ID
# Use module-loopback to route specific app audio
```

### Custom chunk durations
```bash
# 15-second chunks for fast meetings
python src/utils/window-audio-capture.py --chunk-duration 15

# 60-second chunks for slow presentations
python src/utils/window-audio-capture.py --chunk-duration 60
```

### Different screenshot formats
```bash
# PNG (larger, lossless)
# Modify window-screenshot-capture.py output format

# Lower quality JPEG (smaller files)
# Add quality parameter to ImageMagick convert
```

## Security & Privacy

**Important Considerations:**
- Audio capture records ALL system audio (music, notifications, other apps)
- Screenshots capture entire window including participant videos
- Transcripts may contain sensitive information
- AI analysis is sent to external APIs (Claude, Whisper)

**Recommendations:**
- Only record meetings where you have permission
- Inform participants that recording/analysis is happening
- Use private/local Whisper model for sensitive content
- Delete audio/screenshots after processing
- Keep reports secure and access-controlled

## Next Steps

After capturing and processing:
1. Review generated reports (`tests/live-simulation/*.html`)
2. Extract action items and decisions
3. Share insights with meeting participants
4. Archive or delete raw audio/screenshots

See `README.md` for full project documentation.
