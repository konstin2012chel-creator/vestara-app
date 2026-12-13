'use strict';
/*
 * VESTARA — сервер онлайна и модерации (без зависимостей, Node.js 18+).
 * Запуск:  ADMIN_TOKEN=длинный-секрет ALLOWED_ORIGIN=https://ваш-сайт node vestara-server.js
 * Эти же адреса (/api/...) нужно перенести в Telegram-бота, если сервер будет частью бота.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8787;
const TOKEN = String(process.env.ADMIN_TOKEN || '');
const ORIGIN = String(process.env.ALLOWED_ORIGIN || '*');
const FILE = process.env.DATA_FILE || path.join(__dirname, 'vestara-data.json');
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
if (TOKEN.length < 16) { console.error('Задайте ADMIN_TOKEN длиной не менее 16 символов.'); process.exit(1); }

const ONLINE_TTL = 75000, DAY = 86400000, BC_LIFETIME = 15 * 60000, MAX_BODY = 4096;
const BAN_MAX = 366 * DAY;

/* ---------- хранилище ---------- */
let db = { players: {}, nicks: {}, bans: {}, warns: {}, broadcast: null, log: [] };
try { const d = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (d && typeof d === 'object') db = Object.assign(db, d); } catch (e) {}
let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const tmp = FILE + '.tmp';
    try { fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, FILE); } catch (e) { console.error('save:', e.message); }
  }, 1500);
}
function flush() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(db)); fs.renameSync(FILE + '.tmp', FILE); } catch (e) {}
}
process.on('SIGINT', () => { flush(); process.exit(0); });
process.on('SIGTERM', () => { flush(); process.exit(0); });

/* ---------- утилиты ---------- */
const isDev = d => typeof d === 'string' && /^[a-z0-9]{16}$/.test(d);
const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const nk = nick => String(nick || '').trim().toLowerCase();
const newId = () => crypto.randomBytes(6).toString('hex');
function eqToken(a) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(TOKEN).digest();
  return crypto.timingSafeEqual(x, y);
}
function clientIp(req) {
  if (TRUST_PROXY) { const f = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (f) return f; }
  return req.socket.remoteAddress || '?';
}
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now(); let h = hits.get(key);
  if (!h || now - h.t > windowMs) { h = { t: now, n: 0 }; hits.set(key, h); }
  h.n++;
  return h.n > max;
}
setInterval(() => { const now = Date.now(); hits.forEach((v, k) => { if (now - v.t > 3600000) hits.delete(k); }); }, 600000).unref();

function addLog(rec) { rec.at = Date.now(); db.log.push(rec); if (db.log.length > 500) db.log.splice(0, db.log.length - 500); save(); }
const isActive = b => !!b && (b.until === 0 || b.until > Date.now());
function findBan(d, nick) {
  const key = nk(nick);
  for (const id in db.bans) {
    const b = db.bans[id];
    if (!isActive(b)) continue;
    if (b.kind === 'device' && b.d === d) return b;
    if (b.kind === 'account' && ((key && b.nk === key) || (Array.isArray(b.devices) && b.devices.includes(d)))) return b;
  }
  return null;
}
function pruneOld() {
  const now = Date.now();
  for (const d in db.players) if (now - (db.players[d].last || 0) > 90 * DAY && !findBan(d, db.players[d].nick)) delete db.players[d];
  for (const id in db.bans) { const b = db.bans[id]; if (b.until !== 0 && now - b.until > 30 * DAY) delete db.bans[id]; }
  save();
}
setInterval(pruneOld, 6 * 3600000).unref();

/* ---------- HTTP ---------- */
function send(res, status, obj) {
  const body = obj === undefined ? '' : JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': ORIGIN, 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('big'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { const t = Buffer.concat(chunks).toString('utf8'); resolve(t ? JSON.parse(t) : {}); } catch (e) { reject(Object.assign(new Error('json'), { code: 400 })); } });
    req.on('error', reject);
  });
}

function handleBeat(b) {
  if (!isDev(b.d)) return [400, { error: 'bad device' }];
  const now = Date.now(), nick = str(b.nick, 40) || null;
  const p = db.players[b.d] || (db.players[b.d] = { first: now });
  p.nick = nick; p.last = now;
  p.c = str(b.c, 40) || null;
  p.tn = Number.isFinite(b.tn) ? Math.max(0, Math.min(100000, Math.floor(b.tn))) : null;
  p.mp = b.mp === true;
  if (nick) { const arr = db.nicks[nk(nick)] || (db.nicks[nk(nick)] = []); if (!arr.includes(b.d)) { arr.push(b.d); if (arr.length > 20) arr.shift(); } }
  save();
  const ban = findBan(b.d, nick), w = db.warns[b.d], bc = db.broadcast;
  return [200, {
    ban: ban ? { kind: ban.kind, reason: ban.reason, until: ban.until } : null,
    warn: w ? { id: w.id, text: w.text } : null,
    broadcast: bc && now - bc.at < BC_LIFETIME ? { id: bc.id, text: bc.text, at: bc.at } : null
  }];
}

function overview() {
  const now = Date.now(), players = [];
  for (const d in db.players) {
    const p = db.players[d], ban = findBan(d, p.nick);
    players.push({ d, nick: p.nick || null, c: p.c || null, tn: p.tn, mp: !!p.mp, first: p.first || 0, last: p.last || 0,
      online: now - (p.last || 0) < ONLINE_TTL, ban: ban ? { id: ban.id, kind: ban.kind, reason: ban.reason, until: ban.until } : null });
  }
  players.sort((a, b) => (b.online - a.online) || (b.last - a.last));
  const on = players.filter(p => p.online);
  const bans = Object.values(db.bans).map(b => ({ id: b.id, kind: b.kind, nick: b.nick || null, d: b.d || null, reason: b.reason, until: b.until, at: b.at, active: isActive(b) }))
    .sort((a, b) => b.at - a.at);
  return {
    stats: { online: on.length, solo: on.filter(p => !p.mp).length, mp: on.filter(p => p.mp).length,
      day: players.filter(p => now - p.last < DAY).length, total: players.length, bans: bans.filter(b => b.active).length },
    players: players.slice(0, 1000), bans: bans.slice(0, 500), log: db.log.slice(-100).reverse(),
    broadcast: db.broadcast && now - db.broadcast.at < BC_LIFETIME ? db.broadcast : null
  };
}

function handleAdmin(route, body) {
  if (route === 'overview') return [200, overview()];
  if (route === 'ban') {
    const kind = body.kind === 'account' ? 'account' : (body.kind === 'device' ? 'device' : null);
    const reason = str(body.reason, 300), dur = Number(body.duration);
    if (!kind || !reason) return [400, { error: 'kind/reason' }];
    if (!Number.isFinite(dur) || dur < 0 || dur > BAN_MAX) return [400, { error: 'duration' }];
    const now = Date.now(), until = dur === 0 ? 0 : now + dur;
    const rec = { id: newId(), kind, reason, until, at: now };
    if (kind === 'device') { if (!isDev(body.d)) return [400, { error: 'device' }]; rec.d = body.d; rec.nick = (db.players[body.d] || {}).nick || null; }
    else {
      const nick = str(body.nick, 40); if (!nick) return [400, { error: 'nick' }];
      rec.nick = nick; rec.nk = nk(nick); rec.devices = (db.nicks[rec.nk] || []).slice();
    }
    for (const id in db.bans) { const o = db.bans[id]; if (o.kind === kind && (kind === 'device' ? o.d === rec.d : o.nk === rec.nk)) delete db.bans[id]; }
    db.bans[rec.id] = rec;
    addLog({ action: 'ban', kind, nick: rec.nick, d: rec.d || null, reason, until });
    return [200, { id: rec.id }];
  }
  if (route === 'unban') {
    const b = db.bans[String(body.id)];
    if (!b) return [404, { error: 'not found' }];
    delete db.bans[b.id];
    addLog({ action: 'unban', kind: b.kind, nick: b.nick || null, d: b.d || null });
    return [200, { ok: true }];
  }
  if (route === 'warn') {
    const text = str(body.text, 400);
    if (!isDev(body.d) || !text) return [400, { error: 'warn' }];
    db.warns[body.d] = { id: newId(), text, at: Date.now() };
    addLog({ action: 'warn', nick: (db.players[body.d] || {}).nick || null, d: body.d, reason: text });
    return [200, { ok: true }];
  }
  if (route === 'broadcast') {
    const text = str(body.text, 400);
    if (!text) return [400, { error: 'text' }];
    db.broadcast = { id: Date.now(), text, at: Date.now() };
    addLog({ action: 'broadcast', reason: text });
    return [200, { ok: true }];
  }
  if (route === 'broadcast/clear') { db.broadcast = null; save(); return [200, { ok: true }]; }
  return [404, { error: 'unknown' }];
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return send(res, 204);
    const url = new URL(req.url, 'http://x'), p = url.pathname.replace(/\/+$/, '');
    const ip = clientIp(req);
    if (p === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true });

    if (p.startsWith('/api/admin/')) {
      if (limited('adm-ip:' + ip, 600, 600000)) return send(res, 429, { error: 'rate' });
      const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
      if (!m || !eqToken(m[1])) {
        if (limited('adm-fail:' + ip, 5, 600000)) return send(res, 429, { error: 'locked' });
        return send(res, 401, { error: 'unauthorized' });
      }
      const route = p.slice('/api/admin/'.length);
      const body = req.method === 'POST' ? await readBody(req) : {};
      if ((route === 'overview') !== (req.method === 'GET')) return send(res, 405, { error: 'method' });
      const [st, out] = handleAdmin(route, body);
      return send(res, st, out);
    }

    if (req.method !== 'POST') return send(res, 404, { error: 'unknown' });
    if (limited('pl:' + ip, 120, 60000)) return send(res, 429, { error: 'rate' });
    const body = await readBody(req);
    if (p === '/api/beat') { const [st, out] = handleBeat(body); return send(res, st, out); }
    if (p === '/api/ack') {
      if (isDev(body.d) && db.warns[body.d] && db.warns[body.d].id === body.id) { delete db.warns[body.d]; save(); }
      return send(res, 200, { ok: true });
    }
    if (p === '/api/leave') { if (isDev(body.d) && db.players[body.d]) { db.players[body.d].last = 0; save(); } return send(res, 200, { ok: true }); }
    return send(res, 404, { error: 'unknown' });
  } catch (e) {
    send(res, e && e.code === 413 ? 413 : (e && e.code === 400 ? 400 : 500), { error: 'error' });
  }
});
server.listen(PORT, () => console.log('VESTARA server: порт ' + PORT));
