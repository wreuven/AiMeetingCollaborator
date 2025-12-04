#!/bin/bash
# Test multiple AI models for comparison

cd /home/ubuntu/Documents/Projects/AiMeetingCollaborator

echo "=== Testing Multiple AI Models for Critique Generation ==="
echo ""

PROMPT="Analyze this presentation about AI in Healthcare. The slide shows: Title: 'AI in Healthcare', Key Points: ML for Diagnosis, Predictive Analytics, Personalized Treatment, Reduced Costs. Provide ONLY: 1) Two challenging questions, 2) Two concerns, 3) Two innovative ideas. Be concise."

echo "--- Model 1: Claude Sonnet 4.5 (Default) ---"
copilot -p "$PROMPT" 2>&1 | tee tests/test-results/model-claude-sonnet.txt | head -40

echo ""
echo "--- Test completed ---"
echo "Results saved to tests/test-results/"
