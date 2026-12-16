import type { Env, PagesFunction } from "./_lib/env";
import { getConfig } from "./_lib/config";
import { getParticipantSession } from "./_lib/auth";
import { esc, htmlResponse, page } from "./_lib/html";

// Matches the prize breakdown in rules.ts (4 categories x NPR 10,000) —
// not admin-configurable, same as that page's prize copy.
const PRIZE_POOL = "40,000";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await getParticipantSession(request, env.SESSION_SECRET);
  if (session) return Response.redirect(new URL("/catalyst/dashboard", request.url).toString(), 303);

  const cfg = await getConfig(env.CATALYST_DB);
  const mapQuery = encodeURIComponent("SOS Hermann Gmeiner Secondary School Gandaki, Pokhara, Nepal");

  const body = `
    <div class="cat-hero">
      <span class="cat-pill cat-pill-warn">🔥 Pokhara's First Interschool Hackathon</span>
      <h1 class="doodle-underline" style="margin-top:14px">${esc(cfg.event_name)}</h1>
      <p style="font-size:1.15rem;max-width:460px;margin:0 auto 20px">${esc(cfg.event_tagline)}</p>

      <div class="cat-prize-amount">🏆 NPR ${PRIZE_POOL}</div>
      <p class="cat-muted" style="margin-top:2px;margin-bottom:20px">in prizes — real cash, four categories, bragging rights for a year</p>

      <div class="cat-grid-3" style="margin:18px 0">
        <div class="cat-chip">📅 ${esc(cfg.day1_label)}</div>
        <div class="cat-chip">🎤 ${esc(cfg.day2_label)}</div>
        <div class="cat-chip">💵 NPR ${esc(cfg.fee_amount)} / person</div>
      </div>
      <a class="cat-btn cat-btn-primary cat-btn-block" href="/catalyst/signup">Register now — free to start</a>
      <p style="margin-top:14px"><a href="/catalyst/login">Already registered? Log in</a></p>
    </div>

    <div class="card">
      <h3>What is CATALYST?</h3>
      <p>CATALYST is a 2-day hackathon for school students in Pokhara. <strong>Day 1</strong> is a 14-hour build sprint — show up with an idea (or none at all), team up, and build a real project from scratch: an app, a website, a piece of hardware, anything. <strong>Day 2</strong> is a public showcase where four judges watch every team demo, ask questions, and hand out NPR ${PRIZE_POOL} in prizes.</p>
      <p class="cat-muted">No experience required. Bring a laptop if you have one, a teammate if you want one — curiosity is the only real requirement.</p>
    </div>

    <div class="card" style="text-align:center">
      <h3>🏆 NPR ${PRIZE_POOL} in prizes</h3>
      <p class="cat-muted">Four categories, NPR 10,000 each — one team can win more than one.</p>
      <div class="cat-grid-3" style="margin-top:10px">
        <div class="cat-chip">⚙️ Best Technical Execution</div>
        <div class="cat-chip">💡 Best Innovation</div>
        <div class="cat-chip">🌍 Best Real-World Impact</div>
        <div class="cat-chip">🔧 Best Hardware Integration</div>
      </div>
    </div>

    <div class="card">
      <h3>How to register</h3>
      <ol style="padding-left:20px;margin:0">
        <li>Create your account — about 30 seconds, no payment yet.</li>
        <li>Then create a team, join one with a link, or go solo.</li>
        <li>Pay NPR ${esc(cfg.fee_amount)} (covers food on both days).</li>
        <li>Show your ticket QR code at the door.</li>
      </ol>
    </div>

    <div class="card">
      <h3>Who can join</h3>
      <p>Class 9, 10, 11, 12 and gap-year students from Pokhara Metropolitan City. Teams of 1&ndash;4 — solo is welcome.</p>
      <p class="cat-muted">Organized by ISTSSOS at SOS Hermann Gmeiner Secondary School Gandaki, Pokhara. Supported by BPC.</p>
    </div>

    <div class="card">
      <h3>Venue</h3>
      <p><strong>SOS Hermann Gmeiner Secondary School Gandaki</strong><br />Pokhara Metropolitan City, Nepal</p>
      <div style="margin:12px 0;border-radius:10px;overflow:hidden;border:1px solid var(--border)">
        <iframe
          src="https://www.google.com/maps?q=${mapQuery}&output=embed"
          width="100%"
          height="220"
          style="border:0;display:block"
          loading="lazy"
          referrerpolicy="no-referrer-when-downgrade"
          title="Map to SOS Hermann Gmeiner Secondary School Gandaki"
        ></iframe>
      </div>
      <p style="text-align:center"><a href="https://www.google.com/maps/search/?api=1&query=${mapQuery}" target="_blank" rel="noopener noreferrer">📍 Open in Google Maps</a></p>
    </div>

    <p style="text-align:center"><a href="/catalyst/rules">Read the full Rules &amp; Conditions &rarr;</a></p>
  `;

  return htmlResponse(page({ title: `${cfg.event_name} — Register`, body }));
};
