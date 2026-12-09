const CACHE='resell-radar-v4';
const FEED='rr-deals';
const FILES=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!==FEED).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});

const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
async function readFeed(){const c=await caches.open(FEED);const r=await c.match('./__deals__');return r?await r.json():[]}
async function writeFeed(list){const c=await caches.open(FEED);await c.put('./__deals__',json(list))}

self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(url.origin!==location.origin)return;
  if(url.pathname.endsWith('/__deals__')){
    if(e.request.method==='DELETE'){e.respondWith(writeFeed([]).then(()=>json([])));return}
    e.respondWith(readFeed().then(json).catch(()=>json([])));return;
  }
  if(e.request.method!=='GET')return;
  if(url.pathname.endsWith('/deals.json')){e.respondWith(fetch(e.request).catch(()=>json([],404)));return}
  e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return r}).catch(()=>caches.match(e.request).then(m=>m||caches.match('./'))));
});

self.addEventListener('push',e=>{
  let d={};try{d=e.data?e.data.json():{}}catch(x){}
  e.waitUntil((async()=>{
    if(d.deal&&d.deal.id!=null){
      const list=await readFeed().catch(()=>[]);
      const id=String(d.deal.id);
      const next=[{...d.deal,id,ts:d.deal.ts||Date.now()},...list.filter(x=>String(x.id)!==id)].slice(0,60);
      await writeFeed(next);
      const cl=await self.clients.matchAll({type:'window',includeUncontrolled:true});
      cl.forEach(c=>c.postMessage({type:'feed'}));
    }
    await self.registration.showNotification(d.title||'Neuer Deal',{
      body:d.body||'',tag:d.deal?String(d.deal.id):undefined,icon:'icons/icon-192.png',data:{id:d.deal?String(d.deal.id):null}
    });
  })());
});

self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const id=e.notification.data&&e.notification.data.id;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list){if('focus' in c){c.postMessage({type:'open',id});return c.focus()}}
    return self.clients.openWindow('./'+(id?'#deal-'+id:''));
  }));
});
