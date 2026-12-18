import QRCode from "qrcode";
import type { Env, PagesFunction } from "../_lib/env";
import { type AdminSession } from "../_lib/auth";
import { adminPage, esc, htmlResponse } from "../_lib/html";

interface Row {
  reg_no: string;
  verify_code: string | null;
  name: string;
  school: string;
  team_name: string | null;
}

/** Laurel wreath around an atom — hand-drawn once as inline SVG, no image
 * asset to manage. Leaves are plain ellipses rotated around each branch;
 * the atom is three overlapping ellipse "orbits" plus a nucleus dot. */
const EMBLEM_SVG = `<svg viewBox="0 0 120 100" width="64" height="53" fill="none" aria-hidden="true">
  <path d="M30 85 Q10 70 15 45 Q18 25 35 12" stroke="#fff" stroke-width="2" fill="none" opacity="0.9"/>
  <ellipse cx="28" cy="78" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(-30 28 78)"/>
  <ellipse cx="18" cy="63" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(-55 18 63)"/>
  <ellipse cx="16" cy="46" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(-85 16 46)"/>
  <ellipse cx="22" cy="30" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(-110 22 30)"/>
  <ellipse cx="32" cy="17" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(-135 32 17)"/>
  <path d="M90 85 Q110 70 105 45 Q102 25 85 12" stroke="#fff" stroke-width="2" fill="none" opacity="0.9"/>
  <ellipse cx="92" cy="78" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(30 92 78)"/>
  <ellipse cx="102" cy="63" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(55 102 63)"/>
  <ellipse cx="104" cy="46" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(85 104 46)"/>
  <ellipse cx="98" cy="30" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(110 98 30)"/>
  <ellipse cx="88" cy="17" rx="7" ry="3.2" fill="#fff" opacity="0.9" transform="rotate(135 88 17)"/>
  <g transform="translate(60 48)">
    <ellipse rx="26" ry="10" stroke="#fff" stroke-width="2.2" fill="none"/>
    <ellipse rx="26" ry="10" stroke="#fff" stroke-width="2.2" fill="none" transform="rotate(60)"/>
    <ellipse rx="26" ry="10" stroke="#fff" stroke-width="2.2" fill="none" transform="rotate(120)"/>
    <circle r="5" fill="#fff"/>
  </g>
</svg>`;

export const onRequestGet: PagesFunction<Env> = async ({ request, env, data }) => {
  const admin = data.admin as AdminSession;
  const { results } = await env.CATALYST_DB
    .prepare(
      `SELECT p.reg_no, p.verify_code, p.name, p.school, t.name as team_name
       FROM participants p
       LEFT JOIN teams t ON t.id = p.team_id
       JOIN payments pay ON pay.participant_id = p.id AND pay.status = 'verified'
       WHERE p.removed_at IS NULL
       GROUP BY p.id
       ORDER BY t.name, p.name`,
    )
    .all<Row>();

  const badges = await Promise.all(
    results.map(async (r) => {
      const qr = await QRCode.toString(`${r.reg_no}:${r.verify_code ?? ""}`, { type: "svg", margin: 0, width: 140 });
      return `
        <div class="badge2">
          <div class="badge2-top">
            <div class="badge2-notch"></div>
            <div class="badge2-emblem">${EMBLEM_SVG}</div>
            <div class="badge2-wordmark"><span class="badge2-wordmark-light">ISTS</span> <span class="badge2-wordmark-bold">CATALYST</span></div>
            <div class="badge2-subtitle">INTERSCHOOL HACKATHON &middot; 2026</div>
            <div class="badge2-pill">PARTICIPANT</div>
          </div>
          <div class="badge2-body">
            <div class="badge2-field">
              <span class="badge2-field-label">FULL NAME</span>
              <span class="badge2-field-value">${esc(r.name)}</span>
            </div>
            <div class="badge2-field">
              <span class="badge2-field-label">SCHOOL</span>
              <span class="badge2-field-value">${esc(r.school)}</span>
            </div>
            <div class="badge2-row">
              <div class="badge2-field badge2-field-team">
                <span class="badge2-field-label">TEAM</span>
                <span class="badge2-field-value">${r.team_name ? esc(r.team_name) : "Solo"}</span>
              </div>
              <div class="badge2-qr">${qr}</div>
            </div>
          </div>
          <div class="badge2-footer">
            <div class="badge2-date"><span class="badge2-date-days">19-20</span><span class="badge2-date-month">DEC 2026</span></div>
            <div class="badge2-divider"></div>
            <div class="badge2-venue">SOS Hermann Gmeiner School Gandaki<br/>Rambazar, Pokhara &middot; @sos_ists</div>
          </div>
        </div>`;
    }),
  );

  const body = `
    <div class="no-print cat-row">
      <h1>ID card sheet</h1>
      <button class="cat-btn cat-btn-primary" onclick="window.print()">Print all (${results.length})</button>
    </div>
    <p class="cat-muted no-print">Each card is A6 size (105 &times; 148mm) &mdash; print at 100% scale ("Actual size", not "Fit to page"), cut along the dashed lines.</p>
    <div class="badge-sheet">${badges.join("")}</div>
  `;

  const head = `<link href="https://fonts.googleapis.com/css2?family=Anton&display=swap" rel="stylesheet" />
<style>
    .badge-sheet { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
    .badge2 {
      width: 105mm; height: 148mm; box-sizing: border-box; overflow: hidden;
      border: 1.5px dashed var(--border-strong); border-radius: 12px;
      display: flex; flex-direction: column; page-break-inside: avoid;
      font-family: var(--font-sans); background: #fff;
    }
    .badge2-top {
      position: relative; background: linear-gradient(135deg, #16335f 0%, #2a5298 100%);
      padding: 5mm 6mm 4.5mm; text-align: center; color: #fff; flex-shrink: 0;
      background-image:
        linear-gradient(135deg, #16335f 0%, #2a5298 100%),
        radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px);
      background-size: auto, 10px 10px;
    }
    .badge2-top::before, .badge2-top::after {
      content: ""; position: absolute; top: 0; width: 0; height: 0; border-style: solid;
    }
    .badge2-top::before { left: 0; border-width: 13mm 0 0 9mm; border-color: transparent transparent transparent #f5a623; }
    .badge2-top::after { right: 0; border-width: 0 9mm 13mm 0; border-color: transparent #f5a623 transparent transparent; }
    .badge2-notch { width: 20mm; height: 2.6mm; background: #fff; border-radius: 999px; margin: 0 auto 3mm; opacity: 0.9; }
    .badge2-emblem { margin: 0 auto 1.5mm; width: 50px; }
    .badge2-wordmark { font-family: "Anton", var(--font-sans); font-size: 6.6mm; letter-spacing: 0.01em; line-height: 1; margin-bottom: 1.2mm; }
    .badge2-wordmark-light { color: #4fc3f7; }
    .badge2-wordmark-bold { color: #fff; }
    .badge2-subtitle { font-size: 2.3mm; font-weight: 700; letter-spacing: 0.1em; color: #cfe0f5; margin-bottom: 3mm; }
    .badge2-pill {
      display: inline-block; background: #f5a623; color: #16335f; font-weight: 800;
      font-size: 3mm; letter-spacing: 0.1em; padding: 1.5mm 6mm; border-radius: 999px;
    }
    .badge2-body { flex: 1; min-height: 0; padding: 4.5mm 5mm; display: flex; flex-direction: column; gap: 3mm; }
    .badge2-field {
      background: #eef3fb; border-left: 1mm solid #2a5298; border-radius: 2mm;
      padding: 2mm 3.5mm; display: flex; flex-direction: column; gap: 0.8mm; min-width: 0;
    }
    .badge2-field-label { font-size: 2.2mm; font-weight: 700; letter-spacing: 0.08em; color: #2a5298; }
    .badge2-field-value { font-size: 3.6mm; font-weight: 600; color: #16335f; overflow-wrap: break-word; }
    .badge2-row { display: flex; gap: 3.5mm; align-items: stretch; flex: 1; min-height: 0; }
    .badge2-field-team { flex: 1; justify-content: center; }
    .badge2-qr {
      flex-shrink: 0; width: 24mm; height: 24mm; border-radius: 2mm; border: 1.5px solid #cfd8e6;
      display: flex; align-items: center; justify-content: center; background: #fff;
    }
    .badge2-qr svg { width: 21mm; height: 21mm; display: block; }
    .badge2-footer {
      flex-shrink: 0; background: #16335f; color: #fff; padding: 3mm 5mm;
      display: flex; align-items: center; gap: 4mm;
    }
    .badge2-date { line-height: 1; flex-shrink: 0; }
    .badge2-date-days { display: block; font-family: "Anton", var(--font-sans); font-size: 7mm; }
    .badge2-date-month { display: block; font-size: 2.4mm; font-weight: 700; color: #f5a623; letter-spacing: 0.06em; margin-top: 0.8mm; }
    .badge2-divider { width: 1px; align-self: stretch; background: rgba(255,255,255,0.3); }
    .badge2-venue { font-size: 2.5mm; font-weight: 600; line-height: 1.4; }
    @media print {
      @page { size: A4; margin: 8mm; }
      .badge-sheet { grid-template-columns: repeat(2, 105mm); grid-auto-rows: 148mm; justify-content: center; gap: 4mm; }
    }
  </style>`;

  return htmlResponse(adminPage({ title: "ID card sheet — CATALYST Admin", body, head, path: new URL(request.url).pathname, role: admin.role }));
};
