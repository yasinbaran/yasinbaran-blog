(async () => {
  const cards = document.querySelector('#cards');
  const guide = document.querySelector('#guide');
  const href = code => 'rehber.html?ulke=' + code;
  const fold = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ı','i');
  const external = (url, label) => {
    const link = document.createElement('a');
    link.href = url;
    link.textContent = label + ' ↗';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  };
  try {
    const data = await (await fetch('guides.json')).json();
    const codes = Object.keys(data).sort((a,b)=>data[a].name.localeCompare(data[b].name,'tr'));
    if (cards) {
      const filter = document.querySelector('#filter');
      const render = () => {
        cards.replaceChildren();
        for (const code of codes) {
          const g=data[code];
          if (!fold([g.name,...(g.aliases||[]),g.city,...g.days.flat()].join(' ')).includes(fold(filter.value.trim()))) continue;
          const card=document.createElement('a');
          card.href=href(code);
          card.innerHTML='<img loading="lazy" alt=""><div><small></small><h3></h3><span></span></div>';
          card.querySelector('img').src='covers/'+code+'.webp';
          card.querySelector('small').textContent=g.city+' · '+g.days.length+' gün';
          card.querySelector('h3').textContent=g.name+' ↗';
          card.querySelector('span').textContent=g.title;
          cards.append(card);
        }
        if(!cards.childElementCount) cards.textContent='Sonuç bulunamadı. Başka bir şehir veya ülke dene.';
      };
      filter.oninput=render;
      render();
      return;
    }
    const code=new URLSearchParams(location.search).get('ulke');
    if (!codes.includes(code)) {guide.textContent='Bu ülkenin rehberi bulunamadı.';return}
    const g=data[code];
    document.title=g.name+' gezi rehberi — Yasin Baran';
    guide.innerHTML='<header><small></small><h1></h1><p></p></header><figure><img><figcaption></figcaption></figure><h2>Örnek rota</h2><div id="days"></div><nav class="tools"></nav>';
    guide.querySelector('small').textContent=g.days.length+' GÜN · '+(g.days.length*2)+' DURAK';
    guide.querySelector('h1').textContent=g.name;
    guide.querySelector('p').textContent=g.title;
    const photo=guide.querySelector('img');
    photo.src='covers/'+code+'.webp';
    photo.alt=g.city+' · '+g.name;
    guide.querySelector('figcaption').append(external(g.photo,'Fotoğraf · '+g.author),' · ',external(g.licenseUrl,g.license),' · Wikimedia Commons, web için boyutlandırıldı');
    if (g.highlight) {
      const note=document.createElement('p');
      note.append(external(g.highlight,'Instagram’da '+g.name+' hikâyelerim'));
      guide.querySelector('figure').after(note);
    }
    if (g.visitedPlaces?.length) {
      const section = document.createElement('section');
      const title = document.createElement('h2');
      title.textContent = 'Gezdiğim yerler';
      section.append(title);
      for (const place of g.visitedPlaces) {
        const row = document.createElement('p');
        row.textContent = place.name;
        if (place.post && /^https:\/\/www\.instagram\.com\/(?:p|reel|stories\/highlights)\/[a-zA-Z0-9_-]+\/?$/.test(place.post))
          row.append(' · ', external(place.post,'Instagram’da gör'));
        section.append(row);
      }
      guide.querySelector('figure').after(section);
    }
    if(code==='UKR'){
      const warning=document.createElement('aside');
      warning.append('Savaş nedeniyle bu plan yalnızca geleceğe yönelik bir taslaktır. Seyahat kararı öncesinde ',external('https://www.gov.uk/foreign-travel-advice/ukraine','güncel güvenlik uyarılarını incele'));
      guide.querySelector('figure').before(warning);
    }
    g.days.forEach(([city,first,last,description],i)=>{
      const section=document.createElement('section');
      section.innerHTML='<small></small><h3></h3><p></p>';
      section.querySelector('small').textContent=(i+1)+'. GÜN · '+city;
      const place=p=>[p,city,g.name].filter((v,i,a)=>a.indexOf(v)===i).join(', ');
      const point=p=>external('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place(p)),p);
      section.querySelector('h3').append(point(first),' → ',point(last));
      section.querySelector('p').textContent=description;
      const params=new URLSearchParams({api:'1',origin:place(first),destination:place(last),travelmode:'walking'});
      section.append(external('https://www.google.com/maps/dir/?'+params,'Google Maps’te yürüyüş rotası'));
      guide.querySelector('#days').append(section);
    });
    const nav=guide.querySelector('nav');
    nav.append('Rotalar günlük yürüyüşler içindir. Şehirler arası ulaşımı ve ziyaret saatlerini ayrıca kontrol et.');
    const next=document.createElement('a');
    const nextCode=codes[(codes.indexOf(code)+1)%codes.length];
    next.href=href(nextCode);
    next.textContent='Sonraki rehber · '+data[nextCode].name+' →';
    nav.append(next);
  } catch { (cards||guide).textContent='Rehber yüklenemedi. Sayfayı yenileyip tekrar dene.' }
})();
