// sayfalar.py içindeki slug ile aynı sonucu vermelidir.
window.guideUrl = name => "rehber/" + name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
  .replace(/[ıłøđ]/g, c => ({ ı: "i", ł: "l", ø: "o", đ: "d" })[c]).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".html";

// Çok dilli metinler. Başka dildeki sayfalarda sozluk.js önce yüklenir ve window.DIL sözlüğünü kurar.
// Türkçe sayfalarda sözlük yoktur, metin olduğu gibi kalır.
window.siteLang = document.documentElement.lang || "tr";
window.siteLocale = { tr: "tr-TR", en: "en-GB" }[siteLang] || siteLang;
window.siteBase = document.documentElement.dataset.base || "";
window.t = (text, values = {}) => (window.DIL?.[text] ?? text).replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
// Uzun tanıtım metinleri: çevirisi yoksa Türkçesi gösterilmez.
window.tText = text => window.DIL ? window.DIL[text] || "" : text;
window.tCountry = (code, name) => window.DIL?.["#" + code] ?? name;
window.tCity = (city, code) => window.DIL?.["@" + city + "/" + code] ?? window.DIL?.["@" + city] ?? city;
const tNumber = text => siteLang === "en" ? text.replace(",", ".") : text;
window.tDetail = text => {
  if (!window.DIL || window.DIL[text]) return t(text);
  const [, kind, rest] = text.match(/^(.+?) · (.+)$/) || [];
  if (!window.DIL[kind]) return "";
  const far = rest.match(/^(.+) ile kuş uçuşu yaklaşık ([\d,]+ k?m) mesafede\.$/), near = rest.match(/^(.+) ile aynı rotaya ekleyebilirsin\.$/);
  const walk = rest.match(/^(.+) ile arası yürüyerek ([\d,]+ k?m)\.$/);
  const drive = rest.match(/^(.+) ile arası arabayla ([\d,]+ k?m)\.$/);
  const more = drive ? t("{place} ile arası arabayla {km}.", {place: t(drive[1]), km: tNumber(drive[2])}) :
    walk ? t("{place} ile arası yürüyerek {km}.", {place: t(walk[1]), km: tNumber(walk[2])}) :
    far ? t("{place} ile kuş uçuşu yaklaşık {km} mesafede.", {place: t(far[1]), km: tNumber(far[2])}) :
    near ? t("{place} ile aynı rotaya ekleyebilirsin.", {place: t(near[1])}) : tText(rest);
  return t(kind) + (more ? " · " + more : "");
};
window.tNote = (text, code) => !window.DIL ? text : text.split(/(?<!\b(?:St|S|s|Vf|II))\. /).map(part => {
  part = part.replace(/\.$/, "") + ".";
  const away = part.match(/^(.+) merkezine yaklaşık ([\d,]+) km uzaklıkta\.$/), between = part.match(/^(.+) ile (.+) arasında\.$/);
  return window.DIL[part] || (away ? t("{city} merkezine yaklaşık {km} km uzaklıkta.", {city: tCity(away[1], code), km: tNumber(away[2])}) :
    between ? t("{a} ile {b} arasında.", {a: between[1], b: between[2]}) : "");
}).filter(Boolean).join(" ");
window.tArea = (place, code) => {
  const city = place.match(/^(.+) çevresi$/)?.[1];
  return window.DIL?.[place] ?? (city ? t("{city} çevresi", {city: tCity(city, code)}) : tCity(place, code));
};

(() => {
  "use strict";

  const ENTRIES_KEY = "yasinbaran-awareness-entries-v1";
  const THEME_KEY = "yasinbaran-theme";
  const questions = [
    { id: 1, text: "Dün akşam saat kaçta yattınız?", options: ["22:00'den önce", "22:00'den sonra"] },
    { id: 2, text: "Bu sabah kalkış saati?", options: ["05:30'ten önce", "05:30'ten sonra"] },
    { id: 3, text: "Kalktığınızdan sonra yağ çekmeyi yaptınız mı?", options: ["EVET", "HAYIR"] },
    { id: 4, text: "Sabah uyandığınızda ballı limonlu suyu içtiniz mi?", options: ["EVET", "HAYIR"] },
    { id: 5, text: "Sabah duş aldınız mı? (veya akşam yatmadan önce)", options: ["EVET", "HAYIR"] },
    { id: 6, text: "Sabah yoga yaptınız mı?", options: ["EVET", "HAYIR"] },
    { id: 7, text: "Nefes çalışması arkasında meditasyon yaptınız mı?", options: ["EVET", "HAYIR"], fields: [{ key: "duration", label: "Meditasyon süresi (dk)", placeholder: "Süre (dk)", type: "number", min: 0 }] },
    { id: 8, text: "Başka egzersiz yaptınız mı? (Yürüyüş, yüzme, pilates vb. sabah veya akşam)", options: ["EVET", "HAYIR"], fields: [{ key: "activity", label: "Hangi egzersizler?", placeholder: "Hangi egzersizler?" }, { key: "duration", label: "Süre (dk/saat)", placeholder: "Süre (dk/saat)" }] },
    { id: 9, text: "Bugün 'Mouna' veya ses orucu yaptınız mı?", options: ["EVET", "HAYIR"], fields: [{ key: "duration", label: "Süre (dk/saat)", placeholder: "Süre (dk/saat)" }] },
    { id: 10, text: "Bugün kızgın / öfkeli yaşadınız mı?", options: ["HAYIR", "EVET"] },
    { id: 11, text: "Kendinizden ve karşıdakinden af dilediniz mi?", options: ["EVET", "HAYIR"] },
    { id: 12, text: "Bugün kıskandınız mı?", options: ["HAYIR", "EVET"] },
    { id: 13, text: "Bugün egonuz öne çıktı mı?", options: ["HAYIR", "EVET"] },
    { id: 14, text: "Fark ettiğinizde kontrol edebildiniz mi?", options: ["EVET", "HAYIR"] },
    { id: 15, text: "Bugün birisini kandırdınız mı?", options: ["HAYIR", "EVET"] },
    { id: 16, text: "Pişman olup doğruyu yaptınız mı?", options: ["EVET", "HAYIR"] },
    { id: 17, text: "Bugün korktunuz mu?", options: ["HAYIR", "EVET"] },
    { id: 18, text: "Bugün iftira yaptınız mı? (hem düşünce hem sözle - suizan/gıybet gibi)", options: ["HAYIR", "EVET"] },
    { id: 19, text: "Bugün dedikoduya katıldınız mı ve/veya başkasını yargıladınız mı?", options: ["HAYIR", "EVET"] },
    { id: 20, text: "Bugün küfür veya agresif sözler söylediniz mi?", options: ["HAYIR", "EVET"] },
    { id: 21, text: "Fark ettiğinizde toparladınız mı?", options: ["EVET", "HAYIR"] },
    { id: 22, text: "Bugün uzak ve/veya uzun zaman görmediğiniz veya haberleşmediğiniz ailenizi aradınız mı?", options: ["EVET", "HAYIR"] },
    { id: 23, text: "Eski ve yeni hocalarınızı, arkadaşlarınızı aradınız mı?", options: ["EVET", "HAYIR"] },
    { id: 24, text: "İradeniz bugün kuvvetli mi yoksa daha zayıf mı?", options: ["EVET", "HAYIR"] },
    { id: 25, text: "Bugün doymadan sofradan kalktınız mı?", options: ["EVET", "HAYIR"] },
    { id: 26, text: "Bugün (yarım veya tam) oruç yaptınız mı?", options: ["EVET", "HAYIR"] },
    { id: 27, text: "Bugün ödevleriniz + yoga hakkında araştırdınız mı?", options: ["EVET", "HAYIR"] },
    { id: 28, text: "Ödevlerinizi yaparken kendinizde tembellik veya \"neden kendimi zorluyorum?\" gibi bir düşünce ve duygu oluştu mu?", options: ["HAYIR", "EVET"] },
    { id: 29, text: "Bugün birisi için karşılıksız iyilik (Karma Yoga) yaptınız mı?", options: ["EVET", "HAYIR"] },
    { id: 30, text: "Bugün yemek veya başka bir şey iyi niyetle paylaştınız mı?", options: ["EVET", "HAYIR"] },
    { id: 31, text: "Bugün bir olayda ses tonunuzu yükselttiniz mi?", options: ["HAYIR", "EVET"] },
    { id: 32, text: "Bugün yürüyüşe katıldınız mı?", options: ["EVET", "HAYIR"] }
  ];

  const groups = [
    ["Sabah rutinleri", [1,2,3,4,5]],
    ["Hareket ve meditasyon", [6,7,8,9,32]],
    ["Duygular ve farkındalık", [10,11,12,13,14,15,16,17,24]],
    ["İletişim ve ilişkiler", [18,19,20,21,22,23,31]],
    ["Beslenme, öğrenme ve paylaşım", [25,26,27,28,29,30]]
  ];
  let sync;
  const dateInput = document.querySelector("#selected-date");
  if (dateInput) initializeTracker();
  initializeTheme();
  document.querySelectorAll("[data-current-year]").forEach((element) => {
    element.textContent = String(new Date().getFullYear());
  });

  function initializeTheme() {
    applyTheme();
    // Geri tuşuyla hafızadan açılan sayfa da son seçimi göstersin.
    window.addEventListener("pageshow", (event) => { if (event.persisted) applyTheme(); });
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        saveTheme(document.body.classList.contains("dark-theme") ? "light" : "dark");
        applyTheme();
      });
    });
  }

  // Blog ve Günlük ayrı adreslerde; localStorage paylaşılmadığı için seçim ortak çerezde de durur.
  function saveTheme(theme) {
    localStorage.setItem(THEME_KEY, theme);
    const shared = /(^|\.)baranlarinyasin\.com$/.test(location.hostname) ? "; Domain=baranlarinyasin.com; Secure" : "";
    document.cookie = THEME_KEY + "=" + theme + "; Path=/; Max-Age=31536000; SameSite=Lax" + shared;
  }

  function applyTheme() {
    const shared = document.cookie.match(/(?:^|; )yasinbaran-theme=(dark|light)/)?.[1];
    const theme = shared || localStorage.getItem(THEME_KEY);
    // Günlük'ün çerezden önceki kendi seçimi blogunkini ezmesin; ortak seçim yoksa blog belirler.
    if (theme && (shared || !location.hostname.startsWith("gunluk."))) saveTheme(theme);
    document.body.classList.toggle("dark-theme", theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
    updateThemeButtons();
  }

  // Açık dil menüsü dışarı dokununca veya Esc ile kapanır.
  const langMenu = document.querySelector("details.langs");
  if (langMenu) {
    document.addEventListener("click", (event) => { if (!langMenu.contains(event.target)) langMenu.open = false; });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !langMenu.open) return;
      langMenu.open = false;
      langMenu.querySelector("summary").focus();
    });
  }

  function updateThemeButtons() {
    const isDark = document.body.classList.contains("dark-theme");
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.setAttribute("aria-label", t(isDark ? "Açık temaya geç" : "Koyu temaya geç"));
      const icon = button.querySelector(".theme-icon");
      const label = button.querySelector(".theme-label");
      if (icon) icon.textContent = isDark ? "☀" : "☾";
      if (label) label.textContent = t(isDark ? "Açık tema" : "Koyu tema");
    });
  }

  function initializeTracker() {
    const today = toDateKey(new Date());
    dateInput.value = today;
    renderQuestions();
    sync = window.journalAccount?.(updateDay);
    updateDay();

    dateInput.addEventListener("change", () => {
      if (!dateInput.value) dateInput.value = toDateKey(new Date());
      updateDay();
    });
    document.querySelector("#today").onclick = () => {
      dateInput.value = toDateKey(new Date());
      updateDay();
    };
    document.querySelector("#stats-tab").onclick = () => setView("stats");
    const backup = document.querySelector("#backup");
    document.querySelector("#restore").onclick = () => backup.click();
    backup.onchange = () => restoreBackup(backup);
    document.querySelector("#previous-day").addEventListener("click", () => shiftSelectedDay(-1));
    document.querySelector("#next-day").addEventListener("click", () => shiftSelectedDay(1));
    document.querySelector("#daily-tab").addEventListener("click", () => setView("daily"));
    document.querySelector("#weekly-tab").addEventListener("click", () => setView("weekly"));
    document.querySelector("#question-list").addEventListener("click", handleAnswerClick);
    document.querySelector("#question-list").addEventListener("input", handleDetailInput);
    document.querySelector("#weekly-rows").addEventListener("click", handleWeekDayClick);
    document.querySelector("#reset-data").addEventListener("click", resetEntries);
    document.querySelector("#export-data").addEventListener("click", exportEntries);
  }

  function renderQuestions() {
    const list = document.querySelector("#question-list");
    const fragment = document.createDocumentFragment();

    const cards = new Map();
    questions.forEach((question) => {
      const card = document.createElement("article");
      card.className = "question-card";
      card.dataset.questionId = String(question.id);
      if (question.fields) card.classList.add("has-details");

      const main = document.createElement("div");
      main.className = "question-main";
      const number = document.createElement("span");
      number.className = "question-number";
      number.textContent = String(question.id);
      const text = document.createElement("span");
      text.className = "question-text";
      text.textContent = t(question.text);
      main.append(number, text);

      const answerArea = document.createElement("div");
      answerArea.className = "answer-area";
      const options = document.createElement("div");
      options.className = "answer-options";
      options.setAttribute("role", "group");
      options.setAttribute("aria-label", t("Madde {n} yanıtı", {n: question.id}));
      question.options.forEach((option, index) => {
        const button = document.createElement("button");
        button.className = `answer-button ${index === 0 ? "positive" : "neutral"}`;
        button.type = "button";
        button.dataset.answer = option;
        button.setAttribute("aria-pressed", "false");
        button.textContent = t(option);
        options.append(button);
      });
      answerArea.append(options);

      if (question.fields) {
        const fields = document.createElement("div");
        fields.className = "optional-fields";
        fields.hidden = true;
        question.fields.forEach((field) => {
          const input = document.createElement("input");
          input.type = field.type || "text";
          input.placeholder = t(field.placeholder);
          input.setAttribute("aria-label", t(field.label));
          input.dataset.detail = field.key;
          input.autocomplete = "off";
          if (field.min !== undefined) input.min = String(field.min);
          fields.append(input);
        });
        answerArea.append(fields);
      }

      card.append(main, answerArea);
      cards.set(question.id, card);
    });
    groups.forEach(([name, ids], index) => {
      const section = document.createElement("details");
      section.open = index === 0;
      const summary = document.createElement("summary");
      summary.textContent = t(name);
      summary.append(document.createElement("span"));
      section.append(summary, ...ids.map(id => cards.get(id)));
      fragment.append(section);
    });
    list.replaceChildren(fragment);
  }

  function handleAnswerClick(event) {
    const button = event.target.closest(".answer-button");
    if (!button) return;
    const card = button.closest(".question-card");
    const id = card.dataset.questionId;
    const entries = readEntries();
    const entry = entries[dateInput.value] || {};
    entry[id] = button.dataset.answer;
    entries[dateInput.value] = entry;
    writeEntries(entries);
    updateDay();
  }

  function handleDetailInput(event) {
    sync?.clearAnalysis();
    const input = event.target.closest("[data-detail]");
    if (!input) return;
    const card = input.closest(".question-card");
    const entries = readEntries();
    const entry = entries[dateInput.value] || {};
    entry[`${card.dataset.questionId}.${input.dataset.detail}`] = input.value;
    entries[dateInput.value] = entry;
    writeEntries(entries);
    renderWeek();
  }

  function updateDay() {
    if (!dateInput.value) return;
    sync?.clearAnalysis();
    const entries = readEntries();
    const entry = entries[dateInput.value] || {};
    document.querySelectorAll(".question-card").forEach((card) => {
      const id = card.dataset.questionId;
      const question = questions[Number(id) - 1];
      const answer = entry[id];
      card.querySelectorAll(".answer-button").forEach((button) => {
        const isSelected = button.dataset.answer === answer;
        button.classList.toggle("selected", isSelected);
        button.setAttribute("aria-pressed", String(isSelected));
      });
      const fields = card.querySelector(".optional-fields");
      if (fields) {
        const showFields = answer === "EVET";
        fields.hidden = !showFields;
        question.fields.forEach((field) => {
          const input = fields.querySelector(`[data-detail="${field.key}"]`);
          input.value = entry[`${id}.${field.key}`] || "";
        });
      }
    });

    const completed = questions.filter((question) => Boolean(entry[String(question.id)])).length;
    const percent = Math.round((completed / questions.length) * 100);
    document.querySelectorAll("#question-list summary span").forEach((badge, i) => {
      const ids = groups[i][1];
      const count = ids.filter(id => entry[id]).length;
      badge.textContent = (count === ids.length ? "✓ " : "") + count + " / " + ids.length;
    });
    document.querySelector(".completion").style.setProperty("--arc", percent + "%");
    if (!document.querySelector("#stats-view").hidden) renderStats();
    document.querySelector("#completion-count").textContent = t("{n} / {total} tamamlandı", {n: completed, total: questions.length});
    document.querySelector("#completion-percent").textContent = `${percent}%`;
    document.querySelector("#progress-bar").setAttribute("aria-valuenow", String(completed));
    document.querySelector("#progress-fill").style.width = `${percent}%`;
    document.querySelector("#selected-day-heading").textContent = dateInput.value === toDateKey(new Date()) ? t("Bugünün niyeti") : formatDate(dateInput.value);
    renderWeek();
  }

  function shiftSelectedDay(amount) {
    const date = parseDateKey(dateInput.value);
    date.setDate(date.getDate() + amount);
    dateInput.value = toDateKey(date);
    updateDay();
  }

  function setView(view) {
    for (const name of ["daily", "weekly", "stats"]) {
      const active = name === view;
      document.querySelector("#" + name + "-view").hidden = !active;
      const tab = document.querySelector("#" + name + "-tab");
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    }
    if (view === "weekly") renderWeek();
    if (view === "stats") renderStats();
  }

  function renderStats() {
    const entries = readEntries();
    const calendar = document.querySelector("#calendar");
    calendar.replaceChildren();
    const days = [];
    const date = parseDateKey(dateInput.value);
    date.setDate(date.getDate() - 27);
    document.querySelector("#period").textContent = formatDate(toDateKey(date)) + " – " + formatDate(dateInput.value);
    for (let i = 0; i < 28; i++, date.setDate(date.getDate() + 1)) {
      const key = toDateKey(date);
      const entry = entries[key] || {};
      const count = questions.filter(q => entry[q.id]).length;
      if (count) days.push(entry);
      const cell = document.createElement("button");
      cell.textContent = date.getDate();
      cell.title = formatDate(key) + " · " + t("{n} yanıt", {n: count});
      cell.setAttribute("aria-label", cell.title);
      cell.dataset.level = Math.ceil(count / 8);
      cell.onclick = () => {
        dateInput.value = key;
        setView("daily");
        updateDay();
        document.querySelector("#daily-tab").focus();
      };
      calendar.append(cell);
    }
    const metrics = document.querySelector("#metrics");
    metrics.replaceChildren();
    const minutes = days.reduce((sum, d) => sum + (d[7] === "EVET" ? Number(d["7.duration"]) || 0 : 0), 0);
    const full = days.filter(d => questions.every(q => d[q.id])).length;
    for (const [label, value] of [["Kayıtlı gün", days.length], ["Tam gün", full], ["Meditasyon", t("{n} dk", {n: minutes})]]) {
      const box = document.createElement("div");
      const number = document.createElement("strong");
      number.textContent = value;
      box.append(number, t(label));
      metrics.append(box);
    }
    const habits = document.querySelector("#habits");
    habits.replaceChildren();
    for (const [id, label] of [[6,"Yoga"], [7,"Meditasyon"], [8,"Diğer egzersiz"], [32,"Yürüyüş"]]) {
      const total = days.filter(d => d[id] === "EVET").length;
      const row = document.createElement("div");
      const bar = document.createElement("progress");
      bar.max = 28;
      bar.value = total;
      bar.setAttribute("aria-label", t(label));
      row.append(t(label), bar, t("{n} gün", {n: total}));
      habits.append(row);
    }
  }

  async function restoreBackup(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    const record = v => v && typeof v === "object" && !Array.isArray(v);
    const allowed = new Map();
    for (const q of questions) {
      allowed.set(String(q.id), v => q.options.includes(v));
      for (const field of q.fields || []) {
        allowed.set(q.id + "." + field.key, v => typeof v === "string" &&
          (field.type !== "number" || (Number.isFinite(+v) && +v >= 0)));
      }
    }
    try {
      const data = JSON.parse(await file.text());
      if (data.version !== 1 || data.app !== "Yasin Baran — Günlük Farkındalık Defteri" ||
          !record(data.entries)) throw Error();
      const keys = Object.keys(data.entries);
      for (const key of keys) {
        const entry = data.entries[key];
        if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(key) || toDateKey(parseDateKey(key)) !== key ||
            !record(entry) || !Object.entries(entry).every(([k,v]) => allowed.get(k)?.(v))) throw Error();
      }
      if (!keys.length) return showStatus(t("Yedekte kayıt yok."));
      const current = readEntries();
      const conflicts = keys.filter(key => current[key]).length;
      if (!confirm(t("{n} gün yüklenecek. Aynı tarihteki {same} günün kaydı tamamen değişecek. Diğer günler korunacak. Devam edilsin mi?", {n: keys.length, same: conflicts}))) return;
      writeEntries({...current, ...data.entries});
    } catch {
      return alert(t("Yedek yüklenemedi. JSON dosyasını ve tarayıcıdaki boş alanı kontrol et."));
    }
    updateDay();
    showStatus(t("Yedek yüklendi."));
  }

  function renderWeek() {
    const selected = parseDateKey(dateInput.value);
    const monday = new Date(selected);
    const day = (monday.getDay() + 6) % 7;
    monday.setDate(monday.getDate() - day);
    const weekDates = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return date;
    });
    const start = weekDates[0];
    const end = weekDates[6];
    document.querySelector("#week-range").textContent = `${shortDate(start)} — ${shortDate(end)}`;

    const entries = readEntries();
    const body = document.querySelector("#weekly-rows");
    const fragment = document.createDocumentFragment();
    weekDates.forEach((date) => {
      const key = toDateKey(date);
      const entry = entries[key] || {};
      const completed = questions.filter((question) => Boolean(entry[String(question.id)])).length;
      const percent = Math.round((completed / questions.length) * 100);
      const row = document.createElement("tr");
      if (key === dateInput.value) row.classList.add("is-selected");
      const dayCell = document.createElement("td");
      const dayButton = document.createElement("button");
      dayButton.className = "weekly-day-button";
      dayButton.type = "button";
      dayButton.dataset.date = key;
      dayButton.textContent = `${weekdayName(date)} · ${shortDate(date)}`;
      dayCell.append(dayButton);
      const countCell = document.createElement("td");
      countCell.textContent = `${completed} / 32`;
      const progressCell = document.createElement("td");
      const progress = document.createElement("div");
      progress.className = "week-progress";
      progress.setAttribute("aria-label", t("{n}% tamamlandı", {n: percent}));
      const track = document.createElement("span");
      track.className = "week-progress-track";
      const fill = document.createElement("span");
      fill.className = "week-progress-fill";
      fill.style.display = "block";
      fill.style.width = `${percent}%`;
      track.append(fill);
      progress.append(track);
      progressCell.append(progress);
      const statusCell = document.createElement("td");
      statusCell.textContent = t(completed === 0 ? "Başlanmadı" : completed === questions.length ? "Tamamlandı" : "Devam ediyor");
      row.append(dayCell, countCell, progressCell, statusCell);
      fragment.append(row);
    });
    body.replaceChildren(fragment);
  }

  function handleWeekDayClick(event) {
    const button = event.target.closest(".weekly-day-button");
    if (!button) return;
    dateInput.value = button.dataset.date;
    updateDay();
    setView("daily");
  }

  function resetEntries() {
    if (!window.confirm(t(sync?.active() ? "Hesabındaki günlük tüm cihazlardan silinsin mi? Geri alınamaz." : "Bu tarayıcıdaki misafir kayıtları silinsin mi?"))) return;
    if (sync?.active()) sync.write({});
    else localStorage.removeItem(ENTRIES_KEY);
    updateDay();
    showStatus(t("Tüm günlük kayıtlar silindi."));
  }

  function exportEntries() {
    const payload = {
      app: "Yasin Baran — Günlük Farkındalık Defteri",
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: readEntries()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `yasin-baran-farkindalik-${toDateKey(new Date())}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showStatus(t("JSON yedeğin indirildi."));
  }

  function readEntries() {
    if (sync?.active()) return sync.read();
    const raw = localStorage.getItem(ENTRIES_KEY);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      console.error("Günlük kayıtları okunamadı:", error);
      return {};
    }
  }

  function writeEntries(entries) {
    if (sync?.active()) return sync.write(entries);
    localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  }

  function showStatus(message) {
    const status = document.querySelector("#status-message");
    status.textContent = message;
    window.setTimeout(() => {
      if (status.textContent === message) status.textContent = "";
    }, 3500);
  }

  function parseDateKey(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day, 12);
  }

  function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatDate(key) {
    return parseDateKey(key).toLocaleDateString(siteLocale, { weekday: "long", day: "numeric", month: "long" });
  }

  function shortDate(date) {
    return date.toLocaleDateString(siteLocale, { day: "numeric", month: "short" });
  }

  function weekdayName(date) {
    return date.toLocaleDateString(siteLocale, { weekday: "short" }).replace(".", "");
  }
})();

// Ziyaretçi sayacı (Cloudflare Web Analytics): çerez kullanmaz, yalnızca yayındaki blogda çalışır.
// Günlük'te, yerel denemede ve tarayıcısı izlenmek istemediğini bildiren okurda yüklenmez. Anahtar gizli değildir.
const counterToken = "00f1e41523e44a41921dac4ef5c38ecf";
if (counterToken && location.hostname === "baranlarinyasin.com" && !navigator.globalPrivacyControl && navigator.doNotTrack !== "1") {
  const script = document.createElement("script");
  script.type = "module";
  script.src = "https://static.cloudflareinsights.com/beacon.min.js";
  script.dataset.cfBeacon = JSON.stringify({ token: counterToken });
  document.body.append(script);
}
