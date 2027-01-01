set -euo pipefail
cd "$ND/../.."
python3 "$L/tactics.py" "$NW/guard" guard > "$NW/guard-bank.json"
cmp <(python3 -c 'import sys,json;print(json.load(open(sys.argv[1]))["hits"])' "$HN/finish-bank.json") <(python3 -c 'import sys,json;print(json.load(open(sys.argv[1]))["hits"])' "$NW/guard-bank.json")
cp "$NW/guard-bank.json" "$ND/"
node scripts/browser_parity.mjs "$NW/guard" "$NW/previous/wasm" 10000
