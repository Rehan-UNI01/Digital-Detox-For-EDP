/**
 * /api/coach.js
 * Vercel Serverless Function
 * Calls Google Gemini REST API using process.env.GEMINI_API_KEY
 */

export default async function handler(req, res) {
  // CORS / Preflight handling
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Only POST is accepted.' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY environment variable is not configured. Please add GEMINI_API_KEY to your environment variables.'
      });
    }

    // Default to a fast, current model like gemini-2.5-flash if not specified
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const { history, goals, detoxLogCount } = req.body || {};

    const systemInstruction = `You are the Digi Detox Coach, a compassionate and perceptive digital detox mentor inspired by the anime Sonny Boy and calm, mindful design.
Your tone is supportive, practical, non-judgmental, and strictly non-medical.
You return concise, beautifully structured markdown with clear headings and short actionable bullet points.

Always format your response with these exact 5 headings:
### 1. Biggest Problem Category / App
Identify the highest friction category from their data, how much time it consumes, and the psychological trigger or habit loop behind it.

### 2. 3 Replacement Activities
Provide exactly 3 tactile, offline, analog replacement activities tailored to their habits (e.g. sketching, analog reading, unhurried walking, warm tea ritual).

### 3. One Notification Tip
A single, high-impact friction tip to quiet their device (e.g., stripping badges, greyscale mode, scheduled focus filters).

### 4. One Environment Tip
A concrete physical boundary tip (e.g., phone charging outside bedroom, analog alarm clocks, out-of-reach docking).

### 5. Short Encouragement
A brief, evocative poetic Sonny Boy style encouragement reminding them that life happens outside the glass screen.`;

    const userPrompt = `Here is my digital detox data for the last 14 days and my current goals:
Goals:
- Social limit: ${goals?.social ?? 60} mins/day
- Entertainment limit: ${goals?.entertainment ?? 90} mins/day
- Study limit: ${goals?.study ?? 120} mins/day
- Other limit: ${goals?.other ?? 60} mins/day
- Weekly reduction target: ${goals?.reductionPercent ?? 10}%
- Detox windows active: ${JSON.stringify(goals?.windows ?? {})}
- Total mindful detox sessions completed: ${detoxLogCount ?? 0}

14-Day History (from oldest to most recent):
${(history || []).map(h => `- ${h.label} (${h.dateStr}): Total ${Math.round(h.total)} mins (Social: ${h.breakdown?.social || 0}m, Entertainment: ${h.breakdown?.entertainment || 0}m, Study: ${h.breakdown?.study || 0}m, Other: ${h.breakdown?.other || 0}m)`).join('\n')}

Please analyze my drift patterns and provide my personalized, concise 5-part detox plan.`;

    const endpointUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemInstruction }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1000
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Gemini API Error]:', response.status, errorText);
      return res.status(response.status).json({
        error: `Gemini API returned error ${response.status}: ${errorText}`
      });
    }

    const result = await response.json();
    const candidate = result.candidates?.[0];
    const replyText = candidate?.content?.parts?.[0]?.text;

    if (!replyText) {
      return res.status(502).json({ error: 'No text response received from Gemini model.' });
    }

    return res.status(200).json({ reply: replyText });
  } catch (err) {
    console.error('Server error in /api/coach:', err);
    return res.status(500).json({ error: err.message || 'Internal server error in coach API' });
  }
}
