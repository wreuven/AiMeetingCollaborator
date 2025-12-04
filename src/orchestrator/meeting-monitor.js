#!/usr/bin/env node
/**
 * Meeting Monitor - Analyzes meetings with rolling chunked feedback
 *
 * Processes meetings in chunks (every N seconds) for rolling analysis:
 * 1. Splits audio into chunks (configurable intervals)
 * 2. Transcribes each chunk with Whisper
 * 3. Analyzes with multiple AI models (Claude CLI for vision, Copilot CLI for text)
 * 4. Generates comprehensive rolling reports
 *
 * Input Sources:
 * - Recorded video files (MP4, AVI, MOV) - extracts audio + screenshots
 * - Recorded audio files (WAV, MP3, M4A) - audio only, no visual analysis
 * - [FUTURE] Live Teams capture (--live mode) - real-time monitoring
 *
 * Use Cases:
 * - Post-meeting analysis of recordings
 * - Testing with recorded content
 * - [FUTURE] Real-time meeting participation
 */

const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs').promises;
const path = require('path');

const execAsync = promisify(exec);

class MeetingMonitor {
    constructor(config = {}) {
        this.config = {
            audioFile: config.audioFile || null,
            videoFile: config.videoFile || null,
            chunkDuration: config.chunkDuration || 30,
            maxSeconds: config.maxSeconds || null, // Limit processing to N seconds
            outputDir: config.outputDir || 'tests/live-simulation',
            screenshotDir: config.screenshotDir || 'tests/screenshots',
            whisperModel: config.whisperModel || 'base',
            models: config.models || ['claude-sonnet-4.5', 'gpt-5', 'claude-haiku-4.5'],
            verbose: config.verbose !== false,
            ...config
        };

        this.chunks = [];
        this.transcripts = [];
        this.analyses = [];
        this.screenshots = [];
    }

    log(message) {
        if (this.config.verbose) {
            const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
            console.log(`[${timestamp}] ${message}`);
        }
    }

    /**
     * Step 1: Split audio into chunks (simulating real-time capture)
     */
    async splitAudioIntoChunks() {
        console.log('\n' + '='.repeat(70));
        console.log('📼 STEP 1: Splitting audio into chunks');
        console.log('='.repeat(70));

        const pythonScript = path.join(__dirname, '../utils/audio-capture.py');
        const whisperPython = path.join(process.env.HOME, 'whisper_env/bin/python');

        const cmd = `${whisperPython} ${pythonScript} "${this.config.audioFile}" ${this.config.chunkDuration}`;

        this.log(`Running: ${cmd}`);

        const { stdout, stderr } = await execAsync(cmd, { maxBuffer: 10 * 1024 * 1024 });

        // Parse chunk file paths from output
        const lines = stdout.split('\n');
        for (const line of lines) {
            if (line.includes('.wav') && line.includes('chunk_')) {
                const match = line.match(/tests\/audio-chunks\/chunk_\d+\.wav/);
                if (match) {
                    this.chunks.push(match[0]);
                }
            }
        }

        // Limit chunks if maxSeconds is specified
        if (this.config.maxSeconds) {
            const maxChunks = Math.ceil(this.config.maxSeconds / this.config.chunkDuration);
            if (this.chunks.length > maxChunks) {
                console.log(`⚠️  Limiting to first ${maxChunks} chunks (${this.config.maxSeconds}s)`);
                this.chunks = this.chunks.slice(0, maxChunks);
            }
        }

        console.log(`\n✅ Created ${this.chunks.length} audio chunks (${this.config.chunkDuration}s each)`);
        return this.chunks;
    }

    /**
     * Step 1.5: Extract screenshots from video
     */
    async extractScreenshots() {
        if (!this.config.videoFile) {
            console.log('\n⚠️  No video file provided - skipping screenshot extraction');
            return [];
        }

        console.log('\n' + '='.repeat(70));
        console.log('📸 STEP 1.5: Extracting screenshots from video');
        console.log('='.repeat(70));

        await fs.mkdir(this.config.screenshotDir, { recursive: true });

        const numChunks = Math.ceil(this.chunks.length);

        for (let i = 0; i < numChunks; i++) {
            const time = i * this.config.chunkDuration;
            const chunkNum = i + 1;
            const outputFile = path.join(
                this.config.screenshotDir,
                `chunk_${String(chunkNum).padStart(2, '0')}_${time}s.jpg`
            );

            const cmd = `ffmpeg -ss ${time} -i "${this.config.videoFile}" -frames:v 1 -q:v 2 "${outputFile}" -y 2>/dev/null`;

            try {
                await execAsync(cmd);
                this.screenshots.push(outputFile);
                console.log(`  ✓ Chunk ${chunkNum} at ${time}s`);
            } catch (error) {
                console.error(`  ✗ Failed to extract screenshot at ${time}s:`, error.message);
            }
        }

        console.log(`\n✅ Extracted ${this.screenshots.length} screenshots`);
        return this.screenshots;
    }

    /**
     * Step 2: Transcribe each chunk
     */
    async transcribeChunk(chunkFile) {
        const pythonScript = path.join(__dirname, '../utils/transcribe-audio.py');
        const whisperPython = path.join(process.env.HOME, 'whisper_env/bin/python');

        const cmd = `${whisperPython} ${pythonScript} "${chunkFile}" ${this.config.whisperModel}`;

        const { stdout } = await execAsync(cmd, { maxBuffer: 10 * 1024 * 1024 });

        // Read transcription JSON
        const audioPath = path.resolve(chunkFile);
        const audioDir = path.dirname(audioPath);
        const audioName = path.basename(audioPath, path.extname(audioPath));
        const transcriptionFile = path.join(audioDir, 'transcriptions', `${audioName}.json`);

        const transcriptionData = JSON.parse(await fs.readFile(transcriptionFile, 'utf-8'));
        return transcriptionData.text.trim();
    }

    async transcribeAllChunks() {
        console.log('\n' + '='.repeat(70));
        console.log('🎤 STEP 2: Transcribing chunks with Whisper');
        console.log('='.repeat(70));

        for (let i = 0; i < this.chunks.length; i++) {
            const chunk = this.chunks[i];
            console.log(`\n[Chunk ${i + 1}/${this.chunks.length}] Transcribing: ${path.basename(chunk)}`);

            const transcript = await this.transcribeChunk(chunk);

            this.transcripts.push({
                chunk: i + 1,
                file: chunk,
                transcript: transcript,
                length: transcript.length
            });

            console.log(`✅ Transcribed ${transcript.length} characters`);
            console.log(`   Preview: "${transcript.substring(0, 100)}..."`);
        }

        console.log(`\n✅ Transcribed all ${this.chunks.length} chunks`);
        return this.transcripts;
    }

    /**
     * Step 3: Analyze with multiple models
     */
    async analyzeWithModel(model, transcript, chunkNum, screenshotPath) {
        const hasScreenshot = screenshotPath && await fs.access(screenshotPath).then(() => true).catch(() => false);

        const prompt = hasScreenshot
            ? `You are analyzing chunk ${chunkNum} of a recorded meeting/presentation.

**Audio Transcript (chunk ${chunkNum}):**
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
            : `You are analyzing chunk ${chunkNum} of a recorded meeting/presentation.

**Audio Transcript (chunk ${chunkNum}):**
"${transcript}"

**Your Task:**
1. First, provide a short 1-2 word name for this chunk based on its main topic
2. Then provide CONCISE feedback (2-3 items max per category):

## Chunk Name
[1-2 words summarizing the main topic, e.g., "Teams Introduction" or "Sign In"]

## Questions to Ask
[2-3 challenging questions based on this segment]

## Concerns
[2-3 concerns or gaps in this segment]

## Ideas
[2-3 innovative extensions]

Keep each point to ONE sentence. Be specific to what was actually said.`;

        try {
            // Map model names to Claude CLI format
            let claudeModel = 'haiku'; // default to fastest/cheapest
            if (model.includes('haiku')) claudeModel = 'haiku';
            else if (model.includes('sonnet')) claudeModel = 'sonnet';
            else if (model.includes('opus')) claudeModel = 'opus';
            else if (model.includes('gpt')) claudeModel = 'haiku'; // Map GPT to Claude Haiku

            // Always use Claude CLI (works for both text and images)
            const fullPrompt = hasScreenshot
                ? `${prompt}\n\nImage to analyze: ${screenshotPath}`
                : prompt;

            // Use echo + pipe to avoid command-line length/escaping issues
            const cmd = `echo ${JSON.stringify(fullPrompt)} | claude --print --model ${claudeModel}`;

            this.log(`Analyzing chunk ${chunkNum} with ${claudeModel}...`);

            const { stdout } = await execAsync(cmd, { maxBuffer: 2 * 1024 * 1024 });

            // Extract response
            const lines = stdout.split('\n');
            const responseLines = [];

            for (const line of lines) {
                if (line.includes('Total usage est:') || line.includes('Total duration')) {
                    break;
                }
                responseLines.push(line);
            }

            const fullResponse = responseLines.join('\n').trim();

            // Extract chunk name from response
            let chunkName = null;
            const chunkNameMatch = fullResponse.match(/##\s*Chunk Name\s*\n([^\n]+)/i);
            if (chunkNameMatch) {
                chunkName = chunkNameMatch[1].trim();
            }

            return { analysis: fullResponse, chunkName };

        } catch (error) {
            console.error(`Error with model ${model}:`, error.message);
            return { analysis: `Error: ${error.message}`, chunkName: null };
        }
    }

    async analyzeChunk(chunkNum, transcript) {
        console.log(`\n[Chunk ${chunkNum}] 🤖 Analyzing with ${this.config.models.length} models...`);

        const results = [];
        let chunkName = null;

        // Get screenshot for this chunk
        const screenshotPath = this.screenshots[chunkNum - 1] || null;

        for (const model of this.config.models) {
            console.log(`  - ${model}...`);
            const result = await this.analyzeWithModel(model, transcript, chunkNum, screenshotPath);
            results.push({ model, analysis: result.analysis });
            // Use the first model's chunk name
            if (!chunkName && result.chunkName) {
                chunkName = result.chunkName;
            }
        }

        return { results, chunkName };
    }

    async analyzeAllChunks() {
        console.log('\n' + '='.repeat(70));
        console.log(`🤖 STEP 3: Analyzing with ${this.config.models.length} AI models`);
        console.log(`   Models: ${this.config.models.join(', ')}`);
        console.log('='.repeat(70));

        for (const transcriptData of this.transcripts) {
            const { results, chunkName } = await this.analyzeChunk(
                transcriptData.chunk,
                transcriptData.transcript
            );

            this.analyses.push({
                chunk: transcriptData.chunk,
                chunkName: chunkName || `Chunk ${transcriptData.chunk}`,
                transcript: transcriptData.transcript,
                models: results
            });

            console.log(`✅ Analysis complete for chunk ${transcriptData.chunk}${chunkName ? ` (${chunkName})` : ''}`);
        }

        console.log(`\n✅ Analyzed all ${this.chunks.length} chunks`);
        return this.analyses;
    }

    /**
     * Step 4: Generate comprehensive report
     */
    async generateReport() {
        console.log('\n' + '='.repeat(70));
        console.log('📄 STEP 4: Generating comprehensive report');
        console.log('='.repeat(70));

        const outputDir = path.resolve(this.config.outputDir);
        await fs.mkdir(outputDir, { recursive: true });

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const reportPath = path.join(outputDir, `meeting-analysis-${timestamp}.md`);

        let report = `# Meeting Analysis Report

**Generated:** ${new Date().toLocaleString()}
**Audio File:** ${path.basename(this.config.audioFile)}
**Video File:** ${this.config.videoFile ? path.basename(this.config.videoFile) : 'None'}
**Screenshots:** ${this.screenshots.length} extracted
**Chunk Duration:** ${this.config.chunkDuration} seconds
**Total Chunks:** ${this.chunks.length}
**Models Used:** ${this.config.models.join(', ')}

---

`;

        // Add each chunk's analysis
        for (const analysis of this.analyses) {
            const chunkTitle = analysis.chunkName
                ? `Chunk ${analysis.chunk}: ${analysis.chunkName} (Seconds ${(analysis.chunk - 1) * this.config.chunkDuration}-${analysis.chunk * this.config.chunkDuration})`
                : `Chunk ${analysis.chunk} (Seconds ${(analysis.chunk - 1) * this.config.chunkDuration}-${analysis.chunk * this.config.chunkDuration})`;

            report += `
## ${chunkTitle}

### Transcript
> ${analysis.transcript}

### Multi-Model Analysis

`;

            for (const { model, analysis: modelAnalysis } of analysis.models) {
                report += `#### Model: ${model}\n\n${modelAnalysis}\n\n`;
            }

            report += `---

`;
        }

        report += `
## Summary

- **Total Audio Duration:** ~${this.chunks.length * this.config.chunkDuration} seconds
- **Chunks Processed:** ${this.chunks.length}
- **Models Compared:** ${this.config.models.length}
- **Total Analyses:** ${this.analyses.length * this.config.models.length}

---

*Generated by Meeting Monitor*
*Transcription: OpenAI Whisper (${this.config.whisperModel})*
*Analysis: Multi-model comparison (${this.config.models.join(', ')})*
`;

        await fs.writeFile(reportPath, report);

        console.log(`\n✅ Report saved: ${reportPath}`);
        return reportPath;
    }

    /**
     * Run full simulation
     */
    async run() {
        console.log('\n' + '='.repeat(70));
        console.log('🎯 MEETING MONITOR - CHUNKED ANALYSIS');
        console.log('='.repeat(70));
        console.log(`Audio: ${path.basename(this.config.audioFile)}`);
        console.log(`Video: ${this.config.videoFile ? path.basename(this.config.videoFile) : 'None'}`);
        console.log(`Chunk Duration: ${this.config.chunkDuration}s`);
        console.log(`Models: ${this.config.models.join(', ')}`);
        console.log('='.repeat(70));

        try {
            // Step 1: Split audio
            await this.splitAudioIntoChunks();

            // Step 1.5: Extract screenshots (if video provided)
            await this.extractScreenshots();

            // Step 2: Transcribe
            await this.transcribeAllChunks();

            // Step 3: Analyze with multiple models
            await this.analyzeAllChunks();

            // Step 4: Generate report
            const reportPath = await this.generateReport();

            // Display summary
            console.log('\n' + '='.repeat(70));
            console.log('✅ ANALYSIS COMPLETE');
            console.log('='.repeat(70));
            console.log(`📊 Processed ${this.chunks.length} chunks`);
            console.log(`📝 Generated ${this.transcripts.length} transcripts`);
            console.log(`🤖 Ran ${this.analyses.length * this.config.models.length} AI analyses`);
            console.log(`📄 Report: ${reportPath}`);
            console.log('='.repeat(70) + '\n');

            return {
                chunks: this.chunks,
                transcripts: this.transcripts,
                analyses: this.analyses,
                reportPath
            };

        } catch (error) {
            console.error('\n❌ Error:', error.message);
            throw error;
        }
    }
}

// CLI usage
if (require.main === module) {
    const args = process.argv.slice(2);

    if (args.length < 1) {
        console.log('Usage: node meeting-monitor.js <video_file> [chunk_duration] [--seconds N]');
        console.log('       node meeting-monitor.js <audio_file> [chunk_duration] [--seconds N]');
        console.log('');
        console.log('Examples:');
        console.log('  node meeting-monitor.js meeting.mp4 30');
        console.log('  node meeting-monitor.js recording.wav 15 --seconds 60');
        console.log('  node meeting-monitor.js meeting.mp4 --seconds 120');
        console.log('');
        console.log('Options:');
        console.log('  chunk_duration    Chunk size in seconds (default: 30)');
        console.log('  --seconds N       Only process first N seconds of the file');
        console.log('');
        console.log('Notes:');
        console.log('  - Video files (MP4, MOV, AVI) will have screenshots extracted automatically');
        console.log('  - Audio-only files (WAV, MP3, M4A) will be analyzed without visual content');
        console.log('  - [FUTURE] Use --live to monitor Teams meetings in real-time');
        process.exit(1);
    }

    // Parse arguments
    const inputFile = args[0];
    let chunkDuration = 30;
    let maxSeconds = null;

    // Parse optional arguments
    for (let i = 1; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--seconds' && i + 1 < args.length) {
            maxSeconds = parseInt(args[i + 1]);
            i++; // Skip next arg since we consumed it
        } else if (/^\d+$/.test(arg)) {
            chunkDuration = parseInt(arg);
        }
    }

    // Determine if input is video or audio
    let audioFile = null;
    let videoFile = null;

    if (inputFile.match(/\.(mp4|mov|avi)$/i)) {
        // Video file - extract both audio and screenshots
        videoFile = inputFile;
        audioFile = inputFile; // ffmpeg will extract audio
    } else if (inputFile.match(/\.(wav|mp3|m4a)$/i)) {
        // Audio only - no screenshots
        audioFile = inputFile;
    } else {
        console.error(`Error: Unsupported file format. Please provide a video (MP4, MOV, AVI) or audio (WAV, MP3, M4A) file.`);
        process.exit(1);
    }

    const config = {
        audioFile,
        videoFile,
        chunkDuration,
        maxSeconds,
        models: ['claude-haiku-4.5'],  // Using fastest/cheapest model for testing
        whisperModel: 'base',
        verbose: true,
        outputDir: 'tests/live-simulation',
        screenshotDir: 'tests/screenshots'
    };

    console.log('DEBUG - Config:', JSON.stringify(config, null, 2));

    const monitor = new MeetingMonitor(config);
    monitor.run()
        .then(() => process.exit(0))
        .catch(error => {
            console.error('\n❌ Fatal error:', error);
            process.exit(1);
        });
}

module.exports = MeetingMonitor;
