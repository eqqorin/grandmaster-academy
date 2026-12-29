import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile, copyFile, mkdir, rm } from 'node:fs/promises'
import { icon, mark } from '../src/icons.mjs'
import { programs, roadmap, about, routesCSS } from './routes.mjs'
await rm('dist', { recursive: true, force: true })
const out = 'dist/quick/'
await mkdir(out, { recursive: true })
await build({
  entryPoints: { home: 'src/home.ts', member: 'src/member.ts', drills338: 'src/drills/dialog.ts' },
  outdir: out,
  format: 'esm',
  bundle: true,
  minify: true,
  target: ['chrome110', 'safari16.4', 'firefox115'],
  legalComments: 'inline',
})
execFileSync(
  process.execPath,
  [
    'node_modules/@tailwindcss/cli/dist/index.mjs',
    '-i',
    'src/styles.css',
    '-o',
    out + 'site.css',
    '--minify',
  ],
  { stdio: 'inherit' }
)
const root = (await readFile('src/index.html.in', 'utf8')).replace(/\{\{(\w+)\}\}/g, (_, name) =>
  name === 'mark' ? mark : icon(name)
)
await writeFile('dist/index.html', root)
await writeFile(out + 'routes.css', routesCSS)
await copyFile('src/intro.woff2', out + 'intro.woff2')
await writeFile(
  out + 'knight.svg',
  mark.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('currentColor', '#105844')
)
await writeFile(
  'dist/app.webmanifest',
  JSON.stringify({
    name: 'GM Academy',
    short_name: 'GM Academy',
    display: 'standalone',
    start_url: '/',
    icons: [{ src: '/quick/knight.svg', sizes: 'any', type: 'image/svg+xml' }],
  })
)
for (const [file, target] of Object.entries({
  '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2': 'reader.woff2',
  '@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2': 'italic.woff2',
  '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2': 'dm.woff2',
  '@fontsource-variable/dm-sans/LICENSE': 'dm-license.txt',
  '@fontsource-variable/newsreader/LICENSE': 'newsreader-license.txt',
  'chess.js/LICENSE': 'chess-license.txt',
  'stockfish/Copying.txt': 'stockfish-license.txt',
}))
  await copyFile('node_modules/' + file, out + target)
for (const suffix of ['.js', '.wasm']) {
  const name = 'stockfish-19-lite-single' + suffix
  await copyFile('node_modules/stockfish/bin/' + name, out + name)
}
await writeFile(
  out + 'sources.txt',
  'Stockfish.js 19.0.2 by Nathan Rugg and Stockfish contributors. GPLv3. Source https://github.com/nmrugg/stockfish.js/tree/v19.0.2 and https://github.com/official-stockfish/Stockfish. See stockfish-license.txt.\n'
)
for (const [slug, title, body] of [
  ['programs', 'Programs', programs],
  ['curriculum', 'Curriculum', roadmap],
  ['about', 'About GM Academy', about],
  [
    'beginner-chess-lessons',
    'Beginner',
    '<p>Start with a king hunt. Find a checking move, then list every escape square available to the other king.</p><a href="/#puzzle">Try the daily mate</a>',
  ],
  [
    'intermediate-chess-training',
    'Intermediate',
    '<p>Look for forcing moves before you retreat. Check for a zwischenzug, a fork or a counterattack. Test your line on the warm-up board.</p><a href="/#play">Try a line</a>',
  ],
  [
    'advanced-chess-strategy',
    'Advanced',
    '<p>Identify the weakest square in your last loss. Compare a quiet improvement with an immediate break and replay it against the engine.</p><a href="/">Open Comeback Challenge</a>',
  ],
]) {
  await mkdir('dist/' + slug)
  const html =
    '<!doctype html><html lang="en"><head><title>' +
    title +
    ' | GM Academy</title><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/quick/site.css"><link rel="stylesheet" href="/quick/routes.css"></head><body><main class="quickpage"><header><a href="/" class="brand">' +
    mark +
    'GM Academy</a><a href="/">Back to play</a></header><h1>' +
    title +
    '</h1>' +
    body +
    '</main></body></html>'
  await writeFile('dist/' + slug + '/index.html', html)
}
