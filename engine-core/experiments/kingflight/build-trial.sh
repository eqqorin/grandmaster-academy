set -euo pipefail
model=$1
cd "$NW/$model-src"
rustfmt --edition 2021 --config skip_children=true "src/$2.rs"
diff -U0 --label a/src/$2.rs --label b/src/$2.rs "$OLD/engine-core/src/$2.rs" "src/$2.rs" > "$ND/$model.patch" || test $? -eq 1
RUSTFLAGS="-C target-cpu=native" cargo build --release --locked --bin uci
cp target/release/uci "$NW/$model"
sha256sum "$NW/$model"
python3 "$HN/defense.py" "$NW/$model" > "$NW/$model-defense.json" &
a=$!
python3 "$L/tactics.py" "$NW/$model" "$model" > "$NW/$model-bank.json" &
b=$!
cargo test --locked > "$NW/$model-test.log" 2>&1 || { tail -22 "$NW/$model-test.log";exit 1; }
cargo clippy --locked --all-targets -- -D warnings
wait "$a";wait "$b"
cp "$NW/$model-"{defense,bank}.json "$ND/"
