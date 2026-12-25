// Ülke rehberinin altındaki okur önerileri. Yeni öneri, Günlük'te onaylanınca görünür.
window.readerComments=(box,code)=>{
  const kinds=['Yer','Yemek','Rota'];
  const call=async(route,data)=>{
    const response=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw Object.assign(Error(result.error||''),{shown:!!result.error});
    return result;
  };
  box.innerHTML='<h2>Okur önerileri</h2><p class="comment-lead"></p><div class="comment-list" aria-live="polite"></div>'+
    '<form class="comment-form"><h3></h3><fieldset><legend>Ne öneriyorsun?</legend><div class="comment-kinds"></div></fieldset>'+
    '<label>Adın<input name="author" required minlength="2" maxlength="40" autocomplete="nickname"></label>'+
    '<label>Önerin<textarea name="body" required minlength="10" maxlength="1000" rows="4"></textarea></label>'+
    '<label class="comment-trap" aria-hidden="true">Bu alanı boş bırak<input name="site" tabindex="-1" autocomplete="off"></label>'+
    '<p class="comment-note">Adın ve önerin onaylanınca herkese açık yayınlanır. E-posta istenmez. <a>Gizlilik</a></p>'+
    '<button class="comment-send">Öneriyi gönder</button><p class="comment-state" role="status"></p></form>';
  const find=selector=>box.querySelector(selector), form=find('form'), list=find('.comment-list'), state=find('.comment-state');
  find('.comment-note a').href='../gizlilik.html';
  kinds.forEach((kind,i)=>{
    const label=document.createElement('label'), input=document.createElement('input');
    Object.assign(input,{type:'radio',name:'kind',value:kind,checked:!i});
    label.append(input,kind);
    find('.comment-kinds').append(label);
  });
  let city, comments, failed=false;
  const draw=()=>{
    list.replaceChildren();
    find('.comment-lead').textContent=city+' için sevdiğin bir yer, lezzet veya rota varsa diğer gezginlerle paylaş.';
    find('form h3').textContent=city+' için öneri yaz';
    if(failed){list.textContent='Öneriler şu an yüklenemedi.';return}
    if(!comments)return;
    const mine=comments.filter(comment=>comment.city===city);
    if(!mine.length){list.textContent=city+' için henüz öneri yok. İlkini sen yazabilirsin.';return}
    for(const comment of mine){
      const card=document.createElement('article'), head=document.createElement('p'), kind=document.createElement('span'), name=document.createElement('strong'), day=document.createElement('time'), text=document.createElement('p');
      kind.textContent=comment.kind;name.textContent=comment.author;text.textContent=comment.body;
      day.dateTime=new Date(comment.created).toISOString();
      day.textContent=new Date(comment.created).toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'});
      head.append(kind,name,day);card.append(head,text);list.append(card);
    }
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    const button=find('.comment-send');
    button.disabled=true;state.textContent='Gönderiliyor…';
    try{
      await call('comment',{country:code,city,...Object.fromEntries(new FormData(form))});
      form.elements.body.value='';
      state.textContent='Teşekkürler. Önerin onaylanınca burada görünecek.';
    }catch(error){state.textContent=error.shown?error.message:'Gönderilemedi. Yazdıkların duruyor, birazdan tekrar dene.'}
    finally{button.disabled=false}
  };
  call('comments',{country:code}).then(result=>{comments=result.comments}).catch(()=>{failed=true}).finally(()=>{if(city)draw()});
  return name=>{if(name!==city){city=name;state.textContent='';draw()}};
};
