(async () => {
  const cards = document.querySelector('#cards');
  const guide = document.querySelector('#guide');
  // Ülke sayfaları kendi dil klasöründe, veri dosyaları sitenin kökünde durur.
  const pages = guide?.dataset.root || '', root = pages + siteBase;
  const fold = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ı','i');
  const external = (url, label) => {
    const link = document.createElement('a');
    link.href = url;
    link.textContent = label + ' ↗';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  };
  // Şehir sayfasında harita adresi değiştirmez, büyük harita ülke sayfasında açılır.
  let cityHome='';
  const standalone=new URLSearchParams(location.search).get('mod')==='harita';
  // Açık renkli iğnede beyaz sayı okunmuyor.
  const pinText=color=>color==='#F57C00'?'#1d241f':'white';
  const slug=label=>fold(label).replaceAll(' ','-');
  // Google Haritalar bir listede en fazla 20 yer açar; tüm noktalarda her kategoriden sırayla alınır.
  const LISTED=20;
  function googleList(groups,ids){
    const queues=groups.map(group=>group[2].map(place=>ids[place[0]]).filter(Boolean)),picked=[];
    for(let i=0;queues.some(queue=>i<queue.length);i++)for(const queue of queues)if(i<queue.length)picked.push(queue[i]);
    return {total:picked.length,ids:picked.slice(0,LISTED)};
  }
  function cityMap(body,{city,groups,mid,top,tour,days},initial,ids={},town=city,code=''){
    body.innerHTML='<div class="atlas"><strong>Yasin Baran Maps</strong><div class="map-picks"></div><div class="atlas-view"><div class="atlas-map"></div><div class="atlas-list"></div></div></div>';
    const filters=body.querySelector('.map-picks');
    const actions=document.createElement('div');
    actions.className='atlas-actions';
    const search=query=>'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query});
    const open=standalone?document.createElement('a'):external('#','');
    const limit=document.createElement('small');
    limit.textContent=t('Google Maps en fazla {n} yer açar, hepsi aşağıdaki haritada.',{n:LISTED});
    actions.append(open,limit);
    filters.after(actions);
    const list=body.querySelector('.atlas-list');
    const map=L.map(body.querySelector('.atlas-map'),{scrollWheelZoom:false,zoomSnap:0.25,zoomControl:false});
    L.control.zoom({zoomInTitle:t('Yakınlaştır'),zoomOutTitle:t('Uzaklaştır')}).addTo(map);
    const canvas=map.getContainer();
    canvas.setAttribute('role','region');
    canvas.setAttribute('aria-label',t('{city} haritası. Mekânlar yanındaki listede.',{city:town}));
    canvas.addEventListener('keydown',event=>{if(event.key==='Escape')map.closePopup()});
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
    if(document.getElementById('cevrimdisi')){
      // İnternetsiz açılabilen sayfada harita boş kalınca nedeni yazılır.
      const blank=document.createElement('p');
      blank.className='atlas-blank';blank.setAttribute('role','status');
      actions.after(blank);
      tiles.on('tileerror',()=>{blank.textContent=t('Harita görüntüsü şu an gelmiyor. İğneler, liste ve rotan çalışır.')});
      tiles.on('tileload',()=>{blank.textContent=''});
    }
    tiles.addTo(map);
    const layer=L.featureGroup().addTo(map);
    const all=groups.flatMap(([category,color,places])=>places.map(([name,lat,lng,detail])=>({category,color,name,lat,lng,detail})));
    body.querySelector('.atlas>strong').textContent='Yasin Baran Maps · '+town;
    if(city!=='Londra'){
      const note=document.createElement('div');
      note.className='atlas-source';
      note.append(t('Mekân verileri')+' © ',external('https://www.openstreetmap.org/copyright',t('OpenStreetMap katkıcıları')),' · ',external('https://openfreemap.org/','OpenFreeMap'),' · ',external('https://en.wikivoyage.org/','Wikivoyage'),' · ',external('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0'));
      body.firstElementChild.append(note);
    }
    for(const [label,tint] of [['Tümü','#303630'],...groups]){
      const button=document.createElement('button');
      const places=label==='Tümü'?all:all.filter(p=>p.category===label);
      button.dataset.category=slug(label);
      button.style.setProperty('--pin',tint);
      button.textContent=t(label)+' · '+places.length;
      button.onclick=()=>{
        for(const b of filters.children)b.setAttribute('aria-pressed',String(b===button));
        const full=label==='Tümü';
        const url=new URL(cityHome||location.href,location.href);
        url.searchParams.set('sehir',city);
        if(full)url.searchParams.delete('kategori');
        else url.searchParams.set('kategori',slug(label));
        if(!cityHome)history.replaceState(null,'',url);
        const title=town+' · '+t(full?'Tüm noktalar':label);
        if(standalone){
          document.title=title+' – Yasin Baran Maps';
          url.searchParams.delete('mod');
          url.hash='haritalar';
          open.textContent=t('← Rehbere dön');
        }else{
          url.searchParams.set('mod','harita');
          url.hash='';
          open.textContent=t('{name} haritasını aç ↗',{name:full||mid?town:t(label)});
        }
        const found=googleList(full?groups:groups.filter(group=>group[0]===label),ids);
        limit.hidden=standalone||!!mid||found.total<=LISTED;
        // Şehrin kendi Google haritası varsa kategoriler orada katman olarak duruyor, düğme hep onu açar.
        // Google karşılığı olmayan yerlerde sitedeki büyük harita açılır.
        open.href=standalone||!mid&&found.ids.length<2?url.href:mid?
          'https://www.google.com/maps/d/viewer?mid='+encodeURIComponent(mid):
          'https://www.google.com/maps/@?api=1&map_action=shortlist&place_ids='+found.ids.join(',');
        layer.clearLayers();
        list.replaceChildren();
        list.scrollTop=0;
        places.forEach(({name,category,color,lat,lng,detail},index)=>{
          const number=index+1;
          const icon=L.divIcon({className:'atlas-pin',html:'<span style="background:'+color+';color:'+pinText(color)+'">'+number+'</span>',iconSize:[26,26]});
          const popup=document.createElement('div');
          const title=document.createElement('strong');
          title.textContent=t(name);
          const coords=lat+','+lng;
          const params=new URLSearchParams({api:'1',destination:coords});
          const tag=document.createElement('span');
          tag.className='atlas-tag';
          tag.textContent=t(category);
          popup.append(tag);
          popup.append(title,document.createElement('br'),tDetail(detail),document.createElement('br'),external(search(coords),t('Google Maps’te aç')),document.createElement('br'),external('https://www.google.com/maps/dir/?'+params,t('Yol tarifi al')));
          const marker=L.marker([lat,lng],{icon,title:t(name)+' · '+t(category),alt:t(name),riseOnHover:true,keyboard:false}).addTo(layer).bindPopup(popup,{maxWidth:205,minWidth:135});
          const row=document.createElement('button');
          const badge=document.createElement('span');
          badge.style.background=color;
          badge.style.color=pinText(color);
          badge.textContent=number;
          const text=document.createElement('span');
          text.className='atlas-label';
          text.append(t(name));
          const kind=document.createElement('span');
          kind.textContent=t(category);
          text.append(kind);
          row.append(badge,text);
          row.title=t(category);
          row.onclick=event=>{
            map.setView([lat,lng],Math.max(17,map.getZoom()),{animate:false});
            marker.openPopup();
            // Klavyeyle açıldıysa odak penceredeki bağlantılara geçer, kapanınca listeye döner.
            if(!event.detail)popup.querySelector('a').focus({preventScroll:true});
          };
          marker.on('popupopen',event=>{event.popup.getElement().querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label',t('Kapat'));row.setAttribute('aria-current','true');list.scrollTop=row.offsetTop-list.clientHeight/2});
          marker.on('popupclose',event=>{
            row.removeAttribute('aria-current');
            if(event.popup.getElement()?.contains(document.activeElement))row.focus();
          });
          list.append(row);
        });
        map.fitBounds(layer.getBounds(),{padding:[16,16],maxZoom:15,animate:false});
      };
      filters.append(button);
    }
    const selected=[...filters.children].find(b=>b.dataset.category===initial);
    (selected||filters.firstElementChild).click();
    window.hotelTrip?.open({body,map,layer,actions,all,top,start:[...days||[],...tour||[]],town,id:code+'/'+city,color:pinText,walksOf:async()=>{const response=await fetch(root+'yuru/'+code+'.json');return response.ok?(await response.json())[city]?.m:undefined}});
    return map;
  }
  // Rota çizgisi indirilen GPX dosyasından okunur, haritayla dosya her zaman aynıdır.
  const KINDS={'Yürüyüş':'#2E7D32','Bisiklet':'#1565C0','Koşu':'#F57C00'};
  const kmText=km=>km.toLocaleString(siteLang,{minimumFractionDigits:1,maximumFractionDigits:1})+' km';
  // Merkeze uzaklık: yolu biliniyorsa o, bilinmiyorsa kuş uçuşu.
  const reach=(row,city)=>row.near[city]<1?0:row.yol?.[city]??row.near[city];
  async function routeMap(box,code,country,firstCity){
    const get=async path=>{const r=await fetch(root+'rotalar/'+path);if(!r.ok)throw new Error(path);return r};
    const routes=await (await get(code+'.json')).json();
    const kinds=Object.keys(KINDS).filter(k=>routes.some(r=>r.kind===k)),title=t(kinds.join(', ').replace(/, ([^,]*)$/,' ve $1').toLocaleLowerCase('tr').replace(/^./,first=>first.toLocaleUpperCase('tr'))+' rotaları');
    box.innerHTML='<h2>'+title+'</h2><p class="route-scope" aria-live="polite"></p><div class="atlas"><div class="map-picks"></div><div class="atlas-view"><div class="atlas-map"></div><div class="atlas-list"></div></div><div class="route-info" aria-live="polite"></div><div class="atlas-source"></div></div>';
    const map=L.map(box.querySelector('.atlas-map'),{scrollWheelZoom:false,zoomSnap:0.25,zoomControl:false});
    L.control.zoom({zoomInTitle:t('Yakınlaştır'),zoomOutTitle:t('Uzaklaştır')}).addTo(map);
    map.getContainer().setAttribute('role','region');
    map.getContainer().setAttribute('aria-label',t('{country} rota haritası. Rotalar yanındaki listede.',{country}));
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
    const layer=L.featureGroup().addTo(map);
    const filters=box.querySelector('.map-picks'),list=box.querySelector('.atlas-list'),info=box.querySelector('.route-info');
    box.querySelector('.atlas-source').append(t('Rotalar yerinde denenmedi, gitmeden önce güncel durumu kontrol et. Rota verileri')+' © ',external('https://www.openstreetmap.org/copyright',t('OpenStreetMap katkıcıları')),' · ',external('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0'));
    const scope=box.querySelector('.route-scope'),atlas=box.querySelector('.atlas');
    let current,city;
    // Yol mesafesi yuruyus.py ile toplanır, yolu bulunamayan yer için kuş uçuşu yazar.
    const centreText=route=>route.near[city]<1?t('merkezde'):route.yol?.[city]?t('merkeze yoldan {km} km',{km:Math.round(route.yol[city])}):t('merkeze kuş uçuşu {km} km',{km:Math.round(route.near[city])});
    async function show(route,row){
      current=route;
      for(const b of list.children)b.toggleAttribute('aria-current',b===row);
      const file='rotalar/'+code+'/'+route.file;
      const xml=new DOMParser().parseFromString(await (await get(code+'/'+route.file)).text(),'application/xml');
      if(current!==route)return;
      const points=[...xml.querySelectorAll('trkpt')].map(p=>[+p.getAttribute('lat'),+p.getAttribute('lon')]);
      const color=KINDS[route.kind];
      layer.clearLayers();
      L.polyline(points,{color:'white',weight:8,opacity:.85}).addTo(layer);
      L.polyline(points,{color,weight:4}).addTo(layer);
      const mark=(at,label)=>L.circleMarker(at,{radius:7,color:'white',weight:2,fillColor:color,fillOpacity:1}).addTo(layer).bindTooltip(label,{permanent:true,direction:'top',offset:[0,-6]});
      mark(points[0],t(route.loop?'Başlangıç ve bitiş':'Başlangıç'));
      if(!route.loop)mark(points.at(-1),t('Bitiş'));
      map.fitBounds(layer.getBounds(),{paddingTopLeft:[36,52],paddingBottomRight:[36,28],animate:false});
      const title=document.createElement('h3'),facts=document.createElement('div'),note=document.createElement('p'),actions=document.createElement('div'),gpx=document.createElement('a');
      title.textContent=t(route.name);
      facts.className='day-summary';
      facts.textContent=[t(route.kind),tArea(route.place,code),kmText(route.km),t(route.loop?'Başladığı yere döner':'Tek yön')].join(' · ');
      note.textContent=tNote(route.note,code);
      actions.className='atlas-actions';
      gpx.href=root+file;gpx.download=route.file;gpx.textContent=t('GPX indir ↓');
      actions.append(gpx,external('https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:points[0].join(',')}),t('Google Maps’te başlangıca git')));
      info.replaceChildren(title,facts,note,actions);
    }
    // Şehir verilirse yalnızca 15 km çevresindeki rotalar, yakından uzağa listelenir.
    function draw(all){
      const pool=all?routes:routes.filter(r=>r.near[city]!==undefined).sort((a,b)=>reach(a,city)-reach(b,city));
      const other=document.createElement('button');
      other.className='link';
      other.textContent=all?t('{city} çevresini göster',{city:tCity(city,code)}):t('Ülkedeki tüm rotalar')+' · '+routes.length;
      other.onclick=()=>draw(!all);
      scope.replaceChildren((all?country+' · '+t('{n} rota',{n:routes.length}):pool.length?t('{city} çevresi',{city:tCity(city,code)})+' · '+t('{n} rota',{n:pool.length}):t('{city} çevresinde uygun bir rota bulunamadı.',{city:tCity(city,code)}))+' ');
      if(all||pool.length<routes.length)scope.append(other);
      atlas.hidden=!pool.length;
      if(!pool.length){current=null;return}
      map.invalidateSize();
      filters.replaceChildren();
      for(const kind of ['Tümü',...Object.keys(KINDS)]){
        const some=pool.filter(r=>kind==='Tümü'||r.kind===kind);
        if(!some.length)continue;
        const button=document.createElement('button');
        button.style.setProperty('--pin',KINDS[kind]||'#303630');
        button.textContent=t(kind)+' · '+some.length;
        button.onclick=()=>{
          for(const b of filters.children)b.setAttribute('aria-pressed',String(b===button));
          list.replaceChildren(...some.map(route=>{
            const row=document.createElement('button'),badge=document.createElement('span'),text=document.createElement('span'),sub=document.createElement('span');
            badge.style.background=KINDS[route.kind];badge.style.color=pinText(KINDS[route.kind]);
            badge.textContent=pool.indexOf(route)+1;
            text.className='atlas-label';
            sub.textContent=[t(route.kind),kmText(route.km),all?tArea(route.place,code):centreText(route)].join(' · ');
            text.append(t(route.name),sub);
            row.append(badge,text);
            row.onclick=()=>show(route,row).catch(()=>{info.textContent=t('Rota yüklenemedi. Yeniden dene.')});
            return row;
          }));
          list.firstElementChild.click();
        };
        filters.append(button);
      }
      filters.hidden=filters.children.length<3;
      filters.firstElementChild.click();
    }
    const setCity=name=>{if(name!==city){city=name;draw(false)}};
    setCity(firstCity());
    return setCity;
  }
  const CAMPS={'Kamp':'#2E7D32','Kamp ve karavan':'#5D4037','Karavan':'#1565C0'};
  async function campMap(box,code,country,firstCity){
    const response=await fetch(root+'kamp/'+code+'.json');
    if(!response.ok)throw new Error('Kamp verisi bulunamadı');
    const camps=await response.json();
    box.innerHTML='<h2>'+t('Kamp ve karavan alanları')+'</h2><p class="route-scope" aria-live="polite"></p><div class="atlas"><div class="map-picks"></div><div class="atlas-view"><div class="atlas-map"></div><div class="atlas-list"></div></div><div class="atlas-source"></div></div>';
    const map=L.map(box.querySelector('.atlas-map'),{scrollWheelZoom:false,zoomSnap:0.25,zoomControl:false});
    L.control.zoom({zoomInTitle:t('Yakınlaştır'),zoomOutTitle:t('Uzaklaştır')}).addTo(map);
    map.getContainer().setAttribute('role','region');
    map.getContainer().setAttribute('aria-label',t('{country} kamp ve karavan alanları haritası. Yerler yanındaki listede.',{country}));
    map.getContainer().addEventListener('keydown',event=>{if(event.key==='Escape')map.closePopup()});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
    const layer=L.featureGroup().addTo(map);
    const filters=box.querySelector('.map-picks'),list=box.querySelector('.atlas-list'),scope=box.querySelector('.route-scope'),atlas=box.querySelector('.atlas');
    box.querySelector('.atlas-source').append(t('Yerler açık harita verilerinden derlendi ve yerinde denenmedi. Gitmeden önce açık olduğunu ve karavan kabul ettiğini işletmeye sorunuz. Veriler')+' © ',external('https://www.openstreetmap.org/copyright',t('OpenStreetMap katkıcıları')),' · ',external('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0'));
    let city;
    function place(camp,number,all){
      const color=CAMPS[camp.kind],kind=t(camp.kind+' alanı'),at=camp.at.join(',');
      const [town,away]=all?Object.entries(camp.near).sort((a,b)=>a[1]-b[1])[0]:[city,camp.near[city]];
      const road=camp.yol?.[town], facts=kind+' · '+t((all?'{city}':'şehir')+' merkezi'+(away<1?'nde':road?'ne yoldan {km} km':'ne kuş uçuşu {km} km'),{city:tCity(town,code),km:Math.round(road||away)});
      const popup=document.createElement('div'),title=document.createElement('strong');
      title.textContent=camp.name;
      popup.append(title,document.createElement('br'),facts,document.createElement('br'),external('https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:at}),t('Google Maps’te aç')),document.createElement('br'),external('https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:at}),t('Yol tarifi al')));
      const marker=L.marker(camp.at,{icon:L.divIcon({className:'atlas-pin',html:'<span style="background:'+color+';color:white">'+number+'</span>',iconSize:[26,26]}),title:camp.name+' · '+kind,alt:camp.name,riseOnHover:true,keyboard:false}).addTo(layer).bindPopup(popup,{maxWidth:205,minWidth:135});
      const row=document.createElement('button'),badge=document.createElement('span'),text=document.createElement('span'),sub=document.createElement('span');
      badge.style.background=color;badge.style.color='white';badge.textContent=number;
      text.className='atlas-label';
      sub.textContent=facts;
      text.append(camp.name,sub);
      row.append(badge,text);
      row.onclick=event=>{
        map.setView(camp.at,Math.max(14,map.getZoom()),{animate:false});
        marker.openPopup();
        if(!event.detail)popup.querySelector('a').focus({preventScroll:true});
      };
      marker.on('popupopen',event=>{event.popup.getElement().querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label',t('Kapat'));row.setAttribute('aria-current','true');list.scrollTop=row.offsetTop-list.clientHeight/2});
      marker.on('popupclose',event=>{
        row.removeAttribute('aria-current');
        if(event.popup.getElement()?.contains(document.activeElement))row.focus();
      });
      return row;
    }
    // Rotalar gibi seçilen şehri izler, 25 km çevresindeki yerler yakından uzağa listelenir.
    function draw(all){
      const pool=all?camps:camps.filter(c=>c.near[city]!==undefined).sort((a,b)=>reach(a,city)-reach(b,city));
      const other=document.createElement('button');
      other.textContent=all?t('{city} çevresini göster',{city:tCity(city,code)}):t('Ülkedeki tüm yerler')+' · '+camps.length;
      other.onclick=()=>draw(!all);
      scope.replaceChildren((all?country+' · '+t('{n} yer',{n:camps.length}):pool.length?t('{city} çevresi',{city:tCity(city,code)})+' · '+t('{n} yer',{n:pool.length}):t('{city} çevresinde kayıtlı bir yer bulunamadı.',{city:tCity(city,code)}))+' ');
      if(all||pool.length<camps.length)scope.append(other);
      atlas.hidden=!pool.length;
      if(!pool.length)return;
      map.invalidateSize();
      filters.replaceChildren();
      for(const kind of ['Tümü',...Object.keys(CAMPS)]){
        const some=pool.filter(c=>kind==='Tümü'||c.kind===kind);
        if(!some.length)continue;
        const button=document.createElement('button');
        button.style.setProperty('--pin',CAMPS[kind]||'#303630');
        button.textContent=t(kind)+' · '+some.length;
        button.onclick=()=>{
          for(const b of filters.children)b.setAttribute('aria-pressed',String(b===button));
          layer.clearLayers();
          list.replaceChildren(...some.map(camp=>place(camp,pool.indexOf(camp)+1,all)));
          list.scrollTop=0;
          map.fitBounds(layer.getBounds(),{padding:[24,24],maxZoom:13,animate:false});
        };
        filters.append(button);
      }
      filters.hidden=filters.children.length<3;
      filters.firstElementChild.click();
    }
    const setCity=name=>{if(name!==city){city=name;draw(false)}};
    setCity(firstCity());
    return setCity;
  }
  try {
    const data = await (await fetch(root+'guides.json')).json();
    const href = code => pages + guideUrl(data[code].name), country = code => tCountry(code,data[code].name);
    const codes = Object.keys(data).sort((a,b)=>country(a).localeCompare(country(b),siteLang));
    if (cards) {
      const filter = document.querySelector('#filter');
      const regions=document.getElementById('regions');
      const searchHelp=document.getElementById('list-help');
      const originalHelp=searchHelp.textContent;
      let region='Tümü';
      for(const name of ['Tümü','Avrupa','Asya','Afrika','Kuzey Amerika','Güney Amerika','Okyanusya']){
        const button=document.createElement('button');
        button.textContent=t(name);
        button.dataset.region=name;
        button.onclick=()=>{region=name;render()};
        regions.append(button);
      }
      const render = () => {
        const planned=location.hash==='#planlar';
        document.querySelectorAll('[data-list]').forEach(link=>{
          const future=link.dataset.list==='planned';
          link.querySelector('b').textContent=codes.filter(k=>!!data[k].planned===future).length;
          if(future===planned) link.setAttribute('aria-current','true');
          else link.removeAttribute('aria-current');
        });
        document.querySelector('#rehberler h2').textContent=t(planned?'Gezeceğim ülkeler':'Gezdiğim ülkeler');
        regions.hidden=!planned;
        searchHelp.textContent=planned?t('Kıta seç veya bir şehir ara. Rehberlerde şehir haritaları, rotalar, kamp ve karavan alanları ve yerel tatlar var.'):originalHelp;
        for(const button of regions.children)button.setAttribute('aria-pressed',String(button.dataset.region===region));

        cards.replaceChildren();
        for (const code of codes) {
          const g=data[code];
          if (!!g.planned!==planned) continue;
          if(planned && region!=='Tümü' && region!==g.region)continue;
          if (!fold([country(code),...g.maps.map(m=>tCity(m.city,code)),g.name,...(g.aliases||[]),g.city,...g.days.flat(),...g.maps.map(m=>m.city),g.food,g.drink].join(' ')).includes(fold(filter.value.trim()))) continue;
          const card=document.createElement('a');
          const city=filter.value.trim() && g.maps.find(m=>fold(m.city+' '+tCity(m.city,code)).includes(fold(filter.value.trim())));
          card.href=href(code)+(city?'?sehir='+encodeURIComponent(city.city)+'#haritalar':'');
          card.innerHTML='<img loading="lazy" alt=""><div><small></small><h3></h3><span></span></div>';
          card.querySelector('img').src=root+'covers/'+code+'.webp';
          card.querySelector('small').textContent=(g.maps.length===1 ? tCity(g.maps[0].city,code) : t('{n} şehir',{n:g.maps.length}))+' · '+t('{n} nokta',{n:g.maps.reduce((sum,m)=>sum+(m.count??m.groups.reduce((n,group)=>n+group[2].length,0)),0)});
          card.querySelector('h3').textContent=country(code)+' ↗';
          card.querySelector('span').textContent=tText(g.title);
          cards.append(card);
        }
        const total=cards.childElementCount;
        document.getElementById('plan-count').textContent=planned?t('{n} ülke rehberi',{n:total}):'';
        if(!total) cards.textContent=t('Sonuç bulunamadı. Başka bir şehir veya ülke dene.');
      };
      function switchList(){
        region='Tümü';
        const wanted=new URLSearchParams(location.search).get('hedef'), target=data[wanted]&&{...data[wanted],code:wanted};
        filter.value=target?.planned && location.hash==='#planlar'?country(target.code):'';
        render();
        document.querySelector('#rehberler').scrollIntoView();
      }
      window.addEventListener('hashchange',switchList);
      document.querySelectorAll('[data-list]').forEach(a=>a.onclick=()=>{if(a.hash===location.hash)switchList()});
      if(location.hash==='#planlar') switchList();
      filter.oninput=render;
      render();
      return;
    }
    const query=new URLSearchParams(location.search);
    const code=guide.dataset.code||query.get('ulke');
    if (!codes.includes(code)) {guide.textContent=t('Bu ülkenin rehberi bulunamadı.');return}
    const g=data[code], name=country(code);
    if(!guide.dataset.code){
      // Eski rehber.html?ulke=… bağlantıları yeni adrese taşınır.
      query.delete('ulke');
      location.replace(href(code)+(query.size?'?'+query:'')+location.hash);
      return;
    }
    if(g.atlasFile){
      const response=await fetch(root+'maps/'+code+'.json');
      if(!response.ok)throw new Error('Harita verisi bulunamadı');
      g.maps[0].groups=await response.json();
    }
    if(guide.dataset.city){
      // Şehir sayfası hazır gelir, yalnızca harita ve okur önerileri eklenir.
      const city=guide.dataset.city, map=g.maps.find(m=>m.city===city), read=async file=>{const r=await fetch(root+file+code+'.json');if(!r.ok)throw new Error(file);return r.json()};
      if(!map.groups)Object.assign(map,(await read('sehirler/')).find(item=>item.city===city));
      const ids=map.list?(await read('google/').catch(()=>({})))[city]:{};
      cityHome=href(code);
      cityMap(guide.querySelector('.map-body'),{...map,days:g.days.filter(day=>day[0].split(',')[0]===city).flatMap(day=>day.slice(1,3))},null,ids,tCity(city,code),code);
      if(window.readerComments){
        const box=document.createElement('section');
        box.id='oneriler';
        guide.querySelector('#diger').before(box);
        window.readerComments(box,code)(city);
      }
      return;
    }
    if(standalone)document.body.classList.add('map-only');
    if(g.planned)document.querySelector('.itinerary > a').href=pages+'kesifler.html#planlar';
    document.title=t(g.routes?'{name} gezi rehberi: gezilecek yerler ve rotalar':'{name} gezi rehberi: gezilecek yerler',{name})+' — Yasin Baran';
    guide.innerHTML='<header><small></small><h1></h1><p></p></header><figure><img><figcaption></figcaption></figure><nav class="tools"></nav>';
    guide.querySelector('small').textContent=t(g.planned?'GEZECEĞİM':'GEZDİM')+' · '+t('{n} ŞEHİR',{n:g.maps.length})+' · '+t('{n} NOKTA',{n:g.maps.reduce((sum,m)=>sum+(m.count??m.groups.reduce((n,group)=>n+group[2].length,0)),0)});
    guide.querySelector('h1').textContent=name;
    guide.querySelector('p').textContent=tText(g.title)||t('Bu rehberin tanıtım metinleri şimdilik yalnızca Türkçe. Haritalar, rotalar ve kamp alanları bu dilde.');
    const photo=guide.querySelector('img');
    photo.src=root+'covers/'+code+'.webp';
    photo.alt=tCity(g.city,code)+' · '+name;
    guide.querySelector('figcaption').append(external(g.photo,t('Fotoğraf')+' · '+g.author),' · ',external(g.licenseUrl,g.license),' · '+t('Wikimedia Commons, web için boyutlandırıldı'));
    if (g.highlight) {
      const note=document.createElement('p');
      note.append(external(g.highlight,t('Instagram’da {name} hikâyelerim',{name})));
      guide.querySelector('figure').after(note);
    }
    if (g.visitedPlaces?.length) {
      const section = document.createElement('section');
      const title = document.createElement('h2');
      title.textContent = t('Gezdiğim yerler');
      section.append(title);
      if (g.provinces) {
        // Uzun il listesi tek paragrafta, sayısıyla görünür.
        const total = document.createElement('p'), names = document.createElement('p');
        total.textContent = t('{total} ilden {n} tanesini gezdim.',{total:g.provinces,n:g.visitedPlaces.length});
        names.textContent = g.visitedPlaces.map(place=>t(tCity(place.name,code))).join(' · ');
        section.append(total,names);
      } else for (const place of g.visitedPlaces) {
        const row = document.createElement('p');
        row.textContent = t(tCity(place.name,code));
        if (place.post && /^https:\/\/www\.instagram\.com\/(?:p|reel|stories\/highlights)\/[a-zA-Z0-9_-]+\/?$/.test(place.post))
          row.append(' · ', external(place.post,t('Instagram’da gör')));
        section.append(row);
      }
      guide.querySelector('figure').after(section);
    }
    if(g.caution){
      const warning=document.createElement('aside');
      warning.append(t('Bu rehber geleceğe yönelik bir taslak. Ulaşım, giriş koşulları ve güvenlik durumu değişebilir. Plan yapmadan önce')+' ',external(t('https://www.mfa.gov.tr/seyahat-duyurulari.tr.mfa'),t('Dışişleri Bakanlığı seyahat duyurularını kontrol et')));
      guide.querySelector('figure').before(warning);
    }
    if(code==='UKR'){
      const warning=document.createElement('aside');
      warning.append(t('Savaş nedeniyle bu plan yalnızca geleceğe yönelik bir taslaktır. Seyahat kararı öncesinde')+' ',external('https://www.gov.uk/foreign-travel-advice/ukraine',t('güncel güvenlik uyarılarını incele')));
      guide.querySelector('figure').before(warning);
    }
    let routeCity=g.maps[0].city,setRouteCity,setCampCity,setCommentCity;
    const tastes=document.createElement('section');
    tastes.className='flavours';
    tastes.id='tatlar';
    tastes.innerHTML='<div><small>'+t('YEREL MUTFAK')+'</small><h2>'+t('Ne yenir?')+'</h2><p></p></div><div><small>'+t('İÇECEKLER')+'</small><h2>'+t('Ne içilir?')+'</h2><p></p></div>';
    tastes.querySelector('p').textContent=tText(g.food);
    tastes.lastChild.querySelector('p').textContent=tText(g.drink);
    tastes.lastChild.hidden=!tText(g.drink);
    const where=g.search+(code==='VAT'?'':' '+g.city);
    tastes.firstChild.append(external('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(where),t('Google Maps’te mekân ara')));
    guide.querySelector('nav').before(tastes);
    const jumps=document.createElement('div');
    jumps.className='quicklinks';
    jumps.innerHTML='<a href="#haritalar">'+t('Gezilecek yerler')+' ↓</a><a href="#tatlar">'+t('Yeme içme')+' ↓</a>';
    guide.querySelector('header').append(jumps);
    {
      const box=document.createElement('section');
      box.id='haritalar';
      box.innerHTML='<h2>'+t('Gezilecek yerler')+'</h2><div class="map-picks"></div><div class="map-body"></div>';
      const body=box.querySelector('.map-body');
      const picks=box.querySelector('.map-picks');
      tastes.before(box);
      picks.hidden=g.maps.length<2;
      const about=document.createElement('div');
      about.className='city-about';
      about.hidden=true;
      body.before(about);
      let localMap,cities,chosen,googleIds;
      function describe({city,about:text,tour,groups}){
        // İlk şehirlerin önerisi guides.json içindeki günlerden, sonradan eklenenlerinki şehir dosyasından gelir.
        const plan=g.days.find(day=>day[0].split(',')[0]===city);
        tour??=plan?.slice(1,3);
        about.hidden=!tour;
        if(!tour)return;
        const title=document.createElement('h3'),line=document.createElement('p');
        title.textContent=tCity(city,code);
        line.textContent=tText(text||plan[3]);
        const places=groups.flatMap(group=>group[2]);
        const at=tour.map(name=>places.find(place=>place[0]===name).slice(1,3).join(','));
        const day=document.createElement('p');
        day.append(t('Bir günün varsa:')+' ',external('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(at[0]),t(tour[0])),' → ',external('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(at[1]),t(tour[1])));
        const note=document.createElement('small');
        note.textContent=t('Duraklar açık harita kaynaklarından derlendi. Gitmeden önce açık olduklarını kontrol et.');
        about.replaceChildren(title,...(text?[line,day]:[day,line]),note);
        // Kendi sayfası olan şehirler sayfaya konan listede durur.
        const own=JSON.parse(guide.dataset.pages||'{}')[city];
        if(own){
          const more=document.createElement('p'),link=document.createElement('a');
          link.href=pages+'sehir/'+own+'.html';
          link.textContent=t('{city} sayfası: durakların bilgileri ve yürüyüş sırası →',{city:tCity(city,code)});
          more.append(link);note.before(more);
        }
      }
      async function select(map,initial){
        chosen=map;
        routeCity=map.city;
        setRouteCity?.(routeCity);
        setCampCity?.(routeCity);
        setCommentCity?.(routeCity);
        for(const btn of picks.children)btn.setAttribute('aria-pressed',String(btn.dataset.city===map.city));
        if(!map.groups){
          // Diğer şehirlerin durakları ancak bir şehir seçilince iner.
          try{
            cities??=fetch(root+'sehirler/'+code+'.json').then(response=>{if(!response.ok)throw new Error('Şehir verisi bulunamadı');return response.json()});
            const found=(await cities).find(item=>item.city===map.city);
            Object.assign(map,found);
          }catch{
            cities=undefined;
            if(chosen===map){localMap?.remove();localMap=undefined;about.hidden=true;body.textContent=t('{city} haritası yüklenemedi. Yeniden dene.',{city:tCity(map.city,code)})}
            return;
          }
          if(chosen!==map)return;
        }
        // Kendi haritası olmayan ama yer listesi açılacak şehirler guides.json içinde "list" ile işaretli.
        if(map.list)googleIds??=fetch(root+'google/'+code+'.json').then(response=>response.ok?response.json():{}).catch(()=>({}));
        const ids=map.list?(await googleIds)[map.city]:{};
        if(chosen!==map)return;
        localMap?.remove();
        describe(map);
        localMap=cityMap(body,{...map,days:g.days.filter(day=>day[0].split(',')[0]===map.city).flatMap(day=>day.slice(1,3))},initial,ids,tCity(map.city,code),code);
      }
      for(const map of g.maps){
        const btn=document.createElement('button');
        btn.textContent=tCity(map.city,code);
        btn.dataset.city=map.city;
        btn.onclick=()=>select(map);
        picks.append(btn);
      }
      const requested=new URLSearchParams(location.search).get('sehir');
      select(g.maps.find(m=>m.city===requested)||g.maps[0],new URLSearchParams(location.search).get('kategori'));
    }
    if(g.voyage){
      const sources=document.createElement('div');
      sources.className='reading';
      sources.append(t('Şehir ve konum kaynakları'),external(g.voyage,'Wikivoyage · '+tCity(g.city,code)),external('https://www.openstreetmap.org/copyright','OpenStreetMap'));
      tastes.after(sources);
    }
    if(g.routes){
      const box=document.createElement('section');
      box.id='rotalar';
      tastes.before(box);
      const jump=document.createElement('a');
      jump.href='#rotalar';jump.textContent=t('Rotalar')+' ↓';
      jumps.querySelector('[href="#tatlar"]').before(jump);
      routeMap(box,code,name,()=>routeCity).then(f=>{setRouteCity=f;f(routeCity)}).catch(()=>{box.remove();jump.remove()});
    }
    if(g.camps){
      const box=document.createElement('section');
      box.id='kamp';
      tastes.before(box);
      const jump=document.createElement('a');
      jump.href='#kamp';jump.textContent=t('Kamp ve karavan')+' ↓';
      jumps.querySelector('[href="#tatlar"]').before(jump);
      campMap(box,code,name,()=>routeCity).then(f=>{setCampCity=f;f(routeCity)}).catch(()=>{box.remove();jump.remove()});
    }
    const nav=guide.querySelector('nav');
    if(window.readerComments){
      const box=document.createElement('section');
      box.id='oneriler';
      nav.before(box);
      const jump=document.createElement('a');
      jump.href='#oneriler';jump.textContent=t('Öneriler')+' ↓';
      jumps.append(jump);
      setCommentCity=window.readerComments(box,code);
      setCommentCity(routeCity);
    }
    nav.append(t(g.planned?'Bu ülkeyi henüz gezmedim, duraklar haritalar ve açık kaynaklar taranarak derlendi. Gitmeden önce ulaşımı, erişim koşullarını ve açılış saatlerini doğrula.':'Şehirler arası ulaşımı ve ziyaret saatlerini ayrıca kontrol et.'));
    const next=document.createElement('a');
    const group=codes.filter(k=>!!data[k].planned===!!g.planned);
    const nextCode=group[(group.indexOf(code)+1)%group.length];
    next.href=href(nextCode);
    next.textContent=t('Sonraki rehber')+' · '+country(nextCode)+' →';
    nav.append(next);
    if(location.hash==='#haritalar'){
      const cover=guide.querySelector('figure img');
      const reveal=()=>{if(location.hash==='#haritalar') document.getElementById('haritalar')?.scrollIntoView({behavior:'instant'})};
      if(cover && !cover.complete)cover.decode().then(reveal,reveal);
      else reveal();
    }
  } catch { if(!guide?.dataset.code) (cards||guide).textContent=t('Rehber yüklenemedi. Sayfayı yenileyip tekrar dene.') }
})();
