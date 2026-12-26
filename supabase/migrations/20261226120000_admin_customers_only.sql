-- Admin v1.8.2 (consumer v10.158.2; admin review, 26 Dec 2026) — the staff console's activity is customers' only.
--
-- 1. v1.8.0 left staff-only households out, but staff in a household they share with a customer still counted: the
--    only "active" person and household were the owner's own. What a staff member does is now left out everywhere
--    activity is counted: active people, active households, transactions. The app leaves transactions.created_by empty,
--    so who made an entry comes from activity_log too; one with no record of its maker still counts.
-- 2. admin_ai_usage_summary() gains 'people', everyone who used Pip. 'users' counts model calls only, so it missed
--    people whose questions needed no model.
--
-- Same signatures, callers and grants as before; the new helper is for these functions only.

create or replace function public.people_active_between(p_from timestamptz, p_to timestamptz)
returns integer
language sql
stable
set search_path = public, pg_temp
as $$
  with staff as (select public.staff_only_households() as id)
  select count(*)::int from (
    select l.actor_id as person from public.activity_log l
     where l.actor_id is not null and l.created_at >= p_from and l.created_at < p_to
       and not exists (select 1 from public.admin_roles a where a.user_id = l.actor_id)
       and not exists (select 1 from staff s where s.id = l.household_id)
    union
    select u.user_id from public.ai_usage u
     where u.user_id is not null and u.ts >= p_from and u.ts < p_to
       and not exists (select 1 from public.admin_roles a where a.user_id = u.user_id)
       and not exists (select 1 from staff s where s.id = u.household_id)
  ) p;
$$;

create or replace function public.households_active_between(p_from timestamptz, p_to timestamptz)
returns integer
language sql
stable
set search_path = public, pg_temp
as $$
  with staff as (select public.staff_only_households() as id)
  select count(distinct l.household_id)::int from public.activity_log l
   where l.entity_type = 'transactions' and l.action = 'created' and l.actor_id is not null
     and l.created_at >= p_from and l.created_at < p_to
     and not exists (select 1 from public.admin_roles a where a.user_id = l.actor_id)
     and not exists (select 1 from staff s where s.id = l.household_id);
$$;

-- When each entry a customer made was recorded.
create or replace function public.customer_transaction_times()
returns setof timestamptz
language sql
stable
set search_path = public, pg_temp
as $$
  with staff as (select public.staff_only_households() as id)
  select t.created_at from public.transactions t
   where not exists (select 1 from staff s where s.id = t.household_id)
     and not exists (select 1 from public.admin_roles a where a.user_id = t.created_by)
     and not exists (select 1 from public.activity_log l join public.admin_roles a on a.user_id = l.actor_id
                      where l.entity_type = 'transactions' and l.action = 'created' and l.entity_id = t.id);
$$;
revoke all on function public.customer_transaction_times() from public, anon, authenticated;

create or replace function public.admin_dashboard_kpis()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  staff uuid[];
  total_users int; total_households int; multi_member int;
  signups_7d int; signups_30d int;
  total_txns int; txns_7d int; published_articles int; total_favorites int;
  paid_subscriptions int; mrr_by_currency jsonb;
begin
  if not public.is_admin('roles') then raise exception 'forbidden'; end if;
  staff := array(select public.staff_only_households());
  select count(*) into total_users      from auth.users;
  select count(*) into total_households from public.households h where h.id <> all (staff);
  select count(*), count(*) filter (where made > now() - interval '7 days') into total_txns, txns_7d
    from public.customer_transaction_times() as made;
  select count(*) into signups_7d  from auth.users where created_at > now() - interval '7 days';
  select count(*) into signups_30d from auth.users where created_at > now() - interval '30 days';
  select count(*) into multi_member
    from (select m.household_id from public.memberships m where m.household_id <> all (staff)
           group by m.household_id having count(*) >= 2) t;
  select count(*) into published_articles from public.content_items where status = 'published';
  select count(*) into total_favorites    from public.content_favorites;
  -- Q3a (ADM-14): paying = active or trialing; revenue per currency, never summed across currencies.
  select count(*) into paid_subscriptions from public.subscriptions
   where tier <> 'free' and status in ('active', 'trialing');
  select coalesce(jsonb_object_agg(cur, amount), '{}'::jsonb) into mrr_by_currency
    from (select upper(coalesce(nullif(btrim(currency), ''), '?')) as cur, sum(monthly_amount) as amount
            from public.subscriptions where tier <> 'free' and status in ('active', 'trialing') group by 1) m;
  return jsonb_build_object(
    'totalUsers', total_users, 'totalHouseholds', total_households,
    'multiMemberPct', case when total_households > 0 then round(100.0 * multi_member / total_households, 1) else 0 end,
    'activeUsers7d', public.people_active_between(now() - interval '7 days', now()),
    'activeHouseholds7d', public.households_active_between(now() - interval '7 days', now()),
    'staffOnlyHouseholds', cardinality(staff),
    'signups7d', signups_7d, 'signups30d', signups_30d, 'totalTransactions', total_txns,
    'transactions7d', txns_7d, 'publishedArticles', published_articles,
    'contentFavorites', total_favorites, 'paidSubscriptions', paid_subscriptions,
    'mrrByCurrency', mrr_by_currency, 'computedAt', now());
end $$;

create or replace function public.admin_weekly_trend(weeks integer default 12)
returns table (week_start date, signups integer, active_users integer, new_txns integer, active_households integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with wks as (
    select generate_series(
      date_trunc('week', now())::date - (weeks - 1) * interval '7 days',
      date_trunc('week', now())::date,
      interval '7 days')::date as week_start
  ), entries as (select made from public.customer_transaction_times() as made)
  select w.week_start,
    (select count(*)::int from auth.users u where u.created_at >= w.week_start and u.created_at < w.week_start + 7),
    public.people_active_between(w.week_start, w.week_start + 7),
    (select count(*)::int from entries e where e.made >= w.week_start and e.made < w.week_start + 7),
    public.households_active_between(w.week_start, w.week_start + 7)
  from wks w
  where public.is_admin('roles')
  order by w.week_start;
$$;

CREATE OR REPLACE FUNCTION public.admin_ai_usage_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare result jsonb;
begin
  if not public.is_admin('content') then
    raise exception 'forbidden: admin role required';
  end if;

  with calls as (select * from ai_usage where source = 'gateway'),
       turns as (select * from ai_usage where source = 'client')
  select jsonb_build_object(
    -- ── Model calls (the gateway's rows) ─────────────────────────────────────
    'total',     (select count(*) from calls),
    'users',     (select count(distinct user_id) from calls),
    -- Everyone who used Pip: a turn answered without a model has no call row (admin v1.8.2).
    'people',    (select count(distinct user_id) from ai_usage),
    'last7',     (select count(*) from calls where ts > now() - interval '7 days'),
    'last30',    (select count(*) from calls where ts > now() - interval '30 days'),

    -- ── Turns (the app's rows: what was asked, how it felt) ─────────────────
    'byIntent',  (select coalesce(jsonb_object_agg(intent, c), '{}'::jsonb)
                    from (select coalesce(intent,'other') as intent, count(*) c
                            from turns group by 1) t),
    'bySentiment', (select coalesce(jsonb_object_agg(sentiment, c), '{}'::jsonb)
                    from (select coalesce(sentiment,'neutral') as sentiment, count(*) c
                            from turns group by 1) t),
    -- Q3a (ADM-06): who asked what, by email, is for super admins only.
    'segments', case when not public.is_admin('super') then '[]'::jsonb else (
      select coalesce(jsonb_agg(seg order by (seg->>'interactions')::int desc), '[]'::jsonb)
      from (
        select jsonb_build_object(
          'userId',       u.user_id,
          'email',        au.email,
          'interactions', u.interactions,
          'topIntent',    u.top_intent,
          'avgSentiment', u.avg_sentiment,
          'lastSeen',     u.last_seen
        ) as seg
        from (
          select user_id,
                 count(*)                                   as interactions,
                 mode() within group (order by intent)      as top_intent,
                 round(avg(sentiment_score)::numeric, 2)    as avg_sentiment,
                 max(ts)                                    as last_seen
          from turns
          where user_id is not null
          group by user_id
          order by count(*) desc
          limit 200
        ) u
        left join auth.users au on au.id = u.user_id
      ) s
    ) end,

    -- ── The spend gate (model calls) ─────────────────────────────────────────
    'byModel', (
      select coalesce(jsonb_object_agg(model, n), '{}'::jsonb)
      from (select coalesce(model,'n/a') as model, count(*) n
              from calls where ts > now() - interval '30 days'
             group by 1 order by 2 desc limit 25) t),
    'byProvider', (
      select coalesce(jsonb_object_agg(provider, n), '{}'::jsonb)
      from (select coalesce(provider,'n/a') as provider, count(*) n
              from calls where ts > now() - interval '30 days' group by 1) t),
    'byBackend', (
      select coalesce(jsonb_object_agg(backend, n), '{}'::jsonb)
      from (select coalesce(backend,'unknown') as backend, count(*) n
              from turns where ts > now() - interval '30 days' group by 1) t),
    'tokens30', jsonb_build_object(
      'prompt',     coalesce((select sum(prompt_tokens)     from calls where ts > now() - interval '30 days'), 0),
      'completion', coalesce((select sum(completion_tokens) from calls where ts > now() - interval '30 days'), 0)),
    'cost30Usd',  coalesce((select round(sum(cost_usd), 4) from calls where ts > now() - interval '30 days'), 0),
    'cost7Usd',   coalesce((select round(sum(cost_usd), 4) from calls where ts > now() - interval '7 days'), 0),
    'latencyMsP50', (
      select coalesce(percentile_disc(0.5) within group (order by latency_ms), 0)
        from calls where latency_ms is not null and ts > now() - interval '30 days'),
    'latencyMsP95', (
      select coalesce(percentile_disc(0.95) within group (order by latency_ms), 0)
        from calls where latency_ms is not null and ts > now() - interval '30 days'),
    -- §10 targets: fallback rate < 15% (a turn's), thumbs-up >= 75% (a turn's), errors (a call's).
    'fallbackRate30', (
      select case when count(*) = 0 then 0
             else round(count(*) filter (where outcome = 'fallback')::numeric / count(*), 4) end
        from turns where ts > now() - interval '30 days'),
    'errorRate30', (
      select case when count(*) = 0 then 0
             else round(count(*) filter (where outcome = 'error')::numeric / count(*), 4) end
        from calls where ts > now() - interval '30 days'),
    'deterministicRate30', (
      select case when count(*) filter (where backend is not null) = 0 then 0
             else round(count(*) filter (where backend = 'rules')::numeric
                        / count(*) filter (where backend is not null), 4) end
        from turns where ts > now() - interval '30 days'),
    'helpfulRate30', (
      select case when count(*) filter (where helpful is not null) = 0 then 0
             else round(count(*) filter (where helpful)::numeric
                        / count(*) filter (where helpful is not null), 4) end
        from turns where ts > now() - interval '30 days'),
    'ratedCount30', (
      select count(*) from turns where helpful is not null and ts > now() - interval '30 days')
  ) into result;

  return result;
end;
$function$;
