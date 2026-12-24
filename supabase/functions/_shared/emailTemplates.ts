// Vyact v10.16 — reusable transactional email templates.
//
// One Aurora-styled layout (`renderEmail`) + per-scenario builders. Kept
// provider-agnostic: every builder returns `{ subject, html, text }`, which the
// send-* edge functions hand to whichever transport is configured
// (MailerSend / SMTP / Resend). Designed for app-wide reuse — add new scenarios
// as builders here rather than inlining HTML in a function.
//
// W1c (v10.64.0, audit 2026-10-04 BE-FN-06): every value is escaped BY CONSTRUCTION. A line is
// either plain text (escaped whole) or built with the `html` tag, which escapes each value it
// interpolates. Before this, `money()` wrote an unknown currency code raw into the HTML, so a
// split with currency `<a href=…>` put a live link in an email signed by vyact.app.

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** A fragment whose markup is ours and whose values were escaped: only `html` builds one. */
export class SafeHtml {
  constructor(readonly html: string, readonly text: string) {}
  toString() { return this.html; }
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, '');

/** Tagged template: the literal parts are trusted markup, every `${value}` is escaped. */
export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let h = strings[0];
  let t = stripTags(strings[0]);
  values.forEach((v, i) => {
    if (v instanceof SafeHtml) { h += v.html; t += v.text; }
    else { h += esc(String(v)); t += String(v); }
    h += strings[i + 1];
    t += stripTags(strings[i + 1]);
  });
  return new SafeHtml(h, t);
}

const isControl = (c: number) => c < 0x20 || c === 0x7f || c === 0x2028 || c === 0x2029;

/**
 * A person-supplied label (a display name, a split description) as it may appear in a subject
 * or heading: no control characters (no header folding), whitespace collapsed, length capped.
 */
export function label(s: string | null | undefined, max = 80): string {
  const clean = Array.from(String(s ?? ''), ch => (isControl(ch.charCodeAt(0)) ? ' ' : ch))
    .join('').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

const CUR_SYMBOL: Record<string, string> = { USD: '$', INR: '₹', EUR: '€', GBP: '£', JPY: '¥', AUD: 'A$', CAD: 'C$' };
/** Plain text. A code that is not three capital letters is dropped, never echoed. */
export const money = (amt: number, cur: string) => {
  const n = Number.isFinite(amt) ? String(amt) : '0';
  if (CUR_SYMBOL[cur]) return `${CUR_SYMBOL[cur]}${n}`;
  return /^[A-Z]{3}$/.test(cur) ? `${n} ${cur}` : n;
};

export interface EmailContent { subject: string; html: string; text: string; }

type Line = string | SafeHtml;

// Shared layout (v10.157.0: the Vyact email system — the same look as the Supabase Auth templates in
// docs/EMAIL_TEMPLATES.md: light canvas, white card, the app icon, a coral button with dark ink, dark-mode colours for
// clients that honour prefers-color-scheme). A plain-string line is escaped whole; a SafeHtml line keeps its markup
// (e.g. <strong>) and the plaintext alternative uses its text. \`cta\` renders the button plus a fallback text link.
// The logo is the live app icon, so nothing user-supplied ever becomes an <img>.
const SANS = 'Inter,Arial,sans-serif';
const DISPLAY = "Outfit,'Inter Tight',Inter,Arial,sans-serif";
const SITE = 'https://vyact.app/?utm_source=email&amp;utm_medium=transactional&amp;utm_campaign=app_email';

export function renderEmail(o: {
  heading: string;
  lines: Line[];
  cta?: { label: string; url: string };
  footer?: string;
}): { html: string; text: string } {
  const lineHtml = (l: Line) => (l instanceof SafeHtml ? l.html : esc(l));
  const lineText = (l: Line) => (l instanceof SafeHtml ? l.text : l);
  const preheader = esc(o.lines.length ? lineText(o.lines[0]).slice(0, 110) : o.heading);
  const body = o.lines
    .map(l => `<p class="vy-ink" style="margin:0 0 14px;font:400 16px/1.6 ${SANS};color:#2F3D3A;">${lineHtml(l)}</p>`)
    .join('');
  const cta = o.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 8px;"><tr>` +
      `<td class="vy-btn" bgcolor="#E26D5C" style="border-radius:12px;"><a href="${esc(o.cta.url)}" style="display:inline-block;padding:14px 26px;font:600 16px/1 ${SANS};color:#2A1712;text-decoration:none;border-radius:12px;">${esc(o.cta.label)}</a></td></tr></table>` +
      `<p class="vy-muted" style="margin:14px 0 0;font:400 13px/1.55 ${SANS};color:#5E6E6A;">Button not working? Paste this link into your browser:<br>` +
      `<a class="vy-link" href="${esc(o.cta.url)}" style="color:#9E3D32;word-break:break-all;">${esc(o.cta.url)}</a></p>`
    : '';
  const footer = o.footer
    ? `<hr class="vy-rule" style="border:0;border-top:1px solid #E4EAE8;margin:24px 0 16px;"><p class="vy-muted" style="margin:0;font:400 13px/1.55 ${SANS};color:#5E6E6A;">${esc(o.footer)}</p>`
    : '';
  const page = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>@media (prefers-color-scheme: dark){.vy-bg{background:#0F1918 !important}.vy-card{background:#16211F !important;border-color:#26332F !important}.vy-ink{color:#E6EFEC !important}.vy-muted{color:#A6BAB6 !important}.vy-btn{background:#EC8474 !important}.vy-link{color:#F2A193 !important}.vy-rule{border-color:#26332F !important}}@media (max-width:520px){.vy-pad{padding:26px 20px !important}}</style></head>
<body class="vy-bg" style="margin:0;padding:0;background:#E7EDEC;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="vy-bg" style="background:#E7EDEC;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:0 4px 18px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><img src="https://vyact.app/icons/icon-192.png" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px;"></td>
<td class="vy-ink" style="vertical-align:middle;padding-left:10px;font:600 20px/1 ${DISPLAY};color:#16211F;">Vyact</td></tr></table></td></tr>
<tr><td class="vy-card vy-pad" style="background:#FFFFFF;border:1px solid #DCE4E2;border-radius:16px;padding:34px 36px 30px;">
<h1 class="vy-ink" style="margin:0 0 14px;font:600 23px/1.25 ${DISPLAY};color:#16211F;">${esc(o.heading)}</h1>
${body}${cta}${footer}
</td></tr>
<tr><td style="padding:18px 6px 0;"><p class="vy-muted" style="margin:0;font:400 12px/1.6 ${SANS};color:#5E6E6A;">
<a class="vy-link" href="${SITE}" style="color:#9E3D32;text-decoration:none;font-weight:600;">Vyact</a> · the family budget app · Questions? Reply to this email or write to <a class="vy-link" href="mailto:support@vyact.app" style="color:#9E3D32;">support@vyact.app</a>.</p></td></tr>
</table></td></tr></table></body></html>`;
  const text = `${o.heading}\n\n${o.lines.map(lineText).join('\n')}`
    + (o.cta ? `\n\n${o.cta.label}: ${o.cta.url}` : '')
    + (o.footer ? `\n\n${o.footer}` : '')
    + '\n\nVyact · the family budget app · support@vyact.app';
  return { html: page, text };
}

export interface SplitEmailData {
  ownerName: string;
  /** v10.59.0 — shown in the invitation so the recipient knows exactly who sent it. */
  ownerEmail?: string;
  description: string;      // human label, already defaulted if blank
  date: string;
  currency: string;
  total: number;
  recipientShare: number;
  // Every participant (the non-owner shares), name-resolved where possible.
  participants: { name: string; share: number; isRecipient: boolean }[];
  appUrl: string;
  recipientEmail: string;
}

function participantLines(d: SplitEmailData): Line[] {
  const lines: Line[] = [
    `Total ${money(d.total, d.currency)} · paid by ${label(d.ownerName)} on ${d.date}.`,
    html`<strong>Your share is ${money(d.recipientShare, d.currency)}.</strong>`,
  ];
  if (d.participants.length) {
    lines.push('Everyone in this split:');
    for (const p of d.participants) {
      lines.push(`• ${label(p.name)}${p.isRecipient ? ' (you)' : ''} — ${money(p.share, d.currency)}`);
    }
  }
  return lines;
}

/** Member WITH a Vyact account — full split info + settle CTA. */
export function splitSharedEmail(d: SplitEmailData): EmailContent {
  const owner = label(d.ownerName);
  const { html: page, text } = renderEmail({
    heading: `${owner} shared "${label(d.description)}" with you`,
    lines: [...participantLines(d), 'Open Vyact to review and settle up.'],
    cta: { label: 'View split in Vyact', url: `${d.appUrl}/splits` },
    footer: "You're receiving this because someone shared a bill split with this email on Vyact.",
  });
  return { subject: `${owner} shared a split with you`, html: page, text };
}

/**
 * Member WITHOUT a Vyact account — an invitation (v10.59.0, owner): who sent it (name and
 * email), why (a bill to review and settle), the split itself, and one button to join.
 * The link pre-fills their email and lands them on Splits, where the split is waiting
 * (shares are keyed by email, so it appears as soon as they sign in with this address).
 */
export function splitInviteEmail(d: SplitEmailData): EmailContent {
  const owner = label(d.ownerName);
  const description = label(d.description);
  const signUp = `${d.appUrl}/auth/sign-up?email=${encodeURIComponent(d.recipientEmail)}&method=email&next=%2Fsplits&ref=split_invite`;
  const sender = d.ownerEmail ? `${owner} (${label(d.ownerEmail, 254)})` : owner;
  const { html: page, text } = renderEmail({
    heading: `${owner} invited you to settle a shared bill`,
    lines: [
      html`${sender} added you to <strong>"${description}"</strong> on Vyact, the family budget app, so you can see your share and settle it.`,
      ...participantLines(d),
      html`Create your free Vyact account with <strong>${d.recipientEmail}</strong>. The split will be waiting in Splits when you sign in.`,
    ],
    cta: { label: 'Join Vyact to review and settle', url: signUp },
    footer: `You're receiving this because ${owner} shared a bill split with this email address on Vyact. If you don't know them, you can ignore this email.`,
  });
  return { subject: `${owner} invited you to settle "${description}" on Vyact`, html: page, text };
}

/** Owner-facing — a participant settled their share. */
export function splitSettledEmail(d: {
  settledLabel: string; amount: number; currency: string; description: string; appUrl: string;
}): EmailContent {
  const who = label(d.settledLabel);
  const { html: page, text } = renderEmail({
    heading: `${who} settled their share`,
    lines: [html`${who} settled <strong>${money(d.amount, d.currency)}</strong> on "${label(d.description)}".`],
    cta: { label: 'View split', url: `${d.appUrl}/splits` },
  });
  return { subject: 'A split share was settled', html: page, text };
}

/**
 * H1 · You're invited to a household (v10.94.0; owner decision 13 Oct 2026; copy from
 * docs/EMAIL_TEMPLATES.md §4). Who sent it (name and email), the household, the access given, and
 * one button to the invitation link. Signed in with this address, the invitee also finds it in the bell.
 */
export interface HouseholdInviteData {
  inviterName: string;
  inviterEmail?: string;
  household: string;
  roleLabel: string;
  inviteUrl: string;
  /** YYYY-MM-DD */
  expiresOn: string;
}

export function householdInviteEmail(d: HouseholdInviteData): EmailContent {
  const owner = label(d.inviterName);
  const household = label(d.household);
  const sender = d.inviterEmail ? `${owner} (${label(d.inviterEmail, 254)})` : owner;
  const { html: page, text } = renderEmail({
    heading: `Join ${household} on Vyact`,
    lines: [
      html`${sender} invited you to share their household on Vyact, the family budget app. You'll see the same budgets, bills and totals, and they've given you <strong>${label(d.roleLabel, 40)}</strong> access.`,
    ],
    cta: { label: 'Accept the invitation', url: d.inviteUrl },
    footer: `The invitation expires on ${label(d.expiresOn, 10)}. Not expecting it? Ignore this email.`,
  });
  return { subject: `${owner} invited you to "${household}" on Vyact`, html: page, text };
}

/** Member-facing — the owner closed the split. */
export function splitClosedEmail(d: {
  ownerName: string; description: string; appUrl: string;
}): EmailContent {
  const { html: page, text } = renderEmail({
    heading: `"${label(d.description)}" was closed`,
    lines: [`${label(d.ownerName)} marked this shared split as closed. Nothing more is owed.`],
    cta: { label: 'View split', url: `${d.appUrl}/splits` },
  });
  return { subject: 'A shared split was closed', html: page, text };
}
