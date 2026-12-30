// Üretilen blogu ve Günlük’ü gerçek tarayıcıda açar: sayfalar, harita, diller ve Yasin AI.
// Kullanım: node kontrol/sayfa.mjs (önce python3 cloud/build.py --pages ve python3 cloud/build.py). Chrome başka yerdeyse CHROME değişkenini ver.
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync,mkdtempSync,readdirSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {extname,join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const site=fileURLToPath(new URL('../cloud/pages-dist/',import.meta.url));
const journal=fileURLToPath(new URL('../cloud/public/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.xml':'application/xml'};
let down=false; // Açıkken sunucu yanıt vermeden bağlantıyı keser: internetsiz deneme.
const server=createServer((req,res)=>{
  if(down)return req.socket.destroy();
  const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname));
  // Günlük ayrı adreste yayınlanır; burada /_gunluk/ altında, oturum açmamış ziyaretçi olarak denenir.
  if(path.startsWith('/api/')){res.writeHead(401,{'Content-Type':'application/json'});return res.end('{"error":"Oturum değişti. Tekrar giriş yap."}')}
  const own=path.startsWith('/_gunluk/'), root=own?journal:site, file=join(root,path==='/'?'index.html':own?path.slice(9):path);
  if(path==='/favicon.ico'){res.writeHead(204);return res.end()}
  if(!file.startsWith(root)||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});
  res.end(readFileSync(file));
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port+'/';

const chrome=[process.env.CHROME,'/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(path=>path&&existsSync(path));
if(!chrome)throw Error('Chrome bulunamadı');
const profile=mkdtempSync(join(tmpdir(),'kontrol-'));
const browser=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const wait=ms=>new Promise(done=>setTimeout(done,ms));
const errors=[];
const finish=async()=>{
  const closed=new Promise(done=>browser.once('exit',done));
  browser.kill();await Promise.race([closed,wait(5000)]);
  server.closeAllConnections();server.close();
  try{rmSync(profile,{recursive:true,force:true,maxRetries:5})}catch{}
};
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;!existsSync(portFile);i++){if(i>150)throw Error('Chrome açılmadı');await wait(200)}
  await wait(200);
  const debug='http://127.0.0.1:'+readFileSync(portFile,'utf8').split('\n')[0];
  let target;
  for(let i=0;!target;i++){if(i>50)throw Error('Chrome sekmesi yok');target=(await (await fetch(debug+'/json')).json()).find(t=>t.type==='page');if(!target)await wait(200)}
  const socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done,fail)=>{socket.onopen=done;socket.onerror=fail});
  let id=0,where='';
  const pending=new Map();
  const send=(method,params={})=>new Promise((done,fail)=>{
    const key=++id,timer=setTimeout(()=>fail(Error(method+' yanıt vermedi')),30000);
    pending.set(key,value=>{clearTimeout(timer);done(value)});
    socket.send(JSON.stringify({id:key,method,params}));
  });
  socket.onmessage=({data})=>{
    const {id:key,result,method,params}=JSON.parse(data);
    if(key){pending.get(key)?.(result||{});pending.delete(key)}
    // Tema denemesinde iki gerçek adres, üretilen dosyalardan yanıtlanır; ağa çıkılmaz.
    const live=method==='Fetch.requestPaused'&&where==='tema'&&new URL(params.request.url);
    if(live&&/(^|\.)baranlarinyasin\.com$/.test(live.hostname)){
      const file=join(live.hostname.startsWith('gunluk.')?journal:site,live.pathname), found=existsSync(file)&&statSync(file).isFile();
      return send('Fetch.fulfillRequest',{requestId:params.requestId,responseCode:found?200:404,responseHeaders:[{name:'Content-Type',value:types[extname(file)]||'text/plain'}],body:found?readFileSync(file).toString('base64'):''}).catch(()=>{});
    }
    // Dış adresler (harita görüntüleri, Worker) kontrolü etkilemesin.
    if(method==='Fetch.requestPaused')send(params.request.url.startsWith(base)||params.request.url.startsWith('data:')?'Fetch.continueRequest':'Fetch.failRequest',{requestId:params.requestId,...(params.request.url.startsWith(base)?{}:{errorReason:'BlockedByClient'})}).catch(()=>{});
    if(method==='Runtime.exceptionThrown')errors.push(where+': '+(params.exceptionDetails.exception?.description||params.exceptionDetails.text).split('\n')[0]);
    if(method==='Network.responseReceived'&&params.response.status>=400&&!params.response.url.includes('/api/'))errors.push(where+': '+params.response.status+' '+params.response.url.replace(base,''));
  };
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
  await send('Fetch.enable',{patterns:[{urlPattern:'http*'}]});
  const run=async code=>{
    const out=await send('Runtime.evaluate',{expression:code,awaitPromise:true,returnByValue:true});
    if(out.exceptionDetails)throw Error(where+': '+(out.exceptionDetails.exception?.description||out.exceptionDetails.text));
    return out.result?.value;
  };
  const until=async(label,code)=>{
    for(let i=0;i<75;i++){if(await run(code).catch(()=>false))return true;await wait(200)}
    errors.push(where+': '+label);
  };
  const open=async(path,mobile=false)=>{
    where=path+(mobile?' (telefon)':'');
    await send('Emulation.setDeviceMetricsOverride',{width:mobile?375:1200,height:850,deviceScaleFactor:1,mobile});
    await send('Page.navigate',{url:'about:blank'});
    await send('Page.navigate',{url:base+path});
    await until('açılmadı',`location.href.startsWith('${base}')&&document.readyState==='complete'&&!!document.querySelector('main h1')`);
  };
  const guides=JSON.parse(readFileSync(join(site,'guides.json'),'utf8'));
  const planned=Object.values(guides).filter(g=>g.planned).length, visited=Object.keys(guides).length-planned;

  const post=readFileSync(join(site,'yazilar.html'),'utf8').match(/href="(yazi\/[^"]+)"/)?.[1];
  for(const path of ['index.html','yazilar.html','projeler.html','about.html','gizlilik.html',...(post?[post]:[])]){
    for(const mobile of [false,true]){
      await open(path,mobile);
      if(await run('document.documentElement.scrollWidth>innerWidth'))errors.push(where+': yatay taşma');
    }
  }
  await open('kesifler.html',true);
  await until('harita yüklenmedi',`document.querySelectorAll('#world .seen').length===${visited}&&document.querySelectorAll('#world .planned').length===${planned}`);
  await until('ülke kartları eksik',`document.querySelectorAll('#cards a').length===${visited}`);
  await run(`location.hash='planlar'`);
  await until('gezilecek ülkeler eksik',`document.querySelectorAll('#cards a').length===${planned}`);
  for(const path of ['rehber/italya.html','rehber/ermenistan.html']){
    await open(path,true);
    await until('şehir haritası açılmadı',`document.querySelectorAll('.atlas-list button').length>5&&document.querySelectorAll('.leaflet-marker-icon').length>5`);
    if(await run('document.documentElement.scrollWidth>innerWidth'))errors.push(where+': yatay taşma');
  }

  let linked=0;
  await open('rehber/yunanistan.html?sehir=Selanik',true);
  await until('seçilen şehir açılmadı',`document.querySelector('.city-about h3')?.textContent==='Selanik'&&document.querySelectorAll('#haritalar .atlas-list button').length>5`);

  await until('rotalar şehre göre süzülmedi',`document.querySelector('.route-scope')?.textContent.startsWith('Selanik çevresi')&&document.querySelectorAll('#rotalar .atlas-list button').length>0`);
  const listed=`(document.querySelector('#haritalar .atlas-actions a').href.match(/map_action=shortlist&place_ids=(.+)$/)?.[1].split(',').length??0)`;
  const allGuides=JSON.parse(readFileSync(join(site,'guides.json')));
  for(const file of readdirSync(join(site,'rehber')).filter(name=>name.endsWith('.html'))){
    const code=readFileSync(join(site,'rehber',file),'utf8').match(/id="guide"[^>]*data-code="([A-Z]{3})"/)?.[1];
    for(const {city,mid} of allGuides[code]?.maps||[])if(mid){
      await open('rehber/'+file+'?sehir='+encodeURIComponent(city));
      await until('harita düğmesi şehrin Google haritasını açmıyor',`document.querySelector('#haritalar .atlas-actions a').textContent==='${city} haritasını aç ↗'&&document.querySelector('#haritalar .atlas-actions a').href==='https://www.google.com/maps/d/viewer?mid=${mid}'`);
      await run(`document.querySelectorAll('#haritalar .atlas .map-picks button')[1].click()`);
      await until('kategori seçilince düğme şehrin haritasını açmıyor',`document.querySelector('#haritalar .atlas-actions a').href.endsWith('mid=${mid}')`);
      linked++;
    }
  }
  await open('rehber/hollanda.html?sehir=Amsterdam',true);
  await until('haritası olmayan şehrin düğmesi sitedeki büyük haritayı açmıyor',`document.querySelector('#haritalar .atlas-actions a').textContent==='Amsterdam haritasını aç ↗'&&document.querySelector('#haritalar .atlas-actions a').href.includes('mod=harita')`);
  await open('rehber/birlesik-krallik.html?sehir=Londra',true);
  await until('harita düğmesi Google Maps listesi açmıyor',listed+'>1&&'+listed+'<=20');
  await open('rehber/yunanistan.html?sehir=Selanik',true);
  const camp=city=>`document.querySelector('#kamp .route-scope')?.textContent.startsWith('${city} çevresi')&&document.querySelectorAll('#kamp .atlas-list button').length>0&&document.querySelectorAll('#kamp .leaflet-marker-icon').length>0`;
  await until('kamp alanları şehre göre süzülmedi',camp('Selanik'));
  await until('öneri alanı seçilen şehirde değil',`document.querySelector('#oneriler form h3')?.textContent==='Selanik için öneri yaz'&&!!document.querySelector('.quicklinks a[href="#oneriler"]')`);
  await until('kamp bağlantısı yok',`!!document.querySelector('.quicklinks a[href="#kamp"]')`);
  await run(`[...document.querySelectorAll('#haritalar>.map-picks button')].find(b=>b.textContent==='Atina').click()`);
  await until('şehir değişince rotalar değişmedi',`document.querySelector('.route-scope')?.textContent.startsWith('Atina çevresi')&&document.querySelectorAll('#rotalar path').length>1`);
  await until('şehir değişince kamp alanları değişmedi',camp('Atina'));

  // Şehir sayfaları: hazır metin, harita, öneriler ve ülke sayfasından gelen bağlantı.
  for(const file of readdirSync(join(site,'sehir')))for(const [lang,narrow] of [['',false],['',true],['en/',true],['de/',true]]){
    await open(lang+'sehir/'+file,narrow);
    await until('şehir sayfası eksik',`document.querySelectorAll('.city-stops li').length===6&&document.querySelectorAll('#haritalar .leaflet-marker-icon').length>5&&!!document.querySelector('.trip-open')?.checkVisibility()&&!!document.querySelector('#oneriler form')`);
    if(await run('document.documentElement.scrollWidth>innerWidth'))errors.push(where+': yatay taşma');
    if(await run(`location.search!==''||document.querySelector('h1').textContent===''`))errors.push(where+': harita adresi değiştirdi');
    // Açılırken okunan her dosya, internetsiz kayda girenler arasında olmalı.
    const missing=await run(`(()=>{const box=document.querySelector('#cevrimdisi'),root=new URL(document.querySelector('script[src*="kaydet.js"]').src),kept=new Set([...document.querySelectorAll('link[href],script[src],img[src],a[download]')].map(e=>e.src||e.href));for(const f of box.dataset.files.split(' '))kept.add(new URL(f,root).href);return !document.querySelector('.save-page')?'düğme yok':performance.getEntriesByType('resource').map(e=>e.name).filter(u=>u.startsWith(location.origin)&&!u.includes('/api/')&&!kept.has(u)).join(' ')})()`);
    if(missing)errors.push(where+': internetsiz kayıtta eksik: '+missing);
  }
  await open('rehber/italya.html?sehir=Roma',true);
  await until('ülke sayfasında şehir sayfası bağlantısı yok',`!!document.querySelector('.city-about a[href="../sehir/roma.html"]')`);

  // Otelden rota: arama yanıtı burada taklit edilir, dış servise gidilmez.
  const trip=`document.querySelectorAll('.trip-list li:not(.trip-home)').length`, click=(selector,text='')=>run(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(b=>b.textContent.startsWith(${JSON.stringify(text)})).click()`);
  const hotel=JSON.stringify({features:[{properties:{osm_key:'tourism',name:'Hotel Artemide',street:'Via Nazionale',housenumber:'22'},geometry:{coordinates:[12.4936,41.9008]}}]});
  const fake=async()=>{await run(`(()=>{const real=window.fetch;window.asked=[];window.fetch=(url,...rest)=>String(url).startsWith('https://photon.komoot.io/')?(window.asked.push(String(url)),Promise.resolve(new Response(${JSON.stringify(hotel)}))):real(url,...rest)})()`)};
  const find=async()=>{await click('.trip-open');await run(`(()=>{const i=document.querySelector('.trip input');i.value='Hotel Artemide';i.form.requestSubmit()})()`);await until('otel bulunamadı',`!!document.querySelector('.trip-found button')`);await click('.trip-found button')};
  for(const mobile of [false,true]){
    await open('rehber/italya.html?sehir=Roma',mobile);
    await until('otelden rota düğmesi yok',`!!document.querySelector('.trip-open')?.checkVisibility()`);
    await fake();await find();
    await until('ilk rota altı durak değil',trip+'===6');
    if(await run(`asked.length!==1||!asked[0].includes('q=Hotel+Artemide')`))errors.push(where+': otel araması beklenenden farklı istek attı');
    if(await run('document.documentElement.scrollWidth>innerWidth'))errors.push(where+': rota açıkken yatay taşma');
    await click('.trip .link','Değiştir');
    await run(`(()=>{const old=window.fetch;window.fetch=(url,...rest)=>{const q=String(url).startsWith('https://photon.komoot.io/')&&new URL(url).searchParams.get('q');return q==='Hotel Danieli'?Promise.resolve(new Response('{"features":[]}')):old(url,...rest)};const i=document.querySelector('.trip input');i.value='Hotel Danieli';i.form.requestSubmit()})()`);
    await until('“Hotel” sözcüğü olmadan yeniden aranmadı',`asked.at(-1).includes('q=Danieli&')&&asked.at(-1).includes('osm_tag=tourism:hotel')&&!!document.querySelector('.trip-found button')`);
    await click('.trip-found button');
    await until('otel değişince rota kurulmadı',trip+'===6');
    // Otel mesafesi yalnızca düğmeye basılınca sorulur; önce hata, sonra yanıt taklit edilir.
    await run(`(()=>{const old=window.fetch;window.walked=[];window.fetch=(url,...rest)=>{if(!String(url).startsWith('https://routing.openstreetmap.de/'))return old(url,...rest);walked.push(String(url));const n=String(url).split(';').length;return Promise.resolve(new Response(JSON.stringify(walked.length===1?{code:'TooBig'}:{code:'Ok',distances:[Array.from({length:n},(_,i)=>i*100)],sources:[{distance:5}],destinations:Array.from({length:n},()=>({distance:5}))})))}})()`);
    if(!await run(`document.querySelector('.trip-next .trip-sub').textContent.includes('~')&&document.querySelector('.trip-home .trip-sub').textContent.includes('~')`))errors.push(where+': tahmini otel mesafesi işaretlenmemiş');
    await click('.trip-exact button');
    await until('servis hatasında açıklama yok',`walked.length===1&&!document.querySelector('.trip-exact button').disabled&&document.querySelector('.trip-exact span').textContent.startsWith('Servis')`);
    await click('.trip-exact button');
    await until('otel mesafesi netleşmedi',`walked.length===2&&!document.querySelector('.trip-exact')&&!document.querySelector('.trip-next .trip-sub').textContent.includes('~')&&!document.querySelector('.trip-home .trip-sub').textContent.includes('~')&&`+trip+'===6');
    const next=await run(`document.querySelectorAll('.trip-name')[1].textContent`);
    await click('.trip-visit');
    await until('gezilen durak düşmedi',trip+`===5&&document.querySelector('.trip-next .trip-name').textContent===${JSON.stringify(next)}&&document.querySelector('.trip-next .trip-no').textContent==='2'&&document.querySelectorAll('.trip-done p').length===1`);
    await open('rehber/italya.html?sehir=Roma',mobile);
    await until('sayfa yenilenince rota kayboldu',trip+`===5&&!document.querySelector('.trip-exact')`);
    await click('.trip-done button');
    await until('geri alınan durak dönmedi',trip+'===6');
    await click('.trip-list .link','Çıkar');
    await until('çıkarılan durak duruyor',trip+'===5');
    await click('.trip-pick button','2');
    await until('iki güne bölünmedi',`document.querySelectorAll('.trip-days button').length===2`);
    await click('.trip-pick button','Yeme içme');
    await until('kategori eklenmedi',`[...document.querySelectorAll('.trip-days button')].reduce((n,b)=>n+ +b.textContent.split(' · ')[1],0)===11`);
    await click('.trip .link','Kapat');
    await until('rota kapanınca harita eski haline dönmedi',`document.querySelectorAll('#haritalar .atlas-list button').length===35&&document.querySelector('#haritalar .atlas-list').checkVisibility()&&document.querySelectorAll('#haritalar .leaflet-marker-icon').length===35`);
    await click('.trip-open','Rotama dön');
    await click('.trip-wipe');
    if(await run(`localStorage.getItem('yasinbaran-otel-rota')!=='{}'`))errors.push(where+': silinen rota tarayıcıda kaldı');
  }
  // İnternetsiz: Roma kaydedilir, sunucu susturulur, sayfa ve otel rotası kayıttan açılır, silinince iz kalmaz.
  for(const lang of ['','en/']){
    const saved=lang+'sehir/roma.html';
    await open(saved,true);
    await until('kaydetme düğmesi yok',`!!document.querySelector('#cevrimdisi .save-page')`);
    if(await run(`navigator.serviceWorker.getRegistrations().then(found=>found.length)`))errors.push(where+': düğmeye basılmadan çevrimdışı kayıt kuruldu');
    await fake();await find();
    await until('rota altı durak değil',trip+'===6');
    await click('#cevrimdisi button');
    await until('sayfa kaydedilmedi',`!!document.querySelector('#cevrimdisi .link')&&caches.has('gezi:/${saved}')`);
    await until('kayıt sayfaya bağlanmadı',`!!navigator.serviceWorker.controller`);
    if(await run('document.documentElement.scrollWidth>innerWidth'))errors.push(where+': yatay taşma');
    down=true;server.closeAllConnections();
    await send('Network.setCacheDisabled',{cacheDisabled:true});
    await open(saved+'?kaynak=deneme',true);
    where+=' (internetsiz)';
    await until('duraklar veya harita iğneleri gelmedi',`document.querySelectorAll('.city-stops li').length===6&&document.querySelectorAll('#haritalar .leaflet-marker-icon').length>5&&document.querySelector('figure img').naturalWidth>0&&getComputedStyle(document.querySelector('.city-stops')).listStyleType==='none'`);
    await until('otel rotası gelmedi',trip+`===6&&!/yüklenemedi|could not/i.test(document.querySelector('.trip-list small').textContent)`);
    await until('boş haritanın nedeni yazmıyor',`document.querySelector('.atlas-blank').textContent!==''`);
    const next=await run(`document.querySelectorAll('.trip-name')[1].textContent`);
    await click('.trip-visit');
    await until('gezilen durak düşmedi',trip+`===5&&document.querySelector('.trip-next .trip-name').textContent===${JSON.stringify(next)}`);
    await open(lang+'sehir/paris.html',true);
    where+=' (internetsiz)';
    if(!await run(`document.querySelectorAll('a').length===1&&document.querySelector('a').getAttribute('href')==='/${saved}'`))errors.push(where+': kayıtlı sayfaların listesi çıkmadı');
    down=false;
    await send('Network.setCacheDisabled',{cacheDisabled:false});
    await open(saved,true);
    await until('kayıtlı sayfada silme düğmesi yok',`!!document.querySelector('#cevrimdisi .link')`);
    await click('#cevrimdisi button');
    await until('kayıt silinmedi',`Promise.all([caches.keys(),navigator.serviceWorker.getRegistrations()]).then(([a,b])=>!a.length&&!b.length)`);
    await click('.trip-wipe');
  }
  // Durakları başka dosyadan gelen şehirler de internetsiz açılır, kayıtlılar listelenir.
  const others=['sehir/floransa.html','de/sehir/paris.html','sehir/perast.html'];
  for(const file of others){
    await open(file,true);
    await until('kaydetme düğmesi yok',`!!document.querySelector('.save-page')`);
    await click('.save-page');
    await until('sayfa kaydedilmedi',`!!document.querySelector('#cevrimdisi .link')`);
  }
  down=true;server.closeAllConnections();
  await send('Network.setCacheDisabled',{cacheDisabled:true});
  for(const file of others){
    await open(file,true);
    where+=' (internetsiz)';
    await until('duraklar veya harita iğneleri gelmedi',`document.querySelectorAll('.city-stops li').length===6&&document.querySelectorAll('#haritalar .leaflet-marker-icon').length>5&&document.querySelector('figure img').naturalWidth>0`);
  }
  await open('sehir/paris.html',true);
  if(await run(`document.querySelectorAll('a').length`)!==others.length)errors.push('internetsiz: kayıtlı sayfaların listesi eksik');
  down=false;
  await send('Network.setCacheDisabled',{cacheDisabled:false});
  await open('sehir/floransa.html',true);
  await run(`caches.keys().then(names=>Promise.all(names.map(name=>caches.delete(name)))).then(()=>navigator.serviceWorker.getRegistration()).then(found=>found?.unregister())`);
  // Her ülkenin ilk ve son şehrinde rota kurulur, --hepsi ile bütün şehirlerde. Otel şehrin ortasında sayılır.
  let trips=0;
  for(const file of readdirSync(join(site,'rehber')).filter(name=>name.endsWith('.html'))){
    const code=readFileSync(join(site,'rehber',file),'utf8').match(/id="guide"[^>]*data-code="([A-Z]{3})"/)?.[1];
    const all=(allGuides[code]?.maps||[]).map(map=>map.city), mine=process.argv.includes('--hepsi')?all:[...new Set([all[0],all.at(-1)])];
    if(!all.length)continue;
    await open('rehber/'+file,true);
    await run(`(()=>{const real=window.fetch;window.fetch=(url,...rest)=>{if(!String(url).startsWith('https://photon.komoot.io/'))return real(url,...rest);const q=new URL(url).searchParams;return Promise.resolve(new Response(JSON.stringify({features:[{properties:{osm_key:'tourism',name:'Otel'},geometry:{coordinates:[+q.get('lon'),+q.get('lat')]}}]})))}})()`);
    await until('şehir düğmeleri gelmedi',`document.querySelectorAll('#haritalar>.map-picks button').length===${all.length}`);
    for(const city of mine){
      await run(`[...document.querySelectorAll('#haritalar>.map-picks button')].find(b=>b.dataset.city===${JSON.stringify(city)}).click()`);
      await until(city+' için rota düğmesi yok',`document.querySelector('#haritalar .atlas strong')?.textContent.endsWith(${JSON.stringify(' · '+city)})&&!!document.querySelector('.trip-open')`);
      await find();
      await until(city+' rotasında durak eksik',`(n=>n>=3&&n===Math.min(6,document.querySelectorAll('#haritalar .atlas-list button').length)&&n===+document.querySelectorAll('.trip-pick')[1].children[1].textContent.split(' · ')[1])(${trip})`);
      if(await run('document.documentElement.scrollWidth>innerWidth'))errors.push(city+': rota açıkken yatay taşma');
      await click('.trip-wipe');
      trips++;
    }
  }
  console.log('Otelden rota kurulan şehir: '+trips);

  // Diğer diller: her sayfa kendi dilinde açılmalı, ekranda Türkçe metin kalmamalı.
  await open('index.html');
  if(await run(`document.querySelectorAll('.langs a').length`)!==6)errors.push(where+': altı dil bayrağı yok');
  if(!await run(`(()=>{const m=document.querySelector('.langs'),a=m.querySelector('a');const kapali=!a.checkVisibility();m.querySelector('summary').click();const r=m.querySelector('nav').getBoundingClientRect();const acik=a.checkVisibility()&&r.left>=0&&r.right<=innerWidth;document.body.click();return kapali&&acik&&!m.open})()`))errors.push(where+': dil menüsü açılıp kapanmıyor');
  const other={en:['Hello','Rome','What do you do for work?','more than ten years'],es:['Hola','Roma','¿A qué te dedicas?','más de diez años'],de:['Hallo','Rom','Was machst du beruflich?','über zehn Jahren'],pt:['Olá','Roma','O que fazes profissionalmente?','mais de dez anos'],it:['Ciao','Roma','Che lavoro fai?','oltre dieci anni']};
  const turkish=`(()=>{const seen=[];const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(walk.nextNode()){const e=walk.currentNode.parentElement;if(/[ğşıİ]/.test(walk.currentNode.data.replace(/Ondokuz.Mayıs|Yozgat/g,''))&&!e.closest('script,.atlas-list,.leaflet-container,figcaption,.langs')&&e.checkVisibility())seen.push(walk.currentNode.data.trim())}return seen.join(' | ')})()`;
  for(const [lang,[hello,rome,question,answer]] of Object.entries(other)){
    for(const path of ['index.html','kesifler.html','projeler.html','about.html','yazilar.html','yazi/neden-32-soru.html','gizlilik.html','rehber/italya.html','rehber/japonya.html','rehber/yunanistan.html']){
      for(const mobile of [false,true]){
        await open(lang+'/'+path,mobile);
        if(path.startsWith('rehber/'))await until('şehir haritası açılmadı',`document.querySelectorAll('#haritalar .atlas-list button').length>5`);
        if(path==='kesifler.html')await until('ülke kartları eksik',`document.querySelectorAll('#cards a').length===${visited}`);
        if(await run('document.documentElement.scrollWidth>innerWidth'))errors.push(where+': yatay taşma');
        if(await run(`document.documentElement.lang!=='${lang}'||document.querySelector('.langs [aria-current]')?.lang!=='${lang}'`))errors.push(where+': dil yanlış');
        const left=await run(turkish);
        if(left)errors.push(where+': Türkçe kalan metin '+left.slice(0,300));
      }
    }
    await open(lang+'/rehber/italya.html');
    await until('şehir adı çevrilmedi',`document.querySelector('.city-about h3')?.textContent==='${rome}'`);
    await fake();await click('.trip-open');
    let left=await run(turkish);
    if(left)errors.push(where+': otel sorusunda Türkçe kalan metin '+left.slice(0,300));
    await click('.trip .link');await find();
    await until('rota kurulmadı',trip+'===6');
    await click('.trip-visit');await click('.trip-pick button','2');
    left=await run(turkish.replace(',.atlas-list',''));
    if(left)errors.push(where+': rotada Türkçe kalan metin '+left.slice(0,300));
    await run(`localStorage.removeItem('yasinbaran-otel-rota')`);
    await open(lang+'/index.html');
    if(!await run(`document.querySelector('h1').innerText.startsWith('${hello}')`))errors.push(where+': karşılama çevrilmemiş');
    await run(`document.querySelector('#ask-form input').value=${JSON.stringify(question)};document.querySelector('#ask-form').requestSubmit()`);
    await until('Yasin AI bu dilde yanıtlamadı',`document.querySelector('#reply').innerText.includes('${answer}')`);
  }

  // Günlük: her dilde aynı değerleri kaydetmeli, hiçbir görünümde Türkçe metin kalmamalı.
  for(const lang of ['tr',...Object.keys(other)])for(const mobile of [false,true]){
    const folder='_gunluk/'+(lang==='tr'?'':lang+'/');
    await open(folder+'gizlilik.html',mobile);
    const problem=async view=>{
      if(await run('document.documentElement.scrollWidth>innerWidth'))errors.push(where+' '+view+': yatay taşma');
      const left=lang!=='tr'&&await run(turkish);
      if(left)errors.push(where+' '+view+': Türkçe kalan metin '+left.slice(0,300));
    };
    await problem('');
    await open(folder+'gunluk.html',mobile);
    await until('giriş formu açılmadı',`document.querySelector('#signin').checkVisibility()`);
    if(await run(`document.documentElement.lang!=='${lang}'||document.querySelector('.langs [aria-current]')?.lang!=='${lang}'`))errors.push(where+': dil yanlış');
    await run(`document.querySelectorAll('#question-list details').forEach(d=>d.open=true);document.querySelectorAll('.question-card').forEach(c=>c.querySelector('.answer-button').click());document.querySelector('[data-mode=register]').click()`);
    await problem('sorular');
    if(!await run(`(()=>{const day=Object.values(JSON.parse(localStorage.getItem('yasinbaran-awareness-entries-v1')))[0];return Object.keys(day).length===32&&day[1]==="22:00'den önce"&&day[6]==='EVET'&&day[10]==='HAYIR'})()`))errors.push(where+': yanıtlar ortak değerlerle kaydedilmedi');
    for(const view of ['weekly','stats']){await run(`document.querySelector('#${view}-tab').click()`);await problem(view)}
    await run('localStorage.clear()');
  }

  // Tema seçimi blog ile Günlük arasında ortak olmalı.
  where='tema';
  const blog='https://baranlarinyasin.com/', diary='https://gunluk.baranlarinyasin.com/';
  // Ziyaretçi sayacı blogda bir kez yüklenir, Günlük’te ve izlenmek istemeyen okurda hiç yüklenmez.
  const token=/counterToken = "([^"]*)"/.exec(readFileSync(site+'app.js','utf8'))[1];
  const counted=async(expected,step)=>{
    const found=await run(`document.querySelectorAll('script[data-cf-beacon]').length`);
    if(found!==(token&&expected?1:0))errors.push('sayaç: beklenmedik durum '+step);
  };
  const theme=async(address,expected,step)=>{
    await send('Page.navigate',{url:address});
    await until('tema: sayfa açılmadı '+address,`location.href===${JSON.stringify(address)}&&document.readyState==='complete'`);
    const dark=await run(`document.body.classList.contains('dark-theme')`);
    if(dark!==expected)errors.push('tema: '+step);
    await counted(address.startsWith(blog),address);
  };
  const press=()=>run(`document.querySelector('[data-theme-toggle]').click()`);
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
  await theme(diary+'gunluk.html',false,'ilk açılış açık değil');
  await run(`localStorage.setItem('yasinbaran-theme','light')`);
  await theme(blog+'index.html',false,'blog açık başlamadı');
  await run(`localStorage.setItem('yasinbaran-theme','dark')`);
  await theme(blog+'index.html',true,'blogdaki eski seçim korunmadı');
  await theme(diary+'gunluk.html',true,'blogdaki koyu tema Günlük’e geçmedi');
  await theme(diary+'de/gunluk.html',true,'koyu tema Almanca Günlük’e geçmedi');
  await press();
  await theme(blog+'en/index.html',false,'Günlük’teki açık tema bloga geçmedi');
  await press();
  await theme(diary+'gizlilik.html',true,'blogdaki ikinci seçim Günlük’e geçmedi');
  const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`Object.defineProperty(navigator,'globalPrivacyControl',{value:true})`});
  await send('Page.navigate',{url:blog+'about.html'});
  await until('sayaç: sayfa açılmadı',`location.href===${JSON.stringify(blog+'about.html')}&&document.readyState==='complete'`);
  await counted(false,'izlenmek istemeyen okurda');
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});

  // Soru, yanıtta geçmesi gereken metin, geçmemesi gereken metin.
  await open('index.html');
  const questions=JSON.parse(readFileSync(new URL('sorular.json',import.meta.url),'utf8'));
  for(const [question,expected,banned] of questions){
    where='Yasin AI “'+question+'”';
    await run(`(()=>{document.querySelector('#reply').replaceChildren();document.querySelector('#ask-form input').value=${JSON.stringify(question)};document.querySelector('#ask-form').requestSubmit()})()`);
    let text='';
    for(let i=0;i<50;i++){text=await run(`document.querySelector('#reply').innerText`);if(text&&!text.includes('konusunu belirliyor'))break;await wait(50)}
    if(process.argv.includes('--yaz'))console.log('S: '+question+'\nY: '+text.replace(/\s+/g,' ').slice(0,260)+'\n');
    if(!text.includes(expected))errors.push(where+' yanıtı beklenmedik: '+text.replace(/\s+/g,' ').slice(0,140));
    if(banned&&text.includes(banned))errors.push(where+' yanıtında olmamalı: '+banned);
  }
  console.log('Google haritasına bağlı şehir: '+linked);
  console.log('Yasin AI: '+questions.length+' soru soruldu');
  socket.close();
}catch(error){errors.push(error.message)}
await finish();
if(errors.length){console.error([...new Set(errors)].join('\n'));process.exit(1)}
console.log('Sayfalar tamam');
