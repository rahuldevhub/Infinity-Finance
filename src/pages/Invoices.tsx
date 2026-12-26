import { MonthNavigator } from '../components/ui/MonthNavigator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Download, CheckCircle, Trash2, BadgeCheck, Pencil, Search, FileText, X } from 'lucide-react';
import { usePDFDownload } from '../hooks/usePDFDownload';
import { useInvoices } from '../hooks/useInvoices';
import { useBusinessSettings } from '../hooks/useBusinessSettings';
import type { Invoice } from '../types';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { MonthlyTrend } from '../components/ui/MonthlyTrend';
import './PaymentReceipts.css';
import './Invoices.css';
import { Modal } from '../components/ui/Modal';
import { formatCurrency, formatDate, getMonthRange } from '../utils/formatters';

const statuses = { paid: '#138665', partial: '#617dcc', pending: '#c68938' };
function gst(i: Invoice) {
  return Number(i.cgst_amount || 0) + Number(i.sgst_amount || 0) + Number(i.igst_amount || 0);
}
function client(i: Invoice) {
  return i.client_name_override || i.client?.name || '—';
}
export function Invoices() {
  const navigate = useNavigate();
  const { downloadPDF, loading: pdfLoading } = usePDFDownload();
  const today = new Date();
  const [activeTab, setActiveTab] = useState<'gst' | 'non_gst'>('gst');
  const [filterYear, setFilterYear] = useState(today.getFullYear());
  const [filterMonth, setFilterMonth] = useState(today.getMonth());
  const [filterBrand, setFilterBrand] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const { start, end } = getMonthRange(filterYear, filterMonth);
  const { invoices, loading, error, refetch, updateInvoice, deleteInvoice } = useInvoices({
    start,
    end,
    sub_brand: filterBrand || undefined,
  });
  const { settings } = useBusinessSettings();

  // Split invoices by type client-side
  const gstInvoices = invoices.filter((i) => i.invoice_type !== 'non_gst');
  const nonGstInvoices = invoices.filter((i) => i.invoice_type === 'non_gst');
  const displayedInvoices = activeTab === 'gst' ? gstInvoices : nonGstInvoices;
  const displayedTotal = displayedInvoices.reduce((sum, invoice) => sum + Number(invoice.total_amount || 0), 0);

  async function handleDownloadPDF(inv: Invoice) {
    if (!settings) return;
    await downloadPDF(async () => {
      const PDF =
        inv.invoice_type === 'non_gst'
          ? (await import('../components/invoice/NonGSTInvoicePDF')).NonGSTInvoicePDF
          : (await import('../components/invoice/InvoicePDF')).InvoicePDF;
      return { document: <PDF invoice={inv} settings={settings} /> };
    }, `${inv.invoice_number}.pdf`);
  }

  async function handleMarkPaid(invoice: Invoice) {
    if (invoice.project_id) {
      navigate(`/receipts/new?project_id=${invoice.project_id}&invoice_id=${invoice.id}`);
      return;
    }
    await updateInvoice(invoice.id, { payment_status: 'paid' });
  }

  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('new');
  const [detail, setDetail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const selected = invoices.find((i) => i.id === detail);
  const deleting = invoices.find((i) => i.id === confirmDelete);
  const taxable = activeTab === 'gst';
  const q = search.trim().toLowerCase();
  const filtered = displayedInvoices.filter(
    (i) =>
      (!filterStatus || filterStatus === i.payment_status) &&
      (!q ||
        [
          client(i),
          i.invoice_number,
          i.sub_brand,
          formatDate(i.invoice_date),
          String(i.total_amount),
          formatCurrency(i.total_amount),
        ].some((v) => v?.toLowerCase().includes(q))),
  );
  if (sort === 'old') filtered.reverse();
  if (sort === 'low' || sort === 'high')
    filtered.sort((a, b) => (a.total_amount - b.total_amount) * (sort === 'high' ? -1 : 1));
  function reset() {
    setFilterBrand('');
    setSearch('');
    setFilterStatus('');
    setSort('new');
  }
  async function change(action: () => Promise<void>, message: string) {
    if (busy) return;
    setBusy(true);
    setFailure('');
    try {
      await action();
      setDetail(null);
      setConfirmDelete(null);
      setToast(message);
      setTimeout(() => setToast(''), 3000);
    } catch {
      setFailure('Unable to update this invoice. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  function status(inv: Invoice) {
    return (
      <select
        className={'iv-status ' + inv.payment_status}
        value={inv.payment_status}
        aria-label={'Status for ' + inv.invoice_number}
        disabled={busy || Boolean(inv.project_id)}
        title={inv.project_id ? 'Project payment status comes from receipts' : 'Change payment status'}
        onChange={(e) => {
          const value = e.target.value as Invoice['payment_status'];
          void change(async () => {
            await updateInvoice(inv.id, { payment_status: value });
          }, 'Status updated to ' + value);
        }}
      >
        <option value="paid">Paid</option>
        <option value="partial">Partial</option>
        <option value="pending">Pending</option>
      </select>
    );
  }
  function actions(inv: Invoice, expanded = false) {
    const pay = inv.project_id ? 'Record project payment' : 'Mark paid';
    return (
      <div className={expanded ? 'iv-options' : 'rp-row-actions'}>
        <button title="Edit invoice" onClick={() => navigate('/invoices/' + inv.id + '/edit')}>
          <Pencil size={15} />
          {expanded && 'Edit'}
        </button>
        <button title="Download PDF" disabled={pdfLoading || !settings} onClick={() => handleDownloadPDF(inv)}>
          <Download size={16} />
          {expanded && 'Download PDF'}
        </button>
        {inv.payment_status !== 'paid' && (
          <button
            title={pay}
            disabled={busy}
            onClick={() =>
              inv.project_id ? handleMarkPaid(inv) : change(() => handleMarkPaid(inv), 'Invoice marked paid')
            }
          >
            <CheckCircle size={16} />
            {expanded && pay}
          </button>
        )}
        {inv.payment_status !== 'pending' && (
          <button
            title="Generate receipt"
            onClick={() =>
              navigate(
                '/receipts/new?invoice_id=' +
                  inv.id +
                  '&towards=' +
                  encodeURIComponent('Invoice ' + inv.invoice_number),
              )
            }
          >
            <BadgeCheck size={16} />
            {expanded && 'Generate receipt'}
          </button>
        )}
        <button
          title="Delete invoice"
          disabled={busy}
          onClick={() => {
            setDetail(null);
            setFailure('');
            setConfirmDelete(inv.id);
          }}
        >
          <Trash2 size={15} />
          {expanded && 'Delete'}
        </button>
      </div>
    );
  }
  return (
    <div>
      <div className="receipts-page iv-page">
        <TopBar
          title="Invoices"
          hideHelpAndNotifications
          actions={
            <div className="rp-actions">
              <MonthNavigator
                year={filterYear}
                month={filterMonth}
                onChange={(y, m) => {
                  setFilterYear(y);
                  setFilterMonth(m);
                }}
              />
              <button className="rp-new" onClick={() => navigate('/invoices/new?type=' + activeTab)}>
                <Plus size={16} />
                New Invoice
              </button>
            </div>
          }
        />
        <div className="rp-body">
          <nav className="iv-tabs" aria-label="Invoice type">
            {(['gst', 'non_gst'] as const).map((tab) => (
              <button key={tab} aria-pressed={tab === activeTab} onClick={() => setActiveTab(tab)}>
                {tab === 'gst' ? 'GST Invoices' : 'Non-GST Invoices'}{' '}
                <span>{loading || error ? '–' : tab === 'gst' ? gstInvoices.length : nonGstInvoices.length}</span>
              </button>
            ))}
          </nav>
          {loading ? (
            <div role="status" className="h-24 bg-slate-100 rounded-xl animate-pulse">
              <span className="sr-only">Loading invoices</span>
            </div>
          ) : error ? (
            <div role="alert">
              Unable to load invoices.{' '}
              <button className="underline" onClick={() => void refetch()}>
                Retry
              </button>
            </div>
          ) : (
            <section className="rp-summary" aria-label="Monthly invoice summary">
              <div className="rp-collected">
                <div>
                  <span>Amount invoiced</span>
                  <strong>{formatCurrency(displayedTotal)}</strong>
                </div>
                <MonthlyTrend
                  label="Cumulative amount invoiced this month"
                  entries={displayedInvoices.map((i) => ({
                    date: i.invoice_date,
                    amount: Number(i.total_amount),
                  }))}
                  days={
                    filterYear === today.getFullYear() && filterMonth === today.getMonth()
                      ? Math.max(today.getDate(), Number(displayedInvoices[0]?.invoice_date.slice(8, 10) || 0))
                      : new Date(filterYear, filterMonth + 1, 0).getDate()
                  }
                />
              </div>
              <div>
                {taxable ? (
                  <>
                    <span>GST included</span>
                    <strong>{formatCurrency(displayedInvoices.reduce((s, i) => s + gst(i), 0))}</strong>
                  </>
                ) : (
                  <>
                    <span>Invoices</span>
                    <strong>{displayedInvoices.length}</strong>
                  </>
                )}
              </div>
              <div className="rp-mix">
                <span>Payment status by invoice count</span>
                <div className="rp-track">
                  {Object.entries(statuses).map(([key, color]) => (
                    <i
                      key={key}
                      style={{
                        background: color,
                        flex: displayedInvoices.filter((i) => i.payment_status === key).length,
                      }}
                    />
                  ))}
                </div>
                <div className="rp-key">
                  {Object.entries(statuses).map(([key, color]) => (
                    <button
                      key={key}
                      className="capitalize"
                      aria-pressed={filterStatus === key}
                      onClick={() => setFilterStatus(filterStatus === key ? '' : key)}
                    >
                      <i style={{ background: color }} />
                      {key} <b>{displayedInvoices.filter((i) => i.payment_status === key).length}</b>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}
          {failure && !detail && !confirmDelete && <p role="alert">{failure}</p>}
          <section className="rp-list">
            <div className="rp-tools">
              <label>
                <Search size={16} />
                <input
                  aria-label="Search invoices"
                  placeholder="Search client, invoice no., amount…"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <select aria-label="Sub-brand" value={filterBrand} onChange={(e) => setFilterBrand(e.target.value)}>
                <option value="">All brands</option>
                <option>Ritera Publishing</option>
                <option>Ratixinfo Tech</option>
                <option>Infinity Enterprises</option>
              </select>
              <select
                aria-label="Filter payment status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="pending">Pending</option>
              </select>
              <select aria-label="Sort invoices" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="new">Newest first</option>
                <option value="old">Oldest first</option>
                <option value="high">Highest ₹</option>
                <option value="low">Lowest ₹</option>
              </select>
            </div>
            {!loading && !error && (q || filterStatus || filterBrand) && (
              <div className="rp-results">
                <span aria-live="polite">
                  {filtered.length} of {displayedInvoices.length} ·{' '}
                  {formatCurrency(filtered.reduce((s, i) => s + Number(i.total_amount), 0))}
                  {taxable && ' · GST ' + formatCurrency(filtered.reduce((s, i) => s + gst(i), 0))}
                </span>
                <button onClick={reset}>
                  Reset
                  <X size={13} />
                </button>
              </div>
            )}
            {loading ? (
              <div className="h-44 animate-pulse bg-slate-50" />
            ) : error ? null : !filtered.length ? (
              <div className="rp-empty">
                <FileText size={24} />
                {q || filterStatus || filterBrand
                  ? 'No invoices match these filters.'
                  : 'No ' + (taxable ? 'GST' : 'non-GST') + ' invoices this month.'}
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Invoice no.</th>
                    <th>Date</th>
                    <th>Client</th>
                    {taxable && <th className="iv-number">GST</th>}
                    <th className="iv-number">Invoice total</th>
                    <th className="iv-state">Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <button
                          className="rp-open"
                          onClick={() => {
                            setFailure('');
                            setDetail(inv.id);
                          }}
                        >
                          <span className="rp-mobile">{client(inv)}</span>
                          {inv.invoice_number}
                          <small className="rp-mobile">
                            {formatDate(inv.invoice_date)} · {inv.sub_brand}
                          </small>
                        </button>
                      </td>
                      <td>{formatDate(inv.invoice_date)}</td>
                      <td>
                        <b>{client(inv)}</b>
                        <small>{inv.sub_brand}</small>
                      </td>
                      {taxable && <td className="iv-number">{formatCurrency(gst(inv))}</td>}
                      <td className="iv-number iv-amount">
                        <strong>{formatCurrency(inv.total_amount)}</strong>
                        {taxable && <small className="rp-mobile">GST {formatCurrency(gst(inv))}</small>}
                        <small className="rp-mobile capitalize">{inv.payment_status}</small>
                      </td>
                      <td className="iv-state">{status(inv)}</td>
                      <td>{actions(inv)}</td>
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
          onClose={() => {
            setDetail(null);
            setFailure('');
          }}
          title={selected.invoice_number}
        >
          <div className="iv-details">
            <b>{client(selected)}</b>
            <p>
              {selected.sub_brand} · {formatDate(selected.invoice_date)}
            </p>
            {selected.due_date && (
              <div>
                Due date<span>{formatDate(selected.due_date)}</span>
              </div>
            )}
            {taxable && (
              <>
                <div>
                  Taxable value<span>{formatCurrency(selected.taxable_value)}</span>
                </div>
                {[
                  ['CGST', selected.cgst_amount],
                  ['SGST', selected.sgst_amount],
                  ['IGST', selected.igst_amount],
                ].map(([name, value]) => (
                  <div key={name}>
                    {name}
                    <span>{formatCurrency(Number(value || 0))}</span>
                  </div>
                ))}
                <div>
                  GST included<b>{formatCurrency(gst(selected))}</b>
                </div>
              </>
            )}
            <div>
              Invoice total<b>{formatCurrency(selected.total_amount)}</b>
            </div>
            <div>Payment status{status(selected)}</div>
            {selected.project_id && <p>Project payment status comes from receipts.</p>}
            {failure && <p role="alert">{failure}</p>}
          </div>
          {actions(selected, true)}
        </Modal>
      )}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 right-5 z-50 rounded-lg bg-gray-900 text-white px-4 py-2 text-sm"
        >
          {toast}
        </div>
      )}
      {deleting && (
        <Modal
          isOpen
          title="Delete invoice"
          size="sm"
          onClose={() => {
            if (!busy) {
              setConfirmDelete(null);
              setFailure('');
            }
          }}
        >
          <p className="mb-4 text-sm">
            Delete {deleting.invoice_number} for {client(deleting)} ({formatCurrency(deleting.total_amount)})? This
            cannot be undone.
          </p>
          {failure && <p role="alert">{failure}</p>}
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setConfirmDelete(null);
                setFailure('');
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => change(() => deleteInvoice(deleting.id), 'Invoice deleted')}
            >
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
