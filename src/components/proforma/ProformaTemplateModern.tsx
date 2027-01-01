import { Document, Image, Page, Text, View } from '@react-pdf/renderer';
import type { ProformaInvoice, BusinessSettings } from '../../types';
import { clientNote, isPayable, paymentTerms } from '../../domain/proformaTerms';
import { BUSINESS, getBrandDetails } from '../../constants/businessDetails';
import { getLogo, PLACEHOLDER_LOGOS } from '../../utils/logos';
import { amountToWords } from '../../utils/amountToWords';
import { registerPDFFonts } from '../../utils/pdfFonts';
import { BillingCards, InvoiceHeader, InvoiceFooter, LineIcon, MetaRow } from '../invoice/InvoiceLayout';
import { styles as s, GREEN, PALE_GREEN, MUTED, SOFT } from '../invoice/invoiceStyles';

registerPDFFonts();

export interface ProformaTemplateProps {
  proforma: ProformaInvoice;
  businessSettings?: BusinessSettings | null;
  qrSource?: string;
}

function date(value?: string | null) {
  if (!value) return 'Not issued';
  return new Date(value + 'T00:00:00').toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}
function money(value: number) {
  return '₹' + Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function Price({ label, amount, discount = false }: { label: string; amount: number; discount?: boolean }) {
  return (
    <View style={s.totalLine}>
      <Text style={[s.totalLineLabel, discount ? s.discountLabel : {}]}>{label}</Text>
      <Text style={[s.totalLineValue, discount ? s.discountLabel : {}]}>
        {discount ? '-' : ''}
        {money(amount)}
      </Text>
    </View>
  );
}

export function ProformaTemplateModern({
  proforma: p,
  qrSource = '/assets/payment/phonepe-infinity-qr.jpg',
}: ProformaTemplateProps) {
  const brand = getBrandDetails(p.sub_brand || '');
  const logo =
    brand.brandName === BUSINESS.legalName
      ? null
      : p.sub_brand?.toLowerCase().includes('ratix')
        ? getLogo('ratixinfo') || PLACEHOLDER_LOGOS.ratixinfo
        : getLogo('ritera') || '/assets/ritera-logo.jpg';
  const discount = Number(p.discount_amount || 0);
  const rate = Number(p.gst_rate || 0);
  const status =
    p.status === 'cancelled'
      ? 'Cancelled'
      : p.status === 'paid' || p.payment_status === 'paid'
        ? 'Paid'
        : p.payment_status === 'partial'
          ? 'Part paid'
          : p.status;
  const paid = status === 'Paid';
  const note = clientNote(p.notes);
  const reference = [p.project?.name || p.quotation?.title, p.quotation?.quotation_number]
    .filter(Boolean)
    .join(' · ');
  const items = (p.items || []).filter((item) => item.description.trim());
  const compact = items.length > 1 || !!reference || note.length > 100 || !!p.due_date;
  const bank = BUSINESS.bank;
  return (
    <Document
      title={'Proforma Invoice ' + (p.proforma_number || 'Draft')}
      author={brand.brandName}
      subject="Pricing and payment terms"
    >
      <Page size="A4" style={[s.page, { paddingBottom: 59 }]}>
        <InvoiceHeader brand={brand} logo={logo} />
        <View style={[s.titleArea, s.titleAreaCompact]}>
          <View>
            <View style={s.titleAccent} />
            <Text style={s.title}>
              PROFORMA <Text style={s.titleSoft}>INVOICE</Text>
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 5 }}>
              <Text style={[s.subtitle, { marginTop: 0 }]}>For reference only · Not a tax invoice</Text>
              <View style={[s.statusBadge, { backgroundColor: paid ? PALE_GREEN : SOFT }]}>
                <Text style={[s.statusText, { color: paid ? GREEN : MUTED }]}>{status.toUpperCase()}</Text>
              </View>
            </View>
            {p.due_date && <Text style={s.clientContact}>Due date: {date(p.due_date)}</Text>}
          </View>
          <View style={s.metadata}>
            <MetaRow icon="document" label="Proforma No.">
              <Text style={s.metaValue}>{p.proforma_number || 'Draft'}</Text>
            </MetaRow>
            <MetaRow icon="calendar" label="Date">
              <Text style={s.metaValue}>{date(p.date)}</Text>
            </MetaRow>
          </View>
        </View>
        <BillingCards brand={brand} billTo={p.client || { name: p.client_name_override }} compact={compact} />
        {(reference || p.include_gst) && (
          <View style={[s.supplyBar, s.supplyBarCompact]} wrap={false}>
            <View style={s.supplyCell}>
              <View style={s.iconTile}>
                <LineIcon name={reference ? 'document' : 'layers'} />
              </View>
              <Text style={s.supplyLabel}>
                {reference || (p.is_igst ? 'Inter-state supply' : 'Intra-state supply · Tamil Nadu (33)')}
              </Text>
            </View>
            {p.include_gst && (
              <View style={s.supplyCellRight}>
                <View style={s.iconTile}>
                  <LineIcon name="tag" />
                </View>
                <Text style={s.supplyLabel}>
                  Tax type:{' '}
                  <Text style={s.supplyValue}>
                    {p.is_igst ? 'IGST' : 'CGST + SGST'} · {rate}%
                  </Text>
                </Text>
              </View>
            )}
          </View>
        )}
        <View style={[s.table, s.tableCompact]}>
          <View style={s.tableHead} fixed>
            <Text style={[s.th, s.rowNumber]}>#</Text>
            <Text style={[s.th, s.description]}>DESCRIPTION</Text>
            <Text style={[s.th, s.qty]}>QTY</Text>
            <Text style={[s.th, s.unit, { width: 60 }]}>UNIT</Text>
            <Text style={[s.th, s.rate, { width: 78 }]}>RATE (INR)</Text>
            <Text style={[s.th, s.total, { width: 86 }]}>AMOUNT (INR)</Text>
          </View>
          {items.map((item, i) => (
            <View
              key={i}
              style={[s.tableRow, compact ? s.tableRowCompact : {}, i % 2 ? s.tableRowAlt : {}]}
              wrap={false}
            >
              <Text style={[s.td, s.rowNumber]}>{i + 1}</Text>
              <Text style={[s.td, s.description]}>{item.description}</Text>
              <Text style={[s.td, s.qty]}>{item.quantity}</Text>
              <Text style={[s.td, s.unit, { width: 60 }]}>{item.unit}</Text>
              <Text style={[s.td, s.rate, { width: 78 }]}>{money(item.rate)}</Text>
              <Text style={[s.td, s.total, { width: 86 }]}>{money(item.amount)}</Text>
            </View>
          ))}
        </View>
        <View style={[s.totalsArea, s.totalsAreaCompact]} wrap={false}>
          <View style={[s.wordsCard, s.wordsCardCompact]}>
            <View style={s.wordsMark}>
              <Text style={s.wordsMarkText}>A₹</Text>
            </View>
            <View style={s.cardBody}>
              <Text style={s.wordsLabel}>AMOUNT IN WORDS</Text>
              <Text style={s.wordsText}>{amountToWords(p.total_amount)}</Text>
            </View>
          </View>
          <View style={s.totalsCard}>
            <View style={[s.totalsBody, { paddingVertical: 5 }]}>
              <Price label="Subtotal" amount={Number(p.taxable_value) + discount} />
              {discount > 0 && (
                <Price
                  label={
                    p.discount_type === 'percent' ? 'Discount (' + Number(p.discount_value) + '%)' : 'Discount'
                  }
                  amount={discount}
                  discount
                />
              )}
              {p.include_gst && (
                <>
                  <Price label="Taxable value" amount={p.taxable_value} />
                  {p.is_igst ? (
                    <Price label={'IGST @ ' + rate + '%'} amount={p.igst_amount} />
                  ) : (
                    <>
                      <Price label={'CGST @ ' + rate / 2 + '%'} amount={p.cgst_amount} />
                      <Price label={'SGST @ ' + rate / 2 + '%'} amount={p.sgst_amount} />
                    </>
                  )}
                </>
              )}
            </View>
            <View style={s.grandTotal}>
              <Text style={s.grandLabel}>{p.payment_schedule_item_id ? 'INSTALMENT' : 'GRAND TOTAL'}</Text>
              <Text style={s.grandValue}>{money(p.total_amount)}</Text>
            </View>
          </View>
        </View>
        {isPayable(p) && (
          <View style={[s.notes, s.notesCompact, { alignItems: 'center' }]} wrap={false}>
            <View style={s.iconTile}>
              <LineIcon name="building" />
            </View>
            <View style={s.cardBody}>
              <Text style={s.overline}>BANK TRANSFER</Text>
              <Text style={s.clientName}>{bank.accountName}</Text>
              <Text style={s.address}>
                {bank.name} · {bank.branch}
              </Text>
              <Text style={s.gstin}>
                Account no. {bank.accountNumber} · {bank.accountType}
              </Text>
              <Text style={s.gstin}>IFSC: {bank.ifsc}</Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderLeftWidth: 1,
                borderLeftColor: '#dfe6ef',
                paddingLeft: 15,
              }}
            >
              <View style={{ marginRight: 10 }}>
                <Text style={s.wordsLabel}>SCAN TO PAY</Text>
                <Text style={s.address}>PhonePe / UPI</Text>
                <Text style={s.gstin}>{bank.accountName}</Text>
              </View>
              <Image src={qrSource} style={{ width: 84, height: 84, objectFit: 'contain' }} />
            </View>
          </View>
        )}
        {(note || p.status !== 'cancelled') && (
          <View style={[s.notes, s.notesCompact]} wrap={note.length > 350}>
            <View style={s.iconTile}>
              <LineIcon name="notes" size={16} />
            </View>
            <View style={s.notesBody}>
              <Text style={s.notesTitle}>{p.status === 'cancelled' ? 'NOTES' : 'PAYMENT TERMS'}</Text>
              {note && <Text style={s.noteLine}>{note}</Text>}
              {p.status !== 'cancelled' &&
                paymentTerms(p.include_gst).map((term) => (
                  <Text style={s.noteLine} key={term}>
                    • {term}
                  </Text>
                ))}
            </View>
          </View>
        )}
        <InvoiceFooter brand={brand} />
      </Page>
    </Document>
  );
}
