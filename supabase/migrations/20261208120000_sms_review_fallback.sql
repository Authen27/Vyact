-- v10.146.0 — Bank messages from the Android app, finished on WhatsApp (owner, 3 Nov 2026).
--
-- The Android app reads each NEW bank / card / UPI text message on the phone (never the inbox), parses it there,
-- and asks the person, in notifications, for what the message cannot say: the category, the account and how it was
-- paid, and what it was for. Nothing is saved until they confirm. When the person has also turned on "Ask me on
-- WhatsApp", the phone uploads the items still unanswered at the evening digest, and Vyact finishes them in the
-- chat, one at a time (whatsapp-webhook, `sms_review`).
--
-- What reaches the server is the PARSED fields only: amount, currency, spent / received, the merchant the message
-- named, when it arrived, the last digits of the account it named and how it was paid. Never the message text.
--
--   sms_devices        a phone allowed to upload, by the SHA-256 of a random key it was given once
--                      (register_sms_device). Revocable; at most three live per person.
--   sms_review_items   one parsed message waiting for its details, until it is saved, ignored or expires.
--   sms_review_save    the ONLY writer of a transaction from an item: every field confirmed by the person, the
--                      account by id, claim-first on the WhatsApp message that said YES, one insert with the note.
--
-- Both tables are server-only (the phone talks to the `sms-fallback` Edge Function with its key; the person's
-- answers arrive through the webhook). Closed items go 7 days after they close, and nothing is kept past 8 days
-- (run_retention). "Erase all data" and leaving the household remove them.

-- ── 1. Tables ───────────────────────────────────────────────────────────────────────────────────────────────────

create table if not exists public.sms_devices (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references public.profiles(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  key_hash     text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  label        text check (label is null or char_length(label) <= 60),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at   timestamptz
);
create index if not exists ix_sms_devices_profile on public.sms_devices(profile_id) where revoked_at is null;
alter table public.sms_devices enable row level security;
revoke all on public.sms_devices from public, anon, authenticated;
grant select, insert, update, delete on public.sms_devices to service_role;

create table if not exists public.sms_review_items (
  id              uuid primary key default gen_random_uuid(),
  device_id       uuid not null references public.sms_devices(id) on delete cascade,
  profile_id      uuid not null references public.profiles(id) on delete cascade,
  household_id    uuid not null references public.households(id) on delete cascade,
  client_id       text not null check (client_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  detected_at     timestamptz not null,
  direction       text not null check (direction in ('debit', 'credit')),
  amount          numeric(14,2) not null check (amount > 0 and amount < 1000000000000),
  currency        text not null check (currency ~ '^[A-Z]{3}$'),
  merchant        text check (merchant is null or char_length(merchant) between 1 and 60),
  account_hint    text check (account_hint is null or account_hint ~ '^[0-9]{3,4}$'),
  mode_hint       text check (mode_hint is null or mode_hint = any (array['upi','debit_card','net_banking','cheque',
                    'auto_debit','swipe','upi_on_card','online','standing_instruction','cash'])),
  category        text check (category is null or category ~ '^[a-z_]{2,40}$'),
  account_id      uuid references public.accounts(id) on delete set null,
  payment_mode    text check (payment_mode is null or payment_mode = any (array['upi','debit_card','net_banking','cheque',
                    'auto_debit','swipe','upi_on_card','online','standing_instruction','cash'])),
  note            text check (note is null or char_length(note) between 1 and 140),
  status          text not null default 'awaiting' check (status in ('awaiting', 'asked', 'resolved', 'ignored', 'expired')),
  resolved_txn_id uuid references public.transactions(id) on delete set null,
  closed_at       timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint uq_sms_review_item unique (device_id, client_id)
);
create index if not exists ix_sms_review_open on public.sms_review_items(profile_id, detected_at)
  where status in ('awaiting', 'asked');
alter table public.sms_review_items enable row level security;
revoke all on public.sms_review_items from public, anon, authenticated;
grant select, insert, update, delete on public.sms_review_items to service_role;

-- ── 2. The WhatsApp side: a new kind of question, and a topic the person can STOP ──────────────────────────────

alter table public.whatsapp_pending_turns drop constraint if exists ck_wa_pending_kind;
alter table public.whatsapp_pending_turns add constraint ck_wa_pending_kind
  check (kind in ('missing_amount', 'duplicate_check', 'chips', 'reads_offer', 'name_entries', 'balance_update',
                  'emi_loan_choice', 'sms_review'));

alter table public.whatsapp_preferences drop constraint if exists ck_wa_prefs_topics;
alter table public.whatsapp_preferences add constraint ck_wa_prefs_topics check (muted_topics <@ array[
  'budgets','splits','recurring','payday','digest','summary','runway','setup','balances','weekly','tips','sms'
]::text[]);

-- ── 3. A phone is registered by the person, in the app ──────────────────────────────────────────────────────────

-- Returns the key ONCE; only its hash is kept. A viewer cannot add entries, so cannot register a phone.
create or replace function public.register_sms_device(p_household_id uuid, p_label text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid  uuid := auth.uid();
  v_role text;
  v_key  text;
  v_id   uuid;
begin
  if v_uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  select role into v_role from memberships where household_id = p_household_id and user_id = v_uid limit 1;
  if v_role is null or v_role = 'viewer' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- 64 hex characters from two random UUIDs (244 random bits; gen_random_uuid uses the system's CSPRNG).
  v_key := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into sms_devices (profile_id, household_id, key_hash, label)
  values (v_uid, p_household_id, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'),
          nullif(left(btrim(coalesce(p_label, '')), 60), ''))
  returning id into v_id;

  -- At most three live phones a person: the least recently used beyond that is retired.
  update sms_devices set revoked_at = now()
   where profile_id = v_uid and revoked_at is null
     and id not in (select id from sms_devices where profile_id = v_uid and revoked_at is null
                    order by coalesce(last_seen_at, created_at) desc limit 3);

  return jsonb_build_object('device_id', v_id, 'key', v_key);
end;
$$;

-- Only the person's own phones; true when one was revoked.
create or replace function public.revoke_sms_device(p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_n int;
begin
  update sms_devices set revoked_at = now()
   where id = p_device_id and profile_id = auth.uid() and revoked_at is null;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

-- ── 4. Saving an item: the person said YES on WhatsApp ─────────────────────────────────────────────────────────

create or replace function public.sms_review_save(p_profile_id uuid, p_item_id uuid, p_wa_message_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item      sms_review_items%rowtype;
  v_member_id uuid;
  v_role      text;
  v_claimed   int;
  v_base      text;
  v_tz        text;
  v_type      text;
  v_acct      record;
  v_mode      text;
  v_txn_id    uuid;
begin
  perform set_config('vyact.actor', p_profile_id::text, true);

  select * into v_item from sms_review_items where id = p_item_id and profile_id = p_profile_id for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_item.status = 'resolved' then
    return jsonb_build_object('status', 'already_saved', 'transaction_id', v_item.resolved_txn_id);
  end if;
  if v_item.status not in ('awaiting', 'asked') then
    return jsonb_build_object('status', 'closed');
  end if;

  -- Claim the message that said YES, exactly as whatsapp_log_transaction does: a replay saves nothing twice.
  insert into whatsapp_inbound_messages (wa_message_id, profile_id, household_id, direction)
    values (p_wa_message_id, p_profile_id, v_item.household_id, 'inbound')
    on conflict (wa_message_id) do nothing;
  update whatsapp_inbound_messages
     set processed_at = now(),
         profile_id   = coalesce(profile_id, p_profile_id),
         household_id = coalesce(household_id, v_item.household_id)
   where wa_message_id = p_wa_message_id and processed_at is null;
  get diagnostics v_claimed = row_count;
  if v_claimed = 0 then
    return jsonb_build_object('status', 'duplicate');
  end if;

  select id, role into v_member_id, v_role
    from memberships where household_id = v_item.household_id and user_id = p_profile_id limit 1;
  if v_member_id is null then
    return jsonb_build_object('status', 'error', 'reason', 'not_a_member');
  end if;
  if v_role = 'viewer' then
    return jsonb_build_object('status', 'error', 'reason', 'read_only_member');
  end if;

  -- Every detail the person was asked for. Nothing is guessed here.
  if v_item.category is null or v_item.account_id is null or v_item.note is null then
    return jsonb_build_object('status', 'incomplete');
  end if;

  select base_currency, coalesce(timezone, 'Asia/Kolkata') into v_base, v_tz from households where id = v_item.household_id;
  if v_base is distinct from v_item.currency then
    return jsonb_build_object('status', 'error', 'reason', 'currency_mismatch');   -- one currency, never converted
  end if;

  select id, name, kind, payment_modes into v_acct
    from accounts
   where id = v_item.account_id and household_id = v_item.household_id
     and deleted_at is null and coalesce(is_archived, false) = false
     and kind in ('bank', 'cash', 'credit_card')
   for share;
  if not found then
    return jsonb_build_object('status', 'error', 'reason', 'account_unavailable');
  end if;

  v_type := case when v_item.direction = 'debit' then 'expense' else 'income' end;
  if v_item.payment_mode is not null and v_item.payment_mode = any (v_acct.payment_modes) then
    v_mode := v_item.payment_mode;   -- a mode the account does not use is dropped, never an error
  end if;

  insert into transactions (
    household_id, created_by, member_id, amount, currency, type, category,
    account_id, to_account_id, date, description, note, payment_mode
  ) values (
    v_item.household_id, p_profile_id, v_member_id, v_item.amount, v_item.currency, v_type, v_item.category,
    case when v_type = 'expense' then v_acct.id end,
    case when v_type = 'income' then v_acct.id end,
    (v_item.detected_at at time zone v_tz)::date,
    coalesce(v_item.merchant, 'Bank message'),
    v_item.note,
    v_mode
  ) returning id into v_txn_id;

  update sms_review_items
     set status = 'resolved', resolved_txn_id = v_txn_id, closed_at = now(), updated_at = now()
   where id = v_item.id;

  return jsonb_build_object('status', 'saved', 'transaction_id', v_txn_id, 'account_name', v_acct.name,
                            'payment_mode', v_mode, 'type', v_type);
end;
$$;

-- ── 5. Retention: closed items 7 days after they close, anything after 8 days, revoked phones after 30 ──────────

create or replace function public.purge_sms_review_items()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_items int;
  v_devices int;
begin
  delete from sms_review_items
   where (closed_at is not null and closed_at < now() - interval '7 days')
      or created_at < now() - interval '8 days';
  get diagnostics v_items = row_count;
  delete from sms_devices where revoked_at is not null and revoked_at < now() - interval '30 days';
  get diagnostics v_devices = row_count;
  return jsonb_build_object('sms_review_items', v_items, 'sms_devices', v_devices);
end;
$$;

create or replace function public.run_retention()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_started timestamptz := clock_timestamp();
  v_result jsonb;
  v_runs int;
begin
  begin
    v_result := public.purge_old_whatsapp_messages(90);
    v_result := v_result || jsonb_build_object('pip_transcripts', public.purge_old_pip_transcripts(30));   -- v10.141.0, kept
    v_result := v_result || public.purge_sms_review_items();
    delete from job_runs where started_at < now() - interval '30 days';
    get diagnostics v_runs = row_count;
  exception when others then
    perform public.record_job_run('whatsapp-retention', v_started, 'failed', '{}'::jsonb, sqlerrm);
    return jsonb_build_object('status', 'failed');
  end;
  v_result := v_result || jsonb_build_object('job_runs', v_runs);
  perform public.record_job_run('whatsapp-retention', v_started, 'ok', v_result, null);
  return v_result;
end;
$$;

-- ── 6. Leaving: a person's phones and items go with their membership ────────────────────────────────────────────

create or replace function public.sms_review_forget_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from sms_devices where household_id = old.household_id and profile_id = old.user_id;   -- items cascade
  return old;
end;
$$;
drop trigger if exists trg_sms_review_forget_member on public.memberships;
create trigger trg_sms_review_forget_member after delete on public.memberships
  for each row execute function public.sms_review_forget_member();

-- ── 7. "Erase all data" erases them too (the current definition, plus the two tables) ─────────────────────────

CREATE OR REPLACE FUNCTION public.erase_household_data(h_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  caller_role text;
begin
  select role into caller_role
  from memberships
  where household_id = h_id and user_id = auth.uid()
  limit 1;

  if caller_role is null or caller_role not in ('owner', 'admin') then
    raise exception 'not authorized to erase this household''s data';
  end if;
  if not public.recently_reauthenticated() then
    raise exception 'reauth_required' using errcode = '42501',
      hint = 'Confirm with the emailed code, then erase within 10 minutes.';
  end if;

  -- Splits shared with people outside the household: deleted for everyone (shares cascade).
  delete from shared_splits        where owner_household_id = h_id;

  -- Bank messages waiting for details point at transactions and accounts: they go first.
  delete from sms_review_items     where household_id = h_id;
  delete from sms_devices          where household_id = h_id;

  delete from transactions         where household_id = h_id;
  delete from budgets              where household_id = h_id;
  delete from budget_allocations   where household_id = h_id;
  delete from goals                where household_id = h_id;

  -- Loans first (R1): with no transactions left, a loan account still holds its opening balance, so
  -- debts_refuse_unpaid_delete would see money owed. Remove the loan accounts, zero the cached
  -- balance the guard falls back to, then delete the debts.
  delete from loan_payment_events  where household_id = h_id;
  delete from accounts             where household_id = h_id and kind = 'loan';
  update debts set current_balance = 0 where household_id = h_id;
  delete from debts                where household_id = h_id;

  delete from assets               where household_id = h_id;
  delete from accounts             where household_id = h_id;
  delete from recurring_schedules  where household_id = h_id;
  delete from saved_views          where household_id = h_id;
  delete from net_worth_snapshots  where household_id = h_id;
  delete from notifications        where household_id = h_id;
  delete from whatsapp_inbound_messages where household_id = h_id;
  delete from whatsapp_pending_turns    where household_id = h_id;
  delete from whatsapp_rule_state       where household_id = h_id;
  delete from agent_pending_intents     where household_id = h_id;
  delete from agent_conversations       where household_id = h_id;
  delete from ai_transcripts            where household_id = h_id;   -- v10.141.0: the staff Pip transcript
  delete from activity_log         where household_id = h_id;

  update households set onboarding = '{}'::jsonb where id = h_id;

  insert into activity_log (household_id, actor_id, action, entity_type, entity_id, changes)
  values (h_id, auth.uid(), 'deleted', 'household', h_id,
          jsonb_build_object('kind', 'erase_household_data', 'erased_at', now()));
end;
$function$;

-- ── 8. Who may call what ────────────────────────────────────────────────────────────────────────────────────────

revoke all on function public.register_sms_device(uuid, text) from public, anon;
grant execute on function public.register_sms_device(uuid, text) to authenticated;
revoke all on function public.revoke_sms_device(uuid) from public, anon;
grant execute on function public.revoke_sms_device(uuid) to authenticated;

revoke all on function public.sms_review_save(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.sms_review_save(uuid, uuid, text) to service_role;
revoke all on function public.purge_sms_review_items() from public, anon, authenticated;
grant execute on function public.purge_sms_review_items() to service_role;
revoke all on function public.sms_review_forget_member() from public, anon, authenticated;
revoke all on function public.run_retention() from public, anon, authenticated;
grant execute on function public.run_retention() to service_role;

comment on table public.sms_review_items is
  'v10.146.0 — a bank message the Android app parsed (parsed fields only, never the text), waiting for its details on WhatsApp. Server-only; closed items go after 7 days, all after 8.';
comment on function public.sms_review_save(uuid, uuid, text) is
  'v10.146.0 — saves a fully answered sms_review_items row as ONE transaction (account by id, note included), claim-first on the WhatsApp message. Service-role only.';
