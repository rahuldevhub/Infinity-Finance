import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const createInvoice = readFileSync(resolve(process.cwd(), 'src/pages/CreateInvoice.tsx'), 'utf8');
const useInvoices = readFileSync(resolve(process.cwd(), 'src/hooks/useInvoices.ts'), 'utf8');

test('paid final invoices stay undated and pending invoices support optional due dates', () => {
  assert.match(createInvoice, /!prefillProjectId && urlParams.get\('payment'\) === 'pending'/);
  assert.match(createInvoice, /setDueDate\(invoice.due_date/);
  assert.match(createInvoice, /pending \|\| isEditing.*Due date/);
  assert.equal(createInvoice.split('due_date: (isEditing || pending) && dueDate ? dueDate : null').length, 3);
  assert.equal(createInvoice.split("payment_status: 'pending'").length, 3);
});

test('final invoice form keeps manual bill-to and optional saved-client reuse', () => {
  assert.match(createInvoice, /Enter invoice details directly\. A saved client is optional\./);
  assert.match(createInvoice, /label="Client Name" required/);
  assert.match(createInvoice, /GSTIN \(optional\)/);
  assert.match(createInvoice, /Billing Address \(optional\)/);
  assert.match(createInvoice, /client_id:\s*selectedClient\?\.id \|\| null/);
});

test('final invoice notes use the requested editable default', () => {
  assert.match(createInvoice, /Thank you for choosing Ritera Publishing\. This tax invoice is issued for the services provided as described above\./);
  assert.match(createInvoice, /onChange=\{e => setNotes\(e\.target\.value\)\}/);
});

test('legacy schemas preserve bill-to details for manual and saved clients on create and edit', () => {
  assert.equal((useInvoices.match(/payload\.client_id\s*=\s*await ensureLegacyInvoiceClient/g) || []).length, 2);
  assert.equal((useInvoices.match(/!legacyClientEnsured && missingColumn\.includes\('override'\)/g) || []).length, 2);
  assert.doesNotMatch(useInvoices, /!payload\.client_id && missingColumn\.includes\('override'\)/);
  assert.doesNotMatch(useInvoices, /Manual invoice clients require the final invoice database migration/);
});
