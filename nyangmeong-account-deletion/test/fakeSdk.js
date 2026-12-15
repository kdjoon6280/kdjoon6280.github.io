// 테스트용 가짜 Firebase compat SDK (app·auth·firestore·functions). 실제 SDK 주소 요청을 이 파일로 바꿔치기한다.
(function(){if(window.firebase)return;const API='http://127.0.0.1:9199';const post=(u,b)=>fetch(API+u,{method:'POST',body:JSON.stringify(b)}).then(r=>r.json().then(j=>({s:r.status,j})));
 const LS='fakeAuthUser';let cur=null;try{cur=JSON.parse(localStorage.getItem(LS)||'null');}catch(_){}const subs=[];
 const mkUser=(o)=>o&&({uid:o.uid,email:o.email,isAnonymous:false,
   async reauthenticateWithPopup(){const acc=window.__FAKE_REAUTH||o.email;if(window.__FAKE_REAUTH_CANCEL){const e=new Error('closed');e.code='auth/popup-closed-by-user';throw e;}const r=await post('/login',{email:acc});if(r.j.uid!==o.uid){const e=new Error('mismatch');e.code='auth/user-mismatch';throw e;}cur=r.j;localStorage.setItem(LS,JSON.stringify(cur));return {user:mkUser(cur)};},
   async delete(){await post('/authdel',{token:o.token});if(cur&&cur.uid===o.uid){cur=null;localStorage.removeItem(LS);fire();}},
   async reauthenticateWithRedirect(){throw Object.assign(new Error('x'),{code:'auth/operation-not-supported-in-this-environment'});}});
 const fire=()=>subs.forEach(f=>f(mkUser(cur)));
 const Auth={setPersistence:async()=>{},getRedirectResult:async()=>null,onAuthStateChanged(f){subs.push(f);setTimeout(()=>f(mkUser(cur)),30);},
   async signInWithPopup(){const r=await post('/login',{email:window.__FAKE_ACCOUNT});cur=r.j;localStorage.setItem(LS,JSON.stringify(cur));fire();return {user:mkUser(cur)};},
   async signInWithRedirect(){return this.signInWithPopup();},async signOut(){cur=null;localStorage.removeItem(LS);fire();},get currentUser(){return mkUser(cur);}};
 const ref=(p)=>({id:p.split('/').pop(),path:p,
   async get(){const r=await post('/fs',{op:'get',path:p,token:cur&&cur.token});if(r.s!==200)throw Object.assign(new Error('denied'),{code:'permission-denied'});return {exists:r.j.exists,id:p.split('/').pop(),data:()=>r.j.data};},
   async set(d,o){const r=await post('/fs',{op:'set',path:p,data:d,merge:!!(o&&o.merge),token:cur&&cur.token});if(r.s!==200)throw Object.assign(new Error('denied'),{code:'permission-denied'});},
   async delete(){const r=await post('/fs',{op:'delete',path:p,token:cur&&cur.token});if(r.s!==200)throw Object.assign(new Error('denied'),{code:'permission-denied'});},
   collection:(c)=>col(p+'/'+c)});
 const col=(p)=>({doc:(id)=>ref(p+'/'+id),async get(){const r=await post('/fs',{op:'list',path:p,token:cur&&cur.token});if(r.s!==200)throw Object.assign(new Error('denied'),{code:'permission-denied'});return {docs:r.j.docs.map(d=>({id:d.id,ref:ref(p+'/'+d.id),data:()=>d.data}))};}});
 const FS={collection:col,doc:ref};
 const app={functions:()=>({httpsCallable:(name)=>async(data)=>{const r=await post('/fn/'+name,{data,token:cur&&cur.token});if(r.j.error){const e=new Error(r.j.error.message);e.code='functions/'+r.j.error.code;throw e;}return {data:r.j.result};}})};
 function GoogleAuthProvider(){this.setCustomParameters=()=>{};}
 const auth=()=>Auth;auth.Auth={Persistence:{LOCAL:'local',SESSION:'session'}};auth.GoogleAuthProvider=GoogleAuthProvider;
 window.firebase={apps:[],initializeApp(){this.apps.push(app);return app;},app:()=>app,auth,firestore:()=>FS};})();
