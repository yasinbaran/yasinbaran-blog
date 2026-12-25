async function initMap() {
  const get = id => document.getElementById(id);
  const [data,guides] = await Promise.all(['countries.json','guides.json'].map(file=>fetch(siteBase+file).then(r=>r.json())));
  const world = get("world");
  const legend = [...get("place").childNodes];
  const svg = name => document.createElementNS("http://www.w3.org/2000/svg",name);
  const label = guide => guide.shown + " · " + t(guide.planned ? "Gezeceğim" : "Gezdim");
  // Ülkenin en büyük parçasının ortası: uzak adalar ve tarih çizgisi merkezi kaydırmaz.
  const center = path => {
    const probe = svg("path");
    world.append(probe);
    const boxes = path.getAttribute("d").split(/(?=M)/).map(part => {
      probe.setAttribute("d",part);
      return probe.getBBox();
    });
    probe.remove();
    const {x,y,width,height} = boxes.reduce((a,b) => b.width*b.height > a.width*a.height ? b : a);
    return {x:x+width/2,y:y+height/2};
  };
  const rows = [];
  for (const [code,,d] of data) {
    const path = svg("path");
    path.setAttribute("d",d);
    const guide = guides[code];
    if (guide) guide.shown = tCountry(code,guide.name);
    else {
      path.setAttribute("aria-hidden","true");
      world.append(path);
      continue;
    }
    path.classList.add(guide.planned ? "planned" : "seen");
    const link = svg("a");
    link.setAttribute("href",guideUrl(guide.name));
    link.setAttribute("aria-label",label(guide));
    link.setAttribute("tabindex","-1");
    link.append(path);
    world.append(link);
    const row = {guide,link,d,...center(path)};
    link.onpointerenter = () => get("place").textContent = label(guide);
    link.onfocus = () => focusOn(row);
    link.onblur = reset;
    rows.push(row);
  }
  rows.sort((a,b) => a.guide.shown.localeCompare(b.guide.shown,siteLang));

  // Klavye: harita tek sekme durağıdır, ülkeler arasında ok tuşlarıyla gezilir.
  const outline = svg("path"), ring = svg("circle");
  for (const el of [outline,ring]) {
    el.setAttribute("class","marker");
    el.setAttribute("aria-hidden","true");
    world.append(el);
  }
  ring.setAttribute("r","11");
  let current = rows.find(row => row.guide.name === "Türkiye") || rows[0];
  current.link.setAttribute("tabindex","0");
  function reset() { get("place").replaceChildren(...legend); }
  function focusOn(row) {
    current.link.setAttribute("tabindex","-1");
    current = row;
    row.link.setAttribute("tabindex","0");
    outline.setAttribute("d",row.d);
    ring.setAttribute("cx",row.x);
    ring.setAttribute("cy",row.y);
    get("place").textContent = label(row.guide);
  }
  const arrows = {ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]};
  world.onpointerleave = reset;
  world.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    let target;
    if (arrows[event.key]) {
      const [h,v] = arrows[event.key];
      let best = Infinity;
      for (const row of rows) {
        const x = row.x-current.x, y = row.y-current.y;
        const ahead = x*h+y*v, aside = Math.abs(x*v)+Math.abs(y*h);
        if (row !== current && ahead > 0 && ahead >= aside/2 && ahead+aside*2 < best) {
          best = ahead+aside*2;
          target = row;
        }
      }
    } else if (event.key === "Home") target = rows[0];
    else if (event.key === "End") target = rows.at(-1);
    else if (/^\p{L}$/u.test(event.key)) {
      const letter = event.key.toLocaleLowerCase(siteLang), start = rows.indexOf(current)+1;
      target = [...rows.slice(start),...rows.slice(0,start)].find(row => row.guide.shown.toLocaleLowerCase(siteLang).startsWith(letter));
    } else return;
    event.preventDefault();
    target?.link.focus({preventScroll:true});
  };

  const visited = rows.filter(row => !row.guide.planned);
  get("total").textContent = t("{n} ülke",{n:visited.length});
  get("visited").replaceChildren(...visited.flatMap(({guide},i) => {
    const link = document.createElement("a");
    link.href = guideUrl(guide.name);
    link.textContent = guide.shown;
    return i ? [" · ",link] : [link];
  }));
}
initMap().catch(() => document.getElementById("total").textContent = t("Harita yüklenemedi."));
