import { corsHeaders, jsonResponse } from '../_shared/http.ts';
import { getAuthUser, serviceClient } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const user = await getAuthUser(req);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  const supabase = serviceClient();
  try {
    // Record the deletion in the audit trail before the profile row is removed.
    // actor_id becomes null via ON DELETE SET NULL, preserving the log entry.
    await supabase.from('audit_logs').insert({
      actor_id: user.id,
      action: 'account.delete',
      target_type: 'profiles',
      target_id: user.id,
      metadata: { email: user.email ?? null, requested_by: 'self' },
    });

    const { error } = await supabase.auth.admin.deleteUser(user.id);
    if (error) {
      console.error('delete-account error', error.message);
      return jsonResponse({ error: 'delete_failed' }, 500);
    }
    return jsonResponse({ ok: true }, 200);
  } catch (error) {
    console.error('delete-account failure', error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: 'delete_failed' }, 500);
  }
});
