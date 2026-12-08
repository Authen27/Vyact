// Bank messages from the Android app, finished on WhatsApp (v10.146.0; owner, 3 Nov 2026) — the pure parts.
//
// The phone parses each new bank / card / UPI text message itself and uploads only the parsed fields of the ones
// the person has not finished there (`sms-fallback`). "Reply REVIEW" (or the evening template's button, once Meta
// approves it) walks them through each one here, asking ONLY for what is missing:
//
//   category → account → how it was paid (when the account has more than one way) → what it was for → Save?
//
// Nothing is written until the person says YES, and then by `sms_review_save` (every field confirmed, the account
// by id). The rules the app's Pip and "Name them here" follow hold here too: a category is a REAL category of the
// entry's type and never Loan / EMI (an EMI is the loan's, recorded in the app), an unknown word is answered with
// the real options and never guessed, and Other is only what the person picked.
//
// Nothing here touches the database; the webhook and the Edge Function do.

import {
  normalise, matchCategory, detectPaymentMode, parseAmount, EXPENSE_IDS, INCOME_IDS, PAYMENT_MODE_IDS, PAYMENT_MODE_LABEL,
} from './whatsapp-parser.ts';
import { categoryFitsType, yesNo } from './whatsapp-conversation.ts';
import { EXPENSE_LABEL, moneyText } from './whatsapp-dispatch-rules.ts';

// ── Shapes ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ReviewItem {
  id: string;
  direction: 'debit' | 'credit';
  amount: number;
  currency: string;
  merchant: string | null;
  detected_at: string;
  account_hint: string | null;
  mode_hint: string | null;
  category: string | null;
  account_id: string | null;
  payment_mode: string | null;
  note: string | null;
}

/** A spendable account of the household: Cash, a bank account or a card. */
export interface ReviewAccount { id: string; name: string; kind: string; payment_modes: string[] }

export type ReviewStep = 'category' | 'account' | 'mode' | 'note' | 'confirm';

/** The `sms_review` pending turn's payload. */
export interface ReviewState {
  queue: string[];
  index: number;
  step: ReviewStep;
  /** What the numbers in the last question stand for: category ids, account ids or payment modes. */
  options: string[];
  saved: number;
  later: number;
}

export const REVIEW_KINDS = new Set(['bank', 'cash', 'credit_card']);
export const MAX_UPLOAD = 50;
export const NOTE_MAX = 140;

const INCOME_LABEL: Record<string, string> = {
  salary: 'Salary', freelance: 'Freelance', gift_bonus: 'Gift / Bonus', rental_income: 'Rental income',
  business_revenue: 'Business revenue', other_income: 'Other income',
};

export const typeOf = (item: Pick<ReviewItem, 'direction'>): 'expense' | 'income' =>
  item.direction === 'debit' ? 'expense' : 'income';

export function categoryLabel(id: string): string {
  return EXPENSE_LABEL[id] ?? INCOME_LABEL[id] ?? id;
}

// ── Triggers and control words ───────────────────────────────────────────────────────────────────────────────────

/** "REVIEW", "review bank messages", "bank messages". Never STOP: that is the preference command. */
export function isReviewTrigger(text: string): boolean {
  return /^(review|review (them|it|bank messages|my bank messages|sms|messages)|bank messages)[.!]*$/i.test((text ?? '').trim());
}
export const isDone = (t: string) => /^(done|later|that'?s all|no more|finish later)[.!]*$/i.test((t ?? '').trim());
export const isSkipItem = (t: string) => /^(skip|next|pass|not now)[.!]*$/i.test((t ?? '').trim());
export const isIgnore = (t: string) => /^(ignore|not mine|not a transaction|delete|remove|discard)[.!]*$/i.test((t ?? '').trim());
export const isEdit = (t: string) => /^(edit|change|change it|fix|fix it)[.!]*$/i.test((t ?? '').trim());
const pickOf = (t: string, n: number): number | null => {
  const m = /^\s*(\d{1,2})\s*[.)]?\s*$/.exec(t ?? '');
  const k = m ? Number(m[1]) : 0;
  return k >= 1 && k <= n ? k - 1 : null;
};

// ── Filling what the message already said ────────────────────────────────────────────────────────────────────────

/** The digits an account's name ends with ("HDFC Regalia ··42" → "42"), if any. */
const nameDigits = (name: string): string | null => /(\d{2,4})\D*$/.exec(name ?? '')?.[1] ?? null;

/**
 * The account the message's last digits point to: the ONE account whose name ends with them (the app's convention
 * for cards and accounts). Two or none: no guess.
 */
export function accountForHint(hint: string | null, accounts: readonly ReviewAccount[]): ReviewAccount | null {
  if (!hint) return null;
  const hits = accounts.filter((a) => {
    const d = nameDigits(a.name);
    return !!d && (hint.endsWith(d) || d.endsWith(hint));
  });
  return hits.length === 1 ? hits[0] : null;
}

/** The message's way of paying, in the account's own terms (a card's UPI is "UPI on card"). Null when it has no such mode. */
export function modeForAccount(hint: string | null, account: ReviewAccount): string | null {
  const modes = account.payment_modes ?? [];
  if (modes.length === 1) return modes[0];
  if (!hint) return null;
  const card = account.kind === 'credit_card';
  const mapped = card
    ? ({ upi: 'upi_on_card', debit_card: 'swipe' } as Record<string, string>)[hint] ?? hint
    : ({ upi_on_card: 'upi', swipe: 'debit_card' } as Record<string, string>)[hint] ?? hint;
  return modes.includes(mapped) ? mapped : null;
}

/** The item with what its message said filled in where the person has not answered. Never overwrites an answer. */
export function fillFromHints(item: ReviewItem, accounts: readonly ReviewAccount[]): ReviewItem {
  const out = { ...item };
  if (!out.account_id) out.account_id = accountForHint(out.account_hint, accounts)?.id ?? null;
  const acct = accounts.find((a) => a.id === out.account_id);
  if (acct && !out.payment_mode) out.payment_mode = modeForAccount(out.mode_hint, acct);
  return out;
}

/** The first thing still missing, in the order the person is asked. */
export function nextStep(item: ReviewItem, accounts: readonly ReviewAccount[]): ReviewStep {
  if (!item.category || !categoryFitsType(item.category, typeOf(item)) || item.category === 'loan_emi') return 'category';
  const acct = accounts.find((a) => a.id === item.account_id);
  if (!acct) return 'account';
  const modes = acct.payment_modes ?? [];
  if (modes.length > 1 && !(item.payment_mode && modes.includes(item.payment_mode))) return 'mode';
  if (!item.note) return 'note';
  return 'confirm';
}

// ── The options each question offers ─────────────────────────────────────────────────────────────────────────────

const DEFAULT_OPTIONS: Record<'expense' | 'income', string[]> = {
  expense: ['food_dining', 'groceries', 'shopping', 'travel', 'utilities', 'health', 'entertainment', 'personal_care'],
  income: ['salary', 'freelance', 'gift_bonus', 'rental_income', 'business_revenue', 'other_income'],
};

/** The household's most used categories of this type first (never Loan / EMI), then the common ones: six in all. */
export function categoryOptions(type: 'expense' | 'income', recent: readonly string[]): string[] {
  const ok = (c: string) => categoryFitsType(c, type) && c !== 'loan_emi';
  return [...new Set([...recent.filter(ok), ...DEFAULT_OPTIONS[type]])].slice(0, 6);
}

export function accountOptions(accounts: readonly ReviewAccount[]): string[] {
  return accounts.filter((a) => REVIEW_KINDS.has(a.kind)).slice(0, 9).map((a) => a.id);
}

export function optionsFor(step: ReviewStep, item: ReviewItem, accounts: readonly ReviewAccount[], recent: readonly string[]): string[] {
  if (step === 'category') return categoryOptions(typeOf(item), recent);
  if (step === 'account') return accountOptions(accounts);
  if (step === 'mode') return [...(accounts.find((a) => a.id === item.account_id)?.payment_modes ?? [])];
  return [];
}

// ── Reading an answer ────────────────────────────────────────────────────────────────────────────────────────────

export type CategoryAnswer = { category: string } | { refused: 'loan_emi' } | null;

/** A number from the list, a category's name, or a word that names one ("dinner" → Food & Dining). Its own type only. */
export function parseCategoryAnswer(text: string, type: 'expense' | 'income', options: readonly string[]): CategoryAnswer {
  const k = pickOf(text, options.length);
  if (k !== null) return { category: options[k] };
  const t = normalise(text);
  if (!t) return null;
  const labels = type === 'expense' ? EXPENSE_LABEL : INCOME_LABEL;
  let id = Object.keys(labels).find((c) => labels[c].toLowerCase() === t);
  if (!id && /^other\b/.test(t)) id = type === 'expense' ? 'other_expense' : 'other_income';   // only when said
  if (!id) id = matchCategory(t);
  if (!id) return null;
  if (id === 'loan_emi') return { refused: 'loan_emi' };
  return categoryFitsType(id, type) ? { category: id } : null;
}

/** A number from the list, or the one account whose name the text names ("hdfc", "cash"). */
export function parseAccountAnswer(text: string, accounts: readonly ReviewAccount[], options: readonly string[]): string | null {
  const k = pickOf(text, options.length);
  if (k !== null) return options[k];
  const t = normalise(text);
  if (!t) return null;
  const pool = accounts.filter((a) => REVIEW_KINDS.has(a.kind));
  const exact = pool.filter((a) => a.name.toLowerCase() === t);
  if (exact.length === 1) return exact[0].id;
  const named = pool.filter((a) => a.name.toLowerCase().includes(t) || t.includes(a.name.toLowerCase()));
  if (named.length === 1) return named[0].id;
  if (/^cash\b/.test(t)) return pool.find((a) => a.kind === 'cash')?.id ?? null;
  const byDigits = /^\d{2,4}$/.test(t) ? accountForHint(t, pool) : null;
  return byDigits?.id ?? null;
}

/** A number from the list, a mode's name, or a word for one ("gpay" → UPI), in the account's own terms. */
export function parseModeAnswer(text: string, account: ReviewAccount, options: readonly string[]): string | null {
  const k = pickOf(text, options.length);
  if (k !== null) return options[k];
  const t = normalise(text);
  const byLabel = options.find((m) => (PAYMENT_MODE_LABEL[m] ?? m).toLowerCase() === t || m === t.replace(/[\s-]+/g, '_'));
  if (byLabel) return byLabel;
  const said = detectPaymentMode(t);
  return said && PAYMENT_MODE_IDS.has(said) ? modeForAccount(said, { ...account, payment_modes: [...options] }) : null;
}

/** What it was for, in the person's words: one line, at most 140 characters. Control words are not a note. */
export function parseNoteAnswer(text: string): string | null {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!t || isDone(t) || isSkipItem(t) || isIgnore(t) || isEdit(t) || isReviewTrigger(t)) return null;
  return t.length > NOTE_MAX ? `${t.slice(0, NOTE_MAX - 1).trimEnd()}…` : t;
}

/** A whole new entry ("450 lunch") rather than an answer to a list question. */
export function looksLikeNewEntry(text: string): boolean {
  const t = normalise(text);
  return /[a-z]/.test(t) && parseAmount(t) !== undefined;
}

export const confirmAnswer = (text: string): 'yes' | 'no' | null => yesNo(text);

// ── What the person reads ────────────────────────────────────────────────────────────────────────────────────────

const dayText = (iso: string, tz: string): string => {
  try {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: tz }).format(new Date(iso));
  } catch (_e) {
    /* fault-ok: an unknown zone only changes how the date reads; the household's default is used instead */
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(iso));
  }
};

/** "₹450 spent at SWIGGY on 3 Nov" / "₹5,000 received from RAMESH on 3 Nov". */
export function itemLine(item: ReviewItem, tz: string): string {
  const money = moneyText(item.amount, item.currency);
  const who = item.merchant ? (item.direction === 'debit' ? ` at ${item.merchant}` : ` from ${item.merchant}`) : '';
  return `${money} ${item.direction === 'debit' ? 'spent' : 'received'}${who} on ${dayText(item.detected_at, tz)}`;
}

const accountName = (accounts: readonly ReviewAccount[], id: string | null) => accounts.find((a) => a.id === id)?.name ?? '';
const numbered = (lines: string[]) => lines.map((l, i) => `${i + 1}. ${l}`).join('\n');

/** The question for one step of one item, with its position ("2 of 3") and its numbered options. */
export function questionFor(
  step: ReviewStep, item: ReviewItem, options: readonly string[], accounts: readonly ReviewAccount[],
  position: { n: number; of: number }, tz: string,
): string {
  const head = `(${position.n} of ${position.of}) ${itemLine(item, tz)}.`;
  switch (step) {
    case 'category':
      return `${head}\nWhich category?\n${numbered(options.map(categoryLabel))}\n\nReply with a number or a category.`;
    case 'account':
      return `${head}\n${item.direction === 'debit' ? 'Which account was it paid from?' : 'Which account did it come into?'}\n`
        + `${numbered(options.map((id) => accountName(accounts, id)))}\n\nReply with a number.`;
    case 'mode':
      return `${head}\nHow was it paid from ${accountName(accounts, item.account_id)}?\n`
        + `${numbered(options.map((m) => PAYMENT_MODE_LABEL[m] ?? m))}\n\nReply with a number.`;
    case 'note':
      return `${head}\nWhat was it for? A few words, like "dinner with Priya".`;
    case 'confirm':
      return `${head}\n${summaryLine(item, accounts)}\n\nSave it? Reply YES, EDIT to change it, SKIP to leave it for later, or IGNORE if it isn't yours to record.`;
  }
}

/** "Food & Dining · HDFC ··1234 (UPI) · "dinner with Priya"". */
export function summaryLine(item: ReviewItem, accounts: readonly ReviewAccount[]): string {
  const mode = item.payment_mode ? ` (${PAYMENT_MODE_LABEL[item.payment_mode] ?? item.payment_mode})` : '';
  const parts = [
    item.category ? categoryLabel(item.category) : '',
    `${accountName(accounts, item.account_id)}${mode}`,
    item.note ? `"${item.note}"` : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

export const REVIEW_HOW = 'Reply DONE to finish later. Anything you skip stays in the app for 7 days.';
export const NOTHING_WAITING = 'Nothing from your bank messages is waiting for details. New ones show up on your phone first.';
export const REVIEW_EXPIRED = 'That review timed out. Your answers so far are kept: reply REVIEW to carry on.';
export const LOAN_EMI_HINT = "A loan EMI is recorded on its loan in the app, so I can't file it here. Pick another category, or reply SKIP.";
export const NOT_UNDERSTOOD = "I didn't catch that.";

export function startReply(count: number): string {
  return count === 1
    ? 'One bank message from your phone still needs a few details.'
    : `${count} bank messages from your phone still need a few details. One at a time:`;
}

export function endReply(saved: number, later: number): string {
  if (!saved && !later) return 'All done.';
  const s = saved ? `${saved} saved` : '';
  const l = later ? `${later} left for later (they stay in the app for 7 days)` : '';
  return `All done: ${[s, l].filter(Boolean).join(', ')}.`;
}

export function savedLine(item: ReviewItem, accounts: readonly ReviewAccount[]): string {
  return `Saved: ${moneyText(item.amount, item.currency)} · ${summaryLine(item, accounts)}.`;
}

// ── What the phone may upload ────────────────────────────────────────────────────────────────────────────────────

export interface UploadItem {
  client_id: string;
  detected_at: string;
  direction: 'debit' | 'credit';
  amount: number;
  currency: string;
  merchant: string | null;
  account_hint: string | null;
  mode_hint: string | null;
  category: string | null;
  account_id: string | null;
  payment_mode: string | null;
  note: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  // Control characters are exactly what this strips.
  // deno-lint-ignore no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : null;
};

/**
 * One uploaded item, checked field by field, or the reason it is refused. Only the parsed fields are accepted;
 * a field the phone sent that is not one of them is ignored, so the message text can never be stored.
 */
export function readUploadItem(raw: unknown, nowMs: number): { item: UploadItem } | { refused: string; client_id: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const client_id = typeof r.client_id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(r.client_id) ? r.client_id : '';
  if (!client_id) return { refused: 'bad_client_id', client_id: String(r.client_id ?? '').slice(0, 64) };
  const at = typeof r.detected_at === 'string' ? Date.parse(r.detected_at) : NaN;
  if (!Number.isFinite(at) || at > nowMs + 10 * 60_000 || at < nowMs - 8 * 86_400_000) return { refused: 'bad_date', client_id };
  if (r.direction !== 'debit' && r.direction !== 'credit') return { refused: 'bad_direction', client_id };
  const amount = typeof r.amount === 'number' ? r.amount : Number.NaN;
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e12 || Math.round(amount * 100) !== amount * 100) {
    return { refused: 'bad_amount', client_id };
  }
  const currency = typeof r.currency === 'string' && /^[A-Z]{3}$/.test(r.currency) ? r.currency : '';
  if (!currency) return { refused: 'bad_currency', client_id };
  const mode = (v: unknown) => (typeof v === 'string' && PAYMENT_MODE_IDS.has(v) ? v : null);
  const type = r.direction === 'debit' ? 'expense' : 'income';
  const category = typeof r.category === 'string' && categoryFitsType(r.category, type) && r.category !== 'loan_emi' ? r.category : null;
  return {
    item: {
      client_id,
      detected_at: new Date(at).toISOString(),
      direction: r.direction,
      amount,
      currency,
      merchant: str(r.merchant, 60),
      account_hint: typeof r.account_hint === 'string' && /^\d{3,4}$/.test(r.account_hint) ? r.account_hint : null,
      mode_hint: mode(r.mode_hint),
      category,
      account_id: typeof r.account_id === 'string' && UUID_RE.test(r.account_id) ? r.account_id : null,
      payment_mode: mode(r.payment_mode),
      note: str(r.note, NOTE_MAX),
    },
  };
}

/** Every expense and income id the parser knows: re-exported for the tests that pin the review to them. */
export const REVIEW_CATEGORY_IDS = { expense: EXPENSE_IDS, income: INCOME_IDS };
