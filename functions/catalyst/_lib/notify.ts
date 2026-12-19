import QRCode from "qrcode";
import type { D1Database, Env } from "./env";
import { getConfig } from "./config";
import { sendEmail } from "./email";
import { paymentVerifiedEmail, TICKET_QR_CID } from "./email-templates";
import { buildTicketPdf } from "./ticket-pdf";
import { ensureVerifyCode } from "./regno";

/** Fire-and-forget: a misconfigured or failing email should never break an
 * admin action that already succeeded in the database. */
export async function notifyPaymentVerified(env: Env, db: D1Database, participantId: number, origin: string): Promise<void> {
  const cfg = await getConfig(db);
  const creds = {
    user: cfg.gmail_address || env.GMAIL_ADDRESS || "",
    pass: cfg.gmail_app_password || env.GMAIL_APP_PASSWORD || "",
  };

  const participant = await db
    .prepare(
      `SELECT p.name, p.email, p.reg_no, p.school, p.class, p.verify_code, t.name as team_name
       FROM participants p LEFT JOIN teams t ON t.id = p.team_id
       WHERE p.id = ?1`,
    )
    .bind(participantId)
    .first<{
      name: string;
      email: string | null;
      reg_no: string;
      school: string;
      class: string;
      verify_code: string | null;
      team_name: string | null;
    }>();

  if (!participant?.email) return;

  // Everything below is best-effort: building the QR/PDF or sending the
  // email must never throw back into the admin action that already
  // succeeded in the database (this previously crashed the whole request
  // — "Worker threw exception" — for any participant whose name/school/team
  // name wasn't plain ASCII, since pdf-lib's standard fonts can't encode
  // that and threw outside of any try/catch).
  try {
    const verifyCode = await ensureVerifyCode(db, participantId, participant.verify_code);

    const { html, text } = paymentVerifiedEmail({
      name: participant.name,
      regNo: participant.reg_no,
      teamName: participant.team_name,
      ticketUrl: `${origin}/catalyst/dashboard/ticket`,
    });

    const qrPayload = `${participant.reg_no}:${verifyCode}`;
    const qrSvg = await QRCode.toString(qrPayload, { type: "svg", margin: 1, width: 240 });
    const pdfBytes = await buildTicketPdf({
      name: participant.name,
      school: participant.school,
      className: participant.class,
      teamName: participant.team_name,
      regNo: participant.reg_no,
      verifyCode,
    });

    await sendEmail(creds, {
      to: participant.email,
      toName: participant.name,
      subject: "You're confirmed for CATALYST!",
      html,
      text,
      inlineImages: [{ cid: TICKET_QR_CID, contentType: "image/svg+xml", data: new TextEncoder().encode(qrSvg) }],
      attachments: [{ filename: "ticket.pdf", contentType: "application/pdf", data: pdfBytes }],
    });
  } catch {
    // Email is best-effort — the payment is already verified either way.
  }
}
