import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAccounts, timing, type Ledger } from '../src/domain/receivables.js';
const today = '2026-12-22';
const project: Ledger['projects'][number] = {
  id: 'p',
  name: 'Book',
  status: 'active',
  contract_value: 32999,
  client_id: 'c',
  sub_brand: 'Ritera',
};
const invoice: Ledger['invoices'][number] = {
  id: 'i',
  invoice_number: 'INV',
  invoice_date: today,
  payment_status: 'pending',
  total_amount: 32999,
  due_date: null,
  client_id: 'c',
  sub_brand: 'Ritera',
};
const receipt: Ledger['receipts'][number] = {
  id: 'r',
  date: today,
  amount_received: 10000,
  payment_mode: 'bank',
  receipt_number: 'R',
  sub_brand: 'Ritera',
};
function build(changes: Partial<Ledger>) {
  return buildAccounts({ projects: [], invoices: [], receipts: [], schedule: [], ...changes }, today);
}
test('pre-invoice contract and a later linked invoice have the same balance', () => {
  const before = build({ projects: [project], receipts: [{ ...receipt, project_id: 'p' }] });
  const after = build({
    projects: [project],
    invoices: [{ ...invoice, project_id: 'p' }],
    receipts: [{ ...receipt, project_id: 'p', invoice_id: 'i' }],
  });
  assert.equal(before.accounts[0].left, 2299900);
  assert.equal(after.accounts.length, 1);
  assert.equal(after.accounts[0].left, 2299900);
});
test('pending invoice excludes future, void and unrelated payments and keeps paise', () => {
  const linked = { ...receipt, invoice_id: 'i', amount_received: 10000.01 };
  const result = build({
    invoices: [invoice],
    receipts: [receipt, linked, { ...linked, is_void: true }, { ...linked, date: '2027-01-01' }],
  });
  assert.equal(result.accounts[0].left, 2299899);
  assert.equal(result.unlinked.length, 1);
});
test('paid status, overpayments and drafts never produce a negative or invented debt', () => {
  const result = build({
    projects: [{ ...project, status: 'draft' }],
    invoices: [
      { ...invoice, payment_status: 'paid' },
      { ...invoice, id: 'j' },
    ],
    receipts: [{ ...receipt, invoice_id: 'j', amount_received: 35000 }],
  });
  assert.deepEqual(
    result.accounts.map((a) => a.left),
    [0, 0],
  );
});
test('specific and general payments reduce the schedule once', () => {
  const schedule = [
    { id: 'a', amount: 12000, due_date: '2026-12-01' },
    { id: 'b', amount: 20999, due_date: today },
  ].map((item, i) => ({ ...item, project_id: 'p', label: item.id, installment_number: i + 1 }));
  const { accounts } = build({
    projects: [project],
    schedule,
    receipts: [
      { ...receipt, project_id: 'p', payment_schedule_item_id: 'b' },
      { ...receipt, id: 'r2', project_id: 'p' },
    ],
  });
  assert.deepEqual(
    accounts[0].parts.map((p) => p.left),
    [200000, 1099900],
  );
  assert.equal(accounts[0].left, 1299900);
});
test('ageing keeps overdue, upcoming, future and undated amounts separate', () => {
  assert.deepEqual(
    ['2026-12-21', today, '2026-12-31', '2027-01-01', null].map((d) => timing(d, today)),
    ['overdue', 'month', 'month', 'later', 'undated'],
  );
});
