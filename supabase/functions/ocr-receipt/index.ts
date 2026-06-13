import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const key = Deno.env.get('LOVABLE_API_KEY');
    if (!key) return new Response(JSON.stringify({ error: 'Missing LOVABLE_API_KEY' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const { image } = await req.json();
    if (!image || typeof image !== 'string') {
      return new Response(JSON.stringify({ error: 'image (data URL or https URL) requis' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const resp = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Lovable-API-Key': key },
      body: JSON.stringify({
        model: 'google/gemini-3-flash-preview',
        messages: [
          { role: 'system', content: 'Tu extrais des informations comptables depuis une photo de ticket ou facture. Réponds STRICTEMENT en JSON valide, sans markdown ni texte additionnel.' },
          { role: 'user', content: [
            { type: 'text', text: 'Analyse ce justificatif et renvoie un JSON avec les champs suivants : { "supplier_name": string|null, "title": string, "expense_date": "YYYY-MM-DD"|null, "amount_ht": number|null (en centimes), "tax_rate": number|null (ex: 20), "tax_amount": number|null (en centimes), "amount_ttc": number|null (en centimes), "number": string|null, "category_hint": string|null, "payment_method": string|null }. Tous les montants en CENTIMES (multiplier les euros par 100). Si une valeur est introuvable, mets null.' },
            { type: 'image_url', image_url: { url: image } },
          ]},
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!resp.ok) {
      const txt = await resp.text();
      return new Response(JSON.stringify({ error: 'Gateway error', status: resp.status, detail: txt }), { status: resp.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const j = await resp.json();
    let parsed: unknown = null;
    try { parsed = JSON.parse(j.choices?.[0]?.message?.content || '{}'); } catch { parsed = {}; }
    return new Response(JSON.stringify({ data: parsed, raw: j }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});