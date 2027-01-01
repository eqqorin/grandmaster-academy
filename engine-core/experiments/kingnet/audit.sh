set -euo pipefail
python3 "$L/prepare.py" "$HIST" "$T" | cmp - "$L/corpus.json"
python3 "$L/fit.py" "$T" | cmp - "$L/fit.json"
rustfmt --edition 2021 "$T/trial/src/eval/kingnet.rs"
python3 "$L/light.py" "$T" | cmp - "$L/light-fit.json"
rustfmt --edition 2021 "$T/light/src/eval/kingnet.rs"
cmp "$T/light/src/eval/kingnet.rs" "$T/roundtrip/src/eval/kingnet.rs"
for dir in trial light;do
 name=net
 if [[ "$dir" == light ]];then name=lite;fi
 (cd "$T/$dir"
 cp "$L/metric.rs" src/bin/metric.rs
 cargo build --locked --bin metric
 cp target/debug/metric "$T/$name-metric"
 rm src/bin/metric.rs)
done
python3 "$L/crosscheck.py" "$T" > "$L/inference.json"
