// Günlük hesaplarını boş ve geçici bir yerel veritabanında dener. Canlı verilere dokunmaz.
// Kullanım: node kontrol/hesap.mjs (önce python3 cloud/build.py ve cloud klasöründe npm ci)
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cloud=fileURLToPath(new URL('../cloud/',import.meta.url));
const wrangler=cloud+'node_modules/.bin/wrangler';
const dir=mkdtempSync(join(tmpdir(),'hesap-'));
const config=join(dir,'wrangler.json');
const ownerPassword='yerel-sahip-parolasi';
writeFileSync(config,JSON.stringify({name:'deneme',main:cloud+'worker.mjs',compatibility_date:'2026-01-01',
  assets:{directory:cloud+'public',binding:'ASSETS',run_worker_first:['/','/gunluk.html','/gizlilik.html','/*/gunluk.html','/*/gizlilik.html','/api/*'],html_handling:'none'},
  d1_databases:[{binding:'DB',database_name:'deneme',database_id:'00000000-0000-0000-0000-000000000000'}],
  send_email:[{name:'MAIL',destination_address:'sahip@example.com'}],
  vars:{OWNER_MAIL:'sahip@example.com',PASSWORD_PEPPER:'yalnizca-yerel-deneme',OWNER_HASH:createHash('sha256').update(ownerPassword).digest('hex')}}));
const env={...process.env,WRANGLER_SEND_METRICS:'false',CI:'1'};
for(const key of Object.keys(env))if(key.startsWith('CLOUDFLARE_'))delete env[key];
execFileSync(wrangler,['d1','execute','deneme','--local','-c',config,'--file',cloud+'schema.sql'],{cwd:dir,env,stdio:'pipe'});
const port=await new Promise(done=>{const s=createServer().listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>done(port))})});
const server=spawn(wrangler,['dev','--local','-c',config,'--port',String(port),'--ip','127.0.0.1'],{cwd:dir,env,stdio:['ignore','pipe','pipe'],detached:true});
let log='';for(const stream of [server.stdout,server.stderr])stream.on('data',text=>log+=text);
const base='http://127.0.0.1:'+port;
let ipn=1, bad=0, count=0;
const ok=(name,value,result)=>{count++;if(!value){bad++;console.error('HATA '+name+' '+JSON.stringify(result))}};
try{
for(let i=0;;i++){
  if(i>150)throw Error('Yerel Worker açılmadı\n'+log);
  if(await fetch(base+'/gunluk.html').then(r=>r.ok,()=>false))break;
  await new Promise(done=>setTimeout(done,200));
}
for(const [path,status,to] of [['/',302,base+'/gunluk.html'],['/kesifler.html?a=1',301,'https://baranlarinyasin.com/kesifler.html?a=1'],['/rehber/italya.html',301,'https://baranlarinyasin.com/rehber/italya.html'],['/yok.html',404,null],['/gizlilik.html',200,null],['/en/gunluk.html',200,null],['/it/gizlilik.html',200,null],['/xx/gunluk.html',404,null]]){
  const r=await fetch(base+path,{redirect:'manual'});
  ok('adres '+path,r.status===status&&(!to||r.headers.get('location')===to),[r.status,r.headers.get('location')]);
}
for(const [origin,allowed] of [['https://baranlarinyasin.com',true],['https://yasinbaran.github.io',true],['https://baska.example',false]]){
  const r=await fetch(base+'/api/profile',{method:'OPTIONS',headers:{origin}});
  ok('Yasin AI izni '+origin,(r.headers.get('access-control-allow-origin')===origin)===allowed,r.status);
}
const client=()=>{let c='';let ip='10.0.0.'+ipn++;return async(route,body={})=>{
  const r=await fetch(base+'/api/'+route,{method:'POST',headers:{'content-type':'application/json',origin:base,cookie:c,'CF-Connecting-IP':ip},body:JSON.stringify(body)});
  const s=r.headers.get('set-cookie'); if(s)c=s.split(';')[0]; return {s:r.status,...await r.json().catch(()=>({}))}}};
const n='deneme'+Date.now().toString(36), a=client(), b=client(); let r;
r=await a('register',{name:n,password:'birinci-parola'});ok('onaysız kayıt reddi',r.s===400,r);
r=await a('register',{name:n,password:'birinci-parola',consent:true});ok('kayıt + kod',r.s===200&&/^(\w{4}-){4}\w{4}$/.test(r.code)&&r.recovery&&r.member,r);const c1=r.code;
r=await a('save',{account:n,rev:0,entries:{'2026-12-24':{1:"22:00'den önce"}}});ok('kaydet',r.s===200,r);
r=await b('login',{name:n,password:'birinci-parola'});ok('ikinci cihaz, kod sızmıyor',r.s===200&&!r.code,r);
r=await a('password',{account:n,password:'yanlis-parola',next:'ikinci-parola'});ok('yanlış parolayla değişmez',r.s===403,r);
r=await a('password',{account:n,password:'birinci-parola',next:'kisa'});ok('kısa parola reddi',r.s===400,r);
r=await a('password',{account:n,password:'birinci-parola',next:'ikinci-parola'});ok('parola değişti',r.s===200,r);
ok('bu cihaz açık',(r=await a('session')).s===200,r);ok('öbür cihaz kapandı',(r=await b('session')).s===401,r);
ok('eski parola geçmez',(r=await b('login',{name:n,password:'birinci-parola'})).s===401,r);
r=await b('recover',{name:n,code:'AAAA-AAAA-AAAA-AAAA-AAAA',password:'ucuncu-parola'});ok('yanlış kod',r.s===401,r);
ok('yanlış kod parolayı bozmadı',(r=await b('login',{name:n,password:'ikinci-parola'})).s===200,r);
r=await b('recover',{name:n,code:' '+c1.toLowerCase().replaceAll('-',' '),password:'ucuncu-parola'});ok('kodla sıfırlama',r.s===200&&r.code!==c1&&r.entries['2026-12-24'],r);const c2=r.code;
ok('sıfırlama diğer oturumu kapattı',(r=await a('session')).s===401,r);
ok('kod tek kullanımlık',(r=await a('recover',{name:n,code:c1,password:'dorduncu-parola'})).s===401,r);
r=await b('recovery',{account:n,password:'ucuncu-parola'});ok('yeni kod',r.s===200&&r.code!==c2,r);
ok('eski kod geçersiz',(r=await a('recover',{name:n,code:c2,password:'dorduncu-parola'})).s===401,r);
ok('başka hesap adına silinmez',(r=await b('delete',{account:'baskasi',password:'ucuncu-parola'})).s===401,r);
ok('yanlış parolayla silinmez',(r=await b('delete',{account:n,password:'yanlis-parola'})).s===403,r);
ok('oturumsuz silinmez',(r=await client()('delete',{account:n,password:'ucuncu-parola'})).s===401,r);
const k=client(), n2=n+'x';await k('register',{name:n2,password:'komsu-parolasi',consent:true});
await a('login',{name:n,password:'ucuncu-parola'});
ok('sil',(r=await b('delete',{account:n,password:'ucuncu-parola'})).s===200,r);
ok('silinince diğer oturum kapalı',(r=await a('session')).s===401,r);
ok('silinen hesaba giriş yok',(r=await a('login',{name:n,password:'ucuncu-parola'})).s===401,r);
ok('komşu hesap duruyor',(r=await k('session')).s===200,r);
r=await a('register',{name:n,password:'yepyeni-parola',consent:true});ok('aynı adla yeni kayıt boş',r.s===200&&!Object.keys(r.entries).length&&r.rev===0,r);
await a('delete',{account:n,password:'yepyeni-parola'});await k('delete',{account:n2,password:'komsu-parolasi'});
const o=client();r=await o('login',{name:'baranlarinyasin',password:ownerPassword});ok('sahip girişi',r.s===200&&r.member===false,r);
 for(const x of ['delete','password','recovery'])ok('sahip '+x+' kapalı',(r=await o(x,{account:'baranlarinyasin',password:ownerPassword,next:'baska-bir-parola'})).s===403,r);
 ok('sahip kaydediyor',(r=await o('save',{account:'baranlarinyasin',rev:r.rev??(await o('session')).rev,entries:{}})).s===200,r);
 const f=client();let last;for(let i=0;i<17;i++)last=await f('login',{name:'yokboyle',password:'yanlis-parola'});ok('deneme sınırı',last.s===429,last);
// Okur önerileri: herkes yazar, yalnızca sahip onaylayınca görünür.
const y=client(), oneri={country:'ITA',city:'Roma',kind:'Yemek',author:'Deniz <b>',body:'Trastevere’de cacio e pepe\r\nçok iyiydi 👨‍👩‍👧'};
const liste=async()=>(await client()('comments',{country:'ITA'})).comments;
ok('öneri gönderilir',(r=await y('comment',oneri)).s===200,r);
for(let i=0;i<50&&!/Yeni okur önerisi/.test(log);i++)await new Promise(done=>setTimeout(done,100));
ok('sahibe bildirim gider',/sahip@example\.com/.test(log)&&/Yeni okur önerisi/.test(log)&&!/Bildirim gönderilemedi/.test(log),log.slice(-600));
ok('onaysız görünmez',(r=await liste()).length===0,r);
for(const [ad,ek] of [['ülke',{country:'x'}],['tür',{kind:'Reklam'}],['kısa',{body:'kısa'}],['uzun',{body:'a'.repeat(1001)}],['bağlantı',{body:'bak https://ornek.example güzel'}],['ad',{author:'a'}],['şehir',{city:''}]])
  ok('geçersiz '+ad,(r=await y('comment',{...oneri,...ek})).s===400,r);
ok('tuzak alan sessizce atlanır',(r=await y('comment',{...oneri,site:'x'})).s===200,r);
ok('oturumsuz onay yok',(r=await client()('review',{id:1,action:'approve'})).s===401,r);
const u=client();await u('register',{name:n+'y',password:'uye-parolasi-1',consent:true});
ok('üye onaylayamaz',(r=await u('review',{id:1,action:'approve'})).s===403,r);
const s2=client();await s2('login',{name:'baranlarinyasin',password:ownerPassword});
r=await s2('review');ok('sahip bekleyeni görür',r.comments?.length===1&&!r.comments[0].approved,r);
const no=r.comments[0].id;
await s2('review',{id:no,action:'approve'});r=await liste();
ok('onaylanan görünür',r.length===1&&r[0].author==='Deniz <b>'&&r[0].body==='Trastevere’de cacio e pepe\nçok iyiydi 👨‍👩‍👧'&&!('id' in r[0]),r);
ok('çeviri yoksa aslı görünür',(r=(await client()('comments',{country:'ITA',lang:'en'})).comments).length===1&&!r[0].translated,r);
ok('geçersiz dil',(r=await client()('comments',{country:'ITA',lang:'xx'})).s===400,r);
ok('başka ülkede görünmez',(r=await client()('comments',{country:'FRA'})).comments.length===0,r);
await s2('review',{id:no,action:'delete'});ok('silinen kaybolur',(r=await liste()).length===0,r);
for(let i=0;i<4;i++)r=await y('comment',oneri);ok('beşinci öneri geçer',r.s===200,r);
ok('altıncı öneri durur',(r=await y('comment',oneri)).s===429,r);
for(const [origin,allowed] of [['https://baranlarinyasin.com',true],['https://baska.example',false]]){
  r=await fetch(base+'/api/comment',{method:'POST',headers:{'content-type':'application/json',origin,'CF-Connecting-IP':'10.9.9.9'},body:JSON.stringify(oneri)});
  ok('öneri kaynağı '+origin,(r.status===200)===allowed&&(r.headers.get('access-control-allow-origin')===origin)===allowed,r.status);
}
// Telefon uygulaması kaynak bildirmeden yalnızca önerilere ulaşır.
for(const [route,body,status] of [['comment',{...oneri,kind:'İpucu',body:'Gizli Teras\nManzarası çok güzel.\n📍 41.90000, 12.50000'},200],['comments',{country:'ITA'},200],['profile',{question:'deneme'},403],['review',{},403],['login',{name:'a',password:'b'},403]]){
  r=await fetch(base+'/api/'+route,{method:'POST',headers:{'content-type':'application/json','CF-Connecting-IP':'10.9.9.8'},body:JSON.stringify(body)});
  ok('uygulamadan '+route,r.status===status,r.status);
}
r=await s2('review');const ipucu=r.comments.find(comment=>comment.kind==='İpucu');ok('konum satırı bozulmadan gelir',ipucu?.body.endsWith('\n📍 41.90000, 12.50000')&&!ipucu.approved,ipucu);
r=await fetch(base+'/api/review',{method:'POST',headers:{'content-type':'application/json',origin:'https://baranlarinyasin.com'},body:'{}'});ok('onay blogdan çağrılamaz',r.status===403,r.status);
// Plan isteği: yerelde yapay zekâ olmadığı için cevabı sahte modelle denenir. Model ne derse desin yalnızca bilinen alanlar döner.
r=await fetch(base+'/api/plan',{method:'POST',headers:{'content-type':'application/json',origin:'https://baranlarinyasin.com'},body:'{"text":"deneme"}'});ok('plan isteği blogdan çağrılamaz',r.status===403,r.status);
{
  const {default:worker}=await import('../cloud/worker.mjs');let uses=1,seen;
  const ask=async(body,reply,finish='stop')=>{
    const statement={bind:()=>statement,first:async()=>({n:uses}),run:async()=>({})};
    const response=await worker.fetch(new Request('https://ornek.example/api/plan',{method:'POST',headers:{'content-type':'application/json','content-length':'50'},body:JSON.stringify(body)}),
      {PASSWORD_PEPPER:'x',DB:{prepare:()=>statement,batch:async()=>[]},AI:{run:async(_,input)=>{seen=input.messages[1].content;return {choices:[{finish_reason:finish,message:{content:reply}}]}}}},{waitUntil(){}});
    return {s:response.status,...await response.json()}};
  let w=await ask({text:'Az yürüyelim',stops:[{name:'Kolezyum',at:'09:20'},{name:5},{name:'x',at:'99:00'}]},'```json\n{"walk":"less","from":"25:00","more":["park","bar"],"add":[{"name":"Kolezyum","at":"14:00"},{"name":""}],"html":"<b>"}\n```');
  ok('plan isteği alanları',w.s===200&&JSON.stringify(w.wish)===JSON.stringify({walk:'less',more:['park'],add:[{name:'Kolezyum',at:'14:00'}]}),w);
  ok('modele yalnızca istek ve duraklar gider',seen===JSON.stringify({request:'Az yürüyelim',stops:[{name:'Kolezyum',at:'09:20'}]}),seen);
  ok('anlaşılmayan istek boş döner',JSON.stringify((w=await ask({text:'selam'},'{}')).wish)==='{}',w);
  for(const reply of ['','olmaz','[1]','{bozuk'])ok('bozuk model cevabı 503',(w=await ask({text:'deneme'},reply)).s===503,w);
  ok('yarım kalan cevap 503',(w=await ask({text:'deneme'},'{}','length')).s===503,w);
  ok('uzun istek reddi',(w=await ask({text:'a'.repeat(301)},'{}')).s===400,w);
  uses=21;ok('plan isteği kişi sınırı',(w=await ask({text:'deneme'},'{}')).s===429,w);
}
// Rehber sorusu: cevap yalnızca gönderilen notlara dayanıyorsa döner.
r=await fetch(base+'/api/ask',{method:'POST',headers:{'content-type':'application/json',origin:'https://baranlarinyasin.com'},body:'{}'});ok('rehber sorusu blogdan çağrılamaz',r.status===403,r.status);
{
  const {default:worker}=await import('../cloud/worker.mjs');let uses=1,seen;
  const good={question:'Pantheon ücretli mi?',city:'Roma',lang:'tr',notes:[{title:'Pantheon',text:'Giriş biletli.'},{title:5},{title:'Para',text:'Euro'}]};
  const ask=async(body,reply,finish='stop',size=50)=>{
    const statement={bind:()=>statement,first:async()=>({n:uses}),run:async()=>({})};
    const response=await worker.fetch(new Request('https://ornek.example/api/ask',{method:'POST',headers:{'content-type':'application/json','content-length':String(size)},body:JSON.stringify(body)}),
      {PASSWORD_PEPPER:'x',DB:{prepare:()=>statement,batch:async()=>[]},AI:{run:async(_,input)=>{seen=JSON.parse(input.messages[1].content);return {choices:[{finish_reason:finish,message:{content:reply}}]}}}},{waitUntil(){}});
    return {s:response.status,...await response.json()}};
  const yes='{"found":true,"answer":"Evet, giriş biletli.","notes":[1,1,9]}';
  let w=await ask(good,yes);
  ok('rehber cevabı ve kaynağı',w.s===200&&w.found&&w.answer==='Evet, giriş biletli.'&&JSON.stringify(w.notes)==='[1]',w);
  ok('modele yalnızca geçerli notlar gider',seen.notes.length===2&&seen.notes[1].n===2,seen);
  for(const reply of ['{"found":false,"answer":"x","notes":[1]}','{"found":true,"answer":"Paris","notes":[]}','{"found":true,"answer":"","notes":[1]}'])ok('dayanaksız cevap gösterilmez',(w=await ask(good,reply)).s===200&&w.found===false&&!w.answer,w);
  for(const reply of ['','olmaz','{"found":true,"answer":"bak https://x.example","notes":[1]}'])ok('bozuk rehber cevabı 503',(w=await ask(good,reply)).s===503,w);
  ok('yarım rehber cevabı 503',(w=await ask(good,yes,'length')).s===503,w);
  for(const part of [{question:'a'},{question:'a'.repeat(301)},{lang:'xx'},{lang:'toString'},{city:''},{notes:[]},{notes:Array(30).fill({title:'a',text:'b'.repeat(1500)})}])ok('geçersiz rehber sorusu',(w=await ask({...good,...part},yes)).s===400,w);
  ok('büyük rehber sorusu',(w=await ask(good,yes,'stop',40000)).s===413,w);
  uses=16;ok('rehber sorusu kişi sınırı',(w=await ask(good,yes)).s===429,w);
}
// Menü çevirisi: yalnızca JPEG alınır, yalnızca bilinen alanlar döner.
r=await fetch(base+'/api/menu',{method:'POST',headers:{'content-type':'application/json',origin:'https://baranlarinyasin.com'},body:'{}'});ok('menü çevirisi blogdan çağrılamaz',r.status===403,r.status);
{
  const {default:worker}=await import('../cloud/worker.mjs');let uses=1,seen;
  const photo='/9j/'+'A'.repeat(2000);
  const ask=async(body,reply,finish='stop',size=5000)=>{
    const statement={bind:()=>statement,first:async()=>({n:uses}),run:async()=>({})};
    const response=await worker.fetch(new Request('https://ornek.example/api/menu',{method:'POST',headers:{'content-type':'application/json','content-length':String(size)},body:JSON.stringify(body)}),
      {PASSWORD_PEPPER:'x',DB:{prepare:()=>statement,batch:async()=>[]},AI:{run:async(_,input)=>{seen=input.messages[1].content[0].image_url.url;return {choices:[{finish_reason:finish,message:{content:reply}}]}}}},{waitUntil(){}});
    return {s:response.status,...await response.json()}};
  const yes=JSON.stringify({menu:true,language:'İtalyanca',more:'x',dishes:[{name:'Carbonara',translation:'Yumurtalı makarna',about:'Guanciale ile yapılır.',price:'12 €',flags:['pork','vegan'],html:'<b>'},{name:'',translation:'x'},{name:'Bak',translation:'https://x.example'},5]});
  let w=await ask({lang:'tr',image:photo},yes);
  ok('menü alanları',w.s===200&&JSON.stringify(w)===JSON.stringify({s:200,menu:true,language:'İtalyanca',dishes:[{name:'Carbonara',translation:'Yumurtalı makarna',about:'Guanciale ile yapılır.',price:'12 €',flags:['pork']}],more:false}),w);
  ok('fotoğraf modele gider',seen==='data:image/jpeg;base64,'+photo,seen?.length);
  ok('menü olmayan fotoğraf',(w=await ask({image:photo},'{"menu":false,"dishes":[]}')).s===200&&w.menu===false&&!w.dishes,w);
  for(const reply of ['','olmaz','[1]'])ok('bozuk menü cevabı 503',(w=await ask({image:photo},reply)).s===503,w);
  ok('yarım menü cevabı 503',(w=await ask({image:photo},yes,'length')).s===503,w);
  for(const body of [{},{image:'/9j/kısa'},{image:'iVBOR'+'A'.repeat(2000)},{image:'/9j/'+'A'.repeat(1000)+'"'+'A'.repeat(1000)},{image:photo,lang:'xx'}])ok('geçersiz fotoğraf',(w=await ask(body,yes)).s===400,w);
  ok('büyük fotoğraf',(w=await ask({image:photo},yes,'stop',1000001)).s===413,w);
  uses=16;ok('menü kişi sınırı',(w=await ask({image:photo},yes)).s===429,w);
}
// "Bu ne?": yer yalnızca gönderilen listeden gelir, modelin yazdığı ad gösterilmez.
r=await fetch(base+'/api/what',{method:'POST',headers:{'content-type':'application/json',origin:'https://baranlarinyasin.com'},body:'{}'});ok('fotoğraf sorusu blogdan çağrılamaz',r.status===403,r.status);
{
  const {default:worker}=await import('../cloud/worker.mjs');let uses=1,seen;
  const photo='/9j/'+'A'.repeat(2000), good={lang:'tr',image:photo,city:'Roma',places:['Kolezyum','Pantheon']};
  const ask=async(body,reply)=>{
    const statement={bind:()=>statement,first:async()=>({n:uses}),run:async()=>({})};
    const response=await worker.fetch(new Request('https://ornek.example/api/what',{method:'POST',headers:{'content-type':'application/json','content-length':'5000'},body:JSON.stringify(body)}),
      {PASSWORD_PEPPER:'x',DB:{prepare:()=>statement,batch:async()=>[]},AI:{run:async(_,input)=>{seen=input.messages[1].content[1].text;return {choices:[{finish_reason:'stop',message:{content:JSON.stringify(reply)}}]}}}},{waitUntil(){}});
    return {s:response.status,...await response.json()}};
  let w=await ask(good,{see:'Taş yapı',name:'Pantheon',place:2,sign:'M·AGRIPPA',signMeaning:'Marcus Agrippa',x:1});
  ok('fotoğraf cevabı',JSON.stringify(w)===JSON.stringify({s:200,see:'Taş yapı',place:2,sign:'M·AGRIPPA',signMeaning:'Marcus Agrippa'}),w);
  ok('yerler numaralı gider',seen===JSON.stringify({city:'Roma',places:['1. Kolezyum','2. Pantheon']}),seen);
  for(const reply of [{name:'Pantheon',place:3},{name:'Pantheon',place:-1},{name:'Pantheon',place:'2'},{name:'',place:2}])ok('dayanaksız yer',(w=await ask(good,reply)).s===200&&w.place===0,w);
  for(const body of [{city:''},{places:[]},{places:Array(41).fill('a')},{places:[5]},{places:['a'.repeat(121)]},{image:'x'}])ok('geçersiz fotoğraf sorusu',(w=await ask({...good,...body},{})).s===400,w);
  uses=26;ok('fotoğraf kişi sınırı',(w=await ask(good,{})).s===429,w);
}
// Gezi yazısı: yalnızca okurun kaydı modele gider.
r=await fetch(base+'/api/story',{method:'POST',headers:{'content-type':'application/json',origin:'https://baranlarinyasin.com'},body:'{}'});ok('gezi yazısı blogdan istenemez',r.status===403,r.status);
{
  const {default:worker}=await import('../cloud/worker.mjs');let uses=1,seen;
  const day={city:'Roma',note:'Çok yürüdük.',places:[{name:'Kolezyum',fact:'50 bin kişi alırdı.',x:1},{name:'Pantheon'}]};
  const ask=async(body,text='Kolezyum’u gördük, çok yürüdük.',finish='stop')=>{
    const statement={bind:()=>statement,first:async()=>({n:uses}),run:async()=>({})};
    const response=await worker.fetch(new Request('https://ornek.example/api/story',{method:'POST',headers:{'content-type':'application/json','content-length':'5000'},body:JSON.stringify(body)}),
      {PASSWORD_PEPPER:'x',DB:{prepare:()=>statement,batch:async()=>[]},AI:{run:async(_,input)=>{seen=input.messages[1].content;return {choices:[{finish_reason:finish,message:{content:text}}]}}}},{waitUntil(){}});
    return {s:response.status,...await response.json()}};
  let w=await ask({lang:'tr',days:[day]},'# Başlık\n\n**Kolezyum**’u gördük, çok yürüdük.');
  ok('gezi yazısı',w.s===200&&w.text==='Kolezyum’u gördük, çok yürüdük.',w);
  ok('yalnızca kayıt gider',seen===JSON.stringify([{day:1,city:'Roma',places:[{name:'Kolezyum',fact:'50 bin kişi alırdı.'},{name:'Pantheon'}],note:'Çok yürüdük.'}])+'\n\nWrite the diary in Turkish.',seen);
  for(const [lang,text] of [['de','Prag’da Karl Köprüsü’nü gördüm, müzik vardı ve ayağım su topladı.'],['it','We saw the bridge and there was music in the evening.'],['tr','I saw the tower and lost my umbrella on the tram.']])ok('yanlış dildeki yazı 503',(w=await ask({lang,days:[day]},text)).s===503,w);
  for(const [lang,text] of [['de','Ich war in Prag und sah die Karlsbrücke. Auf der Brücke gab es Musik.'],['en','In Lisbon, I saw the Belém Tower. I lost my umbrella on tram 28.'],['es','En Estambul vimos la Torre de Gálata y cenamos en Beyoğlu.'],['pt','Em Lisboa vimos a Torre de Belém e perdi o guarda-chuva.'],['it','A Roma abbiamo visto il Colosseo e il Pantheon.'],['tr','Mostar’da Stari Most’u gördüm.']])ok('doğru dildeki yazı',(w=await ask({lang,days:[day]},text)).s===200,[lang,w]);
  for(const days of [undefined,[],[null],Array(32).fill(day),[{...day,note:'a'.repeat(601)}],[{...day,note:'',places:[]}],[{...day,places:['Roma']}],[{...day,places:[{name:''}]}],[{...day,city:5}]])ok('geçersiz gezi kaydı',(w=await ask({days})).s===400,w);
  ok('yarım gezi yazısı 503',(w=await ask({days:[day]},undefined,'length')).s===503,w);
  ok('bağlantılı gezi yazısı 503',(w=await ask({days:[day]},'Kolezyum güzeldi https://x.example')).s===503,w);
  uses=11;ok('gezi yazısı kişi sınırı',(w=await ask({days:[day]})).s===429,w);
}
// Şehir önerisi: model yalnızca gönderilen listeden seçer.
r=await fetch(base+'/api/where',{method:'POST',headers:{'content-type':'application/json',origin:'https://baranlarinyasin.com'},body:'{}'});ok('şehir önerisi blogdan istenemez',r.status===403,r.status);
{
  const {default:worker}=await import('../cloud/worker.mjs');let uses=1,seen;
  const place={city:'Atina',country:'Yunanistan',day:23,night:16,rain:'some',kinds:['museum','x'],tags:['noel','toString',5],about:'Akropolis çevresinde bir yürüyüş.',x:1}, good={lang:'tr',month:10,days:4,text:'Sakin olsun',from:'İstanbul',like:['museum','bar'],places:[place,{...place,city:'Tiflis',kinds:[],tags:[]}]};
  const why='1|Tiflis|Müzeler için çok uygun ve ekimde yürümek rahat.\n2|Atina|bir\n**1|Atina|Akropolis çevresinde güzel bir yürüyüş var.\n2|Tiflis|yinelenen ikinci cümle\n7|Roma|listede olmayan şehir';
  const ask=async(body,replies=['2|Tiflis\n2|Atina\n9|Roma\n1|Tiflis',why],finish='stop')=>{
    const statement={bind:()=>statement,first:async()=>({n:uses}),run:async()=>({})};seen=[];
    const response=await worker.fetch(new Request('https://ornek.example/api/where',{method:'POST',headers:{'content-type':'application/json','content-length':'5000'},body:JSON.stringify(body)}),
      {PASSWORD_PEPPER:'x',DB:{prepare:()=>statement,batch:async()=>[]},AI:{run:async(_,input)=>{seen.push(input.messages[1].content);return {choices:[{finish_reason:finish,message:{content:replies[Math.min(seen.length,replies.length)-1]}}]}}}},{waitUntil(){}});
    return {s:response.status,...await response.json()}};
  let w=await ask(good);
  ok('şehir önerisi',w.s===200&&JSON.stringify(w.picks)==='[{"n":2,"why":"Müzeler için çok uygun ve ekimde yürümek rahat."},{"n":1,"why":"Akropolis çevresinde güzel bir yürüyüş var."}]',w);
  ok('yalnızca seçimler gider',seen[0]===JSON.stringify({month:'October',days:4,like:['museum'],request:'Sakin olsun',from:'İstanbul'})+'\n1|Atina, Yunanistan|23|Christmas markets, museum\n2|Tiflis, Yunanistan|23|',seen[0]);
  w=await ask({...good,text:''},[why]);ok('yazı yoksa ilk şehirler',w.s===200&&w.picks.map(item=>item.n).join()==='1,2'&&seen.length===1,w);
  w=await ask(good,['0',why]);ok('kısa listeden hep seçilir',w.s===200&&w.picks.map(item=>item.n).join()==='1,2'&&w.picks.every(item=>item.why),w);
  w=await ask({...good,places:Array(46).fill(place)},['0']);ok('uyan şehir yoksa boş',w.s===200&&!w.picks.length&&seen.length===1,w);
  w=await ask(good,['1|Atina','1|Atina|The city is calm and it was made for walking in the evening.']);ok('yanlış dildeki neden atılır',w.s===200&&JSON.stringify(w.picks)==='[{"n":1}]'&&seen.length===3,w);
  w=await ask(good,['1|Atina','1|Atina|Ayrıntı için https://x.example adresine bak']);ok('bağlantılı neden atılır',JSON.stringify(w.picks)==='[{"n":1}]',w);
  for(const reply of ['','olmaz','NONE','9|Roma'])ok('bozuk seçim 503',(w=await ask(good,[reply])).s===503,w);
  ok('yarım öneri 503',(w=await ask(good,undefined,'length')).s===503,w);
  for(const part of [{lang:'toString'},{month:0},{month:13},{month:'5'},{days:0},{days:31},{text:'a'.repeat(301)},{text:5},{places:[]},{places:Array(301).fill(place)},{places:[null]},{places:[{...place,city:''}]},{places:[{...place,day:'23'}]},{places:[{...place,rain:'x'}]},{places:[{...place,about:'a'.repeat(601)}]}])ok('geçersiz öneri isteği',(w=await ask({...good,...part})).s===400,[part,w]);
  uses=16;ok('şehir önerisi kişi sınırı',(w=await ask(good)).s===429,w);
}
// Yasin AI sınırı ziyaretçi başınadır. Yerelde yapay zekâ bağlı olmadığı için sınır dolana kadar 500 döner.
const g=client(), h=client();let p;for(let i=0;i<10;i++)p=await g('profile',{question:'deneme'});ok('ilk on soru sınıra takılmaz',p.s!==429,p);
ok('on birinci soru durur',(p=await g('profile',{question:'deneme'})).s===429,p);
ok('başka ziyaretçi etkilenmez',(p=await h('profile',{question:'deneme'})).s!==429,p);
}catch(error){bad++;console.error(error.message)}
const closed=new Promise(done=>server.once('exit',done));
try{process.kill(-server.pid,'SIGTERM')}catch{}
await Promise.race([closed,new Promise(done=>setTimeout(done,5000))]);
rmSync(dir,{recursive:true,force:true,maxRetries:5});
if(bad){console.error(bad+' hata');process.exit(1)}
console.log('Hesaplar tamam: '+count+' kontrol');process.exit(0);
