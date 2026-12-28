// Otelden başlayıp otele dönen gezi rotası. travel.js her şehir haritasında açar.
(() => {
  const STORE='yasinbaran-otel-rota', MAX_DAYS=5, FULL_DAY=10, WALK_KM=3, CITY_KM=60, DETOUR=1.3, SPEED=4.5, OFF_ROAD=400;
  const air=(a,b)=>111.2*Math.hypot(a.lat-b.lat,(a.lng-b.lng)*Math.cos((a.lat+b.lat)*Math.PI/360));
  // Duraklar arasındaki yürüyüş yolu yuru/ dosyasından okunur. Otel gibi listede olmayan nokta için
  // kuş uçuşu DETOUR ile çarpılır, ölçülen şehirlerde ortalama sapma %8.
  let walks;
  function real(a,b){
    // Okur isterse otelin mesafeleri servisten alınır ve otelle birlikte saklanır (far, metre).
    const known=a.far?.[b.name]??b.far?.[a.name];
    if(known!==undefined)return known/1000;
    const i=walks?.at.get(a), j=walks?.at.get(b);
    if(i===undefined||j===undefined)return;
    if(i===j)return 0;
    const low=Math.min(i,j), high=Math.max(i,j), found=walks.m[low*(2*walks.at.size-low-1)/2+high-low-1];
    return found<0?undefined:found/100;
  }
  const km=(a,b)=>real(a,b)??air(a,b)*DETOUR;
  const setWalks=(all,m)=>{walks=m?.length===all.length*(all.length-1)/2?{m,at:new Map(all.map((place,i)=>[place,i]))}:undefined};
  const total=points=>points.slice(1).reduce((sum,point,i)=>sum+km(points[i],point),0);

  // En kısa yola yakın sıra: her duraktan başlayan açgözlü yol, parça çevirme ve parça taşımayla kısaltılır.
  function order(from,stops,to){
    let best=[...stops], short=Infinity;
    // Çok durakta her başlangıcı denemek telefonu bekletir, aralıklı dört tanesi yeter.
    for(const first of stops.length>12?stops.filter((_,i)=>i%Math.ceil(stops.length/4)===0):stops){
      const left=new Set(stops), path=[];
      for(let next=first;next;){
        path.push(next);left.delete(next);
        next=[...left].reduce((a,b)=>!a||km(path.at(-1),b)<km(path.at(-1),a)?b:a,null);
      }
      let tour=path, size=total([from,...tour,to]);
      for(let better=true;better;){
        better=false;
        const attempt=next=>{const length=total([from,...next,to]);if(length<size-1e-9){tour=next;size=length;better=true}};
        for(let i=0;i<tour.length;i++)for(let j=i+1;j<=tour.length;j++){
          attempt([...tour.slice(0,i),...tour.slice(i,j).reverse(),...tour.slice(j)]);
          if(j-i>3)continue;
          const part=tour.slice(i,j), rest=[...tour.slice(0,i),...tour.slice(j)];
          for(let k=0;k<=rest.length;k++)attempt([...rest.slice(0,k),...part,...rest.slice(k)]);
        }
      }
      if(size<short-1e-9){best=tour;short=size}
    }
    // Otele dönen turun iki yönü de aynı uzunlukta, yakın duraktan başlayan seçilir.
    if(from===to&&best.length>1&&km(from,best.at(-1))<km(from,best[0]))best.reverse();
    return best;
  }
  // Tek tur, günlerin yükü dengelenecek yerlerden bölünür. Böylece yakın duraklar aynı günde kalır.
  function plan(hotel,stops,days,start=hotel){
    if(!stops.length)return [[]];
    const tour=order(start,stops,hotel), n=tour.length, count=Math.min(days,n);
    const load=(i,j)=>(total([i?hotel:start,...tour.slice(i,j),hotel])/SPEED+.75*(j-i))**2;
    let rows=[{0:{cost:0,cuts:[]}}];
    for(let day=1;day<=count;day++){
      const row={};
      for(let j=day;j<=n-count+day;j++)for(const [i,past] of Object.entries(rows.at(-1))){
        if(+i>=j)continue;
        const cost=past.cost+load(+i,j);
        if(!row[j]||cost<row[j].cost)row[j]={cost,cuts:[...past.cuts,[+i,j]]};
      }
      rows.push(row);
    }
    return rows[count][n].cuts.map(([i,j],day)=>order(day?hotel:start,tour.slice(i,j),hotel));
  }

  function suggest(all,plans){
    const lines=['Tarih ve kültür','Manzara','Parklar'].map(category=>all.filter(place=>place.category===category));
    const mixed=all.flatMap((_,i)=>lines.flatMap(line=>line[i]||[]));
    const names=new Set(all.map(place=>place.name));
    return [...new Set([...plans.filter(name=>names.has(name)),...[...mixed,...all].map(place=>place.name)])].slice(0,6);
  }

  const away=value=>value<.995?t('{n} m',{n:Math.max(10,Math.round(value*100)*10)}):t('{n} km',{n:value.toLocaleString(siteLang,{minimumFractionDigits:1,maximumFractionDigits:1})});
  const spent=value=>{const all=Math.max(1,Math.round(value/SPEED*60));return all<60?t('{n} dk yürüyüş',{n:all}):t('{h} sa {n} dk yürüyüş',{h:Math.floor(all/60),n:all%60})};
  // Ölçülmemiş aralar ~ ile yazılır.
  const leg=(a,b)=>(real(a,b)===undefined?'~':'')+away(km(a,b));
  const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
  const press=(text,action,cls)=>{const button=make('button',text,cls);button.type='button';button.onclick=action;return button};

  function open({body,map,layer,actions,all,top:picked,start:plans,id,town,color,walksOf}){
    const saved=()=>{try{return JSON.parse(localStorage.getItem(STORE))||{}}catch{return {}}};
    const byName=new Map(all.map(place=>[place.name,place]));
    const centre={lat:all.reduce((sum,p)=>sum+p.lat,0)/all.length,lng:all.reduce((sum,p)=>sum+p.lng,0)/all.length};
    const categories=[...new Set(all.map(place=>place.category))];
    // Öne çıkanları seçilmemiş şehirde günlük planın durakları, ardından gezi kategorilerinin ilk sıraları önerilir.
    const topLabel=picked?.length?'Öne çıkanlar':'Başlangıç önerisi';
    const top=picked?.length?picked:suggest(all,plans);
    let state, marking=false, searching=0, choosing=false;
    const fresh=()=>({open:true,hotel:null,days:1,cats:['top'],add:[],drop:[],done:[],plan:[[]],day:0});
    const load=()=>{
      const old=saved()[id];
      try{
        // Şehrin durakları sonradan değişmiş olabilir, tanınmayanlar atılır.
        const known=list=>list.filter(name=>byName.has(name));
        const point=old.hotel;
        if(point&&!(Number.isFinite(point.lat)&&Number.isFinite(point.lng)))return null;
        const next={open:!!old.open,hotel:point&&{name:String(point.name),lat:point.lat,lng:point.lng,...point.far&&{far:Object.fromEntries(Object.entries(point.far).filter(([name,m])=>byName.has(name)&&m>=0))}},days:Math.min(MAX_DAYS,Math.max(1,old.days|0)),cats:old.cats.filter(cat=>cat==='top'||categories.includes(cat)),add:known(old.add),drop:known(old.drop),done:old.done.filter(item=>byName.has(item.name)&&Number.isInteger(item.day)&&item.day>=0),plan:old.plan.map(known),day:old.day|0};
        if(!next.plan.length)next.plan=[[]];
        next.day=Math.min(next.plan.length-1,Math.max(0,next.day));
        return next;
      }catch{return null}
    };
    const save=()=>{try{const data=saved();if(state)data[id]=state;else delete data[id];localStorage.setItem(STORE,JSON.stringify(data))}catch{}};

    const view=body.querySelector('.atlas-view'), atlas=body.querySelector('.atlas');
    const button=press('',()=>{state??=fresh();state.open=true;save();enter();panel.querySelector('input,h3')?.focus()},'trip-open');
    const panel=make('section',undefined,'trip');
    const list=make('div',undefined,'trip-list');
    const pins=L.featureGroup();
    panel.setAttribute('aria-label',t('Otelden gezi rotası'));
    panel.hidden=list.hidden=true;
    actions.append(button);
    actions.after(panel);
    view.append(list);
    const label=()=>{button.textContent=t(state?.hotel?'Rotama dön':'Otelimden rota çıkar');button.hidden=!!state?.open};

    // Yürüyüş dosyası rota ilk açıldığında iner. İnmezse mesafeler tahminle sürer.
    let loading;
    const ready=()=>loading??=Promise.resolve().then(walksOf).then(m=>{if(panel.isConnected)setWalks(all,m)}).catch(()=>{loading=undefined});
    setWalks(all);
    function enter(){
      if(!walks)ready().then(()=>{if(walks&&state?.open&&state.hotel&&panel.isConnected)draw()});
      atlas.classList.add('trip-on');
      panel.hidden=false;
      map.removeLayer(layer);pins.addTo(map);
      map.closePopup();
      draw(true);
    }
    function leave(){
      marking=false;
      atlas.classList.remove('trip-on','trip-mark');
      panel.hidden=list.hidden=true;
      pins.remove();layer.addTo(map);
      map.invalidateSize();
      map.fitBounds(layer.getBounds(),{padding:[16,16],maxZoom:15,animate:false});
      label();button.focus({preventScroll:true});
    }
    const wanted=()=>all.filter(({name,category})=>!state.drop.includes(name)&&(state.add.includes(name)||state.cats.includes(category)||state.cats.includes('top')&&top.includes(name))).map(place=>place.name);
    const visited=day=>state.done.filter(item=>item.day===day).map(item=>byName.get(item.name));
    const start=day=>visited(day).at(-1)||state.hotel;
    // Gezilenler yerinde kalır, kalan duraklar bugünden başlayarak yeniden bölünür.
    function replan(){
      const seen=state.done.map(item=>item.name), first=Math.max(0,...state.done.map(item=>item.day));
      const left=wanted().filter(name=>!seen.includes(name)).map(name=>byName.get(name));
      const days=plan(state.hotel,left,Math.max(1,state.days-first),start(first));
      state.plan=[...Array(first).fill([]),...days.map(day=>day.map(place=>place.name))];
      state.day=first;
      change(true);
    }
    const change=fit=>{save();draw(fit)};
    const without=(items,name)=>items.filter(item=>item!==name);
    function remove(name){
      state.plan=state.plan.map(day=>without(day,name));
      state.add=without(state.add,name);
      if(!state.drop.includes(name))state.drop.push(name);
      change();
    }
    function add(name){
      const day=state.plan[state.day], place=byName.get(name), path=[start(state.day),...day.map(item=>byName.get(item)),state.hotel];
      let at=0, least=Infinity;
      for(let i=0;i<=day.length;i++){const extra=km(path[i],place)+km(place,path[i+1])-km(path[i],path[i+1]);if(extra<least){least=extra;at=i}}
      state.drop=without(state.drop,name);
      if(!state.add.includes(name))state.add.push(name);
      state.plan[state.day]=[...day.slice(0,at),name,...day.slice(at)];
      change();
    }
    async function settle(point){
      const far=air(point,centre);
      if(far>CITY_KM)return say(t('Bu konum {city} merkezine {km} km uzakta. Otelini adıyla ara veya haritada işaretle.',{city:town,km:Math.round(far).toLocaleString(siteLang)}));
      marking=false;
      const turn=++searching;
      await ready();
      if(turn!==searching||!state?.open)return;
      state.hotel=point;
      choosing=true;
      replan();
      panel.querySelector('h3')?.focus({preventScroll:true});
    }
    async function measure(button,status){
      const hotel=state.hotel;
      button.disabled=true;
      status.textContent=t('Hesaplanıyor…');
      try{
        const url='https://routing.openstreetmap.de/routed-foot/table/v1/foot/'+[hotel,...all].map(p=>p.lng.toFixed(5)+','+p.lat.toFixed(5)).join(';')+'?sources=0&annotations=distance';
        const response=await fetch(url,{signal:AbortSignal.timeout(25000)});
        const data=await response.json();
        if(data.code!=='Ok')throw Error('Yürüyüş servisi yanıt vermedi');
        if(state?.hotel!==hotel||!panel.isConnected)return;
        const far={};
        // Yola uzak düşen nokta için servis başka bir yerden ölçer, o mesafe kullanılmaz.
        all.forEach((place,i)=>{const m=data.distances[0][i+1];if(m!==null&&data.destinations[i+1].distance<=OFF_ROAD)far[place.name]=Math.round(m)});
        if(data.sources[0].distance>OFF_ROAD||!Object.keys(far).length){
          status.textContent=t('Otelin yürüyüş yoluna uzak görünüyor, mesafe tahmini kaldı.');
          return;
        }
        hotel.far=far;
        replan();
        list.querySelector('.trip-sum')?.focus({preventScroll:true});
      }catch{
        button.disabled=false;
        status.textContent=t('Servis şu an yanıt vermiyor, mesafe tahmini kaldı. Biraz sonra yeniden dene.');
      }
    }
    const say=text=>{const out=panel.querySelector('.trip-say');if(out)out.textContent=text};
    map.on('click',event=>{if(marking&&state?.open)settle({name:t('Haritada işaretlediğin yer'),lat:event.latlng.lat,lng:event.latlng.lng})});

    async function search(query,results){
      const turn=++searching;
      results.replaceChildren();
      if(!query)return say(t('Önce otelinin adını veya adresini yaz.'));
      say(t('Aranıyor…'));
      try{
        const reach=.35, box=[Math.max(-180,centre.lng-reach),centre.lat-reach,Math.min(180,centre.lng+reach),centre.lat+reach].map(n=>n.toFixed(3)).join(',');
        const ask=async (q,stays=[])=>{
          const url='https://photon.komoot.io/api/?'+new URLSearchParams({q,limit:8,lang:'en',lat:centre.lat.toFixed(3),lon:centre.lng.toFixed(3),bbox:box})+stays.map(kind=>'&osm_tag=tourism:'+kind).join('');
          const response=await fetch(url,{referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
          if(!response.ok)throw Error('Otel araması yanıt vermedi');
          return (await response.json()).features;
        };
        let features=await ask(query);
        // Haritada adı "Danieli" veya "Savoy Hotel" olan yer, "Hotel Danieli" ya da "The Savoy" yazınca çıkmıyor.
        // Konaklama bulunmazsa bu sözcükler atılıp yalnızca konaklama yerlerinde aranır. Rakam varsa yazılan bir adrestir.
        if(!/\d/.test(query)&&!features.some(item=>item.properties.osm_key==='tourism')){
          const short=query.replace(/(^|\s)(the|h[oôó]tel|otel|oteli)(?=\s|$)/gi,' ').replace(/\s+/g,' ').trim();
          if(short)features=[...await ask(short,['hotel','hostel','guest_house','apartment','motel']),...features];
        }
        if(turn!==searching||!state?.open)return;
        const seen=new Set();
        const found=features.map(({properties:p,geometry})=>{
          const street=[p.street,p.housenumber].filter(Boolean).join(' ');
          return {name:p.name||street,near:p.name?street||p.district||p.city||'':p.postcode||p.city||'',stay:p.osm_key==='tourism',lat:geometry.coordinates[1],lng:geometry.coordinates[0]};
        }).filter(item=>item.name&&!seen.has(item.name+item.near)&&seen.add(item.name+item.near)).sort((a,b)=>b.stay-a.stay).slice(0,5);
        say(found.length?t('Otelini seç:'):t('Sonuç çıkmadı. Adını farklı yaz, adresini dene veya haritada işaretle.'));
        results.append(...found.map(({name,near,lat,lng})=>{
          const row=press(name,()=>settle({name,lat,lng}));
          if(near)row.append(make('span',near));
          return row;
        }));
      }catch{if(turn===searching)say(t('Arama şu an çalışmıyor. Haritada işaretleyebilir veya konumunu kullanabilirsin.'))}
    }
    function askHotel(){
      const title=make('h3',t('Otelin nerede?')), form=make('form'), input=make('input'), go=make('button',t('Ara')), results=make('div',undefined,'trip-found'), other=make('div',undefined,'trip-other'), status=make('p',undefined,'trip-say'), note=make('small');
      input.type='search';input.maxLength=120;input.autocomplete='off';input.enterKeyHint='search';
      input.placeholder=t('Otel adı veya adres');
      input.setAttribute('aria-label',t('Otel adı veya adres'));
      form.append(input,go);
      form.onsubmit=event=>{event.preventDefault();search(input.value.trim(),results)};
      status.setAttribute('role','status');
      const mark=press(t('Haritada işaretle'),()=>{
        searching++;results.replaceChildren();
        marking=!marking;
        mark.setAttribute('aria-pressed',String(marking));
        atlas.classList.toggle('trip-mark',marking);
        say(marking?t('Haritada otelinin olduğu yere dokun.'):'');
        if(marking)view.scrollIntoView({block:'nearest',behavior:'smooth'});
      });
      mark.setAttribute('aria-pressed','false');
      other.append(mark);
      if(navigator.geolocation)other.append(press(t('Konumumu kullan'),()=>{
        const turn=++searching;results.replaceChildren();say(t('Konumun alınıyor…'));
        navigator.geolocation.getCurrentPosition(({coords})=>{if(turn===searching&&state?.open)settle({name:t('Bulunduğun yer'),lat:coords.latitude,lng:coords.longitude})},()=>{if(turn===searching)say(t('Konumun alınamadı. Otelini adıyla ara veya haritada işaretle.'))},{enableHighAccuracy:true,timeout:15000,maximumAge:60000});
      }));
      note.textContent=t('Yazdığın ad yalnızca aramak için Photon hizmetine gider. Otelin ve rotan sen istemedikçe bu tarayıcıdan çıkmaz.');
      if(state.hotel)other.append(press(t('Vazgeç'),()=>{marking=false;searching++;draw()}));
      panel.replaceChildren(head(title),form,status,results,other,note);
    }
    const head=title=>{const row=make('div',undefined,'trip-head');title.tabIndex=-1;row.append(title,press(t('Kapat'),()=>{searching++;if(state.hotel)state.open=false;else state=null;save();leave()},'link'));return row};
    function settings(){
      const title=make('h3',t('Otelden gezi rotan')), from=make('p',undefined,'trip-hotel'), days=make('div',undefined,'trip-pick'), cats=make('div',undefined,'trip-pick');
      from.append(make('strong',state.hotel.name),' ',press(t('Değiştir'),()=>{askHotel();panel.querySelector('input').focus()},'link'));
      days.append(make('span',t('Kaç gün?')));
      for(let n=1;n<=MAX_DAYS;n++){
        const pick=press(n,()=>{state.days=n;replan();panel.querySelectorAll('.trip-pick')[0].children[n].focus({preventScroll:true})});
        pick.setAttribute('aria-pressed',String(state.days===n));
        pick.setAttribute('aria-label',t(n===1?'1 gün':'{n} gün',{n}));
        days.append(pick);
      }
      cats.append(make('span',t('Neler olsun?')));
      ['top',...categories].forEach((cat,i)=>{
        const names=cat==='top'?top:all.filter(place=>place.category===cat).map(place=>place.name);
        const pick=press(t(cat==='top'?topLabel:cat)+' · '+names.length,()=>{
          const on=state.cats.includes(cat);
          state.cats=on?without(state.cats,cat):[...state.cats,cat];
          // Kategoriye yeniden basmak, tek tek çıkarılan durakları da geri getirir.
          if(!on)state.drop=state.drop.filter(name=>!names.includes(name));
          replan();
          panel.querySelectorAll('.trip-pick')[1].children[i+1].focus({preventScroll:true});
        });
        pick.setAttribute('aria-pressed',String(state.cats.includes(cat)));
        cats.append(pick);
      });
      const status=make('p',undefined,'trip-say');
      status.setAttribute('role','status');
      // Yolda sıradaki durak öne çıksın diye seçimler, rota kurulduktan sonraki açılışlarda kapalı gelir.
      const more=make('details'), chosen=['top',...categories].filter(cat=>state.cats.includes(cat)).map(cat=>t(cat==='top'?topLabel:cat));
      more.append(make('summary',[t(state.days===1?'1 gün':'{n} gün',{n:state.days}),...chosen].join(' · ')),days,cats);
      more.open=choosing;
      more.ontoggle=()=>{choosing=more.open};
      panel.replaceChildren(head(title),from,more,status);
    }
    const guide=(place,from)=>{
      const link=make('a',t('Yol tarifi al')+' ↗');
      link.href='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:place.lat+','+place.lng,...km(from,place)>WALK_KM?{}:{travelmode:'walking'}});
      link.target='_blank';link.rel='noopener noreferrer';
      return link;
    };
    const pin=(at,text,tint,title,cls='')=>L.marker([at.lat,at.lng],{icon:L.divIcon({className:'atlas-pin '+cls,html:'<span style="background:'+tint+';color:'+color(tint)+'">'+text+'</span>',iconSize:[26,26]}),title,alt:title,keyboard:false,riseOnHover:true});

    function draw(fit){
      label();
      atlas.classList.remove('trip-mark');
      pins.clearLayers();
      list.replaceChildren();
      list.hidden=!state.hotel;
      atlas.classList.toggle('trip-ready',!!state.hotel);
      map.invalidateSize();
      if(!state.hotel){
        askHotel();
        for(const place of all)L.circleMarker([place.lat,place.lng],{radius:5,color:'white',weight:1,fillColor:place.color,fillOpacity:.8,interactive:false}).addTo(pins);
        if(fit)map.fitBounds(pins.getBounds(),{padding:[24,24],maxZoom:15,animate:false});
        return;
      }
      settings();
      const {hotel,day}=state, seen=visited(day), stops=state.plan[day].map(name=>byName.get(name));
      const path=[start(day),...stops,hotel], length=total(path);
      const planned=new Map(state.plan.flatMap((names,i)=>names.map(name=>[name,i]))), finished=new Set(state.done.map(item=>item.name));

      if(state.plan.length>1){
        const tabs=make('div',undefined,'trip-days');
        state.plan.forEach((names,i)=>{
          const tab=press(t('{n}. gün',{n:i+1})+' · '+(names.length+visited(i).length),()=>{state.day=i;change(true);list.querySelectorAll('.trip-days button')[i].focus({preventScroll:true})});
          tab.setAttribute('aria-pressed',String(i===day));
          tabs.append(tab);
        });
        list.append(tabs);
      }
      if(stops.length){
        list.append(make('p',t(seen.length?'{n} durak kaldı, otele dönüş dahil yaklaşık {km}':'{n} durak, otele dönüş dahil yaklaşık {km}',{n:stops.length,km:away(length)})+' · '+spent(length),'trip-sum'));
        const note=make('small',t(walks?'Duraklar arası mesafeler gerçek yürüyüş yolundan, ~ ile yazılanlar tahmini. Süreler molasız ve düz yola göredir.':'Yürüyüş yolları yüklenemedi, mesafe ve süreler tahmini.')+' '), fix=make('a',t('Haritada hata bildir')+' ↗');
        fix.href='https://www.openstreetmap.org/fixthemap';fix.target='_blank';fix.rel='noopener noreferrer';
        note.append(fix);
        list.append(note);
        if(!hotel.far){
          const exact=make('div',undefined,'trip-exact'), status=make('span'), refine=press(t('Otel mesafesini netleştir'),()=>measure(refine,status));
          status.setAttribute('role','status');
          status.textContent=t('Basınca otelin ve durakların konumu FOSSGIS yürüyüş servisine gider.');
          exact.append(refine,status);
          list.append(exact);
        }
        list.querySelector('.trip-sum').tabIndex=-1;
        if(stops.length>FULL_DAY)say(t('Bir güne çok durak düştü. Gün sayısını artırabilir veya bazılarını çıkarabilirsin.'));
        else if(path.slice(1).some((point,i)=>km(path[i],point)>WALK_KM))say(t('Bu rotada yürümek için uzun aralar var. Oralarda araç veya toplu taşıma kullan.'));
      }else list.append(make('p',t(seen.length?'Bu günün durakları bitti.':'Rotada durak yok. Yukarıdan bir kategori seç veya haritadaki noktalara dokunup ekle.'),'trip-sum'));

      const rows=make('ol');
      stops.forEach((place,i)=>{
        const number=seen.length+i+1, row=make('li',undefined,i?'':'trip-next'), badge=make('span',number,'trip-no'), text=make('div'), tools=make('div',undefined,'trip-tools');
        badge.style.background=place.color;badge.style.color=color(place.color);
        const name=press(t(place.name),()=>{map.setView([place.lat,place.lng],Math.max(16,map.getZoom()),{animate:false});marker.openPopup()},'trip-name');
        if(!i)text.append(make('span',t('Sıradaki durak'),'trip-tag'));
        text.append(name,make('span',t(place.category)+' · '+t(i?'önceki duraktan {km}':seen.length?'son gezdiğin yerden {km}':'otelden {km}',{km:leg(path[i],place)})+' · '+spent(km(path[i],place)),'trip-sub'));
        const visit=press(t('Gezdim')+' ✓',()=>{
          state.plan[day]=without(state.plan[day],place.name);
          state.done.push({name:place.name,day});
          change();
          (list.querySelector('.trip-visit')||list.querySelector('a,button'))?.focus({preventScroll:true});
        },'trip-visit');
        visit.setAttribute('aria-label',t('Gezdim')+': '+t(place.name));
        const out=press(t('Çıkar'),()=>remove(place.name),'link');
        out.setAttribute('aria-label',t('Çıkar')+': '+t(place.name));
        tools.append(guide(place,path[i]),visit,out);
        text.append(tools);
        row.append(badge,text);
        rows.append(row);
        const popup=make('div');
        popup.append(make('strong',t(place.name)),make('br'),tDetail(place.detail),make('br'),guide(place,path[i]));
        const marker=pin(place,number,place.color,t(place.name),i?'':'trip-first').addTo(pins).bindPopup(popup,{maxWidth:205,minWidth:135});
      });
      if(stops.length||seen.length){
        const last=make('li',undefined,'trip-home'), text=make('div'), tools=make('div',undefined,'trip-tools');
        text.append(make('strong',t('Otele dönüş')),make('span',leg(path.at(-2),hotel)+' · '+spent(km(path.at(-2),hotel)),'trip-sub'));
        tools.append(guide(hotel,path.at(-2)));
        text.append(tools);
        last.append(make('span','⌂','trip-no'),text);
        rows.append(last);
      }
      list.append(rows);
      if(seen.length){
        const box=make('div',undefined,'trip-done');
        box.append(make('strong',t('Gezdiklerin')));
        for(const place of seen){
          const row=make('p',t(place.name)+' ');
          const undo=press(t('Geri al'),()=>{state.done=state.done.filter(item=>item.name!==place.name);state.plan[day]=[place.name,...state.plan[day]];change()},'link');
          undo.setAttribute('aria-label',t('Geri al')+': '+t(place.name));
          row.append(undo);
          box.append(row);
        }
        list.append(box);
      }
      list.append(press(t('Rotayı ve otelimi sil'),()=>{state=null;save();leave()},'link trip-wipe'));

      if(stops.length)L.polyline(path.map(p=>[p.lat,p.lng]),{color:'#303630',weight:3,opacity:.75,dashArray:'6 7',interactive:false}).addTo(pins);
      pin(hotel,'⌂','#303630',hotel.name,'trip-bed').addTo(pins).bindPopup(make('strong',hotel.name));
      const frame=pins.getBounds();
      // Rotada olmayan yerler küçük nokta olarak durur, dokununca eklenir.
      for(const place of all){
        const when=planned.get(place.name);
        if(when===day)continue;
        const popup=make('div');
        popup.append(make('strong',t(place.name)),make('br'),t(place.category),make('br'));
        if(finished.has(place.name))popup.append(t('Gezdin')+' ✓');
        else if(when!==undefined)popup.append(t('{n}. gün',{n:when+1}));
        else popup.append(press(t('Rotaya ekle'),()=>{map.closePopup();add(place.name)},'trip-add'));
        L.circleMarker([place.lat,place.lng],{radius:7,color:'white',weight:1.5,fillColor:place.color,fillOpacity:finished.has(place.name)?.3:.65}).addTo(pins).bindPopup(popup,{maxWidth:205,minWidth:135});
      }
      if(fit)map.fitBounds(frame,{padding:[30,30],maxZoom:16,animate:false});
    }
    state=load();
    label();
    if(state?.open)enter();
  }
  window.hotelTrip={open,order,plan,total,suggest,setWalks,real};
})();
