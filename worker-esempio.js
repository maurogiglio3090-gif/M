// Cloudflare Worker v12 — Endpoint protetto con fallback automatico su 404
// Configura il secret GEMINI_API_KEY nel pannello Worker (mai nel frontend).
export default {
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    };
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: corsHeaders });
    }
    try {
      const { mimeType = 'image/jpeg', imageBase64, prompt, model = 'gemini-2.5-flash' } = await request.json();
      if (!imageBase64) {
        return new Response(JSON.stringify({ error: 'Missing imageBase64' }), { status: 400, headers: corsHeaders });
      }
      if (!env.GEMINI_API_KEY) {
        return new Response(JSON.stringify({ error: 'Missing GEMINI_API_KEY secret' }), { status: 500, headers: corsHeaders });
      }
      const candidates = [...new Set([model, 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash-latest', 'gemini-1.5-flash'])];
      let lastStatus = 500;
      let lastData = { error: 'Nessun modello disponibile' };
      for (const modelName of candidates) {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [
                  { text: prompt || 'Identifica l attrezzatura da cucina e restituisci JSON {"ipotesi":[...]}' },
                  { inline_data: { mime_type: mimeType, data: imageBase64 } }
                ]
              }]
            })
          }
        );
        lastStatus = geminiRes.status;
        lastData = await geminiRes.json();
        if (geminiRes.ok) {
          return new Response(JSON.stringify({ ...lastData, usedModel: modelName }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        if (geminiRes.status !== 404) {
          return new Response(JSON.stringify(lastData), {
            status: geminiRes.status,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
      }
      return new Response(JSON.stringify(lastData), {
        status: lastStatus,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
    }
  }
};
