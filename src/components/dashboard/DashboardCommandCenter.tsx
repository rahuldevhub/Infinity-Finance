import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../context/WorkspaceContext';
import { manualKey, readEntries } from '../../domain/manualEntries';
import { Modal } from '../ui/Modal';
import { ChartContainer } from '../ui/ChartContainer';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  HandCoins,
  ChartNoAxesCombined,
  ChevronRight,
  CircleDollarSign,
  FileText,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  WalletCards,
} from 'lucide-react';
import { AreaChart, Area, Bar, CartesianGrid, Cell, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import type {
  DashboardActivityItem,
  DashboardFinancialData,
  DashboardMetric,
} from '../../domain/dashboardFinancials';
import { formatCurrency, formatDate } from '../../utils/formatters';

const GREEN = '#08775c';
const RED = '#b91c1c';

function shortCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

function metricText(metric: DashboardMetric): string {
  return metric.value == null ? '—' : formatCurrency(metric.value);
}

function heroCurrency(value: number | null): string {
  if (value == null) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

function stateCopy(metric: DashboardMetric): string | null {
  if (metric.state === 'empty') return 'No recorded activity';
  if (metric.state === 'unavailable') return metric.reason || 'Not available';
  if (metric.state === 'error') return "Couldn't load this value";
  if (metric.state === 'partial') return metric.reason || 'Some supporting data is unavailable';
  if (metric.state === 'stale') return 'Showing previously loaded data';
  return null;
}

function monthName(value: string) {
  return new Date(value + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short' });
}

function CollectionGoal({ data }: { data: DashboardFinancialData }) {
  const key = 'collectionGoal:' + data.dashboardContext.entity;
  const [goal, setGoal] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) || 25000;
    } catch {
      return 25000;
    }
  });
  const [editing, setEditing] = useState(false);
  const [failed, setFailed] = useState(false);
  const amount = data.financialSnapshot.cashCollected.value;
  const pct = amount == null ? null : Math.floor((amount / goal) * 100);
  return (
    <>
      <button className="db-goal" aria-label="Edit collection target" onClick={() => setEditing(true)}>
        <span>
          Monthly target · {heroCurrency(goal)} <Pencil size={12} />
        </span>
        <span>{pct == null ? 'Unavailable' : pct >= 100 ? 'Target reached' : pct + '%'}</span>
        <span className="db-track">
          <i style={{ width: Math.min(pct ?? 0, 100) + '%' }} />
        </span>
      </button>
      {editing && (
        <Modal isOpen title="Monthly collection target" size="sm" onClose={() => setEditing(false)}>
          <form
            className="grid gap-4 text-sm text-slate-800"
            onSubmit={(event) => {
              event.preventDefault();
              const next = Number(new FormData(event.currentTarget).get('target'));
              if (!Number.isFinite(next) || next <= 0) return;
              try {
                localStorage.setItem(key, String(next));
                setGoal(next);
                setEditing(false);
                setFailed(false);
              } catch {
                setFailed(true);
              }
            }}
          >
            <label>
              Target (₹)
              <input
                name="target"
                type="number"
                min="0.01"
                step="0.01"
                defaultValue={goal}
                required
                autoFocus
                className="mt-2 block w-full rounded-lg border border-slate-200 p-2"
              />
            </label>
            <p className="text-xs text-slate-500">Applies to every month for this workspace in this browser.</p>
            {failed && <p role="alert">Could not save. Check browser storage.</p>}
            <div className="flex justify-end gap-4">
              <button type="button" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button className="rp-new">Save target</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export function FinancialSnapshot({ data }: { data: DashboardFinancialData }) {
  const { cashCollected, cashCollectedComparison } = data.financialSnapshot;
  const change = cashCollectedComparison.value;
  const trend = data.performanceTrend.map((p) => ({
    ...p,
    label: monthName(p.month),
    periodLabel: monthName(p.month) + ' ' + p.month.slice(0, 4),
  }));
  return (
    <section className="db-hero">
      <div className="db-head">
        <h2>Payments collected</h2>
        <Link to="/receipts">
          Receipts <ArrowUpRight size={15} />
        </Link>
      </div>
      <div className="db-amount">
        <strong>{heroCurrency(cashCollected.value)}</strong>
        {change != null && (
          <span title={cashCollectedComparison.definition} className={change < 0 ? 'negative' : ''}>
            {change > 0 ? '↑ ' : change < 0 ? '↓ ' : ''}
            {Math.abs(change).toFixed(1)}% vs prior period
          </span>
        )}
      </div>
      {cashCollected.value == null ? (
        <p>{stateCopy(cashCollected)}</p>
      ) : (
        <div role="img" aria-label={trend.map((p) => p.month + ' ' + formatCurrency(p.collections)).join(', ')}>
          <ChartContainer height={116}>
            <AreaChart data={trend} margin={{ top: 8, right: 18, bottom: 0, left: 18 }}>
              <defs>
                <linearGradient id="dbMint" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#56e4bc" stopOpacity={0.36} />
                  <stop offset="100%" stopColor="#56e4bc" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#bbd6ce', fontSize: 11 }}
                interval={0}
                height={23}
              />
              <Tooltip content={<PerformanceTooltip />} cursor={{ stroke: '#9cdac7', strokeDasharray: '3 3' }} />
              <Area
                type="monotone"
                dataKey="collections"
                name="Collected"
                stroke="#76ebc5"
                strokeWidth={2.5}
                fill="url(#dbMint)"
                activeDot={{ r: 4 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        </div>
      )}
      <CollectionGoal data={data} />
    </section>
  );
}

export function CashPosition({ data }: { data: DashboardFinancialData }) {
  const { currentCash, cashIn, cashOut, netCashMovement } = data.financialSnapshot;
  return (
    <section className="db-panel db-cash">
      <div className="db-head">
        <h2>Cash balance</h2>
        <Link to="/cash-flow">
          Cash flow <ArrowUpRight size={15} />
        </Link>
      </div>
      <strong className="db-balance">{metricText(currentCash)}</strong>
      <p>{stateCopy(currentCash) || 'Ledger as of ' + formatDate(data.dashboardContext.period.asOf)}</p>
      <div className="db-ledger">
        <div>
          <span>
            <ArrowDownLeft size={17} color="#0a8564" />
            Money in
          </span>
          <b>{metricText(cashIn)}</b>
        </div>
        <div>
          <span>
            <ArrowUpRight size={17} color="#c65942" />
            Money out
          </span>
          <b>{metricText(cashOut)}</b>
        </div>
        <Link to="/cash-flow-analysis">
          <span>
            Net cash flow <ChevronRight size={14} />
          </span>
          <b style={{ color: (netCashMovement.value ?? 0) < 0 ? RED : GREEN }}>{metricText(netCashMovement)}</b>
        </Link>
      </div>
    </section>
  );
}
function ManualBalance() {
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  const key = manualKey(user?.id ?? '', workspace.id);
  const [rows, setRows] = useState(() => readEntries(key));
  useEffect(() => {
    const sync = () => setRows(readEntries(key));
    window.addEventListener('focus', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('storage', sync);
    };
  }, [key]);
  const balance = rows?.reduce((sum, row) => sum + row.total - row.received, 0);
  return (
    <Link className="db-review" to="/receivables">
      <HandCoins size={17} />
      <div>
        Manual receivables<small>This browser only</small>
      </div>
      <b>{balance == null ? '—' : formatCurrency(balance / 100)}</b>
      <ChevronRight size={14} />
    </Link>
  );
}

export function WorkingCapital({ data, current }: { data: DashboardFinancialData; current: boolean }) {
  const ar = data.receivables;
  const gst = data.obligations.netGstPayable;
  const extra = data.attention.filter((item) => item.type === 'cash' || item.type === 'data-quality');
  const summary =
    ar.totalOutstanding.value === 0
      ? 'All settled'
      : ar.totalOutstanding.value == null
        ? 'Unavailable'
        : [
            ar.overdueCount ? metricText(ar.overdueAmount) + ' overdue' : '',
            ar.dueSoonCount ? metricText(ar.dueSoonAmount) + ' due in 30 days' : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'View open invoices';
  return (
    <section className="db-panel db-review-panel">
      <div className="db-head">
        <h2>Payments &amp; tax</h2>
        <Link to="/receipts/new">
          <Plus size={14} />
          New receipt
        </Link>
      </div>
      <Link className="db-review" to="/invoices">
        <FileText size={17} />
        <div>
          Unpaid invoices<small style={{ color: ar.overdueCount ? RED : undefined }}>{summary}</small>
        </div>
        <b>{metricText(ar.totalOutstanding)}</b>
        <ChevronRight size={14} />
      </Link>
      {ar.totalOutstanding.value != null &&
        ar.priorityItems
          .filter((i) => i.outstanding > 0)
          .map((i) => (
            <Link className="db-review db-invoice" key={i.id} to={'/invoices/' + i.id + '/edit'}>
              <div>
                {i.customer}
                <small>
                  {i.invoiceNumber} · {receivableStatus(i)}
                </small>
              </div>
              <b>{formatCurrency(i.outstanding)}</b>
            </Link>
          ))}
      {current && <ManualBalance key={data.dashboardContext.entity} />}
      <Link className="db-review" to="/gst-summary">
        <ReceiptText size={17} />
        <div>
          Estimated GST payable
          <small>
            {gst.value == null
              ? 'Unavailable'
              : data.obligations.gstDueDate
                ? 'Due ' + formatDate(data.obligations.gstDueDate)
                : 'Review GST summary'}
          </small>
        </div>
        <b>{metricText(gst)}</b>
        <ChevronRight size={14} />
      </Link>
      {extra.map((i) => (
        <Link key={i.type} className="db-alert" to={i.type === 'cash' ? '/cash-flow' : '/invoices'}>
          <AlertCircle size={15} />
          {i.title}
          <ChevronRight size={14} />
        </Link>
      ))}
      <div className="db-quick">
        <Link to="/clients">
          <Users size={15} />
          Clients
        </Link>
        <Link to="/expenses">
          <WalletCards size={15} />
          Expenses
        </Link>
        <Link to="/cash-flow-analysis">
          <ChartNoAxesCombined size={15} />
          Analysis
        </Link>
      </div>
    </section>
  );
}

function receivableStatus(item: DashboardFinancialData['receivables']['priorityItems'][number]): string {
  if (item.timing === 'paid') return 'Paid';
  if (item.timing === 'overdue') return item.daysFromDue === 0 ? 'Due today' : `${item.daysFromDue} days overdue`;
  if (item.timing === 'due-soon') return item.daysFromDue === 0 ? 'Due today' : `Due in ${item.daysFromDue} days`;
  if (item.timing === 'unclassified') return 'Due date missing';
  return item.dueDate ? `Due ${formatDate(item.dueDate)}` : 'Due later';
}

interface PerformanceTooltipItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: { periodLabel?: string };
}

function PerformanceTooltip({ active, payload }: { active?: boolean; payload?: PerformanceTooltipItem[] }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-48 rounded-xl border border-white/10 bg-slate-900/95 p-3 text-white shadow-[0_16px_40px_rgba(15,23,42,.3)] backdrop-blur">
      <p className="mb-2 text-xs font-semibold text-slate-300">{payload[0]?.payload?.periodLabel}</p>
      <div className="space-y-1.5">
        {payload.map((item) => (
          <div key={item.name} className="flex items-center justify-between gap-5 text-xs">
            <span className="flex items-center gap-2 text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
            <span className="font-semibold tabular-nums text-white">
              {formatCurrency(Number(item.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PerformanceSection({ data }: { data: DashboardFinancialData }) {
  const snapshot = data.financialSnapshot;
  const trend = data.performanceTrend.map((point) => ({
    ...point,
    label: new Date(`${point.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' }),
    periodLabel: new Date(`${point.month}-01T00:00:00`).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    }),
  }));
  const chartReliable =
    !['error', 'unavailable'].includes(snapshot.revenue.state) &&
    !['error', 'unavailable'].includes(snapshot.operatingExpenses.state);
  const hasTrend = trend.some(
    (point) => point.revenue !== 0 || point.operatingExpenses !== 0 || point.operatingResult !== 0,
  );
  const chartSummary = trend
    .map(
      (point) =>
        `${point.label}: revenue ${formatCurrency(point.revenue)}, expenses ${formatCurrency(point.operatingExpenses)}, result ${formatCurrency(point.operatingResult)}`,
    )
    .join('; ');
  return (
    <section className="db-panel db-performance">
      <div className="db-head">
        <h2>Operating performance</h2>
        <span>{trend.at(-1)?.periodLabel} · 6-month trend</span>
      </div>
      <div className="db-metrics">
        {(
          [
            ['Revenue', snapshot.revenue, '#637ea6', '/invoices'],
            ['Expenses', snapshot.operatingExpenses, '#ef9379', '/expenses'],
            ['Operating result', snapshot.operatingResult, GREEN, '/cash-flow-analysis'],
          ] as const
        ).map(([title, metric, color, to]) => (
          <Link key={title} to={to} title={metric.definition}>
            <span>
              <i style={{ backgroundColor: color }} />
              {title}
            </span>
            <b>{metricText(metric)}</b>
          </Link>
        ))}
      </div>
      <figure>
        {!chartReliable ? (
          <div className="flex h-48 items-center justify-center rounded-xl bg-gray-50 px-5 text-center text-sm text-gray-500">
            Performance trend unavailable because supporting data could not be loaded.
          </div>
        ) : !hasTrend ? (
          <div className="flex h-48 items-center justify-center rounded-xl bg-gray-50 text-sm text-gray-500">
            No performance activity recorded for this period.
          </div>
        ) : (
          <>
            <p className="sr-only">{chartSummary}</p>
            <div
              role="img"
              aria-label={`Revenue, operating expenses and operating result for the last six months. ${chartSummary}`}
            >
              <ChartContainer height={202}>
                <ComposedChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="revenueBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#839fc3" />
                      <stop offset="100%" stopColor="#637ea6" />
                    </linearGradient>
                    <linearGradient id="expenseBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fca5a5" />
                      <stop offset="100%" stopColor="#ef9379" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#eef2f7" strokeDasharray="3 5" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#4b5563', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#4b5563', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={shortCurrency}
                  />
                  <Tooltip content={<PerformanceTooltip />} cursor={{ fill: 'rgba(15,23,42,.035)', radius: 8 }} />
                  {trend.some((point) => point.revenue !== 0) && (
                    <Bar
                      dataKey="revenue"
                      name="Revenue"
                      fill="url(#revenueBar)"
                      maxBarSize={34}
                      radius={[5, 5, 2, 2]}
                      animationDuration={500}
                    >
                      {trend.map((point) => (
                        <Cell
                          key={`revenue-${point.month}`}
                          fill="url(#revenueBar)"
                          fillOpacity={point.month === trend.at(-1)?.month ? 1 : 0.88}
                        />
                      ))}
                    </Bar>
                  )}
                  {trend.some((point) => point.operatingExpenses !== 0) && (
                    <Bar
                      dataKey="operatingExpenses"
                      name="Expenses"
                      fill="url(#expenseBar)"
                      maxBarSize={34}
                      radius={[5, 5, 2, 2]}
                      animationDuration={500}
                    >
                      {trend.map((point) => (
                        <Cell
                          key={`expense-${point.month}`}
                          fill="url(#expenseBar)"
                          fillOpacity={point.month === trend.at(-1)?.month ? 1 : 0.8}
                        />
                      ))}
                    </Bar>
                  )}
                  <Line
                    type="monotone"
                    dataKey="operatingResult"
                    name="Operating result"
                    stroke={GREEN}
                    strokeWidth={2.75}
                    dot={{ r: 3, fill: '#ffffff', stroke: GREEN, strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                    animationDuration={600}
                  />
                </ComposedChart>
              </ChartContainer>
            </div>
          </>
        )}
      </figure>
    </section>
  );
}

function activityIcon(item: DashboardActivityItem) {
  if (item.type === 'payment-received') return <CircleDollarSign size={16} />;
  if (item.type === 'invoice-issued') return <FileText size={16} />;
  if (item.type === 'expense-recorded') return <ReceiptText size={16} />;
  return <WalletCards size={16} />;
}

function activityTime(date: string): string {
  const today = new Date();
  const current = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const days = daysBetweenSafe(date, current);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days <= 30) return `${days} days ago`;
  return formatDate(date);
}

function daysBetweenSafe(from: string, to: string): number {
  const parse = (value: string) => {
    const [y, m, d] = value.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((parse(to) - parse(from)) / 86_400_000);
}

export function RecentActivity({ items }: { items: DashboardActivityItem[] }) {
  return (
    <section className="db-panel db-activity">
      <div className="db-head">
        <h2>Recent activity</h2>
        <Link to="/cash-flow">
          Cash ledger <ArrowRight size={14} />
        </Link>
      </div>
      <div>
        {items.length === 0 ? (
          <p className="py-5 text-sm text-gray-500">No recent financial activity for this entity.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {items.map((item) => (
              <Link
                key={item.id}
                to={item.href}
                className="group grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-1 py-3 outline-none transition-all duration-200 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-700 sm:grid-cols-[32px_minmax(0,1fr)_140px_auto] sm:px-5"
              >
                <span
                  className={`grid h-8 w-8 place-items-center rounded-full transition-transform duration-200 group-hover:scale-105 ${item.direction === 'in' ? 'bg-emerald-50 text-emerald-700' : item.direction === 'out' ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`}
                  aria-hidden="true"
                >
                  {activityIcon(item)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-900">{item.title}</p>
                  <p className="truncate text-xs text-gray-500">{item.counterparty}</p>
                </div>
                <p className="hidden text-sm text-gray-500 sm:block">{activityTime(item.date)}</p>
                <p
                  className={`text-sm font-semibold tabular-nums transition-transform duration-200 group-hover:-translate-x-0.5 ${item.direction === 'in' ? 'text-green-700' : item.direction === 'out' ? 'text-red-700' : 'text-gray-950'}`}
                >
                  {item.direction === 'in' ? (
                    <span className="sr-only">Incoming </span>
                  ) : item.direction === 'out' ? (
                    <span className="sr-only">Outgoing </span>
                  ) : null}
                  {item.direction === 'in' ? '+' : item.direction === 'out' ? '−' : ''}
                  {formatCurrency(item.amount)}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function DashboardLoading() {
  return (
    <div className="space-y-5" aria-live="polite" aria-label="Loading dashboard">
      <div className="h-72 skeleton rounded-3xl bg-gray-100" />
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="h-80 skeleton rounded-2xl bg-gray-100" />
        <div className="h-80 skeleton rounded-2xl bg-gray-100" />
      </div>
    </div>
  );
}

export function DashboardFatalError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="border border-red-200 bg-red-50 px-5 py-6">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 text-red-700" size={18} />
        <div>
          <p className="font-semibold text-red-950">The financial dashboard could not be loaded</p>
          <p className="mt-1 text-sm text-red-800">
            No financial values are being shown until the data can be read reliably.
          </p>
          <button
            onClick={onRetry}
            className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-md border border-red-300 bg-white px-3 text-sm font-semibold text-red-800 focus-visible:ring-2 focus-visible:ring-red-700"
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    </div>
  );
}
