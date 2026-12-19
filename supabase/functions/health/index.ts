import { corsHeaders } from '../_shared/http.ts';

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  return new Response(JSON.stringify({ ok: true, service: 'qr-master-functions' }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
