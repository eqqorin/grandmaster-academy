// A broadcast is never authoritative on its own. Each seat receives only its own
// game-specific keys over the authorized match API. Keep them out of local storage.
const bytes = hex => Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16));
const keyPattern = /^[0-9a-f]{64}$/;
export async function importSeat(pair) {
  if (!keyPattern.test(pair?.mac) || !keyPattern.test(pair?.enc)) throw Error("Missing seat");
  const [mac, enc] = await Promise.all([
    crypto.subtle.importKey("raw", bytes(pair.mac), {name:"HMAC",hash:"SHA-256"}, false, ["verify"]),
    crypto.subtle.importKey("raw", bytes(pair.enc), "AES-CBC", false, ["decrypt"]),
  ]);
  return {mac,enc};
}
export async function openUpdate(keys, packet, game) {
  if (!keys || !game || game.result || game.waiting || game.seconds >= 86400 ||
      !Number.isSafeInteger(packet?.v) || packet.v !== game.version + 1) return null;
  const hex = packet[game.side];
  if (typeof hex !== "string" || hex.length < 128 || hex.length > 3072 ||
      hex.length % 32 || !/^[0-9a-f]+$/.test(hex)) return null;
  const raw = bytes(hex);
  if (!(await crypto.subtle.verify("HMAC", keys.mac, raw.subarray(0,32), raw.subarray(32))))
    return null;
  const plain = await crypto.subtle.decrypt(
    {name:"AES-CBC",iv:raw.subarray(32,48)}, keys.enc, raw.subarray(48));
  const d = JSON.parse(new TextDecoder().decode(plain));
  const n = game.moves.length;
  if (d.game !== game.id || d.v !== packet.v || !Number.isSafeInteger(d.ply) ||
      (d.ply !== n && d.ply !== n + 1) || (d.ply === n && game.moves.at(-1) !== d.move) ||
      !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(d.move) ||
      ![d.w,d.b].every(v=>Number.isSafeInteger(v) && v>=0) ||
      !Number.isFinite(Date.parse(d.stamp)) || ![null,"w","b"].includes(d.offer) ||
      ![null,"1-0","0-1","1/2-1/2"].includes(d.result)) return null;
  return {
    ...game, moves:d.ply === n ? game.moves : [...game.moves,d.move],
    version:d.v, stamp:d.stamp, white_ms:d.w, black_ms:d.b,
    result:d.result, reason:d.reason, delta:d.delta,
    offer:d.offer ? (game.side === d.offer ? "sent" : "received") : null,
  };
}

// Warm only during a live game. Send one operation at a time. A failed transport
// after dispatch is ambiguous, so resynchronize rather than re-sending a move.
export function movePipe(url) {
  let ws, room, pending, retry, backoff = 1500;
  function lost() {
    if (pending) pending.finish(null);
  }
  function close() {
    room = null;
    clearTimeout(retry);
    lost();
    const old = ws;
    ws = null;
    old?.close();
    backoff = 1500;
  }
  function connect() {
    if (!room || ws || globalThis.navigator?.onLine===false) return;
    let link;
    try {
      link = ws = new WebSocket(url);
    } catch {
      retry=setTimeout(connect,backoff);
      backoff=Math.min(30000,backoff*2);
      return;
    }
    const opening=setTimeout(()=>{if(link===ws&&link.readyState===0)link.close()},5000);
    link.onopen=()=>clearTimeout(opening);
    link.onclose = () => {
      clearTimeout(opening);
      if (link !== ws) return;
      ws = null;
      lost();
      if (room) {
        retry = setTimeout(connect,backoff);
        backoff = Math.min(30000,backoff*2);
      }
    };
    link.onmessage = ({data}) => {
      if (ws !== link || typeof data !== "string" || !pending) return;
      try {
        const reply = JSON.parse(data);
        if (reply.n === pending.n) {
          backoff = 1500;
          pending.finish(reply);
        }
      } catch { link.close(); }
    };
  }
  function warm(id) {
    if (room === id) return;
    close();
    room = id;
    connect();
  }
  function send(body, token) {
    if (!ws || ws.readyState !== 1 || pending || room !== body.id || body.op !== "move") return null;
    const n = crypto.randomUUID();
    const link = ws;
    return new Promise((resolve,reject) => {
      const timeout = setTimeout(() => {
        if (pending?.n === n) {
          lost();
          link.close();
        }
      }, 2800);
      pending = {n, finish(reply) {
        clearTimeout(timeout);
        pending = null;
        if (!reply) reject(new Error("Move confirmation delayed. Checking the board…"));
        else if (reply.error) reject(new Error(reply.error));
        else if (reply.data?.id !== room) reject(new Error("Invalid match response"));
        else resolve(reply.data);
      }};
      try { link.send(JSON.stringify({n, token, body})); }
      catch { lost(); link.close(); }
    });
  }
  function resume(){
    if(!room||pending)return;
    const id=room;
    close();warm(id);
  }
  return {close,warm,send,resume};
}
