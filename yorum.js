// Ülke rehberinin altındaki okur önerileri. Yeni öneri, Günlük'te onaylanınca görünür.
window.readerComments=(box,code)=>{
  const kinds=['Yer','Yemek','Rota'];
  const call=async(route,data)=>{
    const response=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw Object.assign(Error(result.error||''),{shown:!!result.error});
    return result;
  };
  box.innerHTML='<h2>'+t('Okur önerileri')+'</h2><p class="comment-lead"></p><div class="comment-list" aria-live="polite"></div>'+
    '<form class="comment-form"><h3></h3><fieldset><legend>'+t('Ne öneriyorsun?')+'</legend><div class="comment-kinds"></div></fieldset>'+
    '<label>'+t('Adın')+'<input name="author" required minlength="2" maxlength="40" autocomplete="nickname"></label>'+
    '<label>'+t('Önerin')+'<textarea name="body" required minlength="10" maxlength="1000" rows="4"></textarea></label>'+
    '<label class="comment-trap" aria-hidden="true">'+t('Bu alanı boş bırak')+'<input name="site" tabindex="-1" autocomplete="off"></label>'+
    '<p class="comment-note">'+t('Adın ve önerin onaylanınca herkese açık yayınlanır. E-posta istenmez.')+' <a>'+t('Gizlilik')+'</a></p>'+
    '<button class="comment-send">'+t('Öneriyi gönder')+'</button><p class="comment-state" role="status"></p></form>';
  const find=selector=>box.querySelector(selector), form=find('form'), list=find('.comment-list'), state=find('.comment-state');
  find('.comment-note a').href='../'+siteBase+'gizlilik.html';
  kinds.forEach((kind,i)=>{
    const label=document.createElement('label'), input=document.createElement('input');
    Object.assign(input,{type:'radio',name:'kind',value:kind,checked:!i});
    label.append(input,t(kind));
    find('.comment-kinds').append(label);
  });
  let city, comments, failed=false;
  const draw=()=>{
    list.replaceChildren();
    find('.comment-lead').textContent=t('{city} için sevdiğin bir yer, lezzet veya rota varsa diğer gezginlerle paylaş.',{city:tCity(city,code)});
    find('form h3').textContent=t('{city} için öneri yaz',{city:tCity(city,code)});
    if(failed){list.textContent=t('Öneriler şu an yüklenemedi.');return}
    if(!comments)return;
    const mine=comments.filter(comment=>comment.city===city);
    if(!mine.length){list.textContent=t('{city} için henüz öneri yok. İlkini sen yazabilirsin.',{city:tCity(city,code)});return}
    for(const comment of mine){
      const card=document.createElement('article'), head=document.createElement('p'), kind=document.createElement('span'), name=document.createElement('strong'), day=document.createElement('time'), text=document.createElement('p');
      kind.textContent=t(comment.kind);name.textContent=comment.author;text.textContent=comment.translated||comment.body;
      day.dateTime=new Date(comment.created).toISOString();
      day.textContent=new Date(comment.created).toLocaleDateString(siteLang==='en'?'en-GB':siteLang,{day:'numeric',month:'long',year:'numeric'});
      head.append(kind,name,day);card.append(head,text);
      if(comment.translated){
        const note=document.createElement('p'), swap=document.createElement('button');
        let original=false;
        note.className='comment-origin';swap.type='button';swap.textContent=t('Aslını göster');
        swap.onclick=()=>{
          original=!original;
          text.textContent=original?comment.body:comment.translated;
          swap.textContent=t(original?'Çeviriyi göster':'Aslını göster');
        };
        note.append(t('Otomatik çeviri')+' · ',swap);card.append(note);
      }list.append(card);
    }
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    const button=find('.comment-send');
    button.disabled=true;state.textContent=t('Gönderiliyor…');
    try{
      await call('comment',{country:code,city,...Object.fromEntries(new FormData(form))});
      form.elements.body.value='';
      state.textContent=t('Teşekkürler. Önerin onaylanınca burada görünecek.');
    }catch(error){state.textContent=t(error.shown?error.message:'Gönderilemedi. Yazdıkların duruyor, birazdan tekrar dene.')}
    finally{button.disabled=false}
  };
  call('comments',{country:code,lang:siteLang}).then(result=>{comments=result.comments}).catch(()=>{failed=true}).finally(()=>{if(city)draw()});
  return name=>{if(name!==city){city=name;state.textContent='';draw()}};
};
