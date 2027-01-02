#!/usr/bin/env bash
# Recreate all validation receipts off the match machine. A failed first pass
# is intentional. Regenerate every flag from rules before running this script.
set -euCo pipefail
w=$(realpath "${1:?scratch}")
tables=$(realpath "${2:?Syzygy directory}")
e=$(dirname "$(realpath "$0")")
(
  cd "$tables"
  sha256sum -c "$e/../passers/syzygy.sha256"
  sha256sum -c "$e/../firstpass/promotions.sha256"
)
g++ -O3 -Wall -Wextra -Werror -std=c++17 "$e/validate.cpp" "$w/promotion/check/libreprobe.a" -lpthread -o "$w/check-draws"
export SYZYGY_DIR="$tables"
status=0
"$w/check-draws" "$w/optimistic.bin" > "$w/rejected.check" || status=$?
test "$status" -eq 1
cmp "$w/rejected.check" "$e/rejected.json"
"$w/check-draws" "$w/strict.bin" | cmp - "$e/strict.json"
"$w/check-draws" "$w/trial/draws.bin" | cmp - "$e/validation.json"
