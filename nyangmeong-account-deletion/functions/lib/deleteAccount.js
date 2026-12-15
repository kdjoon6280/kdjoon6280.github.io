'use strict';
// 냥멍 히어로즈 계정 삭제 (서버 전용)
// - 호출한 사람의 UID(로그인 토큰에서 확인)만 지운다. 요청 본문에 UID를 받지 않는다.
// - 단계마다 '이미 지워졌으면 그냥 넘어감'이라 중간에 실패해도 다시 호출하면 이어서 끝난다(재시도 가능).
// - 대기업총무팀 기록(saves·players·data/users 등)은 절대 지우지 않는다.
// - 같은 Firebase 프로젝트를 쓰는 다른 게임(대기업총무팀) 기록이 있으면 로그인 계정(Auth)은 남긴다.
//   (지우면 그 게임에도 로그인할 수 없게 되므로) → 결과에 authKept:true 로 알려준다.
const LOCK_MS = 2 * 60 * 60 * 1000;      // 삭제 후 2시간 동안은 옛 토큰으로 기록을 다시 못 쓰게 막음
const KEEP_TOMB_MS = 30 * 24 * 3600 * 1000; // 삭제 표시(UID·시각만)는 30일 뒤 TTL로 자동 삭제

function paths(uid) {
  return {
    tomb: `nm_deleted/${uid}`,
    save: `nm_saves/${uid}`,
    oldSave: `data/users/${uid}/nyangmeong`, // 예전 저장 위치 (아직 옮기지 않은 계정)
    ranks: `nm_ranks/${uid}`,
    decks: `nm_decks/${uid}`,
    duo: `nm_duo/${uid}`,
    mail: `nm_mail/${uid}`,
  };
}

// 같은 프로젝트의 다른 게임 기록이 남아 있는지 (있으면 로그인 계정은 지우지 않음)
async function otherGameData(db, uid) {
  const found = [];
  for (const p of [`saves/${uid}`, `players/${uid}`]) {
    const s = await db.doc(p).get();
    if (s.exists) found.push(p);
  }
  const docs = await db.collection(`data/users/${uid}`).listDocuments();
  for (const d of docs) if (d.id !== 'nyangmeong') found.push(`data/users/${uid}/${d.id}`);
  return found;
}

/**
 * @param {object} o
 * @param {string} o.uid    로그인 토큰에서 확인한 본인 UID
 * @param {object} o.db     firebase-admin Firestore (또는 같은 모양의 테스트용 가짜)
 * @param {object} o.auth   firebase-admin Auth
 * @param {number} [o.now]
 * @param {(step:string)=>void} [o.failAt] 테스트용: 이 단계에서 일부러 실패
 */
async function deleteNyangmeongAccount({ uid, db, auth, now = Date.now(), failAt }) {
  if (!uid || typeof uid !== 'string') throw new Error('no-uid');
  const P = paths(uid);
  const tomb = db.doc(P.tomb);
  const prev = (await tomb.get()).data() || {};
  // 1) 삭제 표시 먼저: 이 순간부터 옛 기기가 기록을 다시 올리지 못함(규칙에서 막음)
  await tomb.set({ state: 'running', startAt: prev.startAt || now, tries: (prev.tries || 0) + 1,
    lockUntil: new Date(now + LOCK_MS), delAt: now, expireAt: new Date(now + KEEP_TOMB_MS) }, { merge: true });
  const done = [];
  const steps = [
    ['save', async () => { await db.doc(P.save).delete(); await db.doc(P.oldSave).delete(); }],
    ['ranks', () => db.doc(P.ranks).delete()],
    ['decks', () => db.doc(P.decks).delete()],
    ['duo', () => db.doc(P.duo).delete()],
    ['mail', () => db.recursiveDelete(db.doc(P.mail))],
  ];
  for (const [name, fn] of steps) {
    if (failAt && failAt(name)) throw Object.assign(new Error('test-fail:' + name), { step: name });
    await fn();
    done.push(name);
    await tomb.set({ step: name }, { merge: true });
  }
  // 2) 로그인 계정
  const others = await otherGameData(db, uid);
  let authDeleted = false;
  if (failAt && failAt('auth')) throw Object.assign(new Error('test-fail:auth'), { step: 'auth' });
  try { await auth.revokeRefreshTokens(uid); } catch (e) { if (e.code !== 'auth/user-not-found') throw e; }
  if (others.length === 0) {
    try { await auth.deleteUser(uid); } catch (e) { if (e.code !== 'auth/user-not-found') throw e; }
    authDeleted = true;
  }
  await tomb.set({ state: 'done', doneAt: now, authDeleted, authKept: !authDeleted, step: 'done' }, { merge: true });
  return { ok: true, steps: done, authDeleted, authKept: !authDeleted, otherGames: others.length };
}

module.exports = { deleteNyangmeongAccount, paths, LOCK_MS, KEEP_TOMB_MS };
