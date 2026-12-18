import { PDFDocument, PDFFont, StandardFonts, degrees, rgb, type RGB } from "pdf-lib";
import QRCode from "qrcode";
import { toPdfSafeText, wrapText } from "./ticket-pdf";

export interface BadgeData {
  regNo: string;
  verifyCode: string | null;
  name: string;
  school: string;
  teamName: string | null;
}

const MM = 2.834645669291339;
const PAGE_W = 210 * MM;
const PAGE_H = 297 * MM;
const CARD_W = 105 * MM;
const CARD_H = 148 * MM;
const MARGIN_Y = (PAGE_H - 2 * CARD_H) / 2;

const NAVY_DARK = rgb(0.086, 0.2, 0.373);
const NAVY_LIGHT = rgb(0.165, 0.322, 0.596);
const GOLD = rgb(0.961, 0.651, 0.137);
const LIGHT_BLUE = rgb(0.31, 0.765, 0.969);
const SUBTITLE_BLUE = rgb(0.812, 0.878, 0.961);
const FIELD_BG = rgb(0.933, 0.953, 0.984);
const QR_BORDER = rgb(0.812, 0.847, 0.902);
const WHITE = rgb(1, 1, 1);
const BORDER_GRAY = rgb(0.72, 0.74, 0.78);

// Leaf ellipses copied from the admin ID-card HTML's inline laurel SVG
// (viewBox 120x100) — kept as one source of truth for the wreath shape,
// just replayed here with pdf-lib's own drawing primitives since a Workers
// request can't render HTML/CSS to a PDF.
const LEAVES: Array<[number, number, number]> = [
  [28, 78, -30],
  [18, 63, -55],
  [16, 46, -85],
  [22, 30, -110],
  [32, 17, -135],
  [92, 78, 30],
  [102, 63, 55],
  [104, 46, 85],
  [98, 30, 110],
  [88, 17, 135],
];

function lerpColor(a: RGB, b: RGB, t: number): RGB {
  return rgb(a.red + (b.red - a.red) * t, a.green + (b.green - a.green) * t, a.blue + (b.blue - a.blue) * t);
}

function centerText(
  page: import("pdf-lib").PDFPage,
  text: string,
  font: PDFFont,
  size: number,
  color: RGB,
  centerX: number,
  y: number,
) {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: centerX - width / 2, y, size, font, color });
}

function drawQr(page: import("pdf-lib").PDFPage, data: string, x: number, y: number, size: number, color: RGB) {
  const qr = QRCode.create(data);
  const modules = qr.modules.size;
  const cell = size / modules;
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (qr.modules.get(row, col)) {
        page.drawRectangle({ x: x + col * cell, y: y + size - (row + 1) * cell, width: cell, height: cell, color });
      }
    }
  }
}

function drawCard(
  page: import("pdf-lib").PDFPage,
  x0: number,
  y0: number,
  row: BadgeData,
  bold: PDFFont,
  regular: PDFFont,
) {
  const headerH = 46 * MM;
  const footerH = 16 * MM;

  // Outer cut guide
  page.drawRectangle({
    x: x0,
    y: y0,
    width: CARD_W,
    height: CARD_H,
    borderColor: BORDER_GRAY,
    borderWidth: 0.75,
    borderDashArray: [4, 3],
  });

  // Header gradient (banded approximation of the navy CSS gradient)
  const headerBottom = y0 + CARD_H - headerH;
  const bands = 10;
  const bandH = headerH / bands;
  for (let i = 0; i < bands; i++) {
    page.drawRectangle({
      x: x0,
      y: headerBottom + i * bandH,
      width: CARD_W,
      height: bandH + 0.75,
      color: lerpColor(NAVY_LIGHT, NAVY_DARK, i / (bands - 1)),
    });
  }

  // Gold corner wedges
  page.drawSvgPath(`M0 0 L${9 * MM} 0 L0 ${13 * MM} Z`, { x: x0, y: y0 + CARD_H, color: GOLD });
  page.drawSvgPath(`M0 0 L${-9 * MM} 0 L0 ${13 * MM} Z`, { x: x0 + CARD_W, y: y0 + CARD_H, color: GOLD });

  let cy = y0 + CARD_H - 5 * MM;

  // Notch
  const notchW = 20 * MM;
  const notchH = 1.2 * MM;
  page.drawRectangle({ x: x0 + (CARD_W - notchW) / 2, y: cy - notchH, width: notchW, height: notchH, color: WHITE, opacity: 0.9 });
  cy -= notchH + 3 * MM;

  // Emblem (laurel + atom), svg viewBox 120x100 scaled to ~20mm wide
  const emblemW = 20 * MM;
  const s = emblemW / 120;
  const emblemOriginX = x0 + CARD_W / 2 - emblemW / 2;
  const emblemTopY = cy;
  for (const [lx, ly, rot] of LEAVES) {
    page.drawEllipse({
      x: emblemOriginX + lx * s,
      y: emblemTopY - ly * s,
      xScale: 7 * s,
      yScale: 3.2 * s,
      rotate: degrees(rot),
      color: WHITE,
      opacity: 0.9,
    });
  }
  page.drawSvgPath("M30 85 Q10 70 15 45 Q18 25 35 12", {
    x: emblemOriginX,
    y: emblemTopY,
    scale: s,
    borderColor: WHITE,
    borderWidth: 1.2 / s,
    borderOpacity: 0.9,
  });
  page.drawSvgPath("M90 85 Q110 70 105 45 Q102 25 85 12", {
    x: emblemOriginX,
    y: emblemTopY,
    scale: s,
    borderColor: WHITE,
    borderWidth: 1.2 / s,
    borderOpacity: 0.9,
  });
  const atomCx = emblemOriginX + 60 * s;
  const atomCy = emblemTopY - 48 * s;
  for (const rot of [0, 60, 120]) {
    page.drawEllipse({ x: atomCx, y: atomCy, xScale: 26 * s, yScale: 10 * s, rotate: degrees(rot), borderColor: WHITE, borderWidth: 1.2, opacity: 0.9 });
  }
  page.drawEllipse({ x: atomCx, y: atomCy, xScale: 5 * s, yScale: 5 * s, color: WHITE, opacity: 0.9 });
  cy -= 100 * s + 1.5 * MM;

  // Wordmark
  const wordSize = 17;
  const istsText = "ISTS ";
  const catText = "CATALYST";
  const totalWidth = bold.widthOfTextAtSize(istsText, wordSize) + bold.widthOfTextAtSize(catText, wordSize);
  const wordStartX = x0 + CARD_W / 2 - totalWidth / 2;
  cy -= wordSize * 0.78;
  page.drawText(istsText, { x: wordStartX, y: cy, size: wordSize, font: bold, color: LIGHT_BLUE });
  page.drawText(catText, { x: wordStartX + bold.widthOfTextAtSize(istsText, wordSize), y: cy, size: wordSize, font: bold, color: WHITE });
  cy -= 3.2 * MM;

  // Subtitle
  centerText(page, "INTERSCHOOL HACKATHON \u00b7 2026", regular, 6.5, SUBTITLE_BLUE, x0 + CARD_W / 2, cy);
  cy -= 4.5 * MM;

  // Pill
  const pillText = "PARTICIPANT";
  const pillPadX = 5 * MM;
  const pillH = 7 * MM;
  const pillW = bold.widthOfTextAtSize(pillText, 8.5) + pillPadX * 2;
  page.drawRectangle({ x: x0 + CARD_W / 2 - pillW / 2, y: cy - pillH, width: pillW, height: pillH, color: GOLD });
  centerText(page, pillText, bold, 8.5, NAVY_DARK, x0 + CARD_W / 2, cy - pillH / 2 - 3);

  // Body fields
  const padX = 5 * MM;
  const fieldW = CARD_W - padX * 2;
  let by = headerBottom - 4.5 * MM;

  const drawField = (label: string, value: string, height: number) => {
    page.drawRectangle({ x: x0 + padX, y: by - height, width: fieldW, height, color: FIELD_BG });
    page.drawRectangle({ x: x0 + padX, y: by - height, width: 1 * MM, height, color: NAVY_LIGHT });
    page.drawText(label, { x: x0 + padX + 3.5 * MM, y: by - 4.2 * MM, size: 6, font: bold, color: NAVY_LIGHT });
    const lines = wrapText(value, bold, 10, fieldW - 7 * MM);
    let vy = by - 8.5 * MM;
    for (const line of lines.slice(0, 2)) {
      page.drawText(line, { x: x0 + padX + 3.5 * MM, y: vy, size: 10, font: bold, color: NAVY_DARK });
      vy -= 4.2 * MM;
    }
    by -= height + 3 * MM;
  };

  drawField("FULL NAME", toPdfSafeText(row.name, "Participant"), 13 * MM);
  drawField("SCHOOL", toPdfSafeText(row.school, ""), 13 * MM);

  const footerTop = y0 + footerH;
  const teamRowH = by - (footerTop + 3 * MM);
  const qrSize = 22 * MM;
  const teamFieldW = fieldW - qrSize - 3.5 * MM;
  page.drawRectangle({ x: x0 + padX, y: footerTop + 3 * MM, width: teamFieldW, height: teamRowH, color: FIELD_BG });
  page.drawRectangle({ x: x0 + padX, y: footerTop + 3 * MM, width: 1 * MM, height: teamRowH, color: NAVY_LIGHT });
  page.drawText("TEAM", { x: x0 + padX + 3.5 * MM, y: footerTop + 3 * MM + teamRowH / 2 + 1 * MM, size: 6, font: bold, color: NAVY_LIGHT });
  const teamValue = row.teamName ? toPdfSafeText(row.teamName, "Solo") : "Solo";
  page.drawText(teamValue, { x: x0 + padX + 3.5 * MM, y: footerTop + 3 * MM + teamRowH / 2 - 3.5 * MM, size: 10, font: bold, color: NAVY_DARK });

  const qrX = x0 + CARD_W - padX - qrSize;
  const qrY = footerTop + 3 * MM + (teamRowH - qrSize) / 2;
  page.drawRectangle({ x: qrX, y: qrY, width: qrSize, height: qrSize, color: WHITE, borderColor: QR_BORDER, borderWidth: 1 });
  const qrInset = 1.5 * MM;
  drawQr(page, `${row.regNo}:${row.verifyCode ?? ""}`, qrX + qrInset, qrY + qrInset, qrSize - qrInset * 2, NAVY_DARK);

  // Footer
  page.drawRectangle({ x: x0, y: y0, width: CARD_W, height: footerH, color: NAVY_DARK });
  page.drawText("19-20", { x: x0 + padX, y: y0 + footerH / 2 - 0.5 * MM, size: 13, font: bold, color: WHITE });
  page.drawText("DEC 2026", { x: x0 + padX, y: y0 + 2.2 * MM, size: 5.5, font: bold, color: GOLD });
  page.drawLine({
    start: { x: x0 + padX + 13 * MM, y: y0 + 2.5 * MM },
    end: { x: x0 + padX + 13 * MM, y: y0 + footerH - 2.5 * MM },
    thickness: 0.75,
    color: rgb(1, 1, 1),
    opacity: 0.3,
  });
  page.drawText("SOS Hermann Gmeiner School Gandaki", {
    x: x0 + padX + 16 * MM,
    y: y0 + footerH / 2 + 1.2 * MM,
    size: 5.5,
    font: regular,
    color: WHITE,
  });
  page.drawText("Rambazar, Pokhara \u00b7 @sos_ists", {
    x: x0 + padX + 16 * MM,
    y: y0 + footerH / 2 - 3 * MM,
    size: 5.5,
    font: regular,
    color: WHITE,
  });
}

/** 4 A6 (105x148mm) cards per A4 sheet, 2x2 — exactly tiles the page. */
export async function buildBadgeSheetPdf(rows: BadgeData[]): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  for (let i = 0; i < rows.length; i += 4) {
    const page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    const chunk = rows.slice(i, i + 4);
    const positions: Array<[number, number]> = [
      [0, PAGE_H - MARGIN_Y - CARD_H],
      [CARD_W, PAGE_H - MARGIN_Y - CARD_H],
      [0, MARGIN_Y],
      [CARD_W, MARGIN_Y],
    ];
    chunk.forEach((row, idx) => {
      const [x0, y0] = positions[idx];
      drawCard(page, x0, y0, row, bold, regular);
    });
  }

  return pdfDoc.save();
}
