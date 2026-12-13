// 냥멍 오토체스 서비스 워커: 먼저 서버에서 새 파일을 받고, 안 되면 저장본으로 실행 → 업데이트가 바로 반영된다
const C='nyangmeong-12131210';
const CORE=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('nyangmeong-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url),same=u.origin===location.origin;
  if(same&&!u.pathname.includes('/nyangmeong/'))return;
  if(!same&&!/fonts\.(googleapis|gstatic)\.com/.test(r.url))return;
  e.respondWith((same?fetch(r.url,{cache:'no-cache',credentials:'same-origin'}):fetch(r)).then(res=>{if(res.ok&&!u.pathname.endsWith('version.txt')){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html'))))});
