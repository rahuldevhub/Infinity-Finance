import './DocumentEditor.css';
import { PageSkeleton } from '../components/ui/PageSkeleton';
/* eslint-disable @typescript-eslint/no-explicit-any -- Existing form integrates polymorphic Supabase document payloads. */
import { useState, useEffect } from 'react';
import { COMPANY_LABELS } from '../domain/company';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Plus, Trash2, ArrowLeft } from 'lucide-react';
import { useInvoices } from '../hooks/useInvoices';
import { useClients } from '../hooks/useClients';
import { useBusinessSettings } from '../hooks/useBusinessSettings';
import { useAuth } from '../hooks/useAuth';
import type { Client, InvoiceItem } from '../types';
import { INDIAN_STATES, GST_RATES } from '../types';
import { isInterState } from '../utils/gstCalculations';
import { generateDocNumber } from '../utils/documentNumber';
import { formatCurrency, toLocalDateString } from '../utils/formatters';
import { ClientSelector } from '../components/invoice/ClientSelector';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import {
  calculateFinalInvoice,
  calculateInvoiceSettlement,
  validateInvoiceDiscount,
} from '../domain/invoiceCalculations';
import type { InvoiceDiscountType, SettlementReceipt } from '../domain/invoiceCalculations';
import { normalizeInvoiceDiscount } from '../domain/invoiceCompatibility';
import type { Invoice } from '../types';

interface LineItemRow {
  description: string;
  hsn_sac: string;
  quantity: string;
  unit: string;
  rate: string;
  gst_rate: number;
}

interface NonGSTLineItemRow {
  description: string;
  quantity: string;
  unit: string;
  rate: string;
}

const defaultItem: LineItemRow = {
  description: '', hsn_sac: '', quantity: '1', unit: 'Nos', rate: '', gst_rate: 18,
};

const defaultNonGSTItem: NonGSTLineItemRow = {
  description: '', quantity: '1', unit: 'Nos', rate: '',
};

const DEFAULT_FINAL_INVOICE_NOTES = 'Thank you for choosing Ritera Publishing. This tax invoice is issued for the services provided as described above.';

export function CreateInvoice() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: editId } = useParams<{ id?: string }>();
  const isEditing = Boolean(editId);
  const { user } = useAuth();
  const { createInvoice, updateInvoice } = useInvoices({ enabled: false });
  const { clients, createClient } = useClients();
  const { settings } = useBusinessSettings();

  // Read invoice type from URL param (passed from Invoices tab)
  const urlParams = new URLSearchParams(location.search);
  const initialType = urlParams.get('type') === 'non_gst' ? 'non_gst' : 'gst';
  const prefillProjectId = urlParams.get('project_id');

  const [invoiceType, setInvoiceType] = useState<'gst' | 'non_gst'>(initialType);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [pending, setPending] = useState(!prefillProjectId && urlParams.get('payment') === 'pending');
  const [dueDate, setDueDate] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(toLocalDateString());
  const [subBrand, setSubBrand] = useState('Ritera Publishing');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [billTo, setBillTo] = useState({ name: '', gstin: '', address: '', stateCode: '33', email: '', phone: '' });
  const [linkedProjectId, setLinkedProjectId] = useState<string | null>(prefillProjectId);
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = useState('33');
  const [items, setItems] = useState<LineItemRow[]>([{ ...defaultItem }]);
  const [nonGstItems, setNonGstItems] = useState<NonGSTLineItemRow[]>([{ ...defaultNonGSTItem }]);
  const [discountType, setDiscountType] = useState<InvoiceDiscountType>('percent');
  const [discountValue, setDiscountValue] = useState('');
  const [settlementReceipts, setSettlementReceipts] = useState<SettlementReceipt[]>([]);
  const [notes, setNotes] = useState(DEFAULT_FINAL_INVOICE_NOTES);
  function changeBillingBrand(nextBrand: string) {
    setSubBrand(nextBrand);
    setNotes(current => current === DEFAULT_FINAL_INVOICE_NOTES.replace('Ritera Publishing', subBrand)
      ? DEFAULT_FINAL_INVOICE_NOTES.replace('Ritera Publishing', nextBrand)
      : current);
  }

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadingEdit, setLoadingEdit] = useState(isEditing);

  useEffect(() => {
    if (!isEditing) {
      generateDocNumber(invoiceType === 'non_gst' ? 'REC' : 'INV')
        .then(setInvoiceNumber)
        .catch((numberError: unknown) => setError(numberError instanceof Error ? numberError.message : 'Invoice number could not be generated.'));
    }
  }, [isEditing, invoiceType]);

  useEffect(() => {
    if (!prefillProjectId || isEditing) return;
    async function loadProject() {
      const { data, error: projectError } = await supabase
        .from('projects')
        .select('id, name, status, sub_brand, company, approved_commercial_snapshot, client:clients(*)')
        .eq('id', prefillProjectId)
        .single();
      if (projectError || !data) {
        setError(projectError?.message || 'Project could not be loaded.');
        return;
      }
      setLinkedProjectId(data.id);
      const { data: paymentSummary, error: summaryError } = await supabase.rpc('project_payment_summary_json', { p_project_id: data.id });
      if (summaryError) {
        setError(summaryError.message);
        return;
      }
      if (data.status !== 'completed' || !data.approved_commercial_snapshot || paymentSummary?.payment_state !== 'paid') {
        setError('Final invoice is locked until the approved project is completed and every installment is fully paid.');
        return;
      }
      if (data.sub_brand) setSubBrand(data.sub_brand);
      const snapshot = data.approved_commercial_snapshot as {
        package?: { packageName?: string };
        commercials?: { taxableAmount?: number; gstRate?: number; isIgst?: boolean };
      };
      const commercials = snapshot.commercials;
      if (commercials) {
        const taxable = Number(commercials.taxableAmount || 0);
        setInvoiceType('gst');
        setItems([{
          description: `${snapshot.package?.packageName || data.name} — ${data.name}`,
          hsn_sac: '', quantity: '1', unit: 'Project', rate: String(taxable),
          gst_rate: Number(commercials.gstRate || 0),
        }]);
        if (commercials.isIgst) setPlaceOfSupplyCode('07');
        setNotes('Final invoice generated from the approved commercial snapshot.');
      }
      const projectClient = Array.isArray(data.client) ? data.client[0] : data.client;
      if (projectClient) {
        setSelectedClient(projectClient);
        setBillTo({
          name: projectClient.name || '', gstin: projectClient.gstin || '', address: projectClient.address || '',
          stateCode: projectClient.state_code || '33', email: projectClient.email || '', phone: projectClient.phone || '',
        });
        if (projectClient.state_code) {
          setPlaceOfSupplyCode(projectClient.state_code);
        }
      }
    }
    void loadProject();
  }, [isEditing, prefillProjectId]);

  // Load existing invoice for edit
  useEffect(() => {
    if (!isEditing || !editId) return;
    async function load() {
      setLoadingEdit(true);
      try {
        const { data, error: err } = await supabase
          .from('invoices')
          .select('*, client:clients(*)')
          .eq('id', editId)
          .single();
        if (err) throw err;
        if (!data) return;
        const invoice = normalizeInvoiceDiscount(data as Invoice);
        setInvoiceType(invoice.invoice_type || 'gst');
        setLinkedProjectId(invoice.project_id || null);
        setInvoiceNumber(invoice.invoice_number);
        setInvoiceDate(invoice.invoice_date);
        setDueDate(invoice.due_date || '');
        setSubBrand(invoice.sub_brand || 'Ritera Publishing');
        setPlaceOfSupplyCode(invoice.place_of_supply_code || '33');
        setBillTo({
          name: invoice.client_name_override || invoice.client?.name || '',
          gstin: invoice.client_gstin_override ?? invoice.client?.gstin ?? '',
          address: invoice.billing_address_override || invoice.client?.address || '',
          stateCode: invoice.place_of_supply_code || invoice.client?.state_code || '33',
          email: invoice.client_email_override ?? invoice.client?.email ?? '',
          phone: invoice.client_phone_override ?? invoice.client?.phone ?? '',
        });
        setNotes(invoice.notes ?? DEFAULT_FINAL_INVOICE_NOTES);
        setDiscountType(invoice.discount_type || 'percent');
        setDiscountValue(Number(invoice.discount_value || 0) > 0 ? String(invoice.discount_value) : '');
        if (invoice.client) setSelectedClient({ ...invoice.client, id: invoice.client_id } as Client);
        if (invoice.invoice_type === 'non_gst') {
          setNonGstItems((invoice.items || []).map((item: any) => ({
            description: item.description,
            quantity: String(item.quantity),
            unit: item.unit,
            rate: String(item.rate),
          })));
        } else {
          setItems((invoice.items || []).map((item: any) => ({
            description: item.description,
            hsn_sac: item.hsn_sac || '',
            quantity: String(item.quantity),
            unit: item.unit,
            rate: String(item.rate),
            gst_rate: item.gst_rate || 18,
          })));
        }
      } catch (e: any) {
        setError(e.message || 'Failed to load invoice');
      } finally {
        setLoadingEdit(false);
      }
    }
    load();
  }, [isEditing, editId]);

  useEffect(() => {
    if (!editId && !linkedProjectId) return;
    async function loadSettlement() {
      const filters = [
        editId ? `invoice_id.eq.${editId}` : '',
        linkedProjectId ? `project_id.eq.${linkedProjectId}` : '',
      ].filter(Boolean).join(',');
      const query = await supabase
        .from('payment_receipts')
        .select('amount_received, is_void')
        .or(filters);
      if (query.error?.code === '42703' || query.error?.code === 'PGRST204') {
        const legacyQuery = await supabase.from('payment_receipts').select('amount_received').or(filters);
        if (!legacyQuery.error) setSettlementReceipts((legacyQuery.data || []) as SettlementReceipt[]);
      } else if (!query.error) {
        setSettlementReceipts((query.data || []) as SettlementReceipt[]);
      }
    }
    void loadSettlement();
  }, [editId, linkedProjectId]);

  const placeOfSupply = INDIAN_STATES.find(s => s.code === placeOfSupplyCode);
  const igst = isInterState(placeOfSupplyCode);

  // GST item helpers
  function updateItem(index: number, field: keyof LineItemRow, value: string | number) {
    setItems(prev => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
  }

  function addItem() {
    setItems(prev => [...prev, { ...defaultItem }]);
  }

  function removeItem(index: number) {
    setItems(prev => prev.filter((_, i) => i !== index));
  }

  // Non-GST item helpers
  function updateNonGSTItem(index: number, field: keyof NonGSTLineItemRow, value: string) {
    setNonGstItems(prev => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
  }

  function addNonGSTItem() {
    setNonGstItems(prev => [...prev, { ...defaultNonGSTItem }]);
  }

  function removeNonGSTItem(index: number) {
    setNonGstItems(prev => prev.filter((_, i) => i !== index));
  }

  const activeRows = invoiceType === 'gst'
    ? items.map((item) => ({ ...item, quantity: Number(item.quantity) || 0, rate: Number(item.rate) || 0 }))
    : nonGstItems.map((item) => ({ ...item, hsn_sac: '', gst_rate: 0, quantity: Number(item.quantity) || 0, rate: Number(item.rate) || 0 }));
  const subtotal = activeRows.reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const parsedDiscountValue = discountValue.trim() ? Number(discountValue) : 0;
  const discountError = validateInvoiceDiscount(subtotal, discountType, parsedDiscountValue);
  const calculation = calculateFinalInvoice(activeRows, discountType, discountError ? 0 : parsedDiscountValue, invoiceType === 'gst' && igst);
  const calculatedItems: InvoiceItem[] = calculation.items;
  const settlement = calculateInvoiceSettlement(calculation.totalAmount, settlementReceipts);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!billTo.name.trim()) { setError('Client name is required.'); return; }
    if (!invoiceNumber.trim()) { setError('Invoice number is required.'); return; }
    if (discountError) { setError(discountError); return; }

    setSaving(true);
    setError('');
    try {
      if (invoiceType === 'gst') {
        if (items.some(i => !i.description.trim())) {
          setError('All items must have a description.');
          setSaving(false);
          return;
        }
        const payload = {
          invoice_number: invoiceNumber,
          invoice_date: invoiceDate,
          due_date: (isEditing || pending) && dueDate ? dueDate : null,
          client_id: selectedClient?.id || null,
          client_name_override: billTo.name.trim(),
          client_gstin_override: billTo.gstin.trim() || null,
          billing_address_override: billTo.address.trim() || null,
          client_state_override: placeOfSupply?.name || null,
          client_email_override: billTo.email.trim() || null,
          client_phone_override: billTo.phone.trim() || null,
          project_id: linkedProjectId || null,
          sub_brand: subBrand,
          company: subBrand === 'Ratixinfo Tech' ? 'ratix' as const : subBrand === 'Infinity Enterprises' ? 'infinity' as const : 'ritera' as const,
          place_of_supply: placeOfSupply?.name || '',
          place_of_supply_code: placeOfSupplyCode,
          is_igst: igst,
          items: calculatedItems,
          taxable_value: calculation.taxableValue,
          cgst_amount: calculation.cgstAmount,
          sgst_amount: calculation.sgstAmount,
          igst_amount: calculation.igstAmount,
          total_amount: calculation.totalAmount,
          discount_type: discountType,
          discount_value: parsedDiscountValue,
          discount_amount: calculation.discountAmount,
          notes: notes || null,
          created_by: user?.id || '',
          invoice_type: 'gst' as const,
        };
        if (isEditing && editId) {
          await updateInvoice(editId, payload);
        } else if (pending && !linkedProjectId) {
          await createInvoice({ ...payload, payment_status: 'pending' });
        } else {
          await createInvoice({ ...payload, payment_status: 'paid' });
        }
      } else {
        if (nonGstItems.some(i => !i.description.trim())) {
          setError('All items must have a description.');
          setSaving(false);
          return;
        }
        const payload = {
          invoice_number: invoiceNumber,
          invoice_date: invoiceDate,
          due_date: (isEditing || pending) && dueDate ? dueDate : null,
          client_id: selectedClient?.id || null,
          client_name_override: billTo.name.trim(),
          client_gstin_override: null,
          billing_address_override: billTo.address.trim() || null,
          client_state_override: placeOfSupply?.name || null,
          client_email_override: billTo.email.trim() || null,
          client_phone_override: billTo.phone.trim() || null,
          project_id: linkedProjectId || null,
          sub_brand: subBrand,
          company: subBrand === 'Ratixinfo Tech' ? 'ratix' as const : subBrand === 'Infinity Enterprises' ? 'infinity' as const : 'ritera' as const,
          place_of_supply: 'N/A',
          place_of_supply_code: '00',
          is_igst: false,
          items: calculatedItems,
          taxable_value: calculation.taxableValue,
          cgst_amount: 0,
          sgst_amount: 0,
          igst_amount: 0,
          total_amount: calculation.totalAmount,
          discount_type: discountType,
          discount_value: parsedDiscountValue,
          discount_amount: calculation.discountAmount,
          notes: notes || null,
          created_by: user?.id || '',
          invoice_type: 'non_gst' as const,
        };
        if (isEditing && editId) {
          await updateInvoice(editId, payload);
        } else if (pending && !linkedProjectId) {
          await createInvoice({ ...payload, payment_status: 'pending' });
        } else {
          await createInvoice({ ...payload, payment_status: 'paid' });
        }
      }
      navigate('/invoices');
    } catch (e: any) {
      setError(e.message || `Failed to ${isEditing ? 'update' : 'create'} invoice`);
    } finally {
      setSaving(false);
    }
  }

  if (loadingEdit) {
    return (
      <div>
        <TopBar hideHelpAndNotifications title="Edit Invoice" />
        <PageSkeleton form />
      </div>
    );
  }

  return (
    <div className="de-page">
      <TopBar
        hideHelpAndNotifications
        title={isEditing ? 'Edit Invoice' : 'New Invoice'}
        actions={
          <button className="de-back" onClick={() => navigate('/invoices')}>
            <ArrowLeft size={15} />
            Invoices
          </button>
        }
      />
      <form onSubmit={handleSubmit} className="de-layout">
        <div className="de-fields">
          <Card className="de-card">
            <div className="de-title">
              <h2>Invoice details</h2>
              <div className="de-switch" role="group" aria-label="Invoice type">
                {(['gst', 'non_gst'] as const).map(type => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={invoiceType === type}
                    onClick={() => setInvoiceType(type)}
                  >
                    {type === 'gst' ? 'GST' : 'Non-GST'}
                  </button>
                ))}
              </div>
            </div>
            <div className="de-three de-invoice-dates">
              <Input
                label="Invoice Number"
                value={invoiceNumber}
                onChange={e => setInvoiceNumber(e.target.value)}
                required
              />
              <Input
                label="Invoice Date"
                type="date"
                value={invoiceDate}
                onChange={e => setInvoiceDate(e.target.value)}
                required
              />
              {!isEditing && !prefillProjectId && (
                <label className="flex flex-col gap-1">Payment status
                  <select className="rounded-lg border border-gray-300 px-2" value={pending ? 'pending' : 'paid'} onChange={e => setPending(e.target.value === 'pending')}>
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                  </select>
                </label>
              )}
              {(pending || isEditing) && <Input type="date" label="Due date (optional)" value={dueDate} onChange={e => setDueDate(e.target.value)} />}
              <div className="flex flex-col gap-1">
                <label htmlFor="invoice-brand" className="text-sm font-medium text-gray-700">
                  Billing brand
                </label>
                <select
                  id="invoice-brand"
                  value={subBrand}
                  onChange={e => changeBillingBrand(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {Array.from(
                    new Set([
                      ...(settings?.sub_brands || [COMPANY_LABELS.ritera, COMPANY_LABELS.ratix]),
                      COMPANY_LABELS.infinity,
                      subBrand,
                    ]),
                  ).map(b => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>

          <Card className="de-card">
            <div className="de-title">
              <h2>Bill to</h2>
              <p>Enter invoice details directly. A saved client is optional.</p>
            </div>
            <div className="de-stack">
              <div>
                <ClientSelector
                  clients={clients}
                  selected={selectedClient}
                  onSelect={c => {
                    setSelectedClient(c);
                    const stateCode = c.state_code || '33';
                    setBillTo({
                      name: c.name || '',
                      gstin: c.gstin || '',
                      address: c.address || '',
                      stateCode,
                      email: c.email || '',
                      phone: c.phone || '',
                    });
                    setPlaceOfSupplyCode(stateCode);
                  }}
                  onClear={() => setSelectedClient(null)}
                  onCreateClient={createClient}
                />
              </div>

              <div className="de-pair">
                <Input
                  label="Client Name" required
                  value={billTo.name}
                  onChange={e => setBillTo(current => ({ ...current, name: e.target.value }))}
                />
                {invoiceType === 'gst' && (
                  <Input
                    label="GSTIN (optional)"
                    value={billTo.gstin}
                    onChange={e => setBillTo(current => ({ ...current, gstin: e.target.value }))}
                  />
                )}
                <Input
                  label="Email (optional)"
                  type="email"
                  value={billTo.email}
                  onChange={e => setBillTo(current => ({ ...current, email: e.target.value }))}
                />
                <Input
                  label="Phone (optional)"
                  value={billTo.phone}
                  onChange={e => setBillTo(current => ({ ...current, phone: e.target.value }))}
                />
                <div className="min-w-0">
                  <label className="text-sm font-medium text-gray-700 block mb-1">
                    Billing Address (optional)
                  </label>
                  <textarea
                    aria-label="Billing address"
                    value={billTo.address}
                    onChange={e => setBillTo(current => ({ ...current, address: e.target.value }))}
                    rows={2}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>{' '}
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">
                    {invoiceType === 'gst' ? 'Place of Supply *' : 'State (optional)'}
                  </label>
                  <select
                    aria-label="Place of supply"
                    value={placeOfSupplyCode}
                    onChange={e => {
                      setPlaceOfSupplyCode(e.target.value);
                      setBillTo(current => ({ ...current, stateCode: e.target.value }));
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {INDIAN_STATES.map(s => (
                      <option key={s.code} value={s.code}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                  {invoiceType === 'gst' && (
                    <p className="text-xs text-gray-500">
                      {igst ? 'Inter-state — IGST applies' : 'Intra-state — CGST + SGST applies'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </Card>
          <Card className="de-card">
            <div className="de-title">
              <h2>Line items</h2>
              <span>{invoiceType === 'gst' ? (igst ? 'IGST' : 'CGST + SGST') : 'Non-GST'}</span>
            </div>
            <div className="de-stack">
              {(invoiceType === 'gst' ? items : nonGstItems).map((item, index) => {
                const line = calculatedItems[index];
                function change(field: keyof NonGSTLineItemRow, value: string) {
                  if (invoiceType === 'gst') updateItem(index, field, value);
                  else updateNonGSTItem(index, field, value);
                }
                return (
                  <fieldset key={index} className="de-item">
                    <legend className="sr-only">Item {index + 1}</legend>
                    <div className="de-item-head">
                      <label>
                        Description *
                        <input
                          required
                          placeholder="Product or service"
                          value={item.description}
                          onChange={e => change('description', e.target.value)}
                        />
                      </label>
                      {invoiceType === 'gst' && (
                        <label>
                          HSN/SAC
                          <input
                            placeholder="Code"
                            value={items[index].hsn_sac}
                            onChange={e => updateItem(index, 'hsn_sac', e.target.value)}
                          />
                        </label>
                      )}
                      {activeRows.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove item ${index + 1}`}
                          onClick={() => (invoiceType === 'gst' ? removeItem(index) : removeNonGSTItem(index))}
                        >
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
                          step="0.01"
                          value={item.quantity}
                          onChange={e => change('quantity', e.target.value)}
                        />
                      </label>
                      <label>
                        Unit
                        <input value={item.unit} onChange={e => change('unit', e.target.value)} />
                      </label>
                      <label>
                        Rate (₹)
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={item.rate}
                          onChange={e => change('rate', e.target.value)}
                        />
                      </label>
                      {invoiceType === 'gst' && (
                        <label>
                          GST rate
                          <select
                            value={items[index].gst_rate}
                            onChange={e => updateItem(index, 'gst_rate', Number(e.target.value))}
                          >
                            {GST_RATES.map(r => (
                              <option key={r} value={r}>
                                {r}%
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                    <div className="de-line-total">
                      {invoiceType === 'gst' && (
                        <>
                          <span>Taxable {formatCurrency(line?.taxable_value || 0)}</span>
                          {igst ? (
                            <span>IGST {formatCurrency(line?.igst || 0)}</span>
                          ) : (
                            <>
                              <span>CGST {formatCurrency(line?.cgst || 0)}</span>
                              <span>SGST {formatCurrency(line?.sgst || 0)}</span>
                            </>
                          )}
                        </>
                      )}
                      <b>Total {formatCurrency(line?.total || 0)}</b>
                    </div>
                  </fieldset>
                );
              })}
              <button type="button" className="de-link" onClick={invoiceType === 'gst' ? addItem : addNonGSTItem}>
                <Plus size={15} />
                Add line item
              </button>
            </div>
          </Card>
          <Card className="de-card">
            <h2>Notes</h2>
            <textarea
              aria-label="Invoice notes"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              placeholder="Notes for the client"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </Card>
        </div>
        <aside className="de-review">
          <div className="de-hero">
            <span>Invoice total</span>
            <strong aria-live="polite">{formatCurrency(calculation.totalAmount)}</strong>
            <small>
              {invoiceNumber} · {invoiceType === 'gst' ? 'GST invoice' : 'Non-GST invoice'}
            </small>
          </div>
          <div className="de-inner">
            <h2>Invoice summary</h2>
            <div className="de-lines">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span className="font-medium">{formatCurrency(calculation.subtotal)}</span>
              </div>
              <div className="border-y border-gray-100 py-3">
                <label htmlFor="invoice-discount" className="mb-2 block text-sm font-medium text-gray-700">
                  Discount
                </label>
                <div className="flex max-w-full [&>div]:min-w-0 [&>div]:flex-1">
                  <Input
                    id="invoice-discount"
                    type="number"
                    min="0"
                    max={discountType === 'percent' ? 100 : undefined}
                    step="0.01"
                    value={discountValue}
                    onChange={e => setDiscountValue(e.target.value)}
                    placeholder="0"
                    className="rounded-r-none"
                  />
                  <select
                    value={discountType}
                    onChange={e => setDiscountType(e.target.value as InvoiceDiscountType)}
                    aria-label="Discount type"
                    className="w-28 border border-l-0 border-gray-300 rounded-r-lg px-3 text-sm font-semibold bg-gray-50"
                  >
                    <option value="percent">%</option>
                    <option value="flat">₹</option>
                  </select>
                </div>
                {discountError ? (
                  <p className="text-xs text-red-600 mt-2">{discountError}</p>
                ) : (
                  invoiceType === 'gst' && <p className="text-xs text-gray-500 mt-2">Applied before GST.</p>
                )}
              </div>

              {calculation.discountAmount > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Discount</span>
                  <span>-{formatCurrency(calculation.discountAmount)}</span>
                </div>
              )}
              {invoiceType === 'gst' && (
                <>
                  <div className="flex justify-between text-gray-600">
                    <span>Taxable Value</span>
                    <span className="font-medium">{formatCurrency(calculation.taxableValue)}</span>
                  </div>
                  {!igst ? (
                    <>
                      <div className="flex justify-between text-gray-600">
                        <span>CGST</span>
                        <span>{formatCurrency(calculation.cgstAmount)}</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>SGST</span>
                        <span>{formatCurrency(calculation.sgstAmount)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-gray-600">
                      <span>IGST</span>
                      <span>{formatCurrency(calculation.igstAmount)}</span>
                    </div>
                  )}
                </>
              )}
            </div>
            {invoiceType === 'gst' && (
              <div className="de-due">
                <span>Total GST</span>
                <b>{formatCurrency(calculation.cgstAmount + calculation.sgstAmount + calculation.igstAmount)}</b>
              </div>
            )}
            {settlement.advanceReceived > 0 && (
              <>
                <div className="de-due">
                  <span>Advance received</span>
                  <b>{formatCurrency(settlement.advanceReceived)}</b>
                </div>
                <div className="de-due">
                  <span>Balance due</span>
                  <b>{formatCurrency(settlement.balanceDue)}</b>
                </div>
                <p className="de-hint">Based on linked, non-void receipts.</p>
              </>
            )}
            {error && (
              <p role="alert" className="de-alert">
                {error}
              </p>
            )}
            <div className="de-buttons">
              <Button type="button" variant="outline" disabled={saving} onClick={() => navigate('/invoices')}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {isEditing ? 'Update Invoice' : 'Create Invoice'}
              </Button>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
