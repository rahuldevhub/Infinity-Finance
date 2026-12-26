import './DocumentEditor.css';
import { PageSkeleton } from '../components/ui/PageSkeleton';
/* eslint-disable @typescript-eslint/no-explicit-any -- Existing form integrates polymorphic Supabase document payloads. */
import { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, Mail, CheckCircle, AlertCircle } from 'lucide-react';
import { useReceipts, generateReceiptNumber } from '../hooks/useReceipts';
import type { PaymentMode } from '../hooks/useReceipts';
import { useClients } from '../hooks/useClients';
import { useBusinessSettings } from '../hooks/useBusinessSettings';
import { useAuth } from '../hooks/useAuth';
import { ClientSelector } from '../components/invoice/ClientSelector';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { formatCurrency, toLocalDateString } from '../utils/formatters';
import { amountToWords } from '../utils/amountToWords';
import { sendReceiptEmail } from '../utils/sendReceiptEmail';
import { supabase } from '../lib/supabase';
import { useProjectPayments } from '../hooks/useProjectPayments';
import { recordProjectPayment } from '../services/projectPayments';
import { downloadPDF as downloadPDFFile } from '../utils/downloadPDF';

// ── Constants ──────────────────────────────────────────────────────────────────

const PAYMENT_MODES: PaymentMode[] = ['cash', 'bank', 'upi', 'razorpay', 'cheque'];

const MODE_LABELS: Record<PaymentMode, string> = {
  cash: 'Cash', bank: 'Bank', upi: 'UPI', card: 'Card', razorpay: 'Razorpay', cheque: 'Cheque',
};

const SUB_BRANDS = ['Ritera Publishing', 'Ratixinfo Tech'];

const PAYMENT_STAGES = ['Advance Payment', 'First Payment', 'Second Payment', 'Third Payment', 'Fourth Payment', 'Final Payment', 'Others'];

const DEFAULT_NOTES = 'Thank you for your payment. We look forward to serving you.';

// ── Component ──────────────────────────────────────────────────────────────────

export function CreateReceipt() {
  const navigate = useNavigate();
  const params = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isEditing = Boolean(params.id);

  const prefillProformaId = searchParams.get('proforma_id');
  const prefillInvoiceId = searchParams.get('invoice_id');
  const prefillProjectId = searchParams.get('project_id');
  const prefillScheduleItemId = searchParams.get('schedule_item_id');
  const prefillAmount = searchParams.get('amount');
  const prefillTowards = searchParams.get('towards');

  const { user } = useAuth();
  const { createReceipt, updateReceipt } = useReceipts({ enabled: false });
  const { clients, createClient } = useClients();
  const { settings } = useBusinessSettings();

  // ── Form State ──
  const [receiptNumber, setReceiptNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(toLocalDateString());
  const [subBrand, setSubBrand] = useState('Ritera Publishing');
  const [amount, setAmount] = useState(prefillProjectId && !isEditing ? prefillAmount || '' : '');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('bank');
  const [paymentReference, setPaymentReference] = useState('');
  const [towards, setTowards] = useState('');
  const [notes, setNotes] = useState(DEFAULT_NOTES);

  // ── Client ──
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [useManualClient, setUseManualClient] = useState(false);
  const [clientNameOverride, setClientNameOverride] = useState('');

  // ── Email ──
  const [clientEmail, setClientEmail] = useState('');
  const [sendEmail, setSendEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ sent: boolean; email: string; error?: string } | null>(null);

  // ── Linked ──
  const [linkedProformaId, setLinkedProformaId] = useState<string | null>(null);
  const [linkedInvoiceId, setLinkedInvoiceId] = useState<string | null>(null);
  const [linkedProjectId, setLinkedProjectId] = useState<string | null>(prefillProjectId);
  const [linkedScheduleItemId, setLinkedScheduleItemId] = useState<string | null>(prefillScheduleItemId);
  const [projectName, setProjectName] = useState('');
  const [managedPayment, setManagedPayment] = useState(false);
  const { summary: projectPaymentSummary, installments } = useProjectPayments(linkedProjectId);

  // ── UI State ──
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadingEdit, setLoadingEdit] = useState(isEditing);
  const [savedReceipt, setSavedReceipt] = useState<any>(null);
  const [downloading, setDownloading] = useState(false);

  // ── Generate receipt number ──
  useEffect(() => {
    if (!isEditing) {
      generateReceiptNumber(paymentDate).then(setReceiptNumber).catch(() => {});
    }
  }, [isEditing, paymentDate]);

  // ── Pre-fill from project when no invoice/proforma is the source ──
  useEffect(() => {
    if (!prefillProjectId || prefillProformaId || prefillInvoiceId || isEditing) return;
    async function loadProject() {
      const { data, error: projectError } = await supabase
        .from('projects')
        .select('id, name, sub_brand, client:clients(*)')
        .eq('id', prefillProjectId)
        .single();
      if (projectError || !data) {
        setError(projectError?.message || 'Project could not be loaded.');
        return;
      }
      setLinkedProjectId(data.id);
      setProjectName(data.name);
      setTowards(data.name);
      if (data.sub_brand) setSubBrand(data.sub_brand);
      const projectClient = Array.isArray(data.client) ? data.client[0] : data.client;
      if (projectClient) {
        setSelectedClient(projectClient);
        setUseManualClient(false);
        if (projectClient.email) setClientEmail(projectClient.email);
      }
    }
    void loadProject();
  }, [isEditing, prefillInvoiceId, prefillProformaId, prefillProjectId]);

  useEffect(() => {
    if (!prefillScheduleItemId || amount || installments.length === 0) return;
    const installment = installments.find((item) => item.id === prefillScheduleItemId);
    if (!installment) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Apply the route-selected installment after its ledger data loads.
    setLinkedScheduleItemId(installment.id);
    setAmount(String(installment.remaining));
    setTowards(installment.label);
  }, [amount, installments, prefillScheduleItemId]);

  // ── Pre-fill from proforma URL param ──
  useEffect(() => {
    if (!prefillProformaId || isEditing) return;

    async function loadProforma() {
      const { data } = await supabase
        .from('proforma_invoices')
        .select('*, client:clients(*)')
        .eq('id', prefillProformaId)
        .single();
      if (!data) return;

      setLinkedProformaId(data.id);
      setLinkedProjectId(data.project_id || null);
      setSubBrand(data.sub_brand || 'Ritera Publishing');
      setTowards(prefillTowards || `Proforma ${data.proforma_number}`);
      if (prefillAmount) setAmount(prefillAmount);
      else setAmount(String(data.total_amount || ''));

      if (data.client) {
        setSelectedClient(data.client);
        setUseManualClient(false);
        if (data.client.email) setClientEmail(data.client.email);
      } else if (data.client_name_override) {
        setUseManualClient(true);
        setClientNameOverride(data.client_name_override || '');
      }
    }

    loadProforma();
  }, [prefillProformaId, isEditing, prefillAmount, prefillTowards]);

  // ── Pre-fill from invoice URL param ──
  useEffect(() => {
    if (!prefillInvoiceId || isEditing) return;

    async function loadInvoice() {
      const { data } = await supabase
        .from('invoices')
        .select('*, client:clients(*)')
        .eq('id', prefillInvoiceId)
        .single();
      if (!data) return;

      setLinkedInvoiceId(data.id);
      setLinkedProjectId(data.project_id || null);
      setSubBrand(data.sub_brand || 'Ritera Publishing');
      setTowards(prefillTowards || `Invoice ${data.invoice_number}`);
      if (prefillAmount) setAmount(prefillAmount);
      else setAmount(String(data.total_amount || ''));

      if (data.client) {
        setSelectedClient(data.client);
        setUseManualClient(false);
        if (data.client.email) setClientEmail(data.client.email);
      } else if (data.client_name_override) {
        setUseManualClient(true);
        setClientNameOverride(data.client_name_override || '');
      }
    }

    loadInvoice();
  }, [prefillInvoiceId, isEditing, prefillAmount, prefillTowards]);

  // ── Load existing receipt for edit ──
  useEffect(() => {
    if (!isEditing || !params.id) return;

    async function loadReceipt() {
      setLoadingEdit(true);
      try {
        const { data, error: fetchError } = await supabase
          .from('payment_receipts')
          .select('*, client:clients(*)')
          .eq('id', params.id)
          .single();
        if (fetchError) throw fetchError;
        if (!data) return;

        setReceiptNumber(data.receipt_number);
        setPaymentDate(data.date);
        setSubBrand(data.sub_brand);
        setAmount(String(data.amount_received));
        setPaymentMode(data.payment_mode);
        setPaymentReference(data.payment_reference || '');
        setTowards(data.towards || '');
        setNotes(data.notes || DEFAULT_NOTES);
        setLinkedProformaId(data.proforma_id || null);
        setLinkedInvoiceId(data.invoice_id || null);
        setLinkedProjectId(data.project_id || null);
        setLinkedScheduleItemId(data.payment_schedule_item_id || null);
        setManagedPayment(Boolean(data.reconciliation_managed));
        if (data.client_email) setClientEmail(data.client_email);

        if (data.client) {
          setSelectedClient(data.client);
          setUseManualClient(false);
        } else if (data.client_name_override) {
          setUseManualClient(true);
          setClientNameOverride(data.client_name_override || '');
        }
      } catch (e: any) {
        setError(e.message || 'Failed to load receipt');
      } finally {
        setLoadingEdit(false);
      }
    }

    loadReceipt();
  }, [isEditing, params.id]);

  // ── Client selection with email auto-fill ──────────────────────────────────

  function handleClientSelect(c: any) {
    setSelectedClient(c);
    if (c?.email && !clientEmail) setClientEmail(c.email);
  }

  // ── Submit ─────────────────────────────────────────────────────────────────

  async function handleSave() {
    setError('');
    if (isEditing && managedPayment) {
      setError('Reconciled project payments cannot be edited. Void the receipt and record a corrected payment instead.');
      return;
    }
    if (!receiptNumber.trim()) { setError('Receipt number is required.'); return; }
    if (!useManualClient && !selectedClient) {
      setError('Please select a client or enter client name manually.');
      return;
    }
    if (useManualClient && !clientNameOverride.trim()) { setError('Client name is required.'); return; }
    const amountNum = parseFloat(amount);
    if (!amount || isNaN(amountNum) || amountNum <= 0) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }

    const payload = {
      receipt_number: receiptNumber,
      date: paymentDate,
      client_id: !useManualClient && selectedClient ? selectedClient.id : null,
      client_name_override: useManualClient ? clientNameOverride : null,
      sub_brand: subBrand,
      company: subBrand === 'Ratixinfo Tech' ? 'ratix' as const : subBrand === 'Infinity Enterprises' ? 'infinity' as const : 'ritera' as const,
      amount_received: amountNum,
      payment_mode: paymentMode,
      payment_reference: paymentReference.trim() || null,
      towards: towards.trim() || null,
      proforma_id: linkedProformaId || null,
      invoice_id: linkedInvoiceId || null,
      project_id: linkedProjectId || null,
      payment_schedule_item_id: linkedScheduleItemId || null,
      notes: notes.trim() || null,
      created_by: user?.id || '',
      client_email: clientEmail.trim() || null,
    };

    setSaving(true);
    try {
      if (isEditing && params.id) {
        await updateReceipt(params.id, payload);
        navigate('/receipts');
      } else if (linkedProjectId) {
        const result = await recordProjectPayment({
          projectId: linkedProjectId,
          receiptNumber,
          paymentDate,
          amount: amountNum,
          paymentMode,
          scheduleItemId: linkedScheduleItemId,
          paymentReference: paymentReference.trim() || null,
          notes: notes.trim() || null,
          towards: towards.trim() || null,
          proformaId: linkedProformaId,
          invoiceId: linkedInvoiceId,
          subBrand,
          clientEmail: clientEmail.trim() || null,
        });
        const created = result.receipt;

        if (sendEmail && clientEmail.trim()) {
          const clientName = selectedClient?.name || clientNameOverride || 'Client';
          const emailResult = await sendReceiptEmail(created, clientEmail.trim(), clientName);
          setEmailStatus({ sent: emailResult.success, email: clientEmail.trim(), error: emailResult.error });
        }

        setSavedReceipt(created);
      } else {
        const created = await createReceipt(payload);

        if (sendEmail && clientEmail.trim()) {
          const clientName = selectedClient?.name || clientNameOverride || 'Client';
          const result = await sendReceiptEmail(created, clientEmail.trim(), clientName);
          setEmailStatus({ sent: result.success, email: clientEmail.trim(), error: result.error });
        }

        setSavedReceipt(created);
      }
    } catch (e: any) {
      setError(e.message || `Failed to ${isEditing ? 'update' : 'create'} receipt`);
    } finally {
      setSaving(false);
    }
  }

  // ── Post-save PDF download ─────────────────────────────────────────────────

  async function handleDownloadPDF() {
    if (!savedReceipt || !settings) return;
    setDownloading(true);
    try {
      const { default: ReceiptPDF } = await import('../components/receipt/ReceiptPDF');
      const clientForPDF = selectedClient
        ? { ...selectedClient }
        : useManualClient && clientNameOverride
        ? { name: clientNameOverride, email: null, address: null }
        : null;
      await downloadPDFFile(
        <ReceiptPDF receipt={{ ...savedReceipt, client: clientForPDF }} client={clientForPDF} template="modern" />,
        `Receipt-${savedReceipt.receipt_number}.pdf`,
        <ReceiptPDF receipt={{ ...savedReceipt, client: clientForPDF }} client={clientForPDF} template="legacy" />,
      );
    } finally {
      setDownloading(false);
    }
  }

  // ── Post-save success screen ───────────────────────────────────────────────

  if (savedReceipt) {
    return (
      <div className="min-h-full bg-gray-50">
        <TopBar hideHelpAndNotifications title="New Payment Receipt" />
        <div className="max-w-lg mx-auto mt-20 text-center px-4">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Receipt Created!</h2>
          <p className="text-gray-500 mb-2">{savedReceipt.receipt_number}</p>
          <p className="text-gray-900 font-semibold text-xl mb-6">{formatCurrency(savedReceipt.amount_received)}</p>

          {/* Email status badge */}
          {emailStatus && (
            <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm mb-6 border ${
              emailStatus.sent
                ? 'bg-green-50 text-green-700 border-green-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}>
              {emailStatus.sent
                ? <CheckCircle size={15} />
                : <AlertCircle size={15} />}
              {emailStatus.sent
                ? `Receipt emailed to ${emailStatus.email}`
                : `Email failed: ${emailStatus.error}`}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button onClick={handleDownloadPDF} disabled={downloading} variant="secondary">
              <Download size={16} className="mr-2" />
              {downloading ? 'Generating PDF…' : 'Download PDF'}
            </Button>
            <Button onClick={() => navigate('/receipts/new')}>Create Another</Button>
            <Button variant="secondary" onClick={() => navigate(linkedProjectId ? `/projects/${linkedProjectId}` : '/receipts')}>{linkedProjectId ? 'Back to Project' : 'View All Receipts'}</Button>
          </div>
        </div>
      </div>
    );
  }

  if (loadingEdit) {
    return (
      <div className="min-h-full bg-gray-50">
        <TopBar hideHelpAndNotifications title="Edit Receipt" />
        <PageSkeleton form />
      </div>
    );
  }

  return (
    <div className="de-page">
      <TopBar
        hideHelpAndNotifications
        title={isEditing ? 'Edit Receipt' : 'New Payment Receipt'}
        actions={
          <button
            className="de-back"
            onClick={() => navigate(linkedProjectId ? `/projects/${linkedProjectId}` : '/receipts')}
          >
            <ArrowLeft size={15} />
            {linkedProjectId ? 'Project' : 'Receipts'}
          </button>
        }
      />
      <div className="de-layout de-receipt">
        <div className="de-fields">
          {linkedProjectId && (
            <Card>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase font-semibold text-gray-400">Project Payment</p>
                  <p className="font-bold text-gray-900 mt-1">{projectName || 'Linked project'}</p>
                  <p className="text-sm text-gray-500 mt-1">{selectedClient?.name || 'Project client'}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold capitalize">
                  {projectPaymentSummary?.payment_state || 'loading'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 mt-4 text-sm">
                <div>
                  <p className="text-xs text-gray-400">Contract</p>
                  <p className="font-semibold">
                    {projectPaymentSummary?.contract_value == null
                      ? '—'
                      : formatCurrency(projectPaymentSummary.contract_value)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Received</p>
                  <p className="font-semibold text-green-700">
                    {formatCurrency(projectPaymentSummary?.total_received || 0)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Outstanding</p>
                  <p className="font-semibold text-amber-700">
                    {projectPaymentSummary?.outstanding == null
                      ? '—'
                      : formatCurrency(projectPaymentSummary.outstanding)}
                  </p>
                </div>
              </div>
            </Card>
          )}

          <Card className="de-card">
            <h2>Receipt details</h2>
            <div className="de-three">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Receipt Number</label>
                <Input
                  aria-label="Receipt number"
                  value={receiptNumber}
                  onChange={e => setReceiptNumber(e.target.value)}
                  placeholder="RCP-2025-0001"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Sub-brand</label>
                <select
                  aria-label="Sub-brand"
                  value={subBrand}
                  onChange={e => setSubBrand(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {SUB_BRANDS.map(b => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Payment Date</label>
                <Input
                  type="date"
                  aria-label="Payment date"
                  value={paymentDate}
                  onChange={e => setPaymentDate(e.target.value)}
                />
              </div>
            </div>
          </Card>

          <Card className="de-card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-700">Client</h3>
              <button
                type="button"
                onClick={() => {
                  setUseManualClient(!useManualClient);
                  setSelectedClient(null);
                  setClientNameOverride('');
                  setClientEmail('');
                  setSendEmail(false);
                }}
                className="de-link"
              >
                {useManualClient ? 'Pick from client list' : 'Enter manually'}
              </button>
            </div>

            {useManualClient ? (
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Client Name</label>
                <Input
                  aria-label="Client name"
                  value={clientNameOverride}
                  onChange={e => setClientNameOverride(e.target.value)}
                  placeholder="Client / company name"
                />
              </div>
            ) : (
              <ClientSelector
                clients={clients}
                selected={selectedClient}
                onSelect={handleClientSelect}
                onClear={() => {
                  setSelectedClient(null);
                  setClientEmail('');
                  setSendEmail(false);
                }}
                onCreateClient={createClient}
              />
            )}

            {/* Email field */}
            <div className="mt-3">
              <label className="block text-xs font-medium text-gray-600 mb-1">
                <span className="flex items-center gap-1.5">
                  <Mail size={12} className="text-gray-400" />
                  Client Email <span className="text-gray-400 font-normal">(for receipt delivery)</span>
                </span>
              </label>
              <input
                type="email"
                aria-label="Client email"
                value={clientEmail}
                onChange={e => {
                  setClientEmail(e.target.value);
                  setSendEmail(false);
                }}
                placeholder="client@example.com"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Send email checkbox — only show if email is entered and not editing */}
            {clientEmail.trim() && !isEditing && (
              <label className="flex items-center gap-2.5 mt-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={e => setSendEmail(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-700"
                />
                <span className="text-sm text-gray-700">Send receipt to client by email after saving</span>
              </label>
            )}
          </Card>
          <Card className="de-card">
            <label htmlFor="receipt-payment-towards" className="block text-sm font-semibold text-gray-700 mb-3">
              Payment Towards <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <select
              id="receipt-payment-towards"
              value={towards}
              onChange={e => setTowards(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select payment stage</option>
              {towards && !PAYMENT_STAGES.some(stage => stage.toLowerCase() === towards.toLowerCase()) && (
                <option value={towards}>{towards}</option>
              )}
              {PAYMENT_STAGES.map(stage => (
                <option key={stage} value={stage.toLowerCase() === towards.toLowerCase() ? towards : stage}>
                  {stage}
                </option>
              ))}
            </select>

            <label className="mt-4 block mb-1" htmlFor="receipt-notes">
              Notes
            </label>
            <textarea
              id="receipt-notes"
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Additional notes…"
            />
          </Card>
        </div>
        <aside className="de-review">
          <div className="de-hero">
            <label htmlFor="receipt-amount">Amount received</label>
            <div className="de-money">
              <span>₹</span>
              <input
                id="receipt-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={e => setAmount(e.target.value)}
              />
            </div>
            {Number(amount) > 0 && Number.isFinite(Number(amount)) && (
              <small>{amountToWords(Number(amount))}</small>
            )}
          </div>
          <div className="de-inner">
            {linkedProjectId && installments.length > 0 && (
              <div className="mb-3">
                <label className="block text-xs font-medium text-gray-600 mb-1">Payment installment</label>
                <select
                  aria-label="Payment installment"
                  value={linkedScheduleItemId || ''}
                  onChange={event => {
                    const installmentId = event.target.value || null;
                    setLinkedScheduleItemId(installmentId);
                    const installment = installments.find(item => item.id === installmentId);
                    if (installment) {
                      setAmount(String(installment.remaining));
                      setTowards(installment.label);
                    }
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">General project balance</option>
                  {installments.map(item => (
                    <option key={item.id} value={item.id} disabled={item.remaining <= 0}>
                      {item.installment_number}. {item.label} — {formatCurrency(item.remaining)} remaining
                    </option>
                  ))}
                </select>
              </div>
            )}

            <h2>Payment mode</h2>
            <div className="de-modes" role="group" aria-label="Payment mode">
              {PAYMENT_MODES.map(mode => (
                <button
                  type="button"
                  key={mode}
                  aria-pressed={paymentMode === mode}
                  onClick={() => setPaymentMode(mode)}
                >
                  {MODE_LABELS[mode]}
                </button>
              ))}
            </div>
            {(paymentMode === 'bank' ||
              paymentMode === 'upi' ||
              paymentMode === 'cheque' ||
              paymentMode === 'razorpay' ||
              paymentMode === 'card') && (
              <div className="mt-3">
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  {paymentMode === 'cheque'
                    ? 'Cheque Number'
                    : paymentMode === 'upi'
                      ? 'UPI Transaction ID'
                      : paymentMode === 'razorpay'
                        ? 'Razorpay Order ID'
                        : 'Reference / Transaction ID'}{' '}
                  <span className="text-gray-400">(optional)</span>
                </label>
                <Input
                  aria-label="Payment reference"
                  value={paymentReference}
                  onChange={e => setPaymentReference(e.target.value)}
                  placeholder={
                    paymentMode === 'cheque'
                      ? 'e.g. 001234'
                      : paymentMode === 'upi'
                        ? 'e.g. 4567890123456789'
                        : 'Transaction reference number'
                  }
                />
              </div>
            )}

            <div className="de-recap">
              <div>
                <span>Received from</span>
                <b>{(useManualClient ? clientNameOverride : selectedClient?.name) || '—'}</b>
              </div>
              <div>
                <span>Delivery</span>
                <b>{sendEmail && clientEmail.trim() && !isEditing ? clientEmail : 'PDF only'}</b>
              </div>
            </div>
            {error && (
              <p role="alert" className="de-alert">
                {error}
              </p>
            )}
            <div className="de-buttons">
              <Button
                variant="outline"
                onClick={() => navigate(linkedProjectId ? `/projects/${linkedProjectId}` : '/receipts')}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving
                  ? sendEmail && clientEmail.trim()
                    ? 'Saving & Sending…'
                    : 'Saving…'
                  : isEditing
                    ? 'Update Receipt'
                    : sendEmail && clientEmail.trim()
                      ? linkedProjectId
                        ? 'Record payment & email receipt'
                        : 'Create & email receipt'
                      : linkedProjectId
                        ? 'Record Payment & Create Receipt'
                        : 'Create Receipt'}
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
