// v10.148.0 — the 9 Dec 2026 design/copy audit and the Pip/search/motion review, implemented.
// Each block names the audit finding it pins (H = high, M = medium, L = low; P = Pip review).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getInsights } from '../calculations';
import type { Transaction } from '../../types';

const src = (p: string) => readFileSync(resolve(__dirname, '..', '..', p), 'utf8');

const nowMk = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
const txn = (o: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36).slice(2), type: 'expense', amount: 0, currency: 'USD', category: 'groceries',
  description: '', date: `${nowMk}-01`, ...o,
} as Transaction);

describe('H1 · month-to-date figures are not shown as the month', () => {
  const txns = [
    txn({ type: 'income', amount: 1000, category: 'salary' }),
    txn({ type: 'expense', amount: 100 }),
  ];

  it('UXA148-H1-001 · the savings chip judges the projected month, not the first days of it', () => {
    // Month to date: 90% kept. Projected: spending heads for 900, so 10% kept.
    const chips = getInsights(txns, [], [], [], [], 'USD', {}, { allocations: [], netWorth: null, spentSoFar: 100, projectedSpend: 900 });
    const savings = chips.find(c => /Savings rate/.test(c.text))!;
    expect(savings.text).toBe('Savings rate heads for 10% — aim for 20%');
    expect(savings.cls).toBe('chip-warn');
  });

  it('UXA148-H1-002 · without a projection the chip reads the month so far (no regression)', () => {
    const chips = getInsights(txns, [], [], [], [], 'USD', {});
    expect(chips.find(c => /Savings rate/.test(c.text))!.text).toBe('Savings rate heads for 90% this month');
  });

  it('UXA148-H1-003 · the Dashboard calls them "so far" and leaves the open month out of the average', () => {
    const consts = src('constants.ts');
    expect(consts).toContain("'monthly-income':'Income so far'");
    expect(consts).toContain("'monthly-expenses':'Spent so far'");
    const dash = src('pages/Dashboard.tsx');
    expect(dash).toContain('selectMonthProjection');
    expect(dash).toContain('const closed = nets.slice(0, -1);');
    expect(dash).toContain('Month in progress');
  });

  it('UXA148-H1-004 · Pip\'s proactive banner uses the projected rate and waits for the 10th', () => {
    const pip = src('lib/askVyactBackend.ts');
    expect(pip).toContain('s.thisMonth.projectedSavingsRate >= 0.2');
    expect(pip).not.toMatch(/You're on track to save \$\{Math\.round\(s\.thisMonth\.netSavingsRate/);
    expect(src('lib/aiSummary.ts')).toContain('projectedSavingsRate: month.income > 0');
  });
});

describe('L4 · a chip states its change; the definition sits behind an ⓘ', () => {
  it('UXA148-L4-001 · definitions moved from detail to info', () => {
    const chips = getInsights([txn({ type: 'income', amount: 1000, category: 'salary' })], [], [], [], [], 'USD', {},
      { allocations: [], netWorth: 500 });
    const nw = chips.find(c => c.to === '/networth')!;
    expect(nw.info).toMatch(/^Net worth = /);
    expect(nw.detail).not.toMatch(/Net worth = /);
  });
});
