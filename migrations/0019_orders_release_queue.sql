-- Spec 032 R-09, R-14: "menunggu Yasir" (waiting for the founder) for a test
-- order of the `fakta` recipe. It is a column, not a new state: the state
-- CHECK of 0003 would need a table rebuild. The order keeps its state
-- (running or reporting) while it waits, and the runner, the deadline sweep,
-- the lease and the cleanup all skip it until the founder acts.
--
-- release_status: NULL (not waiting), 'awaiting' (waiting for the founder's
--   decision) or 'bengkel' (finished by hand outside the engine).
-- release_reason: why it stopped (clinic_data_missing, order_limit,
--   clinic_step_failed, deadline, region_mismatch, report_held, report_done).
-- release_since: when it started waiting.
-- release_extra_usd: what Lanjutkan added to the order limit (0, or 10 once).
-- release_resumed_at: the last Lanjutkan; step errors before it are not
--   counted again.
ALTER TABLE orders ADD COLUMN release_status TEXT
  CHECK (release_status IS NULL OR release_status IN ('awaiting', 'bengkel'));
ALTER TABLE orders ADD COLUMN release_reason TEXT;
ALTER TABLE orders ADD COLUMN release_since TEXT;
ALTER TABLE orders ADD COLUMN release_extra_usd REAL NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN release_resumed_at TEXT;
