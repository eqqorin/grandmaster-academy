"""Regenerate the optional headline font after changes to the italic words.
Run after npm ci with Python 3, fonttools 4.57 and brotli 1.1, then npm run build.
The ordinary build uses the checked-in subset and copies the Newsreader OFL.
"""
from pathlib import Path
import re

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
source = root / "node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2"
words = re.search(r'<h1 id="headline">.*?<em>([^<]+)</em>', (root / "src/index.html.in").read_text()).group(1)
font = TTFont(source, recalcTimestamp=False)
options = subset.Options()
options.name_IDs = ["*"]
sub = subset.Subsetter(options)
sub.populate(text=words)
sub.subset(font)
assert set(map(ord, words)) <= font.getBestCmap().keys()
font.save(root / "src/intro.woff2")
