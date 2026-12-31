#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -n ${GMA_NNUE_FILE-} ]]; then echo 'Remove GMA_NNUE_FILE before verifying the release.' >&2; exit 1; fi
net="$PWD/engine-core/weights/gma-net-prod.nnue"
[[ -s $net ]] || net="$PWD/engine-core/net/gma-net-v1.nnue"
if [[ -s $net ]]; then
  export REQUIRE_NNUE=1
else
  echo 'Missing production NNUE weights' >&2; exit 1
fi
cargo test --manifest-path engine-core/Cargo.toml --release --locked
node --test tests/engine-telemetry.mjs tests/release-assets.mjs
node tests/engine-rls.mjs
GMA_NNUE_FILE="$net" npm run build
node --test tests/engine-coaches.mjs
node tools/release-assets.mjs
