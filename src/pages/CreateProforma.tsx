import './DocumentEditor.css';
import { INDIAN_STATES } from '../types';
import { clientNote, paymentTerms } from '../domain/proformaTerms';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, ArrowLeft, Download, Check } from 'lucide-react';
import { useProforma, generateProformaNumber } from '../hooks/useProforma';
import type { ProformaItem, ProformaInvoice } from '../hooks/useProforma';
import { useClients } from '../hooks/useClients';
import { useBusinessSettings } from '../hooks/useBusinessSettings';
import { useAuth } from '../hooks/useAuth';
import { isInterState } from '../utils/gstCalculations';
import { formatCurrency, toLocalDateString } from '../utils/formatters';
import type { Client } from '../types';
import { ClientSelector } from '../components/invoice/ClientSelector';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { supabase } from '../lib/supabase';
import { amountToWords } from '../utils/amountToWords';
import { downloadPDF as downloadPDFFile } from '../utils/downloadPDF';
import {
  calculateProformaItemAmount,
  calculateProformaTotals,
  validateProformaDiscount,
} from '../domain/proformaCalculations';
import { normalizeProformaDiscount } from '../domain/proformaCompatibility';

// ── Types ──────────────────────────────────────────────────────────────────────

interface LineItemRow {
  description: string;
  quantity: string;
  unit: string;
  rate: string;
}

interface ProformaSourceItem {
  description?: string;
  quantity?: number;
  unit?: string;
  rate?: number;
}

interface QuotationOption {
  id: string;
  quotation_number: string;
  title: string;
  project_id: string | null;
  total_amount: number;
  status: string;
  client?: { name: string } | null;
}

// ── Constants ──────────────────────────────────────────────────────────────────

const defaultItem: LineItemRow = { description: '', quantity: '1', unit: 'Nos', rate: '' };

const GST_RATE_OPTIONS = [0, 5, 12, 18, 28];

const SUB_BRANDS = ['Ritera Publishing', 'Ratixinfo Tech'];

// ── Component ──────────────────────────────────────────────────────────────────

export function CreateProforma() {
  const navigate = useNavigate();
  const params = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isEditing = Boolean(params.id);
  const prefillQuotationId = searchParams.get('quotation_id');

  const { user } = useAuth();
  const { createProforma, updateProforma } = useProforma({ enabled: false });
  const { clients, createClient } = useClients();
  const { settings } = useBusinessSettings();

  // ── Proforma Details ──
  const [proformaNumber, setProformaNumber] = useState('');
  const [proformaDate, setProformaDate] = useState(toLocalDateString());
  const [dueDate, setDueDate] = useState('');
  const [subBrand, setSubBrand] = useState('Ritera Publishing');
  const [company, setCompany] = useState<'ritera' | 'ratix' | 'infinity'>('ritera');

  // ── Client ──
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [useManualClient, setUseManualClient] = useState(false);
  const [clientNameOverride, setClientNameOverride] = useState('');
  const [clientEmailOverride, setClientEmailOverride] = useState('');

  // ── Linked Document ──
  const [linkedQuotationId, setLinkedQuotationId] = useState<string | null>(null);
  const [linkedProjectId, setLinkedProjectId] = useState<string | null>(null);
  const [quotationOptions, setQuotationOptions] = useState<QuotationOption[]>([]);

  // ── Line Items ──
  const [items, setItems] = useState<LineItemRow[]>([{ ...defaultItem }]);

  // ── Discount ──
  const [discountType, setDiscountType] = useState<'flat' | 'percent'>('percent');
  const [discountValue, setDiscountValue] = useState('');

  // ── GST Options ──
  const [includeGst, setIncludeGst] = useState(true);
  const [gstRate, setGstRate] = useState(18);
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = useState('33');

  // ── Notes ──
  const [notes, setNotes] = useState('');

  // ── UI State ──
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadingEdit, setLoadingEdit] = useState(isEditing);
  const [savedProforma, setSavedProforma] = useState<ProformaInvoice | null>(null);
  const [downloading, setDownloading] = useState(false);

  // ── Derived Totals ──
  const subtotal = items.reduce((sum, item) => {
    const quantity = Math.max(parseFloat(item.quantity) || 0, 0);
    const rate = Math.max(parseFloat(item.rate) || 0, 0);
    return sum + calculateProformaItemAmount(quantity, rate);
  }, 0);
  const parsedDiscountValue = discountValue.trim() === '' ? 0 : Number(discountValue);
  const discountError = validateProformaDiscount(subtotal, discountType, parsedDiscountValue);
  const isIGST = isInterState(placeOfSupplyCode);
  const totals = calculateProformaTotals({
    subtotal,
    discountType,
    discountValue: discountError ? 0 : parsedDiscountValue,
    includeGst,
    gstRate,
    isIgst: isIGST,
  });
  const { discountAmount, taxableValue, cgstAmount, sgstAmount, igstAmount, totalAmount } = totals;
  const selectedQuotation = quotationOptions.find((quotation) => quotation.id === linkedQuotationId) || null;

  // ── Generate proforma number ──
  useEffect(() => {
    if (!isEditing) {
      generateProformaNumber()
        .then(setProformaNumber)
        .catch(() => {});
    }
  }, [isEditing]);

  // ── Load quotation options ──
  useEffect(() => {
    supabase
      .from('quotations')
      .select('id, quotation_number, title, project_id, total_amount, status, client:clients(name)')
      .order('date', { ascending: false })
      .limit(100)
      .then(({ data }) => setQuotationOptions((data || []) as unknown as QuotationOption[]));
  }, []);

  // ── Pre-fill from quotation URL param ──
  useEffect(() => {
    if (!prefillQuotationId || isEditing) return;

    async function loadQuotation() {
      const { data } = await supabase
        .from('quotations')
        .select('*, client:clients(*)')
        .eq('id', prefillQuotationId)
        .single();
      if (!data) return;

      if (data.project_id && data.status !== 'approved') {
        setError('Project quotations must be approved before creating a proforma.');
        return;
      }

      setLinkedQuotationId(data.id);
      setLinkedProjectId(data.project_id || null);
      setSubBrand(data.sub_brand || 'Ritera Publishing');
      setCompany(data.company || (data.sub_brand === 'Ratixinfo Tech' ? 'ratix' : 'ritera'));
      setIncludeGst(data.include_gst ?? true);
      setGstRate(data.gst_rate ?? 18);
      setDiscountType((data.discount_type as 'flat' | 'percent') || 'percent');
      setDiscountValue(data.discount_value > 0 ? String(data.discount_value) : '');
      if (data.is_igst) setPlaceOfSupplyCode('inter');

      if (data.client) {
        setSelectedClient(data.client);
        setUseManualClient(false);
        if (data.client.state_code) setPlaceOfSupplyCode(data.client.state_code);
      } else if (data.client_name_override) {
        setUseManualClient(true);
        setClientNameOverride(data.client_name_override || '');
        setClientEmailOverride(data.client_email_override || '');
      }

      // Restore items (non-Ritera quotations have items array)
      if (Array.isArray(data.items) && data.items.length > 0) {
        setItems(
          (data.items as ProformaSourceItem[]).map((it) => ({
            description: it.description || '',
            quantity: String(it.quantity ?? 1),
            unit: it.unit || 'Nos',
            rate: String(it.rate ?? 0),
          })),
        );
      }
    }

    loadQuotation();
  }, [prefillQuotationId, isEditing]);

  // ── Load existing proforma for edit ──
  useEffect(() => {
    if (!isEditing || !params.id) return;

    async function loadProforma() {
      setLoadingEdit(true);
      try {
        const { data, error: fetchError } = await supabase
          .from('proforma_invoices')
          .select('*, client:clients(*)')
          .eq('id', params.id)
          .single();
        if (fetchError) throw fetchError;
        if (!data) return;

        const proforma = normalizeProformaDiscount(data as ProformaInvoice);

        setProformaNumber(proforma.proforma_number || '');
        setProformaDate(proforma.date || '');
        setDueDate(proforma.due_date || '');
        setSubBrand(proforma.sub_brand);
        setCompany(proforma.company || (proforma.sub_brand === 'Ratixinfo Tech' ? 'ratix' : 'ritera'));
        setLinkedQuotationId(proforma.quotation_id || null);
        setLinkedProjectId(proforma.project_id || null);
        setIncludeGst(proforma.include_gst);
        setGstRate(proforma.gst_rate);
        setDiscountType(proforma.discount_type || 'percent');
        setDiscountValue(Number(proforma.discount_value || 0) > 0 ? String(proforma.discount_value) : '');
        setPlaceOfSupplyCode(
          proforma.is_igst
            ? data.client?.state_code && data.client.state_code !== '33'
              ? data.client.state_code
              : 'inter'
            : '33',
        );
        setNotes(clientNote(proforma.notes));

        if (Array.isArray(proforma.items) && proforma.items.length > 0) {
          setItems(
            (proforma.items as ProformaSourceItem[]).map((it) => ({
              description: it.description || '',
              quantity: String(it.quantity ?? 1),
              unit: it.unit || 'Nos',
              rate: String(it.rate ?? 0),
            })),
          );
        }

        if (proforma.client) {
          setSelectedClient(proforma.client as Client);
          setUseManualClient(false);
        } else if (proforma.client_name_override) {
          setUseManualClient(true);
          setClientNameOverride(proforma.client_name_override || '');
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Failed to load proforma');
      } finally {
        setLoadingEdit(false);
      }
    }

    loadProforma();
  }, [isEditing, params.id]);

  // ── Line item helpers ──
  function updateItem(index: number, field: keyof LineItemRow, value: string) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  }
  function addItem() {
    setItems((prev) => [...prev, { ...defaultItem }]);
  }
  function removeItem(index: number) {
    if (items.length > 1) setItems((prev) => prev.filter((_, i) => i !== index));
  }

  // ── Submit ─────────────────────────────────────────────────────────────────

  function pricingIssue() {
    if (dueDate && proformaDate && dueDate < proformaDate) return 'The due date cannot precede the issue date.';
    if (items.some((i) => !i.description.trim() && i.rate.trim()))
      return 'Add a description to every priced item.';
    if (
      items.some(
        (i) =>
          i.description.trim() &&
          (!(Number(i.quantity) > 0) || !i.rate.trim() || Number(i.rate) < 0 || !Number.isFinite(Number(i.rate))),
      )
    )
      return 'Enter a positive quantity and a rate for each item. Use 0 for a free item.';
    return discountError;
  }

  async function handleSave(status: 'draft' | 'sent') {
    setError('');
    if (!proformaNumber.trim()) {
      setError('Proforma number is required.');
      return;
    }
    if (!useManualClient && !selectedClient) {
      setError('Please select a client or enter client details manually.');
      return;
    }
    if (useManualClient && !clientNameOverride.trim()) {
      setError('Client name is required.');
      return;
    }

    const validItems = items.filter((i) => i.description.trim());
    if (validItems.length === 0) {
      setError('At least one line item with a description is required.');
      return;
    }
    const issue = pricingIssue();
    if (issue) {
      setError(issue);
      return;
    }

    const proformaItems: ProformaItem[] = validItems.map((item) => ({
      description: item.description,
      quantity: parseFloat(item.quantity) || 0,
      unit: item.unit,
      rate: parseFloat(item.rate) || 0,
      amount: calculateProformaItemAmount(parseFloat(item.quantity) || 0, parseFloat(item.rate) || 0),
    }));

    const payload = {
      proforma_number: proformaNumber,
      date: proformaDate,
      due_date: dueDate || null,
      client_id: !useManualClient && selectedClient ? selectedClient.id : null,
      client_name_override: useManualClient ? clientNameOverride : null,
      sub_brand: subBrand,
      company,
      quotation_id: linkedQuotationId || null,
      project_id: linkedProjectId || null,
      payment_status: 'pending' as const,
      items: proformaItems,
      include_gst: includeGst,
      gst_rate: gstRate,
      taxable_value: taxableValue,
      cgst_amount: cgstAmount,
      sgst_amount: sgstAmount,
      igst_amount: igstAmount,
      is_igst: isIGST,
      total_amount: totalAmount,
      discount_type: discountType,
      discount_value: parsedDiscountValue,
      discount_amount: discountAmount,
      status,
      notes: notes.trim() || null,
      created_by: user?.id || '',
    };

    setSaving(true);
    try {
      if (isEditing && params.id) {
        await updateProforma(params.id, payload);
        navigate('/proforma');
      } else {
        const created = await createProforma(payload);
        setSavedProforma(created);
      }
    } catch (e: unknown) {
      const message =
        e instanceof Error
          ? e.message
          : typeof e === 'object' && e !== null && 'message' in e && typeof e.message === 'string'
            ? e.message
            : `Failed to ${isEditing ? 'update' : 'create'} proforma`;
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  // ── Post-save PDF download ─────────────────────────────────────────────────

  async function handleDownloadPDF() {
    if (!savedProforma || !settings) return;
    setDownloading(true);
    try {
      const { ProformaPDF } = await import('../components/proforma/ProformaPDF');
      const clientForPDF = selectedClient
        ? { ...selectedClient }
        : useManualClient && clientNameOverride
          ? {
              name: clientNameOverride,
              email: clientEmailOverride || null,
              phone: null,
              address: '',
              state: '',
              gstin: null,
            }
          : null;
      const proformaForPDF = { ...savedProforma, client: clientForPDF, quotation: selectedQuotation };
      await downloadPDFFile(
        <ProformaPDF proforma={proformaForPDF} businessSettings={settings} template="modern" />,
        `Proforma-${savedProforma.proforma_number}.pdf`,
        <ProformaPDF proforma={proformaForPDF} businessSettings={settings} template="legacy" />,
      );
    } catch {
      setError('PDF generation failed. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  async function handlePreviewPDF() {
    setError('');
    if (!settings) {
      setError('Business settings are still loading.');
      return;
    }
    if (!useManualClient && !selectedClient) {
      setError('Select a client before previewing the PDF.');
      return;
    }
    if (useManualClient && !clientNameOverride.trim()) {
      setError('Client name is required.');
      return;
    }
    const issue = pricingIssue();
    if (issue) {
      setError(issue);
      return;
    }
    const validItems = items.filter((item) => item.description.trim());
    if (validItems.length === 0) {
      setError('Add at least one line item before previewing the PDF.');
      return;
    }

    const previewClient =
      selectedClient ||
      (useManualClient
        ? {
            id: 'preview-client',
            name: clientNameOverride.trim(),
            email: clientEmailOverride.trim() || null,
            phone: null,
            address: '',
            state: '',
            state_code: '',
            gstin: null,
            created_at: '',
          }
        : null);
    const preview: ProformaInvoice = {
      id: 'preview',
      proforma_number: proformaNumber || 'DRAFT',
      date: proformaDate || null,
      due_date: dueDate || null,
      client_id: selectedClient?.id || null,
      client_name_override: useManualClient ? clientNameOverride.trim() : null,
      client: previewClient,
      sub_brand: subBrand,
      company,
      quotation_id: linkedQuotationId,
      project_id: linkedProjectId,
      quotation: selectedQuotation
        ? {
            quotation_number: selectedQuotation.quotation_number,
            title: selectedQuotation.title,
            status: selectedQuotation.status,
            total_amount: selectedQuotation.total_amount,
          }
        : null,
      items: validItems.map((item) => ({
        description: item.description.trim(),
        quantity: parseFloat(item.quantity) || 0,
        unit: item.unit || 'Nos',
        rate: parseFloat(item.rate) || 0,
        amount: calculateProformaItemAmount(parseFloat(item.quantity) || 0, parseFloat(item.rate) || 0),
      })),
      taxable_value: taxableValue,
      include_gst: includeGst,
      gst_rate: gstRate,
      cgst_amount: cgstAmount,
      sgst_amount: sgstAmount,
      igst_amount: igstAmount,
      is_igst: isIGST,
      total_amount: totalAmount,
      discount_type: discountType,
      discount_value: parsedDiscountValue,
      discount_amount: discountAmount,
      notes: notes.trim() || null,
      payment_status: 'pending',
      status: 'draft',
      created_at: new Date().toISOString(),
      created_by: user?.id || '',
    };

    setDownloading(true);
    try {
      const { ProformaPDF } = await import('../components/proforma/ProformaPDF');
      await downloadPDFFile(
        <ProformaPDF proforma={preview} businessSettings={settings} template="modern" />,
        `Proforma-${preview.proforma_number || 'Preview'}.pdf`,
        <ProformaPDF proforma={preview} businessSettings={settings} template="legacy" />,
      );
    } catch {
      setError('PDF generation failed. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  // ── Post-save success screen ───────────────────────────────────────────────

  if (savedProforma) {
    return (
      <div className="min-h-full bg-slate-50/70">
        <TopBar hideHelpAndNotifications title={isEditing ? 'Edit Proforma' : 'New Proforma Invoice'} />
        <div className="max-w-lg mx-auto mt-20 text-center px-4">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Proforma saved</h2>
          <p className="text-gray-500 mb-8">
            {savedProforma.proforma_number} was saved as {savedProforma.status}. No email was sent.
          </p>
          {error && (
            <p role="alert" className="de-alert">
              {error}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button onClick={handleDownloadPDF} disabled={downloading} variant="secondary">
              <Download size={16} className="mr-2" />
              {downloading ? 'Generating PDF…' : 'Download PDF'}
            </Button>
            <Button onClick={() => window.location.assign('/proforma/new')}>
              <Plus size={16} className="mr-2" />
              Create Another
            </Button>
            <Button variant="secondary" onClick={() => navigate('/proforma')}>
              View All Proformas
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (loadingEdit) {
    return (
      <div className="min-h-full bg-slate-50/70">
        <TopBar hideHelpAndNotifications title="Edit Proforma Invoice" />
        <PageSkeleton form />
      </div>
    );
  }

  const busy = saving || downloading;
  return (
    <div className="de-page">
      <TopBar
        hideHelpAndNotifications
        title={isEditing ? 'Edit Proforma Invoice' : 'New Proforma Invoice'}
        actions={
          <button className="de-back" onClick={() => navigate('/proforma')}>
            <ArrowLeft size={15} />
            Proformas
          </button>
        }
      />
      <div className="de-layout">
        <div className="de-fields">
          <Card className="de-card">
            <h2>Proforma details</h2>
            <div className="grid grid-cols-2 gap-3 @min-[1100px]/editor:grid-cols-4 de-item">
              <label>
                Proforma no.
                <input value={proformaNumber} onChange={(e) => setProformaNumber(e.target.value)} />
              </label>
              <label>
                Billing brand
                <select
                  value={subBrand}
                  onChange={(e) => {
                    setSubBrand(e.target.value);
                    setCompany(e.target.value === 'Ratixinfo Tech' ? 'ratix' : 'ritera');
                  }}
                >
                  {SUB_BRANDS.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </label>
              <label>
                Issue date
                <input type="date" value={proformaDate} onChange={(e) => setProformaDate(e.target.value)} />
              </label>
              <label>
                Due date <span className="de-hint">(optional)</span>
                <input
                  type="date"
                  min={proformaDate}
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </label>
            </div>
          </Card>
          <Card className="de-card">
            <div className="de-pair">
              <div className="min-w-0">
                <div className="de-title">
                  <h2>Client</h2>
                  <button
                    className="de-link"
                    onClick={() => {
                      setUseManualClient(!useManualClient);
                      setSelectedClient(null);
                      setClientNameOverride('');
                      setClientEmailOverride('');
                    }}
                  >
                    {useManualClient ? 'Use saved client' : 'Enter manually'}
                  </button>
                </div>

                {useManualClient ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Client Name</label>
                      <Input
                        value={clientNameOverride}
                        onChange={(e) => setClientNameOverride(e.target.value)}
                        placeholder="Client / company name"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Email <span className="text-gray-400">(optional)</span>
                      </label>
                      <Input
                        type="email"
                        value={clientEmailOverride}
                        onChange={(e) => setClientEmailOverride(e.target.value)}
                        placeholder="client@email.com"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <ClientSelector
                      clients={clients}
                      selected={selectedClient}
                      onSelect={(c) => {
                        setSelectedClient(c);
                        if (c.state_code) setPlaceOfSupplyCode(c.state_code);
                      }}
                      onClear={() => setSelectedClient(null)}
                      onCreateClient={createClient}
                    />
                    {selectedClient && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-gray-500 px-1">
                        <span>{selectedClient.email || 'No email provided'}</span>
                        <span>{selectedClient.state || 'State not provided'}</span>
                        <span className="sm:text-right">{subBrand}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <div className="de-title">
                  <h2>
                    Linked quotation <span>(optional)</span>
                  </h2>
                </div>
                <select
                  aria-label="Linked quotation"
                  value={linkedQuotationId || ''}
                  onChange={(e) => {
                    const quotationId = e.target.value || null;
                    setLinkedQuotationId(quotationId);
                    setLinkedProjectId(
                      quotationOptions.find((quotation) => quotation.id === quotationId)?.project_id || null,
                    );
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">— None —</option>
                  {quotationOptions.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.quotation_number} — {q.title}
                    </option>
                  ))}
                </select>
                {selectedQuotation && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
                    <div>
                      <p className="text-xs text-gray-400">Quotation</p>
                      <p className="font-semibold text-gray-800">{selectedQuotation.quotation_number}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400">Client</p>
                      <p className="font-medium text-gray-700">{selectedQuotation.client?.name || 'Not linked'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400">Project</p>
                      <p className="font-medium text-gray-700 truncate">{selectedQuotation.title || 'Untitled'}</p>
                    </div>
                    <div className="sm:text-left">
                      <p className="text-xs text-gray-400">Total / status</p>
                      <p className="font-semibold text-gray-800">
                        {formatCurrency(selectedQuotation.total_amount)} · {selectedQuotation.status}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Card>
          <Card className="de-card">
            <div className="de-title">
              <h2>Package &amp; services</h2>
              <button className="de-link" onClick={addItem}>
                <Plus size={15} />
                Add item
              </button>
            </div>
            <div className="de-stack">
              {items.map((item, i) => (
                <fieldset className="de-item" key={i}>
                  <div className="de-item-head">
                    <label>
                      Description
                      <input
                        placeholder="Package name or service"
                        value={item.description}
                        onChange={(e) => updateItem(i, 'description', e.target.value)}
                      />
                    </label>
                    {items.length > 1 && (
                      <button aria-label={'Remove item ' + (i + 1)} onClick={() => removeItem(i)}>
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                  <div className="de-quantities">
                    <label>
                      Quantity
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => updateItem(i, 'quantity', e.target.value)}
                      />
                    </label>
                    <label>
                      Unit
                      <input value={item.unit} onChange={(e) => updateItem(i, 'unit', e.target.value)} />
                    </label>
                    <label>
                      Rate (₹)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={item.rate}
                        onChange={(e) => updateItem(i, 'rate', e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="de-line-total">
                    Item total
                    <b>
                      {formatCurrency(
                        calculateProformaItemAmount(
                          Math.max(0, Number(item.quantity) || 0),
                          Math.max(0, Number(item.rate) || 0),
                        ),
                      )}
                    </b>
                  </div>
                </fieldset>
              ))}
            </div>
          </Card>
          <Card className="de-card">
            <div className="de-title">
              <h2>Discount &amp; GST</h2>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="accent-emerald-700"
                  checked={includeGst}
                  onChange={(e) => setIncludeGst(e.target.checked)}
                />
                Include GST
              </label>
            </div>
            <div className="de-pair de-item">
              <div>
                <label htmlFor="prf-discount">Discount {includeGst ? 'before GST' : ''}</label>
                <div className="flex gap-2">
                  <input
                    id="prf-discount"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                  />
                  <select
                    aria-label="Discount type"
                    style={{ width: 78 }}
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'flat' | 'percent')}
                  >
                    <option value="percent">%</option>
                    <option value="flat">₹</option>
                  </select>
                </div>
                {discountError && (
                  <p role="alert" className="de-alert">
                    {discountError}
                  </p>
                )}
              </div>
              {includeGst && (
                <label>
                  Place of supply
                  <select value={placeOfSupplyCode} onChange={(e) => setPlaceOfSupplyCode(e.target.value)}>
                    {placeOfSupplyCode === 'inter' && <option value="inter">Inter-state (IGST)</option>}
                    {INDIAN_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.name} ({st.code})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {includeGst && (
              <div className="de-modes mt-4" role="group" aria-label="GST rate">
                <span className="text-xs text-slate-600 mr-2">GST rate</span>
                {GST_RATE_OPTIONS.map((r) => (
                  <button key={r} aria-pressed={gstRate === r} onClick={() => setGstRate(r)}>
                    {r}%
                  </button>
                ))}
              </div>
            )}
          </Card>
          <Card className="de-card">
            <div className="de-title">
              <h2>
                Client notes <span>(optional)</span>
              </h2>
            </div>
            <textarea
              aria-label="Client notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add agreed instalment amounts, dates or other terms for the PDF…"
            />
          </Card>
        </div>
        <aside className="de-review">
          <div className="de-hero" aria-live="polite">
            <span>Full package total</span>
            <strong>{discountError ? '—' : formatCurrency(totalAmount)}</strong>
            <small>
              {includeGst ? 'Includes ' + formatCurrency(totals.totalGst) + ' GST' : 'GST excluded'}
              {discountAmount > 0 ? ' · ' + formatCurrency(discountAmount) + ' discount' : ''}
            </small>
          </div>
          <div className="de-inner">
            <h2>Price breakdown</h2>
            <div className="de-lines">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <b>{formatCurrency(subtotal)}</b>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>
                  Discount{' '}
                  {discountType === 'percent' && discountAmount > 0 ? '(' + parsedDiscountValue + '%)' : ''}
                </span>
                <b>
                  {discountAmount > 0 ? '−' : ''}
                  {formatCurrency(discountAmount)}
                </b>
              </div>
              {includeGst && (
                <>
                  <div className="flex justify-between">
                    <span>Taxable value</span>
                    <b>{formatCurrency(taxableValue)}</b>
                  </div>
                  {(isIGST
                    ? [['IGST', igstAmount]]
                    : [
                        ['CGST', cgstAmount],
                        ['SGST', sgstAmount],
                      ]
                  ).map(([label, value]) => (
                    <div key={label} className="flex justify-between">
                      <span>
                        {label} · {isIGST ? gstRate : gstRate / 2}%
                      </span>
                      <b>{formatCurrency(Number(value))}</b>
                    </div>
                  ))}
                </>
              )}
            </div>
            {!discountError && (
              <p className="de-hint border-t border-slate-200 pt-3">{amountToWords(totalAmount)}</p>
            )}
            <div className="mt-4 rounded-xl bg-emerald-50/70 p-3 text-xs leading-5 text-emerald-950">
              <b>Payment terms on the PDF</b>
              <p>{paymentTerms(includeGst).join(' ')}</p>
            </div>
            {error && (
              <p className="de-alert" role="alert">
                {error}
              </p>
            )}
            <Button className="w-full mt-4" variant="outline" disabled={busy} onClick={handlePreviewPDF}>
              <Download size={15} />
              {downloading ? 'Generating…' : 'Download preview'}
            </Button>
            <div className="de-buttons" style={{ marginTop: 10 }}>
              <Button variant="secondary" disabled={busy} onClick={() => handleSave('draft')}>
                Save draft
              </Button>
              <Button disabled={busy} onClick={() => handleSave('sent')}>
                <Check size={15} />
                Mark as sent
              </Button>
            </div>
            <p className="de-hint text-center">Marking as sent won’t email the client.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
