import type { ProformaInvoice } from '../types';

const oldDefaults = [
  'This is a proforma invoice for advance payment purposes only. It is not a GST tax invoice.',
  'Kindly arrange payment at your earliest convenience to proceed with the work.',
  'A formal GST invoice will be issued upon completion.',
];

export function clientNote(notes?: string | null) {
  return (notes || '')
    .split('\n')
    .filter((line) => !oldDefaults.includes(line.trim()))
    .join('\n')
    .trim();
}

export function paymentTerms(gst: boolean) {
  return [
    'For instalments, follow the agreed payment schedule. We issue a receipt for each payment.',
    gst
      ? 'We issue the tax invoice after full payment, or earlier if required by GST rules.'
      : 'We issue the final invoice separately.',
  ];
}

export function isPayable(p: ProformaInvoice) {
  return p.status !== 'cancelled' && p.status !== 'paid' && p.payment_status !== 'paid' && p.total_amount > 0;
}
