/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> has no alt attribute */
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { computeTotals } from "@/lib/documents/totals";
import { formatAddress, formatDate, formatNumber, formatQuantity, fullName } from "@/lib/format";
import type { Company, Customer, DocumentItem, DocumentKind } from "@/lib/types";

Font.registerHyphenationCallback((word) => [word]);

const NAVY = "#14213d";
const GREY = "#64748b";
const LINE = "#e2e8f0";
const MM = 72 / 25.4;
/** The QR-bill payment part takes the bottom 105 mm of the last page. */
export const QR_BILL_HEIGHT = 105 * MM;
const PAGE_BOTTOM = 64;

export type CommercialDocumentData = {
  kind: DocumentKind;
  company: Company;
  customer: Customer;
  doc: {
    number: string | null;
    status: string;
    title: string | null;
    issue_date: string;
    end_date: string | null;
    notes: string | null;
    currency: string;
    subtotal: number;
    tax_total: number;
    total: number;
  };
  items: DocumentItem[];
  logo: Buffer | null;
  /** Free space at the bottom of the last page for the QR-bill (added afterwards). */
  reserveQrBill: boolean;
  quoteNumber?: string | null;
  paymentReference?: string | null;
  /** Deposit asked on a quote, paid with the QR-bill at the bottom of the last page. */
  deposit?: { percent: number; amount: number } | null;
};

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: PAGE_BOTTOM, paddingHorizontal: 40, fontSize: 9, fontFamily: "Helvetica", color: "#1e293b" },
  // react-pdf computes lineHeight from the element's own fontSize (not the inherited one): keep both together.
  para: { fontSize: 9, lineHeight: 1.45 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 },
  logo: { maxWidth: 150, maxHeight: 60, objectFit: "contain" },
  companyName: { fontSize: 14, fontFamily: "Helvetica-Bold", color: NAVY },
  companyBlock: { textAlign: "right", color: GREY, fontSize: 8.5, lineHeight: 1.4 },
  addressRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16, minHeight: 76 },
  sender: { fontSize: 7, color: GREY, marginBottom: 4, textDecoration: "underline" },
  recipient: { width: 220, marginRight: 10, lineHeight: 1.4, fontSize: 10 },
  strong: { fontFamily: "Helvetica-Bold" },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 6, borderBottomWidth: 2, marginBottom: 10 },
  title: { fontSize: 17, fontFamily: "Helvetica-Bold", lineHeight: 1.2 },
  stamp: { fontSize: 9, fontFamily: "Helvetica-Bold", borderWidth: 1, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 },
  meta: { flexDirection: "row", flexWrap: "wrap", marginBottom: 14, rowGap: 4 },
  metaItem: { width: "33%" },
  metaKey: { fontSize: 7, color: GREY, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 1 },
  subject: { fontSize: 10, fontFamily: "Helvetica-Bold", marginBottom: 10 },
  th: { flexDirection: "row", backgroundColor: "#f1f5f9", paddingVertical: 4, paddingHorizontal: 4, fontFamily: "Helvetica-Bold", fontSize: 8 },
  tr: { flexDirection: "row", paddingVertical: 4, paddingHorizontal: 4, borderBottomWidth: 0.5, borderBottomColor: LINE },
  cPos: { width: 18, color: GREY },
  cDesc: { flex: 1, paddingRight: 6 },
  cQty: { width: 62, textAlign: "right" },
  cPrice: { width: 62, textAlign: "right" },
  cVat: { width: 36, textAlign: "right" },
  cAmount: { width: 70, textAlign: "right" },
  totals: { marginLeft: "auto", width: 230, marginTop: 8 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  grandTotal: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: NAVY, marginTop: 4, paddingTop: 5, fontSize: 11, fontFamily: "Helvetica-Bold" },
  section: { marginTop: 12 },
  sectionTitle: { fontSize: 9.5, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  muted: { color: GREY },
  signatures: { flexDirection: "row", gap: 24, marginTop: 30 },
  sigBox: { flex: 1, borderTopWidth: 0.5, borderTopColor: GREY, paddingTop: 4, color: GREY, fontSize: 8 },
  footerLine: { position: "absolute", bottom: 46, left: 40, right: 40, borderTopWidth: 0.5, borderTopColor: LINE },
  footerText: { position: "absolute", bottom: 22, left: 40, width: 420, fontSize: 7.5, color: GREY, lineHeight: 1.3 },
  pageNumber: { position: "absolute", bottom: 22, right: 40, width: 80, textAlign: "right", fontSize: 7.5, color: GREY },
});

export function CommercialDocument({ kind, company, customer, doc, items, logo, reserveQrBill, quoteNumber, paymentReference, deposit }: CommercialDocumentData) {
  const accent = company.document_accent_color || NAVY;
  const isQuote = kind === "quote";
  const vat = items.some((i) => Number(i.tax_rate) > 0) || Number(doc.tax_total) > 0;
  const totals = computeTotals(items.map((i) => ({ quantity: Number(i.quantity), unit_price: Number(i.unit_price), tax_rate: Number(i.tax_rate) })), vat);
  const currency = doc.currency || "CHF";
  const docTitle = isQuote ? "Devis" : "Facture";
  const stamp =
    doc.status === "draft" ? { text: "BROUILLON", color: "#b45309", border: "#f59e0b" }
    : doc.status === "cancelled" ? { text: "ANNULÉE", color: "#b91c1c", border: "#ef4444" }
    : doc.status === "paid" ? { text: "PAYÉE", color: "#15803d", border: "#22c55e" }
    : null;
  const companyAddress = formatAddress(company);
  const footerLeft = [company.name, companyAddress, company.vat_number].filter(Boolean).join(" · ");
  const customerName = fullName(customer);

  return (
    <Document title={`${docTitle} ${doc.number ?? ""}`.trim()} author={company.name} creator="HandyFlow" language="fr-CH">
      <Page size="A4" style={s.page}>
        <View style={s.header} fixed>
          <View>{logo ? <Image src={logo} style={s.logo} /> : <Text style={[s.companyName, { color: accent }]}>{company.name}</Text>}</View>
          <View style={s.companyBlock}>
            {logo && <Text style={[s.strong, { color: "#1e293b" }]}>{company.name}</Text>}
            {company.address_line && <Text>{company.address_line}</Text>}
            {(company.postal_code || company.city) && <Text>{[company.postal_code, company.city].filter(Boolean).join(" ")}</Text>}
            {company.phone && <Text>{company.phone}</Text>}
            {company.email && <Text>{company.email}</Text>}
            {company.website && <Text>{company.website}</Text>}
          </View>
        </View>

        {/* Recipient on the right: fits a Swiss window envelope (C5/6, window right). */}
        <View style={s.addressRow}>
          <View />
          <View style={s.recipient}>
            <Text style={s.sender}>{[company.name, companyAddress].filter(Boolean).join(", ")}</Text>
            {customer.company_name && <Text style={s.strong}>{customer.company_name}</Text>}
            <Text style={customer.company_name ? undefined : s.strong}>{customerName}</Text>
            {customer.address_line && <Text>{customer.address_line}</Text>}
            {(customer.postal_code || customer.city) && <Text>{[customer.postal_code, customer.city].filter(Boolean).join(" ")}</Text>}
          </View>
        </View>

        <View style={[s.titleRow, { borderBottomColor: accent }]}>
          <Text style={[s.title, { color: accent }]}>{docTitle}{doc.number ? ` N° ${doc.number}` : ""}</Text>
          {stamp && <Text style={[s.stamp, { color: stamp.color, borderColor: stamp.border }]}>{stamp.text}</Text>}
        </View>

        <View style={s.meta}>
          <Meta k="Date" v={formatDate(doc.issue_date)} />
          {doc.end_date && <Meta k={isQuote ? "Valable jusqu'au" : "Échéance"} v={formatDate(doc.end_date)} />}
          {vat && company.vat_number && <Meta k="N° TVA" v={company.vat_number} />}
          {quoteNumber && <Meta k="Selon devis" v={quoteNumber} />}
          {customer.phone && <Meta k="Tél. client" v={customer.phone} />}
        </View>

        {doc.title && <Text style={s.subject}>Objet : {doc.title}</Text>}

        <View style={s.th}>
          <Text style={s.cPos}>#</Text>
          <Text style={s.cDesc}>Désignation</Text>
          <Text style={s.cQty}>Quantité</Text>
          <Text style={s.cPrice}>Prix unit.</Text>
          {vat && <Text style={s.cVat}>TVA</Text>}
          <Text style={s.cAmount}>Montant {currency}</Text>
        </View>
        {items.map((i, idx) => (
          <View key={idx} style={s.tr} wrap={false}>
            <Text style={s.cPos}>{idx + 1}</Text>
            <Text style={[s.cDesc, s.para]}>{i.description}</Text>
            <Text style={s.cQty}>{formatQuantity(Number(i.quantity))}{i.unit ? ` ${i.unit}` : ""}</Text>
            <Text style={s.cPrice}>{formatNumber(Number(i.unit_price))}</Text>
            {vat && <Text style={s.cVat}>{Number(i.tax_rate)} %</Text>}
            <Text style={s.cAmount}>{formatNumber(Number(i.line_total))}</Text>
          </View>
        ))}

        <View style={s.totals} wrap={false}>
          <TotalRow k={vat ? "Sous-total HT" : "Sous-total"} v={formatNumber(Number(doc.subtotal))} />
          {totals.vat.map((g) => <TotalRow key={g.rate} k={`TVA ${g.rate} % sur ${formatNumber(g.base)}`} v={formatNumber(g.amount)} />)}
          {totals.rounding !== 0 && <TotalRow k="Arrondi" v={formatNumber(totals.rounding)} />}
          <View style={s.grandTotal}>
            <Text>{vat ? `Total TTC ${currency}` : `Total ${currency}`}</Text>
            <Text>{formatNumber(Number(doc.total))}</Text>
          </View>
        </View>

        {!isQuote && (
          <View style={s.section} wrap={false}>
            <Text style={s.para}>
              {doc.end_date ? `Payable jusqu'au ${formatDate(doc.end_date)}` : "Payable à réception"}
              {company.iban ? `, sur le compte IBAN ${company.iban} (${company.name}).` : "."}
              {paymentReference ? " Scannez le QR ci-dessous avec l'app TWINT ou votre app bancaire pour payer." : ""}
            </Text>
          </View>
        )}
        {isQuote && doc.end_date && (
          <View style={s.section}>
            <Text style={[s.para, s.muted]}>Offre valable jusqu&apos;au {formatDate(doc.end_date)}.{vat ? "" : " Montants sans TVA."}</Text>
          </View>
        )}

        {doc.notes && (
          <View style={s.section}>
            <Text style={[s.sectionTitle, { color: accent }]}>Remarques</Text>
            <Text style={s.para}>{doc.notes}</Text>
          </View>
        )}

        {isQuote && (
          <View wrap={false}>
            <Text style={[s.section, s.para]}>Bon pour accord : merci de nous retourner ce devis daté et signé.</Text>
            {deposit && paymentReference && (
              <Text style={s.para}>
                Un acompte de {formatNumber(deposit.percent, 0)} %, soit {doc.currency} {formatNumber(deposit.amount)}, est demandé à la commande.
                Scannez le QR ci-dessous avec l&apos;app TWINT ou votre app bancaire pour le régler.
              </Text>
            )}
            <View style={s.signatures}>
              <Text style={s.sigBox}>Lieu et date</Text>
              <Text style={s.sigBox}>Signature du client</Text>
            </View>
          </View>
        )}

        {/* Keeps the bottom of the last page free for the QR-bill payment part. */}
        {reserveQrBill && <View wrap={false} style={{ height: QR_BILL_HEIGHT - PAGE_BOTTOM + 2 }} />}

        {!reserveQrBill && <View style={s.footerLine} fixed />}
        <Text
          style={s.footerText}
          fixed
          render={({ pageNumber, totalPages }) =>
            reserveQrBill && pageNumber === totalPages ? "" : company.document_footer ? `${footerLeft}\n${company.document_footer}` : footerLeft
          }
        />
        <Text
          style={s.pageNumber}
          fixed
          render={({ pageNumber, totalPages }) => (reserveQrBill && pageNumber === totalPages ? "" : `Page ${pageNumber} / ${totalPages}`)}
        />
      </Page>
    </Document>
  );
}

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.metaItem}>
      <Text style={s.metaKey}>{k}</Text>
      <Text>{v}</Text>
    </View>
  );
}
function TotalRow({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.totalRow}>
      <Text style={s.muted}>{k}</Text>
      <Text>{v}</Text>
    </View>
  );
}
