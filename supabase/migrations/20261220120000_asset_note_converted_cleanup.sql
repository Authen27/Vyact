-- v10.154.1 — clear the note v10.26.0 wrote on every asset converted from an investment account
-- (persona review: "Converted from the investment account on 2026-09-11 (v10.26.0)." showed as the
-- person's own note). Owner decision 19 Dec 2026: blank ONLY notes that are exactly that generated text;
-- a note the person changed or wrote is left alone.
--
-- Reversible: every row changed is kept in maintenance.asset_notes_archive_20261220 (not exposed through
-- the API). To undo:
--   update public.assets a set note = r.note from maintenance.asset_notes_archive_20261220 r
--    where a.id = r.id and a.note is null;

BEGIN;

create schema if not exists maintenance;
create table if not exists maintenance.asset_notes_archive_20261220 (
  id uuid primary key,
  household_id uuid,
  note text not null,
  archived_at timestamptz not null default now()
);

insert into maintenance.asset_notes_archive_20261220 (id, household_id, note)
select a.id, a.household_id, a.note
  from public.assets a
 where a.note ~ '^Converted from the investment account on [0-9]{4}-[0-9]{2}-[0-9]{2} \(v10\.26\.0\)\.$'
on conflict (id) do nothing;

update public.assets a
   set note = null
  from maintenance.asset_notes_archive_20261220 r
 where a.id = r.id
   and a.note = r.note;

COMMIT;
