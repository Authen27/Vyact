-- v10.155.0 (owner decision 20 Dec 2026, F1) — "money set aside".
--
-- A bank account or a liquid manual asset can be marked as money set aside: kept out of "Spendable now" (what the
-- household can spend), still counted in net worth and months covered. Three states: true = set aside, false =
-- everyday, NULL = never asked (counts as everyday). Existing rows stay NULL; there is no backfill.
--
-- Only a bank account can be set aside, and only a liquid asset: the checks refuse a true on any other kind.
-- Undo: revert 20261221120100 first (the redefined WhatsApp functions read set_aside), then:
--   alter table public.accounts drop constraint if exists accounts_set_aside_bank_only;
--   alter table public.assets   drop constraint if exists assets_set_aside_liquid_only;
--   alter table public.accounts drop column if exists set_aside;
--   alter table public.assets   drop column if exists set_aside;

alter table public.accounts add column if not exists set_aside boolean;
alter table public.assets   add column if not exists set_aside boolean;

comment on column public.accounts.set_aside is
  'v10.155.0 — money set aside (bank accounts only). true = kept out of Spendable now, still in net worth; false = everyday; NULL = never asked.';
comment on column public.assets.set_aside is
  'v10.155.0 — money set aside (liquid assets only). true = kept out of Spendable now, still in net worth; false = everyday; NULL = never asked.';

alter table public.accounts drop constraint if exists accounts_set_aside_bank_only;
alter table public.accounts add constraint accounts_set_aside_bank_only
  check (set_aside is not true or kind = 'bank');

alter table public.assets drop constraint if exists assets_set_aside_liquid_only;
alter table public.assets add constraint assets_set_aside_liquid_only
  check (set_aside is not true or liquidity = 'liquid');
