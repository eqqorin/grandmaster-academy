#!/usr/bin/env bash
set -euo pipefail
S=$(realpath "${1:?scratch directory}")
A=engine-core/experiments/approach
export CARGO_NET_OFFLINE=true
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR RUSTFLAGS
python3 "$A/prepare.py" "$S" control
mv "$S/control" "$S/shelter"
p="$S/shelter"
python3 - "$p/src/eval.rs" <<'PY'
import hashlib
from pathlib import Path
import sys
path=Path(sys.argv[1])
before=path.read_text()
old='if relative(king, c) / 8 <= 1 && matches!(king%8,0..=2|5..=7) {'
new='''// When the opponent has a queen and rook, score central shelter too.
        if relative(king, c) / 8 <= 1
            && (matches!(king % 8, 0..=2 | 5..=7) || (them[Q] != 0 && them[R] != 0))
        {'''
if (hashlib.sha256(path.read_bytes()).hexdigest() != 'b28fbc7812ed47422d0b409e9d253600fa84bb45d20d61981ad269d319420d81'
    or before.count(old)!=1):
    raise ValueError("Changed input")
at='    #[test]\n    fn structure_and_shelter()'
tests='''    #[test]
    fn central_shelter_with_heavy_pieces() {
        let open = features("r2qk3/8/8/8/4p3/8/8/4K3 w - -");
        let mirror = features("4k3/8/8/4P3/8/8/8/R2QK3 b - -");
        assert_eq!((open[SHIELD_GAP], open[STORM]), (6, 1));
        assert_eq!((mirror[SHIELD_GAP], mirror[STORM]), (-6, -1));
        for fen in [
            "r2qk3/8/8/8/8/8/3PPP2/4K3 w - -",
            "r3k3/8/8/8/4p3/8/8/4K3 w - -",
            "3qk3/8/8/8/4p3/8/8/4K3 w - -",
        ] {
            let v = features(fen);
            assert_eq!((v[SHIELD_GAP], v[STORM]), (0, 0));
        }
    }
'''
if before.count(at)!=1:
    raise ValueError("Tests changed")
path.write_text(before.replace(old,new).replace(at,tests+at))
PY
cargo test --locked --manifest-path "$p/Cargo.toml" > "$S/tests.log" 2>&1 || { tail -26 "$S/tests.log"; exit 1; }
grep 'test result' "$S/tests.log"
RUSTFLAGS='-C target-cpu=native' cargo build --locked --manifest-path "$p/Cargo.toml" --release --bin uci
cp "$p/target/release/uci" "$S/shelter-uci"
sha256sum "$p/src/eval.rs" "$S/shelter-uci"
for n in 10000 20000; do
    python3 -B "$A/../center/retest.py" "$CONTROL" "$S/shelter-uci" --nodes "$n" > "$S/retest-$n.json"
    head -10 "$S/retest-$n.json"
done
cargo build --locked --manifest-path "$p/Cargo.toml" --release --lib --target wasm32-unknown-unknown
mkdir -p "$S/browser/wasm"
cp src/engine/sharedTable.js "$S/browser/"
echo '{"type":"module"}' > "$S/browser/package.json"
wasm-bindgen "$p/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$S/browser/wasm"
node engine-core/scripts/browser_parity.mjs "$S/shelter-uci" "$S/browser/wasm" 10000 | tee "$S/parity.txt"
