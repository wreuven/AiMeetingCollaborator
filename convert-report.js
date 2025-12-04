#!/usr/bin/env node
/**
 * Convert markdown report to comprehensive HTML
 */

const fs = require('fs');
const path = require('path');

const mdFile = process.argv[2] || 'tests/live-simulation/live-simulation-2025-12-04T13-46-54-204Z.md';
const outputFile = 'tests/live-simulation/complete-analysis-report.html';

// Read markdown content
const content = fs.readFileSync(mdFile, 'utf-8');

// Parse chunks
const chunks = [];
const lines = content.split('\n');

let currentChunk = null;
let currentModel = null;
let currentSection = null;
let sectionContent = [];

for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Detect chunk header (with optional chunk name)
    // Format: "## Chunk 1: Name (Seconds 0-30)" or "## Chunk 1 (Seconds 0-30)"
    if (line.match(/^## Chunk (\d+)(?:: ([^(]+))? \(Seconds (\d+)-(\d+)\)/)) {
        // Save current section and model before pushing chunk
        if (currentModel && currentChunk) {
            if (currentSection === 'questions') currentModel.questions = sectionContent.filter(s => s.trim());
            if (currentSection === 'concerns') currentModel.concerns = sectionContent.filter(s => s.trim());
            if (currentSection === 'ideas') currentModel.ideas = sectionContent.filter(s => s.trim());
            currentChunk.models.push(currentModel);
        }
        if (currentChunk) chunks.push(currentChunk);
        const match = line.match(/^## Chunk (\d+)(?:: ([^(]+))? \(Seconds (\d+)-(\d+)\)/);
        currentChunk = {
            number: parseInt(match[1]),
            name: match[2] ? match[2].trim() : null,
            start: parseInt(match[3]),
            end: parseInt(match[4]),
            transcript: '',
            models: []
        };
        currentModel = null;
        currentSection = null;
        sectionContent = [];
    }

    // Detect transcript
    else if (line === '### Transcript' && currentChunk) {
        currentSection = 'transcript';
    }
    else if (currentSection === 'transcript' && line.startsWith('> ') && currentChunk) {
        currentChunk.transcript += line.substring(2) + ' ';
    }

    // Detect model
    else if (line.match(/^#### Model: (.+)/) && currentChunk) {
        // Save current section before pushing model
        if (currentModel) {
            if (currentSection === 'questions') currentModel.questions = sectionContent.filter(s => s.trim());
            if (currentSection === 'concerns') currentModel.concerns = sectionContent.filter(s => s.trim());
            if (currentSection === 'ideas') currentModel.ideas = sectionContent.filter(s => s.trim());
            currentChunk.models.push(currentModel);
        }
        const modelMatch = line.match(/^#### Model: (.+)/);
        currentModel = {
            name: modelMatch[1],
            screenDescription: '',
            questions: [],
            concerns: [],
            ideas: []
        };
        currentSection = null;
        sectionContent = [];
    }

    // Detect sections
    else if (line === '## Screen Description' && currentModel) {
        currentSection = 'screenDescription';
        sectionContent = [];
    }
    else if (line === '## Questions to Ask' && currentModel) {
        if (currentSection === 'screenDescription') currentModel.screenDescription = sectionContent.join(' ').trim();
        currentSection = 'questions';
        sectionContent = [];
    }
    else if (line === '## Concerns' && currentModel) {
        if (currentSection === 'questions') currentModel.questions = sectionContent.filter(s => s.trim());
        currentSection = 'concerns';
        sectionContent = [];
    }
    else if (line === '## Ideas' && currentModel) {
        if (currentSection === 'concerns') currentModel.concerns = sectionContent.filter(s => s.trim());
        currentSection = 'ideas';
        sectionContent = [];
    }

    // Collect section content
    else if (currentSection === 'screenDescription' && line.trim() && !line.startsWith('#')) {
        sectionContent.push(line.trim());
    }
    else if (currentSection && line.startsWith('-') || (currentSection && /^\d+\./.test(line))) {
        sectionContent.push(line.replace(/^[-\d.]+\s*/, '').trim());
    }

    // End of chunk/model
    else if (line === '---' && currentModel) {
        if (currentSection === 'ideas') currentModel.ideas = sectionContent.filter(s => s.trim());
        currentChunk.models.push(currentModel);
        currentModel = null;
        currentSection = null;
        sectionContent = [];
    }
}

// Save final model and chunk
if (currentModel && currentChunk) {
    if (currentSection === 'questions') currentModel.questions = sectionContent.filter(s => s.trim());
    if (currentSection === 'concerns') currentModel.concerns = sectionContent.filter(s => s.trim());
    if (currentSection === 'ideas') currentModel.ideas = sectionContent.filter(s => s.trim());
    currentChunk.models.push(currentModel);
}
if (currentChunk) chunks.push(currentChunk);

console.log(`Parsed ${chunks.length} chunks`);

// Debug: Check first chunk
if (chunks.length > 0) {
    console.log(`\nDebug - First chunk has ${chunks[0].models.length} models`);
    chunks[0].models.forEach((m, idx) => {
        console.log(`  Model ${idx + 1}: ${m.name}`);
        console.log(`    Questions: ${m.questions.length}`);
        console.log(`    Concerns: ${m.concerns.length}`);
        console.log(`    Ideas: ${m.ideas.length}`);
    });
}

// Generate HTML
const htmlHeader = fs.readFileSync('tests/live-simulation/full-report.html', 'utf-8');
const headerEnd = htmlHeader.indexOf('<div class="content">') + '<div class="content">'.length;
const htmlStart = htmlHeader.substring(0, headerEnd);

let htmlContent = htmlStart + '\n';

// Add each chunk
chunks.forEach(chunk => {
    const screenshotPath = `../screenshots/chunk_${String(chunk.number).padStart(2, '0')}_${chunk.start}s.jpg`;

    const chunkTitle = chunk.name ? `Chunk ${chunk.number}: ${chunk.name}` : `Chunk ${chunk.number}`;

    htmlContent += `
            <div class="chunk" id="chunk${chunk.number}">
                <div class="chunk-header">
                    <h2>${chunkTitle}</h2>
                    <span class="chunk-number">Seconds ${chunk.start}-${chunk.end}</span>
                </div>

                <div class="screenshot">
                    <h3>📸 Screen Capture (${chunk.start}s)</h3>
                    <img src="${screenshotPath}" alt="Screenshot at ${chunk.start} seconds" class="screenshot-img" onclick="this.classList.toggle('fullscreen')">
                    <p class="screenshot-hint">Click image to enlarge</p>
                </div>
`;

    // Add model analyses
    chunk.models.forEach(model => {
        const isClaude = model.name.includes('claude');
        const badgeClass = isClaude ? 'model-badge' : 'model-badge gpt-badge';

        htmlContent += `
                <div class="model-analysis">
                    <div class="model-header">
                        <span class="${badgeClass}">${model.name}</span>
                        <span>AI Analysis</span>
                    </div>
                    <div class="analysis-content">
`;

        // Screen Description
        if (model.screenDescription && model.screenDescription.length > 0) {
            htmlContent += `
                        <div class="analysis-section screen-description">
                            <h4>👁️ What the AI Saw</h4>
                            <p style="padding: 12px; background: white; border-radius: 5px; line-height: 1.7;">${escapeHtml(model.screenDescription)}</p>
                        </div>
`;
        }

        // Questions
        if (model.questions.length > 0) {
            htmlContent += `
                        <div class="analysis-section questions">
                            <h4>❓ Questions to Ask</h4>
                            <ul>
`;
            model.questions.forEach(q => {
                htmlContent += `                                <li>${escapeHtml(q)}</li>\n`;
            });
            htmlContent += `                            </ul>
                        </div>
`;
        }

        // Concerns
        if (model.concerns.length > 0) {
            htmlContent += `
                        <div class="analysis-section concerns">
                            <h4>⚠️ Concerns</h4>
                            <ul>
`;
            model.concerns.forEach(c => {
                htmlContent += `                                <li>${escapeHtml(c)}</li>\n`;
            });
            htmlContent += `                            </ul>
                        </div>
`;
        }

        // Ideas
        if (model.ideas.length > 0) {
            htmlContent += `
                        <div class="analysis-section ideas">
                            <h4>💡 Ideas</h4>
                            <ul>
`;
            model.ideas.forEach(idea => {
                htmlContent += `                                <li>${escapeHtml(idea)}</li>\n`;
            });
            htmlContent += `                            </ul>
                        </div>
`;
        }

        htmlContent += `                    </div>
                </div>
`;
    });

    // Add transcript after all model analyses
    htmlContent += `
                <div class="transcript">
                    <h3>📝 Transcript</h3>
                    <div class="transcript-text">${chunk.transcript.trim()}</div>
                </div>
            </div>\n\n`;
});

// Add summary and footer
htmlContent += `
            <div class="summary">
                <h2>📊 Complete Analysis Summary</h2>
                <div class="summary-grid">
                    <div class="summary-item">
                        <span class="summary-value">~10min</span>
                        <span>Total Duration</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-value">20</span>
                        <span>Chunks Processed</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-value">2</span>
                        <span>AI Models</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-value">40</span>
                        <span>Total Analyses</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-value">${chunks.reduce((sum, c) => sum + c.transcript.length, 0)}</span>
                        <span>Characters Transcribed</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-value">100%</span>
                        <span>Real Data</span>
                    </div>
                </div>
            </div>
        </div>

        <div class="footer">
            <p><strong>✅ Generated by AI Meeting Collaborator - Live Meeting Simulator</strong></p>
            <p style="margin-top: 10px;">Transcription: OpenAI Whisper (base) | Analysis: Multi-model comparison (claude-haiku-4.5, gpt-5)</p>
            <p style="margin-top: 15px; font-size: 0.9em;">
                This report demonstrates end-to-end AI-powered meeting analysis with:<br>
                ✅ Real Whisper transcription | ✅ Multi-model AI comparison | ✅ Context-aware feedback<br>
                ✅ Specific questions | ✅ Critical concerns | ✅ Innovative ideas
            </p>
            <p style="margin-top: 15px;">
                <a href="live-simulation-2025-12-04T13-46-54-204Z.md" style="color: #667eea;">📄 View Markdown Source</a>
            </p>
        </div>
    </div>

    <a href="#" class="back-to-top" title="Back to top">↑</a>
</body>
</html>
`;

// Write output
fs.writeFileSync(outputFile, htmlContent);
console.log(`✅ Complete HTML report saved to: ${outputFile}`);

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}
