import http from 'node:http';
import https from 'node:https';
import {createHash,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
process.umask(0o077);
const dir = process.env.DATA_DIR || '../journal-private';
mkdirSync(dir,{recursive:true});
const db = new DatabaseSync(dir+'/journal.sqlite');
db.exec("CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, salt TEXT, hash BLOB, entries TEXT DEFAULT '{}', rev INTEGER DEFAULT 0)");
db.exec('CREATE TABLE IF NOT EXISTS details(name TEXT PRIMARY KEY, recovery TEXT, consent INTEGER)');
const letters='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const newCode=()=>Array.from(randomBytes(20),b=>letters[b&31]).join('').replace(/.{4}(?=.)/g,'$&-');
const codeHash=(name,code)=>createHash('sha256').update('recovery:'+name+':'+code.toUpperCase().replace(/[^0-9A-Z]/g,'').replaceAll('O','0').replace(/[IL]/g,'1')).digest('hex');
const derive=(password,salt)=>scryptSync(password,salt,64,{N:32768,maxmem:67108864});
const goodPassword=p=>typeof p==='string'&&p.length>=10&&p.length<=128;
const sessions=new Map(), limits=new Map();
const token=()=>randomBytes(32).toString('hex');
const port=Number(process.env.PORT||8787);
const hosts=new Set(['127.0.0.1:'+port,'localhost:'+port]);
const model='qwen2.5vl:3b';
const record=x=>x && typeof x==='object' && !Array.isArray(x);
function valid(entries){
  return record(entries) && Object.entries(entries).every(([day,row])=>
    /^\d{4}-\d\d-\d\d$/.test(day) && record(row) && Object.entries(row).every(([key,value])=>
      /^(?:[1-9]|[12]\d|3[012]|[789]\.duration|8\.activity)$/.test(key) && typeof value==='string' && value.length<10000));
}
async function analyze(entries,end){
  const dates=Array.from({length:7},(_,i)=>new Date(Date.parse(end)-i*86400000).toISOString().slice(0,10));
  const rows=dates.map(d=>entries[d]).filter(r=>r&&Object.keys(r).length);
  const counts={};
  for(const [id,label] of [[6,'Yoga'],[7,'Meditasyon'],[8,'Egzersiz'],[32,'Yürüyüş']]){
    const answers=rows.filter(r=>['EVET','HAYIR'].includes(r[id]));
    if(answers.length) counts[label]=answers.filter(r=>r[id]==='EVET').length+' / '+answers.length;
  }
  if(!Object.keys(counts).length)return {error:'Seçili haftada yoga, meditasyon, egzersiz veya yürüyüş sorularından en az birini yanıtla.'};
  const answer=await fetch('http://127.0.0.1:11434/api/chat',{method:'POST',signal:AbortSignal.timeout(240000),
    headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false,options:{temperature:0.2,num_predict:64,num_ctx:1024},
    messages:[{role:'user',content:'Pratikler (evet / yanıt): '+JSON.stringify(counts)+'. Bu haftayı değerlendirmem için listedeki bir pratiğe özel, kısa ve yargısız tek bir Türkçe soru yaz. Sadece soruyu yaz.'}]})});
  const result=await answer.json();
  if(!result.message?.content)throw Error();
  const text=result.message.content.split('?')[0].trim();
  if(!text || !result.message.content.includes('?')) throw Error();
  return {counts,text:rows.length+' gün kayıt tuttun. '+text+'?'};

}
let classifying = false;
let nextQuestion = 0;
async function profileTopic(question) {
  const classes = ['kimlik','ülkeler','karavan','meslek','projeler','Green Digital Studio','YouTube','günlük uygulaması','spor','eğitim','sosyal medya','müzik','bilinmiyor'];
  const response = await fetch('http://127.0.0.1:11434/api/chat',{
    method:'POST',signal:AbortSignal.timeout(90000),headers:{'Content-Type':'application/json'},
    body:JSON.stringify({model,stream:false,format:{type:'string',enum:classes},
      options:{temperature:0,num_ctx:1024,num_predict:18},
      messages:[{role:'system',content:'Yasin hakkında soruyu sınıflandır. Sadece konu etiketini seç. Özel bilgiler için bilinmiyor seç.'},
      {role:'user',content:question}]})
  });
  return classes.indexOf(JSON.parse((await response.json()).message.content));
}
async function handle(req,res){
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
  const secure=req.socket.encrypted;
  const host=req.headers.host;
  const origin=(secure?'https://':'http://')+host;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  if(!hosts.has(host))return send(403,{});
  const route=req.url;
  if(req.method==='GET'){
    const file=route==='/'?'index.html':route.slice(1).split('?')[0];
    if(!/^(?:(?:index|about|kesifler|projeler|gunluk|rehber|yazilar|gizlilik)\.html|yazi\/[a-z0-9-]+\.html|yazi\/gorsel\/[a-z0-9-]+\.(?:webp|jpg|png)|(?:rehber|sehir)\/[a-z0-9-]+\.html|simge\.(?:svg|png)|paylasim\.jpg|feed\.xml|style\.css|(?:app|account|profile|map|travel|yorum|gezi|kaydet|cevrimdisi)\.js|(?:countries|guides)\.json|leaflet\/leaflet\.(?:js|css)|(?:maps|sehirler|rotalar|kamp|google|yuru)\/[A-Z]{3}\.json|rotalar\/[A-Z]{3}\/[a-z0-9-]+\.gpx|covers\/(?:[A-Z]{3}|sehir\/[a-z0-9-]+)\.webp)$/.test(file)||!existsSync(file))return send(404,{});
    const mime={webp:'image/webp',svg:'image/svg+xml',jpg:'image/jpeg',png:'image/png',xml:'application/rss+xml',gpx:'application/gpx+xml',html:'text/html',js:'text/javascript',css:'text/css',json:'application/json'};
    res.setHeader('Content-Type',mime[file.split('.')[1]]+'; charset=utf-8');
    return res.end(readFileSync(file));
  }
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{});
  try{
    let body='';
    req.setEncoding('utf8');
    for await(const piece of req){body+=piece;if(body.length>4000000)return send(413,{error:'Dosya çok büyük.'})}
    const data=JSON.parse(body);
    if(route==='/api/profile'){
      if(typeof data.question!=='string'||data.question.length>240)return send(400,{});
      if(classifying || Date.now()<nextQuestion)return send(429,{});
      classifying=true;
      nextQuestion=Date.now()+8000;
      try {return send(200,{topic:await profileTopic(data.question)})}
      finally {classifying=false}
    }
    const sid=req.headers.cookie?.match(/(?:^|; )journal=([a-f0-9]+)/)?.[1];
    let session=sessions.get(sid);
    const cookie=value=>res.setHeader('Set-Cookie','journal='+value+'; HttpOnly; SameSite=Strict; Path=/api/; Max-Age='+(value?86400:0)+(secure?'; Secure':''));
    if(route==='/api/logout'){sessions.delete(sid);cookie('');return send(200,{})}
    const limited=()=>{
      const ip=req.socket.remoteAddress;
      const attempts=(limits.get(ip)||[]).filter(t=>Date.now()-t<60000);
      if(attempts.length>=12)return true;
      limits.set(ip,[...attempts,Date.now()]);
    };
    const endSessions=name=>{for(const [id,s] of sessions)if(s.name===name)sessions.delete(id)};
    const signIn=name=>{
      const id=token();
      sessions.delete(sid);
      session={name,until:Date.now()+86400000};
      sessions.set(id,session);cookie(id);
    };
    const saveCode=(name,code)=>db.prepare('INSERT INTO details(name,recovery) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET recovery=excluded.recovery').run(name,codeHash(name,code));
    const setPassword=(name,password)=>{const salt=token();db.prepare('UPDATE accounts SET salt=?,hash=? WHERE name=?').run(salt,derive(password,salt),name)};
    let code;
    if(['/api/register','/api/login','/api/recover'].includes(route)){
      if(secure && route==='/api/register')return send(403,{error:'Önce Mac üzerinde hesap oluştur.'});
      const {name,password}=data;
      if(typeof name!=='string'||!/^[-.\p{L}0-9_]{3,40}$/u.test(name)||!goodPassword(password))return send(400,{error:'Kullanıcı adı 3–40 karakter, parola 10–128 karakter olmalı.'});
      if(route==='/api/register'&&data.consent!==true)return send(400,{error:'Kayıt için saklama onayını işaretle.'});
      if(limited())return send(429,{error:'Bir dakika sonra tekrar dene.'});
      if(route==='/api/recover'){
        code=newCode();
        if(typeof data.code!=='string'||!db.prepare('UPDATE details SET recovery=? WHERE name=? AND recovery=?').run(codeHash(name,code),name,codeHash(name,data.code)).changes)
          return send(401,{error:'Kullanıcı adı veya kurtarma kodu hatalı.'});
        setPassword(name,password);
        endSessions(name);
      }else{
        const row=db.prepare('SELECT salt,hash FROM accounts WHERE name=?').get(name);
        const salt=row?.salt||token();
        const hash=derive(password,salt);
        if(route==='/api/register'){
          if(row)return send(409,{error:'Bu ad kullanımda.'});
          db.prepare('INSERT INTO accounts(name,salt,hash) VALUES(?,?,?)').run(name,salt,hash);
          saveCode(name,code=newCode());
          db.prepare('UPDATE details SET consent=? WHERE name=?').run(Date.now(),name);
        }else if(!row||!timingSafeEqual(hash,row.hash))return send(401,{error:'Kullanıcı adı veya parola hatalı.'});
      }
      signIn(name);
    }
    if(!session||session.until<Date.now()||(data.account&&data.account!==session.name))return send(401,{error:'Tekrar giriş yap.'});
    const name=session.name;
    if(['/api/password','/api/recovery','/api/delete'].includes(route)){
      if(data.account!==name||typeof data.password!=='string'||data.password.length>128)return send(400,{error:'Geçersiz bilgi.'});
      if(limited())return send(429,{error:'Bir dakika sonra tekrar dene.'});
      const row=db.prepare('SELECT salt,hash FROM accounts WHERE name=?').get(name);
      if(!row||!timingSafeEqual(derive(data.password,row.salt),row.hash))return send(403,{error:'Mevcut parola hatalı.'});
      if(route==='/api/recovery'){saveCode(name,code=newCode());return send(200,{code})}
      if(route==='/api/delete'){
        db.prepare('DELETE FROM details WHERE name=?').run(name);
        db.prepare('DELETE FROM accounts WHERE name=?').run(name);
        endSessions(name);cookie('');return send(200,{});
      }
      if(!goodPassword(data.next))return send(400,{error:'Parola 10–128 karakter olmalı.'});
      setPassword(name,data.next);
      endSessions(name);signIn(name);
      return send(200,{});
    }
    if(route==='/api/save'){
      if(data.account!==name||!valid(data.entries))return send(400,{error:'Geçersiz günlük kaydı.'});
      const result=db.prepare('UPDATE accounts SET entries=?, rev=rev+1 WHERE name=? AND rev=?').run(JSON.stringify(data.entries),name,data.rev);
      if(!result.changes)return send(409,{error:'Diğer cihazda değişiklik var.'});
      return send(200,{rev:data.rev+1});
    }
    const row=db.prepare('SELECT rev,entries FROM accounts WHERE name=?').get(name);
    if(!row)return send(401,{error:'Tekrar giriş yap.'});
    if(route==='/api/analysis'){
      if(!/^\d{4}-\d\d-\d\d$/.test(data.end))return send(400,{});
      const result=await analyze(JSON.parse(row.entries),data.end);
      return send(result.error?422:200,result);
    }
    return send(200,{name,rev:row.rev,entries:JSON.parse(row.entries),member:true,recovery:!!db.prepare('SELECT recovery FROM details WHERE name=?').get(name)?.recovery,code});
  }catch{return send(500,{error:route==='/api/analysis'?'Yerel model yanıt vermedi. Ollama’yı kontrol et.':'İşlem tamamlanamadı.'})}
}
http.createServer(handle).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/gunluk.html'));
if(process.env.LAN_IP){
  const ip=process.env.LAN_IP;
  hosts.add(ip+':8788');
  https.createServer({key:readFileSync(dir+'/key.pem'),cert:readFileSync(dir+'/cert.pem')},handle).listen(8788,ip);
}
