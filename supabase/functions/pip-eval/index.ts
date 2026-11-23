// Vyact v10.144.1 (owner, 23 Nov 2026) — `pip-eval`: Pip's eval, for STAFF only.
//
// The staff eval page (react/src/pages/StaffPipEval.tsx) asks the REAL model, with Pip's OWN server prompts, to read
// and answer the question bank (react/src/lib/pipEval) about made-up households, so Pip's understanding can be
// measured before a release. It is ask-vyact's model path with three differences:
//   · only a member of `admin_roles` may call it (a signed-in user JWT, checked by getUser + admin_roles);
//   · it is not a customer's call: no ai_limits, no ai_usage row, no household — an eval run would otherwise use up a
//     day's limit in minutes and show up as customer traffic on the Intelligence page;
//   · it never sees real household data: the page sends only the eval households' made-up facts.
// Each call is logged (op, tokens, cost, latency — never the text) so a run's cost is visible in the function logs.
// Bounded: one call per request, MAX_INPUT_CHARS of input, and at most MAX_CALLS_PER_ISOLATE calls per isolate.
//
// Request:  POST { op: "classify" | "phrase", input: string, offending?: string[] }
// Response: { ok: true, text, usage, costUsd, latencyMs } | { ok: false, error, message }
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { chatCompletion, sanitiseMessages, selectModelConfig, type ModelConfigRow } from '../_shared/agent/router.ts';
import { filterRowsForUser } from '../_shared/agent/modelRows.ts';
import { composeAssistantMessages } from '../_shared/agent/prompts.ts';

const env = (k: string, fallback = ''): string => Deno.env.get(k) ?? fallback;

/** The same allowlist as ask-vyact: the production app, plus any origins configured for it. */
const ALLOWED_ORIGINS: string[] = (() => {
  const configured = env('ASK_VYACT_ALLOWED_ORIGINS').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
  return (configured.length ? configured : ['https://vyact.app']).filter(o => o !== '*');
})();
const MAX_INPUT_CHARS = 16_000;
const MAX_CALLS_PER_ISOLATE = 2_500;
let callsInIsolate = 0;

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !ALLOWED_ORIGINS.includes(origin.replace(/\/+$/, ''))) return {};
  return {
    'Access-Control-Allow-Origin': origin.replace(/\/+$/, ''),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '600',
  };
}

const respond = (body: Record<string, unknown>, status: number, origin: string | null): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin', ...corsHeaders(origin) },
  });

/** A JWT's claims, unverified: used only to refuse a machine key before any work. */
function claimsOf(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    const parsed: unknown = JSON.parse(atob(padded + '='.repeat((4 - (padded.length % 4)) % 4)));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    const headers = corsHeaders(origin);
    return new Response(null, { status: Object.keys(headers).length ? 204 : 403, headers: { ...headers, Vary: 'Origin' } });
  }
  if (origin && !ALLOWED_ORIGINS.includes(origin.replace(/\/+$/, ''))) {
    return respond({ ok: false, error: 'origin_not_allowed', message: 'Origin is not permitted.' }, 403, null);
  }
  if (req.method !== 'POST') return respond({ ok: false, error: 'method_not_allowed', message: 'Use POST.' }, 405, origin);

  // A signed-in user, never a machine key.
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  const claims = jwt ? claimsOf(jwt) : null;
  if (!claims?.sub || claims.role === 'service_role' || claims.role === 'anon') {
    return respond({ ok: false, error: 'unauthorized', message: 'A signed-in staff token is required.' }, 401, origin);
  }
  const url = env('SUPABASE_URL'), serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return respond({ ok: false, error: 'internal_error', message: 'Not configured.' }, 500, origin);
  const admin: SupabaseClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: auth, error: authError } = await admin.auth.getUser(jwt);
  const user = auth?.user;
  if (authError || !user?.id || user.id !== claims.sub) {
    return respond({ ok: false, error: 'unauthorized', message: 'Invalid or expired session.' }, 401, origin);
  }
  // Staff only: a member of admin_roles (the admin console's own rule).
  const { data: role, error: roleError } = await admin.from('admin_roles').select('user_id').eq('user_id', user.id).maybeSingle();
  if (roleError) return respond({ ok: false, error: 'internal_error', message: 'Could not check staff access.' }, 500, origin);
  if (!role) return respond({ ok: false, error: 'forbidden', message: 'Pip eval is for staff only.' }, 403, origin);

  let body: { op?: unknown; input?: unknown; offending?: unknown };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return respond({ ok: false, error: 'invalid_request', message: 'Send JSON.' }, 400, origin);
  }
  if (typeof body.input !== 'string' || body.input.length > MAX_INPUT_CHARS) {
    return respond({ ok: false, error: 'invalid_request', message: `input is required (at most ${MAX_INPUT_CHARS} characters).` }, 400, origin);
  }
  if (callsInIsolate >= MAX_CALLS_PER_ISOLATE) {
    return respond({ ok: false, error: 'eval_cap', message: 'This eval worker has reached its call cap; try again shortly.' }, 429, origin);
  }

  // Pip's own server prompt for the op (never a client's), and the model production uses for this user.
  const composed = composeAssistantMessages({ op: body.op, input: body.input, offending: body.offending });
  if (!composed.ok) return respond({ ok: false, error: 'invalid_request', message: composed.reason }, 400, origin);
  const clean = sanitiseMessages(composed.messages);
  if (!clean.ok) return respond({ ok: false, error: 'invalid_request', message: clean.reason ?? 'Bad input.' }, 400, origin);
  const { data: rows, error: rowsError } = await admin.from('ai_model_configs')
    .select('id, seam, provider, model, base_url, key_env_var, params, enabled, priority')
    .eq('seam', 'assistant').eq('enabled', true);
  if (rowsError) return respond({ ok: false, error: 'config_unavailable', message: 'Model configuration could not be read.' }, 503, origin);
  const config = selectModelConfig(filterRowsForUser((rows ?? []) as ModelConfigRow[], user.id), 'assistant');
  if (!config) return respond({ ok: false, error: 'no_model', message: 'No model is enabled for Pip.' }, 503, origin);

  callsInIsolate += 1;
  const result = await chatCompletion(clean.messages, { config, timeoutMs: 25_000, signal: req.signal });
  console.log('[pip-eval] call', {
    op: body.op === 'classify' || body.op === 'phrase' ? body.op : 'other', ok: result.ok,
    tokens: result.ok ? result.usage : undefined, costUsd: result.ok ? result.costUsd : undefined, latencyMs: result.latencyMs,
    // v10.144.2: why a call failed (a provider throttling a burst showed only as ok:false).
    ...(result.ok ? {} : { code: result.code, status: result.status }),
  });
  if (!result.ok) return respond({ ok: false, error: result.code, message: result.message }, 502, origin);
  return respond({ ok: true, text: result.text, usage: result.usage, costUsd: result.costUsd, latencyMs: result.latencyMs }, 200, origin);
});
