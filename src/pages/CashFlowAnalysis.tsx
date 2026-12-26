import { cashReview } from '../domain/cashReview';
import './CashFlowAnalysis.css';
import { ChartContainer } from '../components/ui/ChartContainer';
import { useMemo, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ReferenceLine,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  Tooltip,
  Area,
  AreaChart,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Download,
  Activity,
  Wallet,
  RefreshCw,
  Repeat2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { buildCashFlowAnalysis, getComparisonRange, getPresetRange } from '../domain/cashFlowAnalysis';
import type {
  AnalysisTransaction,
  CashFlowAnalysis as Report,
  CashFlowComparisonMode,
  CashFlowDateRange,
  CashFlowPeriodKey,
  RankedCashGroup,
} from '../domain/cashFlowAnalysis';
import { useCashFlowAnalysis } from '../hooks/useCashFlowAnalysis';
import { formatCurrency, formatDate, toLocalDateString } from '../utils/formatters';
import { useWorkspace } from '../context/WorkspaceContext';
import { isCompanyCode } from '../domain/company';

const GREEN = '#15956d';
const GREEN_DARK = '#0c684d';
const GREEN_SOFT = '#eaf8f2';
const RED = '#cf5151';
const RED_SOFT = '#fff0ef';
const INK = '#172033';
const CHART_COLORS = ['#15956d', '#5d7df5', '#d4954a', '#8b6fcb', '#5b93a8'];

const PERIOD_OPTIONS: Array<{ value: CashFlowPeriodKey; label: string }> = [
  { value: 'last-7-days', label: 'Last 7 Days' },
  { value: 'last-15-days', label: 'Last 15 Days' },
  { value: 'this-month', label: 'This Month' },
  { value: 'last-month', label: 'Last Month' },
  { value: 'this-quarter', label: 'This Quarter' },
  { value: 'last-quarter', label: 'Last Quarter' },
  { value: 'last-6-months', label: 'Last 6 Months' },
  { value: 'this-year', label: 'This Year' },
  { value: 'last-year', label: 'Last Year' },
  { value: 'custom', label: 'Custom Range' },
];

const COMPARISON_OPTIONS: Array<{ value: CashFlowComparisonMode; label: string }> = [
  { value: 'none', label: 'No comparison' },
  { value: 'previous', label: 'Previous period' },
  { value: 'last-year', label: 'Same period last year' },
];

function compactCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

function signedCurrency(value: number): string {
  return `${value >= 0 ? '+' : '−'}${formatCurrency(Math.abs(value))}`;
}

function ChangeBadge({ value, expense = false }: { value: number | null; expense?: boolean }) {
  if (value === null) return <span className="text-xs font-medium text-gray-400">No baseline</span>;
  const improved = expense ? value <= 0 : value >= 0;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold"
      style={{ background: improved ? GREEN_SOFT : RED_SOFT, color: improved ? GREEN_DARK : RED }}
    >
      {value >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

function TransactionDrawer({
  title,
  period,
  transactions,
  summary,
  onClose,
}: {
  title: string;
  period: string;
  transactions: AnalysisTransaction[];
  summary?: Array<{ label: string; value: string }>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const total = transactions.reduce(
    (value, transaction) => value + (transaction.type === 'in' ? 1 : -1) * transaction.amount,
    0,
  );
  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      className="fixed inset-0 m-0 flex h-dvh w-full max-h-none max-w-none justify-end bg-transparent backdrop:bg-slate-950/25"
      aria-label={title}
    >
      <button
        className="absolute inset-0 backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="Close transaction details"
      />
      <aside className="relative flex h-[100dvh] min-h-0 w-full flex-col bg-white shadow-2xl animate-[slideIn_.22s_ease-out] sm:max-w-lg">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-gray-100 px-5 py-5 sm:px-7">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">
              Transaction detail
            </p>
            <h2 className="mt-1 text-lg font-bold break-words" style={{ color: INK }}>
              {title}
            </h2>
            <p className="mt-1 text-sm text-gray-500">{period}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-slate-300"
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </div>
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 bg-slate-50 px-5 py-4 sm:px-7">
          <span className="text-sm text-gray-500">
            {transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'}
          </span>
          <span className="text-lg font-bold" style={{ color: INK }}>
            {signedCurrency(total)}
          </span>
        </div>
        {summary && summary.length > 0 && (
          <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-gray-100 px-5 py-4 sm:px-7">
            {summary.map((item) => (
              <div key={item.label} className="rounded-xl bg-slate-50 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-gray-400">{item.label}</p>
                <p className="mt-1 text-sm font-bold" style={{ color: INK }}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        )}
        <div className="min-h-0 flex-1 touch-pan-y space-y-2 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:p-6">
          {transactions.length === 0 ? (
            <p className="py-16 text-center text-sm text-gray-400">No matching transactions.</p>
          ) : (
            transactions.map((transaction) => (
              <div key={transaction.id} className="rounded-2xl border border-gray-100 p-4 flex items-start gap-3">
                <span
                  className="mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: transaction.type === 'in' ? GREEN_SOFT : RED_SOFT }}
                >
                  {transaction.type === 'in' ? (
                    <ArrowDownRight size={16} color={GREEN} />
                  ) : (
                    <ArrowUpRight size={16} color={RED} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-800 break-words">{transaction.description}</p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    {transaction.category} · {formatDate(transaction.date)}
                  </p>
                  <p className="mt-1 text-[11px] uppercase tracking-wide text-gray-400">
                    {transaction.payment_mode}
                  </p>
                </div>
                <p
                  className="text-sm font-bold whitespace-nowrap"
                  style={{ color: transaction.type === 'in' ? GREEN : RED }}
                >
                  {transaction.type === 'out' ? '−' : '+'}
                  {formatCurrency(transaction.amount)}
                </p>
              </div>
            ))
          )}
        </div>
      </aside>
    </dialog>
  );
}

interface DrawerState {
  title: string;
  transactions: AnalysisTransaction[];
  summary?: Array<{ label: string; value: string }>;
}

export function CashFlowAnalysis() {
  const navigate = useNavigate();
  const { workspace } = useWorkspace();
  const company = isCompanyCode(workspace.id) ? workspace.id : 'infinity';
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = useState<CashFlowPeriodKey>('this-year');
  const [customRange, setCustomRange] = useState<CashFlowDateRange>(() => getPresetRange('this-year', today));
  const [comparisonMode, setComparisonMode] = useState<CashFlowComparisonMode>('none');
  const [view, setView] = useState<'Business' | 'Overview' | 'Spending' | 'Inflows'>('Overview');
  const [table, setTable] = useState(false);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);

  const range = useMemo(
    () => (period === 'custom' ? customRange : getPresetRange(period, today)),
    [customRange, period, today],
  );
  const comparisonRange = useMemo(() => getComparisonRange(range, comparisonMode), [comparisonMode, range]);
  const query = useCashFlowAnalysis(range, comparisonRange, company);
  const analysis = useMemo(
    () =>
      buildCashFlowAnalysis({
        transactions: query.transactions,
        comparisonTransactions: query.comparisonTransactions,
        openingBalance: query.openingBalance,
        range,
      }),
    [query.transactions, query.comparisonTransactions, query.openingBalance, range],
  );

  const review = useMemo(
    () => cashReview(analysis.transactions, analysis.openingBalance, range),
    [analysis, range],
  );
  const periodLabel = `${formatDate(range.start)} → ${formatDate(range.end)}`;

  const comparing = comparisonMode !== 'none';
  const daily = analysis.timeline[0]?.key.length === 10;
  const inflows = analysis.transactions.filter((t) => t.type === 'in');
  const outflows = analysis.transactions.filter((t) => t.type === 'out');
  function openGroup(group: RankedCashGroup) {
    setDrawer({
      title: group.name,
      transactions: group.transactions,
      summary: [
        { label: 'Share', value: group.percentage.toFixed(1) + '%' },
        ...(comparing ? [{ label: 'Previous', value: formatCurrency(group.previousAmount) }] : []),
      ],
    });
  }
  function openPeriod(key: string, type?: 'in' | 'out') {
    const matching = analysis.transactions.filter(
      (transaction) =>
        (key.length === 7 ? transaction.date.startsWith(key) : transaction.date === key) &&
        (!type || transaction.type === type),
    );
    const monthIn = matching
      .filter((transaction) => transaction.type === 'in')
      .reduce((total, transaction) => total + transaction.amount, 0);
    const monthOut = matching
      .filter((transaction) => transaction.type === 'out')
      .reduce((total, transaction) => total + transaction.amount, 0);
    setDrawer({
      title: `${type === 'out' ? 'Outflow' : type === 'in' ? 'Inflow' : 'Cash flow'} · ${analysis.timeline.find((p) => p.key === key)?.fullLabel ?? formatDate(key)}`,
      transactions: matching,
      summary: [
        { label: 'Money In', value: formatCurrency(monthIn) },
        { label: 'Money Out', value: formatCurrency(monthOut) },
      ],
    });
  }

  function exportAnalysis() {
    const headers = [
      'Date',
      'Type',
      'Category',
      'Description',
      'Payment Mode',
      'Amount',
      'Reference',
      'Sub Brand',
    ];
    const rows = analysis.transactions.map((transaction) => [
      transaction.date,
      transaction.type,
      transaction.category,
      transaction.description,
      transaction.payment_mode,
      transaction.amount,
      transaction.reference ?? '',
      transaction.sub_brand ?? '',
    ]);
    const summary = [
      ['Cash Flow Analysis', periodLabel],
      ['Opening Balance', analysis.openingBalance],
      ['Money In', analysis.totalIn],
      ['Money Out', analysis.totalOut],
      ['Net Cash Flow', analysis.net],
      ['Closing Balance', analysis.closingBalance],
      [],
    ];
    const csv = [...summary, headers, ...rows]
      .map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `cash_flow_analysis_${range.start}_${range.end}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const controls = (
    <div className="cf-controls">
      <label className="relative">
        <span className="sr-only">Analysis period</span>
        <select
          value={period}
          onChange={(event) => setPeriod(event.target.value as CashFlowPeriodKey)}
          className="h-9 rounded-lg border border-gray-200 bg-white pl-9 pr-1 text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
        >
          {PERIOD_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <CalendarDays
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
        />
      </label>
      <label>
        <span className="sr-only">Comparison period</span>
        <select
          value={comparisonMode}
          onChange={(event) => setComparisonMode(event.target.value as CashFlowComparisonMode)}
          className="h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
        >
          {COMPARISON_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <Button
        variant="outline"
        onClick={exportAnalysis}
        aria-label="Export CSV"
        disabled={query.loading || query.error || analysis.transactions.length === 0}
        className="h-10 rounded-xl"
      >
        <Download size={15} /> <span>Export</span>
      </Button>
    </div>
  );

  return (
    <div className="cf-page min-h-full min-w-0">
      <TopBar hideHelpAndNotifications title="Cash Flow Analysis" subtitle={periodLabel} actions={controls} />

      {period === 'custom' && (
        <div className="px-4 md:px-7 pt-5">
          <div className="rounded-2xl border border-gray-100 bg-white px-4 py-3 flex flex-wrap items-center gap-3 shadow-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">Custom range</span>
            <input
              type="date"
              aria-label="Range start"
              required
              value={customRange.start}
              max={customRange.end}
              onChange={(event) => {
                const input = event.currentTarget;
                if (input.validity.valid) setCustomRange({ ...customRange, start: input.value });
              }}
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
            <ArrowRight size={15} className="text-gray-300" />
            <input
              type="date"
              aria-label="Range end"
              required
              value={customRange.end}
              min={customRange.start}
              max={toLocalDateString(today)}
              onChange={(event) => {
                const input = event.currentTarget;
                if (input.validity.valid) setCustomRange({ ...customRange, end: input.value });
              }}
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>
      )}

      {query.loading ? (
        <div role="status" className="p-6 space-y-5 animate-pulse">
          <span className="sr-only">Loading analysis</span>
          <div className="h-28 bg-slate-200 rounded-xl" />
          <div className="h-80 bg-white rounded-xl" />
        </div>
      ) : query.error ? (
        <div className="px-4 md:px-7 py-24 flex flex-col items-center text-center">
          <span className="w-14 h-14 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center">
            <CircleAlert size={24} />
          </span>
          <h2 className="mt-5 text-xl font-bold" style={{ color: INK }}>
            Unable to load cash flow analysis.
          </h2>
          <p className="mt-2 text-sm text-gray-500">Your existing cash-flow data has not been changed.</p>
          <Button className="mt-5" onClick={() => void query.refetch()}>
            <RefreshCw size={15} /> Try Again
          </Button>
        </div>
      ) : analysis.transactions.length === 0 ? (
        <div className="px-4 md:px-7 py-24 flex flex-col items-center text-center">
          <span
            className="w-16 h-16 rounded-2xl flex items-center justify-center"
            style={{ background: GREEN_SOFT, color: GREEN }}
          >
            <BarChart3 size={28} />
          </span>
          <h2 className="mt-5 text-xl font-bold" style={{ color: INK }}>
            No transactions in this period
          </h2>
          <p className="mt-2 text-sm text-gray-500 max-w-md">Choose a different period or add a transaction.</p>
          <Button className="mt-5" onClick={() => navigate('/cash-flow')}>
            Add Transaction
          </Button>
        </div>
      ) : (
        <div className="cf-content">
          {comparisonRange && (
            <p className="text-xs text-slate-600">
              Compared with {formatDate(comparisonRange.start)} – {formatDate(comparisonRange.end)}
              {!analysis.comparisonTransactions.length && ' · No transactions recorded'}
            </p>
          )}
          <nav className="cf-nav" aria-label="Cash flow views">
            {(['Overview', 'Business', 'Spending', 'Inflows'] as const).map((name) => (
              <button key={name} aria-pressed={view === name} onClick={() => setView(name)}>
                {name}
              </button>
            ))}
          </nav>
          {view !== 'Overview' && (
            <section className="cf-summary" aria-label="Cash flow totals">
              {(
                [
                  [
                    'Net cash flow',
                    Activity,
                    analysis.net,
                    analysis.transactions,
                    analysis.netChange,
                    analysis.comparisonNet,
                  ],
                  [
                    'Money in',
                    ArrowDownRight,
                    analysis.totalIn,
                    inflows,
                    analysis.inflowChange,
                    analysis.comparisonIn,
                  ],
                  [
                    'Money out',
                    ArrowUpRight,
                    analysis.totalOut,
                    outflows,
                    analysis.outflowChange,
                    analysis.comparisonOut,
                  ],
                ] as const
              ).map(([label, Icon, value, rows, change, previous], i) => (
                <button
                  key={label}
                  disabled={!rows.length}
                  onClick={() => setDrawer({ title: label, transactions: rows })}
                >
                  <span>
                    <Icon size={16} color={['#91edd0', GREEN, RED][i]} />
                    {label}
                    <ChevronRight size={14} className="ml-auto opacity-60" />
                  </span>
                  <strong>{i === 0 ? signedCurrency(value) : formatCurrency(value)}</strong>
                  {comparing ? (
                    <small>
                      <ChangeBadge value={change} expense={i === 2} />
                      {analysis.comparisonTransactions.length > 0 && <>vs {formatCurrency(previous)}</>}
                    </small>
                  ) : (
                    <small>
                      {rows.length} {rows.length === 1 ? 'transaction' : 'transactions'}
                    </small>
                  )}
                </button>
              ))}
              <div title={query.openingTransactionCount + ' transactions before this period'}>
                <span>
                  <Wallet size={15} />
                  Closing balance
                </span>
                <strong>{formatCurrency(analysis.closingBalance)}</strong>
                <small>Opening {formatCurrency(analysis.openingBalance)}</small>
              </div>
            </section>
          )}{' '}
          {view === 'Business' ? (
            <BusinessReview key={periodLabel} review={review} show={setDrawer} openDay={openPeriod} />
          ) : view === 'Overview' ? (
            <>
              <section className="cf-hero" aria-label="Cash flow totals">
                <div className="cf-net">
                  <button
                    className="text-left"
                    onClick={() => setDrawer({ title: 'Net cash flow', transactions: analysis.transactions })}
                  >
                    <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-emerald-100/60">
                      Net cash flow
                    </span>
                    <strong>{signedCurrency(analysis.net)}</strong>
                  </button>
                  <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    {(
                      [
                        ['in', analysis.totalIn, inflows, analysis.inflowChange, analysis.comparisonIn],
                        ['out', analysis.totalOut, outflows, analysis.outflowChange, analysis.comparisonOut],
                      ] as const
                    ).map(([name, total, rows, change, previous]) => (
                      <button
                        key={name}
                        disabled={!rows.length}
                        className={name === 'in' ? 'text-emerald-200' : 'text-rose-200'}
                        onClick={() => setDrawer({ title: 'Money ' + name, transactions: rows })}
                      >
                        <b>{formatCurrency(total)}</b> {name}
                        {comparing && analysis.comparisonTransactions.length > 0 && (
                          <span className="mt-1 flex items-center gap-1 text-xs text-white/80">
                            <ChangeBadge value={change} expense={name === 'out'} />
                            vs {formatCurrency(previous)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="mt-5 flex items-center gap-2 text-xs text-white/65">
                    {comparing && analysis.comparisonTransactions.length > 0 ? (
                      <>
                        <ChangeBadge value={analysis.netChange} />
                        vs {signedCurrency(analysis.comparisonNet)} previously
                      </>
                    ) : (
                      <>
                        {analysis.transactions.length} transactions · {inflows.length} in · {outflows.length} out
                      </>
                    )}
                  </div>
                  <div className="cf-spark" aria-label="Net cash flow trend">
                    <ChartContainer>
                      <AreaChart
                        data={analysis.timeline}
                        margin={{ top: 8, right: 3, bottom: 0, left: 3 }}
                        onClick={(state) => {
                          const p = analysis.timeline[Number(state.activeTooltipIndex)];
                          if (p) openPeriod(p.key);
                        }}
                      >
                        <XAxis hide dataKey="label" />
                        <Area
                          type="monotone"
                          dataKey="net"
                          name="Net"
                          stroke="#6ee7b7"
                          strokeWidth={2.5}
                          fill="#34d399"
                          fillOpacity={0.12}
                          dot={analysis.timeline.length === 1}
                          isAnimationActive={false}
                        />
                        <Tooltip
                          formatter={(value) => signedCurrency(Number(value))}
                          contentStyle={{ borderRadius: 12, border: 0, fontSize: 12, color: INK }}
                          itemStyle={{ color: GREEN_DARK }}
                        />
                      </AreaChart>
                    </ChartContainer>
                  </div>
                </div>
                <div className="cf-position cf-panel">
                  <div className="flex items-center justify-between">
                    <h2>Cash position</h2>
                    <Wallet size={19} color={GREEN_DARK} />
                  </div>
                  <div className="my-4">
                    <p className="text-xs text-slate-500">Closing balance</p>
                    <strong className="text-3xl tracking-tight">{formatCurrency(analysis.closingBalance)}</strong>
                  </div>
                  <p
                    className="flex justify-between text-sm text-slate-600"
                    title={query.openingTransactionCount + ' earlier transactions'}
                  >
                    Opening balance<b>{formatCurrency(analysis.openingBalance)}</b>
                  </p>
                  <button className="cf-brief" onClick={() => setView('Business')}>
                    <Activity size={18} />
                    <span>
                      <b>{coverageText(review)}.</b>
                      <small>
                        Lowest close {formatCurrency(review.actual.low)} · {formatDate(review.actual.lowDate)}
                      </small>
                      <strong>
                        Explore business impact <ArrowRight size={15} />
                      </strong>
                    </span>
                  </button>
                </div>
              </section>
              <div className="cf-columns">
                <section className="cf-panel">
                  <div className="cf-heading">
                    <h2>{daily ? 'Daily' : 'Monthly'} cash flow</h2>
                    <div className="cf-toggle">
                      {['Chart', 'Table'].map((name, i) => (
                        <button key={name} aria-pressed={table === !!i} onClick={() => setTable(!!i)}>
                          {name}
                        </button>
                      ))}
                    </div>
                  </div>
                  {table ? (
                    <div className="cf-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>{daily ? 'Date' : 'Month'}</th>
                            <th>In</th>
                            <th>Out</th>
                            <th>Net</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysis.timeline.map((p) => (
                            <tr key={p.key}>
                              <td>
                                <button className="underline" onClick={() => openPeriod(p.key)}>
                                  {p.label}
                                </button>
                              </td>
                              <td>
                                <button onClick={() => openPeriod(p.key, 'in')}>{formatCurrency(p.inflow)}</button>
                              </td>
                              <td>
                                <button onClick={() => openPeriod(p.key, 'out')}>
                                  {formatCurrency(p.outflow)}
                                </button>
                              </td>
                              <td>
                                <button
                                  style={{ color: p.net < 0 ? RED : GREEN_DARK }}
                                  onClick={() => openPeriod(p.key)}
                                >
                                  {signedCurrency(p.net)}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <ChartContainer height={268}>
                      <ComposedChart
                        data={analysis.timeline}
                        margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                        onClick={(state) => {
                          const point = analysis.timeline[Number(state.activeTooltipIndex)];
                          if (point) openPeriod(point.key);
                        }}
                      >
                        {chartAxes()}
                        <ReferenceLine y={0} stroke="#cbd5e1" />
                        <Bar
                          isAnimationActive={false}
                          dataKey="inflow"
                          name="Money in"
                          fill={GREEN}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={26}
                        />
                        <Bar
                          isAnimationActive={false}
                          dataKey="outflow"
                          name="Money out"
                          fill="#f28a77"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={26}
                        />
                        <Line
                          isAnimationActive={false}
                          dataKey="net"
                          name="Net"
                          stroke={INK}
                          strokeWidth={2}
                          dot={{ r: 3, fill: 'white', strokeWidth: 2 }}
                        />
                      </ComposedChart>
                    </ChartContainer>
                  )}
                  {!daily && (
                    <div className="cf-averages">
                      {[
                        ['Avg. monthly in', formatCurrency(analysis.averageMonthlyInflow)],
                        ['Avg. monthly out', formatCurrency(analysis.averageMonthlyOutflow)],
                        ['Avg. monthly net', signedCurrency(analysis.averageMonthlyNet)],
                      ].map(([label, value]) => (
                        <div key={label}>
                          {label}
                          <b>{value}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <Highlights report={analysis} openPeriod={openPeriod} show={setDrawer} />
              </div>
            </>
          ) : (
            <Breakdown
              key={view}
              report={analysis}
              spending={view === 'Spending'}
              comparing={comparing}
              openGroup={openGroup}
              show={setDrawer}
            />
          )}
        </div>
      )}
      {drawer && <TransactionDrawer {...drawer} period={periodLabel} onClose={() => setDrawer(null)} />}
    </div>
  );
}

type Details = { report: Report; show: (state: DrawerState) => void };
function Highlights({
  report: r,
  openPeriod,
  show,
}: Details & { openPeriod: (key: string, type?: 'in' | 'out') => void }) {
  const peak = r.timeline.reduce((a, b) => (a.inflow >= b.inflow ? a : b));
  const stable = r.healthLabel === 'Stable';
  return (
    <section className="cf-panel">
      <div className="cf-heading">
        <h2>Cash flow health</h2>
        <span className={stable ? 'text-emerald-800 bg-emerald-50' : 'text-amber-800 bg-amber-50'}>
          {stable ? <CheckCircle2 size={14} /> : <CircleAlert size={14} />}
          {r.healthLabel}
        </span>
      </div>
      <p className="text-[13px] text-slate-600">{r.healthExplanation}</p>
      {r.expenseIncomeRatio !== null && (
        <div className="my-5">
          <div className="flex justify-between text-xs mb-2">
            Outflow as a share of inflow<b>{r.expenseIncomeRatio.toFixed(1)}%</b>
          </div>
          <div className="cf-track">
            <div
              style={{
                width: Math.min(100, r.expenseIncomeRatio) + '%',
                background: r.expenseIncomeRatio > 100 ? RED : GREEN,
              }}
            />
          </div>
        </div>
      )}
      {peak.inflow > 0 && (
        <Row
          title="Highest inflow"
          detail={peak.fullLabel}
          amount={compactCurrency(peak.inflow)}
          onClick={() => openPeriod(peak.key, 'in')}
        />
      )}
      {r.insights.map((item) => {
        const f = item.filter;
        const point = r.timeline.find((p) => p.key === f?.month);
        const cost = item.id === 'recurring' ? r.recurringBusinessCosts[0] : undefined;
        return (
          <Row
            key={item.id}
            title={item.id === 'strongest-period' ? 'Highest net cash flow' : item.title.replace(' period', '')}
            detail={point?.fullLabel ?? item.detail}
            amount={item.amountLabel}
            onClick={() =>
              point
                ? openPeriod(point.key, f?.type)
                : show({
                    title: item.title,
                    transactions:
                      cost?.transactions ??
                      r.transactions.filter(
                        (t) => (!f?.type || t.type === f.type) && (!f?.category || t.category === f.category),
                      ),
                  })
            }
          />
        );
      })}
    </section>
  );
}

function Row({
  title,
  amount,
  detail,
  onClick,
}: {
  title: string;
  amount: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button className="cf-row" onClick={onClick}>
      <span>
        {title}
        <small>{detail}</small>
      </span>
      <b>{amount}</b>
      <ChevronRight size={15} />
    </button>
  );
}
function Breakdown({
  report: r,
  spending,
  comparing,
  openGroup,
  show,
}: Details & { spending: boolean; comparing: boolean; openGroup: (group: RankedCashGroup) => void }) {
  const [trend, setTrend] = useState(false);
  const groups = spending ? r.expenseCategories : r.inflowSources;
  const top = groups.slice(0, 5);
  const share = spending ? r.topThreeExpenseShare : r.topThreeInflowShare;
  const total = spending ? r.totalOut : r.totalIn;
  const largest = spending
    ? r.topSpending
    : r.transactions
        .filter((t) => t.type === 'in')
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5);
  if (!groups.length)
    return <div className="cf-panel text-center">No {spending ? 'outflows' : 'inflows'} in this period.</div>;
  const series = !trend
    ? []
    : r.timeline.map((p) => ({
        label: p.label,
        values: top.map((g) =>
          g.transactions.reduce((sum, t) => (t.date.startsWith(p.key) ? sum + t.amount : sum), 0),
        ),
      }));
  return (
    <div className="cf-columns">
      <section className="cf-panel">
        <div className="cf-heading">
          <h2>{spending ? 'Expense categories' : 'Inflow sources'}</h2>
          <div className="cf-toggle">
            <button aria-pressed={!trend} onClick={() => setTrend(false)}>
              Share
            </button>
            <button aria-pressed={trend} onClick={() => setTrend(true)}>
              Trend
            </button>
          </div>
        </div>
        {trend ? (
          <>
            <p className="text-xs text-slate-500 mb-3">Top {top.length} by total amount</p>
            <ChartContainer height={310}>
              <BarChart data={series}>
                {chartAxes()}
                {top.map((g, i) => (
                  <Bar
                    isAnimationActive={false}
                    key={g.name}
                    dataKey={'values.' + i}
                    name={g.name}
                    stackId="categories"
                    fill={CHART_COLORS[i]}
                    maxBarSize={38}
                    onClick={() => openGroup(g)}
                  />
                ))}
              </BarChart>
            </ChartContainer>
          </>
        ) : (
          groups.map((g, i) => (
            <button key={g.name} className="cf-group" onClick={() => openGroup(g)}>
              <span>
                <b>{g.name}</b>
                <b>{formatCurrency(g.amount)}</b>
              </span>
              <div className="cf-track">
                <div style={{ background: CHART_COLORS[i % 5], width: g.percentage + '%' }} />
              </div>
              <span>
                <small>
                  {g.count} {g.count === 1 ? 'entry' : 'entries'}{' '}
                  {comparing && <ChangeBadge value={g.change} expense={spending} />}
                </small>
                {g.percentage.toFixed(1)}%
              </span>
            </button>
          ))
        )}
        {groups.length > 3 && (
          <Row
            title={'Top 3 ' + (spending ? 'categories' : 'sources')}
            amount={share.toFixed(1) + '%'}
            detail={groups
              .slice(0, 3)
              .map((g) => g.name)
              .join(' · ')}
            onClick={() =>
              show({
                title: 'Top 3 ' + (spending ? 'categories' : 'sources'),
                transactions: groups.slice(0, 3).flatMap((g) => g.transactions),
              })
            }
          />
        )}
      </section>
      <div className="space-y-4">
        <section className="cf-panel">
          <h2>Largest {spending ? 'payments' : 'inflows'}</h2>
          {largest.map((t) => (
            <Row
              key={t.id}
              title={t.description}
              detail={
                t.category +
                ' · ' +
                formatDate(t.date) +
                ' · ' +
                (total ? (t.amount / total) * 100 : 0).toFixed(1) +
                '%'
              }
              amount={formatCurrency(t.amount)}
              onClick={() => show({ title: t.description, transactions: [t] })}
            />
          ))}
        </section>
        {spending && (
          <section className="cf-panel">
            <h2 className="flex gap-2 items-center">
              <Repeat2 size={16} />
              Recurring payments
            </h2>
            <p className="text-xs text-slate-500 my-2">At least 3 similar payments across 2 or more months.</p>
            {!r.recurringCosts.length ? (
              <p className="text-sm">No recurring payments found.</p>
            ) : (
              <>
                {r.recurringCosts.map((c) => (
                  <Row
                    key={c.key}
                    title={c.name}
                    detail={c.kind + ' · ' + c.frequencyLabel + ' · ' + c.evidenceLabel}
                    amount={formatCurrency(c.monthlyAverage) + '/mo'}
                    onClick={() => show({ title: c.name, transactions: c.transactions })}
                  />
                ))}
                <p className="text-xs font-semibold">
                  Business {formatCurrency(r.estimatedRecurringMonthlyCost)}/mo · Personal{' '}
                  {formatCurrency(r.estimatedRecurringMonthlyPersonal)}/mo
                </p>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function chartAxes() {
  return (
    <>
      <CartesianGrid vertical={false} stroke="#edf1f4" strokeDasharray="3 5" />
      <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} axisLine={false} />
      <YAxis
        tick={{ fill: '#64748b', fontSize: 11 }}
        tickLine={false}
        axisLine={false}
        width={56}
        tickFormatter={compactCurrency}
      />
      <Tooltip
        formatter={(value, name) => [formatCurrency(Number(value)), String(name)]}
        contentStyle={{
          border: '1px solid #eef2f6',
          borderRadius: 14,
          boxShadow: '0 12px 30px rgba(15,23,42,.1)',
          fontSize: 12,
        }}
      />
      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
    </>
  );
}

type Review = ReturnType<typeof cashReview>;
function coverageText(r: Review) {
  if (!r.business) return 'No payments in the tracked business categories';
  const gap = r.clients - r.business;
  if (!gap) return 'Client receipts exactly covered tracked business payments';
  return gap > 0
    ? 'Client receipts exceeded tracked business payments by ' + formatCurrency(gap)
    : 'Client receipts fell short of tracked business payments by ' + formatCurrency(-gap);
}

function BusinessReview({
  review: r,
  show,
  openDay,
}: {
  review: Review;
  show: Details['show'];
  openDay: (date: string) => void;
}) {
  const [drop, setDrop] = useState(20);
  const scenario = r.simulate(drop);
  const lowRows = r.groups;
  const series = r.actual.points.map((point, i) => ({
    ...point,
    scenario: scenario.points[i].balance,
    time: Date.parse(point.date),
  }));
  const allocation = [
    ['business', 'Business payments', '#128267'],
    ['personal', 'Personal withdrawals & spending', '#dc9046'],
    ['investment', 'Investments', '#7773ca'],
    ['otherOut', 'Other / unclassified', '#94a3b8'],
  ] as const;
  const paid = allocation.reduce((acc, [key]) => acc + r.sum(key), 0);
  const trough = r.actual.lowDate;
  const costs = new Map<string, AnalysisTransaction[]>();
  for (const t of lowRows.business) {
    const items = costs.get(t.category) ?? [];
    items.push(t);
    costs.set(t.category, items);
  }
  const ranked = [...costs]
    .map(([name, rows]) => ({ name, rows, total: rows.reduce((s, t) => s + t.amount, 0) }))
    .sort((a, b) => b.total - a.total);
  return (
    <div className="cf-business">
      <div className="cf-columns">
        <section className="cf-panel">
          <div className="cf-heading">
            <h2>Cash from clients</h2>
            <span className="bg-slate-100">
              {r.business ? (r.clients / r.business).toFixed(2) + '× coverage' : 'No cost baseline'}
            </span>
          </div>
          <p className="text-sm font-semibold">{coverageText(r)}.</p>
          {(
            [
              ['clients', 'Client receipts'],
              ['business', 'Business payments'],
            ] as const
          ).map(([key, name]) => (
            <button
              key={key}
              disabled={!r.groups[key].length}
              className="cf-cover"
              onClick={() => show({ title: name, transactions: r.groups[key] })}
            >
              <span>
                {name}
                <b>{formatCurrency(r.sum(key))}</b>
              </span>
              <div className="cf-track">
                <div
                  style={{
                    width: (r.sum(key) / Math.max(r.clients, r.business, 1)) * 100 + '%',
                    background: key === 'clients' ? GREEN : '#37485d',
                  }}
                />
              </div>
            </button>
          ))}
          {ranked[0] && (
            <Row
              title={ranked[0].name}
              detail={
                'Largest business cost · ' +
                ((100 * ranked[0].total) / r.business).toFixed(1) +
                '% of business payments'
              }
              amount={formatCurrency(ranked[0].total)}
              onClick={() => show({ title: ranked[0].name, transactions: ranked[0].rows })}
            />
          )}
          {r.groups.otherIn.length > 0 && (
            <Row
              title="Other cash received"
              detail="Excluded from client coverage"
              amount={formatCurrency(r.sum('otherIn'))}
              onClick={() => show({ title: 'Other cash received', transactions: r.groups.otherIn })}
            />
          )}
          <p className="cf-note">
            Coverage compares client receipts, including advances, with identified business payments, including
            tax. It excludes personal activity, investments and unclassified costs.{' '}
          </p>
        </section>
        <section className="cf-panel">
          <h2>Where each ₹100 went</h2>
          {paid > 0 ? (
            <>
              <div className="cf-allocation">
                {allocation.map(([key, , color]) => (
                  <div key={key} style={{ width: (r.sum(key) / paid) * 100 + '%', background: color }} />
                ))}
              </div>
              {allocation.map(
                ([key, label, color]) =>
                  r.groups[key].length > 0 && (
                    <button
                      key={key}
                      className="cf-row"
                      onClick={() => show({ title: label, transactions: r.groups[key] })}
                    >
                      <i style={{ background: color }} />
                      <span>
                        {label}
                        <small>{formatCurrency(r.sum(key))}</small>
                      </span>
                      <b>₹{((r.sum(key) / paid) * 100).toFixed(2)}</b>
                      <ChevronRight size={15} />
                    </button>
                  ),
              )}
              {r.groups.otherOut.length > 0 && (
                <p className="cf-note">
                  Review the unclassified payments to see whether they belong in business costs.
                </p>
              )}
            </>
          ) : (
            <p className="cf-note">No payments in this period.</p>
          )}
        </section>
      </div>
      <section className="cf-panel">
        <div className="cf-heading">
          <h2>Daily cash balance</h2>
          <span className="bg-slate-100">
            {r.actual.negativeDays} of {r.length} days below zero
          </span>
        </div>
        <div className="cf-simulation">
          <div className="min-w-0">
            <button className="cf-low" onClick={() => openDay(trough)}>
              Lowest day-end balance · {formatDate(trough)} <b>{formatCurrency(r.actual.low)}</b>
              <ChevronRight size={15} />
            </button>
            <ChartContainer height={225}>
              <AreaChart data={series} margin={{ top: 16, right: 18, left: 0 }}>
                <CartesianGrid vertical={false} stroke="#edf1f4" />
                <XAxis
                  type="number"
                  dataKey="time"
                  domain={['dataMin', 'dataMax']}
                  tickCount={5}
                  tickFormatter={(t) =>
                    new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
                  }
                  tick={{ fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  width={58}
                  tickFormatter={compactCurrency}
                  tick={{ fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  labelFormatter={(v) =>
                    Number.isFinite(Number(v)) ? formatDate(new Date(Number(v)).toISOString().slice(0, 10)) : ''
                  }
                  formatter={(v) => formatCurrency(Number(v))}
                  contentStyle={{ fontSize: 12 }}
                />
                <ReferenceLine y={0} stroke="#bc6363" strokeDasharray="3 3" />
                <Area
                  dataKey="balance"
                  name="Recorded"
                  type="stepAfter"
                  stroke={GREEN}
                  fill={GREEN}
                  fillOpacity={0.09}
                  strokeWidth={2}
                  isAnimationActive={false}
                  dot={series.length === 1}
                />
                {r.clients > 0 && (
                  <Area
                    dataKey="scenario"
                    name="Scenario"
                    type="stepAfter"
                    stroke="#b56524"
                    fill="none"
                    strokeDasharray="5 3"
                    strokeWidth={2}
                    isAnimationActive={false}
                    dot={series.length === 1}
                  />
                )}
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </AreaChart>
            </ChartContainer>
          </div>
          <div className="cf-stress">
            <h3>Collections stress test</h3>
            {r.clients > 0 ? (
              <>
                <label htmlFor="receipt-drop">
                  What if client receipts fell by <b>{drop}%</b>?
                </label>
                <input
                  id="receipt-drop"
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={drop}
                  onChange={(e) => setDrop(Number(e.target.value))}
                />
                <div aria-live="polite">
                  <span>
                    Closing balance<b>{formatCurrency(scenario.closing)}</b>
                  </span>
                  <span>
                    Lowest balance<b>{formatCurrency(scenario.low)}</b>
                  </span>
                  <span>
                    Days below zero<b>{scenario.negativeDays}</b>
                  </span>
                </div>
                <p>
                  {scenario.low < 0
                    ? formatCurrency(-scenario.low) +
                      ' extra at the start would have kept each day-end balance at or above zero.'
                    : 'The balance would have stayed at or above zero at each day’s close.'}
                </p>
                <small>
                  Same payment dates and amounts. Only client receipts change. Historical simulation only.
                </small>
              </>
            ) : (
              <p>No client receipts to adjust in this period.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
