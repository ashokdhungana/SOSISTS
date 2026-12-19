import type { Env, PagesFunction } from "../_lib/env";
import { type AdminSession, hashSecret, isSameOrigin } from "../_lib/auth";
import { adminPage, banner, button, esc, field, htmlResponse } from "../_lib/html";
import { generateRegNo, generateVerifyCode, generateReceiptNo } from "../_lib/regno";
import { joinTeamByCode } from "../_lib/team";
import { normalizePhone, signupSchema, firstIssueMessage } from "../_lib/validate";
import { getConfig } from "../_lib/config";
import { notifyPaymentVerified } from "../_lib/notify";
import { logAction } from "../_lib/audit";

function renderForm(opts: { error?: string | null; values?: Record<string, string> } = {}) {
  const v = opts.values ?? {};
  const teamMode = v.team_mode || "match";
  return `
    <h1>Register a walk-in</h1>
    <p class="cat-muted">For someone signing up in person at the event — creates their account, PIN and (optionally) marks payment and guardian consent on the spot.</p>
    ${banner(opts.error)}
    <form method="post" action="/catalyst/admin/walkin">
      <div class="card">
        <h3>Basic info</h3>
        ${field({ label: "Full name", name: "name", required: true, value: v.name })}
        ${field({ label: "Phone / WhatsApp number", name: "phone", type: "tel", required: true, value: v.phone })}
        ${field({ label: "School", name: "school", required: true, value: v.school })}
        ${field({
          label: "Class",
          name: "class",
          required: true,
          value: v.class,
          options: [
            { value: "9", label: "Class 9" },
            { value: "10", label: "Class 10" },
            { value: "11", label: "Class 11" },
            { value: "12", label: "Class 12" },
            { value: "gap", label: "Gap year" },
          ],
        })}
        ${field({ label: "4-digit PIN", name: "pin", type: "tel", required: true, pattern: "[0-9]{4}", maxLength: 4, help: "Ask them to pick one — they'll use it with their phone number to log in." })}
      </div>

      <div class="card">
        <h3>Team</h3>
        <label class="cat-checkbox"><input type="radio" name="team_mode" value="join" ${teamMode === "join" ? "checked" : ""} /> <span>Join an existing team by code</span></label>
        ${field({ label: "Team code", name: "team_code", value: v.team_code, placeholder: "e.g. HRS4G5" })}
        <label class="cat-checkbox"><input type="radio" name="team_mode" value="own" ${teamMode === "own" ? "checked" : ""} /> <span>Competing solo (not looking for a team)</span></label>
        <label class="cat-checkbox"><input type="radio" name="team_mode" value="match" ${teamMode === "match" || !v.team_mode ? "checked" : ""} /> <span>Solo for now — match me with a team later</span></label>
      </div>

      <div class="card">
        <h3>Guardian &amp; consent <span class="cat-muted">(optional — fill in if you have it on hand now)</span></h3>
        <p class="cat-muted">Leaving this blank just means they'll complete it themselves from their own dashboard later. Their ticket won't show as confirmed until it's done.</p>
        ${field({ label: "Email", name: "email", type: "email", value: v.email, help: "Needed to mark payment verified and send their confirmation email." })}
        ${field({ label: "Guardian name", name: "guardian_name", value: v.guardian_name })}
        ${field({ label: "Guardian phone", name: "guardian_phone", type: "tel", value: v.guardian_phone })}
        ${field({
          label: "Dietary preference",
          name: "diet",
          value: v.diet || "none",
          options: [
            { value: "none", label: "No restrictions" },
            { value: "vegetarian", label: "Vegetarian" },
            { value: "vegan", label: "Vegan" },
            { value: "other", label: "Other (ask them directly)" },
          ],
        })}
        <label class="cat-checkbox">
          <input type="checkbox" name="guardian_permission" ${v.guardian_permission ? "checked" : ""} />
          <span>Guardian has given permission for an event running into the evening on both days.</span>
        </label>
        <label class="cat-checkbox">
          <input type="checkbox" name="rules_agreed" ${v.rules_agreed ? "checked" : ""} />
          <span>Has read and agreed to the Rules &amp; Conditions.</span>
        </label>
      </div>

      <div class="card">
        <h3>Payment</h3>
        <label class="cat-checkbox"><input type="radio" name="payment_mode" value="verified" ${v.payment_mode !== "unpaid" ? "checked" : ""} /> <span>Paid cash now — mark verified</span></label>
        <label class="cat-checkbox"><input type="radio" name="payment_mode" value="unpaid" ${v.payment_mode === "unpaid" ? "checked" : ""} /> <span>Not paid yet — they'll pay later via their Pay page</span></label>
      </div>

      ${button("Register walk-in", { type: "submit" })}
    </form>
  `;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, data }) => {
  const admin = data.admin as AdminSession;
  const url = new URL(request.url);
  const notice = url.searchParams.get("notice");
  const noticeKind = url.searchParams.get("notice_kind") === "bad" ? "bad" : "good";
  const body = `${banner(notice, noticeKind)}${renderForm()}`;
  return htmlResponse(adminPage({ title: "Add walk-in — CATALYST Admin", body, path: url.pathname, role: admin.role }));
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env, data }) => {
  if (!isSameOrigin(request)) return new Response("Bad request", { status: 400 });
  const admin = data.admin as AdminSession;
  const db = env.CATALYST_DB;
  const form = await request.formData();

  const raw = {
    name: String(form.get("name") ?? ""),
    phone: String(form.get("phone") ?? ""),
    school: String(form.get("school") ?? ""),
    class: String(form.get("class") ?? ""),
    pin: String(form.get("pin") ?? ""),
    team_mode: String(form.get("team_mode") ?? "match"),
    team_code: String(form.get("team_code") ?? "").trim(),
    email: String(form.get("email") ?? "").trim().toLowerCase(),
    guardian_name: String(form.get("guardian_name") ?? "").trim(),
    guardian_phone: String(form.get("guardian_phone") ?? "").trim(),
    diet: String(form.get("diet") ?? "none"),
    guardian_permission: form.get("guardian_permission") ? "1" : "",
    rules_agreed: form.get("rules_agreed") ? "1" : "",
    payment_mode: String(form.get("payment_mode") ?? "verified"),
  };

  const fail = (message: string) => htmlResponse(adminPage({ title: "Add walk-in — CATALYST Admin", body: renderForm({ error: message, values: raw }), path: "/catalyst/admin/walkin", role: admin.role }), { status: 400 });

  const parsed = signupSchema.safeParse({ name: raw.name, phone: raw.phone, school: raw.school, class: raw.class, pin: raw.pin });
  if (!parsed.success) return fail(firstIssueMessage(parsed.error));

  if (raw.team_mode === "join" && !raw.team_code) return fail("Enter the team code they're joining, or pick a solo option.");

  const guardianStarted = Boolean(raw.guardian_name || raw.guardian_phone || raw.guardian_permission || raw.rules_agreed);
  if (guardianStarted && !(raw.guardian_name && raw.guardian_phone && raw.guardian_permission && raw.rules_agreed)) {
    return fail("Guardian & consent is all-or-nothing — fill in the name, phone and both checkboxes, or leave the whole section blank.");
  }
  if (raw.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.email)) return fail("Enter a valid email address, or leave it blank.");
  if (raw.payment_mode === "verified" && !raw.email) {
    return fail("Marking payment verified needs an email on file first (for the confirmation email) — add one, or choose \"Not paid yet\".");
  }

  const phone = normalizePhone(parsed.data.phone);
  const existingPhone = await db.prepare("SELECT reg_no FROM participants WHERE phone = ?1 AND removed_at IS NULL").bind(phone).first<{ reg_no: string }>();
  if (existingPhone) return fail(`That phone number is already registered (${existingPhone.reg_no}).`);

  const regNo = await generateRegNo(db);
  const verifyCode = await generateVerifyCode(db);
  const pinHash = await hashSecret(parsed.data.pin);
  const soloMode = raw.team_mode === "own" ? "own" : raw.team_mode === "match" ? "match" : "none";
  const now = new Date().toISOString();

  let participantId: number;
  try {
    const insert = await db
      .prepare(
        `INSERT INTO participants (reg_no, verify_code, name, phone, school, class, pin_hash, solo_mode, email, guardian_name, guardian_phone, diet, guardian_permission, rules_agreed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`,
      )
      .bind(
        regNo,
        verifyCode,
        parsed.data.name,
        phone,
        parsed.data.school,
        parsed.data.class,
        pinHash,
        soloMode,
        raw.email || null,
        raw.guardian_name || null,
        raw.guardian_phone || null,
        raw.diet,
        raw.guardian_permission ? 1 : 0,
        raw.rules_agreed ? now : null,
      )
      .run();
    participantId = Number(insert.meta.last_row_id);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("UNIQUE constraint failed") && message.includes("participants.phone")) {
      return fail("That phone number is already registered.");
    }
    throw err;
  }

  await logAction(db, admin.adminId, "walkin_register", `participant:${participantId}`, `reg_no=${regNo}`);

  const notes: string[] = [];

  if (raw.team_mode === "join") {
    const joined = await joinTeamByCode(db, raw.team_code, participantId);
    if (!joined.ok) notes.push(`Couldn't join team "${esc(raw.team_code)}": ${joined.error} — assign a team from the Teams page.`);
  }

  if (raw.payment_mode === "verified") {
    const cfg = await getConfig(db);
    const receiptNo = await generateReceiptNo(db);
    await db
      .prepare(
        `INSERT INTO payments (participant_id, method, status, amount, receipt_no, verified_by, verified_at)
         VALUES (?1, 'cash', 'verified', ?2, ?3, ?4, ?5)`,
      )
      .bind(participantId, cfg.fee_amount, receiptNo, admin.adminId, now)
      .run();
    await logAction(db, admin.adminId, "verify_payment", `participant:${participantId}`, `receipt=${receiptNo} (walk-in)`);
    await notifyPaymentVerified(env, db, participantId, new URL(request.url).origin);
  }

  const notice = [`Registered ${parsed.data.name} as ${regNo}.`, ...notes].join(" ");
  return Response.redirect(
    new URL(`/catalyst/admin/walkin?notice=${encodeURIComponent(notice)}${notes.length ? "&notice_kind=bad" : ""}`, request.url).toString(),
    303,
  );
};
