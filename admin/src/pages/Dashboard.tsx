// Vyact Admin v8 — NorthStar Dashboard (live Supabase)
// Every number on this page is computed live by the admin_dashboard_kpis()
// SQL function or the admin_weekly_trend(weeks) trend RPC. Where a metric
// needs event tracking we don't have yet (retention, NPS), it has no card
// until it has data (v1.8.2).

import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Users, Activity, FileText, Heart, RefreshCw } from 'lucide-react';
import { fetchDashboardKpis, fetchWeeklyTrend, type DashboardKpis, type WeeklyTrendRow } from '../lib/adminApi';
import { revenueFromMap, revenueLabel } from '../lib/revenue';
import { count, weekOf } from '../lib/when';

const hsl = (v: string) => `hsl(var(--${v}))`;

export default function Dashboard() {
  const [kpis,  setKpis]  = useState<DashboardKpis | null>(null);
  const [trend, setTrend] = useState<WeeklyTrendRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError('');
      try {
        const [k, t] = await Promise.all([fetchDashboardKpis(), fetchWeeklyTrend(12)]);
        if (cancelled) return;
        setKpis(k); setTrend(t);
      } catch (e) {
        if (cancelled) return;
        setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [refreshTick]);

  const trendData = trend.map(t => ({
    week: weekOf(t.week_start),
    signups: t.signups,
    active:  t.active_users,
    households: t.active_households,
    txns:    t.new_txns,
  }));

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="font-mono text-[0.6rem] tracking-[0.18em] uppercase text-accent-text mb-1.5">NorthStar Metric</div>
          <h1 className="display-title text-4xl text-ink mb-1">Active Households per Week</h1>
          <p className="text-ink-mid text-[0.92rem] max-w-2xl">
            A household where a customer recorded a transaction in the past 7 days. Entries posted by a recurring
            schedule, and anything staff do, are not counted.
          </p>
        </div>
        <button onClick={() => setRefreshTick(t => t + 1)}
          className="font-mono text-[0.6rem] tracking-wider uppercase px-3 py-2 border border-line rounded-md hover:bg-elev transition flex items-center gap-1.5">
          <RefreshCw size={11} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {error && (
        <div className="panel p-4 mb-5 border-danger/30 text-danger text-sm">
          Could not load metrics: {error}
        </div>
      )}

      {/* Hero */}
      <div className="panel p-7 mb-5">
        <div className="grid lg:grid-cols-[280px_1fr] gap-7 items-center">
          <div>
            <div className="display-title text-[5rem] leading-none text-accent-text mb-1">
              {loading ? '…' : (kpis?.activeHouseholds7d ?? '—')}
            </div>
            <div className="font-mono text-[0.65rem] tracking-[0.18em] uppercase text-ink-dim">
              Active households · last 7 days
            </div>
            {kpis && (
              <div className="mt-3 text-[0.78rem] text-ink-mid">
                {kpis.activeHouseholds7d} of {kpis.totalHouseholds} total · {' '}
                {kpis.totalHouseholds > 0
                  ? Math.round((kpis.activeHouseholds7d / kpis.totalHouseholds) * 100)
                  : 0}% activation
              </div>
            )}
          </div>
          <div>
            <div className="mono-label mb-2">Active households, by week</div>
            <div className="h-32">
              <WeeklyBars data={trendData} dataKey="households" name="Active households" tone="accent" loading={loading}
                empty="No customer household was active in these 12 weeks." />
            </div>
          </div>
        </div>
      </div>

      {/* Live KPI grid — only what we can really compute */}
      <h2 className="font-mono text-[0.62rem] tracking-[0.16em] uppercase text-ink-dim mb-2.5">Live metrics — production database</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Kpi  label="Total users"        value={kpis?.totalUsers}       loading={loading} icon={Users} />
        <Kpi  label="Total households"   value={kpis?.totalHouseholds}  loading={loading} icon={Users} />
        <Kpi  label="Multi-member %"     value={kpis?.multiMemberPct}   loading={loading} suffix="%" />
        <Kpi  label="Active people · 7d" value={kpis?.activeUsers7d}    loading={loading} icon={Activity} />
        <Kpi  label="Signups · 7d"       value={kpis?.signups7d}        loading={loading} />
        <Kpi  label="Signups · 30d"      value={kpis?.signups30d}       loading={loading} />
        <Kpi  label="Transactions · 7d"  value={kpis?.transactions7d}   loading={loading} />
        <Kpi  label="Total transactions" value={kpis?.totalTransactions} loading={loading} />
        <Kpi  label="Published articles" value={kpis?.publishedArticles} loading={loading} icon={FileText} />
        <Kpi  label="Content favorites"  value={kpis?.contentFavorites} loading={loading} icon={Heart} />
        <Kpi  label="Paid subscriptions" value={kpis?.paidSubscriptions} loading={loading} />
        <Kpi  label="MRR (by currency)"  value={kpis ? revenueLabel(revenueFromMap(kpis.mrrByCurrency), 'mrr') : undefined} loading={loading} />
      </div>

      {/* Trend charts */}
      <div className="grid lg:grid-cols-3 gap-3 mb-6">
        <ChartCard title="Signups, by week">
          <WeeklyBars data={trendData} dataKey="signups" name="Signups" tone="accent" loading={loading}
            empty="Nobody signed up in these 12 weeks." />
        </ChartCard>
        <ChartCard title="Active people, by week">
          <WeeklyBars data={trendData} dataKey="active" name="Active people" tone="positive" loading={loading}
            empty="No customer was active in these 12 weeks." />
        </ChartCard>
        <ChartCard title="Transactions, by week">
          <WeeklyBars data={trendData} dataKey="txns" name="Transactions" tone="info" loading={loading}
            empty="No customer entries in these 12 weeks." />
        </ChartCard>
      </div>

      <p className="text-[0.7rem] text-ink-dim font-mono">
        Computed at: {kpis?.computedAt ? new Date(kpis.computedAt).toISOString() : '—'} ·
        Source: <code className="ml-1">public.admin_dashboard_kpis()</code> ·
        Active people changed something or asked Pip that week · Staff activity is left out{kpis?.staffOnlyHouseholds ? `, and so ${kpis.staffOnlyHouseholds === 1 ? 'is' : 'are'} ${count(kpis.staffOnlyHouseholds, 'staff-only household')}` : ''}
      </p>
    </div>
  );
}

interface KpiProps {
  label:   string;
  value?:  number | string | null;   // v1.5.0: a text figure (MRR per currency) shows as given
  loading: boolean;
  prefix?: string;
  suffix?: string;
  // Lucide React icons are ForwardRefExoticComponent — accept anything
  // renderable that takes a size + className.
  icon?:   React.ComponentType<any>;
}
function Kpi({ label, value, loading, prefix, suffix, icon: Icon }: KpiProps) {
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between mb-1">
        <div className="mono-label">{label}</div>
        {Icon && <Icon size={12} className="text-ink-dim" />}
      </div>
      <div className="display-title text-[1.6rem] leading-none text-ink">
        {loading ? <span className="text-ink-dim">…</span>
          : value === null || value === undefined ? '—'
          : `${prefix ?? ''}${typeof value === 'number' ? value.toLocaleString() : value}${suffix ?? ''}`}
      </div>
    </div>
  );
}

/** One bar a week: a whole number is a bar, not a curve that passes through halves. Weeks that are all zero say so. */
function WeeklyBars({ data, dataKey, name, tone, loading, empty }: {
  data: Record<string, string | number>[]; dataKey: string; name: string; tone: string; loading: boolean; empty: string;
}) {
  if (!loading && data.every(d => !d[dataKey])) {
    return <div className="h-full flex items-center justify-center text-center text-[0.82rem] text-ink-mid">{empty}</div>;
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke={hsl('line')} vertical={false} />
        <XAxis dataKey="week" minTickGap={9} tick={{ fontSize: 10, fill: hsl('ink-dim') }} />
        <YAxis allowDecimals={false} tickCount={4} width={32} tick={{ fontSize: 10, fill: hsl('ink-dim') }} />
        <Tooltip cursor={{ fill: hsl('elev') }} contentStyle={{ background: hsl('surface'), border: `1px solid ${hsl('line')}`, fontSize: 12 }} />
        <Bar dataKey={dataKey} name={name} fill={hsl(tone)} radius={[2,2,0,0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="panel p-4">
      <div className="mono-label mb-2">{title}</div>
      <div className="h-[140px]">{children}</div>
    </div>
  );
}
