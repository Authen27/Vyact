-- Admin v1.8.0 (consumer v10.158.1; admin review, 25 Dec 2026) — the staff console's counts rest on real use.
--
-- 1. "Active" people came from auth.users.last_sign_in_at, which holds only the latest sign-in: every past week of
--    the trend read zero. A person is now active in a week when they changed something (activity_log names them) or
--    asked Pip (ai_usage).
-- 2. An "active household" counted transactions its recurring schedules posted with nobody there. It now needs a
--    transaction a person recorded (activity_log has no actor for a scheduled one).
-- 3. A household whose every member is Vyact staff (a test household, a staff member's empty one) is left out of the
--    household counts. It stays in the list, marked, and in what its members can do: nothing else changes.
--
-- Same callers as before: the roles tier, through the same functions.

-- The three helpers run inside the staff functions below, as their owner. Nobody calls them directly.
create or replace function public.staff_only_households()
returns setof uuid
language sql
stable
set search_path = public, pg_temp
as $$
  select m.household_id
    from public.memberships m
    left join public.admin_roles a on a.user_id = m.user_id
   group by m.household_id
  having bool_and(a.user_id is not null);
$$;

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
       and not exists (select 1 from staff s where s.id = l.household_id)
    union
    select u.user_id from public.ai_usage u
     where u.user_id is not null and u.ts >= p_from and u.ts < p_to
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
     and not exists (select 1 from staff s where s.id = l.household_id);
$$;

revoke all on function public.staff_only_households() from public, anon, authenticated;
revoke all on function public.people_active_between(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.households_active_between(timestamptz, timestamptz) from public, anon, authenticated;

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
  select count(*), count(*) filter (where t.created_at > now() - interval '7 days') into total_txns, txns_7d
    from public.transactions t where t.household_id <> all (staff);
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

-- A new column needs a new function: dropped and made again, with the same grants.
drop function if exists public.admin_weekly_trend(integer);
create function public.admin_weekly_trend(weeks integer default 12)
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
  ), staff as (select public.staff_only_households() as id)
  select w.week_start,
    (select count(*)::int from auth.users u where u.created_at >= w.week_start and u.created_at < w.week_start + 7),
    public.people_active_between(w.week_start, w.week_start + 7),
    (select count(*)::int from public.transactions t
      where t.created_at >= w.week_start and t.created_at < w.week_start + 7
        and not exists (select 1 from staff s where s.id = t.household_id)),
    public.households_active_between(w.week_start, w.week_start + 7)
  from wks w
  where public.is_admin('roles')
  order by w.week_start;
$$;

create or replace function public.admin_people_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  staff uuid[];
begin
  if not public.is_admin('roles') then
    raise exception 'forbidden: admin role required' using errcode = '42501';
  end if;
  staff := array(select public.staff_only_households());
  return jsonb_build_object(
    'users', jsonb_build_object(
      'total',          (select count(*) from auth.users),
      'confirmed',      (select count(*) from auth.users where email_confirmed_at is not null),
      'admins',         (select count(*) from public.admin_roles),
      'multiHousehold', (select count(*) from (select user_id from public.memberships
                                                group by user_id having count(*) > 1) m)),
    'households', jsonb_build_object(
      'total',       (select count(*) from public.households h where h.id <> all (staff)),
      'staffOnly',   cardinality(staff),
      'multiMember', (select count(*) from (select household_id from public.memberships
                                             where household_id <> all (staff)
                                             group by household_id having count(*) >= 2) m),
      'byType',      (select coalesce(jsonb_object_agg(type, n), '{}'::jsonb)
                        from (select h.type, count(*) as n from public.households h
                               where h.id <> all (staff) group by h.type) t)));
end $$;

drop function if exists public.admin_list_households(integer, integer, text);
create function public.admin_list_households(p_limit int default 100, p_offset int default 0, p_query text default null)
returns table (id uuid, name text, type text, base_currency text, created_by uuid, created_at timestamptz,
               member_count int, staff_only boolean, total bigint)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
begin
  if not public.is_admin('roles') then
    raise exception 'forbidden: admin role required' using errcode = '42501';
  end if;
  return query
    with staff as (select public.staff_only_households() as hid)
    select h.id, h.name, h.type, h.base_currency, h.created_by, h.created_at,
           coalesce(c.n, 0)::int as member_count,
           exists (select 1 from staff s where s.hid = h.id) as staff_only,
           count(*) over () as total
      from public.households h
      left join (select m.household_id, count(*) as n from public.memberships m group by m.household_id) c
             on c.household_id = h.id
     where v_q is null or h.name ilike '%' || v_q || '%'
     order by h.created_at desc, h.id
     limit greatest(1, least(coalesce(p_limit, 100), 500))
    offset greatest(0, coalesce(p_offset, 0));
end $$;

revoke all on function public.admin_weekly_trend(integer) from public, anon;
revoke all on function public.admin_list_households(integer, integer, text) from public, anon;
grant execute on function public.admin_weekly_trend(integer) to authenticated, service_role;
grant execute on function public.admin_list_households(integer, integer, text) to authenticated, service_role;
