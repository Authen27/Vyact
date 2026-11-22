-- v10.141.0 (owner, 22 Nov 2026) — an opt-in transcript of Pip conversations, for STAFF accounts only.
--
-- Vyact never stores what people type to Pip (ai_usage and ai_feedback keep metadata only). The owner asked
-- to review their own Pip conversations to shape what Pip should do next. So a staff member (admin_roles) may
-- turn on a transcript of THEIR OWN turns: the question and Pip's answer, kept 30 days, read only through the
-- admin RPC. Nobody else's text is ever stored, and turning it off deletes what was kept.
--
--   pip_transcript_optins   who turned it on (a row = on)
--   ai_transcripts          the turns; no client policy at all — only the functions below touch it
--   pip_transcript_status() what the app shows in Settings: is this person staff, is it on
--   set_pip_transcript(on)  staff only; off deletes the person's transcript
--   record_pip_transcript() a turn, kept only for staff who turned it on, in a household they belong to
--   admin_pip_transcripts() the review read, super admins only
--   purge_old_pip_transcripts(days) the 30-day retention, run nightly by run_retention()

create table if not exists public.pip_transcript_optins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.pip_transcript_optins enable row level security;
revoke all on public.pip_transcript_optins from anon, authenticated;

create table if not exists public.ai_transcripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  turn_id text not null,
  surface text not null default 'chat',
  question text not null,
  answer text not null,
  intent text,
  outcome text,
  created_at timestamptz not null default now(),
  unique (user_id, turn_id)
);
create index if not exists ai_transcripts_created_at_idx on public.ai_transcripts (created_at desc);
alter table public.ai_transcripts enable row level security;
revoke all on public.ai_transcripts from anon, authenticated;

create or replace function public.pip_transcript_status()
  returns jsonb language sql stable security definer set search_path to 'public'
as $$
  select jsonb_build_object(
    'staff', public.is_admin(),
    'on', public.is_admin() and exists (select 1 from pip_transcript_optins where user_id = auth.uid())
  );
$$;

create or replace function public.set_pip_transcript(p_on boolean)
  returns boolean language plpgsql security definer set search_path to 'public'
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only staff accounts can keep a Pip transcript' using errcode = '42501';
  end if;
  if p_on then
    insert into pip_transcript_optins (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  else
    delete from pip_transcript_optins where user_id = auth.uid();
    delete from ai_transcripts where user_id = auth.uid();
  end if;
  return p_on;
end;
$$;

create or replace function public.record_pip_transcript(
  p_household_id uuid, p_turn_id text, p_question text, p_answer text, p_intent text, p_outcome text
)
  returns boolean language plpgsql security definer set search_path to 'public'
as $$
begin
  if auth.uid() is null or not public.is_admin() then return false; end if;
  if not exists (select 1 from pip_transcript_optins where user_id = auth.uid()) then return false; end if;
  if p_household_id is not null
     and not exists (select 1 from memberships where household_id = p_household_id and user_id = auth.uid()) then
    return false;
  end if;
  if coalesce(btrim(p_turn_id), '') = '' or coalesce(btrim(p_question), '') = '' then return false; end if;
  insert into ai_transcripts (user_id, household_id, turn_id, question, answer, intent, outcome)
  values (auth.uid(), p_household_id, left(p_turn_id, 100), left(p_question, 2000), left(coalesce(p_answer, ''), 6000),
          left(p_intent, 60), left(p_outcome, 30))
  on conflict (user_id, turn_id) do update
    set answer = excluded.answer, intent = coalesce(nullif(excluded.intent, ''), ai_transcripts.intent), outcome = excluded.outcome;
  return true;
end;
$$;

create or replace function public.admin_pip_transcripts(p_limit integer default 200)
  returns table (created_at timestamptz, email text, household_id uuid, turn_id text, question text, answer text, intent text, outcome text)
  language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not public.is_admin('super') then
    raise exception 'Super admins only' using errcode = '42501';
  end if;
  return query
    select t.created_at, u.email::text, t.household_id, t.turn_id, t.question, t.answer, t.intent, t.outcome
    from ai_transcripts t join auth.users u on u.id = t.user_id
    order by t.created_at desc
    limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end;
$$;

create or replace function public.purge_old_pip_transcripts(p_days integer default 30)
  returns integer language plpgsql security definer set search_path to 'public'
as $$
declare removed integer;
begin
  delete from ai_transcripts where created_at < now() - make_interval(days => greatest(coalesce(p_days, 30), 1));
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.pip_transcript_status() from public, anon;
revoke all on function public.set_pip_transcript(boolean) from public, anon;
revoke all on function public.record_pip_transcript(uuid, text, text, text, text, text) from public, anon;
revoke all on function public.admin_pip_transcripts(integer) from public, anon;
revoke all on function public.purge_old_pip_transcripts(integer) from public, anon, authenticated;
grant execute on function public.pip_transcript_status() to authenticated;
grant execute on function public.set_pip_transcript(boolean) to authenticated;
grant execute on function public.record_pip_transcript(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.admin_pip_transcripts(integer) to authenticated;
grant execute on function public.purge_old_pip_transcripts(integer) to service_role;

-- Erasing a household's data erases its transcript rows too (as every household table is erased or kept).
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

-- The 30-day purge runs in the nightly retention job (whatsapp-retention), which job_health() already watches.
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
    v_result := v_result || jsonb_build_object('pip_transcripts', public.purge_old_pip_transcripts(30));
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
