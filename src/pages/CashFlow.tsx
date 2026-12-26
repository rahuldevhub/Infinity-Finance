import './CashFlow.css';
import { Link } from 'react-router-dom';
import { ChartContainer } from '../components/ui/ChartContainer';
import { useState, useRef } from 'react';
import { cashEntriesWithRazorpayFee } from '../domain/razorpayFee';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Pencil,
  Download,
  X,
  Search,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  ArrowDown,
  ArrowUp,
  SlidersHorizontal,
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { format } from 'date-fns';

import { useCashFlow } from '../hooks/useCashFlow';
import type { CashTransaction } from '../hooks/useCashFlow';
import { useAuth } from '../hooks/useAuth';
import { useWorkspace } from '../context/WorkspaceContext';
import { isCompanyCode } from '../domain/company';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';

import { Modal } from '../components/ui/Modal';
import { BottomSheet } from '../components/ui/BottomSheet';
import { formatCurrency, formatDate, getMonthRange, getMonthLabel, toLocalDateString } from '../utils/formatters';

// ─── Design tokens (page-scoped — Cash Flow uses green as its primary accent) ─

const GREEN = '#16a34a';
const GREEN_SOFT = '#ecfdf3';
const RED = '#dc2626';
const RED_SOFT = '#fef2f2';

// ─── Constants ────────────────────────────────────────────────────────────────

const IN_CATEGORIES = ['Client Payment', 'Personal Transfer In', 'Other Income'];

const OUT_CATEGORIES = [
  'Vendor Payment',
  'Ads',
  'Printer',
  'Courier',
  'Salary',
  'Rent',
  'Travel',
  'Office Expense',
  'Personal Withdrawal',
  'Tax Payment',
  'Investment',
  'Payment Gateway Fees',
  'Other Expense',
];

const ALL_CATEGORIES = Array.from(
  new Set([...IN_CATEGORIES, ...OUT_CATEGORIES, 'Advance Received', 'Loan Received']),
).sort();

const SUB_BRANDS = ['Ritera Publishing', 'Ratixinfo Tech', 'Personal'];

const PAYMENT_MODES: Array<{ value: CashTransaction['payment_mode']; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'razorpay', label: 'Razorpay' },
];

type SortBy = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

// ─── Local date parsing (avoid UTC-shift bugs — see formatters.ts) ────────────

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

// ─── Chart data point — Date / Money In / Money Out / Running Balance ─────────

interface DayPoint {
  day: number;
  label: string;
  fullLabel: string;
  In: number;
  Out: number;
  Balance: number;
}
// ─── Empty form state factory ─────────────────────────────────────────────────

function defaultForm() {
  return {
    date: toLocalDateString(),
    type: 'in' as CashTransaction['type'],
    category: IN_CATEGORIES[0],
    description: '',
    amount: '',
    razorpay_fee: '',
    payment_mode: 'upi' as CashTransaction['payment_mode'],
    reference: '',
    sub_brand: '',
  };
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function CashFlow() {
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  const company = isCompanyCode(workspace.id) ? workspace.id : 'infinity';

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  const { start, end } = getMonthRange(year, month);
  const {
    transactions,
    loading,
    error: loadError,
    openingBalance,
    createTransactions,
    updateTransactionWithFee,
    getTransactionFee,
    deleteTransaction,
  } = useCashFlow({ start, end, company });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(defaultForm());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const feeRequest = useRef(0);
  const [loadingFee, setLoadingFee] = useState(false);
  const [feeLoadFailed, setFeeLoadFailed] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<CashTransaction | null>(null);

  // ── Filter / sort state ───────────────────────────────────────────────────

  const [filterType, setFilterType] = useState<'all' | 'in' | 'out'>('all');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterMode, setFilterMode] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('date-desc');

  // ── Mobile-only UI state (bottom sheets) ──────────────────────────────────
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [actionTxn, setActionTxn] = useState<CashTransaction | null>(null);
  const mobileFilterCount = [filterCategory !== '', filterMode !== '', sortBy !== 'date-desc'].filter(
    Boolean,
  ).length;

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const ledger = useRef<HTMLElement>(null);
  function focusLedger(type: 'all' | 'in' | 'out', day: number | null = null) {
    resetFilters();
    setSelectedDay(day);
    setFilterType(type);
    requestAnimationFrame(() => {
      ledger.current?.focus({ preventScroll: true });
      ledger.current?.scrollIntoView({ block: 'start' });
    });
  }
  const hasActiveFilters =
    selectedDay !== null ||
    filterType !== 'all' ||
    filterCategory !== '' ||
    filterMode !== '' ||
    searchQuery !== '' ||
    sortBy !== 'date-desc';

  function resetFilters() {
    setSelectedDay(null);
    setFilterType('all');
    setFilterCategory('');
    setFilterMode('');
    setSearchQuery('');
    setSortBy('date-desc');
  }

  // ── Month navigation ─────────────────────────────────────────────────────

  function prevMonth() {
    resetFilters();
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  }

  function nextMonth() {
    const now = new Date();
    if (year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth())) return;
    resetFilters();
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  }

  function jumpToThisMonth() {
    resetFilters();
    setYear(today.getFullYear());
    setMonth(today.getMonth());
  }

  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();

  // ── Summary calculations (always from full month data) ────────────────────

  const totalIn = transactions.filter((t) => t.type === 'in').reduce((s, t) => s + Number(t.amount), 0);
  const totalOut = transactions.filter((t) => t.type === 'out').reduce((s, t) => s + Number(t.amount), 0);
  const netFlow = Math.round((totalIn - totalOut) * 100) / 100;
  const closingBalance = openingBalance + netFlow;

  // ── Daily series: Daily totals and running balance ────────────

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const lastDay = isCurrentMonth ? Math.min(daysInMonth, today.getDate()) : daysInMonth;

  const perDay: Record<number, { in: number; out: number }> = {};
  transactions.forEach((t) => {
    const d = parseLocalDate(t.date).getDate();
    if (!perDay[d]) perDay[d] = { in: 0, out: 0 };
    perDay[d][t.type] += Number(t.amount);
  });

  const series = Array.from({ length: lastDay }, (_, i) => i).reduce<DayPoint[]>((points, i) => {
    const day = i + 1;
    const dIn = perDay[day]?.in ?? 0;
    const dOut = perDay[day]?.out ?? 0;
    const balance = (points.at(-1)?.Balance ?? openingBalance) + dIn - dOut;
    const dateObj = new Date(year, month, day);
    points.push({
      day,
      label: format(dateObj, 'd MMM'),
      fullLabel: format(dateObj, 'd MMM yyyy'),
      In: dIn,
      Out: dOut,
      Balance: balance,
    });
    return points;
  }, []);
  const lowest = series.reduce((a, b) => (a.Balance <= b.Balance ? a : b));
  const highest = series.reduce((a, b) => (a.Balance >= b.Balance ? a : b));
  // The query returns newest first. Preserve the ledger balance when filtering or sorting.
  const balances = new Map<string, number>();
  let running = openingBalance;
  for (const t of [...transactions].reverse()) {
    running += t.type === 'in' ? Number(t.amount) : -Number(t.amount);
    balances.set(t.id, running);
  }
  const lastPointIndex = series.length - 1;

  // ── Top transactions ────────────────────────────────────────────────────

  const topInflow = transactions
    .filter((t) => t.type === 'in')
    .reduce<CashTransaction | null>((max, t) => (!max || t.amount > max.amount ? t : max), null);
  const topOutflow = transactions
    .filter((t) => t.type === 'out')
    .reduce<CashTransaction | null>((max, t) => (!max || t.amount > max.amount ? t : max), null);

  // ── Filtered + sorted transactions ────────────────────────────────────────

  let filteredTransactions = selectedDay
    ? transactions.filter((t) => parseLocalDate(t.date).getDate() === selectedDay)
    : [...transactions];
  if (filterType !== 'all') filteredTransactions = filteredTransactions.filter((t) => t.type === filterType);
  if (filterCategory) filteredTransactions = filteredTransactions.filter((t) => t.category === filterCategory);
  if (filterMode) filteredTransactions = filteredTransactions.filter((t) => t.payment_mode === filterMode);
  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    filteredTransactions = filteredTransactions.filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.reference ?? '').toLowerCase().includes(q),
    );
  }

  filteredTransactions.sort((a, b) => {
    switch (sortBy) {
      case 'date-asc':
        return a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at);
      case 'date-desc':
        return b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at);
      case 'amount-asc':
        return a.amount - b.amount;
      case 'amount-desc':
        return b.amount - a.amount;
    }
  });

  // ── CSV Export (filtered data) ────────────────────────────────────────────

  function exportCSV() {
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
    const rows = filteredTransactions.map((t) => [
      t.date,
      t.type,
      t.category,
      t.description,
      t.payment_mode,
      t.amount,
      t.reference ?? '',
      t.sub_brand ?? '',
    ]);
    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cash_flow_${getMonthLabel(year, month).replace(' ', '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Form helpers ──────────────────────────────────────────────────────────

  function handleTypeChange(type: CashTransaction['type']) {
    setForm((f) => ({
      ...f,
      type,
      category: type === 'in' ? IN_CATEGORIES[0] : OUT_CATEGORIES[0],
    }));
  }

  async function openEdit(t: CashTransaction) {
    const request = ++feeRequest.current;
    setForm({
      date: t.date,
      type: t.type,
      category: t.category,
      description: t.description,
      amount: String(t.amount),
      razorpay_fee: '',
      payment_mode: t.payment_mode,
      reference: t.reference ?? '',
      sub_brand: t.sub_brand ?? '',
    });
    setEditingTransaction(t);
    setFormError('');
    setShowForm(true);
    setFeeLoadFailed(false);
    setLoadingFee(true);
    try {
      const fee = await getTransactionFee(t);
      if (request !== feeRequest.current) return;
      setForm((current) => ({ ...current, razorpay_fee: fee ? String(fee.amount) : '' }));
    } catch (error) {
      if (request !== feeRequest.current) return;
      setFeeLoadFailed(true);
      setFormError(error instanceof Error ? error.message : 'Could not load the Razorpay fee.');
    } finally {
      if (request === feeRequest.current) setLoadingFee(false);
    }
  }

  function closeModal() {
    feeRequest.current++;
    setLoadingFee(false);
    setShowForm(false);
    setFormError('');
    setEditingTransaction(null);
  }

  function openAddForm() {
    feeRequest.current++;
    setLoadingFee(false);
    setForm(defaultForm());
    setFeeLoadFailed(false);
    setEditingTransaction(null);
    setFormError('');
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || loadingFee || feeLoadFailed) return;
    setFormError('');
    if (!form.description.trim()) {
      setFormError('Description is required.');
      return;
    }
    const amount = parseFloat(form.amount as string);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Enter a valid amount greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingTransaction) {
        await updateTransactionWithFee(
          editingTransaction,
          {
            date: form.date,
            type: form.type,
            category: form.category,
            description: form.description.trim(),
            amount,
            payment_mode: form.payment_mode,
            reference: form.reference.trim() || null,
            sub_brand: form.sub_brand || null,
            company,
            created_by: editingTransaction.created_by,
          },
          form.razorpay_fee,
        );
      } else {
        await createTransactions(
          cashEntriesWithRazorpayFee(
            {
              date: form.date,
              type: form.type,
              category: form.category,
              description: form.description.trim(),
              amount,
              payment_mode: form.payment_mode,
              reference: form.reference.trim() || null,
              sub_brand: form.sub_brand || null,
              company,
              created_by: user?.id ?? '',
            },
            form.razorpay_fee,
          ),
        );
      }
      closeModal();
      setForm(defaultForm());
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleDelete(id: string) {
    if (!window.confirm('Delete this transaction?')) return;
    deleteTransaction(id).catch(() => {});
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div>
      <div className="cash-ledger">
        <TopBar
          hideHelpAndNotifications
          title="Cash Flow"
          subtitle="Monthly ledger"
          actions={
            <div className="cl-actions">
              <div className="cl-month">
                <button aria-label="Previous month" onClick={prevMonth}>
                  <ChevronLeft size={17} />
                </button>
                <b>{getMonthLabel(year, month)}</b>
                <button aria-label="Next month" onClick={nextMonth} disabled={isCurrentMonth}>
                  <ChevronRight size={17} />
                </button>
              </div>
              {!isCurrentMonth && (
                <button className="cl-today" onClick={jumpToThisMonth}>
                  This month
                </button>
              )}
              <button className="cl-add" onClick={openAddForm} aria-label="Add Transaction">
                <Plus size={17} />
                <span>Add Transaction</span>
              </button>
            </div>
          }
        />
        <div className="cl-content">
          {loadError ? (
            <div role="alert">
              Cash flow could not be refreshed.{' '}
              <button className="underline" onClick={() => window.location.reload()}>
                Reload
              </button>
            </div>
          ) : loading ? (
            <div role="status" className="space-y-4 animate-pulse">
              <span className="sr-only">Loading cash flow</span>
              <div className="h-28 rounded-2xl bg-slate-100" />
              <div className="h-72 rounded-2xl bg-slate-100" />
            </div>
          ) : (
            <>
              <section className="cl-summary" aria-label="Monthly totals">
                <div>
                  <span>
                    <Wallet size={16} />
                    Closing balance
                  </span>
                  <strong>{formatCurrency(closingBalance)}</strong>
                  <small>Opening {formatCurrency(openingBalance)}</small>
                </div>
                {(
                  [
                    ['in', 'Money in', totalIn, ArrowDownRight],
                    ['out', 'Money out', totalOut, ArrowUpRight],
                  ] as const
                ).map(([type, label, value, Icon]) => {
                  const count = transactions.filter((t) => t.type === type).length;
                  return (
                    <button key={type} disabled={!count} onClick={() => focusLedger(type)}>
                      <span>
                        <Icon size={17} color={type === 'in' ? GREEN : RED} />
                        {label}
                        <ChevronRight className="ml-auto" size={14} />
                      </span>
                      <strong>{formatCurrency(value)}</strong>
                      <small>
                        {count} {count === 1 ? 'transaction' : 'transactions'}
                      </small>
                    </button>
                  );
                })}
                <div>
                  <span>Net cash flow</span>
                  <strong>
                    {netFlow > 0 ? '+' : ''}
                    {formatCurrency(netFlow)}
                  </strong>
                  <small>
                    {netFlow === 0 ? 'No net change' : netFlow > 0 ? 'Cash increased' : 'Cash decreased'}
                  </small>
                </div>
              </section>
              {transactions.length > 0 && (
                <div className="cl-grid">
                  <section className="cl-box">
                    <div className="cl-heading">
                      <h2>Cash Movement</h2>
                      <span className="cl-caption">
                        <i />
                        Day-end balance
                      </span>
                    </div>
                    <div className="cl-chart">
                      <ChartContainer>
                        <AreaChart
                          data={series}
                          onClick={(state) => {
                            const point = series[Number(state.activeTooltipIndex)];
                            if (point) focusLedger('all', point.day);
                          }}
                          margin={{ top: 24, right: 12, left: 0, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="balanceGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={GREEN} stopOpacity={0.24} />
                              <stop offset="95%" stopColor={GREEN} stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            tickLine={false}
                            axisLine={false}
                            minTickGap={24}
                          />
                          <YAxis
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) =>
                              new Intl.NumberFormat('en-IN', {
                                style: 'currency',
                                currency: 'INR',
                                notation: 'compact',
                                maximumFractionDigits: 1,
                              }).format(v)
                            }
                            width={54}
                          />
                          <Tooltip
                            contentStyle={{
                              background: '#fff',
                              border: '1px solid #f3f4f6',
                              borderRadius: 12,
                              fontSize: 12,
                              boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                            }}
                            content={({ active, payload }) => {
                              const p = payload?.[0]?.payload as DayPoint | undefined;
                              return active && p ? (
                                <div className="cl-tip">
                                  <b>{p.fullLabel}</b>
                                  <span>In {formatCurrency(p.In)}</span>
                                  <span>Out {formatCurrency(p.Out)}</span>
                                  <b>Balance {formatCurrency(p.Balance)}</b>
                                  <small>Select to see transactions</small>
                                </div>
                              ) : null;
                            }}
                          />
                          <Area
                            type="monotone"
                            isAnimationActive={false}
                            dot={series.length === 1}
                            dataKey="Balance"
                            stroke={GREEN}
                            strokeWidth={2.5}
                            fill="url(#balanceGradient)"
                            label={(props: { x?: number | string; y?: number | string; index?: number }) => {
                              if (props.index !== lastPointIndex || props.x === undefined || props.y === undefined)
                                return <g />;
                              const bal = series[lastPointIndex].Balance;
                              const text = `${bal < 0 ? '−' : ''}${formatCurrency(Math.abs(bal))}`;
                              return (
                                <text
                                  x={Number(props.x)}
                                  y={Number(props.y) - 14}
                                  textAnchor="end"
                                  fontSize={11}
                                  fontWeight={700}
                                  fill={GREEN}
                                  style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 4 }}
                                >
                                  {text}
                                </text>
                              );
                            }}
                          />
                        </AreaChart>
                      </ChartContainer>
                    </div>
                    <div className="cl-range">
                      {(
                        [
                          ['Low', lowest],
                          ['High', highest],
                        ] as const
                      ).map(([name, p]) => (
                        <button key={name} onClick={() => focusLedger('all', p.day)}>
                          {name} · {p.label}
                          <b>{formatCurrency(p.Balance)}</b>
                        </button>
                      ))}
                    </div>
                  </section>
                  <section className="cl-box cl-peaks">
                    <div className="cl-heading">
                      <h2>Largest transactions</h2>
                    </div>
                    {[topInflow, topOutflow].map((t, i) =>
                      t ? (
                        <button key={t.id} onClick={() => setActionTxn(t)} className={i ? 'cl-out' : 'cl-in'}>
                          <span>
                            {i ? <ArrowUp size={16} /> : <ArrowDown size={16} />}Largest {i ? 'outflow' : 'inflow'}
                            <ChevronRight className="ml-auto" size={15} />
                          </span>
                          <strong>{formatCurrency(t.amount)}</strong>
                          <small>
                            <b>{t.description}</b>
                            {format(parseLocalDate(t.date), 'd MMM')}
                          </small>
                        </button>
                      ) : (
                        <p key={i} className="text-sm text-slate-500">
                          No {i ? 'outflows' : 'inflows'} this month.
                        </p>
                      ),
                    )}
                    <Link to="/cash-flow-analysis">
                      Cash Flow Analysis <ArrowUpRight size={16} />
                    </Link>
                  </section>
                </div>
              )}
              <section className="cl-box cl-list" ref={ledger} tabIndex={-1}>
                <div className="cl-heading">
                  <h2>
                    Transactions{' '}
                    <small>
                      {filteredTransactions.length}
                      {filteredTransactions.length !== transactions.length ? ' of ' + transactions.length : ''}
                    </small>
                  </h2>
                  <button className="cl-export" onClick={exportCSV} disabled={!filteredTransactions.length}>
                    <Download size={15} />
                    Export CSV
                  </button>
                </div>
                <div className="cl-tools">
                  <div className="cl-tabs">
                    {(['all', 'in', 'out'] as const).map((v) => (
                      <button key={v} aria-pressed={filterType === v} onClick={() => setFilterType(v)}>
                        {v === 'all' ? 'All' : v === 'in' ? 'Inflow' : 'Outflow'}
                      </button>
                    ))}
                  </div>
                  <label>
                    <Search size={16} />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      aria-label="Search transactions"
                      placeholder="Search transactions…"
                    />
                  </label>
                  <button className="cl-filter" onClick={() => setShowMobileFilters(true)}>
                    <SlidersHorizontal size={15} /> Filters {mobileFilterCount || ''}
                  </button>
                  <select
                    aria-label="Category"
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-green-100 shadow-sm"
                  >
                    <option value="">All Categories</option>
                    {[...new Set([...ALL_CATEGORIES, ...transactions.map((t) => t.category)])].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Payment mode"
                    value={filterMode}
                    onChange={(e) => setFilterMode(e.target.value)}
                    className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-green-100 shadow-sm"
                  >
                    <option value="">All Modes</option>
                    {PAYMENT_MODES.map((pm) => (
                      <option key={pm.value} value={pm.value}>
                        {pm.label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Sort"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortBy)}
                    className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-green-100 shadow-sm"
                  >
                    <option value="date-desc">Date: Newest First</option>
                    <option value="date-asc">Date: Oldest First</option>
                    <option value="amount-desc">Amount: Highest First</option>
                    <option value="amount-asc">Amount: Lowest First</option>
                  </select>
                </div>
                {hasActiveFilters && (
                  <div className="cl-filtered" aria-live="polite">
                    {selectedDay && (
                      <button onClick={() => setSelectedDay(null)}>
                        {series[selectedDay - 1]?.fullLabel}
                        <X size={13} />
                      </button>
                    )}
                    {filteredTransactions.length !== transactions.length && (
                      <span>
                        Filtered net{' '}
                        <b>
                          {formatCurrency(
                            filteredTransactions.reduce((s, t) => s + (t.type === 'in' ? Number(t.amount) : -t.amount), 0),
                          )}
                        </b>
                      </span>
                    )}
                    <button onClick={resetFilters}>
                      Clear filters <X size={13} />
                    </button>
                  </div>
                )}
                {filteredTransactions.length ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Transaction</th>
                        <th>Category</th>
                        <th>Mode</th>
                        <th>Amount</th>
                        <th title="Balance after each transaction in chronological order">Balance</th>
                        <th aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTransactions.map((t) => (
                        <tr key={t.id}>
                          <td>{format(parseLocalDate(t.date), 'dd MMM')}</td>
                          <td>
                            <button className="cl-detail" onClick={() => setActionTxn(t)}>
                              <span style={{ background: t.type === 'in' ? GREEN_SOFT : RED_SOFT }}>
                                {t.type === 'in' ? (
                                  <ArrowDown size={15} color={GREEN} />
                                ) : (
                                  <ArrowUp size={15} color={RED} />
                                )}
                              </span>
                              <span>
                                {t.description}
                                <small>
                                  {format(parseLocalDate(t.date), 'dd MMM')} · {t.category} ·{' '}
                                  {t.payment_mode.toUpperCase()}
                                </small>
                              </span>
                            </button>
                          </td>
                          <td>{t.category}</td>
                          <td>{t.payment_mode.toUpperCase()}</td>
                          <td style={{ color: t.type === 'in' ? '#087856' : '#bf4646' }}>
                            {t.type === 'in' ? '+' : '−'}
                            {formatCurrency(t.amount)}
                            <small>Bal. {formatCurrency(balances.get(t.id)!)}</small>
                          </td>
                          <td>{formatCurrency(balances.get(t.id)!)}</td>
                          <td>
                            <div className="flex">
                              <button title="Edit transaction" onClick={() => openEdit(t)}>
                                <Pencil size={15} />
                              </button>
                              <button title="Delete transaction" onClick={() => handleDelete(t.id)}>
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="text-center py-12 text-sm text-slate-500">
                    {transactions.length ? (
                      'No transactions match these filters.'
                    ) : (
                      <>
                        No transactions in {getMonthLabel(year, month)}.{' '}
                        <button className="underline" onClick={openAddForm}>
                          Add transaction
                        </button>
                      </>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
      {/* Add / Edit Transaction Modal */}
      <Modal
        isOpen={showForm}
        onClose={closeModal}
        title={editingTransaction ? 'Edit Transaction' : 'Add Transaction'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Date */}
          <Input
            label="Date"
            type="date"
            required
            value={form.date}
            max={toLocalDateString(today)}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
          />

          {/* Type selector */}
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-gray-700">Type</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleTypeChange('in')}
                className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border transition-colors ${
                  form.type === 'in'
                    ? 'bg-green-600 border-green-600 text-white'
                    : 'bg-white border-gray-300 text-gray-600 hover:bg-green-50 hover:border-green-400'
                }`}
              >
                Money IN
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('out')}
                className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border transition-colors ${
                  form.type === 'out'
                    ? 'bg-red-600 border-red-600 text-white'
                    : 'bg-white border-gray-300 text-gray-600 hover:bg-red-50 hover:border-red-400'
                }`}
              >
                Money OUT
              </button>
            </div>
          </div>

          {/* Category */}
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">
              Category <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
            >
              {editingTransaction &&
                form.type === editingTransaction.type &&
                !(form.type === 'in' ? IN_CATEGORIES : OUT_CATEGORIES).includes(form.category) && (
                  <option value={form.category}>{form.category} (existing)</option>
                )}
              {(form.type === 'in' ? IN_CATEGORIES : OUT_CATEGORIES).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Description */}
          <Input
            label="Description"
            type="text"
            required
            placeholder="Brief description of transaction"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />

          {/* Amount */}
          <Input
            label="Amount (₹)"
            type="number"
            required
            min={0.01}
            step={0.01}
            placeholder="0.00"
            value={form.amount}
            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
          />

          {/* Payment Mode */}
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-gray-700">Payment Mode</span>
            <div className="flex gap-2 flex-wrap">
              {PAYMENT_MODES.map((pm) => (
                <button
                  key={pm.value}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, payment_mode: pm.value }))}
                  className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                    form.payment_mode === pm.value
                      ? 'text-white'
                      : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50 hover:border-gray-400'
                  }`}
                  style={form.payment_mode === pm.value ? { background: GREEN, borderColor: GREEN } : undefined}
                >
                  {pm.label}
                </button>
              ))}
            </div>
          </div>

          {form.type === 'in' && form.payment_mode === 'razorpay' && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-3 space-y-2">
              <Input
                label="Razorpay fee (₹, optional)"
                disabled={loadingFee || feeLoadFailed}
                type="number"
                min={0}
                max={Number(form.amount) || undefined}
                step={0.01}
                placeholder="0.00"
                value={form.razorpay_fee}
                onChange={(e) => setForm((f) => ({ ...f, razorpay_fee: e.target.value }))}
              />
              <p className="text-xs text-gray-600">
                Enter the full payment amount above, before fees. A fee creates a separate Money OUT transaction on
                the same date.
              </p>
              {Number(form.razorpay_fee) > 0 && Number(form.amount) >= Number(form.razorpay_fee) && (
                <p className="text-sm font-semibold text-green-800">
                  Money IN {formatCurrency(Number(form.amount))} − Fee {formatCurrency(Number(form.razorpay_fee))}{' '}
                  = Net {formatCurrency(Number(form.amount) - Number(form.razorpay_fee))}
                </p>
              )}
            </div>
          )}

          {/* Reference */}
          <Input
            label="Reference (optional)"
            type="text"
            placeholder="Cheque no, UPI ID, etc."
            value={form.reference}
            onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))}
          />

          {/* Sub-brand */}
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Sub-brand (optional)</label>
            <select
              value={form.sub_brand}
              onChange={(e) => setForm((f) => ({ ...f, sub_brand: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
            >
              <option value="">— None —</option>
              {SUB_BRANDS.map((sb) => (
                <option key={sb} value={sb}>
                  {sb}
                </option>
              ))}
            </select>
          </div>

          {/* Error */}
          {formError && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}

          {/* Submit */}
          <Button
            type="submit"
            className="w-full"
            loading={submitting || loadingFee}
            disabled={feeLoadFailed}
            style={{ background: GREEN }}
          >
            {editingTransaction
              ? 'Update Transaction'
              : form.type === 'in' && form.payment_mode === 'razorpay' && Number(form.razorpay_fee) > 0
                ? 'Add Payment & Fee'
                : 'Add Transaction'}
          </Button>
        </form>
      </Modal>

      {/* Mobile filters bottom sheet */}
      <BottomSheet open={showMobileFilters} onClose={() => setShowMobileFilters(false)} title="Filters">
        <div className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-gray-700">Category</label>
            <select
              aria-label="Category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-green-100"
            >
              <option value="">All Categories</option>
              {[...new Set([...ALL_CATEGORIES, ...transactions.map((t) => t.category)])].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-gray-700">Payment Mode</label>
            <select
              aria-label="Payment mode"
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value)}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-green-100"
            >
              <option value="">All Modes</option>
              {PAYMENT_MODES.map((pm) => (
                <option key={pm.value} value={pm.value}>
                  {pm.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-gray-700">Sort</label>
            <select
              aria-label="Sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-green-100"
            >
              <option value="date-desc">Date: Newest First</option>
              <option value="date-asc">Date: Oldest First</option>
              <option value="amount-desc">Amount: Highest First</option>
              <option value="amount-asc">Amount: Lowest First</option>
            </select>
          </div>
          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="flex items-center gap-1 text-xs font-medium"
              style={{ color: GREEN }}
            >
              <X size={12} /> Reset all filters
            </button>
          )}
          <Button onClick={() => setShowMobileFilters(false)} className="w-full" style={{ background: GREEN }}>
            Apply Filters
          </Button>
        </div>
      </BottomSheet>

      {/* Transaction details / actions bottom sheet */}
      <BottomSheet open={!!actionTxn} onClose={() => setActionTxn(null)} title="Transaction Details">
        {actionTxn && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span
                className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
                style={{ background: actionTxn.type === 'in' ? GREEN_SOFT : RED_SOFT }}
              >
                {actionTxn.type === 'in' ? (
                  <ArrowDown size={18} style={{ color: GREEN }} />
                ) : (
                  <ArrowUp size={18} style={{ color: RED }} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900 break-words">{actionTxn.description}</p>
                <p className="text-xs text-gray-400">{actionTxn.category}</p>
              </div>
            </div>
            <div className="rounded-xl bg-gray-50 divide-y divide-gray-100">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-xs text-gray-500">Amount</span>
                <span className="text-sm font-bold" style={{ color: actionTxn.type === 'in' ? GREEN : RED }}>
                  {actionTxn.type === 'out' && '−'}
                  {formatCurrency(actionTxn.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-xs text-gray-500">Date</span>
                <span className="text-sm font-semibold text-gray-700">{formatDate(actionTxn.date)}</span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-xs text-gray-500">Payment Mode</span>
                <span className="text-sm font-semibold text-gray-700">{actionTxn.payment_mode.toUpperCase()}</span>
              </div>
              {actionTxn.reference && (
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-xs text-gray-500">Reference</span>
                  <span className="text-sm font-semibold text-gray-700">{actionTxn.reference}</span>
                </div>
              )}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  const t = actionTxn;
                  setActionTxn(null);
                  openEdit(t);
                }}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold border border-gray-200 text-gray-700 active:bg-gray-50 transition-colors"
              >
                <Pencil size={15} /> Edit
              </button>
              <button
                onClick={() => {
                  const id = actionTxn.id;
                  setActionTxn(null);
                  handleDelete(id);
                }}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-white active:opacity-90 transition-opacity"
                style={{ background: RED }}
              >
                <Trash2 size={15} /> Delete
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
