-- v10.153.0 (owner decision 19 Dec 2026, persona review A-BUG-03) — an account's opening balance is true ON A DAY.
--
-- A person who adds a bank account with "Balance today" and then enters this month's salary and bills, dated earlier,
-- saw those entries added on top of a balance that already contained them (the salary counted twice). Now the
-- opening balance carries the day it is true on; entries dated before that day are history and never change the
-- balance. Accounts made before this release keep opening_as_of NULL, so every entry still counts for them (nothing
-- that exists changes). The app writes the day for every new account (default: today).

alter table public.accounts add column if not exists opening_as_of date;

comment on column public.accounts.opening_as_of is
  'v10.153.0 — the day opening_balance is true on. Entries dated before it are history and do not change the balance. NULL (accounts made before v10.153.0): every entry counts.';

-- The server fold (account_ledger_balance) reads the same rule as the app (lib/accountBalance.ts computeAccountBalance).
-- This is 20261112120000's definition, plus the opening_as_of filter on both the entries and the split receipts.
create or replace function public.account_ledger_balance(p_account uuid)
returns numeric
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with acc as (select * from public.accounts where id = p_account),
  amounts as (
    select t.type, t.account_id, t.to_account_id,
           case when public.split_full_debit(t.type, t.extras) then t.amount
                when t.extras -> 'split' ->> 'isSplit' = 'true'
                 and jsonb_typeof(t.extras -> 'split' -> 'yourShare') = 'number'
                then (t.extras -> 'split' ->> 'yourShare')::numeric
                else t.amount end as amount
      from public.transactions t, acc
     where t.deleted_at is null and (t.account_id = p_account or t.to_account_id = p_account)
       and (acc.opening_as_of is null or t.date >= acc.opening_as_of)
  ),
  receipts as (
    select coalesce(sum((p ->> 'share')::numeric), 0) as total
      from public.transactions t, acc, jsonb_array_elements(case when jsonb_typeof(t.extras -> 'split' -> 'participants') = 'array'
                                     then t.extras -> 'split' -> 'participants' else '[]'::jsonb end) p
     where t.household_id = acc.household_id and t.deleted_at is null
       and public.split_full_debit(t.type, t.extras)
       and p ->> 'paid' = 'true' and coalesce(p ->> 'isYou', '') <> 'true'
       -- A paid share that names no account came back into the account the bill was paid from.
       and coalesce(p ->> 'paidInto', t.account_id::text) = acc.id::text
       and jsonb_typeof(p -> 'share') = 'number'
       and (acc.opening_as_of is null or t.date >= acc.opening_as_of)
  )
  select round(coalesce(a.opening_balance, 0) + coalesce(a.reconciliation_offset, 0)
       + coalesce((select sum(m.amount) from amounts m
                    where m.to_account_id = a.id and m.type in ('income', 'transfer', 'investment')), 0)
       - coalesce((select sum(m.amount) from amounts m
                    where m.account_id = a.id and m.type in ('expense', 'transfer', 'investment')), 0)
       + (select total from receipts), 2)
    from acc a
$$;

revoke all on function public.account_ledger_balance(uuid) from public, anon, authenticated;
grant execute on function public.account_ledger_balance(uuid) to service_role;
