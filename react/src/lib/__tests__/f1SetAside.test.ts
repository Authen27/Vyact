import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { mapCloudRow, accountToRow, assetToRow } from '../supabaseAdapter';
import { computeNetWorth, cardDues, freeToSpend } from '../netWorth';
import { accountsSummary } from '../accountsView';
import { computeAccountBalance } from '../accountBalance';
import { convert } from '../format';
import { essentialRunway } from '../essentialRunway';
import { buildSafeSummary } from '../aiSummary';
import { resolve, type AssistantContext } from '../askVyactBackend';
import type { IntentResult } from '../askVyactIntents';
import { METRIC } from '../glossary';
import { isAutoPickable, preferredAccount } from '../accounts';
import type { Account, Asset, Profile } from '../../types';

// F1 (v10.155.0) — "money set aside". set_aside is nullable: true = set aside, false = everyday, null = never asked.
// The mapper omits the key when the database row lacks the column (Lane B lags prod: PGRST204).

const accountRow = (extra: Record<string, unknown> = {}) => ({
  id: 'a1', household_id: 'h1', asset_id: null, kind: 'bank', name: 'Rainy day', currency: 'GBP',
  is_default: false, is_archived: false, opening_balance: 100, ...extra,
});
const assetRow = (extra: Record<string, unknown> = {}) => ({
  id: 's1', household_id: 'h1', type: 'cash', name: 'Emergency fund', value: 500, currency: 'GBP',
  liquidity: 'liquid', note: null, last_updated: null, updated_at: '2026-12-21T00:00:00Z', deleted_at: null, ...extra,
});

describe('F1 set_aside mappers', () => {
  it('F1-MAP-001: account row set_aside maps true / false / null', () => {
    expect((mapCloudRow('accounts', accountRow({ set_aside: true })) as Account).setAside).toBe(true);
    expect((mapCloudRow('accounts', accountRow({ set_aside: false })) as Account).setAside).toBe(false);
    expect((mapCloudRow('accounts', accountRow({ set_aside: null })) as Account).setAside).toBeNull();
  });

  it('F1-MAP-002: an account row without the column has no setAside property', () => {
    const acc = mapCloudRow('accounts', accountRow()) as Account;
    expect('setAside' in acc).toBe(false);
  });

  it('F1-MAP-003: account toRow writes set_aside only when mentioned', () => {
    const base: Partial<Account> = { id: 'a1', kind: 'bank', name: 'Rainy day', currency: 'GBP' };
    expect(accountToRow({ ...base, setAside: true }, 'h1').set_aside).toBe(true);
    expect(accountToRow({ ...base, setAside: false }, 'h1').set_aside).toBe(false);
    expect(accountToRow({ ...base, setAside: null }, 'h1').set_aside).toBeNull();
    expect('set_aside' in accountToRow(base, 'h1')).toBe(false);
  });

  it('F1-MAP-004: the same three cases for assets', () => {
    expect((mapCloudRow('assets', assetRow({ set_aside: true })) as Asset).setAside).toBe(true);
    expect((mapCloudRow('assets', assetRow({ set_aside: false })) as Asset).setAside).toBe(false);
    expect((mapCloudRow('assets', assetRow({ set_aside: null })) as Asset).setAside).toBeNull();
    expect('setAside' in (mapCloudRow('assets', assetRow()) as Asset)).toBe(false);

    const base: Partial<Asset> = { id: 's1', type: 'cash', name: 'Emergency fund', value: 500, currency: 'GBP', liquidity: 'liquid' };
    expect(assetToRow({ ...base, setAside: true }, 'h1').set_aside).toBe(true);
    expect(assetToRow({ ...base, setAside: null }, 'h1').set_aside).toBeNull();
    expect('set_aside' in assetToRow(base, 'h1')).toBe(false);
  });
});

// ── Task 2: one free-cash rule ──────────────────────────────────────────────────────────────────────────────
// A made-up GBP household: Cash £200, Joint £3,850, Saver (set aside) held in EUR, an "Emergency fund" liquid asset
// (set aside) £500 and a card owing £300. W3b (D14): one currency per household, so a row labelled in another
// currency is read at face value through the same `convert` path liquidAssets uses; the Saver therefore holds 850.

describe('F1 one free-cash rule', () => {
  const acct = (p: Partial<Account>): Account => ({ id: crypto.randomUUID(), name: 'a', kind: 'bank', currency: 'GBP', openingBalance: 0, ...p }) as Account;
  const cash = acct({ id: 'cash', name: 'Cash in Hand', kind: 'cash', openingBalance: 200 });
  const joint = acct({ id: 'joint', name: 'Joint', openingBalance: 3850 });
  const saver = acct({ id: 'saver', name: 'Saver', currency: 'EUR', openingBalance: 850, setAside: true });
  const card = acct({ id: 'card', name: 'Visa', kind: 'credit_card', openingBalance: -300 });
  const fund: Asset = { id: 'fund', name: 'Emergency fund', type: 'savings', value: 500, currency: 'GBP', liquidity: 'liquid', setAside: true } as Asset;
  const accounts = [cash, joint, saver, card];
  const rates = { GBP: 1, EUR: 1 / 0.85 };
  const project = (accs: Account[], assets: Asset[] = [fund]) =>
    computeNetWorth({ assets, accounts: accs, debts: [], transactions: [] }, 'GBP', rates);
  const balance = (a: Account) => convert(computeAccountBalance(a, [], a.currency, rates), a.currency, 'GBP', rates);
  const profile = { baseCurrency: 'GBP', household: 'couple', language: 'en' } as unknown as Profile;

  it('F1-NW-001: liquidAssets keeps set-aside money; setAsideHeld counts it; net worth is unchanged by the marks', () => {
    const p = project(accounts);
    expect(p.liquidAssets).toBe(5400);
    expect(p.setAsideHeld).toBe(1350);
    // The Saver is counted through the same conversion as its liquidAssets row.
    expect(p.assetRows.find(r => r.id === 'saver')?.value).toBe(850);
    const unmarked = project(accounts.map(a => ({ ...a, setAside: null })), [{ ...fund, setAside: false }]);
    expect(unmarked.setAsideHeld).toBe(0);
    expect(p.netWorth).toBe(unmarked.netWorth);
    expect(p.netWorth).toBe(5100);
    expect(p.liquidAssets).toBe(unmarked.liquidAssets);
  });

  it('F1-NW-001b: only liquid bank accounts and liquid assets marked true count; cash, investments and non-liquid assets never do', () => {
    const odd = [
      acct({ name: 'Wallet', kind: 'cash', openingBalance: 40, setAside: true }),
      acct({ name: 'Brokerage', kind: 'investment', openingBalance: 900, setAside: true }),
      acct({ name: 'Everyday', openingBalance: 70, setAside: false }),
    ];
    const house: Asset = { id: 'house', name: 'House', type: 'real_estate', value: 1000, currency: 'GBP', liquidity: 'long', setAside: true } as Asset;
    expect(project(odd, [house]).setAsideHeld).toBe(0);
  });

  it('F1-NW-002: accountsSummary routes set-aside bank money to setAside, out of cash available and spendable now', () => {
    expect(accountsSummary(accounts, balance)).toEqual({
      cashAvailable: 4050, setAside: 850, cardOutstanding: 300, spendableNow: 3750, archivedHeld: 0, archivedOwed: 0,
    });
  });

  it('F1-NW-003: an archived set-aside account holding £100 counts in setAsideHeld and liquidAssets, and leaves spendable now alone', () => {
    const old = acct({ id: 'old', name: 'Old saver', openingBalance: 100, setAside: true, isArchived: true });
    const before = project(accounts);
    const after = project([...accounts, old]);
    expect(after.liquidAssets - before.liquidAssets).toBe(100);
    expect(after.setAsideHeld - before.setAsideHeld).toBe(100);
    expect(freeToSpend(after, cardDues(after))).toBe(freeToSpend(before, cardDues(before)));
    const s = accountsSummary([...accounts, old], balance);
    expect(s.spendableNow).toBe(accountsSummary(accounts, balance).spendableNow);
    expect(s.setAside).toBe(950);
    expect(s.cashAvailable).toBe(4050);
    // archivedHeld is the archived part of cash available; set-aside money is not in that figure.
    expect(s.archivedHeld).toBe(0);
  });

  it('F1-NW-004: freeToSpend = liquidAssets − setAsideHeld − card dues, rounded to 2 decimals', () => {
    const p = project(accounts);
    expect(cardDues(p)).toBe(300);
    expect(freeToSpend(p, 300)).toBe(3750);
    expect(freeToSpend({ liquidAssets: 10.005, setAsideHeld: 0.001 }, 0.002)).toBe(10);
  });

  it('F1-RUN-001: Months covered still reads liquidAssets with set-aside money (5400)', () => {
    const p = project(accounts);
    const runway = essentialRunway({ transactions: [], classifications: {}, liquidAssets: p.liquidAssets, baseCurrency: 'GBP', rates });
    expect(runway.liquidAssets).toBe(5400);
    const summary = buildSafeSummary([], [], [], [], [fund], profile, rates, accounts);
    expect(summary.netWorth.liquidAssets).toBe(5400);
    expect(summary.netWorth.setAsideHeld).toBe(1350);
  });

  it('F1-PIP-001: Pip reads free cash without set-aside money, and says how much is set aside', () => {
    const summary = buildSafeSummary([], [], [], [], [fund], profile, rates, accounts);
    const ctx = { summary, transactions: [], budgets: [], goals: [], debts: [], assets: [fund], accounts, recurring: [], profile,
      rates, baseCurrency: 'GBP' } as unknown as AssistantContext;
    const intent = (id: string, entities: Record<string, unknown> = {}) =>
      ({ id, bucket: 'interpret', confidence: 0.9, entities: { text: 'test question', ...entities } }) as unknown as IntentResult;
    const status = resolve(intent('interpret.status'), ctx).facts as Record<string, string>;
    expect(status.liquid_savings).toBe('£5,400');
    expect(status.set_aside).toBe('£1,350');
    expect(status.free_to_spend_after_card_dues).toBe('£3,750 free');
    // Next month starts from today's free cash: 5400 − 1350 set aside − 300 card dues.
    const next = resolve(intent('forecast.affordability', { amount: 100, text: 'can I afford 100 next month?' }), ctx);
    expect(String((next.vars as Record<string, string>).message)).toContain('the £3,750 free today stays put');
    // Affordability this month starts from the same free cash.
    const now = resolve(intent('forecast.affordability', { amount: 100, text: 'can I afford 100' }), ctx).facts as Record<string, string>;
    expect(now.free_to_spend_after_card_dues).toBe('£3,750 free');
    expect(now.set_aside).toBe('£1,350');
  });

  it('F1-PIP-002: a household with no set-aside money gets no set_aside fact', () => {
    const plain = accounts.map(a => ({ ...a, setAside: null }));
    const summary = buildSafeSummary([], [], [], [], [], profile, rates, plain);
    const ctx = { summary, transactions: [], budgets: [], goals: [], debts: [], assets: [], accounts: plain, recurring: [], profile,
      rates, baseCurrency: 'GBP' } as unknown as AssistantContext;
    const status = resolve({ id: 'interpret.status', bucket: 'interpret', confidence: 0.9, entities: { text: 'q' } } as unknown as IntentResult, ctx)
      .facts as Record<string, string>;
    expect(status.set_aside).toBeUndefined();
    expect(status.free_to_spend_after_card_dues).toBe('£4,600 free');
  });

  it('F1-GLO-001: glossary copy, verbatim', () => {
    expect(METRIC.spendableNow.definition).toBe('Cash available after card dues. Money set aside is not included.');
    expect(METRIC.cashAvailable.definition).toBe('Cash and everyday bank balances you can use today');
    expect(METRIC.setAside).toEqual({ label: 'Money set aside',
      definition: 'Money set aside: savings you keep apart from everyday spending. Counted in net worth and months covered, not in what you can spend.' });
  });
});

describe('F1 mapper round trip (deferred from Task 1 review)', () => {
  it('F1-MAP-005: an account read from a row without set_aside writes no set_aside back', () => {
    const row = accountToRow(mapCloudRow('accounts', accountRow()) as Account, 'h1');
    expect('set_aside' in row).toBe(false);
  });
});

// ── Task 3: automatic picks skip money set aside (D7) ─────────────────────────────────────────────────────────
// A made-up household. An account the person names is always honoured; an automatic pick never lands on money set aside.

describe('F1 automatic picks skip money set aside', () => {
  const acct = (p: Partial<Account>): Account => ({ id: crypto.randomUUID(), name: 'a', kind: 'bank', currency: 'GBP', openingBalance: 0, ...p }) as Account;

  it('F1-PICK-001: isAutoPickable skips set-aside bank accounts and archived accounts only', () => {
    expect(isAutoPickable({ kind: 'bank', setAside: null })).toBe(true);
    expect(isAutoPickable({ kind: 'bank', setAside: false })).toBe(true);
    expect(isAutoPickable({ kind: 'bank' })).toBe(true);
    expect(isAutoPickable({ kind: 'bank', setAside: true })).toBe(false);
    expect(isAutoPickable({ kind: 'cash' })).toBe(true);
    expect(isAutoPickable({ kind: 'bank', setAside: false, isArchived: true })).toBe(false);
    expect(isAutoPickable({ kind: 'cash', isArchived: true })).toBe(false);
  });

  it('F1-PICK-002: preferredAccount — named, else the everyday default, else the oldest everyday bank, else Cash', () => {
    const cash = acct({ id: 'cash', name: 'Cash in Hand', kind: 'cash' });
    const saver = acct({ id: 'saver', name: 'Rainy day', isDefault: true, setAside: true, createdAt: '2026-01-01T00:00:00Z' });
    const newer = acct({ id: 'newer', name: 'Bills', setAside: false, createdAt: '2026-03-01T00:00:00Z' });
    const older = acct({ id: 'older', name: 'Joint', setAside: null, createdAt: '2026-02-01T00:00:00Z' });
    // The default is set aside: the next everyday account, the oldest everyday bank account.
    expect(preferredAccount([cash, saver, newer, older])?.id).toBe('older');
    // The only bank account is set aside: Cash.
    expect(preferredAccount([saver, cash])?.id).toBe('cash');
    // A named set-aside account is used as named.
    expect(preferredAccount([cash, saver, older], saver)?.id).toBe('saver');
    // An everyday default still wins (India-style: "HDFC Savings" is everyday when null/false), and so does the only
    // everyday bank account when there is no default.
    const hdfc = acct({ id: 'hdfc', name: 'HDFC Savings', isDefault: true, setAside: null });
    expect(preferredAccount([cash, hdfc])?.id).toBe('hdfc');
    expect(preferredAccount([cash, { ...hdfc, isDefault: false }])?.id).toBe('hdfc');
    // Archived accounts and loans are never picked automatically; with nothing left there is no pick.
    expect(preferredAccount([acct({ id: 'gone', isDefault: true, isArchived: true }), cash])?.id).toBe('cash');
    expect(preferredAccount([acct({ id: 'loan', kind: 'loan', isDefault: true }), cash])?.id).toBe('cash');
    expect(preferredAccount([saver])).toBeUndefined();
  });
});
