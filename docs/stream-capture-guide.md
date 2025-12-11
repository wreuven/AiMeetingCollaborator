# Stream Capture Guide

Complete guide for receiving and analyzing audio/video streams in real-time using the streaming protocol.

## Overview

Stream-based capture allows you to:
1. Receive audio and screenshots from a **streaming server**
2. Process them in **real-time** as they arrive
3. Generate **live analysis** during the meeting
4. Create comprehensive reports after the meeting

## Stream Protocol

The streaming protocol uses TCP sockets with a simple binary format:

### Initial Handshake
```
1. Server sends: 4 bytes (uint32 BE) - length of window info
2. Server sends: N bytes - JSON window info {"title": "...", "id": "..."}
```

### Data Messages (repeating)
```
1. Message type: 1 byte
   - 0x00 = Audio data
   - 0x01 = Screenshot data
2. Data length: 4 bytes (uint32 BE)
3. Data payload: N bytes
```

### Audio Format
- **Sample Rate:** 44100 Hz
- **Channels:** 1 (mono)
- **Format:** int16 PCM (little-endian)
- **Bytes per second:** 88,200 (44100 * 2)

### Screenshot Format
- **Format:** JPEG or PNG
- **Encoding:** Raw image bytes

## Architecture

```
┌─────────────────────┐
│  Stream Server      │ (e.g., screen capture server)
│  (TCP Socket)       │
└──────┬──────────────┘
       │ TCP Stream (host:port)
       │
       ▼
┌─────────────────────┐
│  Stream Receiver    │
│  - Decodes protocol │
│  - Saves audio      │
│  - Saves screenshots│
└──────┬──────────────┘
       │
       ├─ audio-chunks/chunk_001.wav
       ├─ audio-chunks/chunk_002.wav
       ├─ screenshots/chunk_01_0s.jpg
       └─ screenshots/chunk_02_30s.jpg
       │
       ▼
┌─────────────────────┐
│  Stream Monitor     │
│  - Transcribes audio│
│  - Analyzes with AI │
│  - Live feedback    │
└─────────────────────┘
```

## Usage

### Option 1: Receive Only (Save for Later)

Simply receive the stream and save audio/screenshots:

```bash
node src/utils/stream-receiver.js \
  --host localhost \
  --port 9999 \
  --output-dir tests/stream-capture \
  --chunk-duration 30
```

**Output:**
- `tests/stream-capture/audio-chunks/chunk_001.wav`
- `tests/stream-capture/audio-chunks/chunk_002.wav`
- `tests/stream-capture/screenshots/chunk_01_0s.jpg`
- `tests/stream-capture/screenshots/chunk_02_30s.jpg`

Then process later:
```bash
node src/orchestrator/meeting-monitor.js \
  tests/stream-capture/audio-chunks/chunk_001.wav 30
```

### Option 2: Real-Time Analysis (Recommended)

Receive and analyze the stream in real-time:

```bash
node src/orchestrator/stream-monitor.js \
  --host localhost \
  --port 9999 \
  --chunk-duration 30 \
  --model claude-haiku-4.5
```

**Features:**
- ✅ Processes chunks as they arrive
- ✅ Live console feedback during meeting
- ✅ Generates comprehensive report at the end
- ✅ Saves all audio/screenshots for review

**Live Output Example:**
```
🎤 Audio chunk 1 saved (1.3 MB)
   📝 Transcript (539 chars): "Hi everyone, Kevin here. Today, I want to show you..."
   ✅ Analysis complete: "Teams Introduction"

──────────────────────────────────────────────────────────────────────
📊 CHUNK 1: Teams Introduction
⏱️  0s - 30s
──────────────────────────────────────────────────────────────────────

Chunk Name:
   Teams Introduction

Screen Description:
   Kevin is shown speaking directly to the camera in a well-lit blue
   studio setting with professional lighting and a monitor visible in
   the background.

Questions:
   - How will the 10-minute constraint impact depth of explanation?
   - What specific use case or persona is this tutorial targeting?

Concerns:
   - The promise of covering chats, meetings, AND file management
     comprehensively in 10 minutes may lead to superficial explanations.
   - Without mentioning prerequisites, new viewers may encounter barriers.

Ideas:
   - Create follow-up "deep dive" segments for power users.
   - Include a quick troubleshooting segment showing common errors.
──────────────────────────────────────────────────────────────────────
```

### Option 3: Remote Stream

Connect to a remote streaming server:

```bash
node src/orchestrator/stream-monitor.js \
  --host 192.168.1.100 \
  --port 9999 \
  --output-dir remote-meeting-capture
```

## Stream Server Setup

To create a stream that this system can consume, your server needs to:

### 1. Send Window Info
```javascript
// Send window info at connection start
const windowInfo = { title: "Microsoft Teams Meeting", id: "0x123" };
const infoJson = JSON.stringify(windowInfo);
const lengthBuffer = Buffer.alloc(4);
lengthBuffer.writeUInt32BE(infoJson.length, 0);

socket.write(lengthBuffer);
socket.write(infoJson);
```

### 2. Send Audio Data
```javascript
// Send audio chunks continuously
function sendAudio(audioBuffer) {
    const typeBuffer = Buffer.from([0x00]); // Type 0 = audio
    const lengthBuffer = Buffer.alloc(4);
    lengthBuffer.writeUInt32BE(audioBuffer.length, 0);

    socket.write(typeBuffer);
    socket.write(lengthBuffer);
    socket.write(audioBuffer); // int16 PCM, 44100Hz, mono
}
```

### 3. Send Screenshots
```javascript
// Send screenshots periodically (e.g., every 30 seconds)
function sendScreenshot(jpegBuffer) {
    const typeBuffer = Buffer.from([0x01]); // Type 1 = screenshot
    const lengthBuffer = Buffer.alloc(4);
    lengthBuffer.writeUInt32BE(jpegBuffer.length, 0);

    socket.write(typeBuffer);
    socket.write(lengthBuffer);
    socket.write(jpegBuffer);
}
```

### Complete Server Example (Python)

```python
import socket
import struct
import json
import time

# Create server
server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
server.bind(('0.0.0.0', 9999))
server.listen(1)

print("Waiting for client...")
client, addr = server.accept()
print(f"Client connected: {addr}")

# Send window info
window_info = {"title": "My Meeting", "id": "123"}
info_json = json.dumps(window_info).encode()
client.send(struct.pack('!I', len(info_json)))
client.send(info_json)

# Send audio continuously
while True:
    # Capture audio (44100Hz, mono, int16)
    audio_data = capture_audio()  # Your audio capture function

    # Send audio
    client.send(struct.pack('!B', 0))  # Type 0 = audio
    client.send(struct.pack('!I', len(audio_data)))
    client.send(audio_data)

    # Send screenshot every 30 seconds
    if time.time() % 30 < 0.1:
        screenshot = capture_screenshot()  # Your screenshot function
        client.send(struct.pack('!B', 1))  # Type 1 = screenshot
        client.send(struct.pack('!I', len(screenshot)))
        client.send(screenshot)

    time.sleep(0.1)
```

## Command Reference

### stream-receiver.js

Receive and save stream data:

```bash
node src/utils/stream-receiver.js [options]

Options:
  --host HOST          Server host (default: localhost)
  --port PORT          Server port (default: 9999)
  --output-dir DIR     Output directory (default: tests/stream-capture)
  --chunk-duration N   Audio chunk duration in seconds (default: 30)
  --help, -h           Show help
```

### stream-monitor.js

Receive and analyze stream in real-time:

```bash
node src/orchestrator/stream-monitor.js [options]

Options:
  --host HOST          Server host (default: localhost)
  --port PORT          Server port (default: 9999)
  --output-dir DIR     Output directory (default: tests/stream-capture)
  --chunk-duration N   Audio chunk duration (default: 30)
  --model MODEL        AI model (default: claude-haiku-4.5)
  --whisper MODEL      Whisper model (default: base)
  --help, -h           Show help
```

## Output Files

### Audio Chunks
- **Location:** `{output-dir}/audio-chunks/`
- **Format:** WAV files (44100Hz, mono, 16-bit PCM)
- **Naming:** `chunk_001.wav`, `chunk_002.wav`, etc.
- **Duration:** Configured chunk duration (default 30s)

### Screenshots
- **Location:** `{output-dir}/screenshots/`
- **Format:** JPEG
- **Naming:** `chunk_01_0s.jpg`, `chunk_02_30s.jpg`, etc.
- **Timestamp:** Indicates time in stream (e.g., `0s`, `30s`, `60s`)

### Analysis Report
- **Location:** `{output-dir}/stream-analysis-{timestamp}.md`
- **Format:** Markdown
- **Content:**
  - Full transcripts for each chunk
  - AI-generated chunk names
  - Screen descriptions
  - Questions, concerns, and ideas
  - Summary statistics

## Tips & Best Practices

### For Optimal Performance

1. **Network**: Use local network or localhost for minimal latency
2. **Chunk Duration**: 30 seconds balances responsiveness and accuracy
3. **Model Selection**:
   - `claude-haiku-4.5` - Fast, cheap, good for real-time
   - `claude-sonnet-4.5` - Balanced, better quality
   - `claude-opus-4.5` - Highest quality, slower

### For Live Meetings

1. Start stream monitor **before** meeting starts
2. Let it run throughout the meeting
3. Review live feedback in console
4. Check final report after meeting ends

### For Recording

1. Use stream-receiver.js to save everything
2. Process later with meeting-monitor.js
3. Experiment with different models
4. Generate multiple reports if needed

## Troubleshooting

### "Connection refused"
- Check server is running on specified host:port
- Verify firewall allows connection
- Try `telnet host port` to test connectivity

### "No audio chunks created"
- Server must send audio continuously
- Check audio format matches (44100Hz, mono, int16)
- Verify chunk duration accumulates enough data

### "Screenshots missing"
- Server must send screenshot messages (type 1)
- Check screenshot timing/interval
- Verify JPEG/PNG format is valid

### "Transcription failing"
- Ensure Whisper environment is activated
- Check audio file is valid WAV format
- Try different Whisper model (base, small, medium)

### "AI analysis stuck"
- Check Claude CLI is installed and authenticated
- Verify model name is correct
- Check API rate limits

## Integration with Existing Capture

The stream-based system works alongside other input methods:

**File-based:**
```bash
node src/orchestrator/meeting-monitor.js recording.mp4 30
```

**Window-based:**
```bash
python src/utils/window-audio-capture.py &
python src/utils/window-screenshot-capture.py 0x123 &
node src/orchestrator/meeting-monitor.js
```

**Stream-based:**
```bash
node src/orchestrator/stream-monitor.js --host server --port 9999
```

All three methods produce compatible output formats and can be processed the same way!

## Security Considerations

- **Network Security**: Use SSH tunnels or VPN for remote streams
- **Data Privacy**: Audio and screenshots contain sensitive meeting content
- **Access Control**: Limit who can connect to stream server
- **Encryption**: Consider TLS for sensitive meetings
- **Data Retention**: Delete captures after processing if not needed

## Next Steps

1. Set up your streaming server
2. Test with stream-receiver.js first
3. Try real-time analysis with stream-monitor.js
4. Review generated reports
5. Adjust chunk duration and model as needed

For more information, see [README.md](../README.md) and [Window Capture Guide](window-capture-guide.md).
