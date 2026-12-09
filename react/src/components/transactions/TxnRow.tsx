import { ArrowRightLeft, TrendingUp, Users, Pencil } from 'lucide-react';
import { motion, type PanInfo } from 'framer-motion';
import { confirmAndDeleteTxn, swipeDeletable, wasJustSaved } from '../../lib/txnDelete';
import { tapHaptic } from '../../lib/haptics';
import type { Transaction } from '../../types';
import { useStore } from '../../store';
import { getCat } from '../../constants';
import { formatDate, formatTime } from '../../lib/format';
import { txnAccountLabel } from '../../lib/accounts';
import { isLoanPrincipalRow } from '../../lib/calculations';
import { paymentModeLabel } from '../../lib/accountsView';
import Badge from '../ui/Badge';
import Money from '../ui/Money';
import EstimatedTag from '../ui/EstimatedTag';
import InitialAvatar from '../ui/InitialAvatar';

interface Props {
  txn: Transaction;
  showActions?: boolean;
  onEdit?: (t: Transaction) => void;
  /** v10.148.0 (Part B) — false when the row sits under a day header that already says the date. */
  dateShown?: boolean;
}

export default function TxnRow({ txn: t, showActions = false, onEdit, dateShown = true }: Props) {
  const members = useStore(s => s.members);
  const dateFormat = useStore(s => s.profile.dateFormat || 'us');
  const baseCurrency = useStore(s => s.profile.baseCurrency);
  const assets = useStore(s => s.assets);
  const debts2 = useStore(s => s.debts);
  const accounts = useStore(s => s.accounts);

  const cat = getCat(t.category);
  // Board B — the account rides in the SUB-LINE ("Groceries · Today · Visa"),
  // not as a leading chip.
  // W7a (FE-UIC-16): the accounts FK names the account (it used to read "Linked account").
  const acctLabel = txnAccountLabel(t, accounts, assets, debts2);
  const member = members.find(m => m.id === t.memberId);
  // W3b (D14): every row counts at face value in the household's currency, so it is SHOWN in it
  // too — an old row's own label would contradict the totals it is part of.
  const cur = baseCurrency;
  const isInv   = t.type === 'investment';
  const isXfer  = t.type === 'transfer';
  const isSplit = t.split?.isSplit;
  // Track E (v10.97.0) — a loan payment's principal stays a transfer, but counts as Loan / EMI spending.
  const loanSpend = isLoanPrincipalRow(t);

  const sign  = t.type === 'income' ? '+' : isInv ? '↗' : isXfer ? '⇄' : '−';
  const amtCls= t.type === 'income'  ? 'text-olive'
              : isInv               ? 'text-honey'
              : isXfer              ? 'text-denim'
              :                       'text-terra';

  const amount = isSplit ? t.split!.yourShare : t.amount;

  const wrapperBg = t.excluded ? 'opacity-65' : isInv ? 'bg-honey/[0.04]' : isXfer ? 'bg-denim/[0.03]' : '';

  // Honest data (CLAUDE.md, binding): any value whose confidence !== 'confirmed'
  // renders <EstimatedTag/>. Legacy/user rows carry no `confidence` at all, so
  // this is false for every row that exists today and the markup is unchanged
  // for them. It sits beside the amount rather than in the `hidden sm:flex`
  // badge column — the badge column disappears on mobile, and an honesty marker
  // that vanishes on the primary surface is not an honesty marker.
  const unconfirmed = t.confidence !== undefined && t.confidence !== 'confirmed';
  const clickable = showActions && onEdit;
  // v10.148.0 (motion spec E) — a row just saved washes in for 1.2 s; on a phone a row swipes: right to edit, left
  // to delete (a split or a loan payment opens its editor instead). Past 30% of the width it acts, with a light
  // haptic; otherwise it springs back. The press darkens the row (80 ms), release over 180 ms.
  const fresh = wasJustSaved(t.id);
  const phone = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 639px)').matches;
  const swipe = clickable && phone;
  const onSwipeEnd = (_: unknown, info: PanInfo) => {
    const width = (typeof window !== 'undefined' ? window.innerWidth : 390);
    if (Math.abs(info.offset.x) < width * 0.3) return;
    tapHaptic();
    if (info.offset.x > 0 || !swipeDeletable(t)) onEdit!(t);
    else void confirmAndDeleteTxn(t);
  };

  const row = (
    <div
      data-testid="txn-row"
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? () => onEdit!(t) : undefined}
      onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onEdit!(t); } } : undefined}
      className={`group relative flex items-center gap-2.5 px-4 py-2.5 border-b border-line last:border-b-0 hover:bg-coral-tint/40 transition-colors ${clickable ? 'cursor-pointer row-press' : ''} ${fresh ? 'row-wash' : ''} ${wrapperBg}`}
    >
      {/* Board B M1 — the row leads with the tinted category tile (34px,
          neu-sm). The payment-method chip no longer occupies the gutter; the
          account remains visible in the edit sheet and via filters. Transfer/
          investment rows get their type glyph on a denim tint. */}
      <div
        className="w-[34px] h-[34px] rounded-r2 flex items-center justify-center text-base flex-shrink-0"
        style={{
          background: (isXfer || isInv)
            ? 'color-mix(in srgb, hsl(var(--denim)) 15%, transparent)'
            : `color-mix(in srgb, ${cat.color || 'hsl(var(--denim))'} 15%, transparent)`,
          boxShadow: 'var(--neu-sm)',
        }}
      >
        {isXfer ? '🔄' : isInv ? '📈' : cat.icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[0.84rem] font-semibold text-ink truncate">
          {t.description || (isXfer ? 'Transfer' : isInv ? 'Investment' : cat.label)}
          {/* Board B — transactions born from a recurring schedule carry a
              compact ↻ glyph instead of a text badge. */}
          {t.recurring && <span aria-label={`Recurring ${t.recurring}`} title={`Recurring · ${t.recurring}`} className="ml-1.5 text-ink-dim text-[0.72rem]">↻</span>}
        </div>
        {/* v10.148.0 (design audit L5; Part B) — the body face, and only this row's own facts: the category and the
            time. The date is said once by the day header (dateShown=false); the account, mode and note show on wider
            screens and in the entry itself, and who added it is an initial that never truncates. */}
        <div className="text-[12px] text-ink-dim mt-px flex items-center gap-1.5 min-w-0">
          <span className="truncate min-w-0">
            {loanSpend ? <span title="Counted in Loan / EMI spending">Loan principal</span> : (isXfer || isInv) ? (isXfer ? 'Transfer' : 'Investment') : cat.label}
            {dateShown ? ` · ${formatDate(t.date, dateFormat)}` : ''}
            {t.time ? ` · ${formatTime(t.time)}` : ''}
            <span className="max-sm:hidden">{acctLabel ? ` · ${acctLabel}` : ''}{t.paymentMode ? ` · ${paymentModeLabel(t.paymentMode, cur)}` : ''}{t.note ? ' · ' + t.note : ''}</span>
          </span>
          {/* v10.55.0 (#69) — who added it, on phones too (the badge column is sm+ only). */}
          {member && members.length > 1 && <span className="sm:hidden flex-shrink-0"><InitialAvatar name={member.name} testId="txn-added-by" /></span>}
        </div>
      </div>
      {unconfirmed && (
        <EstimatedTag confidence={t.confidence!} source={t.source} className="flex-shrink-0" />
      )}
      <div className={`font-mono text-[0.86rem] font-medium whitespace-nowrap flex items-center gap-0.5 ${amtCls}`}>
        <span aria-hidden>{sign}</span>
        <Money amount={amount} currency={cur} maxChars={14} />
      </div>

      <div className="hidden sm:flex flex-col gap-0.5 items-end flex-shrink-0">
        {/* W0 (FE-PUB-01) — "excluded" leaves totals; it never hides the row from the
            household, so it must not wear a lock or say "Private". */}
        {t.excluded && <Badge tone="neutral">Not in totals</Badge>}
        {isInv      && <Badge tone="warn"><TrendingUp size={10}/> Invest</Badge>}
        {isXfer     && <Badge tone="denim"><ArrowRightLeft size={10}/> Transfer</Badge>}
        {isSplit    && <Badge tone="plum"><Users size={10}/> Split {t.split!.participants.length}</Badge>}
        {member     && <Badge tone="denim">{member.name}</Badge>}
      </div>

      {/* Edit affordance overlays the right edge on hover instead of reserving a
          permanent column — otherwise every row showed a dead gutter (the icon
          kept its layout width at opacity-0) in both Transactions and Dashboard. */}
      {clickable && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onEdit!(t); }}
          aria-label={`Edit ${t.description}`}
          title="Edit"
          className="row-action absolute right-2 top-1/2 -translate-y-1/2 !bg-bg2 shadow-sm opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
        >
          <Pencil size={14} strokeWidth={1.6} />
        </button>
      )}
    </div>
  );

  if (!swipe) return row;
  // Phones: the row rides on a horizontal drag; the colour behind says what letting go will do.
  return (
    <div className="relative overflow-hidden" data-testid="txn-swipe">
      <div aria-hidden className="absolute inset-0 flex items-center justify-between px-5 text-[12px] font-semibold">
        <span style={{ color: 'var(--info-text)' }}>Edit</span>
        <span style={{ color: 'var(--crit-text)' }}>{swipeDeletable(t) ? 'Delete' : 'Edit'}</span>
      </div>
      <motion.div drag="x" dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={0.5} dragSnapToOrigin
        onDragEnd={onSwipeEnd} style={{ background: 'var(--canvas)', position: 'relative' }}>
        {row}
      </motion.div>
    </div>
  );
}
