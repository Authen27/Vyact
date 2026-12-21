-- v10.155.0 (owner decisions 20 Dec 2026, F1 D7) — automatic account picks skip money set aside.
--
-- When a WhatsApp message names no account, or names only a kind ("spent 20 on bank") or part of a name, the
-- server picks the paying account. That pick now skips bank accounts marked set aside (accounts.set_aside = true)
-- and keeps its existing order otherwise, so it falls to the next everyday account, and to Cash in Hand when there
-- is no everyday bank account. An account the person names exactly is always honoured, and so is a loan's own
-- funding_account_id (chosen by a person). NULL (never asked) counts as everyday: an India-style household whose
-- only bank account is "HDFC Savings" keeps landing there until someone marks it set aside.
--
--   - whatsapp_log_transaction: the p_account_alias match only. For a payment (expense, investment, transfer) it
--     names the PAYING account, and a kind-word match skips set-aside accounts. For income the WhatsApp parser sends
--     the DESTINATION through p_account_alias ("got 500 in bank"), so set-aside accounts are not skipped there: they
--     are ordered last (R18), so income prefers an everyday bank account, falls back to the set-aside one, and never
--     lands in Cash in Hand because of set aside. p_to_account_alias is unchanged.
--   - whatsapp_pay_loan: the alias's partial-name matches, and the final household-default fallback.
--
-- Each function is its current definition (20261109120600_q3a_activity_actor.sql) with only the set_aside clauses
-- added. Grants are restated unchanged (service_role only). The app follows the same rule (lib/accounts.ts
-- isAutoPickable / preferredAccount). Test: supabase/tests/f1_set_aside_auto_pick.sql.
-- Undo: re-run the two function definitions from 20261109120600_q3a_activity_actor.sql.

CREATE OR REPLACE FUNCTION public.whatsapp_log_transaction(p_profile_id uuid, p_household_id uuid, p_amount numeric, p_currency text, p_txn_type text, p_category_id text, p_account_alias text, p_to_account_alias text, p_wa_message_id text, p_description text, p_date date DEFAULT NULL::date, p_payment_mode text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_member_id     uuid;
  v_member_role   text;
  v_account_id    uuid;
  v_to_account_id uuid;
  v_asset_id      uuid;
  v_cash_id       uuid;
  v_txn_id        uuid;
  v_claimed       int;
  v_date          date;
  v_mode          text;
begin
  -- Q3a (INT-TXN-14): the activity log names the person this message came from.
  perform set_config('vyact.actor', p_profile_id::text, true);
  v_date := coalesce(p_date, current_date);
  if v_date > current_date + interval '2 days' or v_date < current_date - interval '5 years' then
    v_date := current_date;
  end if;
  if p_amount is null or p_amount <= 0 then
    return jsonb_build_object('status','error','reason','invalid_amount');
  end if;
  if p_txn_type not in ('expense','income','investment','transfer') then
    return jsonb_build_object('status','error','reason','invalid_type');
  end if;

  insert into public.whatsapp_inbound_messages (wa_message_id, profile_id, household_id, direction)
    values (p_wa_message_id, p_profile_id, p_household_id, 'inbound')
    on conflict (wa_message_id) do nothing;

  update public.whatsapp_inbound_messages
     set processed_at = now(),
         profile_id   = coalesce(profile_id, p_profile_id),
         household_id = coalesce(household_id, p_household_id)
   where wa_message_id = p_wa_message_id and processed_at is null;
  get diagnostics v_claimed = row_count;
  if v_claimed = 0 then
    return jsonb_build_object('status','duplicate');
  end if;

  select id, role into v_member_id, v_member_role
    from public.memberships
   where household_id = p_household_id and user_id = p_profile_id
   limit 1;
  if v_member_id is null then
    return jsonb_build_object('status','error','reason','not_a_member');
  end if;
  if v_member_role = 'viewer' then
    return jsonb_build_object('status','error','reason','read_only_member');
  end if;
  -- Q3a (DB-INT-14): a loan payment goes through the loan (whatsapp_pay_loan), never as a plain expense.
  if p_category_id = 'loan_emi' then
    return jsonb_build_object('status','error','reason','loan_emi_needs_loan');
  end if;

  select id into v_cash_id
    from public.accounts
   where household_id = p_household_id and lower(kind) = 'cash'
     and coalesce(is_archived,false) = false and deleted_at is null
   limit 1;

  if p_account_alias is not null and p_account_alias <> '' then
    select id into v_account_id
      from public.accounts
     where household_id = p_household_id
       and coalesce(is_archived,false) = false
       and deleted_at is null
       and (lower(name) = lower(p_account_alias) or lower(kind) = lower(p_account_alias))
       -- F1 (D7): a kind word ("bank") is an automatic pick and skips money set aside; an exact name is honoured.
       -- Income (R18): this alias is where the money LANDS, so set-aside accounts are kept and ordered last instead.
       and (lower(name) = lower(p_account_alias) or p_txn_type = 'income' or coalesce(set_aside, false) = false)
     -- Q3a (DB-INT-13; owner, 20 Oct 2026: "use the default"): the account named exactly, else the household's
     -- default when it is of that kind, else the oldest of that kind. The reply names the account.
     order by (lower(name) = lower(p_account_alias)) desc, coalesce(set_aside, false) asc, coalesce(is_default, false) desc, created_at, id
     limit 1;
  end if;

  if p_txn_type = 'investment' then
    -- R4: the destination is an investment ASSET — by name, or the household's
    -- only one when the message names none ("invested 5000").
    if p_to_account_alias is not null and p_to_account_alias <> '' and lower(p_to_account_alias) <> 'investment' then
      select id into v_asset_id from public.assets
       where household_id = p_household_id and deleted_at is null and type = 'investment'
         and lower(name) = lower(p_to_account_alias)
       limit 1;
    end if;
    if v_asset_id is null and (select count(*) from public.assets
                                where household_id = p_household_id and deleted_at is null and type = 'investment') = 1 then
      select id into v_asset_id from public.assets
       where household_id = p_household_id and deleted_at is null and type = 'investment';
    end if;
  elsif p_to_account_alias is not null and p_to_account_alias <> '' then
    select id into v_to_account_id
      from public.accounts
     where household_id = p_household_id
       and coalesce(is_archived,false) = false
       and deleted_at is null
       and (lower(name) = lower(p_to_account_alias) or lower(kind) = lower(p_to_account_alias))
     -- Q3a (DB-INT-13; owner, 20 Oct 2026: "use the default"): the account named exactly, else the household's
     -- default when it is of that kind, else the oldest of that kind. The reply names the account.
     order by (lower(name) = lower(p_to_account_alias)) desc, coalesce(is_default, false) desc, created_at, id
     limit 1;
  end if;

  if p_txn_type = 'expense' then
    v_account_id := coalesce(v_account_id, v_cash_id);
    v_to_account_id := null;
    if v_account_id is null then
      return jsonb_build_object('status','error','reason','no_source_account');
    end if;
  elsif p_txn_type = 'income' then
    v_to_account_id := coalesce(v_to_account_id, v_account_id, v_cash_id);
    v_account_id := null;
    if v_to_account_id is null then
      return jsonb_build_object('status','error','reason','no_destination_account');
    end if;
  elsif p_txn_type = 'investment' then
    v_account_id := coalesce(v_account_id, v_cash_id);
    v_to_account_id := null;
    if v_account_id is null then
      return jsonb_build_object('status','error','reason','no_source_account');
    end if;
    if v_asset_id is null then
      return jsonb_build_object('status','error','reason','no_investment_asset');
    end if;
  else
    v_account_id := coalesce(v_account_id, v_cash_id);
    if v_account_id is null then
      return jsonb_build_object('status','error','reason','no_source_account');
    end if;
    if v_to_account_id is null then
      return jsonb_build_object('status','error','reason','no_destination_account');
    end if;
    if v_to_account_id = v_account_id then
      return jsonb_build_object('status','error','reason','same_account');
    end if;
  end if;

  if p_payment_mode is not null and p_txn_type <> 'investment' then
    select p_payment_mode into v_mode
      from public.accounts
     where id = case when p_txn_type = 'income' then v_to_account_id else v_account_id end
       and p_payment_mode = any (payment_modes);
  end if;

  insert into public.transactions (
    household_id, created_by, member_id, amount, currency, type, category,
    account_id, to_account_id, asset_id, date, description, payment_mode
  ) values (
    p_household_id,
    p_profile_id,
    v_member_id,
    p_amount,
    coalesce(nullif(p_currency,''), 'USD'),
    p_txn_type,
    case when p_txn_type in ('expense','income')
         then coalesce(nullif(p_category_id,''), case when p_txn_type='expense' then 'other_expense' else 'other_income' end)
         else null end,
    v_account_id,
    v_to_account_id,
    v_asset_id,
    v_date,
    coalesce(nullif(p_description,''), 'Logged via WhatsApp'),
    v_mode
  ) returning id into v_txn_id;

  update public.whatsapp_inbound_messages
     set payload = coalesce(payload,'{}'::jsonb) || jsonb_build_object(
           'parsed', jsonb_build_object(
             'transaction_id', v_txn_id, 'amount', p_amount, 'currency', p_currency,
             'type', p_txn_type, 'category_id', p_category_id,
             'account_id', v_account_id, 'to_account_id', v_to_account_id, 'asset_id', v_asset_id,
             'payment_mode', p_payment_mode, 'payment_mode_stored', v_mode))
   where wa_message_id = p_wa_message_id;

  return jsonb_build_object(
    'status','success',
    'transaction_id', v_txn_id,
    'amount', p_amount,
    'currency', coalesce(nullif(p_currency,''),'USD'),
    'type', p_txn_type,
    'category_id', p_category_id,
    'payment_mode', v_mode,
    'account_name',    (select name from public.accounts where id = v_account_id),
    -- the confirmation reads "from → to"; for an investment "to" is the asset
    'to_account_name', coalesce((select name from public.accounts where id = v_to_account_id),
                                (select name from public.assets   where id = v_asset_id))
  );
end;
$function$;

revoke all on function public.whatsapp_log_transaction(uuid,uuid,numeric,text,text,text,text,text,text,text,date,text) from public, anon, authenticated;
grant execute on function public.whatsapp_log_transaction(uuid,uuid,numeric,text,text,text,text,text,text,text,date,text) to service_role;

CREATE OR REPLACE FUNCTION public.whatsapp_pay_loan(p_profile_id uuid, p_household_id uuid, p_debt_id uuid, p_amount numeric, p_date date, p_wa_message_id text, p_account_alias text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_member  uuid;
  v_role    text;
  v_claimed int;
  d         public.debts%rowtype;
  v_funding uuid;
  v_result  jsonb;
  v_code    text;
  v_detail  text;
begin
  -- Q3a (INT-TXN-14): the activity log names the person this message came from.
  perform set_config('vyact.actor', p_profile_id::text, true);
  -- 1. Claim the message, exactly as whatsapp_log_transaction does.
  insert into public.whatsapp_inbound_messages (wa_message_id, profile_id, household_id, direction)
    values (p_wa_message_id, p_profile_id, p_household_id, 'inbound')
    on conflict (wa_message_id) do nothing;
  update public.whatsapp_inbound_messages
     set processed_at = now(),
         profile_id   = coalesce(profile_id, p_profile_id),
         household_id = coalesce(household_id, p_household_id)
   where wa_message_id = p_wa_message_id and processed_at is null;
  get diagnostics v_claimed = row_count;
  if v_claimed = 0 then return jsonb_build_object('status', 'duplicate'); end if;

  -- 2. A write role in this household.
  select id, role into v_member, v_role from public.memberships
   where household_id = p_household_id and user_id = p_profile_id limit 1;
  if v_member is null then return jsonb_build_object('status', 'error', 'reason', 'not_a_member'); end if;
  if v_role = 'viewer' then return jsonb_build_object('status', 'error', 'reason', 'read_only_member'); end if;

  select * into d from public.debts where id = p_debt_id and household_id = p_household_id and deleted_at is null;
  if not found then return jsonb_build_object('status', 'error', 'reason', 'debt_unavailable'); end if;

  -- 3. The account it was paid from: the one named, else the loan's own, else the household default.
  if nullif(btrim(p_account_alias), '') is not null then
    select id into v_funding from public.accounts
     where household_id = p_household_id and kind in ('bank', 'cash') and deleted_at is null and not is_archived
       and lower(name) like '%' || lower(btrim(p_account_alias)) || '%'
       -- F1 (D7): a partial name match is an automatic pick and skips money set aside; an exact name is honoured.
       and (lower(name) = lower(btrim(p_account_alias)) or coalesce(set_aside, false) = false)
     order by is_default desc, created_at limit 1;
  end if;
  v_funding := coalesce(v_funding,
    (select id from public.accounts where id = d.funding_account_id and kind in ('bank', 'cash') and deleted_at is null and not is_archived),
    (select id from public.accounts where household_id = p_household_id and kind in ('bank', 'cash') and deleted_at is null
        and not is_archived and coalesce(set_aside, false) = false  -- F1 (D7): skips money set aside
        order by is_default desc, (kind = 'bank') desc, created_at limit 1));

  -- 4. The server's split. A refusal is an answer, not a failure: the message stays claimed.
  begin
    v_result := public.loan_payment_core(p_profile_id, md5('wa-loan:' || p_wa_message_id)::uuid, d.id, 'emi',
      p_amount, coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date), v_funding, v_member, null, null, null, null);
  exception when sqlstate '22023' or sqlstate '42501' then
    get stacked diagnostics v_code = message_text, v_detail = pg_exception_detail;
    return jsonb_build_object('status', 'refused', 'reason', v_code, 'figure', nullif(v_detail, ''),
      'loan', d.name);
  end;

  update public.whatsapp_inbound_messages
     set payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object('loan_payment',
           jsonb_build_object('debt_id', d.id, 'operation_id', v_result->>'operation_id'))
   where wa_message_id = p_wa_message_id;
  return v_result || jsonb_build_object('loan', d.name);
end;
$function$;

revoke all on function public.whatsapp_pay_loan(uuid, uuid, uuid, numeric, date, text, text) from public, anon, authenticated;
grant execute on function public.whatsapp_pay_loan(uuid, uuid, uuid, numeric, date, text, text) to service_role;
