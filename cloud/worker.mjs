const model = '@cf/ibm-granite/granite-4.0-h-micro';
const hash = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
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
  if(request.method!=='POST'||request.headers.get('origin')!==url.origin||request.headers.get('content-type')!=='application/json')return send(403,'İzin yok.');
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
    if(route==='logout'){
      if(id)await db('DELETE FROM sessions WHERE id=?',await hash(id)).run();
      cookie('');return send(200,{});
    }
    if(route==='login'){
      if(!await limit('login',60000,15))return send(429,'Bir dakika sonra tekrar dene.');
      if(data.name!=='baranlarinyasin'||typeof data.password!=='string'||await hash(data.password)!==env.OWNER_HASH)return send(401,'Kullanıcı adı veya parola hatalı.');
      const sid=crypto.randomUUID();
      await env.DB.batch([db('DELETE FROM sessions WHERE expires<?',now),db('INSERT INTO sessions VALUES(?,?)',await hash(sid),now+604800000)]);
      cookie(sid);
    }else if(!id||!await db('SELECT 1 FROM sessions WHERE id=? AND expires>?',await hash(id),now).first())return send(401,'Tekrar giriş yap.');
    if(route==='save'){
      if(!valid(data.entries)||!Number.isInteger(data.rev))return send(400,'Geçersiz kayıt.');
      const result=await db('UPDATE journal SET entries=?,rev=rev+1 WHERE id=1 AND rev=?',JSON.stringify(data.entries),data.rev).run();
      return result.meta.changes?send(200,{rev:data.rev+1}):send(409,'Diğer cihazda değişiklik var.');
    }
    const row=await env.DB.prepare('SELECT rev,entries FROM journal WHERE id=1').first();
    const entries=JSON.parse(row.entries);
    if(route==='analysis'){
      const counts={};
      const days=Array.from({length:7},(_,i)=>entries[new Date(Date.parse(data.end)-86400000*i).toISOString().slice(0,10)]).filter(Boolean);
      for(const [key,label] of [[6,'Yoga'],[7,'Meditasyon'],[8,'Egzersiz'],[32,'Yürüyüş']]){
        const answers=days.filter(d=>['EVET','HAYIR'].includes(d[key]));
        if(answers.length)counts[label]=answers.filter(d=>d[key]==='EVET').length+'/'+answers.length;
      }
      if(!Object.keys(counts).length)return send(422,'Henüz yanıt yok.');
      if(!await limit('analysis',86400000,30))return send(429,'Günlük sınır doldu.');
      const text=await question(env,'Son 7 gün için evet sayısı / yanıt sayısı verildi. Yalnızca bir pratiğe ilişkin kısa, destekleyici, açık uçlu tek bir Türkçe soru yaz. Sayı verme, sağlık önerisi yapma.',JSON.stringify(counts));
      const prompt=text.split('?')[0].trim();
      const fallback=Object.keys(counts).length>1 ? 'Bu hafta hangi pratiğe yeniden zaman ayırmak istersin, neden?' : Object.keys(counts)[0]+' için günün hangi anında kendine küçük bir alan açabilirsin?';
      return send(200,{text:text.includes('?') && !/[.!0-9]/.test(prompt) && prompt.length>10 ? prompt+'?' : fallback});
    }
    if(!['login','session'].includes(route))return send(404,'Geçersiz işlem.');
    return send(200,{name:'baranlarinyasin',entries,rev:row.rev});
  }catch(e){
    const reason=String(e.message).match(/^(?:[0-9]{3,6}|format:[a-zA-Z_,]*)/);
    return send(503,'Servis şu an yanıt veremiyor. '+(reason?.[0]||e.name))
  }
}};
