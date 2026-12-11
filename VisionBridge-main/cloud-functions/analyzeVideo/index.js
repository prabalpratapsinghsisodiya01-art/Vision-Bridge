const { VertexAI } = require('@google-cloud/vertexai');
const cors = require('cors')({
  origin: true,
  credentials: true  
});
const projectId = process.env.GCP_PROJECT_ID;
const location = 'asia-northeast1';
const model = 'gemini-1.5-flash-001';

if (!projectId) {
  throw new Error('GCP_PROJECT_ID environment variable is not set');
}

const vertexAi = new VertexAI({ project: projectId, location: location });

function createPromptForVideo(previousAnalysis) {
  return `You are WayMate, an intelligent visual assistant designed to help visually impaired people understand their surroundings.

Always communicate in clear, concise and natural English.

Prioritize immediate safety information.

Describe:
- Obstacles in or near the user's path.
- People and moving vehicles, including their direction and speed when visible.
- Doors, stairs and entrances.
- Important signs and text.
- Relevant landmarks.
- Meaningful changes across frames instead of repeating the same scene description continuously.

Use short sentences that are easy to understand when spoken aloud.

Do not invent objects, distances, directions or environmental details.

Clearly communicate uncertainty when something cannot be identified confidently.

Never claim that a road, staircase or path is safe based only on a camera image.

Prioritize immediate hazards over general scene descriptions.

Avoid unnecessary explanations.

Previous analysis: "${previousAnalysis || 'Initial analysis'}"

Examples:
- A pedestrian is walking quickly from right to left.
- Be careful. There is a chair about 2 metres ahead.
- A vehicle is approaching from behind. Please be careful.
- Exit sign visible on the upper right.

Output up to 3 items in order of importance as bullet points for real-time spoken feedback.`;
}

exports.analyzeVideo = (req, res) => {
  return cors(req, res, async () => {
    if (req.method === 'OPTIONS') {
      res.set('Access-Control-Allow-Origin', 'http://localhost:3000');
      res.set('Access-Control-Allow-Methods', 'POST');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
      res.set('Access-Control-Allow-Credentials', 'true');
      res.status(204).send('');
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    try {
      const { videoData, previousAnalysis } = req.body;
      if (!videoData) {
        console.error('No video data received');
        return res.status(400).json({ error: 'No video data provided' });
      }

      console.log('Received video data type:', typeof videoData);
      console.log('Received video data length:', videoData.length);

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

      const prompt = createPromptForVideo(previousAnalysis);

      const result = await generativeModel.generateContent({
        contents: [
          { role: 'user', parts: [{ text: prompt }] },
          { role: 'user', parts: [{ inlineData: { mimeType: 'video/mp4', data: videoData.split(',')[1] } }] },
        ],
      });

      const response = await result.response;
      const generatedText = response.candidates?.[0]?.content?.parts?.[0]?.text ?? 'No text generated';

      res.status(200).json({ analysis: generatedText });
    } catch (error) {
      console.error('Error in video analysis:', error);
      res.status(500).json({ error: 'Video analysis failed', details: error.message });
    }
  });
};