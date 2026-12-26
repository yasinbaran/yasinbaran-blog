// Diğer dillerdeki Yasin AI. Türkçe sayfada profile.js çalışır.
// İlk on iki konunun sırası cloud/worker.mjs içindeki etiketlerle aynı olmalı. Yalnızca sitede yazan bilgileri kullan.
(() => {
  const ALL = {
    en: {
      unknown: 'I don’t know the answer, it isn’t on the site. You can ask about travel, work, sport, education or projects.',
      guess: 'I don’t know the exact answer. The closest information is: ', wait: 'Finding the topic of your question…',
      been: 'Yasin has visited {country}.', plan: '{country} is on Yasin’s list.', open: 'Open the {country} guide →', list: 'Yasin has visited {n} countries: ', all: 'All travels →',
      topics: [
        ['who about introduc hello hi bio yourself', 'Yasin Baran is a software engineer, traveller and licensed athlete, and co-founder of Green Digital Studio. In his spare time he runs trails, travels by camper van and plays the ukulele.', 'about'],
        ['countr travel visit trip world map been', '', 'kesifler'],
        ['camp van camper nature holiday vacation motorhome', 'Yasin loves travelling in his camper van, hiking and camping. For him the best part is being able to stop wherever he is curious.', 'kesifler'],
        ['work job career engineer software programm developer java spring oracle technolog experience living', 'Yasin has been developing software for more than ten years. As a senior software engineer he works with Java, Spring Boot, Oracle and web technologies.', 'about'],
        ['project portfolio github built', 'Yasin’s projects include Green Digital Studio, Studio B Ambiance and the Daily Mindfulness Journal on this site.', 'projeler'],
        ['green agency company studio founder automation seo startup', 'Yasin is co-founder of Green Digital Studio. The team builds web and mobile apps and works on SEO, automation and AI.', 'projeler'],
        ['youtube channel video ambiance', 'Studio B Ambiance is the YouTube channel where Yasin shares his videos. He wants to turn it into a creative studio with a style of its own.', 'projeler'],
        ['journal diary mindful habit meditat yama niyama', 'Yasin built a journal with 32 questions to observe daily habits and relationships. You can keep your own. It is in Turkish.', 'gunluk'],
        ['sport run cycl bike triathlon duathlon yoga training trail', 'Yasin is a licensed athlete of the Turkish Triathlon Federation. He runs long distances and trails, cycles and trains for duathlon. Yoga and mobility are part of his routine.', 'about'],
        ['school universit study studied education degree graduat', 'Yasin studied Computer Engineering at Ondokuz Mayıs University and took his teaching certificate at Marmara University. He is a student of Physical Education and Sports Teaching at Çanakkale Onsekiz Mart University.', 'about'],
        ['instagram contact social linkedin reach follow email', 'You can find Yasin on Instagram as @baranlarinyasin. LinkedIn and other links are on the About page.', 'about'],
        ['hobb music instrument ukulele free', 'Yasin plays the ukulele, makes videos and likes spending time in nature.', 'about']],
      facts: [
        [/\b(phone|address|salary|income|earn|married|wife|girlfriend|children|kids|family)\b/, 'That is private and isn’t shared here.', 'about'],
        [/\b(which|what|model|brand).*\b(van|camper|motorhome)/, 'Yasin’s camper van is a 2012 Fiat Ducato.', 'kesifler'],
        [/\b(races?|marathons?|utmb)\b/, 'Races Yasin has taken part in include the Istanbul Marathon, Kaçkar by UTMB, the Malta Marathon, the Valletta Marathon and the Istanbul Half Marathon.', 'about'],
        [/\b(where).*\b(live|from|born)|\bistanbul\b/, 'Yasin is from Yozgat and lives in Istanbul.', 'about'],
        [/\b(languages?|english)\b/, 'Yasin speaks English as a foreign language.', 'about'],
        [/\bfavou?rite\b/, 'Of all the places he has seen, Yasin loves Spain and Italy most. His favourite route is Italy, Switzerland, Alsace-Lorraine, Portugal and Spain.', 'kesifler']]
    },
    es: {
      unknown: 'No sé la respuesta, no aparece en el sitio. Puedes preguntar sobre viajes, trabajo, deporte, formación o proyectos.',
      guess: 'No sé la respuesta exacta. La información más cercana es: ', wait: 'Buscando el tema de tu pregunta…',
      been: 'Yasin ha visitado este país: {country}.', plan: 'Está en la lista de Yasin: {country}.', open: 'Abrir la guía: {country} →', list: 'Yasin ha visitado {n} países: ', all: 'Todos los viajes →',
      topics: [
        ['quien presenta hola biograf sobre', 'Yasin Baran es ingeniero de software, viajero y deportista federado, y cofundador de Green Digital Studio. En su tiempo libre corre por senderos, viaja en autocaravana y toca el ukelele.', 'about'],
        ['pais viaj visita mundo mapa', '', 'kesifler'],
        ['camping acampa autocaravana caravana naturaleza vacacion furgoneta', 'A Yasin le encanta viajar en su autocaravana, hacer senderismo y acampar. Para él lo mejor es poder parar donde algo le llama la atención.', 'kesifler'],
        ['trabaj empleo profes dedica carrera ingenier software program java spring oracle tecnolog experiencia', 'Yasin lleva más de diez años desarrollando software. Como ingeniero sénior trabaja con Java, Spring Boot, Oracle y tecnologías web.', 'about'],
        ['proyecto portafolio github creado', 'Entre los proyectos de Yasin están Green Digital Studio, Studio B Ambiance y el Diario de atención plena de este sitio.', 'projeler'],
        ['green agencia empresa estudio fundador automatiza seo', 'Yasin es cofundador de Green Digital Studio. El equipo crea aplicaciones web y móviles y trabaja en SEO, automatización e inteligencia artificial.', 'projeler'],
        ['youtube canal video ambiance', 'Studio B Ambiance es el canal de YouTube donde Yasin comparte sus vídeos. Quiere convertirlo en un estudio creativo con estilo propio.', 'projeler'],
        ['diario atencion habito medita yama niyama', 'Yasin creó un diario con 32 preguntas para observar los hábitos y las relaciones. Tú también puedes llevar el tuyo. Está en turco.', 'gunluk'],
        ['deport corr bici ciclis triatlon duatlon yoga entren sendero', 'Yasin es deportista de la Federación Turca de Triatlón. Corre largas distancias y por senderos, monta en bicicleta y entrena para duatlón. El yoga y la movilidad forman parte de su rutina.', 'about'],
        ['escuela universidad estudi educacion formacion carrera titulo', 'Yasin estudió Ingeniería Informática en la Universidad Ondokuz Mayıs y la formación pedagógica en la Universidad de Mármara. Estudia Magisterio de Educación Física y Deporte en la Universidad Çanakkale Onsekiz Mart.', 'about'],
        ['instagram contact social linkedin seguir correo', 'Encontrarás a Yasin en Instagram como @baranlarinyasin. LinkedIn y otros enlaces están en la página Sobre mí.', 'about'],
        ['aficion hobby musica instrumento ukelele ukulele', 'Yasin toca el ukelele, crea vídeos y disfruta de la naturaleza.', 'about']],
      facts: [
        [/\b(telefono|direccion|salario|sueldo|gana|casado|esposa|novia|hijos|familia)\b/, 'Eso es privado y no se comparte aquí.', 'about'],
        [/\b(que|cual|modelo|marca).*\b(autocaravana|caravana|furgoneta)/, 'La autocaravana de Yasin es una Fiat Ducato de 2012.', 'kesifler'],
        [/\b(carreras|maraton\w*|utmb)\b/, 'Yasin ha participado, entre otras, en el Maratón de Estambul, Kaçkar by UTMB, el Maratón de Malta, el Maratón de La Valeta y el Medio Maratón de Estambul.', 'about'],
        [/\bdonde.*\b(vive|es|nacio)|\bestambul\b/, 'Yasin es de Yozgat y vive en Estambul.', 'about'],
        [/\b(idiomas?|ingles)\b/, 'Yasin habla inglés como lengua extranjera.', 'about'],
        [/\bfavorit/, 'De todos los lugares que ha visto, los que más le gustan a Yasin son España e Italia. Su ruta favorita es Italia, Suiza, Alsacia-Lorena, Portugal y España.', 'kesifler']]
    },
    de: {
      unknown: 'Das weiß ich nicht, es steht nicht auf der Website. Du kannst nach Reisen, Arbeit, Sport, Ausbildung oder Projekten fragen.',
      guess: 'Die genaue Antwort kenne ich nicht. Am nächsten kommt: ', wait: 'Das Thema deiner Frage wird gesucht…',
      been: 'Yasin hat dieses Land besucht: {country}.', plan: 'Steht auf Yasins Liste: {country}.', open: 'Reiseführer öffnen: {country} →', list: 'Yasin hat {n} Länder besucht: ', all: 'Alle Reisen →',
      topics: [
        ['wer vorstell hallo biograf uber', 'Yasin Baran ist Softwareingenieur, Reisender und lizenzierter Sportler sowie Mitgründer von Green Digital Studio. In seiner Freizeit läuft er auf Trails, reist mit dem Wohnmobil und spielt Ukulele.', 'about'],
        ['land lander reis besucht welt karte', '', 'kesifler'],
        ['camping zelt wohnmobil camper natur urlaub', 'Yasin reist gern mit seinem Wohnmobil, wandert und zeltet. Am schönsten findet er, überall anhalten zu können, wo ihn etwas neugierig macht.', 'kesifler'],
        ['arbeit beruf job karriere ingenieur software programm java spring oracle technolog erfahrung', 'Yasin entwickelt seit über zehn Jahren Software. Als Senior-Softwareingenieur arbeitet er mit Java, Spring Boot, Oracle und Webtechnologien.', 'about'],
        ['projekt portfolio github gebaut', 'Zu Yasins Projekten gehören Green Digital Studio, Studio B Ambiance und das Achtsamkeitstagebuch auf dieser Website.', 'projeler'],
        ['green agentur firma unternehmen studio grunder automatisier seo', 'Yasin ist Mitgründer von Green Digital Studio. Das Team entwickelt Web- und Mobile-Apps und arbeitet an SEO, Automatisierung und KI.', 'projeler'],
        ['youtube kanal video ambiance', 'Studio B Ambiance ist der YouTube-Kanal, auf dem Yasin seine Videos teilt. Er möchte daraus ein kreatives Studio mit eigenem Stil machen.', 'projeler'],
        ['tagebuch achtsam gewohnheit medita yama niyama', 'Yasin hat ein Tagebuch mit 32 Fragen entwickelt, um Gewohnheiten und Beziehungen zu beobachten. Du kannst dein eigenes führen. Es ist auf Türkisch.', 'gunluk'],
        ['sport lauf lauft rad fahrrad triathlon duathlon yoga training trail', 'Yasin ist lizenzierter Sportler des Türkischen Triathlonverbands. Er läuft Langstrecken und Trails, fährt Rad und trainiert für Duathlon. Yoga und Mobility gehören zu seiner Routine.', 'about'],
        ['schule universitat studi ausbildung abschluss', 'Yasin studierte Technische Informatik an der Ondokuz-Mayıs-Universität und absolvierte die pädagogische Zusatzausbildung an der Marmara-Universität. Er studiert Lehramt Sport an der Çanakkale-Onsekiz-Mart-Universität.', 'about'],
        ['instagram kontakt social linkedin folgen mail erreich', 'Du findest Yasin auf Instagram als @baranlarinyasin. LinkedIn und weitere Links stehen auf der Seite Über mich.', 'about'],
        ['hobby hobbys musik instrument ukulele freizeit', 'Yasin spielt Ukulele, macht Videos und ist gern in der Natur.', 'about']],
      facts: [
        [/\b(telefon\w*|adresse|gehalt|verdien\w*|verheiratet|frau|freundin|kinder|familie)\b/, 'Das ist privat und wird hier nicht geteilt.', 'about'],
        [/\b(welch\w*|was|modell|marke).*\b(wohnmobil|camper)/, 'Yasins Wohnmobil ist ein Fiat Ducato, Baujahr 2012.', 'kesifler'],
        [/\b(rennen|wettkampf\w*|marathons?|utmb)\b/, 'Yasin hat unter anderem am Istanbul-Marathon, an Kaçkar by UTMB, am Malta-Marathon, am Valletta-Marathon und am Istanbul-Halbmarathon teilgenommen.', 'about'],
        [/\bwo.*\b(wohnt|lebt|her|geboren)|\bistanbul\b/, 'Yasin kommt aus Yozgat und lebt in Istanbul.', 'about'],
        [/\b(sprachen?|englisch)\b/, 'Yasin spricht Englisch als Fremdsprache.', 'about'],
        [/\blieblings/, 'Von allen Orten mag Yasin Spanien und Italien am liebsten. Seine Lieblingsroute ist Italien, Schweiz, Elsass-Lothringen, Portugal und Spanien.', 'kesifler']]
    },
    pt: {
      unknown: 'Não sei a resposta, não está no site. Podes perguntar sobre viagens, trabalho, desporto, formação ou projetos.',
      guess: 'Não sei a resposta exata. A informação mais próxima é: ', wait: 'A procurar o tema da tua pergunta…',
      been: 'O Yasin já visitou este país: {country}.', plan: 'Está na lista do Yasin: {country}.', open: 'Abrir o guia: {country} →', list: 'O Yasin visitou {n} países: ', all: 'Todas as viagens →',
      topics: [
        ['quem apresenta ola biograf sobre', 'Yasin Baran é engenheiro de software, viajante e atleta federado, e cofundador da Green Digital Studio. Nos tempos livres corre em trilhos, viaja de autocaravana e toca ukulele.', 'about'],
        ['pais viag viaj visit mundo mapa', '', 'kesifler'],
        ['campismo acampa autocaravana caravana natureza ferias', 'O Yasin adora viajar na sua autocaravana, caminhar e acampar. Para ele, o melhor é poder parar onde algo lhe desperta a curiosidade.', 'kesifler'],
        ['trabalh emprego profiss carreira engenheir software program java spring oracle tecnolog experiencia', 'O Yasin desenvolve software há mais de dez anos. Como engenheiro sénior, trabalha com Java, Spring Boot, Oracle e tecnologias web.', 'about'],
        ['projet projec portefolio github criou', 'Entre os projetos do Yasin estão a Green Digital Studio, o Studio B Ambiance e o Diário de atenção plena deste site.', 'projeler'],
        ['green agencia empresa estudio fundador automa seo', 'O Yasin é cofundador da Green Digital Studio. A equipa cria aplicações web e móveis e trabalha em SEO, automação e inteligência artificial.', 'projeler'],
        ['youtube canal video ambiance', 'O Studio B Ambiance é o canal de YouTube onde o Yasin partilha os seus vídeos. Quer transformá-lo num estúdio criativo com estilo próprio.', 'projeler'],
        ['diario atencao habito medita yama niyama', 'O Yasin criou um diário com 32 perguntas para observar os hábitos e as relações. Também podes ter o teu. Está em turco.', 'gunluk'],
        ['desport esport corr bicicleta ciclis triatlo duatlo yoga trein trilho', 'O Yasin é atleta da Federação Turca de Triatlo. Corre longas distâncias e em trilhos, anda de bicicleta e treina para duatlo. O yoga e a mobilidade fazem parte da sua rotina.', 'about'],
        ['escola universidade estud educacao formacao curso', 'O Yasin estudou Engenharia Informática na Universidade Ondokuz Mayıs e fez a formação pedagógica na Universidade de Mármara. Estuda Ensino de Educação Física e Desporto na Universidade Çanakkale Onsekiz Mart.', 'about'],
        ['instagram contact contat social linkedin seguir mail', 'Encontras o Yasin no Instagram como @baranlarinyasin. O LinkedIn e outras ligações estão na página Sobre mim.', 'about'],
        ['passatempo hobby musica instrumento ukulele', 'O Yasin toca ukulele, faz vídeos e gosta de passar tempo na natureza.', 'about']],
      facts: [
        [/\b(telefone|morada|endereco|salario|ganha|casado|mulher|namorada|filhos|familia)\b/, 'Isso é privado e não é partilhado aqui.', 'about'],
        [/\b(que|qual|modelo|marca).*\b(autocaravana|caravana)/, 'A autocaravana do Yasin é uma Fiat Ducato de 2012.', 'kesifler'],
        [/\b(corridas|provas|maraton\w*|utmb)\b/, 'O Yasin participou, entre outras, na Maratona de Istambul, no Kaçkar by UTMB, na Maratona de Malta, na Maratona de Valeta e na Meia Maratona de Istambul.', 'about'],
        [/\bonde.*\b(vive|mora|e|nasceu)\b|\bistambul\b/, 'O Yasin é de Yozgat e vive em Istambul.', 'about'],
        [/\b(linguas?|idiomas?|ingles)\b/, 'O Yasin fala inglês como língua estrangeira.', 'about'],
        [/\b(favorit|preferid)/, 'De todos os lugares que viu, o Yasin gosta mais de Espanha e Itália. A sua rota favorita é Itália, Suíça, Alsácia-Lorena, Portugal e Espanha.', 'kesifler']]
    },
    it: {
      unknown: 'Non conosco la risposta, sul sito non c’è. Puoi chiedere di viaggi, lavoro, sport, formazione o progetti.',
      guess: 'Non conosco la risposta esatta. L’informazione più vicina è: ', wait: 'Cerco l’argomento della tua domanda…',
      been: 'Yasin ha già visitato questo paese: {country}.', plan: 'È nella lista di Yasin: {country}.', open: 'Apri la guida: {country} →', list: 'Yasin ha visitato {n} paesi: ', all: 'Tutti i viaggi →',
      topics: [
        ['presenta ciao biograf parlami', 'Yasin Baran è ingegnere del software, viaggiatore e atleta tesserato, e cofondatore di Green Digital Studio. Nel tempo libero corre sui sentieri, viaggia in camper e suona l’ukulele.', 'about'],
        ['paes viagg visitat visto mondo mappa', '', 'kesifler'],
        ['campegg camper roulotte natura vacanz', 'Yasin ama viaggiare con il suo camper, camminare e campeggiare. Per lui il bello è potersi fermare dove qualcosa lo incuriosisce.', 'kesifler'],
        ['lavor mestiere profession carriera ingegner software programm java spring oracle tecnolog esperienz', 'Yasin sviluppa software da oltre dieci anni. Come ingegnere senior lavora con Java, Spring Boot, Oracle e tecnologie web.', 'about'],
        ['progett portfolio github creato', 'Tra i progetti di Yasin ci sono Green Digital Studio, Studio B Ambiance e il Diario di consapevolezza di questo sito.', 'projeler'],
        ['green agenzia aziend studio fondator automaz seo', 'Yasin è cofondatore di Green Digital Studio. Il team crea applicazioni web e mobili e si occupa di SEO, automazione e intelligenza artificiale.', 'projeler'],
        ['youtube canale video ambiance', 'Studio B Ambiance è il canale YouTube dove Yasin condivide i suoi video. Vuole farne uno studio creativo con uno stile proprio.', 'projeler'],
        ['diario consapevol abitudin medita yama niyama', 'Yasin ha creato un diario con 32 domande per osservare abitudini e relazioni. Puoi averne uno anche tu. È in turco.', 'gunluk'],
        ['sport corr corsa biciclett ciclis triathlon duathlon yoga allena trail', 'Yasin è un atleta della Federazione turca di triathlon. Corre lunghe distanze e sui sentieri, va in bicicletta e si allena per il duathlon. Yoga e mobilità fanno parte della sua routine.', 'about'],
        ['scuola universit studi istruzione formazione laurea', 'Yasin ha studiato Ingegneria informatica all’Università Ondokuz Mayıs e ha completato la formazione pedagogica all’Università di Marmara. Studia Insegnamento di educazione fisica e sport all’Università Çanakkale Onsekiz Mart.', 'about'],
        ['instagram contatt social linkedin seguire mail', 'Trovi Yasin su Instagram come @baranlarinyasin. LinkedIn e altri collegamenti sono nella pagina Chi sono.', 'about'],
        ['hobby passatemp musica strumento ukulele', 'Yasin suona l’ukulele, realizza video e ama passare il tempo nella natura.', 'about']],
      facts: [
        [/\b(telefono|indirizzo|stipendio|guadagna|sposato|moglie|fidanzata|figli|famiglia)\b/, 'È un’informazione privata e non viene condivisa qui.', 'about'],
        [/\b(che|quale|modello|marca).*\b(camper|furgone)/, 'Il camper di Yasin è un Fiat Ducato del 2012.', 'kesifler'],
        [/\b(gare|gara|maraton\w*|utmb)\b/, 'Yasin ha partecipato, tra le altre, alla Maratona di Istanbul, al Kaçkar by UTMB, alla Maratona di Malta, alla Maratona di La Valletta e alla Mezza maratona di Istanbul.', 'about'],
        [/\bdove?\b.*\b(vive|vivi|abita|abiti|nato)\b|\bdi dove? (e|sei)\b|\bistanbul\b/, 'Yasin è di Yozgat e vive a Istanbul.', 'about'],
        [/\b(lingu[ae]|inglese)\b/, 'Yasin parla inglese come lingua straniera.', 'about'],
        [/\b(preferit|favorit)/, 'Tra tutti i luoghi che ha visto, Yasin preferisce la Spagna e l’Italia. Il suo percorso preferito è Italia, Svizzera, Alsazia-Lorena, Portogallo e Spagna.', 'kesifler']]
    }
  };
  const A = ALL[siteLang];
  const pages = {about:'about.html',projeler:'projeler.html',kesifler:'kesifler.html',gunluk:siteBase+'gunluk.html'};
  const labels = {about:'Hakkımda',projeler:'Projeler',kesifler:'Keşifler',gunluk:'Günlük'};
  const words = text => text.toLowerCase().replaceAll('ı','i').normalize('NFD').replace(/\p{M}/gu,'').match(/[a-z]+|\d+/g) || [];
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => values[key]);
  const form = document.querySelector('#ask-form'), input = form.querySelector('input'), reply = document.querySelector('#reply');
  let request = 0, guides;
  const link = (href, text) => Object.assign(document.createElement('a'), {href, textContent: text});
  const show = (...parts) => { reply.replaceChildren(...parts); reply.hidden = false; };
  const say = (text, page) => show(text + ' ', link(pages[page], t(labels[page]) + ' →'));
  const names = (query, name) => { const w = words(name); return w.length && query.some((_, i) => w.every((part, k) => query[i + k] === part)); };
  function place(query) {
    const all = Object.entries(guides).map(([code, g]) => [code, g, tCountry(code, g.name)]);
    const country = all.filter(([, , name]) => names(query, name)).sort((a, b) => b[2].length - a[2].length)[0];
    // Tek sözcüklük kısa şehir adları günlük dildeki sözcüklerle karışabilir.
    const town = all.flatMap(([code, g, name]) => g.maps.map(m => [code, g, name, m.city, tCity(m.city, code)])).filter(row => row[4].length > 3 && names(query, row[4])).sort((a, b) => b[4].length - a[4].length)[0];
    const found = country || town;
    if (!found) return false;
    const [code, g, name] = found, city = !country && town;
    show(fill(g.planned ? A.plan : A.been, {country: name}) + ' ', link(guideUrl(g.name) + (city ? '?sehir=' + encodeURIComponent(city[3]) + '#haritalar' : ''), fill(A.open, {country: city ? city[4] : name})));
    return true;
  }
  function visited() {
    const list = document.createElement('div'), seen = Object.entries(guides).filter(([, g]) => !g.planned).map(([code, g]) => [tCountry(code, g.name), g.name]).sort((a, b) => a[0].localeCompare(b[0], siteLang));
    list.className = 'country-questions';
    for (const [name, original] of seen) list.append(link(guideUrl(original), name), ' ');
    show(fill(A.list, {n: seen.length}), list, link('kesifler.html', A.all));
  }
  async function answer() {
    const current = ++request, query = words(input.value), sentence = query.join(' ');
    if (!query.length) return;
    const fact = A.facts.find(([pattern]) => pattern.test(sentence));
    if (fact) return say(fact[1], fact[2]);
    try { guides ??= await fetch(siteBase + 'guides.json').then(response => response.json()); } catch {}
    if (current !== request || guides && place(query)) return;
    const scores = A.topics.map(([terms]) => query.reduce((sum, word) => sum + Math.max(0, ...terms.split(' ').map(term => word === term ? 3 : term.length > 2 && word.startsWith(term) ? 2 : 0)), 0));
    let best = Math.max(...scores), index = scores.indexOf(best), guessed = false;
    if (!best) {
      show(A.wait);
      try {
        const response = await fetch('/api/profile',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:input.value}),signal:AbortSignal.timeout(95000)});
        const {topic} = response.ok ? await response.json() : {};
        if (A.topics[topic]) { index = topic; guessed = true; }
      } catch {}
      if (current !== request) return;
      if (!guessed) return say(A.unknown, 'about');
    }
    if (index === 1 && guides) return visited();
    say((guessed ? A.guess : '') + (A.topics[index][1] || A.unknown), A.topics[index][2]);
  }
  form.onsubmit = event => { event.preventDefault(); answer(); };
  for (const button of document.querySelectorAll('#ideas button')) button.onclick = () => { input.value = button.textContent; answer(); };
})();
