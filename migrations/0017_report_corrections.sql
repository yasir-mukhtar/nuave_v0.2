-- Spec 026 Part C (C-01): a founder-approved correction of a delivered
-- report is a new version, never an overwrite. orders.report_json stays the
-- first version, unchanged; each correction adds one row here, version 2,
-- then 3 and so on, with the corrected report, the reason, the author, the
-- explanation the report's notice line shows (C-03) and the time. Every
-- reader of a delivered report serves the latest version (C-02). The rows
-- are deleted with the order (src/lib/orders/retention.ts). The explanation
-- holds at most 280 characters; its 40-word limit is checked where it is
-- written (src/lib/orders/report-corrections.ts).
CREATE TABLE IF NOT EXISTS report_corrections (
  order_id TEXT NOT NULL REFERENCES orders(id),
  version INTEGER NOT NULL CHECK (version >= 2),
  report_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  author TEXT NOT NULL,
  explanation TEXT NOT NULL CHECK (length(explanation) BETWEEN 1 AND 280),
  created_at TEXT NOT NULL,
  PRIMARY KEY (order_id, version)
);
