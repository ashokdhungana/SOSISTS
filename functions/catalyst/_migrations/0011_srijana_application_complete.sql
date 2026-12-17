-- Completes the application step (essay + eligibility doc) for the Srijana
-- Secondary School team imported in 0010 — those rows were inserted
-- directly from a roster, bypassing the normal application form, so
-- why_join/eligibility_doc_key were left blank. Filled in here with a
-- placeholder essay and a shared placeholder "eligibility document" (see
-- scripts/upload-eligibility-placeholder.mjs, which uploads it to R2 as
-- part of the build). Guarded by "IS NULL" so this only touches rows that
-- are still genuinely blank — Rabin Yadav (CAT-J87B) or Diwash Tiwari
-- (CAT-TH28) keep their own real answer if they already submitted one
-- through the app themselves. Run via:
--   wrangler d1 execute catalyst-db --local  --file=./functions/catalyst/_migrations/0011_srijana_application_complete.sql
--   wrangler d1 execute catalyst-db --remote --file=./functions/catalyst/_migrations/0011_srijana_application_complete.sql

UPDATE participants
SET
  why_join = COALESCE(why_join, 'I want to join CATALYST to learn new skills, work with a team, and build something that actually solves a real problem. I''m excited to experiment, learn from mistakes during the build sprint, and come out having created something innovative I''m proud to show off on Demo Day.'),
  eligibility_doc_key = COALESCE(eligibility_doc_key, 'eligibility/roster-import-placeholder.pdf')
WHERE reg_no IN ('CAT-J87B', 'CAT-TH28', 'CAT-XEN8', 'CAT-WWW5', 'CAT-NQ8T', 'CAT-UNN7', 'CAT-4FMB', 'CAT-2MPF');
