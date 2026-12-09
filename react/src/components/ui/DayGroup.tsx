// v10.148.0 (Part B: lists without clutter) — a day inside a month list. The date is said ONCE, here ("Today · Tue,
// Dec 9"), with the day's net beside it, so the rows under it carry only their own facts (category, time, who added
// it) and never truncate a repeated date. The heading reads the whole date to a screen reader ("Tuesday 9 December
// 2026"). It is not sticky: the month list clips its rows (rounded corners), and a sticky header inside a clipping box
// is pushed down over the first row instead of sticking.
import type { ReactNode } from 'react';
import { dayHeaderLabel, dayFullLabel, fmtSigned } from '../../lib/format';

interface Props {
  date: string;
  /** The day's net (income in, spending out); omitted when there is nothing to total. */
  net?: number | null;
  currency: string;
  dateFormat?: 'us' | 'eu' | 'iso';
  /** Future rows from schedules: "planned" beside the date. */
  planned?: boolean;
  children: ReactNode;
}

export default function DayGroup({ date, net, currency, dateFormat = 'us', planned, children }: Props) {
  return (
    <section data-testid="day-group" data-date={date}>
      <div className="day-header flex items-center gap-2 px-4 py-1.5 border-b border-line"
        style={{ background: 'color-mix(in srgb, var(--sunken) 60%, var(--canvas))' }}>
        <h3 className="text-[12px] font-semibold text-ink-mid" aria-label={dayFullLabel(date)} data-testid="day-header">
          {dayHeaderLabel(date, dateFormat)}{planned ? <span className="font-normal text-ink-dim"> · planned</span> : null}
        </h3>
        {net != null && Math.round(net * 100) !== 0 && (
          <span className={`ml-auto num text-[12px] ${net >= 0 ? 'text-sage' : 'text-ink-dim'}`}>{fmtSigned(net, currency)}</span>
        )}
      </div>
      {children}
    </section>
  );
}
