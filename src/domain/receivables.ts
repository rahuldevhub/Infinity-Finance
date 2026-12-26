import type { Invoice, PaymentReceipt, Project, ProjectPaymentScheduleItem } from '../types/index.js';
import { toMinorUnits } from './paymentCalculations.js';

export type Ledger = {
  projects: Pick<
    Project,
    'id' | 'status' | 'contract_value' | 'name' | 'client_id' | 'sub_brand' | 'company' | 'client'
  >[];
  invoices: Pick<
    Invoice,
    | 'id'
    | 'invoice_number'
    | 'invoice_date'
    | 'payment_status'
    | 'total_amount'
    | 'due_date'
    | 'project_id'
    | 'client_id'
    | 'client_name_override'
    | 'client'
    | 'company'
    | 'sub_brand'
  >[];
  receipts: Pick<
    PaymentReceipt,
    | 'id'
    | 'date'
    | 'payment_mode'
    | 'receipt_number'
    | 'project_id'
    | 'invoice_id'
    | 'payment_schedule_item_id'
    | 'amount_received'
    | 'is_void'
    | 'client_id'
    | 'client_name_override'
    | 'client'
    | 'company'
    | 'sub_brand'
  >[];
  schedule: Pick<
    ProjectPaymentScheduleItem,
    'id' | 'project_id' | 'label' | 'due_date' | 'amount' | 'installment_number'
  >[];
};
type Part = { id: string | null; label: string; due: string | null; amount: number; left: number };
export type Account = {
  key: string;
  project?: string;
  invoice?: string;
  clientId: string | null;
  name: string;
  brand: string;
  ref: string;
  amount: number;
  received: number;
  left: number;
  parts: Part[];
  history: Ledger['receipts'];
  markedPaid: boolean;
};
const minor = (value: number) => toMinorUnits(Number(value));
export function buildAccounts(data: Ledger, today: string) {
  const accounts: Account[] = [];
  const projects = data.projects.filter(
    (p) => ['active', 'completed'].includes(p.status) && Number(p.contract_value) > 0,
  );
  const invoices = data.invoices.filter((i) => i.invoice_date <= today);
  const owners = new Map(projects.map((p) => [p.id, 'project:' + p.id]));
  const invoiceOwners = new Map(
    invoices.map((i) => [i.id, (i.project_id && owners.get(i.project_id)) || 'invoice:' + i.id]),
  );
  const unlinked: Ledger['receipts'] = [];
  const payments = new Map<string, Ledger['receipts']>();
  for (const r of data.receipts) {
    if (r.is_void || r.date > today) continue;
    const project = r.project_id && owners.get(r.project_id);
    const invoice = r.invoice_id && invoiceOwners.get(r.invoice_id);
    const key = project || invoice;
    if (!key || (project && invoice && project !== invoice)) {
      unlinked.push(r);
      continue;
    }
    const list = payments.get(key) ?? [];
    list.push(r);
    payments.set(key, list);
  }
  function add(
    base: Omit<Account, 'received' | 'history' | 'left' | 'parts'>,
    due: string | null,
    plan: Ledger['schedule'],
  ) {
    const history = (payments.get(base.key) ?? []).sort((a, b) => b.date.localeCompare(a.date));
    const received = history.reduce((s, r) => s + minor(r.amount_received), 0);
    const left = base.markedPaid ? 0 : Math.max(0, base.amount - received);
    let parts: Part[] = plan
      .sort((a, b) => a.installment_number - b.installment_number)
      .map((i) => {
        const amount = minor(i.amount);
        const paid = history.reduce(
          (s, r) => (r.payment_schedule_item_id === i.id ? s + minor(r.amount_received) : s),
          0,
        );
        return { id: i.id, label: i.label, due: i.due_date || due, amount, left: Math.max(0, amount - paid) };
      });
    if (!parts.length || parts.reduce((s, i) => s + i.amount, 0) !== base.amount)
      parts = [{ id: null, label: base.project ? 'Contract' : 'Invoice', due, amount: base.amount, left }];
    // Apply payments without an instalment to the earliest open instalments for forecasting only.
    let credit = parts.reduce((s, i) => s + i.left, 0) - left;
    for (const item of parts) {
      const applied = Math.min(item.left, credit);
      item.left -= applied;
      credit -= applied;
    }
    accounts.push({ ...base, history, received, left, parts });
  }
  for (const p of projects) {
    const linked = invoices.filter((i) => i.project_id === p.id);
    add(
      {
        key: owners.get(p.id)!,
        project: p.id,
        clientId: p.client_id,
        name: p.client?.name || 'Unknown client',
        brand: p.sub_brand || '',
        ref: [p.name, ...linked.map((i) => i.invoice_number)].join(' · '),
        amount: minor(p.contract_value!),
        markedPaid: false,
      },
      linked.length === 1 ? linked[0].due_date : null,
      data.schedule.filter((i) => i.project_id === p.id),
    );
  }
  for (const i of invoices) {
    if (i.project_id && owners.has(i.project_id)) continue;
    add(
      {
        key: invoiceOwners.get(i.id)!,
        invoice: i.id,
        clientId: i.client_id,
        name: i.client_name_override || i.client?.name || 'Unknown client',
        brand: i.sub_brand,
        ref: i.invoice_number,
        amount: minor(i.total_amount),
        markedPaid: i.payment_status === 'paid',
      },
      i.due_date,
      [],
    );
  }
  return { accounts, unlinked };
}
export function timing(due: string | null, today: string) {
  if (!due) return 'undated';
  if (due < today) return 'overdue';
  return due.slice(0, 7) === today.slice(0, 7) ? 'month' : 'later';
}
