set -euo pipefail
python3 "$L/identity.py" "$T" "$REL" "$SF" > "$T/identities.json"
mv "$T/identities.json" "$L/builds.json"
for tag in "$@"; do
  tail -1 "$T/$tag.jsonl" | grep -q '"complete":true'
  cp "$T/$tag.jsonl" "$L/"
  python3 "$L/verify.py" "$SF" "$tag"
  node "$L/replay.mjs" "$tag" > "$T/$tag-replay.json"
done
