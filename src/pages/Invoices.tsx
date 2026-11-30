import { MonthNavigator } from '../components/ui/MonthNavigator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Download, CheckCircle, Trash2, BadgeCheck, Pencil, ChevronDown } from 'lucide-react';
import { usePDFDownload } from '../hooks/usePDFDownload';
import { useInvoices } from '../hooks/useInvoices';
import { useBusinessSettings } from '../hooks/useBusinessSettings';
import type { Invoice } from '../types';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { formatCurrency, formatDate, getMonthRange } from '../utils/formatters';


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
  const { invoices, loading, updateInvoice, deleteInvoice } = useInvoices({
    start, end,
    sub_brand: filterBrand || undefined,
    payment_status: filterStatus || undefined,
  });
  const { settings } = useBusinessSettings();

  // Split invoices by type client-side
  const gstInvoices = invoices.filter(i => i.invoice_type !== 'non_gst');
  const nonGstInvoices = invoices.filter(i => i.invoice_type === 'non_gst');
  const displayedInvoices = activeTab === 'gst' ? gstInvoices : nonGstInvoices;
  const displayedTotal = displayedInvoices.reduce((sum, invoice) => sum + Number(invoice.total_amount || 0), 0);


  async function handleDownloadPDF(inv: Invoice) {
    if (!settings) return;
    await downloadPDF(async () => {
      const PDF = inv.invoice_type === 'non_gst'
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

  return (
    <div>
      <TopBar
        title="Invoices"
        actions={
          <Button size="sm" onClick={() => navigate(`/invoices/new?type=${activeTab}`)}>
            <Plus size={16} /> New Invoice
          </Button>
        }
      />

      <div className="px-4 md:px-6 py-6 space-y-4">
        {/* Tabs */}
        <div className="flex gap-2">
          {(['gst', 'non_gst'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                activeTab === tab
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {tab === 'gst' ? 'GST Invoices' : 'Non-GST Invoices'}
              <span className={`ml-1.5 text-xs ${activeTab === tab ? 'text-blue-200' : 'text-gray-400'}`}>
                ({tab === 'gst' ? gstInvoices.length : nonGstInvoices.length})
              </span>
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <MonthNavigator year={filterYear} month={filterMonth} onChange={(nextYear, nextMonth) => { setFilterYear(nextYear); setFilterMonth(nextMonth); }} />
          <select
            value={filterBrand}
            onChange={e => setFilterBrand(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Brands</option>
            <option value="Ritera Publishing">Ritera Publishing</option>
            <option value="Ratixinfo Tech">Ratixinfo Tech</option>
            <option value="Infinity Enterprises">Infinity Enterprises</option>
          </select>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Status</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
          </select>
        </div>

        {/* Table */}
        <Card padding={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Invoice No</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Client</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase hidden md:table-cell">Sub-brand</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Amount</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      {Array.from({ length: 7 }).map((_, j) => (
                        <td key={j} className="px-4 py-3">
                          <div className="h-4 bg-gray-200 rounded skeleton" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : displayedInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-gray-400">
                      No {activeTab === 'gst' ? 'GST' : 'Non-GST'} invoices found
                    </td>
                  </tr>
                ) : displayedInvoices.map(inv => (
                  <tr key={inv.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-semibold text-blue-700">{inv.invoice_number}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(inv.invoice_date)}</td>
                    <td className="px-4 py-3 text-gray-900">{inv.client_name_override || inv.client?.name}</td>
                    <td className="px-4 py-3 text-gray-500 hidden md:table-cell text-xs">{inv.sub_brand}</td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900">{formatCurrency(inv.total_amount)}</td>
                    <td className="px-4 py-3 text-center">
                      <div className="relative inline-flex items-center">
                        <select
                          value={inv.payment_status}
                          onChange={async (event) => {
                            const status = event.target.value as Invoice['payment_status'];
                            await updateInvoice(inv.id, { payment_status: status });
                            setToast(`Status updated to ${status}`);
                            setTimeout(() => setToast(''), 3000);
                          }}
                          disabled={Boolean(inv.project_id)}
                          title={inv.project_id ? 'Project payment state is derived from receipts' : 'Change legacy payment status'}
                          aria-label={`Status for ${inv.invoice_number}`}
                          className={`appearance-none border-0 pl-2.5 pr-6 py-1 rounded-full text-xs font-medium capitalize focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                            inv.project_id ? 'cursor-default' : 'cursor-pointer'
                          } ${
                            inv.payment_status === 'paid' ? 'bg-green-100 text-green-700' :
                            inv.payment_status === 'partial' ? 'bg-red-100 text-red-700' :
                            'bg-yellow-100 text-yellow-700'
                          }`}
                        >
                          <option value="pending">Pending</option>
                          <option value="partial">Partial</option>
                          <option value="paid">Paid</option>
                        </select>
                        <ChevronDown size={11} className="pointer-events-none absolute right-2 text-current" aria-hidden="true" />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => navigate(`/invoices/${inv.id}/edit`)} className="p-1.5 rounded hover:bg-blue-50 text-blue-500" title="Edit">
                          <Pencil size={15} />
                        </button>
                        <button onClick={() => handleDownloadPDF(inv)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-50" disabled={pdfLoading} title="Download PDF">
                          <Download size={15} />
                        </button>
                        {inv.payment_status !== 'paid' && (
                          <button onClick={() => handleMarkPaid(inv)} className="p-1.5 rounded hover:bg-green-100 text-green-600" title={inv.project_id ? 'Record project payment' : 'Mark Paid'}>
                            <CheckCircle size={15} />
                          </button>
                        )}
                        {(inv.payment_status === 'paid' || inv.payment_status === 'partial') && (
                          <button
                            onClick={() => navigate(`/receipts/new?invoice_id=${inv.id}&towards=${encodeURIComponent('Invoice ' + inv.invoice_number)}`)}
                            className="p-1.5 rounded hover:bg-purple-50 text-purple-600"
                            title="Generate Receipt"
                          >
                            <BadgeCheck size={15} />
                          </button>
                        )}
                        <button onClick={() => setConfirmDelete(inv.id)} className="p-1.5 rounded hover:bg-red-100 text-red-500" title="Delete">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              {!loading && (
                <tfoot>
                  <tr className="border-t-2 border-gray-200 bg-gray-50">
                    <td colSpan={3} className="px-4 py-3 text-xs font-semibold text-gray-500">
                      {displayedInvoices.length} invoice{displayedInvoices.length !== 1 ? 's' : ''}
                    </td>
                    <td className="hidden md:table-cell" />
                    <td className="px-4 py-3 text-right font-bold text-gray-900">
                      {formatCurrency(displayedTotal)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 bg-gray-900 text-white text-sm px-4 py-2 rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      {/* Delete Confirm */}
      {confirmDelete && (
        <Modal isOpen={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete Invoice" size="sm">
          <p className="text-sm text-gray-600 mb-4">Are you sure you want to delete this invoice? This cannot be undone.</p>
          <div className="flex gap-3">
            <Button variant="danger" onClick={async () => { await deleteInvoice(confirmDelete); setConfirmDelete(null); }}>
              Delete
            </Button>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>Cancel</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
