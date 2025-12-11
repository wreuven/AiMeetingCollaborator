# AI Meeting Collaborator

An autonomous AI agent system that monitors meetings by processing audio and visual content in real-time chunks, then uses multiple AI models to generate critiques, questions, and innovative ideas.

## Use Cases

1. **Post-Meeting Analysis** - Analyze recorded meetings with chunked feedback
2. **Live Window Capture** - Capture and analyze from any window (Teams, Zoom, etc.)
3. **Stream-Based Analysis** - Receive and analyze real-time audio/video streams

## How It Works

**Input Sources:**
- **Recorded video files** (MP4, MOV, AVI) - extracts audio + screenshots automatically
- **Recorded audio files** (WAV, MP3, M4A) - audio-only analysis
- **Live window capture** - capture audio and screenshots from any application window
- **TCP stream** - receive audio/screenshots from remote streaming server

**Processing (Rolling Chunks):**
1. Audio is split into N-second chunks (configurable, default 30s)
2. Screenshots are extracted from video at chunk intervals
3. Each chunk is transcribed using Whisper
4. Each chunk is analyzed by AI models (Claude CLI for vision, Copilot CLI for text-only)
5. Generates rolling feedback: questions, concerns, and ideas for each segment

**Output:**
- Comprehensive markdown reports with chunk-by-chunk analysis
- Multi-model comparison showing different AI perspectives
- Timestamped feedback showing when issues/ideas were identified

## Architecture

**ONE TOOL:** `meeting-monitor.js`
- Processes meetings in chunks for rolling analysis
- Works with both recordings and (future) live capture
- Always provides feedback every N seconds

## Project Structure

```
AiMeetingCollaborator/
├── src/
│   ├── orchestrator/
│   │   ├── meeting-monitor.js           # Main analysis tool (file-based)
│   │   └── stream-monitor.js            # Real-time stream analysis (NEW)
│   └── utils/
│       ├── audio-capture.py             # Audio chunking from files
│       ├── transcribe-audio.py          # Whisper transcription
│       ├── screen-capture.py            # Screenshot extraction from video
│       ├── window-selector.py           # Interactive window selection
│       ├── window-audio-capture.py      # Live audio capture from window
│       ├── window-screenshot-capture.py # Live screenshot capture from window
│       └── stream-receiver.js           # TCP stream receiver (NEW)
├── tests/
│   ├── audio-chunks/     # Processed audio chunks
│   ├── screenshots/      # Extracted screenshots
│   ├── live-simulation/  # Analysis reports
│   └── stream-capture/   # Stream-based captures (NEW)
└── docs/
    ├── window-capture-guide.md  # Window capture documentation
    ├── stream-capture-guide.md  # Stream capture documentation (NEW)
    └── html-report-spec.md      # HTML report specification
```

## Core Components

1. **Whisper (OpenAI)** - Audio transcription
2. **Claude CLI** - Vision-enabled AI analysis (when screenshots present)
3. **GitHub Copilot CLI** - Text-only AI analysis
4. **ffmpeg** - Audio/video processing and screenshot extraction

## Features

- Rolling chunked analysis (every N seconds)
- Automatic screenshot extraction from video
- Multi-model AI analysis and comparison
- Vision-enabled analysis using Claude CLI
- Timestamped feedback reports
- `--seconds N` flag to limit processing for testing

## Usage

### 1. Process Recorded Video

```bash
# Full video
node src/orchestrator/meeting-monitor.js meeting.mp4 30

# First 2 minutes only
node src/orchestrator/meeting-monitor.js meeting.mp4 30 --seconds 120

# Audio-only recording
node src/orchestrator/meeting-monitor.js recording.wav 15
```

### 2. Live Window Capture

Capture and analyze from any window (Teams, Zoom, browser, etc.):

```bash
# Step 1: Select window interactively
python src/utils/window-selector.py
# Copy the window ID (e.g., 0x03400007)

# Step 2: Start audio capture (in one terminal)
python src/utils/window-audio-capture.py \
  --app-name teams \
  --chunk-duration 30 \
  --output-dir tests/audio-chunks

# Step 3: Start screenshot capture (in another terminal)
python src/utils/window-screenshot-capture.py 0x03400007 \
  --interval 30 \
  --output-dir tests/screenshots

# Step 4: Process captured data
node src/orchestrator/meeting-monitor.js \
  --audio-dir tests/audio-chunks \
  --screenshot-dir tests/screenshots \
  --chunk-duration 30
```

See [Window Capture Guide](docs/window-capture-guide.md) for detailed instructions.

### 3. Stream-Based Analysis (NEW)

Receive and analyze audio/video streams in real-time:

```bash
# Real-time analysis from stream server
node src/orchestrator/stream-monitor.js \
  --host localhost \
  --port 9999 \
  --chunk-duration 30

# Or just receive and save for later processing
node src/utils/stream-receiver.js \
  --host localhost \
  --port 9999 \
  --output-dir tests/stream-capture
```

**Stream Protocol:**
- TCP socket connection (host:port)
- Binary protocol: audio (int16 PCM, 44100Hz, mono) + screenshots (JPEG)
- Compatible with `stream-client.py` format

See [Stream Capture Guide](docs/stream-capture-guide.md) for detailed instructions.

## Getting Started

See [Test Results](docs/test-results.html) for detailed testing documentation and progress.
