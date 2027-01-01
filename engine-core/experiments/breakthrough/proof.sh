set -euo pipefail
cd "$HW"
mkdir -p proof
cp -r solo/src solo/book proof/
cp solo/major_index.rs proof/
printf '\ninclude!(env!("CF_PROOF"));\n' >> proof/src/lib.rs
out=$(dirname "$(find solo/target/release/build -name krk.bin -print -quit)")
test -s "$out/krk.bin"
export OUT_DIR=$PWD/$out GMA_ENGINE_ID=gma-engine-v1.1-smp-tb CF_PROOF="$HN/proof.rs"
rustc --crate-type bin --edition 2021 --cfg gma_starter_net -O proof/src/lib.rs -o proof/verify
./proof/verify > proof.json
cat proof.json
