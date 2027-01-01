set -euo pipefail
# Use only in a new copy with fresh records, to avoid changing the archive.
for tag in clock-{0,1,2,3}-{150,1000}; do
  cp -n "$J/$tag.jsonl" "$I/"
  cmp "$J/$tag.jsonl" "$I/$tag.jsonl"
  python3 "$I/verify.py" "$SF" "$tag"
  node "$I/replay.mjs" "$tag" > "$J/$tag-replay.json"
done
python3 "$I/trace.py" "$SF" "$REL" clock-{0,1,2,3}-{150,1000} > "$J/controls.jsonl"
