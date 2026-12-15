-- Fixes two duplicate, half-filled teams from a school roster submitted
-- outside the normal signup flow, then imports the remaining 6 members
-- from that roster (Srijana Secondary School, "Srijana Team for SOS
-- Catalyst Hackathon"). Existing members (Rabin Yadav CAT-J87B, Diwash
-- Tiwari CAT-TH28) keep their accounts — only the two teams' *names* had
-- gotten swapped (code HRS4G5 was "Srijanians 1" but holds the class-12
-- member; code G7GZQG was "Srijanian 1" but holds the class-11 member) —
-- this straightens that out, then adds everyone else with payment already
-- verified (paid outside the online flow, confirmed by the organiser). Run
-- via:
--   wrangler d1 execute catalyst-db --local  --file=./functions/catalyst/_migrations/0010_srijana_team_import.sql
--   wrangler d1 execute catalyst-db --remote --file=./functions/catalyst/_migrations/0010_srijana_team_import.sql

-- Rename-swap in 3 steps to avoid the UNIQUE(name) constraint colliding
-- mid-way (can't rename straight to a name the other row already has).
UPDATE teams SET name = 'Srijanian 1 TEMP' WHERE code = 'G7GZQG';
UPDATE teams SET name = 'Srijanian 1' WHERE code = 'HRS4G5';
UPDATE teams SET name = 'Srijanian 2' WHERE code = 'G7GZQG';

-- Team 1 (now correctly "Srijanian 1", class 12) — Rabin Yadav already a member.
INSERT INTO participants (reg_no, verify_code, name, phone, school, class, pin_hash, email, team_id)
VALUES
  ('CAT-XEN8', 'NA2WQE', 'Kushal Poudel', '9766462967', 'Srijana Secondary School', '12', '$2a$10$qIRlND6ksXoS2RGlEO.giutKeyc.aYYN.pB7KU7Nd7yhIJspJSBZy', 'kushalbro678@gmail.com', (SELECT id FROM teams WHERE code = 'HRS4G5')),
  ('CAT-WWW5', 'Z4CPRU', 'Aayush Raj Ghimire', '9748218659', 'Srijana Secondary School', '12', '$2a$10$UNI6EvQMruLowElFrb6dW.6LxQBLUiVDv9qUloQ2Gxxkhk33tbtM.', 'ghimire.aayush00167@gmail.com', (SELECT id FROM teams WHERE code = 'HRS4G5')),
  ('CAT-NQ8T', 'BFVB4N', 'Raskin Chhetri', '9765061202', 'Srijana Secondary School', '12', '$2a$10$oihYf.7uurbOMc2H2CQOfen.IEDj.aIB920oYGPh8E1vkAI8kX8/K', 'raskinchhetri23@gmail.com', (SELECT id FROM teams WHERE code = 'HRS4G5'));

-- Team 2 (now correctly "Srijanian 2", class 11) — Diwash Tiwari already a member.
INSERT INTO participants (reg_no, verify_code, name, phone, school, class, pin_hash, email, team_id)
VALUES
  ('CAT-UNN7', 'V4968F', 'Pritesh Kumar', '9702697286', 'Srijana Secondary School', '11', '$2a$10$ruIa0D6btriX./0cW6yPB.eLBvNgn9700v.pXYu8xd5Y1ipYys73u', 'guptapawan090922@gmail.com', (SELECT id FROM teams WHERE code = 'G7GZQG')),
  ('CAT-4FMB', 'R3BCTD', 'Ananda Pun Magar', '9825178763', 'Srijana Secondary School', '11', '$2a$10$LFQk4Fo/g.ePh3PydnNiA.RxF7s.d/Vp5acMVTtPEN8gJcdrazU8G', 'anandapun899@gmail.com', (SELECT id FROM teams WHERE code = 'G7GZQG')),
  ('CAT-2MPF', 'JHZJHX', 'Nirvan Chaudhari', '9847060231', 'Srijana Secondary School', '11', '$2a$10$RhXNdmglcpU3U2TG0bU.fe5EkOjNim/cGcekkcuLVbKLIO8UkYB4C', 'Nirvangotlost@gmail.com', (SELECT id FROM teams WHERE code = 'G7GZQG'));

-- Mark all 6 new participants' payment verified (paid outside the online
-- flow — same as the admin "Mark verified" shortcut, method='cash'), with
-- distinct receipt numbers that won't collide with the app's own
-- sequential RCPT-0001-style counter.
INSERT INTO payments (participant_id, method, amount, status, receipt_no, verified_at)
VALUES
  ((SELECT id FROM participants WHERE reg_no = 'CAT-XEN8'), 'cash', (SELECT CAST(value AS INTEGER) FROM config WHERE key = 'fee_amount'), 'verified', 'RCPT-SRIJ-01', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ((SELECT id FROM participants WHERE reg_no = 'CAT-WWW5'), 'cash', (SELECT CAST(value AS INTEGER) FROM config WHERE key = 'fee_amount'), 'verified', 'RCPT-SRIJ-02', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ((SELECT id FROM participants WHERE reg_no = 'CAT-NQ8T'), 'cash', (SELECT CAST(value AS INTEGER) FROM config WHERE key = 'fee_amount'), 'verified', 'RCPT-SRIJ-03', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ((SELECT id FROM participants WHERE reg_no = 'CAT-UNN7'), 'cash', (SELECT CAST(value AS INTEGER) FROM config WHERE key = 'fee_amount'), 'verified', 'RCPT-SRIJ-04', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ((SELECT id FROM participants WHERE reg_no = 'CAT-4FMB'), 'cash', (SELECT CAST(value AS INTEGER) FROM config WHERE key = 'fee_amount'), 'verified', 'RCPT-SRIJ-05', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ((SELECT id FROM participants WHERE reg_no = 'CAT-2MPF'), 'cash', (SELECT CAST(value AS INTEGER) FROM config WHERE key = 'fee_amount'), 'verified', 'RCPT-SRIJ-06', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
