-- Admin v1.8.0 (consumer v10.158.1; admin review, 25 Dec 2026) — published lessons carry one byline, "Vyact".
--
-- The admin app has written that byline since the rule was made; older published lessons still held another name.
-- Only the byline changes. The touch trigger is off for this one statement, because updated_at is the public "updated"
-- date on each lesson and in the sitemap, and no lesson's text changed. The staff audit records each row.
alter table public.content_items disable trigger content_items_touch;

update public.content_items
   set author_name = 'Vyact'
 where status = 'published' and author_name is distinct from 'Vyact';

alter table public.content_items enable trigger content_items_touch;
