import { MonthlyTrend } from '../components/ui/MonthlyTrend';
import './PaymentReceipts.css';
import { MonthNavigator } from '../components/ui/MonthNavigator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Download, Edit, Trash2, Loader2, ReceiptText, Search, X } from 'lucide-react';
import { usePDFDownload } from '../hooks/usePDFDownload';
import { useReceipts } from '../hooks/useReceipts';
import type { PaymentReceipt } from '../hooks/useReceipts';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { formatCurrency, formatDate, getMonthRange } from '../utils/formatters';

const colors: Record<string, string> = {
  razorpay: '#5678bc',
  upi: '#11826b',
  bank: '#c38b45',
  cash: '#8e72bb',
  card: '#368ca6',
  cheque: '#bb687e',
};
function color(mode: string) {
  return colors[mode] ?? '#64748b';
}
function modeLabel(mode: string) {
  return mode === 'upi' ? 'UPI' : mode.charAt(0).toUpperCase() + mode.slice(1);
}
function client(r: PaymentReceipt) {
  return r.client?.name || r.client_name_override || '—';
}
function DetailRow({ label, value, valueClassName }: { label: string; value: string; valueClassName?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <span className="text-xs text-gray-500 shrink-0">{label}</span>
      <span
        className={`text-sm font-semibold text-gray-700 text-right break-words min-w-0 ${valueClassName ?? ''}`}
      >
        {value}
      </span>
    </div>
  );
}

export function PaymentReceipts() {
  const navigate = useNavigate();
  const { downloadPDF, loading: pdfLoading } = usePDFDownload();
  const today = new Date();

  const [filterYear, setFilterYear] = useState(today.getFullYear());
  const [filterMonth, setFilterMonth] = useState(today.getMonth());
  const [filterBrand, setFilterBrand] = useState('');

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState('Payment entered incorrectly');

  const [searchQuery, setSearchQuery] = useState('');
  const [actionReceipt, setActionReceipt] = useState<PaymentReceipt | null>(null);

  const { start, end } = getMonthRange(filterYear, filterMonth);
  const { receipts, loading, error, refetch, deleteReceipt } = useReceipts({
    start,
    end,
    sub_brand: filterBrand || undefined,
  });

  async function handleDownloadPDF(receipt: PaymentReceipt) {
    await downloadPDF(async () => {
      const { default: ReceiptPDF } = await import('../components/receipt/ReceiptPDF');
      return {
        document: (
          <ReceiptPDF
            receipt={receipt}
            client={(receipt.client as import('../types').Client) ?? null}
            template="modern"
          />
        ),
        fallback: (
          <ReceiptPDF
            receipt={receipt}
            client={(receipt.client as import('../types').Client) ?? null}
            template="legacy"
          />
        ),
      };
    }, `Receipt-${receipt.receipt_number}.pdf`);
  }
  const [method, setMethod] = useState('');
  const [order, setOrder] = useState('new');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const active = receipts.filter((r) => !r.is_void);
  const total = active.reduce((s, r) => s + Number(r.amount_received), 0);
  const counts = new Map<string, number>();
  for (const r of active) counts.set(r.payment_mode, (counts.get(r.payment_mode) ?? 0) + 1);
  const modes = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const query = searchQuery.trim().toLowerCase();
  const filtered = receipts.filter(
    (r) =>
      (!method || method === r.payment_mode) &&
      (!query ||
        [
          r.receipt_number,
          client(r),
          r.payment_reference,
          r.towards,
          r.sub_brand,
          modeLabel(r.payment_mode),
          String(r.amount_received),
          formatCurrency(r.amount_received),
          formatDate(r.date),
        ].some((v) => v?.toLowerCase().includes(query))),
  );
  if (order === 'old') filtered.reverse();
  if (order === 'high' || order === 'low')
    filtered.sort((a, b) => (a.amount_received - b.amount_received) * (order === 'high' ? -1 : 1));
  const selected = receipts.find((r) => r.id === confirmDelete);
  function clear() {
    setSearchQuery('');
    setMethod('');
    setFilterBrand('');
    setOrder('new');
  }
  function closeConfirm() {
    if (!busy) {
      setConfirmDelete(null);
      setActionError('');
      setVoidReason('Payment entered incorrectly');
    }
  }
  async function handleDelete() {
    if (!selected || busy || selected.is_void) return;
    setBusy(true);
    setActionError('');
    try {
      await deleteReceipt(selected.id, selected.reconciliation_managed ? voidReason.trim() : undefined);
      setConfirmDelete(null);
      setVoidReason('Payment entered incorrectly');
    } catch {
      setActionError('Could not update this receipt. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="receipts-page">
        <TopBar
          title="Payment Receipts"
          hideHelpAndNotifications
          actions={
            <div className="rp-actions">
              <MonthNavigator
                year={filterYear}
                month={filterMonth}
                onChange={(y, m) => {
                  setFilterYear(y);
                  setFilterMonth(m);
                  setMethod('');
                }}
              />
              <button className="rp-new" onClick={() => navigate('/receipts/new')} aria-label="New Receipt">
                <Plus size={16} />
                New Receipt
              </button>
            </div>
          }
        />
        <div className="rp-body">
          {loading ? (
            <div className="h-24 rounded-xl bg-gray-100 animate-pulse" role="status">
              <span className="sr-only">Loading receipts</span>
            </div>
          ) : error ? (
            <div role="alert">
              Unable to load receipts.{' '}
              <button className="underline" onClick={() => void refetch()}>
                Try again
              </button>
            </div>
          ) : (
            <section className="rp-summary" aria-label="Monthly collection summary">
              <div className="rp-collected">
                <div>
                  <span>Amount collected</span>
                  <strong>{formatCurrency(total)}</strong>
                </div>
                <MonthlyTrend
                  label="Cumulative collections this month"
                  entries={active.map((r) => ({ date: r.date, amount: Number(r.amount_received) }))}
                  days={
                    filterYear === today.getFullYear() && filterMonth === today.getMonth()
                      ? Math.max(today.getDate(), Number(active[0]?.date.slice(8, 10) || 0))
                      : new Date(filterYear, filterMonth + 1, 0).getDate()
                  }
                />
              </div>
              <div>
                <span>Active receipts</span>
                <strong>{active.length}</strong>
                {active.length !== receipts.length && <small>{receipts.length - active.length} voided</small>}
              </div>
              <div className="rp-mix">
                <span>Payment methods by receipt count</span>
                {modes.length ? (
                  <>
                    <div className="rp-track">
                      {modes.map(([name, count]) => (
                        <i key={name} style={{ background: color(name), flex: count }} />
                      ))}
                    </div>
                    <div className="rp-key">
                      {modes.map(([name, count]) => (
                        <button
                          key={name}
                          aria-pressed={method === name}
                          onClick={() => setMethod(method === name ? '' : name)}
                        >
                          <i style={{ background: color(name) }} />
                          {modeLabel(name)} <b>{count}</b>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <small>No active receipts</small>
                )}
              </div>
            </section>
          )}
          <section className="rp-list">
            <div className="rp-tools">
              <label>
                <Search size={16} />
                <input
                  type="search"
                  aria-label="Search receipts"
                  placeholder="Search client, receipt no., reference…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </label>
              <select
                aria-label="Sub-brand"
                value={filterBrand}
                onChange={(e) => {
                  setFilterBrand(e.target.value);
                  setMethod('');
                }}
              >
                <option value="">All brands</option>
                <option>Ritera Publishing</option>
                <option>Ratixinfo Tech</option>
              </select>
              <select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="">All methods</option>
                {Object.keys(colors).map((m) => (
                  <option key={m} value={m}>
                    {modeLabel(m)}
                  </option>
                ))}
              </select>
              <select aria-label="Sort receipts" value={order} onChange={(e) => setOrder(e.target.value)}>
                <option value="new">Newest first</option>
                <option value="old">Oldest first</option>
                <option value="high">Highest ₹</option>
                <option value="low">Lowest ₹</option>
              </select>
            </div>
            {!loading && !error && (query || filterBrand || method) && (
              <div className="rp-results">
                <span aria-live="polite">
                  {filtered.length} of {receipts.length} ·{' '}
                  {formatCurrency(filtered.reduce((n, r) => (r.is_void ? n : n + Number(r.amount_received)), 0))}{' '}
                  collected
                </span>
                <button onClick={clear}>
                  Reset <X size={13} />
                </button>
              </div>
            )}
            {loading ? (
              <div className="h-60 animate-pulse bg-slate-50" />
            ) : error ? null : !filtered.length ? (
              <div className="rp-empty">
                <ReceiptText size={24} />
                {query || method || filterBrand
                  ? 'No receipts match these filters.'
                  : 'No receipts for this month.'}
                {!query && !method && !filterBrand && (
                  <button onClick={() => navigate('/receipts/new')}>Create a receipt</button>
                )}
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Receipt no.</th>
                    <th>Date</th>
                    <th>Client</th>
                    <th>Towards</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <button className="rp-open" onClick={() => setActionReceipt(r)}>
                          <span className="rp-mobile">{client(r)}</span>
                          <span>{r.receipt_number}</span>
                          {r.is_void && <em>Voided</em>}
                          <small className="rp-mobile">
                            {formatDate(r.date)} · {r.towards || r.sub_brand}
                          </small>
                        </button>
                      </td>
                      <td>{formatDate(r.date)}</td>
                      <td>
                        <b>{client(r)}</b>
                        <small>{r.sub_brand}</small>
                      </td>
                      <td>{r.towards || '—'}</td>
                      <td>{modeLabel(r.payment_mode)}</td>
                      <td>
                        <strong className={r.is_void ? 'line-through text-gray-500' : ''}>
                          {formatCurrency(r.amount_received)}
                        </strong>
                        <small className="rp-mobile">{modeLabel(r.payment_mode)}</small>
                      </td>
                      <td>
                        <div className="rp-row-actions">
                          <button title="Download PDF" disabled={pdfLoading} onClick={() => handleDownloadPDF(r)}>
                            <Download size={16} />
                          </button>
                          <button
                            title={r.reconciliation_managed ? 'Reconciled payment locked' : 'Edit receipt'}
                            disabled={Boolean(r.reconciliation_managed || r.is_void)}
                            onClick={() => navigate('/receipts/' + r.id + '/edit')}
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            title={r.reconciliation_managed ? 'Void payment' : 'Delete receipt'}
                            disabled={Boolean(r.is_void)}
                            onClick={() => setConfirmDelete(r.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
      {selected && (
        <Modal
          isOpen
          onClose={closeConfirm}
          title={selected.reconciliation_managed ? 'Void payment' : 'Delete receipt'}
        >
          <p className="font-medium text-sm mb-3">
            {selected.receipt_number} · {client(selected)} · {formatCurrency(selected.amount_received)}
          </p>
          <p className="text-sm text-gray-600 mb-5">
            {selected.reconciliation_managed
              ? 'This receipt will remain in the payment history and will be excluded from collected totals.'
              : 'This permanently deletes the standalone receipt. This cannot be undone.'}
          </p>
          {selected.reconciliation_managed && (
            <label className="block text-sm mb-5">
              Reason for voiding
              <input
                className="block mt-2 w-full rounded-lg border border-gray-200 p-2"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
              />
            </label>
          )}
          {actionError && (
            <p role="alert" className="text-red-700 text-sm">
              {actionError}
            </p>
          )}
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" disabled={busy} onClick={closeConfirm}>
              Cancel
            </Button>
            <Button
              loading={busy}
              disabled={Boolean(selected.reconciliation_managed && !voidReason.trim())}
              className="!bg-red-600"
              onClick={handleDelete}
            >
              {selected.reconciliation_managed ? 'Void payment' : 'Delete'}
            </Button>
          </div>
        </Modal>
      )}
      <Modal isOpen={!!actionReceipt} onClose={() => setActionReceipt(null)} title="Payment Receipt">
        {actionReceipt &&
          (() => {
            const r = actionReceipt;
            const clientName = r.client?.name || r.client_name_override || '—';
            return (
              <div className="space-y-4">
                <p className="font-mono text-sm font-bold text-blue-700">{r.receipt_number}</p>
                <div className="rounded-xl bg-gray-50 divide-y divide-gray-100">
                  <DetailRow label="Client" value={clientName} />
                  <DetailRow label="Date" value={formatDate(r.date)} />
                  <DetailRow
                    label="Amount"
                    value={formatCurrency(r.amount_received)}
                    valueClassName={r.is_void ? 'line-through' : 'text-green-700 font-bold'}
                  />
                  <DetailRow label="Payment Mode" value={modeLabel(r.payment_mode)} />
                  <DetailRow label="Towards" value={r.towards || '—'} />
                  {r.payment_reference && <DetailRow label="Reference" value={r.payment_reference} />}
                  {r.is_void && <DetailRow label="Voided" value={r.void_reason || 'Excluded from collections'} />}
                  <DetailRow label="Sub-brand" value={r.sub_brand} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => handleDownloadPDF(r)}
                    disabled={pdfLoading}
                    className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold border border-gray-200 text-gray-700 active:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {pdfLoading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Download
                  </button>
                  <button
                    onClick={() => {
                      setActionReceipt(null);
                      navigate(`/receipts/${r.id}/edit`);
                    }}
                    disabled={Boolean(r.reconciliation_managed || r.is_void)}
                    className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold border border-gray-200 text-gray-700 active:bg-gray-50 transition-colors disabled:opacity-40"
                  >
                    <Edit size={15} /> {r.reconciliation_managed ? 'Locked' : 'Edit'}
                  </button>
                  <button
                    onClick={() => {
                      setActionReceipt(null);
                      setConfirmDelete(r.id);
                    }}
                    disabled={Boolean(r.is_void)}
                    className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-white bg-red-600 active:opacity-90 transition-opacity disabled:opacity-40"
                  >
                    <Trash2 size={15} /> {r.reconciliation_managed ? 'Void' : 'Delete'}
                  </button>
                </div>
              </div>
            );
          })()}
      </Modal>
    </div>
  );
}
