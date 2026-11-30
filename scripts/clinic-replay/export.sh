#!/usr/bin/env bash
# Spec 030 Phase 0: export saved clinic orders (their order row and every
# clinic_records row) from the production D1 database into local replay
# fixtures. Read-only. The fixtures stay outside Git (.clinic-fixtures/).
#
#   scripts/clinic-replay/export.sh <order_id> [<order_id> ...]
set -euo pipefail
OUT="${CLINIC_FIXTURES_DIR:-.clinic-fixtures}"
mkdir -p "$OUT"
for id in "$@"; do
  [[ "$id" =~ ^[0-9a-f]{32}$ ]] || { echo "bad order id: $id" >&2; exit 1; }
  dir="$OUT/$id"
  mkdir -p "$dir"
  npx wrangler d1 execute nuave-v2-spend --remote --json --command \
    "SELECT id, business_name, website, mode, state, created_at, started_at, intake_json FROM orders WHERE id = '$id'" \
    > "$dir/order.json"
  kinds=$(npx wrangler d1 execute nuave-v2-spend --remote --json --command \
    "SELECT DISTINCT kind FROM clinic_records WHERE order_id = '$id'" |
    node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[0].results.map(r=>r.kind).join(" ")))')
  for kind in $kinds; do
    [[ "$kind" =~ ^[a-z0-9-]+$ ]] || continue
    npx wrangler d1 execute nuave-v2-spend --remote --json --command \
      "SELECT kind, item, body, cost_usd, ms, created_at FROM clinic_records WHERE order_id = '$id' AND kind = '$kind' ORDER BY created_at" \
      > "$dir/$kind.json"
  done
  echo "$id: $(ls "$dir" | wc -l) files"
done
