# 냥멍 히어로즈 계정 삭제 — 적용 순서

> 운영 배포·실제 데이터 삭제는 아직 하지 않았어요. 아래는 승인 후 순서예요.
> Firebase 프로젝트 `djgs-202612`는 **대기업총무팀과 같이 쓰는 프로젝트**라 순서를 꼭 지켜 주세요.

## 파일
| 경로 | 내용 |
|---|---|
| `nyangmeong/index.html` | 게임 (설정·계정 관리, 계정 삭제, 이 기기 기록 초기화, 옛 기기 기록 되살아남 방지) |
| `nyangmeong/delete-account.html` | 앱 밖 계정 삭제 요청 페이지 (Play Console '계정 삭제 URL') |
| `nyangmeong/privacy.html` | 개인정보처리방침 (Play Console '개인정보처리방침 URL') |
| `server/functions/` | 서버 함수 `nmDeleteAccount` (Cloud Functions 2세대, 서울 리전) |
| `server/firestore.rules` | 보안 규칙 전체본 (대기업총무팀 규칙 + 냥멍 규칙) |
| `server/nyangmeong-only.rules` | 냥멍 부분만 (콘솔에서 직접 고칠 때) |
| `server/test/` | 테스트 환경 (가짜 Firestore·Auth + 실제 서버 함수 코드) · `results.json` |

## 1. 사전 준비 (한 번)
1. Firebase 콘솔 → 프로젝트 `djgs-202612` → 요금제 **Blaze(종량제)** 로 변경 (Cloud Functions 필수. 이 규모면 무료 한도 안에서 거의 0원)
2. PC에 Node 20, `npm i -g firebase-tools`, `firebase login`

## 2. 테스트 환경에서 먼저 확인 (권장)
1. Firebase 콘솔에서 **테스트용 새 프로젝트**(예: `nyangmeong-test`) 생성 → Authentication(구글) · Firestore 켜기 → Blaze
2. `server/.firebaserc`의 `default`를 테스트 프로젝트 ID로 바꾸고 `cd server && (cd functions && npm i) && firebase deploy --only functions,firestore:rules`
3. `delete-account.html`·`index.html`의 `FB_CFG`를 테스트 프로젝트 값으로 바꾼 복사본으로, 테스트 구글 계정 2개로 확인

## 3. 운영 적용 (승인 후)
1. **규칙 먼저 확인**: 콘솔 → Firestore → 규칙에 지금 들어 있는 `nm_` 규칙과 `server/firestore.rules`를 비교 (콘솔에서 따로 추가한 규칙이 있으면 합쳐서) → 게시
   - `firebase deploy --only firestore:rules`는 규칙 **전체를 바꿔요**. 대기업총무팀 저장소(djgs)의 `firestore.rules`에도 같은 내용을 반영해 두세요 (안 그러면 그쪽 배포 때 냥멍 규칙이 사라짐)
2. `cd server/functions && npm i && cd .. && firebase deploy --only functions:nyangmeong:nmDeleteAccount`
3. Firestore → **TTL 정책**: 컬렉션 그룹 `nm_deleted`, 필드 `expireAt` (삭제 표시 30일 뒤 자동 삭제)
4. 브랜치 `nyangmeong-account-deletion`을 `main`에 합치기 → 게임·삭제 페이지·개인정보처리방침이 배포됨
5. Play Console → 앱 콘텐츠 → **데이터 보안**: 계정 삭제 URL = `https://kdjoon6280.github.io/nyangmeong/delete-account.html`, 개인정보처리방침 URL = `https://kdjoon6280.github.io/nyangmeong/privacy.html`

## 삭제 동작 요약
- 게임: 프로필 → ⚙ 설정·계정 관리 → 계정 삭제 → 안내(취소/다음) → 최종 확인 체크 → **구글 재인증** → 서버 함수 호출
- 서버 함수: 로그인 토큰의 UID만 사용 · 구글 로그인 + 5분 안 재인증만 허용 · 삭제 표시(`nm_deleted/{uid}`, 2시간 쓰기 잠금) → 저장(`data/users/{uid}/nyangmeong`) → `nm_ranks`·`nm_decks`·`nm_duo` → `nm_mail/{uid}`(받은 우편 전부) → 로그인 계정
- 로그인 계정: 같은 UID로 **대기업총무팀 기록(saves·players·data/users 다른 문서)** 이 있으면 지우지 않고 냥멍 기록만 삭제 (`authKept:true`). 없으면 토큰 무효화 + Auth 계정 삭제
- 각 단계는 '이미 없으면 통과'라 실패해도 같은 요청으로 이어서 끝남. 완료 응답을 받은 뒤에만 기기 기록·로그인·캐시 삭제
- 남는 것: 다른 사람에게 보낸 우편(받은 사람 우편함, 닉네임 포함), 삭제 표시(UID·시각, 30일)
- 게스트: 계정 삭제 없음, '이 기기 기록 초기화'만 (게임 저장 키 하나만 지움)

## 알아둘 점
- 대기업총무팀의 계정 삭제(djgs `src/6i_del.js`)는 `data/users/{uid}` 아래를 모두 지워서 **냥멍 저장도 같이 지워요** (랭킹·우편 등 nm_*는 남음). 두 게임 삭제 범위를 맞추려면 그쪽도 손봐야 해요(이번 작업 범위 밖, 수정 안 함)
- 현재 결제·광고는 테스트 모드라 법정 보관 대상 결제 기록이 없음. 실제 결제 시작 전에 결제 기록 보관(5년) 방식을 정해야 함
