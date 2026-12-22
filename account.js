window.journalAccount = refresh => {
  const el = id => document.getElementById(id);
  if (location.protocol === 'https:' && location.port === '8788') el('signin').querySelector('[value=register]').hidden = true;
  const status = text => el('state').textContent = text;
  const privacy = document.querySelector('.privacy-note');
  const panel = document.querySelector('.tracker-panel');
  let user, entries, rev, generation = 0, analysis = 0;
  let dirty = false, busy = false, failed = false;
  async function api(route, body = {}) {
    const response = await fetch('/api/' + route, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...body, account:user}),
      signal:AbortSignal.timeout(route === 'analysis' ? 250000 : 10000)
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error), {code:response.status});
    return result;
  }
  function clearAnalysis() {
    analysis++;
    el('insight').textContent = '';
    el('analyze').disabled = false;
  }
  function load(data) {
    if (user !== data?.name) {
      for (const id of ['metrics','habits','calendar']) el(id).replaceChildren();
      el('status-message').textContent = '';
      el('backup').value = '';
    }
    user = data?.name;
    entries = data?.entries;
    rev = data?.rev;
    dirty = failed = false;
    el('resolve').hidden = true;
    el('signin').hidden = !!user;
    el('signout').hidden = el('ai').hidden = !user;
    el('identity').textContent = user ? 'Günlüğüm · '+user : 'Misafir günlüğü';
    privacy.textContent = user ? 'Kayıtlar Mac’teki hesabında saklanır.' : 'Kayıtlar yalnızca bu tarayıcıda saklanır.';
    status(user ? 'Senkronize · Bu Mac’te' : 'Cihazlar arasında eşitlemek için giriş yap. Misafir kayıtların ayrı kalır.');
    clearAnalysis();
    refresh();
  }
  async function syncNow() {
    if (!user || busy || failed) return;
    busy = true;
    const saving = dirty, version = generation;
    try {
      const data = await api(saving ? 'save' : 'session', saving ? {entries,rev} : {});
      if (saving) {
        rev = data.rev;
        if (version === generation) dirty = false;
      } else if (!dirty && data.rev !== rev) {
        load(data);
      }
      if (!dirty) status('Senkronize · Bu Mac’te');
    } catch (error) {
      if(error.code===401 && !dirty){load(null);return}
      failed = true;
      el('resolve').hidden = false;
      status((error.code ? error.message : 'Sunucuya ulaşılamadı.') +
        (dirty ? ' Değişiklikler gönderilmedi. Sayfayı kapatmadan önce aşağıdan yedek indir.' : ' Eşitleme durdu.'));
    } finally {
      busy = false;
      if (dirty && !failed) syncNow();
    }
  }
  el('retry').onclick = () => {failed=false; el('resolve').hidden=true; syncNow()};
  el('remote').onclick = async () => {
    if (dirty && !confirm('Gönderilmemiş düzenlemeleri bırakıp sunucudaki günlüğü açmak istiyor musun?')) return;
    panel.inert = true;
    try {load(await api('session'))} catch {status('Bağlantını kontrol et. Oturum süren dolduysa yedek indirip tekrar giriş yap.')}
    finally {panel.inert=false}
  };
  el('signin').onsubmit = async event => {
    event.preventDefault();
    const form = event.target;
    form.inert = panel.inert = true;
    try {
      load(await api(event.submitter?.value || 'login',{name:form.elements.user.value.trim(),password:form.elements.pass.value}));
      form.reset();
      localStorage.setItem('journal-account-event',crypto.randomUUID());
    } catch(error) {status(error.code ? error.message : 'Sunucuya ulaşılamadı.')}
    finally {form.inert=panel.inert=false}
  };
  el('signout').onclick = async () => {
    if (dirty) return status('Gönderilmemiş kayıt var. Önce eşitle veya yedek indir.');
    if (busy) return;
    busy = panel.inert = true;
    try {await api('logout');load(null);localStorage.setItem('journal-account-event',crypto.randomUUID())} catch {status('Çıkış tamamlanamadı.')}
    finally {busy=panel.inert=false}
  };
  el('analyze').onclick = async () => {
    if (dirty || failed) return status('Analiz için önce günlüğü eşitle.');
    const id = ++analysis;
    el('analyze').disabled = true;
    const end = el('selected-date').value;
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(Date.parse(end) - i * 86400000).toISOString().slice(0,10);
      if (entries[date] && Object.keys(entries[date]).length) days.push(entries[date]);
    }
    const practices = [[6,'yoga yaptın'],[7,'meditasyona zaman ayırdın'],[8,'başka bir egzersiz yaptın'],[32,'yürüyüşe çıktın']];
    const parts = [];
    let answered = false;
    for (const [key,verb] of practices) {
      const count = days.filter(day => day[key] === 'EVET').length;
      if (days.some(day => day[key])) answered = true;
      if (count) parts.push(count+' gün '+verb);
    }
    const minutes = days.reduce((sum,d) => sum + (d[7] === 'EVET' && Number(d['7.duration']) > 0 ? Number(d['7.duration']) : 0),0);
    const join = list => list.length < 2 ? list.join('') : list.slice(0,-1).join(', ')+' ve '+list.at(-1);
    const first = days.length === 7 ? 'Bu hafta her gün kendine dönüp günlüğünü açtın.' :
      'Son 7 günün '+days.length+' gününde kendine zaman ayırıp günlüğüne yazdın.';
    const detail = parts.length ? join(parts)+'.' : '';
    const time = minutes ? 'Kaydettiğin meditasyon süresi toplam '+minutes.toLocaleString('tr-TR')+' dakika.' : '';
    const encouragement = days.length === 7 ? 'Bir hafta boyunca her gün kendine bu alanı açman kutlamaya değer.' :
      parts.length ? 'Kendine ayırdığın bu anların her biri değerli. Yarın da sana iyi gelen birine birkaç dakika ayırabilirsin.' :
      'Nasıl bir hafta geçirdiğini fark etmek de bir adım. Bugün birkaç sakin nefesle başlayabilirsin.';
    const summary = days.length ? [first,detail,time,encouragement].filter(Boolean).join(' ') :
      'Bu hafta için henüz kaydın yok. Bugün tek bir soruyla başlayabilirsin.';
    const output = el('insight');
    output.textContent = summary;
    if (!answered) {
      el('analyze').disabled = false;
      return;
    }
    output.textContent += '\n\nQwen haftana özel bir soru hazırlıyor…';
    try {
      const result = await api('analysis',{end});
      const question = result.text.replace(/^\d+ gün kayıt tuttun\. /,'');
      if (id === analysis) output.textContent = summary+'\n\nBir an durup düşün · '+question;
    } catch(error) {
      if (id === analysis) output.textContent = summary+'\n\nYerel model şu anda soru üretemedi.';
    } finally {if (id === analysis) el('analyze').disabled=false}
  };
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=''}});
  window.addEventListener('storage',event=>{
    if(event.key==='journal-account-event'){
      panel.inert=true;
      dirty=false;
      location.reload();
    }
  });
  window.addEventListener('pageshow',event=>{if(event.persisted) location.reload()});
  panel.inert = true;
  api('session').then(load).catch(error=>{
    if (error.code === 401) load(null);
    else return;
  }).finally(()=>{
    panel.inert = false;
    el('account').hidden = !el('state').textContent;
  });
  setInterval(()=>{if(!document.hidden)syncNow()},4000);
  window.addEventListener('focus',syncNow);
  return {
    active:()=>!!user, read:()=>entries, clearAnalysis,
    write:data=>{
      entries=data;
      generation++;
      dirty=true;
      if(!failed) status('Eşitleniyor…');
      syncNow();
    }
  };
};
