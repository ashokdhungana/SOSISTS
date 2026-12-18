-- Team-lock date had lapsed (set to 2026-12-17 23:59 by the Dec reschedule
-- migration) while CATALYST is still ongoing, wrongly blocking team changes.
-- Push it to the end of today.
UPDATE config SET value = '2026-12-18T23:59:00' WHERE key = 'team_lock_date';
