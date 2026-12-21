-- F1 (v10.155.0, D7) — automatic account picks skip money set aside.
--
-- Checks supabase/migrations/20261221120100_f1_set_aside_auto_pick.sql: when a WhatsApp message names only a kind
-- ("bank") or no account, the server's pick skips a bank account marked set aside (accounts.set_aside = true) and
-- falls to the next everyday account, then to Cash in Hand. An account named exactly is honoured.
--
--   B  the only bank account is set aside      → "bank" lands on Cash in Hand (not a refusal)
--   A  the default bank account is set aside    → "bank" lands on the everyday bank account
--   C  the set-aside account's exact name       → lands on it
--   D  whatsapp_pay_loan, no alias, no funding account on the loan, the default set aside
--                                               → the everyday bank account pays
--   E  income "got 20 in bank", the only bank account set aside
--                                               → lands on that bank (R18: income never falls to Cash)
--   E2 income "bank" once an everyday bank exists → lands on the everyday bank (set aside ordered last)
--   F  whatsapp_pay_loan, a partial-name alias ("rainy") matching only the set-aside account
--                                               → skipped; the everyday bank account pays
--   G  whatsapp_pay_loan, the loan's own funding_account_id is the set-aside account
--                                               → honoured (a person chose it)
--
-- A made-up household; no real figures. Zero-cost: the block always ends with `raise exception`, so Postgres
-- rolls back everything it did. Safe on a real project (including prod) with no lasting effect. Never remove
-- that trailing RAISE.
--
-- Run (only after the owner approves the deploy): paste into the Supabase SQL editor, or
--   supabase db execute --file supabase/tests/f1_set_aside_auto_pick.sql
-- A PASS reads "F1 auto-pick check — PASS" with every case named; a failing case raises "F1 auto-pick check —
-- FAIL <case>" instead, and anything else (a setup error) is not a pass.

do $$
declare
  v_user   uuid;
  v_hh     uuid;
  v_cash   uuid;
  v_saver  uuid;
  v_joint  uuid;
  v_debt   uuid;
  v_debt2  uuid;
  v_res    jsonb;
  v_got    uuid;
  v_msg    text;
begin
  select id into v_user from auth.users limit 1;
  if v_user is null then
    raise exception 'TEST ABORTED — no auth.users row available to borrow as the test household owner';
  end if;

  insert into households (name, type, base_currency, created_by)
  values ('__f1_set_aside_auto_pick_test__', 'family', 'USD', v_user)
  returning id into v_hh;
  -- handle_new_household() has inserted the owner's membership row.
  if not exists (select 1 from memberships where household_id = v_hh and user_id = v_user) then
    raise exception 'TEST SETUP FAILED — expected an owner membership row, found none';
  end if;

  select id into v_cash from accounts
   where household_id = v_hh and kind = 'cash' and deleted_at is null and not is_archived limit 1;
  if v_cash is null then
    insert into accounts (household_id, kind, name, currency, opening_balance, created_at)
    values (v_hh, 'cash', 'Cash in Hand', 'USD', 0, now() - interval '30 days')
    returning id into v_cash;
  end if;

  -- The only bank account: set aside, and the household default.
  insert into accounts (household_id, kind, name, currency, is_default, opening_balance, set_aside, created_at)
  values (v_hh, 'bank', 'F1 Rainy day', 'USD', true, 900, true, now() - interval '20 days')
  returning id into v_saver;

  -- B: the only bank account is set aside → the kind word "bank" lands on Cash in Hand.
  v_msg := 'f1-auto-pick-b-' || gen_random_uuid();
  v_res := public.whatsapp_log_transaction(v_user, v_hh, 20, 'USD', 'expense', 'other_expense', 'bank', null,
                                           v_msg, 'F1 test B', null, null);
  if v_res->>'status' <> 'success' then
    raise exception 'F1 auto-pick check — FAIL B: expected success, got %', v_res;
  end if;
  select account_id into v_got from transactions where id = (v_res->>'transaction_id')::uuid;
  if v_got is distinct from v_cash then
    raise exception 'F1 auto-pick check — FAIL B: expected Cash in Hand %, got % (%)', v_cash, v_got, v_res->>'account_name';
  end if;

  -- E: income names only the kind; the only bank account is set aside → it still lands there, not in Cash.
  v_msg := 'f1-auto-pick-e-' || gen_random_uuid();
  v_res := public.whatsapp_log_transaction(v_user, v_hh, 20, 'USD', 'income', 'other_income', 'bank', null,
                                           v_msg, 'F1 test E', null, null);
  select to_account_id into v_got from transactions where id = (v_res->>'transaction_id')::uuid;
  if v_res->>'status' <> 'success' or v_got is distinct from v_saver then
    raise exception 'F1 auto-pick check — FAIL E: expected F1 Rainy day %, got % (%)', v_saver, v_got, v_res;
  end if;

  -- An everyday bank account, newer than the set-aside default; set_aside never asked (NULL).
  insert into accounts (household_id, kind, name, currency, is_default, opening_balance, created_at)
  values (v_hh, 'bank', 'F1 Joint', 'USD', false, 500, now() - interval '10 days')
  returning id into v_joint;
  if not exists (select 1 from accounts where id = v_saver and is_default) then
    raise exception 'TEST SETUP FAILED — the set-aside account should still be the household default';
  end if;

  -- A: the default bank account is set aside → "bank" lands on the everyday bank account.
  v_msg := 'f1-auto-pick-a-' || gen_random_uuid();
  v_res := public.whatsapp_log_transaction(v_user, v_hh, 20, 'USD', 'expense', 'other_expense', 'bank', null,
                                           v_msg, 'F1 test A', null, null);
  select account_id into v_got from transactions where id = (v_res->>'transaction_id')::uuid;
  if v_res->>'status' <> 'success' or v_got is distinct from v_joint then
    raise exception 'F1 auto-pick check — FAIL A: expected F1 Joint %, got % (%)', v_joint, v_got, v_res;
  end if;

  -- C: the set-aside account named exactly → lands on it (case-insensitive, as before).
  v_msg := 'f1-auto-pick-c-' || gen_random_uuid();
  v_res := public.whatsapp_log_transaction(v_user, v_hh, 20, 'USD', 'expense', 'other_expense', 'f1 rainy day', null,
                                           v_msg, 'F1 test C', null, null);
  select account_id into v_got from transactions where id = (v_res->>'transaction_id')::uuid;
  if v_res->>'status' <> 'success' or v_got is distinct from v_saver then
    raise exception 'F1 auto-pick check — FAIL C: expected F1 Rainy day %, got % (%)', v_saver, v_got, v_res;
  end if;

  -- D: a loan with no paying account of its own, paid by WhatsApp with no account named. The default is set
  -- aside, so the fallback (default first, bank before cash, oldest first) lands on the everyday bank account.
  insert into debts (household_id, type, name, current_balance, interest_rate, minimum_payment, due_date, currency,
                     direction)
  values (v_hh, 'personal_loan', 'F1 test loan', 1000, 0, 100, current_date, 'USD', 'owed_by_me')
  returning id into v_debt;
  v_msg := 'f1-auto-pick-d-' || gen_random_uuid();
  v_res := public.whatsapp_pay_loan(v_user, v_hh, v_debt, 100, current_date, v_msg, null);
  if v_res->>'status' <> 'success' then
    raise exception 'F1 auto-pick check — FAIL D (inconclusive): the payment did not go through: %', v_res;
  end if;
  select (request->>'funding')::uuid into v_got from loan_payment_events
   where operation_id = md5('wa-loan:' || v_msg)::uuid;
  if v_got is distinct from v_joint then
    raise exception 'F1 auto-pick check — FAIL D: expected F1 Joint % to pay, got %', v_joint, v_got;
  end if;

  -- E2: income "bank" with an everyday bank account present → the everyday one (set aside is ordered last).
  v_msg := 'f1-auto-pick-e2-' || gen_random_uuid();
  v_res := public.whatsapp_log_transaction(v_user, v_hh, 20, 'USD', 'income', 'other_income', 'bank', null,
                                           v_msg, 'F1 test E2', null, null);
  select to_account_id into v_got from transactions where id = (v_res->>'transaction_id')::uuid;
  if v_res->>'status' <> 'success' or v_got is distinct from v_joint then
    raise exception 'F1 auto-pick check — FAIL E2: expected F1 Joint %, got % (%)', v_joint, v_got, v_res;
  end if;

  -- F: a payment whose alias is only part of the set-aside account's name ("rainy") → skipped, the fallback pays.
  v_msg := 'f1-auto-pick-f-' || gen_random_uuid();
  v_res := public.whatsapp_pay_loan(v_user, v_hh, v_debt, 100, current_date, v_msg, 'rainy');
  if v_res->>'status' <> 'success' then
    raise exception 'F1 auto-pick check — FAIL F (inconclusive): the payment did not go through: %', v_res;
  end if;
  select (request->>'funding')::uuid into v_got from loan_payment_events
   where operation_id = md5('wa-loan:' || v_msg)::uuid;
  if v_got is distinct from v_joint then
    raise exception 'F1 auto-pick check — FAIL F: expected F1 Joint % to pay, got %', v_joint, v_got;
  end if;

  -- G: a loan whose own paying account is the set-aside one → honoured, a person chose it.
  insert into debts (household_id, type, name, current_balance, interest_rate, minimum_payment, due_date, currency,
                     direction, funding_account_id)
  values (v_hh, 'personal_loan', 'F1 test loan G', 1000, 0, 100, current_date, 'USD', 'owed_by_me', v_saver)
  returning id into v_debt2;
  v_msg := 'f1-auto-pick-g-' || gen_random_uuid();
  v_res := public.whatsapp_pay_loan(v_user, v_hh, v_debt2, 100, current_date, v_msg, null);
  if v_res->>'status' <> 'success' then
    raise exception 'F1 auto-pick check — FAIL G (inconclusive): the payment did not go through: %', v_res;
  end if;
  select (request->>'funding')::uuid into v_got from loan_payment_events
   where operation_id = md5('wa-loan:' || v_msg)::uuid;
  if v_got is distinct from v_saver then
    raise exception 'F1 auto-pick check — FAIL G: expected F1 Rainy day % to pay, got %', v_saver, v_got;
  end if;

  raise exception
    'F1 auto-pick check — PASS: B (only bank set aside → Cash in Hand), A (set-aside default → everyday bank), C (exact name → set-aside account), D (loan payment → everyday bank), E (income, only bank set aside → that bank), E2 (income → everyday bank first), F (partial name → set-aside skipped), G (loan funding account → honoured). Rolled back.';
end $$;
