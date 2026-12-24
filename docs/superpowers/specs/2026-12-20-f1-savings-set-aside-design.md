# F1 — Savings ("money set aside") accounts: design

Date: 2026-12-20 · Owner decisions: 20 Dec 2026, one question at a time · Target: v10.155.0 (MINOR: customer-visible)

## Intent and why

A household keeps money aside (a buffer or a savings account) that is theirs but is not for today's spending. Today Vyact counts every bank balance as spendable. In the Emma & Daan review, their €18,000 savings account was added into "Spendable now": €21,850 on day one, when their joint account held €3,850 (ED-BUG-06, ED-IMP-07). That one wrong figure flows into Accounts, Net Worth's Cash available, and Pip's "what can I spend" and "can I afford it next month" answers.

The goal: a household can say "this account is money set aside". After that, the figures for *what we can spend* leave it out, while the figures for *what we own* and *how long we'd last* still count it.

v9 (migration `20260608120000`) remapped `checking`/`savings`/`wallet`/`other` to `bank`, so the original type is gone from the data.

## Goals

1. An account can be marked as *money set aside*, from the account form or from a one-time nudge.
2. Set-aside balances (bank accounts and liquid manual assets marked set aside) are **left out of**:
   - Spendable now (Accounts)
   - Net Worth's "Cash available"
   - Pip's free-to-spend
   - "per day for the rest of the month" (where it reads free cash)
   - "Can I afford X next month"
3. Set-aside balances **still count in**:
   - Net worth (as an asset)
   - Months covered (runway, Dashboard and Net Worth)
   - Pip's liquid-savings figure
4. Set-aside money is shown on its own line on Accounts and Net Worth.
5. An expense can be paid from a set-aside account, using bank-transfer or cash-style methods only, never a card:
   - The form shows "Paid from money set aside".
   - The month view shows "Taken from money set aside: X".
6. Existing households are never changed without a tap.

## Non-goals

- Transfers into or out of set-aside accounts do **not** count toward Budgets' "Set aside this month" target, which stays Invest-only (owner decision). Savings rate is unchanged; transfers stay neutral.
- No sixth account kind (owner chose approach A).
- No interest tracking, savings goals per account, or pots.
- No automatic conversion by name.

## Anti-goals (failure even if it "works")

- An everyday account gets marked as set aside without the person's tap, and Spendable now silently drops. This matters especially in countries where the everyday salary/UPI account is called a "Savings Account".
- Screens disagree: Accounts, Net Worth and Pip must give the same free-to-spend figure (Q5-005 invariant: Accounts = Net Worth = Pip).
- Anything that works with bank accounts today stops working for a set-aside account: transfers, reconcile, archive guard, opening balance/as-of, the bank-text reader, the WhatsApp entry path, Pip proposals.

## Owner decisions (as decided)

| # | Question | Decision |
|---|---|---|
| D1 | Which figures it counts in | Buffer, not spendable: out of Spendable now and Pip's spend/afford answers; in Net worth and Months covered; its own line |
| D2 | Transfers in/out and "Set aside this month" | Don't count transfers. "Set aside" stays Invest-only |
| D3 | Existing accounts | Mark it yourself, plus one nudge per matching account, never automatic |
| D4 | Expenses from savings | Allowed, flagged; no card methods; "paid from" label and month line |
| D5 | How to build | A: a mark on Bank accounts, not a new kind |
| D6 | Wording and false matches | Ask by purpose; the nudge uses set-aside words, and bare "savings" only when the household has another everyday bank account |
| D7 | Automatic account picks (WhatsApp, bank-text reader, Pip capture, loan/EMI automation, alias match) | Skip set-aside accounts and fall back towards Cash; a set-aside account is used only when the person names or chooses it |
| D8 | Savings entered as a manual liquid asset (e.g. "Emergency fund" on Net Worth) | The same "Everyday / Money set aside" choice on liquid manual assets |

## Approaches (D5)

- **A. A mark on bank accounts (chosen).** The kind stays `bank` and a new column carries the purpose. Every bank path keeps working: transfers, reconcile, archive guard, the bank-text reader, the server functions. Only the free-cash figures, the payment-method list and the labels change. Trade-off: future features must check the mark on purpose.
- **B. A sixth kind `savings`.** Closest to how people think, but about 31 app checks and several DB functions test `kind = 'bank'` (transfers, reconcile, `accounts_guard_lifecycle`, SMS/WhatsApp paths). Any one that is missed breaks quietly, which is the failure v9 removed. Rejected.
- **C. A separate "pots" feature.** Rejected: savings accounts are real accounts with real balances.

## Design

### Data

- New column `accounts.set_aside boolean null`. The three states:

  | Value | Meaning | Where it comes from |
  |---|---|---|
  | `true` | Money set aside | The person chose it |
  | `false` | Everyday spending | The person chose it, or the account was created through the form after this release |
  | `null` | Never asked | Every existing row |

  The nudge shows only for `null`.
- A check constraint: `set_aside` may be `true` only when `kind = 'bank'`.
- Migration: add the column, nullable, no backfill. Regenerate `db/schema.sql`. The DB migration gates must pass.
- The mapper (`lib/supabaseAdapter.ts`) maps `set_aside` ↔ `Account.setAside?: boolean | null`. It must omit the column when the DB didn't return it, because Lane B lags the prod schema (PGRST204).
- Local-only mode stores the field on the local account.
- Writes go through the existing account update path. Check whether an account RPC whitelists columns; if it does, add `set_aside` there.

### Automatic account picks (D7)

Server paths that choose a paying account when none is named skip accounts with `set_aside = true`. They keep their existing order otherwise: default first, bank before cash, oldest first. So the pick falls to the next everyday account, and to Cash in Hand when there is no everyday bank account. Known paths, to be confirmed by grep for the `is_default` pick pattern in `supabase/migrations`:
- WhatsApp loan/EMI automation (`20261017120000_w4g_loan_automation.sql`)
- the alias match
- the WhatsApp quick entry
- SMS review
- Pip capture

Each path gets a SQL test (rolled-back DO block) where the default or oldest bank account is set aside. An account a person names or picks explicitly is always honoured.

*Builder's call (marked):* a set-aside account may keep the household-default flag. Automatic picks ignore it, so no extra default-switching step is added.

### Manual liquid assets (D8)

New column `assets.set_aside boolean null`, same three states, settable only on assets counted as liquid. The asset form on Net Worth shows the same "What is this for?" choice for liquid assets. `setAsideHeld` in `computeNetWorth()` adds set-aside liquid assets. The nudge stays accounts-only (my call: manual assets are few and named on purpose).

### One free-cash rule

`computeNetWorth()` (`lib/netWorth.ts`) adds `setAsideHeld`, the sum of balances of `bank` accounts with `setAside === true`, archived included, plus set-aside liquid manual assets (D8), the same way `liquidAssets` counts archived.

- `liquidAssets` is unchanged and still includes set-aside money.
- Free to spend becomes `liquidAssets − setAsideHeld − cardDues` everywhere. Today's consumers:

  | Consumer | Where |
  |---|---|
  | Spendable now | `accountsSummary()` in `lib/accountsView.ts` |
  | Free-to-spend summary | `lib/aiSummary.ts` (`liquidAssets`, `cardDues`) |
  | Free to spend after card dues | `lib/askVyactBackend.ts` (`free_to_spend_after_card_dues`) |
  | Free today | `lib/askVyactBackend.ts` (`freeToday`) |
  | Can I afford X next month | `lib/pipNextMonth.ts` |
  | Per day for the rest of the month | `lib/pipDaily.ts`, wherever it reads free cash |
  | Net Worth's "Cash available" | `pages/NetWorth.tsx` |
| Reports' "Cash available" (*builder's call, marked*) | `pages/Reports.tsx:270` |

- In `accountsSummary`, set-aside accounts go to a new `setAside` total, not to `cashAvailable`. So:
  - `cashAvailable` = everyday bank and cash balances
  - `spendableNow` = `cashAvailable − cardOutstanding`
- *Builder's call (marked):* the Net Worth "Cash available" tile's 6-month cushion colour (`NetWorth.tsx:228`) keeps comparing the total including set-aside money, so marking savings doesn't turn the tile red.
- Months covered (`lib/essentialRunway.ts`) keeps reading `liquidAssets`, so set-aside money is still counted. Its basis label stays.
- Pip's `liquid_savings` keeps reading `liquidAssets`. A new `set_aside` value is passed so Pip can say "€X of that is set aside".
- Glossary (`lib/glossary.ts`):
  - `cashAvailable`: "Cash and everyday bank balances you can use today"
  - `spendableNow`: "Cash available after card dues. Money set aside is not included."
  - New `setAside`: "Money set aside: savings you keep apart from everyday spending. Counted in net worth and months covered, not in what you can spend."
- An invariant test extends Q5-005 so that Accounts' Spendable now, Net Worth's free figure and Pip's free-to-spend are equal on a household that has a set-aside account.

### What people see

**Account form** (`components/accounts/AccountFormModal.tsx`). Only for the Bank kind:

```
What is this account for?
( ) Everyday spending
( ) Money set aside
    Set aside is kept out of Spendable now. It still counts in your net worth.
```

- New bank accounts default to Everyday spending (`false`).
- Editing an account where `set_aside` is `null` shows neither option selected. Saving without choosing keeps `null`.
- Choosing "Money set aside" changes the payment methods offered:
  - drops every card method (debit/credit);
  - keeps bank transfer, standing order/direct debit, UPI and other account-to-account methods that `paymentModesFor` offers for the currency, plus cheque;
  - removes an already-saved card method on save, after a one-line note in the form.

**Accounts page** (`pages/Accounts.tsx`):
- A new line under the hero, next to Cash available: `Money set aside  €18,000`, shown only when > 0.
- Set-aside accounts carry a small "Set aside" tag in the list.

**One-time nudge** (D3, D6) on Accounts. A card shows for each bank account with `set_aside === null` whose name matches:
- set-aside words (case-insensitive, whole words): `saver`, `savings saver`, `spaar`, `spaarrekening`, `ISA`, `emergency`, `buffer`, `rainy day`, `RD`, `FD`, `recurring deposit`, `fixed deposit`, `sparkonto`, `livret`, `épargne`; or
- `savings`/`saving`, only when the household has at least one *other* non-archived bank account whose name does not match these words (*builder's call, marked*). So "HDFC Savings" + "SBI Savings" gets no nudge, while "Joint" + "Savings" does.

The card reads: "Is {name} money set aside? It would be kept out of Spendable now." with **Yes, set aside** / **No, it's for everyday spending**. Either answer writes `true`/`false`, so the card never shows again for that account on any device. One card at a time, oldest account first.

*Builder's call (marked):* entries from the bank-text reader, WhatsApp or Pip that carry a card method on a set-aside account are recorded as the bank or person reported them. Only the forms hide card methods.

**Transaction form**: when the chosen account is set aside, a caption under the account reads "Paid from money set aside". Card methods aren't offered (they come from the account's methods).

**Transactions month view**: under the existing "Also moved" line, `Taken from money set aside: €900` shows when expenses paid from set-aside accounts in the period are > 0. It is a note, not a change to "Out". Those expenses already count as spending.

**Net Worth**: the "Cash available" tile uses the everyday figure, and a "Money set aside" tile or line is added beside it. Net worth itself is unchanged.

**Pip**: free-to-spend answers use the new rule. When `set_aside > 0` and the person asks what they can spend or afford, the answer says the set-aside amount was left out: "not counting €18,000 you keep set aside". This needs the generated agent engine rebuilt (`scripts/build-agent-engine.mjs`). The server `householdLoader` must select `set_aside`. The classify prompt must stay ≤12,000 characters (PIP-PLAN-006).

### Wording

The user-facing term is **"money set aside"** / **"Set aside"**, never "Savings account". In some countries "Savings Account" is the everyday account's name (D6). This matches the Accounts line decided in D1 ("Savings · set aside" becomes "Money set aside").

## Constraints

- Release checklist, gates, Lane A and the automation run before push, as standard.
- Money invariants must hold: the `vyact-money-invariants` skill and Q5-005.
- No change to transfers, reconcile, the archive guard (it already blocks archiving a bank account with a balance, and a set-aside account is bank), the SMS/WhatsApp paths, or Pip proposals, beyond reading the new field.
- Made-up households only in tests.

## Left to the builder

- Exact component placement of the new Accounts line and the Net Worth tile, within existing patterns (ui-consistency).
- Test file names and the inventory classification.
- Whether `paymentModesFor` gets a `setAside` flag or a filter at the call site.
