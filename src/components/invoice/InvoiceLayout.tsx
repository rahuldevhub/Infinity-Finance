import { Circle, Image, Line, Path, Rect, Svg, Text, View } from '@react-pdf/renderer';
import type { ReactNode } from 'react';
import { stateWithCode } from './invoiceStyles';
import { BUSINESS_STATE_CODE } from '../../types';
import { BUSINESS, getBrandDetails } from '../../constants/businessDetails';
import { styles } from './invoiceStyles';
type Brand = ReturnType<typeof getBrandDetails>;
type Recipient = {
  name?: string | null;
  address?: string | null;
  state?: string | null;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
};
type IconName =
  'mail' | 'globe' | 'phone' | 'document' | 'calendar' | 'tag' | 'building' | 'user' | 'pin' | 'layers' | 'notes';

export function LineIcon({
  name,
  color = '#071d3a',
  size = 14,
}: {
  name: IconName;
  color?: string;
  size?: number;
}) {
  const common = {
    fill: 'none',
    stroke: color,
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'mail' && (
        <>
          <Rect x="3" y="5" width="18" height="14" rx="2" {...common} />
          <Path d="M4 7l8 6 8-6" {...common} />
        </>
      )}
      {name === 'globe' && (
        <>
          <Circle cx="12" cy="12" r="9" {...common} />
          <Path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" {...common} />
        </>
      )}
      {name === 'phone' && (
        <Path d="M7 3l3 4-2 2c2 4 4 6 8 8l2-2 4 3c-1 3-3 4-6 3C9 19 5 15 3 8 2 5 4 3 7 3z" {...common} />
      )}
      {name === 'document' && (
        <>
          <Path d="M6 3h8l4 4v14H6zM14 3v5h5" {...common} />
          <Line x1="9" y1="12" x2="15" y2="12" {...common} />
          <Line x1="9" y1="16" x2="15" y2="16" {...common} />
        </>
      )}
      {name === 'calendar' && (
        <>
          <Rect x="3" y="5" width="18" height="16" rx="2" {...common} />
          <Line x1="3" y1="10" x2="21" y2="10" {...common} />
          <Line x1="8" y1="3" x2="8" y2="7" {...common} />
          <Line x1="16" y1="3" x2="16" y2="7" {...common} />
        </>
      )}
      {name === 'tag' && (
        <>
          <Path d="M3 12V4h8l10 10-7 7z" {...common} />
          <Circle cx="8" cy="8" r="1.5" {...common} />
        </>
      )}
      {name === 'building' && (
        <>
          <Path d="M5 21V5l7-3 7 3v16M3 21h18" {...common} />
          <Line x1="9" y1="7" x2="9" y2="9" {...common} />
          <Line x1="15" y1="7" x2="15" y2="9" {...common} />
          <Line x1="9" y1="12" x2="9" y2="14" {...common} />
          <Line x1="15" y1="12" x2="15" y2="14" {...common} />
          <Path d="M10 21v-4h4v4" {...common} />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx="12" cy="8" r="4" {...common} />
          <Path d="M4 21c1-5 4-7 8-7s7 2 8 7" {...common} />
        </>
      )}
      {name === 'pin' && (
        <>
          <Path d="M12 22s7-7 7-13a7 7 0 10-14 0c0 6 7 13 7 13z" {...common} />
          <Circle cx="12" cy="9" r="2" {...common} />
        </>
      )}
      {name === 'layers' && (
        <>
          <Path d="M12 3L3 8l9 5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5" {...common} />
        </>
      )}
      {name === 'notes' && (
        <>
          <Path d="M6 3h12v18H6z" {...common} />
          <Line x1="9" y1="8" x2="15" y2="8" {...common} />
          <Line x1="9" y1="12" x2="15" y2="12" {...common} />
          <Line x1="9" y1="16" x2="13" y2="16" {...common} />
        </>
      )}
    </Svg>
  );
}

export function MetaRow({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <View style={styles.metaRow}>
      <View style={styles.iconTile}>
        <LineIcon name={icon} size={15} />
      </View>
      <View>
        <Text style={styles.metaLabel}>{label}</Text>
        {children}
      </View>
    </View>
  );
}

export function InvoiceHeader({ brand, logo }: { brand: Brand; logo: string | null }) {
  return (
    <>
      {' '}
      <View style={styles.header}>
        <View style={styles.headerGlow} />
        <View style={styles.headerAccent} />
        <View style={styles.brand}>
          {logo ? <Image src={logo} style={styles.logo} /> : null}
          <View style={styles.brandDivider} />
          <View>
            <Text style={styles.brandName}>{brand.brandName.toUpperCase()}</Text>
            <Text style={styles.brandTagline}>{brand.tagline}</Text>
            <View style={styles.brandUnderline} />
          </View>
        </View>
        <View style={styles.contactBlock}>
          {brand.email && (
            <View style={styles.contactRow}>
              <View style={styles.contactIcon}>
                <LineIcon name="mail" color="#ffffff" size={12} />
              </View>
              <Text style={styles.contactText}>{brand.email}</Text>
            </View>
          )}
          {brand.website && (
            <View style={styles.contactRow}>
              <View style={styles.contactIcon}>
                <LineIcon name="globe" color="#ffffff" size={12} />
              </View>
              <Text style={styles.contactText}>{brand.website}</Text>
            </View>
          )}
          {brand.phone && (
            <View style={styles.contactRow}>
              <View style={styles.contactIcon}>
                <LineIcon name="phone" color="#ffffff" size={12} />
              </View>
              <Text style={styles.contactText}>{brand.phone}</Text>
            </View>
          )}
        </View>
      </View>
      <View style={styles.redRule} />
    </>
  );
}
export function InvoiceFooter({ brand }: { brand: Brand }) {
  return (
    <View style={styles.footer} fixed>
      <View style={styles.footerBody}>
        {brand.website && (
          <View style={styles.footerItem}>
            <View style={styles.contactIcon}>
              <LineIcon name="globe" size={11} />
            </View>
            <Text style={styles.footerText}>{brand.website}</Text>
          </View>
        )}
        <View style={styles.footerItem}>
          <View style={styles.contactIcon}>
            <LineIcon name="pin" size={11} />
          </View>
          <Text style={styles.footerText}>
            {BUSINESS.gstAddress}, {BUSINESS.city} - {BUSINESS.pincode}
          </Text>
        </View>
        {brand.email && (
          <View style={styles.footerItem}>
            <View style={styles.contactIcon}>
              <LineIcon name="mail" size={11} />
            </View>
            <Text style={styles.footerText}>{brand.email}</Text>
          </View>
        )}
        {brand.phone && (
          <View style={styles.footerItem}>
            <View style={styles.contactIcon}>
              <LineIcon name="phone" size={11} />
            </View>
            <Text style={styles.footerText}>{brand.phone}</Text>
          </View>
        )}
      </View>
      <View style={styles.footerStripe} />
      <View style={styles.footerRed} />
    </View>
  );
}
export function BillingCards({ brand, billTo, compact }: { brand: Brand; billTo: Recipient; compact: boolean }) {
  const isInfinity = brand.brandName === BUSINESS.legalName;
  return (
    <View style={styles.clientRow}>
      <View style={[styles.card, styles.cardLeft, compact ? styles.cardCompact : {}]}>
        <View style={styles.cardHeader}>
          <View style={styles.iconTile}>
            <LineIcon name="building" size={16} />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.overline}>BILLED BY</Text>
            <Text style={styles.clientName}>{brand.brandName}</Text>
            {!isInfinity && <Text style={styles.unitText}>(A unit of {BUSINESS.legalName})</Text>}
            <Text style={styles.address}>{BUSINESS.gstAddress},</Text>
            <Text style={styles.address}>
              {BUSINESS.city}, {stateWithCode(BUSINESS.state, BUSINESS_STATE_CODE)} - {BUSINESS.pincode}
            </Text>
            <Text style={styles.gstin}>GSTIN: {BUSINESS.gstin}</Text>
            <Text style={styles.clientContact}>{[brand.email, brand.phone].filter(Boolean).join('  |  ')}</Text>
          </View>
        </View>
      </View>
      <View style={[styles.card, compact ? styles.cardCompact : {}]}>
        <View style={styles.cardHeader}>
          <View style={styles.iconTile}>
            <LineIcon name="user" size={16} />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.overline}>BILLED TO</Text>
            <Text style={styles.clientName}>{billTo.name || '-'}</Text>
            {billTo.address ? <Text style={styles.address}>{billTo.address}</Text> : null}
            {billTo.state ? <Text style={styles.address}>{stateWithCode(billTo.state)}</Text> : null}
            {billTo.gstin ? <Text style={styles.gstin}>GSTIN: {billTo.gstin}</Text> : null}
            {billTo.email ? <Text style={styles.clientContact}>Email: {billTo.email}</Text> : null}
            {billTo.phone ? <Text style={styles.clientContact}>Phone: {billTo.phone}</Text> : null}
          </View>
        </View>
      </View>
    </View>
  );
}
