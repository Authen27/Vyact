import type { Account } from '../types';

// F1 (v10.155.0) — the one-time "Is {name} money set aside?" card on Accounts. Pure: no store, no dates.

/** Names that suggest money set aside. Matched as whole words; RD, FD and ISA only as uppercase. */
export const SET_ASIDE_WORDS = [
  'saver', 'spaar', 'spaarrekening', 'ISA', 'emergency', 'buffer', 'rainy day', 'RD', 'FD',
  'recurring deposit', 'fixed deposit', 'sparkonto', 'livret', 'épargne',
] as const;

const BOUNDARY = (body: string, flags: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`, `u${flags}`);
const CASE_SENSITIVE = new Set<string>(['ISA', 'RD', 'FD']);
const WORDS_INSENSITIVE = BOUNDARY(SET_ASIDE_WORDS.filter(w => !CASE_SENSITIVE.has(w)).join('|'), 'i');
const WORDS_UPPER = BOUNDARY(SET_ASIDE_WORDS.filter(w => CASE_SENSITIVE.has(w)).join('|'), '');
const SAVINGS = /\bsavings?\b/i;

const hasSetAsideWord = (name: string) => WORDS_INSENSITIVE.test(name) || WORDS_UPPER.test(name);

/**
 * The bank account to ask about, or null. The oldest non-archived bank account never asked (`setAside == null`) whose
 * name has a set-aside word; or whose name says "savings"/"saving" while another non-archived bank account's name
 * matches neither (builder's call: "HDFC Savings" + "SBI Savings" is no nudge, "Joint" + "Savings" is).
 */
export function nudgeCandidate(accounts: Account[]): Account | null {
  const banks = accounts.filter(a => a.kind === 'bank' && !a.isArchived);
  const plain = (a: Account) => !hasSetAsideWord(a.name) && !SAVINGS.test(a.name);
  const ordered = banks
    .map((a, i) => ({ a, i }))
    .sort((x, y) => (x.a.createdAt && y.a.createdAt ? x.a.createdAt.localeCompare(y.a.createdAt) : 0) || x.i - y.i)
    .map(x => x.a);
  return ordered.find(a =>
    a.setAside == null
    && (hasSetAsideWord(a.name) || (SAVINGS.test(a.name) && banks.some(o => o.id !== a.id && plain(o))))) ?? null;
}
