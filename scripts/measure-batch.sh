#!/usr/bin/env bash
# Measures how many allowances one batch-revoke call can close.
#
#   scripts/measure-batch.sh seed <demo-seed contract> <identity> <count> <spenders-file>
#       Opens <count> allowances on the native XLM token contract in one call to
#       the demo-seed contract, one per new spender address, and appends the
#       spenders to <spenders-file>.
#
#   scripts/measure-batch.sh simulate <contract> <identity> <spenders-file> <size>
#       Simulates closing the first <size> of them in one call and prints the
#       resources the transaction would use. Changes nothing.
#
#   scripts/measure-batch.sh revoke <contract> <identity> <spenders-file> <size>
#       Closes the first <size> of them in one call and removes them from the file.
#
# NETWORK defaults to testnet.
set -euo pipefail

NETWORK="${NETWORK:-testnet}"
TOKEN="$(stellar contract id asset --asset native --network "$NETWORK")"

# A fresh, valid account address that nobody holds the key for.
new_address() {
  python3 - <<'PY'
import base64, os
def crc16(data):
    crc = 0
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return crc
payload = bytes([6 << 3]) + os.urandom(32)
checksum = crc16(payload)
print(base64.b32encode(payload + bytes([checksum & 0xFF, checksum >> 8])).decode())
PY
}

items_json() { # <spenders-file> <size>
  head -n "$2" "$1" | awk -v token="$TOKEN" 'BEGIN { printf "[" }
    { printf "%s{\"token\":\"%s\",\"spender\":\"%s\"}", (NR > 1 ? "," : ""), token, $1 }
    END { printf "]" }'
}

case "${1:-}" in
  seed)
    SEEDER="$2"; IDENTITY="$3"; COUNT="$4"; FILE="$5"
    OWNER="$(stellar keys address "$IDENTITY")"
    LATEST="$(stellar ledger latest --network "$NETWORK" --output json | python3 -c 'import sys,json; print(json.load(sys.stdin)["sequence"])')"
    NEW="$(mktemp)"
    for _ in $(seq 1 "$COUNT"); do new_address >> "$NEW"; done
    GRANTS="$(awk -v token="$TOKEN" -v until="$((LATEST + 100000))" 'BEGIN { printf "[" }
      { printf "%s{\"token\":\"%s\",\"spender\":\"%s\",\"amount\":\"10000000\",\"live_until_ledger\":%s}", (NR > 1 ? "," : ""), token, $1, until }
      END { printf "]" }' "$NEW")"
    stellar contract invoke --id "$SEEDER" --source "$IDENTITY" --network "$NETWORK" \
      -- open --from "$OWNER" --grants "$GRANTS"
    cat "$NEW" >> "$FILE"; rm -f "$NEW"
    ;;
  simulate)
    CONTRACT="$2"; IDENTITY="$3"; FILE="$4"; SIZE="$5"
    OWNER="$(stellar keys address "$IDENTITY")"
    stellar contract invoke --id "$CONTRACT" --source "$IDENTITY" --network "$NETWORK" --build-only \
      -- revoke --from "$OWNER" --items "$(items_json "$FILE" "$SIZE")" \
      | stellar tx simulate --source "$IDENTITY" --network "$NETWORK" \
      | stellar xdr decode --type TransactionEnvelope --output json \
      | python3 -c '
import json, sys
tx = json.load(sys.stdin)["tx"]["tx"]
data = tx["ext"]["v1"]
res = data["resources"]
print(json.dumps({
    "size": int(sys.argv[1]),
    "instructions": res["instructions"],
    "disk_read_bytes": res["disk_read_bytes"],
    "write_bytes": res["write_bytes"],
    "read_only_entries": len(res["footprint"]["read_only"]),
    "read_write_entries": len(res["footprint"]["read_write"]),
    "resource_fee_stroops": data["resource_fee"],
    "fee_stroops": tx["fee"],
}))' "$SIZE"
    ;;
  revoke)
    CONTRACT="$2"; IDENTITY="$3"; FILE="$4"; SIZE="$5"
    OWNER="$(stellar keys address "$IDENTITY")"
    stellar contract invoke --id "$CONTRACT" --source "$IDENTITY" --network "$NETWORK" \
      -- revoke --from "$OWNER" --items "$(items_json "$FILE" "$SIZE")"
    tail -n +"$((SIZE + 1))" "$FILE" > "$FILE.rest" && mv "$FILE.rest" "$FILE"
    ;;
  *)
    sed -n '2,15p' "$0"; exit 1
    ;;
esac
