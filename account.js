window.journalAccount = refresh => {
  const el = id => document.getElementById(id);
  // Eski adres, tarayıcıda kalan hesapsız günlükler taşınabilsin diye açık duruyor.
  el('moved').hidden = !location.hostname.endsWith('.workers.dev');
  const lan = location.protocol === 'https:' && location.port === '8788';
  let mode = 'login';
  function setMode(next) {
    mode = next;
    const form = el('signin');
    for (const part of form.querySelectorAll('[data-for]')) part.hidden = part.dataset.for !== mode;
    for (const button of form.querySelectorAll('[data-mode]')) button.hidden = button.dataset.mode === mode || (lan && button.dataset.mode === 'register');
    form.elements.code.required = mode === 'recover';
    form.elements.consent.required = mode === 'register';
    form.elements.pass.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    el('pass-label').textContent = t(mode === 'recover' ? 'Yeni parola · en az 10 karakter' : 'Parola · en az 10 karakter');
    el('submit').textContent = t({login:'Giriş yap',register:'Kayıt ol',recover:'Parolayı sıfırla'}[mode]);
  }
  function showCode(code) {
    el('code').textContent = code || '';
    el('code-box').hidden = !code;
    if (code) el('code').focus();
  }
  const status = text => el('state').textContent = text;
  // Sunucu Türkçe yanıt verir. Sonuna teknik ayrıntı eklenmişse yalnızca ilk cümle çevrilir.
  const reason = text => window.DIL?.[text] ?? text.replace(/^.*?\.(?= )/,t);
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
    if (!response.ok) throw Object.assign(new Error(result.error && reason(result.error)), {code:response.status});
    return result;
  }
  function clearAnalysis() {
    analysis++;
    el('insight').textContent = '';
    el('analyze').disabled = false;
  }
  function load(data) {
    if (user !== data?.name || data?.code) showCode(data?.code);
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
    el('manage').hidden = !data?.member;
    el('review').hidden = !user || data.member;
    el('comments').replaceChildren();
    el('review-count').textContent = '';
    if (user && !data.member) review();
    el('no-code').hidden = !!data?.recovery;
    if (!user) {
      el('manage').open = false;
      for (const form of el('manage').querySelectorAll('form')) form.reset();
    }
    setMode('login');
    el('identity').textContent = user ? t('Günlüğüm')+' · '+user : t('Misafir günlüğü');
    privacy.textContent = t(user ? 'Kayıtlar Mac’teki hesabında saklanır.' : 'Kayıtlar yalnızca bu tarayıcıda saklanır.');
    status(t(user ? 'Senkronize · Bu Mac’te' : 'Cihazlar arasında eşitlemek için giriş yap. Misafir kayıtların ayrı kalır.'));
    clearAnalysis();
    refresh();
  }
  // Okur önerilerini yalnızca site sahibi görür ve onaylar.
  async function review(change = {}) {
    try {
      const {comments} = await api('review',change);
      const waiting = comments.filter(comment => !comment.approved).length;
      el('review-count').textContent = waiting ? ' · '+t('{n} bekliyor',{n:waiting}) : '';
      el('comments').replaceChildren(...comments.map(comment => {
        const row = document.createElement('div'), head = document.createElement('p'), body = document.createElement('p'), actions = document.createElement('p');
        head.append(Object.assign(document.createElement('strong'),{textContent:comment.author}),' · '+comment.city+' · '+t(comment.kind)+' · '+new Date(comment.created).toLocaleDateString(siteLocale)+(comment.approved ? ' · '+t('Yayında') : ''));
        body.textContent = comment.body;
        for (const [action,label] of comment.approved ? [['delete','Sil']] : [['approve','Yayınla'],['delete','Sil']]) {
          const button = Object.assign(document.createElement('button'),{type:'button',textContent:t(label)});
          button.onclick = () => {if (action !== 'delete' || confirm(t('Bu öneri kalıcı olarak silinsin mi?'))) review({id:comment.id,action})};
          actions.append(button,' ');
        }
        row.append(head,body,actions);
        return row;
      }));
      if (!comments.length) el('comments').textContent = t('Henüz öneri yok.');
    } catch(error) {el('comments').textContent = t('Öneriler yüklenemedi. Sayfayı yenile.')}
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
      if (!dirty) status(t('Senkronize · Bu Mac’te'));
    } catch (error) {
      if(error.code===401 && !dirty){load(null);return}
      failed = true;
      el('resolve').hidden = false;
      status((error.code ? error.message : t('Sunucuya ulaşılamadı.')) +
        ' ' + t(dirty ? 'Değişiklikler gönderilmedi. Sayfayı kapatmadan önce aşağıdan yedek indir.' : 'Eşitleme durdu.'));
    } finally {
      busy = false;
      if (dirty && !failed) syncNow();
    }
  }
  el('retry').onclick = () => {failed=false; el('resolve').hidden=true; syncNow()};
  el('remote').onclick = async () => {
    if (dirty && !confirm(t('Gönderilmemiş düzenlemeleri bırakıp sunucudaki günlüğü açmak istiyor musun?'))) return;
    panel.inert = true;
    try {load(await api('session'))} catch {status(t('Bağlantını kontrol et. Oturum süren dolduysa yedek indirip tekrar giriş yap.'))}
    finally {panel.inert=false}
  };
  el('signin').onsubmit = async event => {
    event.preventDefault();
    const form = event.target;
    form.inert = panel.inert = true;
    const fields = form.elements;
    try {
      load(await api(mode,{name:fields.user.value.trim(),password:fields.pass.value,code:fields.code.value,consent:fields.consent.checked}));
      form.reset();
      localStorage.setItem('journal-account-event',crypto.randomUUID());
    } catch(error) {status(error.code ? error.message : t('Sunucuya ulaşılamadı.'))}
    finally {form.inert=panel.inert=false}
  };
  for (const button of el('signin').querySelectorAll('[data-mode]')) button.onclick = () => {
    setMode(button.dataset.mode);
    status('');
    el('signin').elements.user.focus();
  };
  el('copy-code').onclick = async () => {
    try {await navigator.clipboard.writeText(el('code').textContent);status(t('Kod kopyalandı.'))}
    catch {getSelection().selectAllChildren(el('code'));status(t('Kodu seçtim, elle kopyala.'))}
  };
  el('code-saved').onclick = () => {showCode();status(t('Kurtarma kodu gizlendi.'))};
  for (const form of el('manage').querySelectorAll('form')) form.onsubmit = async event => {
    event.preventDefault();
    const action = form.dataset.action;
    if (busy) return status(t('Eşitleme sürüyor. Birazdan tekrar dene.'));
    if (action !== 'delete' && dirty) return status(t('Gönderilmemiş kayıt var. Önce eşitle veya yedek indir.'));
    if (action === 'delete' && !confirm(t('“{name}” hesabı ve bütün günlük kayıtları silinsin mi? Bu işlem geri alınamaz.',{name:user}))) return;
    busy = panel.inert = form.inert = true;
    try {
      const result = await api(action,Object.fromEntries(new FormData(form)));
      form.reset();
      if (action === 'delete') {
        load(null);
        localStorage.setItem('journal-account-event',crypto.randomUUID());
        status(t('Hesabın ve günlüğün silindi.'));
      } else if (action === 'recovery') {
        el('no-code').hidden = true;
        showCode(result.code);
        status(t('Yeni kurtarma kodu hazır.'));
      } else status(t('Parolan değişti. Diğer cihazlardaki oturumlar kapandı.'));
    } catch(error) {status(error.code ? error.message : t('Sunucuya ulaşılamadı.'))}
    finally {busy=panel.inert=form.inert=false}
  };
  el('signout').onclick = async () => {
    if (dirty) return status(t('Gönderilmemiş kayıt var. Önce eşitle veya yedek indir.'));
    if (busy) return;
    busy = panel.inert = true;
    try {await api('logout');load(null);localStorage.setItem('journal-account-event',crypto.randomUUID())} catch {status(t('Çıkış tamamlanamadı.'))}
    finally {busy=panel.inert=false}
  };
  el('analyze').onclick = async () => {
    if (dirty || failed) return status(t('Analiz için önce günlüğü eşitle.'));
    const id = ++analysis;
    el('analyze').disabled = true;
    const end = el('selected-date').value;
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(Date.parse(end) - i * 86400000).toISOString().slice(0,10);
      if (entries[date] && Object.keys(entries[date]).length) days.push(entries[date]);
    }
    const practices = [[6,'{n} gün yoga yaptın'],[7,'{n} gün meditasyona zaman ayırdın'],[8,'{n} gün başka bir egzersiz yaptın'],[32,'{n} gün yürüyüşe çıktın']];
    const parts = [];
    let answered = false;
    for (const [key,verb] of practices) {
      const count = days.filter(day => day[key] === 'EVET').length;
      if (days.some(day => day[key])) answered = true;
      if (count) parts.push(t(verb,{n:count}));
    }
    const minutes = days.reduce((sum,d) => sum + (d[7] === 'EVET' && Number(d['7.duration']) > 0 ? Number(d['7.duration']) : 0),0);
    const first = days.length === 7 ? t('Bu hafta her gün kendine dönüp günlüğünü açtın.') :
      t('Son 7 günün {n} gününde kendine zaman ayırıp günlüğüne yazdın.',{n:days.length});
    const detail = parts.length ? t('{list}.',{list:new Intl.ListFormat(siteLocale).format(parts)}) : '';
    const time = minutes ? t('Kaydettiğin meditasyon süresi toplam {n} dakika.',{n:minutes.toLocaleString(siteLocale)}) : '';
    const encouragement = t(days.length === 7 ? 'Bir hafta boyunca her gün kendine bu alanı açman kutlamaya değer.' :
      parts.length ? 'Kendine ayırdığın bu anların her biri değerli. Yarın da sana iyi gelen birine birkaç dakika ayırabilirsin.' :
      'Nasıl bir hafta geçirdiğini fark etmek de bir adım. Bugün birkaç sakin nefesle başlayabilirsin.');
    const summary = days.length ? [first,detail,time,encouragement].filter(Boolean).join(' ') :
      t('Bu hafta için henüz kaydın yok. Bugün tek bir soruyla başlayabilirsin.');
    const output = el('insight');
    output.textContent = summary;
    if (!answered) {
      el('analyze').disabled = false;
      return;
    }
    output.textContent += '\n\n'+t('Qwen haftana özel bir soru hazırlıyor…');
    try {
      const result = await api('analysis',{end,lang:siteLang});
      const question = result.text.replace(/^\d+ gün kayıt tuttun\. /,'');
      if (id === analysis) output.textContent = summary+'\n\n'+t('Bir an durup düşün')+' · '+question;
    } catch(error) {
      if (id === analysis) output.textContent = summary+'\n\n'+t('Yerel model şu anda soru üretemedi.');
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
      if(!failed) status(t('Eşitleniyor…'));
      syncNow();
    }
  };
};
