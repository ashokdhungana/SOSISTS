#!/usr/bin/env node
/**
 * Uploads one shared placeholder "eligibility document" to R2, referenced by
 * participants added directly via a SQL migration (bulk roster import)
 * rather than through the normal application upload form — those rows have
 * no real uploaded file, so eligibility_doc_key points here instead.
 *
 * Deliberately NEVER fails the build: with no CLOUDFLARE_API_TOKEN configured,
 * or if R2 is briefly unreachable, this just logs and exits 0 — same
 * philosophy as scripts/migrate-d1.mjs. Needs the same token to also have
 * R2 write access (Account > R2 > Edit), not just D1 — if that permission
 * isn't there yet, this step silently no-ops and the DB-side key is set but
 * points at nothing until it's added.
 */
import { spawnSync } from "node:child_process";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const BUCKET = "catalyst-uploads";
const KEY = "eligibility/roster-import-placeholder.pdf";
// Matches scripts/migrate-d1.mjs — not a secret, just lets a narrowly-scoped
// token skip the account-listing call it can't make.
const ACCOUNT_ID = "68bc07c376290d2458577c577233ae8c";

async function buildPlaceholderPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.11, 0.14, 0.21);
  const inkSoft = rgb(0.32, 0.34, 0.48);

  let y = 250;
  page.drawText("Eligibility document", { x: 30, y, size: 18, font: bold, color: ink });
  y -= 30;
  const lines = [
    "Submitted via bulk roster import, not the",
    "normal upload form.",
    "",
    "This participant was added directly by the",
    "organiser from a school-submitted roster",
    "(name, class, email, phone) whose eligibility",
    "was confirmed with the school directly.",
    "",
    "If you need the original physical ID, ask the",
    "organiser or the participant in person.",
  ];
  for (const line of lines) {
    page.drawText(line, { x: 30, y, size: 11, font: regular, color: inkSoft });
    y -= 16;
  }
  return doc.save();
}

function main() {
  if (!process.env.CLOUDFLARE_API_TOKEN) {
    console.log("[eligibility-placeholder] CLOUDFLARE_API_TOKEN not set — skipping.");
    return;
  }

  return buildPlaceholderPdf().then((bytes) => {
    const result = spawnSync(
      "npx",
      ["wrangler", "r2", "object", "put", `${BUCKET}/${KEY}`, "--remote", "--pipe", "--content-type", "application/pdf"],
      {
        input: Buffer.from(bytes),
        encoding: "utf8",
        env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || ACCOUNT_ID },
      },
    );
    if (result.status !== 0) {
      console.warn("[eligibility-placeholder] Could not upload to R2 — skipping for this build.");
      console.warn("[eligibility-placeholder] The token may need R2 write access (Account > R2 > Edit) too, not just D1.");
      if (result.stderr) console.warn(result.stderr);
      return;
    }
    console.log(`[eligibility-placeholder] Uploaded ${BUCKET}/${KEY}.`);
  });
}

try {
  await main();
} catch (err) {
  console.error("[eligibility-placeholder] Unexpected error — continuing with the rest of the deploy anyway:", err);
}
