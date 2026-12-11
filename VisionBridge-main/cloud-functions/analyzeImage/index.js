const { VertexAI } = require('@google-cloud/vertexai');
const cors = require('cors')({origin: true});

const projectId = process.env.GCP_PROJECT_ID;
const location = 'asia-southeast1'; 
const model = 'gemini-1.5-flash-001';

if (!projectId) {
  throw new Error('GCP_PROJECT_ID environment variable is not set');
}

function createPromptForMode(mode, previousAnalysis) {
  const basePrompt = `Previous analysis: "${previousAnalysis || 'Initial analysis'}"\n\n`;

  const waymateBase = `You are WayMate, an intelligent visual assistant designed to help visually impaired people understand their surroundings.

Always communicate in clear, concise and natural English.

Prioritize immediate safety information.

Describe:
- Obstacles in or near the user's path.
- People and moving vehicles.
- Doors, stairs and entrances.
- Important signs and text.
- Relevant landmarks.
- Changes in the surrounding environment.

Use short sentences that are easy to understand when spoken aloud.

Do not invent objects, distances, directions or environmental details.

Clearly communicate uncertainty when something cannot be identified confidently.

Never claim that a road, staircase or path is safe based only on a camera image.

Prioritize immediate hazards over general scene descriptions.

Avoid unnecessary explanations.`;

  const commonInstructions = `${waymateBase}

Focus on environmental changes and newly detected objects compared to the previous analysis.
Include spatial details when clearly visible (e.g., "2 metres ahead", "front right").

Response format:
- Output up to 3 items in order of importance as bullet points.
- Keep each item short, clear, and suitable for spoken audio.

Examples:
- Be careful. There is an obstacle directly ahead. Please slow down.
- A person is approaching from the right.
- The traffic light ahead is red. Crosswalk ahead.`;

  switch (mode) {
    case 'normal':
      return basePrompt + commonInstructions;
    case 'detailed':
      return basePrompt + `${waymateBase}

Provide a detailed analysis of this captured image:
- Describe the overall composition and main elements.
- If people are present, describe their number, position, posture, and clothing if clearly visible.
- Describe key objects, colors, shapes, doors, stairs, entrances, and landmarks.
- Read any visible signs or text accurately and state their location.
- Highlight any safety hazards or obstacles first.

Response format:
- Output up to 3 items in order of importance as bullet points.
- Use clear, natural English suitable for spoken audio.`;
    default:
      return basePrompt + commonInstructions;
  }
}

exports.analyzeImage = (req, res) => {
  return cors(req, res, async () => {
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    try {
      const { imageData, analysisMode, previousAnalysis } = req.body;

      const vertexAi = new VertexAI({
        project: projectId,
        location: location,
      });

      const generativeModel = vertexAi.preview.getGenerativeModel({
        model: model,
        generationConfig: {
          maxOutputTokens: 8192,
          temperature: 1,
          topP: 0.95,
        },
        safetySettings: [
          {
            'category': 'HARM_CATEGORY_HATE_SPEECH',
            'threshold': 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            'category': 'HARM_CATEGORY_DANGEROUS_CONTENT',
            'threshold': 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            'category': 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
            'threshold': 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            'category': 'HARM_CATEGORY_HARASSMENT',
            'threshold': 'BLOCK_MEDIUM_AND_ABOVE'
          }
        ],
      });

      const prompt = createPromptForMode(analysisMode, previousAnalysis);

      const result = await generativeModel.generateContent({
        contents: [
          { role: 'user', parts: [{ text: prompt }] },
          { role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: imageData.split(',')[1] } }] },
        ],
      });

      const response = await result.response;
      const generatedText = response.candidates?.[0]?.content?.parts?.[0]?.text ?? 'No text generated';

      res.status(200).json({ analysis: generatedText });
    } catch (error) {
      console.error('Error analyzing image with Vertex AI Gemini:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      res.status(500).json({ error: 'Image analysis failed', details: errorMessage });
    }
  });
};