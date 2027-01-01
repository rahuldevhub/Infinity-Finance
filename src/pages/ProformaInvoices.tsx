import { MonthNavigator } from '../components/ui/MonthNavigator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Download, Search, Edit, Trash2, CheckCircle, FileText, Receipt, X } from 'lucide-react';
import { usePDFDownload } from '../hooks/usePDFDownload';
import { useProforma } from '../hooks/useProforma';
import type { ProformaInvoice } from '../hooks/useProforma';
import { useBusinessSettings } from '../hooks/useBusinessSettings';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { MonthlyTrend } from '../components/ui/MonthlyTrend';
import './PaymentReceipts.css';
import './Invoices.css';
import './ProformaInvoices.css';
import { Modal } from '../components/ui/Modal';
import { formatCurrency, formatDate, getMonthRange } from '../utils/formatters';

const statuses = { draft: '#94a3b8', sent: '#617dcc', paid: '#138665', cancelled: '#cf7065' };
type Status = keyof typeof statuses;
const keys = Object.keys(statuses) as Status[];
const client = (p: ProformaInvoice) => p.client?.name || p.client_name_override || 'Unknown client';
const gst = (p: ProformaInvoice) =>
  p.include_gst ? Number(p.cgst_amount || 0) + Number(p.sgst_amount || 0) + Number(p.igst_amount || 0) : 0;
const sum = (rows: ProformaInvoice[]) => rows.reduce((a, p) => a + Number(p.total_amount), 0);
export function ProformaInvoices() {
  const navigate = useNavigate();
  const { downloadPDF, loading: pdfLoading } = usePDFDownload();
  const today = new Date();

  const [filterYear, setFilterYear] = useState(today.getFullYear());
  const [filterMonth, setFilterMonth] = useState(today.getMonth());
  const [filterBrand, setFilterBrand] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [unissued, setUnissued] = useState(false);
  const [detail, setDetail] = useState('');
  const [confirmDelete, setConfirmDelete] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('new');
  const { start, end } = getMonthRange(filterYear, filterMonth);
  const { proformas, loading, error, refetch, updateProforma, deleteProforma } = useProforma({ start, end });
  const { settings } = useBusinessSettings();
  const viewItem = proformas.find((p) => p.id === detail);
  const deleting = proformas.find((p) => p.id === confirmDelete);
  const dated = proformas.filter((p) => p.date);
  const pending = proformas.filter((p) => !p.date);
  const period = unissued ? pending : dated;
  const displayed = period.filter((p) => !filterBrand || p.sub_brand === filterBrand);
  const active = displayed.filter((p) => p.status !== 'cancelled');
  const q = search.trim().toLowerCase();
  const filtered = displayed.filter(
    (p) =>
      (!filterStatus || filterStatus === p.status) &&
      (!q ||
        [
          client(p),
          p.proforma_number,
          p.sub_brand,
          p.project?.name,
          p.quotation?.quotation_number,
          p.date && formatDate(p.date),
          String(p.total_amount),
          formatCurrency(p.total_amount),
        ].some((t) => t?.toLowerCase().includes(q))),
  );
  filtered.sort((a, b) =>
    sort === 'high'
      ? b.total_amount - a.total_amount
      : sort === 'low'
        ? a.total_amount - b.total_amount
        : ((a.date || a.created_at).localeCompare(b.date || b.created_at) ||
            a.created_at.localeCompare(b.created_at)) * (sort === 'old' ? 1 : -1),
  );
  function reset() {
    setSearch('');
    setFilterBrand('');
    setFilterStatus('');
    setSort('new');
  }
  async function change(action: () => Promise<void>, message: string) {
    if (busy) return;
    setBusy(true);
    setFailure('');
    try {
      await action();
      setDetail('');
      setConfirmDelete('');
      setToast(message);
      setTimeout(() => setToast(''), 3000);
    } catch {
      setFailure('Could not update this proforma. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function handleDownloadPDF(p: ProformaInvoice) {
    if (!settings || !p.proforma_number || !p.date) return;
    const clientName = (p.client?.name || p.client_name_override || '').replace(/[^a-zA-Z0-9]/g, '');
    await downloadPDF(
      async () => {
        const { ProformaPDF } = await import('../components/proforma/ProformaPDF');
        return {
          document: <ProformaPDF proforma={p} businessSettings={settings} template="modern" />,
          fallback: <ProformaPDF proforma={p} businessSettings={settings} template="legacy" />,
        };
      },
      `Proforma-${p.proforma_number}${clientName ? '-' + clientName : ''}.pdf`,
    );
  }

  async function handleMarkPaid(p: ProformaInvoice) {
    if (p.project_id) {
      navigate(`/receipts/new?project_id=${p.project_id}&proforma_id=${p.id}`);
      return;
    }
    await updateProforma(p.id, { status: 'paid', payment_status: 'paid' });
  }

  function mark(p: ProformaInvoice) {
    if (p.project_id) void handleMarkPaid(p);
    else void change(() => handleMarkPaid(p), 'Proforma marked paid');
  }
  function status(p: ProformaInvoice) {
    return (
      <select
        aria-label={'Status for ' + (p.proforma_number || client(p))}
        className={'iv-status pf-status ' + p.status}
        disabled={busy || !!p.is_project_proforma}
        value={p.status}
        title={p.is_project_proforma ? 'Managed in the client workspace' : 'Change status'}
        onChange={(e) => {
          const next = e.target.value as Status;
          if (next === 'paid') mark(p);
          else void change(() => updateProforma(p.id, { status: next }), 'Status updated');
        }}
      >
        {keys.map((k) => (
          <option key={k} value={k}>
            {k[0].toUpperCase() + k.slice(1)}
          </option>
        ))}
      </select>
    );
  }
  function actions(p: ProformaInvoice, expanded = false) {
    const payment = p.project_id ? 'Record project payment' : 'Mark paid';
    const issued = !!p.proforma_number && !!p.date;
    return (
      <div className={expanded ? 'iv-options pf-options' : 'rp-row-actions'}>
        {!p.is_project_proforma && (
          <button title="Edit proforma" onClick={() => navigate('/proforma/' + p.id + '/edit')}>
            <Edit size={15} />
            {expanded && 'Edit'}
          </button>
        )}
        <button
          title={issued ? 'Download PDF' : 'Issue this proforma from the client workspace first'}
          disabled={!issued || pdfLoading || !settings}
          onClick={() => handleDownloadPDF(p)}
        >
          <Download size={16} />
          {expanded && (pdfLoading ? 'Generating…' : 'Download PDF')}
        </button>
        {p.status === 'sent' && (
          <button title={payment} disabled={busy} onClick={() => mark(p)}>
            {p.project_id ? <Receipt size={16} /> : <CheckCircle size={16} />}
            {expanded && payment}
          </button>
        )}
        {p.status === 'paid' && (
          <button
            title="Generate receipt"
            onClick={() =>
              navigate(
                '/receipts/new?' +
                  new URLSearchParams({
                    proforma_id: p.id,
                    amount: String(p.total_amount),
                    towards: p.proforma_number || '',
                    client_id: p.client_id || '',
                    client_name: p.client?.name || p.client_name_override || '',
                    sub_brand: p.sub_brand,
                  }),
              )
            }
          >
            <Receipt size={16} />
            {expanded && 'Generate receipt'}
          </button>
        )}
        {!p.is_project_proforma && (
          <button
            title="Delete proforma"
            disabled={busy}
            onClick={() => {
              setDetail('');
              setFailure('');
              setConfirmDelete(p.id);
            }}
          >
            <Trash2 size={15} />
            {expanded && 'Delete'}
          </button>
        )}
      </div>
    );
  }
  return (
    <div>
      <div className="receipts-page iv-page pf-page">
        <TopBar
          title="Proforma Invoices"
          hideHelpAndNotifications
          actions={
            <div className="rp-actions">
              <MonthNavigator
                year={filterYear}
                month={filterMonth}
                onChange={(y, m) => {
                  setUnissued(false);
                  setFilterYear(y);
                  setFilterMonth(m);
                }}
              />
              <button className="rp-new" onClick={() => navigate('/proforma/new')}>
                <Plus size={16} />
                New Proforma
              </button>
            </div>
          }
        />
        <div className="rp-body">
          {(pending.length > 0 || unissued) && (
            <nav className="iv-tabs" aria-label="Proforma dates">
              <button aria-pressed={!unissued} onClick={() => setUnissued(false)}>
                Selected month <span>{dated.length}</span>
              </button>
              <button aria-pressed={unissued} onClick={() => setUnissued(true)}>
                Not issued <span>{pending.length}</span>
              </button>
            </nav>
          )}
          {loading ? (
            <div role="status" className="h-24 bg-slate-100 rounded-xl animate-pulse">
              <span className="sr-only">Loading proformas</span>
            </div>
          ) : error ? (
            <div role="alert">
              Unable to load proformas.{' '}
              <button className="underline" onClick={() => void refetch()}>
                Retry
              </button>
            </div>
          ) : (
            <section className="rp-summary" aria-label="Proforma summary">
              <div className="rp-collected">
                <div>
                  <span>{displayed.length > active.length ? 'Value excl. cancelled' : 'Proforma value'}</span>
                  <strong>{formatCurrency(sum(active))}</strong>
                </div>

                {!unissued && (
                  <MonthlyTrend
                    label="Cumulative proforma value, excluding cancelled documents"
                    entries={active.map((p) => ({ date: p.date!, amount: Number(p.total_amount) }))}
                    days={
                      filterYear === today.getFullYear() && filterMonth === today.getMonth()
                        ? Math.max(today.getDate(), ...active.map((p) => Number(p.date?.slice(8, 10))))
                        : new Date(filterYear, filterMonth + 1, 0).getDate()
                    }
                  />
                )}
              </div>
              <div>
                <span>Proformas</span>
                <strong>{displayed.length}</strong>
              </div>
              <div className="rp-mix">
                <span>Status by proforma count</span>
                <div className="rp-track">
                  {keys.map((k) => {
                    const n = displayed.filter((p) => p.status === k).length;
                    return n ? <i key={k} style={{ background: statuses[k], flex: n }} /> : null;
                  })}
                </div>
                <div className="rp-key">
                  {keys.map((k) => (
                    <button
                      key={k}
                      className="capitalize"
                      aria-pressed={filterStatus === k}
                      onClick={() => setFilterStatus(filterStatus === k ? '' : k)}
                    >
                      <i style={{ background: statuses[k] }} />
                      {k} <b>{displayed.filter((p) => p.status === k).length}</b>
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
                  aria-label="Search proformas"
                  placeholder="Search client, proforma no., amount…"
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
                aria-label="Filter proforma status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                {keys.map((k) => (
                  <option key={k} value={k}>
                    {k[0].toUpperCase() + k.slice(1)}
                  </option>
                ))}{' '}
              </select>
              <select aria-label="Sort proformas" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="new">Newest first</option>
                <option value="old">Oldest first</option>
                <option value="high">Highest ₹</option>
                <option value="low">Lowest ₹</option>
              </select>
            </div>
            {!loading && !error && (q || filterStatus || filterBrand) && (
              <div className="rp-results">
                <span aria-live="polite">
                  {filtered.length} of {period.length} · {formatCurrency(sum(filtered))}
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
                  ? 'No proformas match these filters.'
                  : unissued
                    ? 'No unissued proformas.'
                    : 'No proforma invoices this month.'}
                {!q && !filterBrand && !filterStatus && (
                  <button onClick={() => navigate('/proforma/new')}>Create a proforma</button>
                )}
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Proforma no.</th>
                    <th>Date</th>
                    <th>Client</th>
                    <th className="iv-number">GST</th>
                    <th className="iv-number">Total</th>
                    <th className="iv-state">Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <button
                          className="rp-open"
                          title="View proforma"
                          onClick={() => {
                            setFailure('');
                            setDetail(p.id);
                          }}
                        >
                          <span className="rp-mobile">{client(p)}</span>
                          {p.proforma_number || 'Not issued'}
                          <small className="rp-mobile">
                            {p.date ? formatDate(p.date) : 'Undated'} · {p.sub_brand}
                          </small>
                        </button>
                      </td>
                      <td>
                        {p.date ? formatDate(p.date) : '—'}
                        {p.due_date && p.status === 'sent' && <small>Due {formatDate(p.due_date)}</small>}
                      </td>
                      <td>
                        <b>{client(p)}</b>
                        <small>{p.sub_brand}</small>
                      </td>
                      <td className="iv-number">
                        {p.include_gst ? (
                          <>
                            {formatCurrency(gst(p))}
                            <small>{p.gst_rate}%</small>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="iv-number iv-amount">
                        <strong>{formatCurrency(p.total_amount)}</strong>
                        {p.include_gst && <small className="rp-mobile">GST {formatCurrency(gst(p))}</small>}
                        <small className="rp-mobile capitalize">{p.status}</small>
                      </td>
                      <td className="iv-state">{status(p)}</td>
                      <td>{actions(p)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
      {/* View Modal */}
      {viewItem && (
        <Modal
          isOpen={!!viewItem}
          onClose={() => {
            setDetail('');
            setFailure('');
          }}
          title={`Proforma ${viewItem.proforma_number || 'Draft · Not issued'}`}
          size="lg"
        >
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-gray-500">Client</p>
                <p className="font-semibold">{viewItem.client?.name || viewItem.client_name_override || '—'}</p>
                {viewItem.client?.email && <p className="text-xs text-gray-500">{viewItem.client.email}</p>}
              </div>
              <div>
                <p className="text-xs text-gray-500">Date</p>
                <p className="font-semibold">{viewItem.date ? formatDate(viewItem.date) : 'Not issued'}</p>
                {viewItem.due_date && (
                  <>
                    <p className="text-xs text-gray-500 mt-1">Due Date</p>
                    <p className="font-semibold">{formatDate(viewItem.due_date)}</p>
                  </>
                )}
              </div>
              <div>
                <p className="text-xs text-gray-500">Sub-brand</p>
                <p className="font-semibold">{viewItem.sub_brand}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Status</p>
                <div className="mt-0.5">{status(viewItem)}</div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full min-w-[560px] text-xs">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Description</th>
                    <th className="px-3 py-2 text-right font-semibold">Qty</th>
                    <th className="px-3 py-2 text-center font-semibold">Unit</th>
                    <th className="px-3 py-2 text-right font-semibold">Rate</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {viewItem.items.map((item, i) => (
                    <tr key={i} className={i % 2 === 1 ? 'bg-gray-50' : ''}>
                      <td className="px-3 py-2">{item.description}</td>
                      <td className="px-3 py-2 text-right">{item.quantity}</td>
                      <td className="px-3 py-2 text-center">{item.unit}</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(item.rate)}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatCurrency(item.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <div className="w-60 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Subtotal</span>
                  <span>
                    {formatCurrency(Number(viewItem.taxable_value) + Number(viewItem.discount_amount || 0))}
                  </span>
                </div>
                {Number(viewItem.discount_amount || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">
                      {viewItem.discount_type === 'percent'
                        ? `Discount (${viewItem.discount_value}%)`
                        : 'Discount'}
                    </span>
                    <span className="text-red-600">-{formatCurrency(Number(viewItem.discount_amount || 0))}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-500">Taxable Value</span>
                  <span>{formatCurrency(viewItem.taxable_value)}</span>
                </div>
                {viewItem.include_gst && !viewItem.is_igst && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-gray-500">CGST ({viewItem.gst_rate / 2}%)</span>
                      <span>{formatCurrency(viewItem.cgst_amount)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">SGST ({viewItem.gst_rate / 2}%)</span>
                      <span>{formatCurrency(viewItem.sgst_amount)}</span>
                    </div>
                  </>
                )}
                {viewItem.include_gst && viewItem.is_igst && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">IGST ({viewItem.gst_rate}%)</span>
                    <span>{formatCurrency(viewItem.igst_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-base border-t border-gray-200 pt-2">
                  <span>Total</span>
                  <span className="text-emerald-800">{formatCurrency(viewItem.total_amount)}</span>
                </div>
              </div>
            </div>

            {viewItem.notes && (
              <div>
                <p className="text-xs font-semibold text-gray-600 uppercase mb-1">Notes</p>
                <p className="text-sm text-gray-600 whitespace-pre-wrap">{viewItem.notes}</p>
              </div>
            )}

            {failure && <p role="alert">{failure}</p>}
            {actions(viewItem, true)}
          </div>
        </Modal>
      )}
      {toast && (
        <div role="status" className="fixed bottom-5 right-5 rounded-xl bg-slate-900 p-3 text-sm text-white">
          {toast}
        </div>
      )}
      {deleting && (
        <Modal
          isOpen
          onClose={() => {
            setFailure('');
            setConfirmDelete('');
          }}
          title="Delete proforma?"
          size="sm"
        >
          <p className="text-sm">
            Delete {deleting.proforma_number || 'this draft'} for {client(deleting)} (
            {formatCurrency(deleting.total_amount)})? This cannot be undone.
          </p>
          {failure && <p role="alert">{failure}</p>}
          <div className="flex justify-end gap-3 mt-5">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setFailure('');
                setConfirmDelete('');
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => change(() => deleteProforma(deleting.id), 'Proforma deleted')}
            >
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
