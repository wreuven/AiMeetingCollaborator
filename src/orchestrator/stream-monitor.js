#!/usr/bin/env node
/**
 * Stream Monitor - Real-time meeting analysis from stream server
 * Receives audio/screenshots from stream and processes them immediately
 */

const StreamReceiver = require('../utils/stream-receiver');
const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs').promises;
const path = require('path');

const execAsync = promisify(exec);

class StreamMonitor {
    constructor(options = {}) {
        this.host = options.host || 'localhost';
        this.port = options.port || 9999;
        this.outputDir = options.outputDir || 'tests/stream-capture';
        this.chunkDuration = options.chunkDuration || 30;
        this.model = options.model || 'claude-haiku-4.5';
        this.whisperModel = options.whisperModel || 'base';

        // Processing state
        this.processedChunks = new Set();
        this.isProcessing = false;
        this.analyses = [];

        // Stream receiver
        this.receiver = new StreamReceiver({
            host: this.host,
            port: this.port,
            outputDir: this.outputDir,
            chunkDuration: this.chunkDuration,
            onChunkReady: this.handleChunkReady.bind(this)
        });
    }

    async handleChunkReady(chunk) {
        if (chunk.type === 'audio') {
            console.log(`\n⚡ Processing audio chunk ${chunk.chunkNumber}...`);

            // Process this chunk (transcribe + analyze)
            await this.processChunk(chunk.chunkNumber, chunk.path);
        }
    }

    async processChunk(chunkNumber, audioPath) {
        // Skip if already processing
        if (this.processedChunks.has(chunkNumber) || this.isProcessing) {
            return;
        }

        this.isProcessing = true;
        this.processedChunks.add(chunkNumber);

        try {
            // Step 1: Transcribe audio
            const transcript = await this.transcribeChunk(audioPath);
            console.log(`   📝 Transcript (${transcript.length} chars): "${transcript.substring(0, 80)}..."`);

            // Step 2: Get screenshot path
            const timestamp = (chunkNumber - 1) * this.chunkDuration;
            const screenshotPath = path.join(
                this.outputDir,
                'screenshots',
                `chunk_${String(chunkNumber).padStart(2, '0')}_${timestamp}s.jpg`
            );

            // Step 3: Analyze with AI
            const analysis = await this.analyzeChunk(chunkNumber, transcript, screenshotPath);

            // Extract chunk name
            const chunkNameMatch = analysis.match(/##\s*Chunk Name\s*\n([^\n]+)/i);
            const chunkName = chunkNameMatch ? chunkNameMatch[1].trim() : `Chunk ${chunkNumber}`;

            // Store analysis
            this.analyses.push({
                chunk: chunkNumber,
                chunkName,
                timestamp: {
                    start: (chunkNumber - 1) * this.chunkDuration,
                    end: chunkNumber * this.chunkDuration
                },
                transcript,
                analysis,
                screenshotPath
            });

            console.log(`   ✅ Analysis complete: "${chunkName}"`);
            this.printLiveAnalysis(this.analyses[this.analyses.length - 1]);

        } catch (error) {
            console.error(`   ❌ Error processing chunk ${chunkNumber}:`, error.message);
        } finally {
            this.isProcessing = false;
        }
    }

    async transcribeChunk(audioPath) {
        const pythonCmd = '/home/ubuntu/whisper_env/bin/python';
        const transcribeScript = path.resolve(__dirname, '../utils/transcribe-audio.py');

        const { stdout } = await execAsync(
            `${pythonCmd} ${transcribeScript} "${audioPath}" --model ${this.whisperModel}`
        );

        // Parse JSON output
        const lines = stdout.trim().split('\n');
        const jsonLine = lines[lines.length - 1];
        const result = JSON.parse(jsonLine);

        return result.text;
    }

    async analyzeChunk(chunkNumber, transcript, screenshotPath) {
        // Check if screenshot exists
        const hasScreenshot = await fs.access(screenshotPath).then(() => true).catch(() => false);

        const prompt = hasScreenshot
            ? `You are analyzing chunk ${chunkNumber} of a live meeting/presentation.

**Audio Transcript (chunk ${chunkNumber}):**
"${transcript}"

**Your Task:**
1. First, provide a short 1-2 word name for this chunk based on its main topic
2. Then provide a 2-sentence description of what you see in the screenshot
3. Then provide CONCISE feedback (2-3 items max per category):

## Chunk Name
[1-2 words summarizing the main topic, e.g., "Teams Introduction" or "Sign In"]

## Screen Description
[2 sentences describing the visual content shown on screen]

## Questions to Ask
[2-3 challenging questions based on this segment]

## Concerns
[2-3 concerns or gaps in this segment]

## Ideas
[2-3 innovative extensions]

Keep each point to ONE sentence. Be specific to what was actually said and shown.`
            : `You are analyzing chunk ${chunkNumber} of a live meeting/presentation.

**Audio Transcript (chunk ${chunkNumber}):**
"${transcript}"

**Your Task:**
1. First, provide a short 1-2 word name for this chunk based on its main topic
2. Then provide CONCISE feedback (2-3 items max per category):

## Chunk Name
[1-2 words summarizing the main topic]

## Questions to Ask
[2-3 challenging questions based on this segment]

## Concerns
[2-3 concerns or gaps in this segment]

## Ideas
[2-3 innovative extensions]

Keep each point to ONE sentence. Be specific to what was actually said.`;

        const fullPrompt = hasScreenshot
            ? `${prompt}\n\nImage to analyze: ${screenshotPath}`
            : prompt;

        // Map model to Claude CLI format
        let claudeModel = 'haiku';
        if (this.model.includes('sonnet')) claudeModel = 'sonnet';
        else if (this.model.includes('opus')) claudeModel = 'opus';

        // Use echo + pipe to avoid escaping issues
        const cmd = `echo ${JSON.stringify(fullPrompt)} | claude --print --model ${claudeModel}`;

        const { stdout } = await execAsync(cmd, { maxBuffer: 2 * 1024 * 1024 });

        // Extract response (remove usage stats)
        const lines = stdout.split('\n');
        const responseLines = [];

        for (const line of lines) {
            if (line.includes('Total usage est:') || line.includes('Total duration')) {
                break;
            }
            responseLines.push(line);
        }

        return responseLines.join('\n').trim();
    }

    printLiveAnalysis(chunkData) {
        console.log('\n' + '─'.repeat(70));
        console.log(`📊 CHUNK ${chunkData.chunk}: ${chunkData.chunkName}`);
        console.log(`⏱️  ${chunkData.timestamp.start}s - ${chunkData.timestamp.end}s`);
        console.log('─'.repeat(70));

        // Extract sections for display
        const sections = {
            'Chunk Name': /##\s*Chunk Name\s*\n([^\n]+)/i,
            'Screen Description': /##\s*Screen Description\s*\n([\s\S]*?)(?=##|$)/i,
            'Questions': /##\s*Questions to Ask\s*\n([\s\S]*?)(?=##|$)/i,
            'Concerns': /##\s*Concerns\s*\n([\s\S]*?)(?=##|$)/i,
            'Ideas': /##\s*Ideas\s*\n([\s\S]*?)(?=##|$)/i
        };

        for (const [title, regex] of Object.entries(sections)) {
            const match = chunkData.analysis.match(regex);
            if (match && match[1].trim()) {
                const content = match[1].trim().split('\n').slice(0, 3).join('\n   ');
                console.log(`\n${title}:`);
                console.log(`   ${content}`);
            }
        }

        console.log('─'.repeat(70));
    }

    async generateFinalReport() {
        console.log('\n' + '='.repeat(70));
        console.log('📄 GENERATING FINAL REPORT');
        console.log('='.repeat(70));

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const reportPath = path.join(this.outputDir, `stream-analysis-${timestamp}.md`);

        let report = `# Live Meeting Analysis Report

**Generated:** ${new Date().toLocaleString()}
**Stream Source:** ${this.host}:${this.port}
**Chunk Duration:** ${this.chunkDuration} seconds
**Total Chunks:** ${this.analyses.length}
**Model Used:** ${this.model}

---

`;

        for (const chunk of this.analyses) {
            const chunkTitle = `Chunk ${chunk.chunk}: ${chunk.chunkName} (Seconds ${chunk.timestamp.start}-${chunk.timestamp.end})`;

            report += `
## ${chunkTitle}

### Transcript
> ${chunk.transcript}

### AI Analysis

${chunk.analysis}

---

`;
        }

        report += `
## Summary

- **Total Duration:** ~${this.analyses.length * this.chunkDuration} seconds
- **Chunks Processed:** ${this.analyses.length}
- **Model:** ${this.model}

---

*Generated by Stream Monitor*
*Transcription: OpenAI Whisper (${this.whisperModel})*
*Analysis: ${this.model}*
`;

        await fs.writeFile(reportPath, report);
        console.log(`\n✅ Report saved: ${reportPath}`);

        return reportPath;
    }

    async start() {
        console.log('='.repeat(70));
        console.log('🎬 STREAM MONITOR - Real-time Meeting Analysis');
        console.log('='.repeat(70));
        console.log(`Stream: ${this.host}:${this.port}`);
        console.log(`Output: ${this.outputDir}`);
        console.log(`Chunk Duration: ${this.chunkDuration}s`);
        console.log(`Model: ${this.model}`);
        console.log('='.repeat(70));
        console.log();

        try {
            // Start receiving stream
            const receivePromise = this.receiver.start();

            // Wait for completion
            await receivePromise;

            // Generate final report
            await this.generateFinalReport();

            console.log('\n✅ Stream monitoring complete');

        } catch (error) {
            console.error('\n❌ Error:', error.message);
            throw error;
        }
    }
}

// CLI usage
if (require.main === module) {
    const args = process.argv.slice(2);

    if (args.includes('--help') || args.includes('-h')) {
        console.log(`
Stream Monitor - Real-time meeting analysis from stream server

Usage:
  node stream-monitor.js [options]

Options:
  --host HOST          Server host (default: localhost)
  --port PORT          Server port (default: 9999)
  --output-dir DIR     Output directory (default: tests/stream-capture)
  --chunk-duration N   Audio chunk duration (default: 30)
  --model MODEL        AI model (default: claude-haiku-4.5)
  --whisper MODEL      Whisper model (default: base)
  --help, -h           Show this help

Examples:
  # Monitor stream from local server
  node stream-monitor.js

  # Monitor from remote server
  node stream-monitor.js --host 192.168.1.100 --port 9999

  # Use different model and chunk duration
  node stream-monitor.js --model claude-sonnet-4.5 --chunk-duration 15
`);
        process.exit(0);
    }

    const options = {
        host: args.includes('--host') ? args[args.indexOf('--host') + 1] : 'localhost',
        port: args.includes('--port') ? parseInt(args[args.indexOf('--port') + 1]) : 9999,
        outputDir: args.includes('--output-dir') ? args[args.indexOf('--output-dir') + 1] : 'tests/stream-capture',
        chunkDuration: args.includes('--chunk-duration') ? parseInt(args[args.indexOf('--chunk-duration') + 1]) : 30,
        model: args.includes('--model') ? args[args.indexOf('--model') + 1] : 'claude-haiku-4.5',
        whisperModel: args.includes('--whisper') ? args[args.indexOf('--whisper') + 1] : 'base'
    };

    const monitor = new StreamMonitor(options);
    monitor.start().catch((error) => {
        console.error('\n❌ Fatal error:', error);
        process.exit(1);
    });
}

module.exports = StreamMonitor;
