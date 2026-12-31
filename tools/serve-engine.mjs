// Local static test origin. Only expose repository files on loopback.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const rules = [];
for (const line of readFileSync(resolve(root, '_headers'), 'utf8').split(/\r?\n/)) {
  if (line.startsWith('/')) rules.push([line, {}]);
  else if (line.trim() && !line.startsWith('#')) {
    const [name, value] = line.trim().split(': ');
    rules.at(-1)[1][name] = value;
  }
}
const types = { '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm',
  '.html':'text/html', '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp' };

export function serve({ isolated = true, port = 0 } = {}) {
  const server = createServer((req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
      if (!file.startsWith(root) || file.slice(root.length).split(sep).some(p => p.startsWith('.')))
        throw new Error('Path outside root');
      if (isolated) for (const [pattern, headers] of rules) {
        if (pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern)
          for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
      }
      res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
      res.end(readFileSync(file));
    } catch { res.writeHead(404).end(); }
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ server,
      url: 'http://127.0.0.1:' + server.address().port + '/study-room/' }));
  });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await serve({ port: 4173, isolated: !process.argv.includes('--single') });
  console.log(url);
}
