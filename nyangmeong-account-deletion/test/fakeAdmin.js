'use strict';
// 테스트용 가짜 firebase-admin (Firestore·Auth 일부). 실제 서버 코드(functions/index.js)를 그대로 돌리려고 만든 것.
class Store {
  constructor() { this.m = new Map(); this.fail = {}; this.users = new Map(); this.byEmail = new Map(); this.n = 0; }
  _chk(path, op) { for (const [pre, left] of Object.entries(this.fail)) if (left > 0 && path.startsWith(pre) && op === 'delete') { this.fail[pre]--; const e = new Error('injected failure at ' + pre); e.code = 'unavailable'; throw e; } }
}
function mkDb(S) {
  const docRef = (path) => ({
    id: path.split('/').pop(), path,
    async get() { const d = S.m.get(path); return { exists: !!d, id: path.split('/').pop(), data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined) }; },
    async set(data, o) { const prev = S.m.get(path); const v = JSON.parse(JSON.stringify(data, function (k, x) { const o = this[k]; return o instanceof Date ? { __ts: o.getTime() } : x; })); S.m.set(path, o && o.merge && prev ? Object.assign({}, prev, v) : v); },
    async delete() { S._chk(path, 'delete'); S.m.delete(path); },
    collection: (c) => colRef(path + '/' + c),
  });
  const colRef = (path) => ({
    path, doc: (id) => docRef(path + '/' + id),
    async listDocuments() { const ids = new Set(); for (const k of S.m.keys()) if (k.startsWith(path + '/')) ids.add(k.slice(path.length + 1).split('/')[0]); return [...ids].map(id => docRef(path + '/' + id)); },
    async get() { const out = []; for (const [k, v] of S.m) { if (!k.startsWith(path + '/')) continue; const rest = k.slice(path.length + 1); if (rest.includes('/')) continue; out.push({ id: rest, ref: docRef(k), data: () => JSON.parse(JSON.stringify(v)) }); } return { docs: out, size: out.length }; },
  });
  return {
    doc: docRef, collection: colRef,
    async recursiveDelete(ref) { for (const k of [...S.m.keys()]) if (k === ref.path || k.startsWith(ref.path + '/')) { S._chk(k, 'delete'); S.m.delete(k); } },
  };
}
function mkAuth(S) {
  const nf = () => Object.assign(new Error('no user'), { code: 'auth/user-not-found' });
  return {
    async revokeRefreshTokens(uid) { const u = S.users.get(uid); if (!u) throw nf(); u.revokedAt = Date.now(); },
    async deleteUser(uid) { const u = S.users.get(uid); if (!u) throw nf(); S.users.delete(uid); S.byEmail.delete(u.email); },
    async getUser(uid) { const u = S.users.get(uid); if (!u) throw nf(); return u; },
  };
}
module.exports = { Store, mkDb, mkAuth };
