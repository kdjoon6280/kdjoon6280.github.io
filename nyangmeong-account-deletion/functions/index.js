'use strict';
// Firebase Cloud Functions (2세대) — 냥멍 히어로즈 계정 삭제
// 배포: firebase deploy --only functions:nmDeleteAccount  (Blaze 요금제 필요)
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions, logger } = require('firebase-functions/v2');
const admin = require('firebase-admin');
const { deleteNyangmeongAccount } = require('./lib/deleteAccount');

admin.initializeApp();
setGlobalOptions({ region: 'asia-northeast3', maxInstances: 5 });

const RECENT_SEC = 5 * 60; // 최근 5분 안에 구글로 다시 로그인(재인증)한 경우만 허용

exports.nmDeleteAccount = onCall({ cors: ['https://kdjoon6280.github.io'], timeoutSeconds: 120 }, async (req) => {
  const a = req.auth;
  if (!a || !a.uid) throw new HttpsError('unauthenticated', '로그인이 필요해요');
  const t = a.token || {};
  if ((t.firebase && t.firebase.sign_in_provider) !== 'google.com')
    throw new HttpsError('permission-denied', '구글 계정으로 로그인한 경우만 삭제할 수 있어요');
  if (!t.auth_time || Date.now() / 1000 - t.auth_time > RECENT_SEC)
    throw new HttpsError('failed-precondition', 'recent-login-required');
  if (!req.data || req.data.confirm !== 'DELETE_NYANGMEONG')
    throw new HttpsError('invalid-argument', '최종 확인 값이 없어요');
  try {
    const r = await deleteNyangmeongAccount({ uid: a.uid, db: admin.firestore(), auth: admin.auth() });
    logger.info('nm account deleted', { authDeleted: r.authDeleted }); // UID·이메일은 로그에 남기지 않음
    return r;
  } catch (e) {
    logger.error('nm account delete failed', { step: e.step || '', msg: String(e.message || e) });
    throw new HttpsError('internal', 'delete-failed-retry', { step: e.step || '' });
  }
});
