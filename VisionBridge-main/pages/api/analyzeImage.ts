import type { NextApiRequest, NextApiResponse } from 'next';

export const config = { api: { bodyParser: { sizeLimit: '10mb' } } };

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

function buildPrompt(mode: string, previous: string | null) {
  const base = `You are a real-time navigation assistant for a blind user. Previous: "${previous || 'none'}".\n`;
  if (mode === 'detailed') {
    return base + 'Describe the image in detail: main elements, people, colors, any text or signs (read them out), obstacles and spatial layout. Do not invent anything. Max 3 short bullet points.';
  }
  return base + 'Identify any obstacle or object in front with exact position (left, right, center, distance) and give an immediate, short direction command (e.g. "Chair ahead on your right, move left" or "Path clear, go straight"). Keep it under 15 words, plain text, no bullets.';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });
  try {
    const { imageData, analysisMode, previousAnalysis } = req.body;
    if (!imageData) return res.status(400).json({ error: 'No image provided' });

    const base64 = String(imageData).replace(/^data:image\/\w+;base64,/, '');

    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: buildPrompt(analysisMode, previousAnalysis) },
              { inline_data: { mime_type: 'image/jpeg', data: base64 } },
            ],
          }],
          generationConfig: {
            maxOutputTokens: analysisMode === 'detailed' ? 200 : 60,
            temperature: 0.2,
          },
        }),
      }
    );
    const json = await r.json();
    if (!r.ok) {
      console.error('Gemini error:', json);
      return res.status(500).json({ error: json?.error?.message || 'Gemini request failed' });
    }
    const analysis = json.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
    return res.status(200).json({ analysis });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
}