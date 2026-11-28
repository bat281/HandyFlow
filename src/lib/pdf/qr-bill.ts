import "server-only";
import PDFDocument from "pdfkit";
import { PDFDocument as PdfLibDocument } from "pdf-lib";
import { SwissQRBill } from "swissqrbill/pdf";
import type { Data } from "swissqrbill/types";

/** Renders the Swiss QR-bill payment part (French) at the bottom of an otherwise empty A4 page. */
async function renderQrBillPage(data: Data): Promise<Buffer> {
  // Validates the data (IBAN, reference, address lengths…) and throws a ValidationError when invalid.
  const bill = new SwissQRBill(data, { language: "FR", fontName: "Helvetica", scissors: true });
  const doc = new PDFDocument({ size: "A4", margin: 0, autoFirstPage: true });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  bill.attachTo(doc);
  doc.end();
  return done;
}

/**
 * Draws the QR-bill onto the last page of the invoice PDF. The invoice layout keeps the
 * bottom 105 mm of its last page empty for it (see CommercialDocument.reserveQrBill).
 */
export async function appendQrBill(invoicePdf: Buffer, data: Data): Promise<Buffer> {
  const qrPdf = await renderQrBillPage(data);
  const out = await PdfLibDocument.load(invoicePdf);
  const [qrPage] = await out.embedPdf(qrPdf, [0]);
  const pages = out.getPages();
  const last = pages[pages.length - 1];
  last.drawPage(qrPage, { x: 0, y: 0, width: last.getWidth(), height: last.getHeight() });
  return Buffer.from(await out.save());
}
