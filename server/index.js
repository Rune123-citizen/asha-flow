import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distPath = path.resolve(__dirname, '../dist');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check & engine mode indicator
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'asha-flow',
    llmConfigured: Boolean(process.env.GEMINI_API_KEY),
    mode: process.env.GEMINI_API_KEY ? 'gemini+local' : 'local-only',
  });
});

// Optional LLM extraction endpoint (works gracefully with zero secret keys)
app.post('/api/extract', async (req, res) => {
  const { transcript = '', language = 'hinglish' } = req.body || {};

  if (!transcript.trim()) {
    return res.status(400).json({ error: 'Transcript is required.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({
      mode: 'local',
      llmConfigured: false,
      message: 'GEMINI_API_KEY not set — using built-in offline clinical engine.',
    });
  }

  try {
    const prompt = `Extract structured maternal health visit data from this Indian ASHA worker voice note (${language}).
Return ONLY valid JSON with these exact keys:
{
  "patientName": string or null,
  "age": number or null,
  "pregnancyMonth": number or null,
  "bloodPressure": { "systolic": number or null, "diastolic": number or null, "unclear": boolean },
  "symptoms": string[] (normalized English clinical terms like "Severe Headache", "Swelling (Edema)", "Dizziness", "Anemia / Weakness", "Blurred Vision", "Vaginal Bleeding", "Fever"),
  "medicationStatus": string,
  "followUpDate": string
}
Never guess missing or unclear blood pressure numbers—set them to null and unclear=true.
Transcript: "${transcript}"`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini HTTP ${response.status}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = JSON.parse(rawText);

    return res.json({
      mode: 'gemini',
      llmConfigured: true,
      record: parsed,
    });
  } catch (err) {
    return res.json({
      mode: 'local',
      llmConfigured: true,
      fallbackReason: err.message,
      message: 'LLM unavailable — seamlessly switched to local clinical engine.',
    });
  }
});

// Serve static Vite build
app.use(express.static(distPath));

// Express 5 catch-all route for SPA navigation
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`ASHA-Flow running on http://localhost:${PORT} (LLM key: ${process.env.GEMINI_API_KEY ? 'configured' : 'not set — local engine active'})`);
});