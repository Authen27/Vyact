-- v10.145.1 (owner, 7 Dec 2026) — Pip never uses a free-tier model.
--
-- The OpenRouter `nvidia/nemotron-3-super-120b-a12b:free` row sat enabled at
-- priority 110, under Bedrock Nova Lite (120). The router only ever serves the
-- top row, so it was dormant, but switching the Bedrock row off would have sent
-- every Pip question to a free endpoint that may log or train on prompts. The
-- owner asked for it to be switched off permanently.
--
-- 1. Switch off any enabled free-tier row (prod: done by hand on 7 Dec; this
--    makes every database match).
-- 2. Refuse to enable one again. The router mirrors this (`isFreeTierModel` in
--    supabase/functions/_shared/agent/router.ts) so a row can never be served
--    even if the constraint were dropped.

update public.ai_model_configs
   set enabled = false
 where enabled = true
   and btrim(model) ~* ':free$';

alter table public.ai_model_configs
  drop constraint if exists ai_model_configs_no_free_models_chk;

alter table public.ai_model_configs
  add constraint ai_model_configs_no_free_models_chk
  check (enabled = false or btrim(model) !~* ':free$');

comment on constraint ai_model_configs_no_free_models_chk on public.ai_model_configs is
  'Pip never uses a free-tier model (may log or train on prompts). Owner, 7 Dec 2026.';
