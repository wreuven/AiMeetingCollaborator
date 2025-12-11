#!/usr/bin/env node
/**
 * Stream Receiver - Receives audio and screenshots from stream server
 * Compatible with the streaming protocol from stream-client.py
 *
 * Protocol Format:
 * 1. Initial: 4 bytes (length) + JSON window info
 * 2. Messages: 1 byte (type) + 4 bytes (length) + data
 *    - Type 0 = Audio (44100Hz, mono, int16 PCM)
 *    - Type 1 = Screenshot (JPEG/PNG bytes)
 */

const net = require('net');
const fs = require('fs').promises;
const path = require('path');
const { Writable } = require('stream');

class StreamReceiver {
    constructor(options = {}) {
        this.host = options.host || 'localhost';
        this.port = options.port || 9999;
        this.outputDir = options.outputDir || 'tests/stream-capture';
        this.audioDir = path.join(this.outputDir, 'audio-chunks');
        this.screenshotDir = path.join(this.outputDir, 'screenshots');
        this.chunkDuration = options.chunkDuration || 30; // seconds

        // Audio configuration (must match server: 44100Hz, mono, int16)
        this.sampleRate = 44100;
        this.channels = 1;
        this.bytesPerSample = 2; // int16 = 2 bytes
        this.bytesPerSecond = this.sampleRate * this.channels * this.bytesPerSample;
        this.bytesPerChunk = this.bytesPerSecond * this.chunkDuration;

        // State
        this.socket = null;
        this.windowInfo = null;
        this.currentAudioChunk = Buffer.alloc(0);
        this.chunkNumber = 0;
        this.screenshotNumber = 0;
        this.isReceiving = false;

        // Statistics
        this.stats = {
            audioChunksReceived: 0,
            screenshotsReceived: 0,
            audioBytesSaved: 0,
            screenshotBytesSaved: 0,
            startTime: null
        };

        // Callback for when a chunk is ready
        this.onChunkReady = options.onChunkReady || null;
    }

    async initialize() {
        console.log('📁 Initializing stream receiver...');
        await fs.mkdir(this.audioDir, { recursive: true });
        await fs.mkdir(this.screenshotDir, { recursive: true });
        console.log(`   Audio: ${this.audioDir}`);
        console.log(`   Screenshots: ${this.screenshotDir}`);
    }

    async connect() {
        console.log(`🔌 Connecting to ${this.host}:${this.port}...`);

        return new Promise((resolve, reject) => {
            this.socket = net.createConnection(this.port, this.host, () => {
                console.log('✅ Connected to stream server');
                this.isReceiving = true;
                this.stats.startTime = Date.now();
                resolve();
            });

            this.socket.on('error', (err) => {
                console.error('❌ Connection error:', err.message);
                reject(err);
            });

            this.socket.on('close', () => {
                console.log('🔌 Connection closed');
                this.isReceiving = false;
                this.printStats();
            });

            this.setupDataHandler();
        });
    }

    setupDataHandler() {
        let buffer = Buffer.alloc(0);
        let state = 'WINDOW_INFO_LENGTH';
        let expectedLength = 4;
        let messageType = null;

        this.socket.on('data', (chunk) => {
            buffer = Buffer.concat([buffer, chunk]);

            while (buffer.length >= expectedLength) {
                switch (state) {
                    case 'WINDOW_INFO_LENGTH':
                        expectedLength = buffer.readUInt32BE(0);
                        buffer = buffer.slice(4);
                        state = 'WINDOW_INFO_DATA';
                        break;

                    case 'WINDOW_INFO_DATA':
                        this.windowInfo = JSON.parse(buffer.slice(0, expectedLength).toString());
                        console.log(`📋 Window: ${this.windowInfo.title || 'Unknown'}`);
                        buffer = buffer.slice(expectedLength);
                        state = 'MESSAGE_TYPE';
                        expectedLength = 1;
                        break;

                    case 'MESSAGE_TYPE':
                        messageType = buffer.readUInt8(0);
                        buffer = buffer.slice(1);
                        state = 'MESSAGE_LENGTH';
                        expectedLength = 4;
                        break;

                    case 'MESSAGE_LENGTH':
                        expectedLength = buffer.readUInt32BE(0);
                        buffer = buffer.slice(4);
                        state = 'MESSAGE_DATA';
                        break;

                    case 'MESSAGE_DATA':
                        const data = buffer.slice(0, expectedLength);
                        buffer = buffer.slice(expectedLength);

                        if (messageType === 0) {
                            this.handleAudioData(data);
                        } else if (messageType === 1) {
                            this.handleScreenshotData(data);
                        } else {
                            console.warn(`⚠️  Unknown message type: ${messageType}`);
                        }

                        state = 'MESSAGE_TYPE';
                        expectedLength = 1;
                        break;
                }
            }
        });
    }

    async handleAudioData(data) {
        // Accumulate audio data
        this.currentAudioChunk = Buffer.concat([this.currentAudioChunk, data]);

        // Check if we have enough for a complete chunk
        if (this.currentAudioChunk.length >= this.bytesPerChunk) {
            await this.saveAudioChunk();
        }
    }

    async saveAudioChunk() {
        this.chunkNumber++;
        const chunkFilename = `chunk_${String(this.chunkNumber).padStart(3, '0')}.wav`;
        const chunkPath = path.join(this.audioDir, chunkFilename);

        // Extract exactly one chunk's worth of data
        const chunkData = this.currentAudioChunk.slice(0, this.bytesPerChunk);
        const remainder = this.currentAudioChunk.slice(this.bytesPerChunk);

        // Create WAV file with header
        const wavBuffer = this.createWavBuffer(chunkData);

        await fs.writeFile(chunkPath, wavBuffer);

        this.stats.audioChunksReceived++;
        this.stats.audioBytesSaved += wavBuffer.length;

        console.log(`🎤 Audio chunk ${this.chunkNumber} saved (${(wavBuffer.length / 1024).toFixed(1)} KB)`);

        // Keep remainder for next chunk
        this.currentAudioChunk = remainder;

        // Notify callback if registered
        if (this.onChunkReady) {
            this.onChunkReady({
                type: 'audio',
                chunkNumber: this.chunkNumber,
                path: chunkPath,
                duration: this.chunkDuration
            });
        }
    }

    createWavBuffer(audioData) {
        // Create WAV file header
        const wavHeader = Buffer.alloc(44);

        // "RIFF" chunk descriptor
        wavHeader.write('RIFF', 0);
        wavHeader.writeUInt32LE(36 + audioData.length, 4); // File size - 8
        wavHeader.write('WAVE', 8);

        // "fmt " sub-chunk
        wavHeader.write('fmt ', 12);
        wavHeader.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
        wavHeader.writeUInt16LE(1, 20); // AudioFormat (1 for PCM)
        wavHeader.writeUInt16LE(this.channels, 22); // NumChannels
        wavHeader.writeUInt32LE(this.sampleRate, 24); // SampleRate
        wavHeader.writeUInt32LE(this.bytesPerSecond, 28); // ByteRate
        wavHeader.writeUInt16LE(this.channels * this.bytesPerSample, 32); // BlockAlign
        wavHeader.writeUInt16LE(this.bytesPerSample * 8, 34); // BitsPerSample

        // "data" sub-chunk
        wavHeader.write('data', 36);
        wavHeader.writeUInt32LE(audioData.length, 40);

        return Buffer.concat([wavHeader, audioData]);
    }

    async handleScreenshotData(data) {
        this.screenshotNumber++;
        const timestamp = (this.screenshotNumber - 1) * this.chunkDuration;
        const filename = `chunk_${String(this.screenshotNumber).padStart(2, '0')}_${timestamp}s.jpg`;
        const filepath = path.join(this.screenshotDir, filename);

        await fs.writeFile(filepath, data);

        this.stats.screenshotsReceived++;
        this.stats.screenshotBytesSaved += data.length;

        console.log(`📸 Screenshot ${this.screenshotNumber} saved (${(data.length / 1024).toFixed(1)} KB)`);

        // Notify callback if registered
        if (this.onChunkReady) {
            this.onChunkReady({
                type: 'screenshot',
                chunkNumber: this.screenshotNumber,
                path: filepath,
                timestamp: timestamp
            });
        }
    }

    printStats() {
        const duration = (Date.now() - this.stats.startTime) / 1000;

        console.log('\n' + '='.repeat(70));
        console.log('📊 STREAM RECEPTION STATISTICS');
        console.log('='.repeat(70));
        console.log(`Duration: ${duration.toFixed(1)}s`);
        console.log(`Audio chunks: ${this.stats.audioChunksReceived}`);
        console.log(`Screenshots: ${this.stats.screenshotsReceived}`);
        console.log(`Audio data: ${(this.stats.audioBytesSaved / 1024 / 1024).toFixed(2)} MB`);
        console.log(`Screenshot data: ${(this.stats.screenshotBytesSaved / 1024 / 1024).toFixed(2)} MB`);
        console.log(`Total: ${((this.stats.audioBytesSaved + this.stats.screenshotBytesSaved) / 1024 / 1024).toFixed(2)} MB`);
        console.log('='.repeat(70));
    }

    async start() {
        try {
            await this.initialize();
            await this.connect();

            // Keep process alive
            return new Promise((resolve) => {
                this.socket.on('close', resolve);

                // Handle graceful shutdown
                process.on('SIGINT', () => {
                    console.log('\n⚠️  Shutting down...');
                    if (this.currentAudioChunk.length > 0) {
                        console.log('💾 Saving partial audio chunk...');
                        this.saveAudioChunk().then(() => {
                            this.socket.destroy();
                            resolve();
                        });
                    } else {
                        this.socket.destroy();
                        resolve();
                    }
                });
            });
        } catch (error) {
            console.error('❌ Error:', error.message);
            throw error;
        }
    }
}

// CLI usage
if (require.main === module) {
    const args = process.argv.slice(2);

    if (args.includes('--help') || args.includes('-h')) {
        console.log(`
Stream Receiver - Receive audio and screenshots from stream server

Usage:
  node stream-receiver.js [options]

Options:
  --host HOST          Server host (default: localhost)
  --port PORT          Server port (default: 9999)
  --output-dir DIR     Output directory (default: tests/stream-capture)
  --chunk-duration N   Audio chunk duration in seconds (default: 30)
  --help, -h           Show this help

Examples:
  # Receive from local server
  node stream-receiver.js

  # Receive from remote server
  node stream-receiver.js --host 192.168.1.100 --port 9999

  # Custom output and chunk duration
  node stream-receiver.js --output-dir my-capture --chunk-duration 15
`);
        process.exit(0);
    }

    const options = {
        host: args.includes('--host') ? args[args.indexOf('--host') + 1] : 'localhost',
        port: args.includes('--port') ? parseInt(args[args.indexOf('--port') + 1]) : 9999,
        outputDir: args.includes('--output-dir') ? args[args.indexOf('--output-dir') + 1] : 'tests/stream-capture',
        chunkDuration: args.includes('--chunk-duration') ? parseInt(args[args.indexOf('--chunk-duration') + 1]) : 30
    };

    console.log('='.repeat(70));
    console.log('🎬 STREAM RECEIVER');
    console.log('='.repeat(70));
    console.log(`Host: ${options.host}:${options.port}`);
    console.log(`Output: ${options.outputDir}`);
    console.log(`Chunk Duration: ${options.chunkDuration}s`);
    console.log('='.repeat(70));
    console.log();

    const receiver = new StreamReceiver(options);
    receiver.start().then(() => {
        console.log('\n✅ Stream reception complete');
    }).catch((error) => {
        console.error('\n❌ Fatal error:', error);
        process.exit(1);
    });
}

module.exports = StreamReceiver;
