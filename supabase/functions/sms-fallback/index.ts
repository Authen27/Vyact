// Vyact — bank messages from the Android app that still need details (v10.146.0; owner, 3 Nov 2026).
//
// The phone parses each new bank / card / UPI text message itself and asks the person for the missing details in
// notifications. When the person has turned on "Ask me on WhatsApp", the phone sends the ones still unanswered at
// the evening digest here, and they are finished in the WhatsApp chat ("REVIEW"; whatsapp-webhook, `sms_review`).
//
// Authentication is the phone's own key (header `x-sms-device-key`), given once by `register_sms_device` and
// stored here only as its SHA-256. No Supabase JWT: the phone sends at 21:00 without the app open. A key lets its
// phone upload, read back and close ITS OWN items; it can never read the ledger or write a transaction.
//
// Body (JSON), one of:
//   { action: 'upload', items: UploadItem[] (≤ 50), notify?: boolean }
//       → { accepted, refused: [{ client_id, reason }], open, sent, reason? }
//       Parsed fields only (sms-review.ts `readUploadItem`); anything else in an item is dropped, so the message
//       text is never stored. An item in another currency than the household's is refused (nothing is converted).
//       An item already saved or ignored is left as it is. `notify` sends the evening WhatsApp prompt once a day
//       when something is still open — only once Meta has approved `sms_review_prompt` (until then: reason
//       `template_not_approved`; the person can still reply REVIEW).
//   { action: 'status', client_ids: string[] (≤ 200) } → { items: [{ client_id, status, transaction_id }] }
//   { action: 'resolve', items: [{ client_id, status: 'resolved' | 'ignored' }] (≤ 200) } → { closed }
//       The phone saved or dismissed it there, so WhatsApp never asks about it again.
//
// Deploy WITHOUT JWT (the phone has its own key): it is in deploy.yml's NO_JWT list.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { env } from '../_shared/whatsapp.ts';
import { TEMPLATES } from '../_shared/whatsapp-templates.ts';
import { guardedSend, isLiveMember } from '../_shared/whatsapp-send.ts';
import { templateMoney, localDay, countWord } from '../_shared/whatsapp-dispatch-rules.ts';
import { readUploadItem, MAX_UPLOAD, type UploadItem } from '../_shared/sms-review.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-sms-device-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const MAX_IDS = 200;

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(new TextEncoder().encode(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface Device { id: string; profile_id: string; household_id: string }

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const key = (req.headers.get('x-sms-device-key') ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(key)) return reply({ error: 'no_key' }, 401);
  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

  const { data: found, error: deviceError } = await admin.from('sms_devices')
    .select('id, profile_id, household_id, revoked_at').eq('key_hash', await sha256Hex(key)).maybeSingle();
  if (deviceError) return reply({ error: 'unavailable' }, 503);
  const device = found as (Device & { revoked_at: string | null }) | null;
  if (!device || device.revoked_at) return reply({ error: 'unknown_device' }, 401);
  if (!await isLiveMember(admin, device.household_id, device.profile_id)) return reply({ error: 'not_a_member' }, 403);
  const { error: seenError } = await admin.from('sms_devices').update({ last_seen_at: new Date().toISOString() }).eq('id', device.id);
  if (seenError) console.error('[sms-fallback] last_seen not stored', seenError.message);

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const action = String(body?.action ?? '');
  try {
    if (action === 'upload') return await upload(admin, device, body!);
    if (action === 'status') return await status(admin, device, body!);
    if (action === 'resolve') return await resolve(admin, device, body!);
  } catch (e) {
    console.error('[sms-fallback] failed', (e as Error)?.message);
    return reply({ error: 'unavailable' }, 503);
  }
  return reply({ error: 'unknown_action' }, 400);
});

async function upload(admin: SupabaseClient, device: Device, body: Record<string, unknown>): Promise<Response> {
  const raw = Array.isArray(body.items) ? body.items : null;
  if (!raw) return reply({ error: 'no_items' }, 400);
  if (raw.length > MAX_UPLOAD) return reply({ error: 'too_many', max: MAX_UPLOAD }, 413);

  const { data: hh, error: hhError } = await admin.from('households').select('base_currency, timezone').eq('id', device.household_id).maybeSingle();
  if (hhError || !hh) throw new Error(`household: ${hhError?.message ?? 'missing'}`);
  const base = String((hh as { base_currency?: string }).base_currency ?? '');
  const tz = (hh as { timezone?: string | null }).timezone ?? 'Asia/Kolkata';

  const now = Date.now();
  const refused: { client_id: string; reason: string }[] = [];
  const items: UploadItem[] = [];
  for (const r of raw) {
    const read = readUploadItem(r, now);
    if ('refused' in read) { refused.push({ client_id: read.client_id, reason: read.refused }); continue; }
    if (read.item.currency !== base) { refused.push({ client_id: read.item.client_id, reason: 'other_currency' }); continue; }
    if (items.some((i) => i.client_id === read.item.client_id)) { refused.push({ client_id: read.item.client_id, reason: 'repeated' }); continue; }
    items.push(read.item);
  }

  // An account the phone named is kept only when it is this household's own, live, spendable account.
  const named = [...new Set(items.map((i) => i.account_id).filter((x): x is string => !!x))];
  let ours = new Set<string>();
  if (named.length) {
    const { data: accts, error } = await admin.from('accounts').select('id').eq('household_id', device.household_id)
      .in('id', named).is('deleted_at', null).eq('is_archived', false).in('kind', ['bank', 'cash', 'credit_card']);
    if (error) throw new Error(`accounts: ${error.message}`);
    ours = new Set(((accts ?? []) as { id: string }[]).map((a) => a.id));
  }

  // Items already here: an open one takes the phone's newer answers; a saved or ignored one is left alone.
  const ids = items.map((i) => i.client_id);
  const existing = new Map<string, string>();
  if (ids.length) {
    const { data: rows, error } = await admin.from('sms_review_items').select('client_id, status')
      .eq('device_id', device.id).in('client_id', ids);
    if (error) throw new Error(`items: ${error.message}`);
    for (const r of (rows ?? []) as { client_id: string; status: string }[]) existing.set(r.client_id, r.status);
  }
  let accepted = 0;
  for (const i of items) {
    const fields = { ...i, account_id: i.account_id && ours.has(i.account_id) ? i.account_id : null };
    const was = existing.get(i.client_id);
    if (was && was !== 'awaiting' && was !== 'asked') continue;
    const { error } = was
      ? await admin.from('sms_review_items').update({ ...fields, updated_at: new Date().toISOString() })
        .eq('device_id', device.id).eq('client_id', i.client_id).in('status', ['awaiting', 'asked'])
      : await admin.from('sms_review_items').insert({
        ...fields, device_id: device.id, profile_id: device.profile_id, household_id: device.household_id,
      });
    if (error) throw new Error(`item ${i.client_id}: ${error.message}`);
    accepted += 1;
  }

  // What is still open for this person, and whether to say so on WhatsApp.
  const since = new Date(now - 8 * 86_400_000).toISOString();
  const { data: open, error: openError } = await admin.from('sms_review_items').select('amount, direction')
    .eq('profile_id', device.profile_id).eq('household_id', device.household_id)
    .in('status', ['awaiting', 'asked']).gte('detected_at', since);
  if (openError) throw new Error(`open: ${openError.message}`);
  const openRows = (open ?? []) as { amount: number | string; direction: string }[];
  const result = { accepted, refused, open: openRows.length };
  if (body.notify !== true || !openRows.length) return reply({ ...result, sent: false });

  const def = TEMPLATES['sms_review_prompt'];
  if (!def) return reply({ ...result, sent: false, reason: 'template_not_approved' });
  const spent = openRows.filter((r) => r.direction === 'debit').reduce((s, r) => s + Number(r.amount), 0);
  const sent = await guardedSend(admin, {
    def, event: 'sms_review_prompt', householdId: device.household_id, toProfileId: device.profile_id,
    values: [countWord(openRows.length), templateMoney(Math.round(spent * 100) / 100, base)], currency: base,
    dedupeKey: `sms:${localDay(new Date(now), tz)}`, caller: 'sms-fallback',
  });
  return reply({ ...result, sent: sent.status === 'sent', reason: sent.status === 'sent' ? undefined : sent.reason });
}

const clientIds = (v: unknown): string[] | null => {
  if (!Array.isArray(v) || v.length > MAX_IDS) return null;
  const ids = v.filter((x): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x));
  return ids.length === v.length ? ids : null;
};

async function status(admin: SupabaseClient, device: Device, body: Record<string, unknown>): Promise<Response> {
  const ids = clientIds(body.client_ids);
  if (!ids) return reply({ error: 'bad_client_ids', max: MAX_IDS }, 400);
  if (!ids.length) return reply({ items: [] });
  const { data, error } = await admin.from('sms_review_items').select('client_id, status, resolved_txn_id')
    .eq('device_id', device.id).in('client_id', ids);
  if (error) throw new Error(`status: ${error.message}`);
  return reply({ items: ((data ?? []) as { client_id: string; status: string; resolved_txn_id: string | null }[])
    .map((r) => ({ client_id: r.client_id, status: r.status, transaction_id: r.resolved_txn_id })) });
}

async function resolve(admin: SupabaseClient, device: Device, body: Record<string, unknown>): Promise<Response> {
  const raw = Array.isArray(body.items) ? body.items as { client_id?: unknown; status?: unknown }[] : null;
  if (!raw || raw.length > MAX_IDS) return reply({ error: 'bad_items', max: MAX_IDS }, 400);
  let closed = 0;
  for (const want of ['resolved', 'ignored'] as const) {
    const ids = clientIds(raw.filter((r) => r?.status === want).map((r) => r.client_id));
    if (ids === null) return reply({ error: 'bad_items' }, 400);
    if (!ids.length) continue;
    const { data, error } = await admin.from('sms_review_items')
      .update({ status: want, closed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('device_id', device.id).in('client_id', ids).in('status', ['awaiting', 'asked']).select('id');
    if (error) throw new Error(`resolve: ${error.message}`);
    closed += (data ?? []).length;
  }
  return reply({ closed });
}
