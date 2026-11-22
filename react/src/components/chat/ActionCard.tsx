// Vyact v10.141.0 (owner, 21 Nov 2026) — Pip proposes, the person approves.
//
// A change Pip understood (lib/askVyactResponses ProposedAction) is shown here as a card: what changes, from what
// to what. NOTHING is written until the person taps Confirm, and a balance change or an archive asks a second time
// (the confirm sheet). Every write goes through the store actions and builders the app's own forms use:
//   · reconcile  → reconcileAccount (the Reconcile sheet's path: an offset with a dated log, never a transaction)
//   · account    → upsertAccount (a patch over the account; the store keeps one default and its guards)
//   · debt       → lib/debtBuild.ts buildDebt, then upsertDebt (the loan form's one builder)
// The person needs the same permission the app asks for. A rename, a default, an archive and a new debt offer Undo.
import { useMemo, useState } from 'react';
import { Check, PencilLine, X } from 'lucide-react';
import { useStore } from '../../store';
import { Input, Select } from '../ui/Input';
import { fmt, uid } from '../../lib/format';
import { computeAccountBalance } from '../../lib/accountBalance';
import { statedForReconcile } from '../../lib/accountsView';
import { buildDebt, blankDebtInput } from '../../lib/debtBuild';
import { confirmSheet } from '../../lib/confirmSheet';
import { appNavigate } from '../../lib/appNavigation';
import { formPath } from '../../lib/formRoutes';
import { can } from '../../lib/permissions';
import { DEBT_TYPES } from '../../constants';
import type { ProposedAction } from '../../lib/askVyactResponses';
import type { Account } from '../../types';

export type ActionStatus = 'saved' | 'cancelled';

const round2 = (n: number) => Math.round(n * 100) / 100;

export default function ActionCard({ action, status, onSettled, onLeave }: {
  action: ProposedAction;
  status?: ActionStatus;
  onSettled: (status: ActionStatus) => void;
  /** Called before a form opens (the Ask drawer closes first). */
  onLeave: () => void;
}) {
  const myRole = useStore(s => s.myRole);
  const allowed = action.kind === 'debt' ? can(myRole, 'manage_debts')
    : action.kind === 'bill_paid' ? can(myRole, 'add_transaction') : can(myRole, 'edit_transaction');

  let body: React.ReactNode;
  if (action.kind === 'reconcile') body = <ReconcileProposal action={action} allowed={allowed} onSettled={onSettled} onLeave={onLeave} />;
  else if (action.kind === 'account') body = <AccountProposal action={action} allowed={allowed} onSettled={onSettled} onLeave={onLeave} />;
  else if (action.kind === 'bill_paid') body = <BillPaidProposal action={action} allowed={allowed} onSettled={onSettled} onLeave={onLeave} />;
  else body = <DebtProposal action={action} allowed={allowed} onSettled={onSettled} onLeave={onLeave} />;

  return (
    <div className="card-raised p-3.5 mt-2 max-w-[85%] min-w-0" data-testid="pip-action" data-action={action.kind}>
      {status ? <Settled status={status} /> : body}
    </div>
  );
}

function Settled({ status }: { status: ActionStatus }) {
  return status === 'saved' ? (
    <div className="text-[13px] font-medium flex items-center gap-1.5" style={{ color: 'var(--good-text)' }}>
      <Check size={15} aria-hidden /> Done
    </div>
  ) : (
    <div className="text-[13px] text-ink-dim flex items-center gap-1.5"><X size={14} aria-hidden /> Not changed</div>
  );
}

interface ProposalProps<A> {
  action: A;
  allowed: boolean;
  onSettled: (status: ActionStatus) => void;
  onLeave: () => void;
}

/** One row of a before → after table. */
function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[13px]">
      <span className="text-ink-dim">{label}</span>
      <span className={`num text-right min-w-0 ${strong ? 'font-semibold text-ink' : 'text-ink'}`}>{value}</span>
    </div>
  );
}

/** Confirm · Edit in form · Cancel, and why Confirm is off when it is. */
function Buttons({ confirmLabel, busy, error, allowed, disabled, onConfirm, onEdit, onCancel }: {
  confirmLabel: string; busy: boolean; error: string | null; allowed: boolean; disabled?: boolean;
  onConfirm: () => void; onEdit?: () => void; onCancel: () => void;
}) {
  return (
    <>
      {!allowed && <p className="mt-2 text-[12px] text-ink-mid">Your role in this household can't make this change.</p>}
      {error && <p role="alert" className="mt-2 text-[12px]" style={{ color: 'var(--crit-text)' }}>{error}</p>}
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className="btn-primary flex-1 disabled:opacity-60" data-testid="pip-action-confirm"
          onClick={onConfirm} disabled={busy || !allowed || disabled}>
          {busy ? 'Saving…' : confirmLabel}
        </button>
        {onEdit && (
          <button type="button" className="btn-ghost flex-1" onClick={onEdit}>
            <PencilLine size={14} aria-hidden /> Edit in form
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={onCancel} data-testid="pip-action-cancel">Cancel</button>
      </div>
    </>
  );
}

function useAccount(id: string): Account | undefined {
  return useStore(s => s.accounts.find(a => a.id === id));
}

// ── Reconcile: the balance the person stated ────────────────────────────────────────────────────────────────
function ReconcileProposal({ action, allowed, onSettled, onLeave }: ProposalProps<Extract<ProposedAction, { kind: 'reconcile' }>>) {
  const account = useAccount(action.accountId);
  const transactions = useStore(s => s.transactions);
  const rates = useStore(s => s.rates);
  const base = useStore(s => s.profile.baseCurrency);
  const reconcileAccount = useStore(s => s.reconcileAccount);
  const toast = useStore(s => s.toast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!account) return <p className="text-[13px] text-ink-mid">{action.accountName} is no longer in your accounts, so nothing was changed.</p>;
  const isCard = account.kind === 'credit_card';
  const balance = computeAccountBalance(account, transactions, base, rates);
  // In the statement's own terms: a card is reconciled against what it owes (a card in credit goes to the sheet).
  const inCredit = isCard && balance > 0.005;
  const vyactSays = isCard ? round2(Math.max(0, -balance)) : balance;
  const stated = statedForReconcile(action.stated, account.kind);
  const drift = stated === null ? 0 : round2(stated - vyactSays);
  const openSheet = () => { onLeave(); appNavigate(formPath.accountReconcile(account.id)); };

  async function approve() {
    if (!account || stated === null) return;
    if (drift !== 0) {
      const ok = await confirmSheet({
        title: `Update ${account.name} to ${fmt(stated, base)}?`,
        lines: [`Posts a reconcile adjustment of ${fmt(Math.abs(drift), base)}, dated today.`, 'Your spend and income totals stay as they are.'],
        action: 'Update balance', tone: 'primary',
      });
      if (!ok) return;
    }
    setBusy(true);
    setError(null);
    try {
      const posted = await reconcileAccount(account, drift !== 0 ? (isCard ? -stated : stated) : balance, { cardInCredit: false });
      toast(posted !== 0
        ? `Reconcile adjustment of ${fmt(Math.abs(posted), base)} posted — spend totals unchanged`
        : 'Balance confirmed', 'success');
      onSettled('saved');
    } catch (e) {
      setError(`Not changed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="text-[13.5px] font-semibold text-ink mb-2">Update balance · {account.name}</div>
      <div className="space-y-1">
        <Row label={isCard ? 'Vyact says you owe' : 'In Vyact'} value={fmt(vyactSays, base)} />
        <Row label={isCard ? 'You said you owe' : 'You said'} value={stated === null ? '—' : fmt(stated, base)} strong />
        <Row label="Adjustment" value={drift === 0 ? 'None — they match' : `${drift > 0 ? '+' : '−'}${fmt(Math.abs(drift), base)}`} />
      </div>
      {stated === null && <p className="mt-2 text-[12px] text-ink-mid">Cash on hand can't be below zero.</p>}
      {inCredit && <p className="mt-2 text-[12px] text-ink-mid">This card is in credit. Reconcile it in the sheet, which handles a credit.</p>}
      <Buttons confirmLabel={drift === 0 ? 'Mark reconciled' : 'Update balance'} busy={busy} error={error} allowed={allowed}
        disabled={stated === null || inCredit} onConfirm={() => void approve()} onEdit={openSheet} onCancel={() => onSettled('cancelled')} />
    </>
  );
}

// ── Account: rename, default, archive, restore ──────────────────────────────────────────────────────────────
function AccountProposal({ action, allowed, onSettled, onLeave }: ProposalProps<Extract<ProposedAction, { kind: 'account' }>>) {
  const account = useAccount(action.accountId);
  const accounts = useStore(s => s.accounts);
  const upsertAccount = useStore(s => s.upsertAccount);
  const openEditAccount = useStore(s => s.openEditAccount);
  const toast = useStore(s => s.toast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!account) return <p className="text-[13px] text-ink-mid">{action.accountName} is no longer in your accounts, so nothing was changed.</p>;
  const previousDefault = accounts.find(a => a.isDefault && !a.isArchived && a.id !== account.id);
  const newName = action.change === 'rename' ? action.newName : account.name;
  const clash = action.change === 'rename'
    && accounts.some(a => a.id !== account.id && a.name.trim().toLowerCase() === newName.trim().toLowerCase());

  const title = action.change === 'rename' ? 'Rename account'
    : action.change === 'default' ? 'Make default account'
    : action.change === 'archive' ? 'Archive account' : 'Restore account';

  async function approve() {
    if (!account) return;
    if (action.change === 'archive') {
      const ok = await confirmSheet({
        title: `Archive ${account.name}?`,
        lines: ['It leaves your account pickers. Its transactions and history stay.', 'You can restore it from Accounts.'],
        action: 'Archive account',
      });
      if (!ok) return;
    }
    const before = account;
    const patch: Partial<Account> = action.change === 'rename' ? { name: newName }
      : action.change === 'default' ? { isDefault: true }
      : { isArchived: action.change === 'archive' };
    setBusy(true);
    setError(null);
    try {
      await upsertAccount({ ...account, ...patch });
      const undo = async () => {
        const now = useStore.getState().accounts.find(a => a.id === before.id);
        if (!now) return;
        if (action.change === 'default' && previousDefault) {
          const prev = useStore.getState().accounts.find(a => a.id === previousDefault.id);
          if (prev) await upsertAccount({ ...prev, isDefault: true });
        } else if (action.change === 'rename') await upsertAccount({ ...now, name: before.name });
        else if (action.change !== 'default') await upsertAccount({ ...now, isArchived: !!before.isArchived });
      };
      toast(action.change === 'rename' ? `Renamed to ${newName}`
        : action.change === 'default' ? `${account.name} is now your default account`
        : action.change === 'archive' ? `${account.name} archived` : `${account.name} restored`, 'success',
        action.change === 'default' && !previousDefault ? undefined
          : { label: 'Undo', run: () => { void undo().catch(e => toast(`Undo failed: ${(e as Error).message}`, 'error')); } });
      onSettled('saved');
    } catch (e) {
      setError(`Not changed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="text-[13.5px] font-semibold text-ink mb-2">{title}</div>
      <div className="space-y-1">
        {action.change === 'rename' ? (
          <>
            <Row label="Now" value={account.name} />
            <Row label="Becomes" value={newName} strong />
          </>
        ) : action.change === 'default' ? (
          <>
            <Row label="Default now" value={previousDefault?.name ?? 'None'} />
            <Row label="Becomes" value={account.name} strong />
          </>
        ) : (
          <Row label="Account" value={account.name} strong />
        )}
      </div>
      {action.change === 'archive' && <p className="mt-2 text-[12px] text-ink-mid">It leaves your pickers; its history stays.</p>}
      {clash && <p className="mt-2 text-[12px] text-ink-mid">Another account is already called {newName}.</p>}
      <Buttons confirmLabel={action.change === 'archive' ? 'Archive' : 'Confirm'} busy={busy} error={error} allowed={allowed} disabled={clash}
        onConfirm={() => void approve()} onEdit={() => { onLeave(); openEditAccount(account); }} onCancel={() => onSettled('cancelled')} />
    </>
  );
}

// ── Debt: a new debt, or money owed to the household ────────────────────────────────────────────────────────
function DebtProposal({ action, allowed, onSettled, onLeave }: ProposalProps<Extract<ProposedAction, { kind: 'debt' }>>) {
  const currency = useStore(s => s.profile.baseCurrency);
  const upsertDebt = useStore(s => s.upsertDebt);
  const removeDebt = useStore(s => s.removeDebt);
  const openAddDebt = useStore(s => s.openAddDebt);
  const toast = useStore(s => s.toast);
  const owedToMe = action.direction === 'owed_to_me';
  const [name, setName] = useState(action.name);
  const [amount, setAmount] = useState(String(action.amount));
  // A debt with no stated rate (money borrowed from family) is 0% until the person says otherwise; a bank's line of
  // credit (v10.143.0) starts empty, so its real rate is asked for rather than saved as 0%.
  const [rate, setRate] = useState(action.rate != null ? String(action.rate) : action.debtType === 'line_of_credit' ? '' : '0');
  const [emi, setEmi] = useState(action.emi != null ? String(action.emi) : '');
  const [nextEmiDate, setNextEmiDate] = useState(action.nextDue ?? '');
  const [debtType, setDebtType] = useState(action.debtType && DEBT_TYPES[action.debtType] ? action.debtType : 'personal_loan');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useMemo(() => ({
    ...blankDebtInput(),
    direction: action.direction,
    type: debtType,
    name,
    counterpartyName: owedToMe ? name : '',
    outstanding: amount,
    principal: owedToMe ? '' : amount,
    interestRate: owedToMe ? '' : rate,
    emi: owedToMe ? '' : emi,
    nextEmiDate: owedToMe ? '' : nextEmiDate,
  }), [action.direction, debtType, owedToMe, name, amount, rate, emi, nextEmiDate]);

  async function approve() {
    const built = buildDebt(form, { initial: null, ledgerOwned: false, currency, newId: uid });
    if (!built.ok) { setError(built.error); return; }
    setBusy(true);
    setError(null);
    try {
      const saved = await upsertDebt(built.debt);
      toast(owedToMe ? `Added: ${saved.name} owes you ${fmt(saved.currentBalance, currency)}` : `Loan added: ${saved.name}`, 'success',
        { label: 'Undo', run: () => { void removeDebt(saved.id).catch(e => toast(`Undo failed: ${(e as Error).message}`, 'error')); } });
      onSettled('saved');
    } catch (e) {
      setError(`Not saved: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="text-[13.5px] font-semibold text-ink mb-2">{owedToMe ? 'Money owed to you' : 'New debt'}</div>
      <div className="grid grid-cols-2 gap-2">
        <label className="col-span-2 block">
          <span className="ui-label block mb-1">{owedToMe ? 'Who owes you' : 'Name'}</span>
          <Input value={name} onChange={e => { setName(e.target.value); setError(null); }} aria-label={owedToMe ? 'Who owes you' : 'Debt name'} />
        </label>
        <label className="block">
          <span className="ui-label block mb-1">{owedToMe ? 'Amount' : 'Owed now'}</span>
          <Input inputMode="decimal" value={amount} onChange={e => { setAmount(e.target.value); setError(null); }} aria-label="Amount owed" />
        </label>
        {!owedToMe && (
          <>
            <label className="col-span-2 block">
              <span className="ui-label block mb-1">Type</span>
              <Select value={debtType} onChange={e => { setDebtType(e.target.value); setError(null); }} aria-label="Debt type">
                {Object.entries(DEBT_TYPES).filter(([k]) => k !== 'credit_card').map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
              </Select>
            </label>
            <label className="block">
              <span className="ui-label block mb-1">Rate % a year</span>
              <Input inputMode="decimal" value={rate} placeholder="0" onChange={e => { setRate(e.target.value); setError(null); }} aria-label="Interest rate" />
            </label>
            <label className="block">
              <span className="ui-label block mb-1">{debtType === 'line_of_credit' ? 'Paid a month (interest)' : 'EMI a month'}</span>
              <Input inputMode="decimal" value={emi} onChange={e => { setEmi(e.target.value); setError(null); }} aria-label="EMI" />
            </label>
            <label className="block">
              <span className="ui-label block mb-1">{debtType === 'line_of_credit' ? 'Next payment (optional)' : 'Next EMI (optional)'}</span>
              <Input type="date" value={nextEmiDate} onChange={e => { setNextEmiDate(e.target.value); setError(null); }} aria-label="Next EMI date" />
            </label>
          </>
        )}
      </div>
      {!owedToMe && debtType === 'line_of_credit' && (
        <p className="mt-2 text-[12px] text-ink-mid">Vyact tracks what's used, the rate and the monthly payment. The credit limit isn't tracked yet.</p>
      )}
      <Buttons confirmLabel="Confirm" busy={busy} error={error} allowed={allowed}
        onConfirm={() => void approve()}
        onEdit={() => { onLeave(); if (owedToMe) openAddDebt(); else openAddDebt({ mode: 'new', name, ...(Number(emi) > 0 ? { emi: Number(emi) } : {}), autoRecord: true }); }}
        onCancel={() => onSettled('cancelled')} />
    </>
  );
}

// ── Bill paid: a scheduled bill's due payment, recorded paid today (v10.143.0) ───────────────────────────────
function BillPaidProposal({ action, allowed, onSettled, onLeave }: ProposalProps<Extract<ProposedAction, { kind: 'bill_paid' }>>) {
  const schedule = useStore(s => s.recurringSchedules.find(r => r.id === action.scheduleId));
  const accounts = useStore(s => s.accounts);
  const base = useStore(s => s.profile.baseCurrency);
  const payRecurringNow = useStore(s => s.payRecurringNow);
  const removeTransaction = useStore(s => s.removeTransaction);
  const unskipRecurring = useStore(s => s.unskipRecurring);
  const toast = useStore(s => s.toast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The card holds for the occurrence it was made for: paid or moved on since, it says so.
  if (!schedule || !schedule.active || schedule.nextDueDate !== action.dueDate) {
    return <p className="text-[13px] text-ink-mid">{action.name}'s payment due {formatShort(action.dueDate)} is no longer the one due, so nothing was changed. Check Recurring.</p>;
  }
  const payId = schedule.transactionTemplate.accountId ?? schedule.transactionTemplate.paymentMethod;
  const from = accounts.find(a => a.id === payId)?.name;

  async function approve() {
    if (!schedule) return;
    const before = schedule;
    setBusy(true);
    setError(null);
    try {
      const txn = await payRecurringNow(schedule.id, action.dueDate);
      if (!txn) { setError('Not recorded: this bill has moved on since. Check Recurring.'); return; }
      toast(`${action.name} marked paid: ${fmt(action.amount, base)}`, 'success', { label: 'Undo', run: () => {
        void (async () => { await removeTransaction(txn.id); await unskipRecurring(before); })()
          .catch(e => toast(`Undo failed: ${(e as Error).message}`, 'error'));
      } });
      onSettled('saved');
    } catch (e) {
      setError(`Not recorded: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="text-[13.5px] font-semibold text-ink mb-2">Mark bill paid</div>
      <div className="space-y-1">
        <Row label="Bill" value={action.name} strong />
        <Row label="Amount" value={fmt(action.amount, base)} />
        <Row label="Was due" value={formatShort(action.dueDate)} />
        {from && <Row label="Paid from" value={from} />}
      </div>
      <Buttons confirmLabel="Mark paid" busy={busy} error={error} allowed={allowed}
        onConfirm={() => void approve()} onEdit={() => { onLeave(); appNavigate('/recurring'); }} onCancel={() => onSettled('cancelled')} />
    </>
  );
}

const SHORT_MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function formatShort(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${SHORT_MONTH[Number(iso.slice(5, 7)) - 1] ?? ''}`.trim();
}
