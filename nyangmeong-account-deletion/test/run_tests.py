# 냥멍 히어로즈 계정 삭제 — 테스트 환경 검증 (운영 Firebase 미사용, 가짜 백엔드 + 실제 서버 함수 코드)
import json, time, urllib.request, http.server, threading, functools, os, sys
from playwright.sync_api import sync_playwright
ROOT='/home/claude/accdel'; SITE='/tmp/site'
src=open(f'{ROOT}/index.html').read()
assert "relMigrate();initDB();verCheck();" in src
open(f'{SITE}/index.html','w').write(src.replace("relMigrate();initDB();verCheck();","window.T_={LB,SV:()=>SV,FB,scr:v=>{SCR=v},acctOn};relMigrate();initDB();verCheck();"))
for f in ['delete-account.html','privacy.html']: open(f'{SITE}/{f}','w').write(open(f'{ROOT}/web/{f}').read())
import subprocess;open(f'{SITE}/djgs-delete.html','w').write(subprocess.run(['git','-C','/home/claude/kdjoon6280/djgs','show','separate-nyangmeong:delete.html'],capture_output=True,text=True,check=True).stdout)  # 대기업총무팀 웹 삭제 페이지(분리 수정본)
FAKE=open(f'{ROOT}/test/fakeSdk.js').read()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8088),functools.partial(Q,directory=SITE));threading.Thread(target=srv.serve_forever,daemon=True).start()
def api(u,b): r=urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:9199'+u,data=json.dumps(b).encode(),method='POST'));return json.loads(r.read())
def docs(): return api('/ctl',{'cmd':'dump'})['docs']
def keys(): return sorted(docs().keys())
def users(): return api('/ctl',{'cmd':'dump'})['users']
R=[]
def check(name,cond,detail=''):
    R.append((name,bool(cond),detail));print(('PASS ' if cond else 'FAIL ')+name+(' — '+str(detail) if detail and not cond else ''))
def route(ctx):
    def h(r):
        u=r.request.url
        if 'firebasejs' in u: return r.fulfill(status=200,content_type='application/javascript',body=FAKE if 'app-compat' in u else '/*stub*/')
        if 'fonts.g' in u: return r.fulfill(status=200,body='')
        return r.continue_()
    ctx.route('**/*',h)
def game(b,email):
    ctx=b.new_context(viewport={'width':540,'height':960});route(ctx);pg=ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(f"window.__FAKE_ACCOUNT={json.dumps(email)};")
    pg.goto('http://127.0.0.1:8088/index.html');pg.wait_for_timeout(800)
    pg.evaluate("fbLogin()");pg.wait_for_timeout(900)
    return ctx,pg,errs
def ev(pg,js): return pg.evaluate(js)
def open_acct(pg,st='menu'): ev(pg,f"T_.scr('lobby');T_.LB.modal={{t:'acct',st:'{st}'}}");pg.wait_for_timeout(250)
def uid_of(email): return api('/login',{'email':email})['uid']
api('/ctl',{'cmd':'reset'})
with sync_playwright() as p:
    b=p.chromium.launch()
    # ── 준비: 3명 (alice: 삭제 대상, bob: 다른 사용자, carol: 대기업총무팀 기록도 있는 사용자)
    ca,pa,ea=game(b,'alice@test.com');A=ev(pa,"T_.FB.user.uid")
    ev(pa,"(()=>{const s=T_.SV();s.candy=9999;s.name='앨리스';save();cloudPush();})()");pa.wait_for_timeout(600)
    B=uid_of('bob@test.com');C=uid_of('carol@test.com')
    seed={f'nm_ranks/{A}':{'nick':'앨리스','rank':50},f'nm_decks/{A}':{'u':'x'},f'nm_duo/{A}':{'w':3},f'nm_mail/{A}/in/m1':{'from':B,'text':'hi'},f'nm_mail/{B}/in/m2':{'from':A,'fn':'앨리스','to':B,'text':'gift'},
          f'data/users/{B}/nyangmeong':{'j':'{"candy":777}','at':1},f'data/users/{A}/nyangmeong':{'j':'{"candy":1}','at':1},f'nm_ranks/{B}':{'rank':9},f'nm_decks/{B}':{'u':'y'},
          f'nm_saves/{C}':{'j':'{"candy":555}','at':1},f'nm_ranks/{C}':{'rank':1},f'saves/{C}':{'j':'djgs'},f'data/users/{C}/djgs':{'x':1}}
    api('/ctl',{'cmd':'seed','docs':seed})
    d=docs();check('준비: alice 서버 저장이 냥멍 전용 위치(nm_saves)에 생김',f'nm_saves/{A}' in d and '"candy":9999' in d[f'nm_saves/{A}']['j'])
    # 1) 취소하면 아무것도 안 지워짐 (안내 화면 취소 / 재인증 창 취소 / 다른 구글 계정 선택)
    before=keys()
    open_acct(pa,'info');pa.screenshot(path='/tmp/ad_info.png');pa.mouse.click(150,640);pa.wait_for_timeout(200)
    check('취소(안내 화면) → 메뉴로, 데이터 그대로',ev(pa,"T_.LB.modal.st")=='menu' and keys()==before)
    open_acct(pa,'confirm');pa.mouse.click(270,350);pa.wait_for_timeout(150);ev(pa,"window.__FAKE_REAUTH_CANCEL=true");pa.mouse.click(270,482);pa.wait_for_timeout(600)
    check('취소(구글 재인증 창 닫음) → 데이터 그대로',keys()==before and ev(pa,"T_.LB.modal.st")=='confirm',ev(pa,"T_.LB.modal.err"))
    ev(pa,"window.__FAKE_REAUTH_CANCEL=false;window.__FAKE_REAUTH='bob@test.com'");pa.mouse.click(270,482);pa.wait_for_timeout(600)
    check('다른 구글 계정으로 재인증 → 거부, 데이터 그대로',keys()==before and '다른 구글 계정' in ev(pa,"T_.LB.modal.err||''"))
    ev(pa,"window.__FAKE_REAUTH=null")
    # 2) 두 번째 기기 (alice) — 삭제 전 로그인 상태 유지
    c2,p2,e2=game(b,'alice@test.com');ev(p2,"(()=>{const s=T_.SV();s.candy=8888;save();})()");p2.wait_for_timeout(300)
    # 3) 중간 실패 → 재시도
    api('/ctl',{'cmd':'fail','prefix':f'nm_decks/{A}','times':1})
    open_acct(pa,'confirm');pa.mouse.click(270,350);pa.wait_for_timeout(150);pa.screenshot(path='/tmp/ad_confirm.png');pa.mouse.click(270,482);pa.wait_for_timeout(1200)
    st=ev(pa,"T_.LB.modal.st");d=docs();pa.screenshot(path='/tmp/ad_fail.png')
    check('중간 실패 → 실패 화면 + 재시도 버튼',st=='fail',st)
    check('중간 실패: 일부만 지워짐(저장·랭킹 삭제, 덱 남음)',f'nm_saves/{A}' not in d and f'data/users/{A}/nyangmeong' not in d and f'nm_ranks/{A}' not in d and f'nm_decks/{A}' in d)
    check('중간 실패: 이 기기 기록·로그인은 그대로',ev(pa,"!!localStorage.getItem('nyangmeong_autochess_v1')&&!!T_.FB.user"))
    check('중간 실패 동안 옛 기기 재업로드 차단',(lambda r:r)(ev(p2,"T_.FB.fs.collection('nm_saves').doc(T_.FB.user.uid).set({j:'{}',at:1}).then(()=>'ok').catch(e=>e.code)"))=='permission-denied')
    pa.mouse.click(270,377);pa.wait_for_timeout(1200)
    st=ev(pa,"T_.LB.modal.st");d=docs();pa.screenshot(path='/tmp/ad_done.png')
    check('재시도 → 완료',st=='done',st)
    left=[k for k in d if A in k and not k.startswith('nm_deleted/')]
    check('alice 서버 데이터 전부 삭제(저장·랭킹·덱·듀오·우편함)',left==[],left)
    check('alice 로그인(Auth) 계정 삭제',A not in users())
    check('삭제 표시(nm_deleted)는 UID·시각만',set(d.get(f'nm_deleted/{A}',{}).keys())<={'state','startAt','tries','lockUntil','delAt','expireAt','step','doneAt','authDeleted','authKept'},d.get(f'nm_deleted/{A}'))
    check('이 기기 기록·로그인 정보 삭제',ev(pa,"!localStorage.getItem('nyangmeong_autochess_v1')&&!localStorage.getItem('fakeAuthUser')"))
    # 4) 다른 계정 무영향
    check('bob 데이터 그대로 (저장·랭킹·덱·받은 우편)',all(k in d for k in [f'data/users/{B}/nyangmeong',f'nm_ranks/{B}',f'nm_decks/{B}',f'nm_mail/{B}/in/m2']) and B in users())
    check('carol 데이터 그대로',f'nm_saves/{C}' in d and f'saves/{C}' in d)
    # 5) 되살아나지 않음: 옛 기기(2번)가 저장 시도 → 차단, 다시 로그인하면 새 계정 + 옛 기록 미사용
    r=ev(p2,"T_.FB.fs.collection('nm_saves').doc(T_.FB.user.uid).set({j:'{\"candy\":8888}',at:Date.now()}).then(()=>'ok').catch(e=>e.code)")
    check('삭제 후 옛 기기 업로드 차단(2시간 잠금)',r=='permission-denied',r)
    api('/ctl',{'cmd':'unlock'})
    ev(p2,"T_.FB.auth.signOut()");p2.wait_for_timeout(300);ev(p2,"fbLogin()");p2.wait_for_timeout(1200)
    A2=ev(p2,"T_.FB.user.uid");d=docs();sv=json.loads(d.get(f'nm_saves/{A2}',{}).get('j','{}'))
    check('재가입 시 새 UID',A2!=A,A2)
    check('옛 기기에 남은 기록(8888)이 새 계정으로 되살아나지 않음',sv.get('candy')!=8888 and ev(p2,"T_.SV().candy")!=8888,(sv.get('candy'),ev(p2,"T_.SV().candy")))
    check('옛 UID 데이터 재생성 없음',not any(A in k for k in d if not k.startswith('nm_deleted/')))
    # 6) 대기업총무팀 기록이 있으면 로그인 계정 유지 (carol, 웹 삭제 페이지로)
    c4,p4,e4=game(b,'carol@test.com');ev(p4,"(()=>{const s=T_.SV();s.candy=6666;save();})()");p4.wait_for_timeout(300);ev(p4,"T_.FB.deleting=true")
    cw=b.new_context(viewport={'width':420,'height':900});route(cw);pw=cw.new_page();ew=[];pw.on('pageerror',lambda e:ew.append(str(e)))
    pw.add_init_script("window.__FAKE_ACCOUNT='carol@test.com'");pw.goto('http://127.0.0.1:8088/delete-account.html');pw.wait_for_timeout(600)
    pw.click('#login');pw.wait_for_timeout(500);pw.click('#cancel');pw.wait_for_timeout(300)
    check('웹: 취소 → 데이터 그대로',f'nm_saves/{C}' in docs())
    pw.click('#login');pw.wait_for_timeout(500);pw.screenshot(path='/tmp/web_confirm.png',full_page=True)
    check('웹: 체크 전에는 삭제 버튼 비활성',pw.is_disabled('#go'))
    pw.check('#ck');pw.click('#go');pw.wait_for_timeout(1200);pw.screenshot(path='/tmp/web_done.png',full_page=True)
    d=docs()
    check('웹: carol 냥멍 기록 삭제',not any(k in d for k in [f'nm_saves/{C}',f'nm_ranks/{C}']))
    check('웹: 대기업총무팀 기록(saves·data/users/djgs) 보존 + 로그인 계정 유지',f'saves/{C}' in d and f'data/users/{C}/djgs' in d and C in users() and d[f'nm_deleted/{C}'].get('authKept') is True)
    check('웹: 완료 문구 표시',pw.is_visible('#s3') and '로그인 계정은 남겨' in pw.inner_text('#done'))
    api('/ctl',{'cmd':'unlock'});ev(p4,"T_.FB.deleting=false");p4.reload();p4.wait_for_timeout(1500)
    d=docs();svc=json.loads(d.get(f'nm_saves/{C}',{}).get('j','{}'))
    check('로그인 유지된 계정(carol): 옛 기기 기록(6666)이 다시 올라오지 않고 새로 시작',ev(p4,"T_.SV().candy")!=6666 and svc.get('candy')!=6666,(ev(p4,"T_.SV().candy"),svc.get('candy'),d.get(f'nm_deleted/{C}'),ev(p4,"[T_.SV().sAt,T_.SV().own]")))
    # 7) 웹: 오래된 로그인(재인증 5분 초과) → 서버 거절, 데이터 그대로
    api('/ctl',{'cmd':'age','sec':600})
    pw2=cw.new_page();pw2.add_init_script("window.__FAKE_ACCOUNT='bob@test.com'");pw2.goto('http://127.0.0.1:8088/delete-account.html');pw2.wait_for_timeout(500)
    pw2.click('#login');pw2.wait_for_timeout(500);pw2.check('#ck');pw2.click('#go');pw2.wait_for_timeout(800)
    check('오래된 로그인 → 서버 거절, bob 데이터 그대로',f'data/users/{B}/nyangmeong' in docs() and '시간이 지났' in pw2.inner_text('main'))
    api('/ctl',{'cmd':'age','sec':0})
    # 8) 게스트: 계정 삭제 메뉴 없음, 기기 초기화만
    cg=b.new_context(viewport={'width':540,'height':960});route(cg);pgg=cg.new_page();pgg.goto('http://127.0.0.1:8088/index.html');pgg.wait_for_timeout(800)
    ev(pgg,"(()=>{const s=T_.SV();s.candy=4321;save();localStorage.setItem('other_game_key','keep');})()");open_acct(pgg,'menu');pgg.screenshot(path='/tmp/ad_guest.png')
    check('게스트: 계정 삭제 버튼 없음',ev(pgg,"!T_.acctOn()"))
    pgg.mouse.click(270,415);pgg.wait_for_timeout(150);pgg.mouse.click(270,409);pgg.wait_for_timeout(150);pgg.mouse.click(270,409);pgg.wait_for_timeout(1200)
    check('게스트: 이 기기 기록만 초기화(다른 저장 키 유지)',ev(pgg,"T_.SV().candy")!=4321 and ev(pgg,"localStorage.getItem('other_game_key')")=='keep')
    # 메뉴 화면 캡처 (로그인 사용자) + 예전 위치 저장 → 냥멍 전용 위치로 자동 이동 (bob)
    c3,p3,_=game(b,'bob@test.com');p3.wait_for_timeout(800);open_acct(p3,'menu');p3.screenshot(path='/tmp/ad_menu.png')
    d=docs();svb=json.loads(d.get(f'nm_saves/{B}',{}).get('j','{}'))
    check('분리: 예전 위치(data/users/…/nyangmeong) 기록이 nm_saves로 옮겨지고 예전 위치는 지워짐(기록 유지)',svb.get('candy')==777 and ev(p3,"T_.SV().candy")==777 and f'data/users/{B}/nyangmeong' not in d,(svb.get('candy'),ev(p3,"T_.SV().candy"),f'data/users/{B}/nyangmeong' in d))
    r=ev(p3,"T_.FB.fs.collection('data').doc('users').collection(T_.FB.user.uid).doc('nyangmeong').set({j:'{}',at:1}).then(()=>'ok').catch(e=>e.code)")
    check('분리: 냥멍은 대기업총무팀 영역(data/users)에 더 이상 쓸 수 없음',r=='permission-denied',r)
    cb2,pb2,eb2=game(b,'bob@test.com');pb2.wait_for_timeout(900);ev(pb2,"(()=>{const s=T_.SV();s.candy=5000;save();cloudPush();})()");pb2.wait_for_timeout(700)
    p3.reload();p3.wait_for_timeout(1500);d=docs()
    check('여러 기기: 다른 기기에서 진행한 기록(5000)을 옛 기기가 덮어쓰지 않고 받아옴',ev(p3,"T_.SV().candy")==5000 and '"candy":5000' in d[f'nm_saves/{B}']['j'],(ev(p3,"T_.SV().candy"),d[f'nm_saves/{B}']['j'][:40]))
    p3.reload();p3.wait_for_timeout(1200)
    check('여러 기기: 같은 기기 새로고침은 그대로 유지',ev(p3,"T_.SV().candy")==5000)
    # 9) 반대 방향: 대기업총무팀에서 계정을 지워도 냥멍 히어로즈 기록은 남음 (대기업총무팀 웹 삭제 페이지)
    D=uid_of('dave@test.com');E=uid_of('erin@test.com')
    api('/ctl',{'cmd':'seed','docs':{f'saves/{D}':{'j':'djgs'},f'players/{D}':{'name':'데이브'},f'friends/{D}':{'l':[]},f'mail/{D}/in/x1':{'t':'hi'},f'data/users/{D}/m_wel':{'got':True},
        f'nm_saves/{D}':{'j':'{"candy":4242}','at':1},f'nm_ranks/{D}':{'rank':3},f'nm_decks/{D}':{'u':'z'},f'nm_mail/{D}/in/q':{'from':B,'text':'yo'},
        f'saves/{E}':{'j':'djgs'},f'players/{E}':{'name':'에린'},f'data/users/{E}/nyangmeong':{'j':'{"candy":31}','at':1},
        f'saves/{B}':{'j':'bob-djgs'}}})
    E2=uid_of('erin2@test.com');api('/ctl',{'cmd':'seed','docs':{f'saves/{E2}':{'j':'djgs'}}})
    def djgs_del(email):
        pg=cw.new_page();er=[];pg.on('pageerror',lambda e:er.append(str(e)));pg.add_init_script(f"window.__FAKE_ACCOUNT={json.dumps(email)}");pg.goto('http://127.0.0.1:8088/djgs-delete.html');pg.wait_for_timeout(500)
        pg.click('#login');pg.wait_for_timeout(500);pg.check('#ck');pg.click('#go');pg.wait_for_timeout(1200);return pg,er
    pd,ed=djgs_del('dave@test.com');d=docs();pd.screenshot(path='/tmp/djgs_done.png',full_page=True)
    check('대기업총무팀 삭제: 대기업총무팀 기록(saves·players·friends·우편·data/users)은 삭제',not any(k in d for k in [f'saves/{D}',f'players/{D}',f'friends/{D}',f'mail/{D}/in/x1',f'data/users/{D}/m_wel']))
    check('대기업총무팀 삭제: 냥멍 히어로즈 기록(저장·랭킹·덱·우편) 그대로',all(k in d for k in [f'nm_saves/{D}',f'nm_ranks/{D}',f'nm_decks/{D}',f'nm_mail/{D}/in/q']) and '4242' in d[f'nm_saves/{D}']['j'])
    check('대기업총무팀 삭제: 냥멍 기록이 있으면 로그인 계정 유지 + 안내 문구',D in users() and pd.is_visible('#kept'))
    pe,ee=djgs_del('erin@test.com');d=docs()
    check('대기업총무팀 삭제: 아직 옮기지 않은 예전 냥멍 저장도 그대로 + 로그인 유지',f'data/users/{E}/nyangmeong' in d and f'saves/{E}' not in d and E in users())
    pe2,ee2=djgs_del('erin2@test.com');d=docs()
    check('대기업총무팀 삭제: 냥멍 기록이 없으면 로그인 계정까지 삭제(기존과 같음)',f'saves/{E2}' not in d and E2 not in users())
    check('대기업총무팀 삭제: 다른 사람(bob) 기록 그대로',f'saves/{B}' in d and f'nm_saves/{B}' in d)
    check('대기업총무팀 삭제 페이지 오류 없음',not ed and not ee and not ee2,(ed,ee,ee2))
    check('오류 없음(게임·웹)',not ea and not e2 and not ew,(ea,e2,ew))
    b.close()
print('\n결과: %d/%d 통과'%(sum(1 for r in R if r[1]),len(R)))
json.dump([{'name':n,'pass':ok} for n,ok,_ in R],open('/home/claude/accdel/test/results.json','w'),ensure_ascii=False,indent=1)
srv.shutdown()
