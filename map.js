async function initMap() {
  const get = id => document.getElementById(id);
  const data = await (await fetch("countries.json")).json();
  data.find(([code])=>code==="CZE")[1]="Çekya";
  data.sort((a,b) => a[1].localeCompare(b[1], "tr"));
  const initial = "UKR NLD MLT GRC ITA PRT ESP FRA BEL MKD ALB MNE BIH SRB CHE SWE DNK LUX ROU DEU VAT".split(" ");
  const additions = ["CZE","SVK","AUT","HUN"];
  initial.push(...additions);
  const key = "yasin-travel-v3";
  const previous = localStorage.getItem("yasin-travel-v2");
  const saved = localStorage.getItem(key);
  const selected = new Set(saved ? JSON.parse(saved) : previous ? [...JSON.parse(previous), ...additions] :
    [...initial, ...JSON.parse(localStorage.getItem("yasin-travel-v1") || "[]")]);
  let editing = false;
  const rows = data.map(([code,name,d]) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg","path");
    path.setAttribute("d", d);
    path.dataset.code = code;
    const hasGuide = initial.includes(code);
    path.classList.toggle("guide-country",hasGuide);
    const button = document.createElement("button");
    button.textContent = name;
    path.onpointerenter = () => get("place").textContent = name;
    path.onclick = button.onclick = () => {
      get("place").textContent = name;
      if (!editing) {
        if (hasGuide) location.href = 'rehber.html?ulke=' + code;
        return;
      }
      if (selected.has(code)) selected.delete(code);
      else selected.add(code);
      render();
      try { localStorage.setItem(key, JSON.stringify([...selected])); }
      catch { alert("Harita kaydedilemedi."); }
    };
    get("world").append(path);
    get("choices").append(button);
    return {code,name,path,button};
  });
  function render() {
    const names = [];
    for (const {code,name,path,button} of rows) {
      const active = selected.has(code);
      path.classList.toggle("seen",active);
      button.setAttribute("aria-pressed",String(active));
      if (active) names.push(name);
    }
    get("total").textContent = names.length ? names.length + " ülke" : "Seyahat haritam";
    get("visited").textContent = names.join(" · ") || "Henüz işaretlenmiş bir ülke yok.";
  }
  get("edit").onclick = () => {
    editing = !editing;
    get("picker").hidden = !editing;
    get("world").classList.toggle("editing",editing);
    get("place").textContent = editing ? "Ülke ekle veya kaldır" : "Rehber için yeşil bir ülkeye dokun";
    get("edit").textContent = editing ? "Bitti" : "Haritayı düzenle";
    get("edit").setAttribute("aria-pressed", String(editing));
    if (editing) get("search").focus();
  };
  get("search").oninput = e => {
    const query = e.target.value.trim().toLocaleLowerCase("tr");
    for (const {name,button} of rows) button.hidden = !name.toLocaleLowerCase("tr").includes(query);
  };
  render();
}
initMap().catch(() => document.getElementById("total").textContent = "Harita yüklenemedi.");
