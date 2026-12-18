-- Tracks when a participant's ID card was last included in a downloaded
-- badge-sheet PDF, so re-downloading only pulls in newly-verified people
-- by default (an explicit "download all" re-includes everyone).
ALTER TABLE participants ADD COLUMN badge_downloaded_at TEXT;
