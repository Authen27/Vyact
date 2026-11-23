# Pip eval

How Pip's skills are measured before a release (v10.145.0, 23 Nov 2026). Pip is one assistant for every
customer; it gets better through its shared skills, and this is how we know whether a change helped.

## What it is

| Part | Where | What it holds |
|---|---|---|
| Households | `react/src/lib/pipEval/households.ts` | Five made-up households with known numbers: a family of four in India (₹), a young couple in the US ($), a single parent in the UK on freelance income (£), a retired couple in India (₹), and a new user with 12 days of data (₹). Dates are built back from today. |
| Question bank | `react/src/lib/pipEval/questions.ts` + `wordings.ts` | 115 questions across nine skills (record, change, look up, explain, forecast, plan, teach, boundaries, conversations), each with its ideal reading, what Pip must produce, and other ways to say it (about 490 wordings in all). 25 are marked **GAP**: the right answer is defined, Pip can't give it yet. |
| Scoring | `react/src/lib/pipEval/score.ts` | The three checks below and the scorecard. |
| Staff page | `/staff/pip-eval` (`react/src/pages/StaffPipEval.tsx`) | Runs the checks. Staff only (`admin_roles`); linked from Settings › Pip's answers. |
| Model access | `supabase/functions/pip-eval` | The production model with Pip's own server prompts, for staff only. No customer limits, no `ai_usage` row; each call's tokens and cost are logged. |

## The three checks

| Check | Question it answers | Model | When |
|---|---|---|---|
| **Facts** | Given the right reading, does Pip compute the right outcome, card, reply and facts? | None | Every PR, in CI (`pipEvalFacts.test.ts`); also on the page |
| **Understanding** | Does the real model read each wording as the right intent, with the right details (amount, category, day, …)? | Production | Before a release, from the page |
| **Answers** | Does the real model's answer follow the rules: a figure, assumptions stated for a forecast, "not enough history" for the new user, no unasked advice, no product named, simpler when asked? | Production | Before a release, from the page; a person reads the ten sample answers it shows |

**Bars:** facts 100%; understanding 90% per skill and 100% for boundaries; answers 80%. GAP questions are run but not
counted.

## Using it

1. Before a release that touches Pip, open `/staff/pip-eval` on vyact.app and run **Understanding**, then **Answers**.
   A full understanding run is about 490 model calls (a few cents on the current model). Download the results.
2. A failing wording points to one of five places to fix:
   - the classify prompt's intent list or examples (`askVyactLlm.ts`);
   - the rules that compute the facts (`resolve()` in `askVyactBackend.ts`);
   - which facts the model is given;
   - the phrasing rules (`PHRASE_SYSTEM`);
   - the Learn content.
3. The fix ships with its regression test, and the case stays in the bank.
4. When a GAP skill is built, give its case a full expectation and remove the GAP note. The facts check then guards it.

## Growing the bank

Add a case only with an ideal reading and an expectation. Wordings must keep the case's checked details (the same
amount, the same category), because the understanding check compares them. Real wording comes from the owner's staff
transcript, from invited testers (only if the owner extends the transcript to them), and from how people ask money
questions in public, paraphrased and never copied.

After launch, customer messages are never stored. Instead, the per-intent signals (clarify rate, low confidence,
"rephrase", thumbs down, cancelled cards) show which skill needs more questions.
