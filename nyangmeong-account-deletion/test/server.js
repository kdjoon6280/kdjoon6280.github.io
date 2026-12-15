'use strict';
// 테스트 환경: 운영 Firebase 대신 이 PC 메모리 안의 가짜 Firestore·Auth + 실제 서버 함수 코드(functions/index.js)
const http = require('http'), path = require('path'), Module = require('module');
const { Store, mkDb, mkAuth } = require('./fakeAdmin');
const S = new Store(), db = mkDb(S), auth = mkAuth(S);
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (req === 'firebase-admin') return { initializeApp() {}, firestore: () => db, auth: () => auth };
  return origLoad.apply(this, arguments);
};
const FN_DIR = path.join(__dirname, '..', 'functions');
process.env.GCLOUD_PROJECT = 'demo-nm-test';
const fns = require(path.join(FN_DIR, 'index.js'));
const fft = require(path.join(FN_DIR, 'node_modules', 'firebase-functions-test'))();
const callDel = fft.wrap(fns.nmDeleteAccount);
Module._load = origLoad;

const tok = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const untok = (t) => { try { return JSON.parse(Buffer.from(t, 'base64url').toString()); } catch (_) { return null; } };
function login(email) {
  let uid = S.byEmail.get(email);
  if (!uid) { uid = 'U' + (++S.n) + '_' + email.split('@')[0]; S.byEmail.set(email, uid); S.users.set(uid, { uid, email }); }
  const now = Math.floor(Date.now() / 1000);
  return { uid, email, token: tok({ uid, email, provider: 'google.com', auth_time: now - (S.ageSec || 0), iat: now }) };
}
// ── 보안 규칙 흉내 (rules/firestore.rules 의 냥멍 부분과 같은 조건)
const tsMs = (v) => v && typeof v === 'object' && '__ts' in v ? v.__ts : (typeof v === 'number' ? v : 0);
function nmAlive(uid) { const t = S.m.get('nm_deleted/' + uid); return !t || tsMs(t.lockUntil) < Date.now(); }
function allowed(op, p, a, data) {
  const seg = p.split('/'), me = (u) => a && a.uid === u;
  if (!a) return false;
  // ID 토큰은 계정이 지워져도 최대 1시간 유효 (실제 Firebase와 같게): 여기서는 발급 1시간 안이면 통과
  if (Date.now() / 1000 - a.iat > 3600) return false;
  // data/users: 대기업총무팀 전용. 예전 냥멍 저장(nyangmeong)은 읽기·지우기만
  if (seg[0] === 'data' && seg[1] === 'users') { if (op === 'get' || op === 'list' || op === 'delete') return me(seg[2]); return me(seg[2]) && seg[3] !== 'nyangmeong'; }
  if (seg[0] === 'nm_saves') { if (op === 'get' || op === 'delete') return me(seg[1]); const t = S.m.get('nm_deleted/' + seg[1]); return me(seg[1]) && nmAlive(seg[1]) && data && typeof data.j === 'string' && (!t || (typeof data.born === 'number' && data.born > t.delAt)); }
  if (seg[0] === 'nm_deleted') return op === 'get' && me(seg[1]);
  if (['nm_ranks', 'nm_decks', 'nm_duo'].includes(seg[0])) { if (op === 'get' || op === 'list') return true; return me(seg[1]) && nmAlive(seg[1]); }
  if (seg[0] === 'nm_mail') { if (op === 'get' || op === 'list' || op === 'delete') return me(seg[1]); return nmAlive(a.uid) && data && data.from === a.uid && data.to === seg[1]; }
  if (['saves', 'players', 'friends', 'guilds', 'gm'].includes(seg[0])) return op === 'get' || me(seg[1]);
  if (seg[0] === 'mail') return me(seg[1]);
  return false;
}
const body = (req) => new Promise(ok => { let b = ''; req.on('data', c => b += c); req.on('end', () => ok(b ? JSON.parse(b) : {})); });
http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.end(); return; }
  const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  try {
    const b = await body(req);
    if (req.url === '/login') return send(200, login(b.email));
    if (req.url === '/ctl') {
      if (b.cmd === 'reset') { S.m.clear(); S.users.clear(); S.byEmail.clear(); S.fail = {}; S.ageSec = 0; }
      if (b.cmd === 'fail') S.fail[b.prefix] = b.times || 1;
      if (b.cmd === 'age') S.ageSec = b.sec;
      if (b.cmd === 'seed') for (const [k, v] of Object.entries(b.docs)) S.m.set(k, v);
      if (b.cmd === 'unlock') { for (const [k, v] of S.m) if (k.startsWith('nm_deleted/')) v.lockUntil = { __ts: Date.now() - 1 }; }
      return send(200, { docs: Object.fromEntries(S.m), users: [...S.users.keys()] });
    }
    if (req.url === '/fs') {
      const a = b.token ? untok(b.token) : null;
      if (!allowed(b.op, b.path, a, b.data)) return send(403, { code: 'permission-denied' });
      if (b.op === 'get') { const d = S.m.get(b.path); return send(200, { exists: !!d, data: d || null }); }
      if (b.op === 'list') { const out = []; for (const [k, v] of S.m) { if (k.startsWith(b.path + '/') && !k.slice(b.path.length + 1).includes('/')) out.push({ id: k.slice(b.path.length + 1), data: v }); } return send(200, { docs: out }); }
      if (b.op === 'set') { const prev = S.m.get(b.path); S.m.set(b.path, b.merge && prev ? Object.assign({}, prev, b.data) : b.data); return send(200, {}); }
      if (b.op === 'delete') { S.m.delete(b.path); return send(200, {}); }
    }
    if (req.url === '/authdel') { const a = b.token ? untok(b.token) : null; if (!a) return send(403, {}); const u = S.users.get(a.uid); if (u) { S.users.delete(a.uid); S.byEmail.delete(u.email); } return send(200, {}); }
    if (req.url === '/fn/nmDeleteAccount') {
      const a = b.token ? untok(b.token) : null;
      try {
        const r = await callDel({ data: b.data, auth: a ? { uid: a.uid, token: { uid: a.uid, email: a.email, auth_time: a.auth_time, firebase: { sign_in_provider: a.provider } } } : undefined, rawRequest: {} });
        return send(200, { result: r });
      } catch (e) { return send(200, { error: { code: e.code || 'internal', message: e.message } }); }
    }
    send(404, {});
  } catch (e) { send(500, { error: String(e) }); }
}).listen(9199, () => console.log('fake backend :9199'));
