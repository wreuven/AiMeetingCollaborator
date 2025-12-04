# AI Meeting Collaborator

An autonomous AI agent system that monitors meetings by processing audio and visual content in real-time chunks, then uses multiple AI models to generate critiques, questions, and innovative ideas.

## Use Cases

1. **Post-Meeting Analysis** - Analyze recorded meetings with chunked feedback
2. **Real-Time Monitoring** *(coming soon)* - Monitor live Teams meetings as they happen

## How It Works

**Input Sources:**
- Recorded video files (MP4, MOV, AVI) - extracts audio + screenshots automatically
- Recorded audio files (WAV, MP3, M4A) - audio-only analysis
- [FUTURE] Live Teams meetings - real-time capture and analysis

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
│   │   └── meeting-monitor.js  # Main analysis tool (chunked processing)
│   └── utils/
│       ├── audio-capture.py    # Audio chunking
│       ├── transcribe-audio.py # Whisper transcription
│       └── screen-capture.py   # Screenshot extraction
├── tests/
│   ├── audio-chunks/     # Processed audio chunks
│   ├── screenshots/      # Extracted screenshots
│   └── live-simulation/  # Analysis reports
└── docs/                 # Documentation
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

### Process recorded video (full):
```bash
node src/orchestrator/meeting-monitor.js meeting.mp4 30
```

### Process first 2 minutes only:
```bash
node src/orchestrator/meeting-monitor.js meeting.mp4 30 --seconds 120
```

### Process audio-only recording:
```bash
node src/orchestrator/meeting-monitor.js recording.wav 15
```

### [FUTURE] Monitor live Teams meeting:
```bash
node src/orchestrator/meeting-monitor.js --live
```

## Getting Started

See [Test Results](docs/test-results.html) for detailed testing documentation and progress.
