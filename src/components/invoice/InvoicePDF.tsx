import {Document,Page,Text,View} from '@react-pdf/renderer';
import {BillingCards, InvoiceHeader, InvoiceFooter, LineIcon, MetaRow} from './InvoiceLayout';
import {styles, stateWithCode, GREEN, PALE_GREEN, MUTED, SOFT} from './invoiceStyles';
import type { Invoice, BusinessSettings } from '../../types';
import { registerPDFFonts } from '../../utils/pdfFonts';
import { getLogo, PLACEHOLDER_LOGOS } from '../../utils/logos';
import { BUSINESS, getBrandDetails } from '../../constants/businessDetails';
import { amountToWords } from '../../utils/amountToWords';
import { invoiceClientSnapshot } from '../../domain/invoiceCompatibility';

registerPDFFonts();

function longDate(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function number(value: number): string {
  return Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

interface InvoicePDFProps {
  invoice: Invoice;
  settings?: BusinessSettings | null;
}

export function InvoicePDF({ invoice }: InvoicePDFProps) {
  const brand = getBrandDetails(invoice.sub_brand || '');
  const isInfinity = brand.brandName === BUSINESS.legalName;
  const isRitera = !invoice.sub_brand?.toLowerCase().includes('ratix');
  const logo = isInfinity ? null : getLogo(isRitera ? 'ritera' : 'ratixinfo') || PLACEHOLDER_LOGOS[isRitera ? 'ritera' : 'ratixinfo'];
  const billTo = invoiceClientSnapshot(invoice);
  const discountAmount = Number(invoice.discount_amount || 0);
  const subtotal = Number(invoice.taxable_value || 0) + discountAmount;
  const cgstRate = invoice.taxable_value > 0 ? Number(((invoice.cgst_amount / invoice.taxable_value) * 100).toFixed(2)) : 0;
  const igstRate = invoice.taxable_value > 0 ? Number(((invoice.igst_amount / invoice.taxable_value) * 100).toFixed(2)) : 0;
  const status = (invoice.payment_status || 'paid').toUpperCase();
  const paid = status === 'PAID';
  const compact = (invoice.items || []).length > 2;

  return (
    <Document title={`Tax Invoice ${invoice.invoice_number}`} author={brand.brandName} subject="Final GST tax invoice">
      <Page size="A4" style={styles.page}>
        <InvoiceHeader brand={brand} logo={logo} />
        <View style={[styles.titleArea, compact ? styles.titleAreaCompact : {}]}>
          <View><View style={styles.titleAccent} /><Text style={styles.title}>TAX <Text style={styles.titleSoft}>INVOICE</Text></Text><Text style={styles.subtitle}>For services provided</Text></View>
          <View style={styles.metadata}>
            <MetaRow icon="document" label="Invoice No."><Text style={styles.metaValue}>{invoice.invoice_number}</Text></MetaRow>
            <MetaRow icon="calendar" label="Date"><Text style={styles.metaValue}>{longDate(invoice.invoice_date)}</Text></MetaRow>
            <MetaRow icon="tag" label="Status"><View style={[styles.statusBadge, { backgroundColor: paid ? PALE_GREEN : SOFT }]}><Text style={[styles.statusText, { color: paid ? GREEN : MUTED }]}>{status}</Text></View></MetaRow>
          </View>
        </View>

        <BillingCards brand={brand} billTo={billTo} compact={compact} />
        <View style={[styles.supplyBar, compact ? styles.supplyBarCompact : {}]}>
          <View style={styles.supplyCell}><View style={styles.iconTile}><LineIcon name="pin" size={15} /></View><Text style={[styles.supplyLabel, { width: 137 }]}>Place of Supply: <Text style={styles.supplyValue}>{stateWithCode(invoice.place_of_supply || '', invoice.place_of_supply_code)}</Text></Text></View>
          <View style={styles.supplyCellRight}><View style={styles.iconTile}><LineIcon name="layers" size={15} /></View><Text style={styles.supplyLabel}>Tax Type: <Text style={styles.supplyValue}>{invoice.is_igst ? 'IGST (Inter-State)' : 'CGST + SGST (Intra-State)'}</Text></Text></View>
          <View style={styles.reverseChargeCell}>
            <Text style={styles.supplyLabel}>Reverse Charge Applicable: <Text style={styles.supplyValue}>No</Text></Text>
          </View>
        </View>

        <View style={[styles.table, compact ? styles.tableCompact : {}]}>
          <View style={styles.tableHead} fixed>
            <Text style={[styles.th, styles.rowNumber]}>#</Text><Text style={[styles.th, styles.description]}>DESCRIPTION</Text><Text style={[styles.th, styles.hsn]}>HSN/SAC</Text><Text style={[styles.th, styles.qty]}>QTY</Text><Text style={[styles.th, styles.unit]}>UNIT</Text><Text style={[styles.th, styles.rate]}>RATE (INR)</Text><Text style={[styles.th, styles.gst]}>GST%</Text><Text style={[styles.th, styles.tax]}>{invoice.is_igst ? 'IGST (INR)' : 'CGST (INR)'}</Text>{!invoice.is_igst ? <Text style={[styles.th, styles.tax]}>SGST (INR)</Text> : null}<Text style={[styles.th, styles.total]}>AMOUNT (INR)</Text>
          </View>
          {(invoice.items || []).map((item, index) => <View key={index} wrap={false} style={[styles.tableRow, compact ? styles.tableRowCompact : {}, index % 2 === 1 ? styles.tableRowAlt : {}]}>
            <Text style={[styles.td, styles.rowNumber]}>{index + 1}</Text><Text style={[styles.td, styles.description]}>{item.description}</Text><Text style={[styles.td, styles.hsn]}>{item.hsn_sac || '-'}</Text><Text style={[styles.td, styles.qty]}>{item.quantity}</Text><Text style={[styles.td, styles.unit]}>{item.unit}</Text><Text style={[styles.td, styles.rate]}>{number(item.rate)}</Text><Text style={[styles.td, styles.gst]}>{item.gst_rate}%</Text><Text style={[styles.td, styles.tax]}>{number(invoice.is_igst ? item.igst : item.cgst)}</Text>{!invoice.is_igst ? <Text style={[styles.td, styles.tax]}>{number(item.sgst)}</Text> : null}<Text style={[styles.td, styles.total]}>{number(item.total)}</Text>
          </View>)}
        </View>

        <View style={[styles.totalsArea, compact ? styles.totalsAreaCompact : {}]} wrap={false}>
          <View style={[styles.wordsCard, compact ? styles.wordsCardCompact : {}]}><View style={styles.wordsMark}><Text style={styles.wordsMarkText}>A₹</Text></View><View style={{ flex: 1 }}><Text style={styles.wordsLabel}>AMOUNT IN WORDS</Text><Text style={styles.wordsText}>{amountToWords(invoice.total_amount)}</Text></View></View>
          <View style={styles.totalsCard}><View style={styles.totalsBody}>
            <View style={styles.totalLine}><Text style={styles.totalLineLabel}>Subtotal</Text><Text style={styles.totalLineValue}>{money(subtotal)}</Text></View>
            {discountAmount > 0 ? <View style={styles.totalLine}><Text style={[styles.totalLineLabel, styles.discountLabel]}>{invoice.discount_type === 'percent' ? `Discount (${Number(invoice.discount_value || 0)}%)` : 'Discount'}</Text><Text style={[styles.totalLineValue, styles.discountLabel]}>-{money(discountAmount)}</Text></View> : null}
            <View style={styles.totalLine}><Text style={styles.totalLineLabel}>Taxable Value</Text><Text style={styles.totalLineValue}>{money(invoice.taxable_value)}</Text></View>
            {invoice.is_igst ? <View style={styles.totalLine}><Text style={styles.totalLineLabel}>IGST @ {igstRate}%</Text><Text style={styles.totalLineValue}>{money(invoice.igst_amount)}</Text></View> : <><View style={styles.totalLine}><Text style={styles.totalLineLabel}>CGST @ {cgstRate}%</Text><Text style={styles.totalLineValue}>{money(invoice.cgst_amount)}</Text></View><View style={styles.totalLine}><Text style={styles.totalLineLabel}>SGST @ {cgstRate}%</Text><Text style={styles.totalLineValue}>{money(invoice.sgst_amount)}</Text></View></>}
          </View><View style={styles.grandTotal}><Text style={styles.grandLabel}>GRAND TOTAL</Text><Text style={styles.grandValue}>{money(invoice.total_amount)}</Text></View></View>
        </View>

        <View style={[styles.notes, compact ? styles.notesCompact : {}]} wrap={false}><View style={styles.iconTile}><LineIcon name="notes" size={16} /></View><View style={styles.notesBody}>
          <Text style={styles.notesTitle}>NOTES</Text>{invoice.notes ? <Text style={styles.noteLine}>•  {invoice.notes}</Text> : null}<Text style={styles.noteLine}>•  This is a computer-generated invoice and does not require a physical signature.</Text><Text style={styles.noteLine}>•  Disputes shall be governed by the dispute resolution provisions of the applicable agreement.</Text>{brand.email && <Text style={styles.noteLine}>•  For any queries: {brand.email}</Text>}
        </View></View>

        <InvoiceFooter brand={brand} />
      </Page>
    </Document>
  );
}
