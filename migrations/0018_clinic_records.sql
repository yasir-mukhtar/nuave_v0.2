-- Spec 029 R-19: everything the new clinic report pipeline reads and makes
-- for one order, one row per piece: each page of the clinic's site, the site
-- facts, the 18 questions, each ChatGPT answer and Google page, the counts,
-- and later each model step's output. `kind` names the piece and `item` tells
-- pieces of one kind apart (a page address, "T1-3" for question T1's third
-- ask). A row is written once and never changed. The rows are deleted when
-- the order is made anonymous (src/lib/orders/retention.ts).
CREATE TABLE IF NOT EXISTS clinic_records (
  order_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  item TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  cost_usd REAL NOT NULL DEFAULT 0,
  ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (order_id, kind, item)
);
