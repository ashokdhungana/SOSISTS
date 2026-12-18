import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import QRCode from "qrcode";

export interface TicketPdfInput {
  name: string;
  school: string;
  className: string;
  teamName: string | null;
  regNo: string;
  verifyCode: string;
}

const INK = rgb(0.11, 0.14, 0.21);
const INK_SOFT = rgb(0.42, 0.44, 0.5);
const AMBER = rgb(0.79, 0.48, 0.1);

const PAGE_WIDTH = 340;
const MARGIN = 24;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

/**
 * pdf-lib's standard fonts only support WinAnsi (Windows-1252) — anything
 * outside printable ASCII (Devanagari, emoji, smart quotes from phone
 * autocorrect, etc.) makes drawText/widthOfTextAtSize throw. Participant
 * names/schools/team names are free-text from a signup form, so this can't
 * be assumed away; strip to a safe subset instead of ever crashing the
 * caller (buildTicketPdf must never throw — it runs inline in a "confirm
 * payment" admin action, not somewhere a failure is safe to propagate).
 */
export function toPdfSafeText(text: string, fallback: string): string {
  const safe = text
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return safe || fallback;
}

export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Builds a one-page PDF ticket: QR code drawn as vector rectangles straight
 * from the QR matrix (no PNG/zlib involved — pdf-lib and the `qrcode`
 * library's module grid are both pure JS, which is what makes this safe to
 * run in a Workers runtime with no filesystem or native image codecs).
 */
export async function buildTicketPdf(opts: TicketPdfInput): Promise<Uint8Array> {
  const qr = QRCode.create(`${opts.regNo}:${opts.verifyCode}`);
  const size = qr.modules.size;

  const pdfDoc = await PDFDocument.create();
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const name = toPdfSafeText(opts.name, "Participant");
  const school = toPdfSafeText(opts.school, "");
  const className = toPdfSafeText(opts.className, "");
  const teamName = opts.teamName ? toPdfSafeText(opts.teamName, "Solo participant") : "Solo participant";

  const qrBoxSize = CONTENT_WIDTH;
  const schoolLines = wrapText(school ? `${school} · Class ${className}` : `Class ${className}`, regular, 10, CONTENT_WIDTH);
  const nameLines = wrapText(name, bold, 14, CONTENT_WIDTH);
  const teamLines = wrapText(`Team: ${teamName}`, regular, 10, CONTENT_WIDTH);

  const pageHeight =
    60 + // header
    qrBoxSize +
    24 + // regNo
    30 +
    nameLines.length * 16 +
    schoolLines.length * 13 +
    teamLines.length * 13 +
    40; // verify code + footer note

  const page = pdfDoc.addPage([PAGE_WIDTH, pageHeight]);

  let y = pageHeight - 32;
  page.drawText("CATALYST.", { x: MARGIN, y, size: 20, font: bold, color: INK });
  y -= 14;
  page.drawText("by ISTSSOS · Ticket", { x: MARGIN, y, size: 9, font: regular, color: INK_SOFT });

  y -= 28;
  const originX = (PAGE_WIDTH - qrBoxSize) / 2;
  const originY = y - qrBoxSize;
  const cell = qrBoxSize / size;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (qr.modules.get(row, col)) {
        page.drawRectangle({
          x: originX + col * cell,
          y: originY + (size - row - 1) * cell,
          width: cell,
          height: cell,
          color: INK,
        });
      }
    }
  }
  y = originY - 30;

  page.drawText(opts.regNo, { x: MARGIN, y, size: 24, font: bold, color: AMBER });
  y -= 28;

  for (const line of nameLines) {
    page.drawText(line, { x: MARGIN, y, size: 14, font: bold, color: INK });
    y -= 16;
  }
  for (const line of schoolLines) {
    page.drawText(line, { x: MARGIN, y, size: 10, font: regular, color: INK_SOFT });
    y -= 13;
  }
  for (const line of teamLines) {
    page.drawText(line, { x: MARGIN, y, size: 10, font: regular, color: INK_SOFT });
    y -= 13;
  }

  y -= 6;
  page.drawText(`Verification No. ${opts.verifyCode}`, { x: MARGIN, y, size: 9, font: regular, color: INK_SOFT });
  y -= 16;
  page.drawText("Bring this ticket (printed or on your phone) to check in.", {
    x: MARGIN,
    y,
    size: 7.5,
    font: regular,
    color: INK_SOFT,
  });

  return pdfDoc.save();
}
