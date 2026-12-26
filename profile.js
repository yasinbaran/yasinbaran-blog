(() => {
  const topics = [
    ['kimdir kim tanıt kendini anlat hakkında merhaba selam biyografi','Yasin Baran yazılım mühendisi, gezgin ve lisanslı sporcu. Green Digital Studio’nun kurucu ortağı. Boş zamanlarında patikalarda koşuyor, karavanla geziyor ve ukulele çalıyor.','about'],
    ['ülke gezdin gezdi seyahat gezi dünya dolaştın rota harita ziyaret','Yasin’in gezdiği ülkeler Keşifler sayfasındaki haritada. Hayali dünyanın her köşesini görmek.','kesifler'],
    ['karavan kamp doğa tatil','Yasin karavanıyla seyahat etmeyi, doğa yürüyüşlerini ve kamp yapmayı seviyor. Yolda merak ettiği yerlerde durabilmek onun için bu yolculukların en güzel tarafı.','kesifler'],
    ['iş meslek teknoloji yazılım mühendis çalışıyor çalışıyorsun kariyer deneyim tecrübe java spring oracle programlama kod','Yasin 10 yılı aşkın süredir yazılım geliştiriyor. Kıdemli yazılım mühendisi olarak Java, Spring Boot, Oracle ve web teknolojileriyle çalışıyor.','about'],
    ['proje geliştirdin üretiyor çalışmalar uğraş portföy github','Yasin’in projeleri arasında Green Digital Studio, Studio B Ambiance ve bu sitedeki Günlük Farkındalık Defteri var.','projeler'],
    ['green digital ajans şirket girişim kurucu otomasyon seo','Yasin, Green Digital Studio’nun kurucu ortağı. Ekip web ve mobil uygulamalar geliştiriyor, SEO, otomasyon ve yapay zekâ alanlarında çalışıyor.','projeler'],
    ['youtube kanal video içerik ambiance studio','Studio B Ambiance, Yasin’in videolarını paylaştığı YouTube kanalı. Hedefi onu kendi tarzı olan yaratıcı bir stüdyoya dönüştürmek.','projeler'],
    ['günlük defter farkındalık rutin yama niyama meditasyon','Yasin, günlük alışkanlıklarını ve ilişkilerini gözlemlemek için 32 soruluk bir defter geliştirdi. Sen de kendi günlüğünü tutabilirsin.','gunluk'],
    ['spor koşu patika bisiklet triatlon duatlon yoga antrenman yarış','Yasin Türkiye Triatlon Federasyonu lisanslı sporcusu. Uzun mesafe ve patika koşuları yapıyor, bisiklete biniyor ve duatlona hazırlanıyor. Yoga ve mobilite de rutininde.','about'],
    ['okul üniversite eğitim öğrenim okudu mezun bölüm formasyon','Yasin’in eğitim geçmişinde Ondokuz Mayıs Üniversitesi Bilgisayar Mühendisliği ve Marmara Üniversitesi Pedagojik Formasyon var. Çanakkale Onsekiz Mart Üniversitesi’nde Beden Eğitimi ve Spor Öğretmenliği öğrencisi.','about'],
    ['instagram iletişim sosyal linkedin ulaş takip','Yasin’i Instagram’da @baranlarinyasin adıyla bulabilirsin. LinkedIn ve diğer bağlantıları Hakkımda sayfasında.','about'],
    ['hobi müzik enstrüman ukulele çalıyor','Yasin ukulele çalıyor, video üretiyor ve doğada zaman geçirmeyi seviyor.','about']
  ];
  const pages = {about:'about.html',projeler:'projeler.html',kesifler:'kesifler.html',yazilar:'yazilar.html',gizlilik:'gizlilik.html',gunluk:'gunluk.html'};
  const labels = {about:'Hakkımda',projeler:'Projeler',kesifler:'Keşifler',yazilar:'Yazılar',gizlilik:'Gizlilik',gunluk:'Günlük'};
  // Sık sorular. Kalıplar aksansız küçük harfle eşleşir ve sıra önemlidir: ilk uyan yanıt verilir.
  // Yalnızca sitede yazan bilgileri kullan. Bilinmeyeni açıkça söyle.
  // Ülke aramasından önce bakılanlar: kişisel sorular ve sitede olmayan bilgiler.
  const personal = [
    [/\b(telefon|ev adres\w*|adresin\w*|adresi ne|tc|kimlik no|maas|kazan[ci]|gelir)/,'Bu özel bir bilgi, burada paylaşılmıyor.','about'],
    [/\bkaravan.*\b(model|marka|hangi|yil|tip)|\b(model|marka)\w*.*\bkaravan/,'Yasin’in karavanı 2012 model bir Fiat Ducato.','kesifler'],
    [/\bkaravan.*\b(fiyat|kac|ne kadar|ozellik|nereden|satin|motor)/,'Yasin’in karavanı 2012 model bir Fiat Ducato. Diğer ayrıntıları sitede yazmıyor, Instagram’dan (@baranlarinyasin) sorabilirsin.','kesifler'],
    [/\b(madalya|derece|kupa|sampiyon|kacinci|bitirme sure)/,'Yasin’in yarış dereceleri sitede yazmıyor. Katıldığı yarışları sorabilirsin.','about'],
    [/\b(yaris|maraton|kosusu\b|utmb|kackar)/,'Yasin’in katıldığı yarışlar arasında İstanbul Maratonu, Kaçkar by UTMB, Malta Maratonu, Valletta Maratonu, Cadde 10K, İstanbul Yarı Maratonu, Uğur Mumcu Koşusu ve İstanbul’u Koşuyorum Üsküdar etabı var.','about'],
    // Yaş zamanla eskidiği için tarihiyle yazılır.
    [/\b(dogum|dogdu|burc)/,'Yasin’in doğum tarihi sitede yazmıyor.','about'],
    [/\b(kac yasin|yasin kac$|yasi kac|yasiniz)/,'Yasin, Aralık 2026 itibarıyla 32 yaşında.','about'],
    [/\b(evli|bekar|sevgili|esi|cocug\w*|cocuk\w*|ailesi|kardes\w*)\b/,'Yasin özel hayatını burada paylaşmıyor.','about'],
    [/\b(nereli|memleket|yozgat|nerede (yasi|otur)|hangi sehirde (yasi|otur)|istanbul\w* (da |de )?(mi )?(yasi|otur))/,'Yasin Yozgatlı, İstanbul’da yaşıyor.','about'],
    [/\b(yabanci dil|kac dil|hangi dilleri|ingilizce|almanca|fransizca|ispanyolca)/,'Yasin yabancı dil olarak İngilizce konuşuyor.','about'],
    [/\b(en sevdig\w*|favori|en begendi\w*|en guzel).*\brota/,'Yasin’e göre en güzel rota İtalya, İsviçre, Alsas-Loren, Portekiz ve İspanya rotası.','kesifler'],
    [/\b(en sevdig\w*|favori|en begendi\w*).*\b(ulke|sehir|yer)/,'Yasin bütün şehirlerini düşününce en çok İspanya’yı ve İtalya’yı seviyor. Ona göre en güzel rota da İtalya, İsviçre, Alsas-Loren, Portekiz ve İspanya rotası.','kesifler'],
    [/\b(hangi (sirket|firma)|nerede calis|isveren)/,'Yasin’in bugün hangi şirkette çalıştığı sitede yazmıyor. Kıdemli yazılım mühendisi ve Green Digital Studio’nun kurucu ortağı.','about'],
    [/\b(fiyat|ucret|kac para|teklif).*\b(site|uygulama|proje|web|seo|studio|ajans)|\b(site|uygulama|proje|web|seo|studio|ajans)\w*.*\b(fiyat|ucret|kac para|teklif)/,'Fiyatlar burada yazmıyor. Green Digital Studio’ya greendigitalstudio.com üzerinden ulaşabilirsin.','projeler']
  ];
  const answers = [
    [/^(merhaba|selam|gunaydin|iyi (gunler|aksamlar))( yasin)?$/,'Merhaba! Yasin’in işi, seyahatleri, sporu ve projeleri hakkında sorabilirsin.','about'],
    [/^(tesekkur|sag ?ol|eyvallah)/,'Rica ederim! Başka bir şey merak edersen buradayım.','about'],
    [/\b(yapay zeka misin|robot mu|sen kimsin|nasil calisiyorsun|yasin ai)/,'Ben Yasin AI, bu sitenin profil asistanıyım. Yanıtlarım Yasin’in sitede paylaştığı bilgilerden hazırlanmış metinlerdir, Yasin’in kendisi değilim.','about'],
    [/\b(gunluk|gunlug|defter).*\b(ucret|para|bedava|hesap ac|uye|kayit ol)|\bhesap ac/,'Günlük’ü hesap açmadan kullanabilirsin, kayıtların tarayıcında kalır. Cihazların arasında eşitlemek istersen kullanıcı adı ve parolayla hesap açabilirsin.','gunluk'],
    [/\b(parolami|sifremi) unuttum|\bhesab\w* .*\bsil/,'Parolanı kayıtta verilen kurtarma koduyla Günlük sayfasında sıfırlayabilirsin. Hesabını da oradaki Hesap ayarları bölümünden silebilirsin.','gunluk'],
    [/\b(gizlilik|kvkk|cerez|veriler\w*|guvenli mi)/,'Hangi verinin nerede saklandığı ve nasıl silindiği Gizlilik sayfasında yazıyor. Günlük’ü hesapsız kullanırsan yanıtların yalnızca tarayıcında durur.','gizlilik'],
    [/\b(kac soru|hangi sorular|32 soru|yama|niyama)/,'Günlük’te beş bölümde 32 soru var: sabah rutinleri, hareket ve meditasyon, duygular ve farkındalık, iletişim ve ilişkiler, beslenme, öğrenme ve paylaşım. Sorular yoganın Yama ve Niyama ilkelerinden ilham alıyor.','gunluk'],
    [/\b(gunluk|gunlug|defter).*\b(neden|niye|nicin|amac)|\b(neden|niye|nicin).*\b(gunluk|gunlug|defter)/,'Yasin defteri, bir koşunun kilometresini ölçmek kolayken birini ne kadar sabırla dinlediğini fark etmenin zor olmasından yola çıkarak geliştirdi. Bunu bir yazısında anlatıyor.','yazilar'],
    [/\b(blog|yazilar\w*|son yazi\w*|rss|makale)\b/,'Yasin’in yazıları Yazılar sayfasında. Yenilerini aynı sayfadaki RSS bağlantısıyla takip edebilirsin.','yazilar'],
    [/\b(kac yil\w*|ne zamandir|tecrube|deneyim)/,'Yasin on yılı aşkın süredir yazılım geliştiriyor. Bugün kıdemli yazılım mühendisi.','about'],
    [/\b(hangi teknoloji|programlama dil|yazilim dil|java|spring|oracle|backend)/,'Yasin Java, Spring Boot, Oracle ve modern web teknolojileriyle çalışıyor.','about'],
    [/\b(isini|isinin|yazilimi|meslegini).*\b(sev|neden|niye)/,'İşinin en sevdiği kısmı, karmaşık bir sistemi adım adım çözümleyip kullanımı ve bakımı kolay hâle getirmek.','about'],
    [/\b(birlikte calis|is birligi|isbirligi|site yaptir|uygulama yaptir|hizmet)/,'Green Digital Studio işletmeler için web siteleri ve mobil uygulamalar geliştiriyor, SEO, otomasyon ve yapay zekâ işleri yapıyor. Stüdyoya greendigitalstudio.com üzerinden, Yasin’e LinkedIn’den ulaşabilirsin.','projeler'],
    [/\b(beden egitimi|canakkale|hala ogrenci|ogrenci mi)/,'Evet, Yasin Çanakkale Onsekiz Mart Üniversitesi’nde Beden Eğitimi ve Spor Öğretmenliği okuyor.','about'],
    [/\b(formasyon|marmara|ogretmen)/,'Yasin pedagojik formasyonunu Marmara Üniversitesi’nde aldı. Şu an Çanakkale Onsekiz Mart Üniversitesi’nde Beden Eğitimi ve Spor Öğretmenliği öğrencisi.','about'],
    [/\b(bilgisayar muhendis|ondokuz mayis|omu)/,'Yasin Bilgisayar Mühendisliği’ni Ondokuz Mayıs Üniversitesi’nde okudu.','about'],
    [/\b(triatlon|duatlon|lisans)/,'Yasin Türkiye Triatlon Federasyonu lisanslı sporcusu ve duatlon için antrenman yapıyor.','about'],
    [/\b(yoga|mobilite)/,'Yoga ve mobilite çalışmaları Yasin’in rutininin bir parçası. Günlük Farkındalık Defteri de yoganın Yama ve Niyama ilkelerinden ilham alıyor.','about'],
    [/\b(bisiklet|pedal)/,'Yasin bisiklete biniyor ve duatlon için antrenman yapıyor.','about'],
    [/\bkaravan/,'Yasin karavanıyla seyahat etmeyi, doğa yürüyüşlerini ve kamp yapmayı seviyor. Yolda merak ettiği yerlerde durabilmek onun için bu yolculukların en güzel tarafı.','kesifler'],
    [/\b(ukulele|enstruman|muzik)/,'Yasin boş zamanlarında ukulele çalıyor.','about'],
    [/\b(mail|e posta|eposta|ulas\w*|iletisim|yaz(abilir|ayim))/,'Yasin’e Instagram’dan (@baranlarinyasin) veya LinkedIn’den (yasinbaran) ulaşabilirsin. Bağlantılar Hakkımda sayfasında.','about']
  ];
  const words = text => text.toLowerCase().replaceAll('ı','i').normalize('NFD').replace(/\p{M}/gu,'').match(/[a-z]+|\d+/g) || [];
  const examples = topics.map(([terms]) => words(terms));
  const form = document.querySelector('#ask-form');
  const input = form.querySelector('input');
  const reply = document.querySelector('#reply');
  let request = 0;
  let guides;
  function matchesPlace(query, name) {
    const tokens = words(name);
    if (!tokens.length) return false;
    return query.some((_, start) => tokens.every((token, offset) => {
      const value = query[start + offset];
      if (value === token) return true;
      return offset === tokens.length - 1 && value?.startsWith(token) &&
        /^(?:[dt][ae](?:n|ki)?|y?[aei]|n?in|nin|ya|ye|yi|yu)$/.test(value.slice(token.length));
    }));
  }
  // Günlük dilde başka anlama gelen şehir adları yalnızca ek veya gezi sözcüğüyle şehir sayılır: “Nice’te”, “Nice rehberi”.
  const COMMON = new Set('kara sur bor man bo ho mir same hama salt ham bar david mary arta laura nida bata goma sola nui nice os oran humus eger hue iskele nis kep keren ella narin tamale susa seki patan seria salto rita labe turku derne colon akka bender atar hive'.split(' '));
  async function showGuide(query, data, current) {
    // “Sana nasıl ulaşırım?” ve “programlama dili” şehir sormaz, “Sana’da ne yenir?” sorar.
    query = query.filter((word,i) => !['sana','dili'].includes(word) || /^(da|dan|ya|nin)$/.test(query[i+1]));
    const items = Object.entries(data);
    const match = items.find(([,g]) => [g.name,...(g.aliases||[])].some(name=>matchesPlace(query,name))) ||
      items.find(([,g]) => [g.city,...(g.maps||[]).filter(m=>m.groups&&!m.about||g.atlasFile&&m===g.maps[0]).map(m=>m.city),...(g.visitedPlaces||[]).map(place=>place.name),...(g.days||[]).map(day=>day[0].split(',')[0])].some(city=>matchesPlace(query,city))) ||
      // Aynı adı taşıyanlarda uzun ad kazanır: “San Pedro de Atacama”, “San Pedro”dan önce gelir.
      items.flatMap(([code,g]) => (g.maps||[]).filter(m=>matchesPlace(query,m.city) && !(COMMON.has(words(m.city).join(' ')) && !query.some((word,i)=>word===words(m.city)[0] && /^([dt][ae]n?|y[aeiu]|n?[iu]n|gez.*|rehber.*|harita.*|rota.*|seh[ir].*)$/.test(query[i+1])))).map(m=>[words(m.city).length,code,g])).sort((a,b)=>b[0]-a[0]).map(([,code,g])=>[code,g])[0];
    if (!match) return false;
    const [code,g] = match;
    const single = g.maps.filter(m=>m.groups&&!m.about).length===1 || g.atlasFile;
    if(g.atlasFile && !g.maps[0].groups){
      try{
        const response=await fetch('maps/'+code+'.json');
        if(response.ok)g.maps[0].groups=await response.json();
      }catch{ /* Rota bilgileri çevrimdışı da okunabilir. */ }
      if(current!==request)return true;
    }
    const asked = g.maps.find(m=>!m.groups && matchesPlace(query,m.city));
    if(asked){
      try{
        const response=await fetch('sehirler/'+code+'.json');
        if(response.ok)Object.assign(asked,(await response.json()).find(item=>item.city===asked.city));
      }catch{ /* Ülke rotası yine yanıtlanır. */ }
      if(current!==request)return true;
    }
    const personal = query.some(w => /^(gezmis|gezdi|gitti|gitmis|gormus|gordu|dolasti|yasin|ziyaret)/.test(w));
    // Kampala ve Kampot şehir adıdır, “kamp” sorusu sayılmaz.
    if(!personal && query.some(w=>/^(kamp(i|a|ta|lar\w*|ing\w*)?$|karavan|cadir)/.test(w))){
      let camps=[];
      if(g.camps){
        try{
          const response=await fetch('kamp/'+code+'.json');
          if(response.ok)camps=await response.json();
        }catch{ /* Rehber bağlantısı yine verilir. */ }
        if(current!==request)return true;
      }
      const town=g.maps.filter(m=>matchesPlace(query,m.city)).sort((a,b)=>words(b.city).length-words(a.city).length)[0]?.city;
      const near=town?camps.filter(c=>c.near[town]!==undefined).sort((a,b)=>a.near[town]-b.near[town]):camps;
      const more=document.createElement('a');
      more.href=guideUrl(g.name)+(town?'?sehir='+encodeURIComponent(town):'')+(near.length?'#kamp':'#haritalar');
      more.textContent=near.length?'Kamp ve karavan haritasını aç →':g.name+' rehberini aç →';
      reply.replaceChildren(near.length?(town||g.name)+(town?' çevresindeki':' rehberindeki')+' kamp ve karavan alanları arasında '+near.slice(0,6).map(c=>c.name).join(', ')+' var. Gitmeden önce açık olduklarını kontrol et. ':(town||g.name)+' için kayıtlı bir kamp veya karavan alanı yok. ',more);
      reply.hidden=false;
      return true;
    }
    const intro = document.createElement('strong');
    intro.textContent = g.name+' · '+g.days.length+' günlük örnek rota';
    reply.replaceChildren();
    if (g.planned) reply.append(g.name+' gelecek rotalar arasında. ',document.createElement('br'));
    else if (personal || (g.visitedPlaces?.length && !g.maps.some(m=>matchesPlace(query,m.city)))) {
      reply.append('Yasin’in ziyaret ettiği ülkeler arasında '+g.name+' var. ');
      reply.append(g.visitedPlaces?.length ? (g.provinces ? g.provinces+' ilden '+g.visitedPlaces.length+' tanesini gezdi. ' : '')+'Gezdiği yerler: '+g.visitedPlaces.map(place=>place.name).join(', ')+'.' :
        'Hangi duraklara uğradığı henüz bu rehberde doğrulanmadı.');
      reply.append(document.createElement('br'));
    }
    if (g.caution)reply.append('Bu rota yalnızca bir taslak. Seyahat öncesinde resmi uyarıları kontrol et. ');
    if (code === 'UKR') reply.append('Savaş nedeniyle bu rota yalnızca geleceğe yönelik bir taslaktır. ');
    const wantsCategory=query.some(w=>/^(park|kahve|kafe|tatli|alisveris|muze|manzara|restoran|magaza|fotograf)/.test(w));
    const cityMap=g.maps.filter(m=>m.groups && matchesPlace(query,m.city)).sort((a,b)=>words(b.city).length-words(a.city).length)[0] || (wantsCategory && single ? g.maps.find(m=>m.groups) : undefined);
    if(cityMap && !personal){
      // Kahve ve tatlı, genel yeme içmeden önce denenir: “kahve nerede içilir” kafeleri sorar.
      const kinds=[
        [/^(kahve|kafe|tatli|pastane)/,'Kahve ve tatlı','kahve-ve-tatli'],
        [/^(yenir|yenen|yemek|yiye|icilir|restoran|lezzet|lokanta|mutfak)/,'Yeme içme','yeme-icme'],
        [/^(tarih|muze|kultur)/,'Tarih ve kültür','tarih-ve-kultur'],
        [/^(manzara|fotograf)/,'Manzara','manzara'],
        [/^(park|doga)/,'Parklar','parklar'],
        [/^(alisveris|magaza)/,'Alışveriş','alisveris']];
      const [,category,id]=kinds.find(([pattern])=>query.some(word=>pattern.test(word)))||[];
      if(cityMap.about && !category)reply.append(cityMap.city+' ('+g.name+'): '+cityMap.about,document.createElement('br'));
      if(category==='Yeme içme')reply.append(g.name+' mutfağından: '+g.food+' '+g.drink,document.createElement('br'));
      const places=category ? cityMap.groups.find(group=>group[0]===category)?.[2] : cityMap.groups.map(group=>group[2][0]);
      const mapLink=document.createElement('a');
      mapLink.href=guideUrl(g.name)+'?sehir='+encodeURIComponent(cityMap.city)+(category && places?'&kategori='+id:'')+'#haritalar';
      mapLink.textContent=cityMap.city+' haritasını aç →';
      reply.append(places ? cityMap.city+' haritasındaki '+(category?'“'+category+'” durakları arasında ':'duraklar arasında ')+places.map(place=>place[0]).join(', ')+' var. ' : 'Bu kategoride henüz kayıtlı bir durak yok. ',mapLink);
      reply.hidden=false;
      return true;
    }
    if (query.some(w=>/^(yenir|icilir|yemek|lezzet|mutfak|tatlar)/.test(w))) {
      reply.append(g.food+' '+g.drink,document.createElement('br'));
    }
    reply.append(intro);
    const list = document.createElement('ol');
    for (const [city,first,last] of g.days) {
      const line = document.createElement('li');
      line.textContent = city+' · '+first+' → '+last;
      list.append(line);
    }
    const link = document.createElement('a');
    link.href = guideUrl(g.name);
    link.textContent = g.name+' rehberini ve harita bağlantılarını aç →';
    reply.append(list,link);
    reply.hidden = false;
    return true;
  }
  function say(text,page) {
    const link = document.createElement('a');
    link.href = pages[page];
    link.textContent = ' '+labels[page]+' →';
    reply.replaceChildren(text,link);
    reply.hidden = false;
  }
  async function answer() {
    const current = ++request;
    const query = words(input.value);
    const sentence = query.join(' ');
    const unknown = personal.find(([pattern]) => pattern.test(sentence));
    if (unknown) return say(unknown[1],unknown[2]);
    if (query.length) {
      try {
        guides ??= await fetch('guides.json', {cache:'no-cache'}).then(response=>response.json());
      } catch { /* Genel profil yanıtları çevrimdışıyken de çalışır. */ }
      if (current !== request) return;
      if (guides && await showGuide(query,guides,current)) return;
    }
    const known = answers.find(([pattern]) => pattern.test(sentence));
    if (known) return say(known[1],known[2]);
    const scores = examples.map(terms => query.reduce((score,w) => score + Math.max(0,...terms.map(t =>
      w === t ? 3 : t.length >= 3 && w.startsWith(t) ? 2 : w.length >= 4 && t.startsWith(w) ? 1 : 0)),0));
    let best = Math.max(...scores);
    let index = scores.indexOf(best);
    let guessed = false;
    if (!best && query.length) {
      reply.hidden = false;
      reply.textContent = 'Qwen sorunun konusunu belirliyor…';
      try {
        const response = await fetch('/api/profile',{method:'POST',credentials:'omit',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({question:input.value}),signal:AbortSignal.timeout(95000)});
        if (response.ok) {
          const {topic} = await response.json();
          if (Number.isInteger(topic) && topics[topic]) {index=topic;best=1;guessed=true}
        }
      } catch {}
      if(current!==request)return;
    }
    if (guides && ((best && !guessed && index === 1) || query.some(w=>/^(gezece|gidece|planla)/.test(w)))) {
      const list = document.createElement('div');
      list.className = 'country-questions';
      const future=query.some(w=>/^(gezece|gidece|planla)/.test(w));
      const options = Object.values(guides).filter(g=>!!g.planned===future).sort((a,b)=>a.name.localeCompare(b.name,'tr'));
      for (const {name} of options.slice(0,future?8:options.length)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = name;
        button.onclick = () => {
          input.value = future ? name+' için rota öner' : name+' gezisinde Yasin nereleri görmüş?';
          answer();
          reply.scrollIntoView({block:'nearest'});
        };
        list.append(button);
      }
      const map = document.createElement('a');
      map.href = future?'kesifler.html#planlar':'kesifler.html';
      map.textContent = future?'Gezeceğim tüm ülkeler →':'Keşifler →';
      reply.replaceChildren(future?'Gelecek rotalar için bir ülke seç.':'Yasin '+options.length+' ülke gezdi. Örnek rotayı görmek için bir ülke seç.',list,map);
      reply.hidden = false;
      return;
    }
    if (!best) return say('Bunun yanıtını bilmiyorum, sitede yazmıyor. Seyahatler, iş, spor, eğitim veya projeler hakkında sorabilirsin.','about');
    const [,text,page] = topics[index];
    say((guessed ? 'Bunun tam yanıtını bilmiyorum. En yakın bilgi şu: ' : '')+text,page);
  }
  form.onsubmit = event => {event.preventDefault();answer()};
  for (const button of document.querySelectorAll('#ideas button')) button.onclick = () => {
    input.value = button.textContent;
    answer();
  };
})();
