// Build a separate overlay against the reviewed GM Academy sources. Never write into the checkout.
import { readFile, writeFile, mkdir, cp, access } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve, dirname } from 'node:path'
import assert from 'node:assert/strict'
import { about, roadmap } from './routes.mjs'
const [source, output] = process.argv.slice(2)
if (!source || !output) throw Error('Use node tools/stage.mjs /path/to/academy /path/to/new-overlay')
const src = resolve(source),
  dest = resolve(output)
assert(dest !== src && !dest.startsWith(src + '/'), 'Choose a separate output folder.')
if (
  await access(dest).then(
    () => true,
    () => false
  )
)
  throw Error('Choose a new output folder.')
const expected = JSON.parse(await readFile(new URL('./base.json', import.meta.url), 'utf8'))
const files = {}
for (const [name, digest] of Object.entries(expected)) {
  const data = await readFile(resolve(src, name))
  assert.equal(
    createHash('sha256').update(data).digest('hex'),
    digest,
    name + ' differs from reviewed release 335. Recheck the integration before rebasing.'
  )
  files[name] = data.toString()
}
function once(input, from, to) {
  assert.equal(input.split(from).length, 2, 'Expected one anchor: ' + from)
  return input.replace(from, () => to)
}
const hook = '  await prepareViews(auth,firstVisit===true);'
let account = once(
  files['account.js'],
  hook,
  hook +
    `
  // Profile and 13+ onboarding have completed. Keep the optional import off the critical path.
  if(session?.user?.id===value.user.id){
    import('/quick/member.js').then(({attach})=>{
      if(session?.user?.id!==value.user.id)return;
      return attach({account:value.user.id,newlyCreated:firstVisit===true,age13:true,access},el("sync"));
    }).catch(()=>{ /* Member access remains available if Quick Play is offline. */ });
  }`
)
const close =
  'if(location.search==="?join=1"||location.search==="?account=1")history.replaceState(null,"",location.pathname);'
account = once(
  account,
  close,
  'if(window.quickFromHome && !session && !location.hash && (!location.search||location.search==="?join=1"||location.search==="?account=1"))location.replace("/");'
)
const shell = once(
  files['index.html'],
  '<head>',
  '<head>\n  <meta name="robots" content="noindex"><meta name="gm-quick-service" content="edge337"><script src="/quick/restore.js"></script>'
)
const add = (name, body) => {
  let page = files[name]
  page = once(page, '</head>', '<link rel="stylesheet" href="/quick/routes.css"></head>')
  return once(page, '<section class="ending"', body + '\n<section class="ending"')
}
const root = once(
  (await readFile('dist/index.html', 'utf8')).replace(
    '<!--ACADEMY_TOPICS-->',
    '<noscript><a id="openings" href="/academy-shell.html#openings">Openings</a> <a id="middlegames" href="/academy-shell.html#middlegames">Middlegames</a> <a id="endgames" href="/academy-shell.html#endgames">Endgames</a> <a id="tactics" href="/academy-shell.html#tactics">Tactics</a> <a id="analysis" href="/academy-shell.html#analysis">Analysis</a></noscript>'
  ),
  '<!--ACADEMY_BOOT-->',
  `<meta name="gm-quick-service" content="edge337">
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self'; img-src 'self' data:; connect-src 'self' https://oernkxmknkwxsiibtqbn.supabase.co wss://gmacademy.app wss://oernkxmknkwxsiibtqbn.supabase.co; object-src 'none'; base-uri 'none'; form-action 'none'">
    <script src="/profile-storage.js?v=109"></script><script src="/quick/dispatch.js"></script>`
)
const cache = [
  'academy-shell.html',
  'quick/home.js',
  'quick/site.css',
  'quick/dispatch.js',
  'quick/restore.js',
  'quick/member.js',
  'quick/dm.woff2',
  'quick/reader.woff2',
  'quick/italic.woff2',
  'quick/intro.woff2',
]
const list = '\n  ' + cache.map((x) => JSON.stringify(x)).join(', ') + ','
let sw = once(files['sw.js'], 'prefix + "335"', 'prefix + "339"')
for (const anchor of ['const files = [', 'const shell = new Set([']) sw = once(sw, anchor, anchor + list)
sw = once(sw, 'const files = [', 'const files = [\n  "quick/drills338.js",')
sw = once(
  sw,
  '["./","index.html","puzzle/","puzzle/index.html"]',
  '["./","index.html","academy-shell.html","puzzle/","puzzle/index.html"]'
)
sw = once(
  sw,
  'path.startsWith("puzzle/")?"puzzle/":"index.html"',
  'path.startsWith("puzzle/")?"puzzle/":path==="academy-shell.html"?path:"index.html"'
)
const result = {
  'index.html': root,
  'vitals282.mjs': once(
    await readFile(resolve(src, 'vitals282.mjs'), 'utf8'),
    'const build=335;',
    'const build=339;'
  ),
  'academy-shell.html': shell,
  'account.js': account,
  'dashboard.js': once(
    files['dashboard.js'],
    'performance.getEntriesByType?.("navigation")?.[0]?.type === "reload"',
    'window.quickMemberReload === true || performance.getEntriesByType?.("navigation")?.[0]?.type === "reload"'
  ),
  'sw.js': sw,
  'about/index.html': add('about/index.html', about),
  'curriculum/index.html': add('curriculum/index.html', roadmap),
  'quick/dispatch.js': await readFile('src/dispatch.js', 'utf8'),
  'quick/restore.js': await readFile('src/restore.js', 'utf8'),
}
assert(files['programs/index.html'].includes('id="competition"'))
assert(files['members81.js'].includes('age_13_plus:form.elements.age13.checked'))
await mkdir(dest, { recursive: true })
await cp('dist/quick', resolve(dest, 'quick'), { recursive: true })
for (const [name, content] of Object.entries(result)) {
  const path = resolve(dest, name)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, content)
}
console.log('Generated release 335 overlay at ' + dest)
