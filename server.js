// Doodle Dunk: a floppy-man battle royale for phones.
// Run it with:  node server.js        (PORT=3000 node server.js for another port)
// It needs Node 16 or newer and nothing else. No accounts, no install, nothing saved to disk.
const http = require('http'), crypto = require('crypto'), os = require('os'), fs = require('fs'), path = require('path');
const Room = require('./public/room.js');
const PORT = +process.env.PORT || 8080, DIR = path.join(__dirname, 'public');
const lan = () => { for (const [n, l] of Object.entries(os.networkInterfaces())) if (!/^(docker|br-|veth|tailscale|utun)/.test(n)) for (const a of l) if (a.family === 'IPv4' && !a.internal) return `http://${a.address}:${PORT}`; return ''; };
const FILES = { '/': ['index.html', 'text/html'], '/body.js': ['body.js', 'text/javascript'], '/room.js': ['room.js', 'text/javascript'] };
for (const f of Object.values(FILES)) f[2] = fs.readFileSync(path.join(DIR, f[0]), 'utf8');

const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0], f = FILES[p];
  if (f && (q.method === 'GET' || q.method === 'HEAD')) {
    r.writeHead(200, { 'content-type': f[1] + '; charset=utf-8', 'cache-control': 'no-cache' });
    return r.end(p === '/' ? f[2].replace('<!--SERVER-->', () => `<script>window.DD_SERVER=${JSON.stringify({ lan: lan() })}</script>`) : f[2]);
  }
  if (p === '/sync' && q.method === 'POST') {   // backup for networks that block WebSockets
    let b = '', n = 0; q.setEncoding('utf8');
    q.on('data', d => { n += d.length; if (n > 16384) q.destroy(); else b += d; });
    return q.on('end', () => {
      let m; try { m = JSON.parse(b); } catch { }
      if (!m || typeof m.id !== 'string' || !/^[a-z0-9]{16}$/.test(m.id) || !Array.isArray(m.m)) { r.writeHead(400); return r.end(); }
      let c = polls.get(m.id);
      if (!c || !conns.has(c)) { if (conns.size >= 400) { r.writeHead(503); return r.end(); } c = conn(null); c.poll = m.id; c.q = []; polls.set(m.id, c); if (!m.m.some(x => x && (x.k === 'new' || x.k === 'join'))) c.q.push({ k: 'lost' }); }   // it had gone quiet, so ask it to join again
      c.seen = Date.now(); for (const x of m.m.slice(0, 20)) handle(c, x);
      r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      for (const x of c.q) { if (x.s) x.s.ms -= Date.now() - x.at; delete x.at; }   // time already spent waiting to be collected
      r.end(JSON.stringify(c.q.splice(0)));
    });
  }
  r.writeHead(404); r.end('Not found');
});

/* ---------- players and rooms ---------- */
const conns = new Set(), polls = new Map(), rooms = new Map();   // rooms: code -> { room, keys: Map(secret -> player id), by: Map(player id -> connection) }
const conn = sock => { const c = { sock, seen: Date.now(), R: null, i: '', budget: 60 }; conns.add(c); return c; };
const frame = (op, s) => { const b = Buffer.from(s), n = b.length; const h = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : null; return h && Buffer.concat([h, b]); };
function send(c, m) {
  if (c.sock) { if (c.sock.writable && c.sock.writableLength < 1e6) { const f = frame(1, JSON.stringify(m)); if (f) c.sock.write(f); } }
  else { c.q = c.q.filter(x => x.k !== m.k); m.at = Date.now(); c.q.push(m); }   // phones that poll only need the newest of each kind
}
function open(code) { const by = new Map(), R = { room: null, keys: new Map(), by }; R.room = new Room(code, (i, m) => { const c = by.get(i); if (c) send(c, m); }); rooms.set(code, R); return R; }
function detach(c, gone) {   // gone: they pressed Leave, rather than losing signal
  const { R, i } = c; c.R = null; c.i = ''; if (!R || R.by.get(i) !== c) return;
  R.by.delete(i);
  if (gone) { for (const [k, v] of R.keys) if (v === i) R.keys.delete(k); R.room.leave(i); if (!R.keys.size) rooms.delete(R.room.g); } else R.room.online(i, false);
}
const str = v => typeof v === 'string' ? v : '';
// one bad message must never take the server down with it
function handle(c, m) { try { act(c, m); } catch (e) { console.error('ignored a bad message:', e.message); } }
function act(c, m) {
  if (typeof m === 'string') try { m = JSON.parse(m); } catch { return; }
  if (!m || typeof m !== 'object' || c.budget-- <= 0) return;
  if (m.k === 'new' || m.k === 'join') {
    const key = str(m.i), name = str(m.n).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
    if (!/^[a-z0-9]{16}$/.test(key) || !name) return;
    let R;
    if (m.k === 'new') { if (rooms.size >= 100) return send(c, { k: 'e', m: 'Too many games are running. Try again soon.' }); let g; do g = Array.from({ length: 4 }, () => 'BCDFGHJKLMNPRSTVWXZ'[crypto.randomInt(19)]).join(''); while (rooms.has(g)); R = null; detach(c, true); R = open(g); }
    else { R = rooms.get(str(m.g).toUpperCase()); if (!R) return send(c, { k: 'e', m: 'No game with that code. Check it with whoever started the game.', gone: 1 }); if (c.R && c.R !== R) detach(c, true); }
    let i = R.keys.get(key);
    if (!i || !R.room.P.some(p => p.i === i)) { const p = R.room.add(name); if (!p) return send(c, { k: 'e', m: 'That game is full.', gone: 1 }); i = p.i; R.keys.set(key, i); }
    const old = R.by.get(i); if (old && old !== c) { old.R = null; old.i = ''; }
    if (c.R === R && c.i !== i) detach(c, false);
    c.R = R; c.i = i; R.by.set(i, c); R.room.online(i, true); return;
  }
  if (m.k === 'leave') return detach(c, true);
  if (c.R) c.R.room.msg(c.i, m);
}
function drop(c) { if (!conns.delete(c)) return; detach(c, false); if (c.poll) polls.delete(c.poll); if (c.sock) c.sock.destroy(); }

/* ---------- WebSockets ---------- */
server.on('upgrade', (q, sock, head) => {
  const key = q.headers['sec-websocket-key'];
  if (q.url !== '/ws' || !key || conns.size >= 400) return sock.destroy();
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  sock.setNoDelay(true);
  const c = conn(sock); let buf = Buffer.alloc(0), parts = [];
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]); c.seen = Date.now();
    while (buf.length >= 2) {
      const fin = buf[0] & 128, op = buf[0] & 15; let n = buf[1] & 127, o = 2;
      if (!(buf[1] & 128) || n === 127) return drop(c);
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; }
      if (n > 16384) return drop(c);
      if (buf.length < o + 4 + n) return;
      const m = buf.subarray(o, o + 4), b = Buffer.from(buf.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) b[i] ^= m[i & 3];
      buf = buf.subarray(o + 4 + n);
      if (op === 8) return drop(c);
      if (op === 9) { sock.write(frame(10, b)); continue; }
      if (op < 3) { parts.push(b); if (parts.length > 8) return drop(c); if (fin) { const s = Buffer.concat(parts).toString(); parts = []; handle(c, s); } }
    }
  });
  if (head && head.length) sock.unshift(head);
  sock.on('close', () => drop(c)); sock.on('error', () => drop(c));
});
setInterval(() => { const now = Date.now(); for (const { room } of rooms.values()) room.tick(now); }, 80);
setInterval(() => {
  const now = Date.now();
  for (const c of conns) { c.budget = 60; if (now - c.seen > (c.poll ? 6000 : 12000)) drop(c); }
  for (const [g, R] of rooms) if (!R.by.size && now - R.room.touched > 6e5) rooms.delete(g);
}, 1000);
setInterval(() => { for (const c of conns) if (c.sock && c.sock.writable) c.sock.write(frame(9, '')); }, 4000);
server.listen(PORT, '0.0.0.0', () => console.log(`\nDoodle Dunk is running.\n\n  On this Wi-Fi, open:  ${lan() || 'http://localhost:' + PORT}\n\nPress Ctrl+C to stop.\n`));
