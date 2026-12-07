import { config } from './config.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function call(model, method, body) {
  if (!config.geminiKey) throw new Error('GEMINI_API_KEY is not set');
  const res = await fetch(`${BASE}/${model}:${method}?key=${config.geminiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Gemini ${method} failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/** Returns a 768-dim embedding for the text. */
export async function embed(text) {
  const body = { content: { parts: [{ text }] } };
  if (config.embeddingModel.includes('gemini-embedding')) body.outputDimensionality = 768;
  const data = await call(config.embeddingModel, 'embedContent', body);
  const values = data.embedding?.values;
  if (!values || values.length !== 768) throw new Error(`Unexpected embedding size: ${values?.length}`);
  return values;
}

export const toVector = (values) => `[${values.join(',')}]`;

/** Asks the LLM for strict JSON and returns the parsed object. */
export async function generateJson(prompt) {
  const data = await call(config.llmModel, 'generateContent', {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
  });
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  const clean = text.replace(/^```json\s*|^```\s*|```$/gim, '').trim();
  return JSON.parse(clean);
}
