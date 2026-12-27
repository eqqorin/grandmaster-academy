// One Stockfish 19 worker pool per document. Import the same /gm-stockfish.js
// from all consumers. No engine or WASM is loaded until the first UCI request.
(() => {
  'use strict';
  if (globalThis.gmStockfish) return;
  const nav = globalThis.navigator ?? {};
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent)
    || (nav.maxTouchPoints > 1 && /Mac/i.test(nav.platform))
    || !!globalThis.matchMedia?.('(pointer: coarse)')?.matches;
  const depth = n => Math.min(mobile ? 15 : 18, Math.max(1, Math.trunc(Number(n)) || 12));
  const queue = [];
  let native = null, file = '', current = null, idle = 0;
  function destroy() {
    clearTimeout(idle);
    if (!native) return;
    const w = native;
    native = null;
    file = '';
    w.onmessage = w.onerror = w.onmessageerror = null;
    w.terminate();
  }
  function release(job, error = null) {
    if (job.done) return;
    job.done = true;
    const i = queue.indexOf(job);
    if (i >= 0) queue.splice(i,1);
    if (current === job) {
      current = null;
      if (error || !job.finished || document.hidden) destroy();
      else if (native) {
        // Only a terminal bestmove boundary can return a worker to the pool.
        native.onmessage = null;
        const idleWorker = native;
        native.onerror = native.onmessageerror = () => {
          if (!current && native === idleWorker) destroy();
        };
        idle = setTimeout(destroy, mobile ? 4000 : 15000);
      }
    }
    queueMicrotask(pump);
    if (error) {
      if (error.name !== 'AbortError') window.dispatchEvent(new Event('gm:engine-fault'));
      job.port.onerror?.(error);
    }
  }
  function suspend() {
    const jobs = [...(current ? [current] : []), ...queue];
    destroy();
    for (const j of jobs) {
      try { release(j, new DOMException('Search stopped while hidden','AbortError')); }
      catch (e) { console.error('Stockfish cancellation callback failed', e.name); }
    }
  }
  function send(j, s) {
    if (current !== j || j.done || !native) return;
    if (/^go(?:\s|$)/.test(s)) {
      j.finished = false;
      if (/\bdepth\s+\d+/.test(s)) {
        s = s.replace(/\bdepth\s+(\d+)/, (_,n) => 'depth '+depth(n));
      } else if (mobile) s = s.replace(/^go\b/,'go depth 15');
    }
    try { native.postMessage(s); } catch (e) { release(j,e); }
  }
  function pump() {
    if (document.hidden) return suspend();
    if (current || !queue.length) return;
    clearTimeout(idle);
    const j = current = queue.shift();
    try {
      if (file !== j.url) destroy();
      const cold = !native;
      const w = native ||= new Worker(j.url);
      file = j.url;
      const live = () => current === j && native === w && !j.done;
      w.onerror = w.onmessageerror = () => {
        if (live()) release(j, Error('Stockfish communication failed'));
      };
      w.onmessage = event => {
        if (!live()) return;
        if (document.hidden) return suspend();
        const line = String(event.data).trim();
        const opt = /^option name (.+?) type /.exec(line);
        if (opt) j.options.add(opt[1]);
        if (line === 'uciok') {
          // The bundled single-thread builds may omit the Threads option.
          for (const [name,value] of [['Threads',1],['Hash',16],['MultiPV',1],['Skill Level',20]]) {
            if (!cold && (name === 'Threads' || name === 'Hash')) continue;
            if (j.options.has(name)) send(j,'setoption name '+name+' value '+value);
          }
          if (!j.options.has('Hash')) return release(j,Error('Hash option unavailable'));
          send(j,'ucinewgame');
        }
        if (/^bestmove\s/.test(line)) j.finished = true;
        if (live()) j.port.onmessage?.(event);
      };
      for (const message of j.pending.splice(0)) send(j,message);
    } catch (error) { release(j,error); }
  }
  function open(path) {
    if (document.hidden) throw new DOMException('Tab is hidden','AbortError');
    // Resolve absolute browser URLs and permit the same two relative
    // assets when used by a host without a document URL.
    let source;
    if (document.baseURI) {
      const url = new URL(path,document.baseURI);
      if (url.origin !== location.origin || !/^\/assets\/sf19\/stockfish-19-(lite-)?single\.js$/.test(url.pathname)
          || url.search || url.hash) throw Error('Unexpected engine file');
      source=url.href;
    } else {
      if (!/^\.\/assets\/sf19\/stockfish-19-(lite-)?single\.js$/.test(path)) throw Error('Unexpected engine file');
      source=path;
    }
    if (queue.length >= 8) throw Error('Engine queue is full');
    const j = {url:source, done:false, finished:false, pending:[], options:new Set()};
    j.port = {
      onerror:null, onmessageerror:null, onmessage:null,
      postMessage(command) {
        if (j.done) throw new DOMException('Closed engine request','AbortError');
        if (document.hidden) return suspend();
        if (typeof command !== 'string' || /[\r\n]/.test(command)) throw Error('Expected one UCI command');
        if (current === j) send(j,command);
        else if (j.pending.length < 32) j.pending.push(command);
        else release(j,Error('Too many queued commands'));
      },
      terminate() { release(j); }
    };
    queue.push(j);
    queueMicrotask(pump);
    return j.port;
  }
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.hidden) suspend(); });
  globalThis.window?.addEventListener?.('pagehide',suspend);
  globalThis.gmStockfish = Object.freeze({open, depth, mobile, dropIdle(){ if (!current) destroy(); }});
})();
