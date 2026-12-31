"""List tracked root assets with no direct HTML URL. Run from repository root."""
from collections import defaultdict, deque
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urljoin, urlsplit

origin = 'https://gmacademy.app/'
files = sorted(subprocess.check_output(['git', 'ls-files', '-z']).decode().strip('\0').split('\0'))
pages = [f for f in files if f.lower().endswith(('.html', '.htm'))]
sources = {f for f in files if f.endswith(('.css', '.js', '.mjs', '.cjs'))}
root = {f for f in sources if '/' not in f}
script = Path(__file__).resolve().relative_to(Path.cwd()).as_posix()
# Also catch inline imports, importScripts, Worker, CSS imports and lazy URL strings.
literal = re.compile(r"""(?<![\w./-])((?:(?:https?:)?//[\w.-]+/)?[./\w-]+\.(?:css|[cm]?js))(?=[?#'"\x60)\s]|$)""")
links = defaultdict(set)


def record(source, base, url):
    parsed = urlsplit(urljoin(base, url))
    path = unquote(parsed.path.lstrip('/'))
    if parsed.hostname in ('gmacademy.app', 'www.gmacademy.app') and path in sources:
        links[source].add(path)


class HTML(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.base = urljoin(origin, page)
        self.inline = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'base' and attrs.get('href'):
            self.base = urljoin(self.base, attrs['href'])
        self.inline = tag in ('script', 'style')
        for key, value in attrs.items():
            if value and key in ('href', 'src'):
                record(self.page, self.base, value)
            elif value:
                self.scan(value)

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.inline = False

    def handle_data(self, data):
        if self.inline:
            self.scan(data)

    def scan(self, text):
        for url in literal.findall(text):
            record(self.page, self.base, url)


for page in pages:
    HTML(page).feed(Path(page).read_text())
direct = set().union(*(links[p] for p in pages))
for f in sorted(sources):
    content = Path(f).read_text()
    if not any(ext in content for ext in ('.js', '.css', '.mjs', '.cjs')):
        continue
    for url in literal.findall(content):
        record(f, urljoin(origin, f), url)
parent = {}
queue = deque(sorted(direct))
while queue:
    f = queue.popleft()
    if f == 'sw.js':  # Cache manifest membership isn't proof of runtime use.
        continue
    for child in sorted(links[f]):
        if child not in direct and child not in parent:
            parent[child] = f
            queue.append(child)

build = {f: 'styles122.mjs' for f in links['styles122.mjs'] if f.endswith('.css')}
for f in literal.findall(Path('package.json').read_text()):
    if f in root:
        build[f] = 'package.json'
others = defaultdict(set)
for f in files:
    if f in pages or f in (script, 'sw.js', 'docs/root-asset-audit.md') or not f.endswith(
            ('.js', '.mjs', '.cjs', '.ts', '.py', '.css', '.sh', '.yml', '.json', '.md')):
        continue
    content = Path(f).read_text()
    if '.js' not in content and '.css' not in content and '.mjs' not in content and '.cjs' not in content:
        continue
    for url in set(literal.findall(content)):
        name = url.split('/')[-1]
        if name in root and name != f:
            others[name].add(f)


def classify(f):
    if f in build:
        return 'Build input', build[f]
    if f in parent:
        return 'Indirect URL', parent[f]
    if f in links['sw.js']:
        return 'Worker or cache', 'sw.js (importScripts)' if f == 'worker118.js' else 'sw.js (manifest)'
    if f.endswith(('.test.mjs', '-test.mjs', '-test.cjs')) or f == 'styles122.mjs':
        return 'Standalone tool or test', 'Root entry point'
    if others[f]:
        return 'Other mention', ', '.join(sorted(others[f])[:2])
    if 'cached clients' in Path(f).read_text()[:200]:
        return 'No other literal found', 'Keep for cached clients per the module header'
    return 'No other literal found', 'Review before removal'


print('# Root assets without an HTML reference\n')
print('Run `python3 tools/audit-root-assets.py` from the repository root to refresh this report. '
      'The scan covers all', len(pages), 'tracked HTML pages and fragments, resolves relative URLs '
      'and base tags, and ignores query strings and fragments. Only root files are listed. '
      'For example, `assets/ground233.js` and `ground233.js` are different files.\n')
print('The second pass follows literal URLs in scripts and styles, checks the build inputs '
      'and service worker, then looks for other filename mentions, including tests. '
      'Each row shows one reason to keep or investigate the file. A match may be a comment, '
      'and constructed URLs, external callers and old installed clients can escape this scan. '
      'Check deployed caches and old links before deleting files.\n')
for extensions, label in [(('.css', '.js'), 'CSS and JS'), (('.mjs', '.cjs'), 'Additional JavaScript modules and scripts')]:
    print('## ' + label + '\n')
    rows = {}
    for ext in extensions:
        selected = {f for f in root if f.endswith(ext)}
        missing = selected - direct
        print(f'- **{ext}** · {len(missing)} of {len(selected)} lack a direct HTML reference')
        rows.update({f: classify(f) for f in missing})
    for kind in ['No other literal found', 'Other mention', 'Standalone tool or test',
                 'Worker or cache', 'Build input', 'Indirect URL']:
        group = sorted(f for f in rows if rows[f][0] == kind)
        if group:
            print(f'\n### {kind} ({len(group)})\n')
            print('| Root file | Evidence |\n| --- | --- |')
            for f in group:
                print(f'| `{f}` | {rows[f][1]} |')
