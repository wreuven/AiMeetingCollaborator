#!/bin/bash
# Test Copilot CLI with image analysis
# Start copilot in interactive mode and send commands via stdin

cd /home/ubuntu/Documents/Projects/AiMeetingCollaborator

echo "Testing Copilot CLI image analysis..."
echo ""

# Try using Copilot in programmatic mode with context about the image
copilot -p "I have a presentation slide image at tests/slide-samples/test-slide-1.png that shows 'AI in Healthcare' as the title with key points about ML for Diagnosis, Predictive Analytics, Personalized Treatment, and Reduced Costs. Please analyze this slide and provide: 1) Three challenging questions to ask the presenter, 2) Three potential critiques or concerns, 3) Three innovative extensions or ideas to build upon this content."

echo ""
echo "Test completed."
