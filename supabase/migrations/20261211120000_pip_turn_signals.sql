-- v10.152.0 (owner, 11 Dec 2026) — Pip learning P1: friction signals, one row per Pip turn, NEVER any text.
--
-- What people type to Pip is never stored (only the staff-only, opt-in ai_transcripts keeps text). To see where Pip
-- fails for everyone, the app records CODES per turn: the intent, how it ended, whether the app (code) or the model
-- wrote the answer, and signals of friction ("this doesn't match", "say it simpler", the same question again, 👎 and
-- its reason, a card edited before saving or left unsaved). Staff read them as friction per 100 turns by intent.
--
--   pip_turns                  one row per turn; no client policy at all — only the functions below touch it
--   pip_signal_codes()         the allowed codes (mirrored by react/src/lib/pipSignals.ts, parity-tested)
--   record_pip_turn(...)       the turn, by a member of the household; unknown codes are dropped
--   add_pip_turn_signals(...)  signals that arrive later (a rating, its reason, a card's fate), own turns only
--   admin_pip_friction(weeks)  the staff report: per week and intent, turns, friction turns, rate, top signals
--   purge_old_pip_turns(days)  180-day retention, run nightly by run_retention()
--
-- Like ai_usage and ai_feedback, these rows are metadata: they go with the household (cascade) or the user.

create table if not exists public.pip_turns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  turn_id text not null,
  surface text not null default 'app',
  intent text,
  outcome text,
  answered_by text check (answered_by in ('model', 'code')),
  signals text[] not null default '{}',
  latency_ms integer,
  created_at timestamptz not null default now(),
  unique (user_id, turn_id)
);
create index if not exists pip_turns_created_at_idx on public.pip_turns (created_at desc);
alter table public.pip_turns enable row level security;
revoke all on public.pip_turns from anon, authenticated;

create or replace function public.pip_signal_codes()
  returns text[] language sql immutable
as $$
  select array[
    'mismatch', 'rephrase', 'reask_same_intent', 'clarify', 'unsupported', 'needs_period', 'needs_category',
    'unavailable', 'figures_rejected', 'off_scope', 'limit',
    'thumbs_up', 'thumbs_down', 'down_wrong_numbers', 'down_wrong_question', 'down_wrong_period', 'down_too_long', 'down_other',
    'card_saved', 'card_cancelled', 'card_abandoned', 'card_to_form', 'card_edited_amount', 'card_edited_category', 'card_edited_date'
  ]::text[];
$$;

-- Known codes only, each once.
create or replace function public.pip_clean_signals(p_signals text[])
  returns text[] language sql immutable
as $$
  select coalesce(array_agg(distinct s order by s), '{}'::text[])
  from unnest(coalesce(p_signals, '{}'::text[])) s
  where s = any (public.pip_signal_codes());
$$;

create or replace function public.record_pip_turn(
  p_household_id uuid, p_turn_id text, p_intent text, p_outcome text, p_answered_by text, p_signals text[], p_latency_ms integer
)
  returns boolean language plpgsql security definer set search_path to 'public'
as $$
begin
  if auth.uid() is null or coalesce(btrim(p_turn_id), '') = '' then return false; end if;
  if p_household_id is null
     or not exists (select 1 from memberships where household_id = p_household_id and user_id = auth.uid()) then
    return false;
  end if;
  insert into pip_turns (user_id, household_id, turn_id, intent, outcome, answered_by, signals, latency_ms)
  values (auth.uid(), p_household_id, left(p_turn_id, 100), left(p_intent, 60), left(p_outcome, 30),
          case when p_answered_by in ('model', 'code') then p_answered_by end,
          public.pip_clean_signals(p_signals), greatest(coalesce(p_latency_ms, 0), 0))
  on conflict (user_id, turn_id) do update
    set intent = coalesce(nullif(excluded.intent, ''), pip_turns.intent),
        outcome = coalesce(nullif(excluded.outcome, ''), pip_turns.outcome),
        answered_by = coalesce(excluded.answered_by, pip_turns.answered_by),
        signals = public.pip_clean_signals(pip_turns.signals || excluded.signals),
        latency_ms = coalesce(excluded.latency_ms, pip_turns.latency_ms);
  return true;
end;
$$;

create or replace function public.add_pip_turn_signals(p_turn_id text, p_signals text[])
  returns boolean language plpgsql security definer set search_path to 'public'
as $$
begin
  if auth.uid() is null or coalesce(btrim(p_turn_id), '') = '' then return false; end if;
  update pip_turns set signals = public.pip_clean_signals(signals || p_signals)
  where user_id = auth.uid() and turn_id = left(p_turn_id, 100);
  return found;
end;
$$;

-- The friction signals: everything except a thumbs-up and a card saved as proposed.
create or replace function public.admin_pip_friction(p_weeks integer default 8)
  returns table (week date, intent text, turns bigint, friction_turns bigint, friction_per_100 numeric,
                 answered_by_code bigint, signals jsonb)
  language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  return query
    with t as (
      select date_trunc('week', p.created_at)::date as wk, coalesce(nullif(p.intent, ''), 'unknown') as it, p.signals, p.answered_by,
             exists (select 1 from unnest(p.signals) s where s not in ('thumbs_up', 'card_saved')) as rough
      from pip_turns p
      where p.created_at >= now() - make_interval(weeks => least(greatest(coalesce(p_weeks, 8), 1), 52))
    ),
    agg as (
      select t.wk, t.it, count(*) as n, count(*) filter (where t.rough) as rough_n,
             count(*) filter (where t.answered_by = 'code') as code_n
      from t group by t.wk, t.it
    ),
    sig as (
      select t.wk, t.it, jsonb_object_agg(s, c) as counts
      from (select t.wk, t.it, s, count(*) as c from t, unnest(t.signals) s group by t.wk, t.it, s) t
      group by t.wk, t.it
    )
    select agg.wk, agg.it, agg.n, agg.rough_n, round(100.0 * agg.rough_n / greatest(agg.n, 1), 1), agg.code_n,
           coalesce(sig.counts, '{}'::jsonb)
    from agg left join sig on sig.wk = agg.wk and sig.it = agg.it
    order by agg.wk desc, agg.rough_n desc, agg.n desc;
end;
$$;

create or replace function public.purge_old_pip_turns(p_days integer default 180)
  returns integer language plpgsql security definer set search_path to 'public'
as $$
declare removed integer;
begin
  delete from pip_turns where created_at < now() - make_interval(days => greatest(coalesce(p_days, 180), 1));
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.pip_signal_codes() from public, anon;
revoke all on function public.pip_clean_signals(text[]) from public, anon;
revoke all on function public.record_pip_turn(uuid, text, text, text, text, text[], integer) from public, anon;
revoke all on function public.add_pip_turn_signals(text, text[]) from public, anon;
revoke all on function public.admin_pip_friction(integer) from public, anon;
revoke all on function public.purge_old_pip_turns(integer) from public, anon, authenticated;
grant execute on function public.pip_signal_codes() to authenticated;
grant execute on function public.pip_clean_signals(text[]) to authenticated;
grant execute on function public.record_pip_turn(uuid, text, text, text, text, text[], integer) to authenticated;
grant execute on function public.add_pip_turn_signals(text, text[]) to authenticated;
grant execute on function public.admin_pip_friction(integer) to authenticated;
grant execute on function public.purge_old_pip_turns(integer) to service_role;

-- The 180-day purge joins the nightly retention job. This is run_retention() exactly as 20261208120000 left it, plus
-- the pip_turns line.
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
    v_result := v_result || jsonb_build_object('pip_turns', public.purge_old_pip_turns(180));   -- v10.152.0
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
revoke all on function public.run_retention() from public, anon, authenticated;
grant execute on function public.run_retention() to service_role;

comment on table public.pip_turns is
  'v10.152.0 — Pip learning P1: one row per Pip turn with codes only (intent, outcome, answered_by, signals); never the question or the answer. Server-only; 180 days.';
