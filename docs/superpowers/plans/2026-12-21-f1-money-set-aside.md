# F1 Money Set Aside (v10.155.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a household mark a bank account or a liquid manual asset as *money set aside*. "What we can spend" figures then leave it out, while net worth and Months covered still count it.

**Architecture:** Approach A, chosen by the owner:
- A nullable `set_aside` boolean on `accounts` (bank only) and on `assets` (liquid only).
- One extra number, `setAsideHeld`, on the net-worth projection. Free to spend becomes `liquidAssets − setAsideHeld − cardDues` wherever it is read.
- Automatic account picks skip set-aside accounts, in two places:
  - the app: `isAutoPickable()`;
  - the database: a re-defined `whatsapp_log_transaction` and `whatsapp_pay_loan`.

**Tech Stack:** React 18 + TypeScript + Vite, Zustand store, Vitest, Playwright (Lane A), Supabase Postgres migrations, a Deno edge agent built from `react/src/lib` by `scripts/build-agent-engine.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-20-f1-savings-set-aside-design.md`. Read it first; decisions D1–D8 and the builder's calls are binding.

## Global Constraints

- **Version:** 10.155.0 (MINOR). Branch `feat/f1-savings-set-aside`, cut from origin/main at 4e0c1c78 (v10.154.1).
- **User-facing term:** "money set aside" / "Set aside". Never "Savings account". The form question is "What is this account for?" with "Everyday spending" / "Money set aside".
- **Exact copy, verbatim from the spec:**
  - Form help: "Set aside is kept out of Spendable now. It still counts in your net worth."
  - Nudge: "Is {name} money set aside? It would be kept out of Spendable now." Buttons: **Yes, set aside** / **No, it's for everyday spending**.
  - Form caption: "Paid from money set aside".
  - Month line: "Taken from money set aside: {amount}".
  - Accounts line: "Money set aside".
  - Glossary `spendableNow`: "Cash available after card dues. Money set aside is not included."
  - Glossary `cashAvailable`: "Cash and everyday bank balances you can use today".
  - Glossary `setAside`: "Money set aside: savings you keep apart from everyday spending. Counted in net worth and months covered, not in what you can spend."
  - Pip phrasing: "not counting {amount} you keep set aside".
- **Three states:** `true` = set aside, `false` = everyday, `null` = never asked. New bank accounts created through the form save `false`. Existing rows stay `null`; there is no backfill.
- **Not counted:** transfers into or out of set-aside accounts never count toward Budgets' "Set aside this month" (D2). Savings rate is unchanged.
- **Invariant:** Accounts Spendable now = Net Worth free figure = Pip free-to-spend (Q5-005, extended).
- **Mapper:** omit `set_aside` when the DB row lacks the column. Lane B lags prod (PGRST204).
- **Line endings, per file:** CRLF in HEAD → write CRLF and stage with `git -c core.autocrlf=false add`. Otherwise LF, staged with `git -c core.autocrlf=true add`.
- **Commits:** identity `-c user.name="Authen" -c user.email="121652767+Authen27@users.noreply.github.com"`, and messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Tests:** made-up households only. No real figures.
- **Pip:** `CLASSIFY_SYSTEM` stays ≤ 12,000 characters. Rebuild the engine after any lib change Pip imports.
- **Node on this host:** `export PATH="/c/Users/U.Reddy/AppData/Local/nvs/node/22.23.4/x64:$PATH"`.

## Review Focus

1. **India-style household.** "HDFC Savings" is the only bank account, plus Cash. No nudge, Spendable now unchanged, and WhatsApp spends still land on HDFC Savings when it is `null`/`false`. Pinned in Task 5 (nudge) and Task 3 (auto-pick).
2. **The only bank account is set aside.** WhatsApp "spent 20 on bank" must fall to Cash in Hand, not refuse. Pinned in Task 3 SQL test case B.
3. **An archived set-aside account that still holds money.** It counts in `setAsideHeld`, the way archived money counts in `liquidAssets`. Spendable now must not double-count. Pinned in Task 2.
4. **Switching an account from set aside back to everyday, or to a non-bank kind.** The kind change must clear `set_aside`, or the DB check refuses the save. The form must write `null` when the kind is not bank. Pinned in Task 4.
5. **Mixed currencies.** An EUR set-aside account in a GBP household is converted before it is subtracted, as `liquidAssets` is. Pinned in Task 2.

---

### Task 1: Schema, types and mappers

**Files:**
- Create: `supabase/migrations/20261221120000_f1_set_aside.sql`
- Modify: `db/schema.sql` (regenerated), `react/src/types.ts`, `react/src/lib/supabaseAdapter.ts`
- Test: `react/src/lib/__tests__/f1SetAside.test.ts` (new; classify it in `scripts/test-inventory-config.mjs` line 21's array as `'f1SetAside'`)

**Interfaces:**
- Produces:
  - `Account.setAside?: boolean | null`
  - `Asset.setAside?: boolean | null`
  - DB `accounts.set_aside boolean null` with check `accounts_set_aside_bank_only`: `set_aside is not true or kind = 'bank'`
  - DB `assets.set_aside boolean null` with check `assets_set_aside_liquid_only`: `set_aside is not true or liquidity = 'liquid'`

- [ ] **Step 1: Write failing mapper tests** in `f1SetAside.test.ts`:
  - `F1-MAP-001`: an account row with `set_aside: true` maps to `setAside === true`; `false` → `false`; `null` → `null`.
  - `F1-MAP-002`: a row without the key has no `setAside` property (`'setAside' in acc === false`).
  - `F1-MAP-003`: `toRow({...acc, setAside: true}).set_aside === true`. An account with `setAside` undefined produces a row with no `set_aside` key.
  - `F1-MAP-004`: the same three cases for assets.
- [ ] **Step 2:** Run `cd react && npx vitest run src/lib/__tests__/f1SetAside.test.ts`. Expected: FAIL.
- [ ] **Step 3: Add the fields and map them**, following the `opening_as_of` pattern at `supabaseAdapter.ts` lines 159/464/491 for accounts, and lines 145/387/397 for assets. Use spread-when-present, never a default.
- [ ] **Step 4: Write the migration.**
  - Add both columns and both checks, each guarded with `if not exists` / `drop constraint if exists`, plus a header comment with the undo SQL.
  - If any account RPC whitelists columns, add `set_aside` there. Grep `supabase/migrations` for the RPC that upserts accounts (`upsert_account` / `replace_accounts`) and for `opening_as_of` to see how v10.153.0 added its column.
  - Run `node scripts/db-migrations-check.mjs --fix`, `node scripts/validate-new-migrations.mjs` and `node scripts/migration-order-check.mjs`. All must pass, and `db/schema.sql` must be regenerated.
- [ ] **Step 5:** Run the Step 2 command. Expected: PASS.
- [ ] **Step 6: Commit** `F1: set_aside columns, types, mappers`.

### Task 2: One free-cash rule

**Files:**
- Modify:
  - `react/src/lib/netWorth.ts` (`NetWorthProjection`, `computeNetWorth`)
  - `react/src/lib/accountsView.ts` (`AccountsSummary`, `accountsSummary`)
  - `react/src/lib/aiSummary.ts`
  - `react/src/lib/askVyactBackend.ts` (lines ≈422–429, 1025, 2211)
  - `react/src/lib/pipNextMonth.ts`
  - `react/src/lib/pipDaily.ts` (only if it reads free cash)
  - `react/src/lib/glossary.ts`
- Test: `f1SetAside.test.ts`; extend `react/src/lib/__tests__/q5AppCorrectness.test.ts`

**Interfaces:**
- Consumes: `Account.setAside`, `Asset.setAside` (Task 1).
- Produces:
  - `NetWorthProjection.setAsideHeld: number`, in base currency, rounded to 2 decimals.
  - `freeToSpend(p: Pick<NetWorthProjection,'liquidAssets'|'setAsideHeld'>, cardDues: number): number`, exported from `lib/netWorth.ts`. It returns `round2(liquidAssets − setAsideHeld − cardDues)`.
  - `AccountsSummary.setAside: number`.
  - `summary.netWorth.setAsideHeld` on the AI summary, so Pip reads it.
  - `METRIC.setAside` in the glossary.

- [ ] **Step 1: Write failing tests.** Fixture: a GBP household with Cash £200, Joint (bank) £3,850, Saver (bank, `setAside: true`) €1,000 at rate 0.85 → £850, an "Emergency fund" liquid asset (`setAside: true`) £500, and a card owing £300.
  - `F1-NW-001`: `liquidAssets === 5400`, `setAsideHeld === 1350`, `netWorth` is unchanged from the same household with no marks.
  - `F1-NW-002`: `accountsSummary(...)` gives `cashAvailable 4050`, `setAside 850`, `cardOutstanding 300`, `spendableNow 3750`.
  - `F1-NW-003`: an archived set-aside account holding £100 adds 100 to both `setAsideHeld` and `liquidAssets`, and changes `spendableNow` by 0.
  - `F1-NW-004`: `freeToSpend(p, 300) === 3750`.
  - Q5-005 extension `Q5-005-SA`: on the same household, Accounts `spendableNow` = the Net Worth page's free figure = Pip's `free_to_spend_after_card_dues` numeric value, **minus the set-aside liquid asset**.
    - *Builder's note:* Accounts never counted manual assets. Assert `spendableNow` equals `freeToSpend` computed on accounts only, and assert Pip and Net Worth agree with each other, as Q5-005 does today. Keep Q5-005's existing assertion shape.
  - `F1-RUN-001`: Months covered (`essentialRunway` input) still receives `liquidAssets` 5400.
  - `F1-PIP-001`: the `pipNextMonth` free cash today excludes 1350.
- [ ] **Step 2:** Run vitest on both files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `setAsideHeld` sums converted values over the asset rows that are liquid and either (`source === 'account'` and `account.kind === 'bank'` and `account.setAside === true`) or (`source === 'asset'` and `asset.setAside === true`).
  - Archived bank accounts: `liveAssetRows` filters out archived accounts. Match exactly how `liquidAssets` treats archived money today, and pin that in F1-NW-003.
  - `accountsSummary` routes `group === 'bank' && a.setAside === true` to `setAside`.
  - Replace each `liquidAssets − cardDues` free-cash expression with `freeToSpend(...)`.
  - Pip context gains `set_aside: netMoney(setAsideHeld)` beside `liquid_savings`.
  - Update the glossary copy verbatim from Global Constraints.
- [ ] **Step 4:** Run vitest on both files plus `moneyModel.invariants` and `moneyModel.regression`. Expected: PASS. Update a golden snapshot only if the household has no set-aside marks, which should mean no change.
- [ ] **Step 5: Commit** `F1: one free-cash rule (setAsideHeld)`.

### Task 3: Automatic picks skip set-aside (D7)

**Files:**
- Modify:
  - `react/src/lib/accounts.ts` (new helper)
  - `react/src/components/chat/CaptureCard.tsx:48`
  - `react/src/components/chat/SplitCaptureCard.tsx:52`
  - `react/src/components/debts/LoanPaymentSheet.tsx:50`
  - `react/src/store/slices/dataSlice.ts:756`
  - the default account of `TransactionFormModal.tsx`, wherever a new entry pre-selects an account
- Create: `supabase/migrations/20261221120100_f1_set_aside_auto_pick.sql`, `supabase/tests/f1_set_aside_auto_pick.sql`
- Test: `f1SetAside.test.ts`

**Interfaces:**
- Produces: `isAutoPickable(a: Pick<Account,'kind'|'setAside'|'isArchived'>): boolean` in `lib/accounts.ts`. It returns false when `isArchived`, or when `kind === 'bank' && setAside === true`.

- [ ] **Step 1: Write failing unit tests.**
  - `F1-PICK-001`: `isAutoPickable` returns true for `{kind:'bank', setAside:null}`, true for `false`, false for `true`, and true for `{kind:'cash'}`.
  - `F1-PICK-002`: the CaptureCard preferred-account rule, extracted as `preferredAccount(accounts, named?)` in `lib/accounts.ts`. When the default account is set aside, it returns the next everyday account. When the only bank account is set aside, it returns Cash. A named set-aside account is returned as named.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement the app side.**
  - Add `isAutoPickable` and `preferredAccount(accounts: Account[], named?: Account): Account | undefined`. Order: named; else the default where `isAutoPickable`; else the oldest auto-pickable bank account; else Cash.
  - Use `preferredAccount` at the CaptureCard, SplitCaptureCard and LoanPaymentSheet sites and in the form's default.
  - `dataSlice:756` already defaults to Cash, so leave it.
- [ ] **Step 4: Write the SQL migration.**
  - Re-create `whatsapp_log_transaction` from its current body in `20261109120600_q3a_activity_actor.sql` (line 61). Change only the alias branch: when the alias is not an exact name match, exclude `set_aside is true` rows (`and (lower(name) = lower(p_account_alias) or coalesce(set_aside,false) = false)`).
  - Re-create `whatsapp_pay_loan` from `20261017120000_w4g_loan_automation.sql`. Add `and coalesce(set_aside,false) = false` to the alias query's non-exact matches and to the final household-default fallback only. The loan's own `funding_account_id` (chosen by a person) is honoured.
  - Diff each function against its latest definition before saving. Memory: renumbering or redefining can revert later edits.
  - Keep grants.
- [ ] **Step 5: Write the SQL test** `supabase/tests/f1_set_aside_auto_pick.sql`, as a `do $$ … raise exception 'rollback' $$` block in the style of `household_delete_activity_log_regression.sql`. Cases:
  - A: default bank account set aside + an everyday bank account → "bank" alias lands on the everyday one.
  - B: the only bank account set aside → the alias "bank" lands on Cash in Hand.
  - C: an exact name of the set-aside account → lands on it.
  - D: `whatsapp_pay_loan` with no alias and no funding account, where the default is set aside → the everyday or cash account.
  Run it against prod with the zero-cost auto-rollback pattern (memory `zero-cost-prod-db-validation`) **only after the owner says to deploy**. Until then, `validate-new-migrations` plus a read of the diff is the gate.
- [ ] **Step 6:** Run the unit tests and the DB gates. Expected: PASS.
- [ ] **Step 7: Commit** `F1: automatic picks skip money set aside`.

### Task 4: Account and asset forms

**Files:**
- Modify: `react/src/components/accounts/AccountFormModal.tsx`, `react/src/lib/accounts.ts` (`paymentModesFor`), `react/src/components/assets/AssetFormModal.tsx`
- Test: `f1SetAside.test.ts`; Lane A spec `react/e2e/f1-set-aside.spec.ts` (new)

**Interfaces:**
- Produces: `paymentModesFor(kind, currency, opts?: { setAside?: boolean })`. With `setAside: true` it returns the bank list minus every card mode (any mode whose `PAYMENT_METHODS[...]?.kind === 'card'`, plus the generic debit/credit card modes).

- [ ] **Step 1: Write failing tests.**
  - `F1-MODE-001`: `paymentModesFor('bank','EUR',{setAside:true})` contains no card mode and still contains the bank-transfer mode. For INR it still contains UPI.
  - `F1-FORM-001` (unit, on the form's payload builder, extracted if needed):
    - kind bank + "Money set aside" → `setAside: true`, and saved card modes are dropped;
    - a new bank account untouched → `false`;
    - an existing `null` account saved untouched → `null`;
    - kind changed to `credit_card` → `setAside: null`.
  - `F1-ASSET-001`: the asset payload writes `setAside` only when liquidity is `'liquid'`, else `null`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Bank only: the purpose radio group with the exact copy. When the person switches to set aside and a card mode was saved, show the one-line note "Card methods aren't used on money set aside." Use the same purpose control on the asset form for liquid assets.
  - Follow the form's existing radio/segment component (ui-consistency: reuse; no new component).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `F1: purpose choice on account and asset forms`.

### Task 5: Accounts page, the line, the tag and the nudge

**Files:**
- Create: `react/src/lib/setAsideNudge.ts`
- Modify: `react/src/pages/Accounts.tsx`
- Test: `f1SetAside.test.ts`; `react/e2e/f1-set-aside.spec.ts`

**Interfaces:**
- Produces: `nudgeCandidate(accounts: Account[]): Account | null`. It returns the oldest non-archived bank account with `setAside == null` whose name matches `SET_ASIDE_WORDS`, or whose name matches `/\bsavings?\b/i` while some *other* non-archived bank account's name matches neither.
- `SET_ASIDE_WORDS`: `saver`, `spaar`, `spaarrekening`, `ISA`, `emergency`, `buffer`, `rainy day`, `RD`, `FD`, `recurring deposit`, `fixed deposit`, `sparkonto`, `livret`, `épargne`, matched as whole words, case-insensitive. RD, FD and ISA are matched case-sensitively as uppercase, so "fd" inside a name doesn't trip.

- [ ] **Step 1: Write failing tests** for `nudgeCandidate`:
  - `F1-NUDGE-001`: Joint + Savings → Savings.
  - `F1-NUDGE-002`: "HDFC Savings" + "SBI Savings" → null.
  - `F1-NUDGE-003`: "HDFC Savings" only → null.
  - `F1-NUDGE-004`: "ING Spaarrekening" alone → that account.
  - `F1-NUDGE-005`: an account already `false` or `true` → never.
  - `F1-NUDGE-006`: "Fundraising" → null (no stray FD/ISA match).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement `nudgeCandidate`.** On Accounts:
  - the "Money set aside" line beside Cash available when `summary.setAside > 0`;
  - a "Set aside" tag on those rows;
  - one nudge card, whose buttons call `upsertAccount({...acc, setAside: true|false})`.
- [ ] **Step 4: Lane A** `f1-set-aside.spec.ts` (local-only demo household):
  - mark an account set aside from the form → Spendable now drops by its balance, and the "Money set aside" line shows the balance;
  - the nudge appears for a "Savings" account next to "Joint", and disappears after **No, it's for everyday spending**;
  - run at 375 px width.
- [ ] **Step 5:** Run the unit tests and `cd react && CI=1 npx playwright test e2e/f1-set-aside.spec.ts --reporter=line`. Expected: PASS.
- [ ] **Step 6: Commit** `F1: Accounts line, tag and one-time nudge`.

### Task 6: Spending from money set aside

**Files:**
- Modify: `react/src/lib/cashFlow.ts` (`MoneyFlow`, `moneyFlow`), `react/src/pages/Transactions.tsx` (≈ line 98 and line 750), `react/src/components/transactions/TransactionFormModal.tsx`
- Test: `f1SetAside.test.ts`

**Interfaces:**
- Consumes: `Account.setAside`.
- Produces: `moneyFlow(transactions, from, to, baseCurrency, rates, accounts?: Account[])` returning an extra field `fromSetAside: number`, the sum of expenses whose `accountId` is a set-aside bank account. `spending` is unchanged.

- [ ] **Step 1: Write failing tests.**
  - `F1-FLOW-001`: a €900 expense from Saver gives `fromSetAside 900`, and `spending` includes the 900.
  - `F1-FLOW-002`: a transfer Joint→Saver of €400 gives `fromSetAside 0` and `transfers 400` (D2).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Transactions: render `Taken from money set aside: {fmt}` as its own caption line under "Also moved" when > 0, with `data-testid="txn-from-set-aside"`.
  - Form: when the chosen account is set aside, show the caption "Paid from money set aside" under the account picker.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `F1: spending from money set aside is shown`.

### Task 7: Net Worth, Reports and Pip

**Files:**
- Modify:
  - `react/src/pages/NetWorth.tsx` (≈ line 222; the tile colour at line 228)
  - `react/src/pages/Reports.tsx:270`
  - the Pip free-to-spend and afford reply templates in `react/src/lib/askVyactBackend.ts` and `pipNextMonth.ts`
  - `supabase/functions/_shared/agent/engine.generated.*` (rebuilt)
- Test: `f1SetAside.test.ts`; existing `serverEngine`/gateway tests

- [ ] **Step 1: Write failing tests.**
  - `F1-PIP-002`: with `setAsideHeld 1350`, the "what can we spend" reply includes `not counting £1,350 you keep set aside`. With 0, the reply is byte-identical to today's.
  - `F1-NWP-001`: the Net Worth "Cash available" value is the everyday figure. The tile tone still uses the total including set-aside money: assert the tone helper's input.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Net Worth: a "Money set aside" line or tile beside Cash available, shown when > 0.
  - Reports' "Cash available" uses the everyday figure (`freeToSpend` without card dues, i.e. `liquidAssets − setAsideHeld`).
  - Pip: the reply clause.
  - No change to `CLASSIFY_SYSTEM`. If one is needed, re-check the length is ≤ 12,000 characters.
- [ ] **Step 4:** Run `node scripts/build-agent-engine.mjs`, then the full vitest suite. Expected: PASS, including the gateway test CON-UNIT-W1-034.
- [ ] **Step 5: Commit** `F1: Net Worth, Reports and Pip read money set aside`.

### Task 8: Release v10.155.0

**Files:** `README.md`, `VERSIONS.md`, `react/package.json`, `react/package-lock.json` (2 occurrences), `CHANGELOG.md` (banner + `## v10.155 — Money set aside` / `### v10.155.0`), `scripts/test-inventory-config.mjs`, inventory outputs.

- [ ] **Step 1: Bump the version** in all files. Run `node scripts/version-drift-check.mjs`. Expected: PASS.
- [ ] **Step 2: Write the CHANGELOG section** in plain words:
  - what a household sees;
  - D1–D8 in one line each;
  - the two migrations and their undo.
- [ ] **Step 3: Update the inventory.** Run `sed -i '149s/240000/900000/' scripts/test-inventory.mjs && node scripts/test-inventory.mjs --update && git checkout -- scripts/test-inventory.mjs`. Expected: zero skipped.
- [ ] **Step 4: Run the gates.**
  - The three DB gates.
  - `node scripts/automation-run.mjs`. Expected: PASS. Then `git checkout -- automation-runs/INDEX.md`.
- [ ] **Step 5: Lane A.**
  - Stop any Vite preview on port 5178 and clear stale `react/node_modules/.vite/lock/*.json` whose PID is dead.
  - Run `cd react && CI=1 npx playwright test --reporter=line`. Expected: baseline 175 passed / 36 skipped, plus the new spec passing.
- [ ] **Step 6: Commit** `v10.155.0 — Money set aside`. Push the branch and open the PR against main, with the body ending in the Claude Code line. Then call `ccd_pr get_status`. Never poll CI; wait for the owner's "CI done".
