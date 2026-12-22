const model = '@cf/ibm-granite/granite-4.0-h-micro';
const hash = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const owner='baranlarinyasin';
const encode=s=>new TextEncoder().encode(s);
async function verifier(password,salt,pepper){
  if(!pepper)throw Error('Missing secret');
  const key=await crypto.subtle.importKey('raw',encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encode(salt),iterations:100000},key,256);
  const mac=await crypto.subtle.importKey('raw',encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',mac,bits)),b=>b.toString(16).padStart(2,'0')).join('');
}
const object = o=>o && typeof o==='object' && !Array.isArray(o);
function valid(entries){
  return object(entries)&&Object.entries(entries).every(([day,row])=>
    /^\d{4}-\d\d-\d\d$/.test(day)&&object(row)&&Object.entries(row).every(([k,v])=>
      /^(?:[1-9]|[12]\d|3[012]|[789]\.duration|8\.activity)$/.test(k)&&typeof v==='string'&&v.length<10000));
}
async function question(env,instruction,input){
  const out=await env.AI.run(model,{messages:[{role:'system',content:instruction},{role:'user',content:input}],temperature:0.1,max_tokens:120});
  const text=out.response ?? out.choices?.[0]?.message?.content ?? out.result?.response;
  if(typeof text!=='string'||!text.trim())throw Error('format:'+Object.keys(out).join(','));
  return text.trim();
}
export default {async fetch(request,env) {
  const url=new URL(request.url);
  if(url.pathname==='/')return env.ASSETS.fetch(new URL('/index.html',url));
  const headers={'Cache-Control':'private, no-store','X-Frame-Options':'DENY'};
  const send=(status,value)=>Response.json(typeof value==='string'?{error:value}:value,{status,headers});
  const db=(sql,...args)=>env.DB.prepare(sql).bind(...args);
  const route=url.pathname.slice(5);
  if(!url.pathname.startsWith('/api/'))return new Response('Not found',{status:404});
  const origin=request.headers.get('origin');
  const publicProfile=route==='profile' && origin==='https://yasinbaran.github.io';
  if(publicProfile){
    headers['Access-Control-Allow-Origin']=origin;
    headers['Access-Control-Allow-Methods']='POST';
    headers['Access-Control-Allow-Headers']='Content-Type';
    headers['Vary']='Origin';
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  }
  if(request.method!=='POST'||(!publicProfile&&origin!==url.origin)||request.headers.get('content-type')!=='application/json')return send(403,'İzin yok.');
  const max=route==='save'?1600000:4096;
  if(!request.headers.has('content-length')||Number(request.headers.get('content-length'))>max)return send(413,'İstek çok büyük.');
  try {
    const data=await request.json();
    const now=Date.now();
    async function limit(key,period,cap) {
      const bucket=key+':'+Math.floor(now/period);
      const row=await db('INSERT INTO usage(key,n) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET n=n+1 RETURNING n',bucket).first();
      return row.n<=cap;
    }
    if(route==='profile'){
      if(typeof data.question!=='string'||data.question.length>240)return send(400,'Soru geçersiz.');
      if(!await limit('profile',86400000,60))return send(429,'Günlük sınır doldu.');
      const labels=['BIO','TRAVEL','CAMPING','CAREER','PROJECTS','AGENCY','YOUTUBE','JOURNAL','SPORTS','EDUCATION','SOCIAL','MUSIC','UNKNOWN'];
      const text=await question(env,'Classify the topic of this Turkish question, do not answer it. Output only one label: '+labels.join(', ')+'. Sports, running, training and cycling are SPORTS. Programming and software are CAREER. Use UNKNOWN only for unrelated or private topics.',data.question);
      const match=text.toUpperCase().split(/[^A-Z]+/).find(token=>labels.includes(token));
      return send(200,{topic:match?labels.indexOf(match):12});
    }
    const id=request.headers.get('cookie')?.match(/(?:^|; )__Host-journal=([a-f0-9-]{36})/)?.[1];
    const cookie=value=>headers['Set-Cookie']='__Host-journal='+value+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(value?604800:0);
    const sessionId=id?await hash(id):null;
    const session=sessionId?await db('SELECT name FROM member_sessions WHERE id=? AND expires>?',sessionId,now).first():null;
    let name=session?.name;
    if(route==='logout'){
      if(sessionId)await db('DELETE FROM member_sessions WHERE id=?',sessionId).run();
      cookie('');return send(200,{});
    }
    if(route==='login'||route==='register'){
      const registering=route==='register';
      if(typeof data.name!=='string'||typeof data.password!=='string')return send(400,'Geçersiz bilgi.');
      name=data.name.trim().normalize('NFKC').toLowerCase().replaceAll('i̇','i');
      if(!/^[-.a-z0-9_çğıöşü]{3,40}$/u.test(name)||data.password.length<10||data.password.length>128)
        return send(400,'Kullanıcı adı 3–40 karakter olmalı. Harf, rakam, nokta, tire veya alt çizgi kullan. Parola 10–128 karakter olmalı.');
      const ip=await hash(request.headers.get('CF-Connecting-IP')||'unknown');
      if(!await limit('auth:'+ip,60000,15) || (registering && !await limit('signup:'+ip,3600000,8)))
        return send(429,'Çok fazla deneme yaptın. Lütfen daha sonra tekrar dene.');
      const denied=()=>send(401,'Kullanıcı adı veya parola hatalı.');
      if(name===owner){
        if(registering)return send(409,'Bu kullanıcı adı alınmış.');
        if(await hash(data.password)!==env.OWNER_HASH)return denied();
      }else{
        const member=await db('SELECT salt,verifier FROM members WHERE name=?',name).first();
        const salt=member?.salt||crypto.randomUUID();
        const value=await verifier(data.password,salt,env.PASSWORD_PEPPER);
        if(registering){
          const inserted=await db('INSERT OR IGNORE INTO members(name,salt,verifier) VALUES(?,?,?)',name,salt,value).run();
          if(!inserted.meta.changes)return send(409,'Bu kullanıcı adı alınmış.');
        }else if(!member||!crypto.subtle.timingSafeEqual(encode(member.verifier),encode(value)))return denied();
      }
      const sid=crypto.randomUUID();
      await env.DB.batch([db('DELETE FROM member_sessions WHERE expires<? OR id=?',now,sessionId),
        db('INSERT INTO member_sessions(id,name,expires) VALUES(?,?,?)',await hash(sid),name,now+604800000)]);
      cookie(sid);
    }else if(!name || (data.account!==undefined && data.account!==name)){
      return send(401,'Oturum değişti. Tekrar giriş yap.');
    }
    if(route==='save'){
      if(data.account!==name||!valid(data.entries)||!Number.isInteger(data.rev))return send(400,'Geçersiz kayıt.');
      const json=JSON.stringify(data.entries);
      const result=name===owner
        ? await db('UPDATE journal SET entries=?,rev=rev+1 WHERE id=1 AND rev=?',json,data.rev).run()
        : await db('UPDATE members SET entries=?,rev=rev+1 WHERE name=? AND rev=?',json,name,data.rev).run();
      return result.meta.changes?send(200,{rev:data.rev+1}):send(409,'Diğer cihazda değişiklik var.');
    }
    const row=name===owner
      ? await env.DB.prepare('SELECT rev,entries FROM journal WHERE id=1').first()
      : await db('SELECT rev,entries FROM members WHERE name=?',name).first();
    const entries=JSON.parse(row.entries);
    if(route==='analysis'){
      const counts={};
      const days=Array.from({length:7},(_,i)=>entries[new Date(Date.parse(data.end)-86400000*i).toISOString().slice(0,10)]).filter(Boolean);
      for(const [key,label] of [[6,'Yoga'],[7,'Meditasyon'],[8,'Egzersiz'],[32,'Yürüyüş']]){
        const answers=days.filter(d=>['EVET','HAYIR'].includes(d[key]));
        if(answers.length)counts[label]=answers.filter(d=>d[key]==='EVET').length+'/'+answers.length;
      }
      if(!Object.keys(counts).length)return send(422,'Henüz yanıt yok.');
      if(!await limit('analysis:'+name,86400000,10))return send(429,'Günlük sınır doldu.');
      const text=await question(env,'Son 7 gün için evet sayısı / yanıt sayısı verildi. Yalnızca bir pratiğe ilişkin kısa, destekleyici, açık uçlu tek bir Türkçe soru yaz. Sayı verme, sağlık önerisi yapma.',JSON.stringify(counts));
      const prompt=text.split('?')[0].trim();
      const fallback=Object.keys(counts).length>1 ? 'Bu hafta hangi pratiğe yeniden zaman ayırmak istersin, neden?' : Object.keys(counts)[0]+' için günün hangi anında kendine küçük bir alan açabilirsin?';
      return send(200,{text:text.includes('?') && !/[.!0-9]/.test(prompt) && prompt.length>10 ? prompt+'?' : fallback});
    }
    if(!['login','register','session'].includes(route))return send(404,'Geçersiz işlem.');
    return send(200,{name,entries,rev:row.rev});
  }catch(e){
    const reason=String(e.message).match(/^(?:[0-9]{3,6}|format:[a-zA-Z_,]*)/);
    return send(503,'Servis şu an yanıt veremiyor. '+(reason?.[0]||e.name))
  }
}};
