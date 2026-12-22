(() => {
  const countries = 'Almanya, Arnavutluk, Avusturya, Çekya, Macaristan, Slovakya, Belçika, Bosna-Hersek, Danimarka, Fransa, Hollanda, İspanya, İsveç, İsviçre, İtalya, Karadağ, Kuzey Makedonya, Lüksemburg, Malta, Portekiz, Romanya, Sırbistan, Ukrayna, Vatikan ve Yunanistan';
  const topics = [
    ['kimdir kim tanıt kendini anlat hakkında merhaba selam biyografi','Yasin Baran yazılım mühendisi, gezgin ve lisanslı sporcu. Green Digital Studio’nun kurucu ortağı. Boş zamanlarında patikalarda koşuyor, karavanla geziyor ve ukulele çalıyor.','about'],
    ['ülke gezdin gezdi seyahat gezi dünya dolaştın rota harita ziyaret '+countries,'Yasin’in haritasında 25 ülke var. '+countries+'. Hayali dünyanın her köşesini görmek.','kesifler'],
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
  const words = text => text.toLowerCase().replaceAll('ı','i').normalize('NFD').replace(/\p{M}/gu,'').match(/[a-z]+/g) || [];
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
  function showGuide(query, data) {
    const items = Object.entries(data);
    const match = items.find(([,g]) => [g.name,...(g.aliases||[])].some(name=>matchesPlace(query,name))) ||
      items.find(([,g]) => [g.city,...(g.visitedPlaces||[]).map(place=>place.name),...g.days.map(day=>day[0].split(',')[0])].some(city=>matchesPlace(query,city)));
    if (!match) return false;
    const [code,g] = match;
    const personal = query.some(w => /^(gezmis|gezdi|gitti|gitmis|gormus|gordu|dolasti|yasin|ziyaret)/.test(w));
    const intro = document.createElement('strong');
    intro.textContent = g.name+' · '+g.days.length+' günlük örnek rota';
    reply.replaceChildren();
    if (personal || g.visitedPlaces?.length) {
      reply.append('Yasin’in ziyaret ettiği ülkeler arasında '+g.name+' var. ');
      reply.append(g.visitedPlaces?.length ? 'Gezdiği yerler: '+g.visitedPlaces.map(place=>place.name).join(', ')+'.' :
        'Hangi duraklara uğradığı henüz bu rehberde doğrulanmadı.');
      reply.append(document.createElement('br'));
    }
    if (code === 'UKR') reply.append('Savaş nedeniyle bu rota yalnızca geleceğe yönelik bir taslaktır. ');
    reply.append(intro);
    const list = document.createElement('ol');
    for (const [city,first,last] of g.days) {
      const line = document.createElement('li');
      line.textContent = city+' · '+first+' → '+last;
      list.append(line);
    }
    const link = document.createElement('a');
    link.href = 'rehber.html?ulke='+code;
    link.textContent = g.name+' rehberini ve harita bağlantılarını aç →';
    reply.append(list,link);
    reply.hidden = false;
    return true;
  }
  async function answer() {
    const current = ++request;
    const query = words(input.value);
    if (query.length) {
      try {
        guides ??= await fetch('guides.json', {cache:'no-cache'}).then(response=>response.json());
      } catch { /* Genel profil yanıtları çevrimdışıyken de çalışır. */ }
      if (current !== request) return;
      if (guides && showGuide(query,guides)) return;
    }
    const scores = examples.map(terms => query.reduce((score,w) => score + Math.max(0,...terms.map(t =>
      w === t ? 3 : t.length >= 3 && w.startsWith(t) ? 2 : w.length >= 4 && t.startsWith(w) ? 1 : 0)),0));
    let best = Math.max(...scores);
    let index = scores.indexOf(best);
    if (!best && query.length && !/adres|parola|telefon|özel|şifre|maaş/i.test(input.value)) {
      reply.hidden = false;
      reply.textContent = 'Qwen sorunun konusunu belirliyor…';
      try {
        const response = await fetch('/api/profile',{method:'POST',credentials:'omit',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({question:input.value}),signal:AbortSignal.timeout(95000)});
        if (response.ok) {
          const {topic} = await response.json();
          if (Number.isInteger(topic) && topics[topic]) {index=topic;best=1}
        }
      } catch {}
      if(current!==request)return;
    }
    if (best && index === 1 && guides) {
      const list = document.createElement('div');
      list.className = 'country-questions';
      const options = Object.values(guides).sort((a,b)=>a.name.localeCompare(b.name,'tr'));
      for (const {name} of options) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = name;
        button.onclick = () => {
          input.value = name+' gezisinde Yasin nereleri görmüş?';
          answer();
          reply.scrollIntoView({block:'nearest'});
        };
        list.append(button);
      }
      const map = document.createElement('a');
      map.href = 'kesifler.html';
      map.textContent = 'Keşifler →';
      reply.replaceChildren('Yasin '+options.length+' ülke gezdi. Örnek rotayı görmek için bir ülke seç.',list,map);
      reply.hidden = false;
      return;
    }
    const [,text,page] = topics[index];
    const link = document.createElement('a');
    link.href = (best ? page : 'about')+'.html';
    link.textContent = ' '+({about:'Hakkımda',projeler:'Projeler',kesifler:'Keşifler',gunluk:'Günlük'}[best ? page : 'about'])+' →';
    reply.replaceChildren(best ? text : 'Bu konuda paylaşılmış bir bilgi bulamadım. Seyahatler, eğitim veya projeler hakkında sorabilirsin.',link);
    reply.hidden = false;
  }
  form.onsubmit = event => {event.preventDefault();answer()};
  for (const button of document.querySelectorAll('#ideas button')) button.onclick = () => {
    input.value = button.textContent;
    answer();
  };
})();
