/* Плеер. Стеклянный интерфейс.
   Загруженные песни общие (lib/music/library.js): mp3 добавляют все, кому открыт плеер, удалять может только админ.
   «Главная» показывает все добавленные песни (а у админа ниже ещё чарт и поиск), «Библиотека» — только те, что добавил сам человек.
   Название, исполнитель и обложка берутся из тегов файла (id3.js), перед сохранением человек всё проверяет и правит.
   «Обзор» (только админ): чарт и поиск. Полные песни играет встроенный YouTube (нужен YOUTUBE_API_KEY),
   без ключа или при проблемах — бесплатные 30-секундные фрагменты.
   Использует функции страницы кабинета: $, el, api, show, fail, ask, note, ico. */
(function () {
  "use strict";
  const css = `
#player{position:relative;padding-bottom:250px}
.pl-bg{position:fixed;inset:-40px;z-index:-1;background:var(--bg) center/cover no-repeat;filter:blur(60px) saturate(1.6) brightness(.55);opacity:.9;transition:background-image .6s}
:root[data-theme=light] .pl-bg{filter:blur(60px) saturate(1.4) brightness(1.15);opacity:.7}
.pl-glass{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);box-shadow:0 8px 32px rgba(0,0,0,.25)}
:root[data-theme=light] .pl-glass{background:rgba(255,255,255,.55);border-color:rgba(255,255,255,.8);box-shadow:0 8px 32px rgba(60,60,100,.15)}
.pl-search{display:flex;gap:8px;margin-bottom:12px}
.pl-search input{flex:1;min-width:0;border-radius:16px;padding:12px 14px;color:var(--text);font:inherit;outline:0}
.pl-search input::placeholder{color:var(--muted)}
.pl-search button{border-radius:16px;padding:0 14px;color:var(--text);font:inherit;font-weight:700}
.pl-chips{display:flex;gap:8px;overflow-x:auto;margin:0 -16px 14px;padding:0 16px;scrollbar-width:none}
.pl-chips::-webkit-scrollbar{display:none}
.pl-chips button{flex:none;border-radius:20px;padding:8px 14px;color:var(--text);font:inherit;font-size:14px;font-weight:600;white-space:nowrap}
.pl-chips button.on{background:var(--accent);border-color:transparent;color:#fff}
.pl-list{display:flex;flex-direction:column;gap:8px}
.pl-row{display:flex;align-items:center;gap:12px;border-radius:18px;padding:8px 12px 8px 8px;color:var(--text);font:inherit;text-align:left;width:100%}
.pl-row.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent),0 8px 32px rgba(0,0,0,.25)}
.pl-cv{flex:none;width:52px;height:52px;border-radius:12px;background:rgba(128,128,128,.25) center/cover;display:flex;align-items:center;justify-content:center;color:var(--muted)}
.pl-cv .i{width:24px;height:24px}
.pl-tx{flex:1;min-width:0}
.pl-tx b,.pl-tx small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-tx b{font-size:15px;font-weight:600}
.pl-tx small{color:var(--muted);font-size:13px;margin-top:2px}
.pl-n{width:22px;text-align:center;color:var(--muted);font-size:13px;flex:none}
.pl-row.on .pl-n{color:var(--accent)}
.pl-eq{display:none;gap:2px;align-items:flex-end;height:16px;flex:none}
.pl-row.on.go .pl-eq{display:flex}
.pl-eq i{width:3px;background:var(--accent);border-radius:2px;animation:pl-eq 0.9s ease-in-out infinite}
.pl-eq i:nth-child(2){animation-delay:.2s}.pl-eq i:nth-child(3){animation-delay:.4s}
@keyframes pl-eq{0%,100%{height:4px}50%{height:16px}}
.pl-bar{position:fixed;left:12px;right:12px;bottom:calc(var(--bot) + 92px);z-index:60;border-radius:24px;padding:12px 14px 10px;max-width:560px;margin:0 auto}
.pl-top{display:flex;align-items:center;gap:12px}
.pl-top .pl-cv{width:56px;height:56px}
.pl-ctl{display:flex;align-items:center;gap:4px;flex:none}
.pl-ctl button{width:44px;height:44px;border:0;border-radius:50%;background:none;color:var(--text);display:flex;align-items:center;justify-content:center}
.pl-ctl button svg{width:24px;height:24px}
.pl-ctl .pp{background:var(--accent);color:#fff}
.pl-ctl .pp:disabled,.pl-ctl button:disabled{opacity:.4}
.pl-seek{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.pl-seek input{flex:1;min-width:0;accent-color:var(--accent);height:18px}
.pl-vid{position:relative;aspect-ratio:16/9;border-radius:20px;overflow:hidden;margin-bottom:12px;background:#000;padding:0}
.pl-vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.pl-acts{display:flex;gap:8px;flex-wrap:wrap;margin:-4px 0 12px}
.pl-acts button{border-radius:16px;padding:10px 14px;color:var(--text);font:inherit;font-size:14px;font-weight:600}
.pl-nav{position:fixed;left:12px;right:12px;bottom:calc(var(--bot) + 12px);z-index:61;max-width:560px;margin:0 auto;height:62px;border-radius:26px;display:flex;align-items:stretch;padding:6px;gap:4px}
.pl-nav button{flex:1;min-width:0;border:0;border-radius:20px;background:none;color:var(--muted);font:inherit;font-size:11.5px;font-weight:600;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.pl-nav button svg{width:23px;height:23px}
.pl-nav button.on{background:var(--accent);color:#fff}
.pl-nav button.add{color:var(--text)}
.pl-add{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border:0;border-radius:18px;padding:14px;font:inherit;font-weight:700;background:var(--accent);color:#fff;margin:0 0 14px}
.pl-mini{flex:none;width:36px;height:36px;border:0;border-radius:50%;background:none;color:var(--muted);display:flex;align-items:center;justify-content:center}
.pl-mini .i{width:19px;height:19px}
.pl-row{cursor:pointer}
.pl-sheet-bg{position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}
.pl-sheet{width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:26px 26px 0 0;padding:18px 16px calc(var(--bot) + 18px);background:var(--card);color:var(--text)}
.pl-sheet h2{font-size:20px;margin-bottom:12px}
.pl-shead{display:flex;gap:14px;align-items:flex-start;margin-bottom:12px}
.pl-shead .pl-cv{width:96px;height:96px;border-radius:16px}
.pl-shead .pl-cv .i{width:36px;height:36px}
.pl-cvb{display:flex;flex-direction:column;gap:8px;flex:1;min-width:0}
.pl-cvb button,.pl-sbtns button{border:1px solid var(--line);background:none;color:var(--text);border-radius:14px;padding:10px 12px;font:inherit;font-weight:600;font-size:14px}
.pl-lbl{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}
.pl-in{width:100%;border:1px solid var(--line);background:rgba(128,128,128,.12);color:var(--text);border-radius:14px;padding:12px;font:inherit;outline:0}
.pl-found{font-size:12.5px;line-height:1.35;margin-top:4px;color:var(--muted)}
.pl-found.ok{color:var(--green)}.pl-found.no{color:var(--amber)}
.pl-sbtns{display:flex;gap:8px;margin-top:16px}
.pl-sbtns button{flex:1;padding:13px}
.pl-sbtns .pl-go{background:var(--accent);border-color:transparent;color:#fff;font-weight:700}
.pl-sbtns button:disabled{opacity:.5}
.pl-prog{height:8px;border-radius:4px;background:rgba(128,128,128,.25);overflow:hidden;margin-top:14px}
.pl-prog i{display:block;height:100%;width:0;background:var(--accent);transition:width .25s}
.pl-empty{text-align:center;color:var(--muted);padding:30px 10px}
.pl-sec{font-size:12.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin:4px 2px 10px}
.pl-more{display:block;width:100%;margin:10px 0 0;border-radius:16px;padding:12px;color:var(--text);font:inherit;font-weight:600}
.pl-note{font-size:12px;color:var(--muted);margin:0 2px 12px;line-height:1.4}`;
  document.head.append(el("style", null, css));

  const SVG = {
    play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor" stroke="none"/>',
    prev: '<path d="M6 5v14" /><path d="M20 5.5v13L9 12z" fill="currentColor"/>',
    next: '<path d="M18 5v14" /><path d="M4 5.5v13L15 12z" fill="currentColor"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    discover: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    lib: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[n]}</svg>`;
  const btn = (cls, label, html, fn) => {
    const b = el("button", cls);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.innerHTML = html;
    b.onclick = fn;
    return b;
  };
  const fmt = (s) => (isFinite(s) && s > 0 ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") : "0:00");
  const cover = (node, url) => {
    node.style.backgroundImage = url ? `url("${String(url).replace(/"/g, "%22")}")` : "";
    node.replaceChildren();
    if (!url) node.append(ico("music"));
  };

  let built = false, LIST = [], CUR = -1, GENRES = [], MODE = "chart", REQ = 0, FULL = false;
  // вкладки и библиотека: MINE — свои треки (массив всегда один и тот же, его меняют на месте),
  // QUEUE — список, по которому идут «Далее/Назад»; LIST — то, что показано во вкладке «Обзор»
  let TAB = "browse", MINE = [], SHARED = [], OWNL = [], homeLimit = 20, MINE_LOADED = false, LIM = { tracks: 150, perUser: 15, sizeMb: 15, chunk: 2621440 }, QUEUE = [], PLAYTOK = 0, SH = null;
  let SHOWN = false, sharedList, shHead, shMore, ytPart, crumbsEl, tabMine, tabBrowse, tabAdd, navBar, HI, paneMine, paneBrowse, mineList, fileIn, imgIn, sheet = {};
  const CACHE = new Map(), FETCH = new Map(); // id трека -> адрес собранного файла / идущая загрузка
  let audio, root, listBox, chipsBox, qInput, bg, bar, noteBox, vidBox, actBox, ui = {}, STUCK = 0;
  // YouTube: плеер создаётся при первой песне, пока играет другое — на паузе
  let lastWarn = "", YT = null, YTREADY = null, YTSTATE = -1, TICK = 0, ENGINE = "";
  const keyOf = (t) => (t ? (t.own ? "own:" + t.id : t.yt || t.url) : "");
  let CURKEY = "";

  function loadYT() {
    if (YTREADY) return YTREADY;
    YTREADY = new Promise((resolve, reject) => {
      const done = () => {
        const holder = el("div");
        vidBox.append(holder);
        YT = new window.YT.Player(holder, {
          width: "100%", height: "100%",
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1, fs: 1, origin: location.origin },
          events: {
            onReady: () => resolve(YT),
            onStateChange: (e) => { YTSTATE = e.data; if (e.data === 1) clearStuck(); if (e.data === 0) step(1, true); paint(); },
            onError: () => { if (CUR >= 0 && ENGINE === "yt") showStuck(QUEUE[CUR]); },
          },
        });
      };
      if (window.YT && window.YT.Player) return done();
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { try { prev && prev(); } catch {} done(); };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = () => { YTREADY = null; reject(new Error("Не получилось загрузить плеер YouTube")); };
      document.head.append(s);
    });
    return YTREADY;
  }
  const ytCall = (fn, ...a) => { try { return YT && YT[fn] ? YT[fn](...a) : undefined; } catch { return undefined; } };
  const isPlaying = () => (ENGINE === "yt" ? YTSTATE === 1 || YTSTATE === 3 : !!audio && !audio.paused && !audio.ended);
  const curTime = () => (ENGINE === "yt" ? Number(ytCall("getCurrentTime")) || 0 : audio.currentTime);
  const curDur = () => (ENGINE === "yt" ? Number(ytCall("getDuration")) || 0 : audio.duration);
  function tick() {
    if (!ENGINE) return;
    const d = curDur(), t = curTime();
    ui.cur.textContent = fmt(t);
    if (d) ui.dur.textContent = fmt(d);
    if (d && document.activeElement !== ui.range) ui.range.value = Math.round((t / d) * 1000);
  }

  function build() {
    if (built) return;
    built = true;
    audio = new Audio();
    audio.preload = "auto";

    root = el("div", "screen");
    root.id = "player";
    root.hidden = true;
    bg = el("div", "pl-bg");

    const back = el("button", "link");
    back.setAttribute("data-back", "");
    back.append(ico("back"), document.createTextNode("Назад"));
    back.onclick = () => window.back();

    crumbsEl = el("div", "crumbs", "Админ-панель › Контент › Плеер");
    const h = el("h1", null, "Плеер");
    const hi = el("div", "hi", "Популярная русская музыка");

    // нижнее меню: «Главная» (песни участников; у админа ещё чарт и поиск), «Библиотека» (только свои) и кнопка «Добавить»
    const isAdm = typeof INFO !== "undefined" && INFO && INFO.isAdmin;
    HI = hi;
    navBar = el("div", "pl-nav pl-glass");
    const nb = (label, ic, fn) => {
      const b = el("button");
      b.type = "button";
      b.innerHTML = icon(ic);
      b.append(el("span", null, label));
      b.onclick = fn;
      return b;
    };
    tabBrowse = nb("Главная", "discover", () => setTab("browse"));
    tabMine = nb("Библиотека", "lib", () => setTab("mine"));
    tabAdd = nb("Добавить", "plus", () => { setTab("mine"); fileIn.click(); });
    tabAdd.classList.add("add");
    navBar.append(tabBrowse, tabMine, tabAdd);

    // ---- вкладка «Библиотека»: только песни, которые добавил сам человек ----
    paneMine = el("div");
    fileIn = el("input");
    fileIn.type = "file";
    fileIn.accept = "audio/mpeg,.mp3";
    fileIn.hidden = true;
    fileIn.onchange = () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = "";
      pickFile(f);
    };
    const mineNote = el("div", "pl-note", "Здесь только песни, которые добавил ты. Все песни участников собраны на главной. Название, исполнитель и обложка берутся из файла, перед сохранением их можно проверить и поправить. Загружай только то, на что у тебя есть право.");
    mineList = el("div", "pl-list");
    paneMine.append(fileIn, mineNote, mineList);

    // ---- вкладка «Главная» ----
    paneBrowse = el("div");
    noteBox = el("div", "pl-note", "");
    vidBox = el("div", "pl-vid pl-glass");
    vidBox.hidden = true;
    actBox = el("div", "pl-acts");
    actBox.hidden = true;

    const form = el("form", "pl-search");
    qInput = el("input", "pl-glass");
    qInput.type = "search";
    qInput.placeholder = "Исполнитель или песня";
    qInput.maxLength = 100;
    qInput.enterKeyHint = "search";
    const go = el("button", "pl-glass");
    go.type = "submit";
    go.setAttribute("aria-label", "Найти");
    go.innerHTML = icon("search");
    go.firstChild.style.cssText = "width:20px;height:20px";
    form.append(qInput, go);
    form.onsubmit = (e) => {
      e.preventDefault();
      const q = qInput.value.trim();
      if (q) load("player_search", { q }, "search");
    };

    chipsBox = el("div", "pl-chips");
    listBox = el("div", "pl-list");
    shHead = el("div", "pl-sec", "Добавлено участниками");
    sharedList = el("div", "pl-list");
    shMore = el("button", "pl-more pl-glass", "Показать все");
    shMore.type = "button";
    shMore.hidden = true;
    shMore.onclick = () => { homeLimit = Infinity; renderMine(); };
    // чарт и поиск через YouTube — только для админа
    ytPart = el("div");
    ytPart.hidden = !isAdm;
    const ytHead = el("div", "pl-sec", "Чарт и поиск");
    ytHead.style.marginTop = "22px";
    ytPart.append(ytHead, vidBox, noteBox, actBox, form, chipsBox, listBox);
    paneBrowse.append(shHead, sharedList, shMore, ytPart);

    // нижняя стеклянная панель
    bar = el("div", "pl-bar pl-glass");
    bar.hidden = true;
    const top = el("div", "pl-top");
    ui.cv = el("div", "pl-cv");
    ui.cv.append(ico("music"));
    const tx = el("div", "pl-tx");
    ui.title = el("b", null, "");
    ui.artist = el("small", null, "");
    tx.append(ui.title, ui.artist);
    const ctl = el("div", "pl-ctl");
    ui.prev = btn("", "Предыдущий", icon("prev"), () => step(-1));
    ui.pp = btn("pp", "Играть", icon("play"), toggle);
    ui.next = btn("", "Следующий", icon("next"), () => step(1));
    ctl.append(ui.prev, ui.pp, ui.next);
    top.append(ui.cv, tx, ctl);
    const seek = el("div", "pl-seek");
    ui.cur = el("span", null, "0:00");
    ui.range = el("input");
    ui.range.type = "range";
    ui.range.min = 0;
    ui.range.max = 1000;
    ui.range.value = 0;
    ui.range.setAttribute("aria-label", "Перемотка");
    ui.dur = el("span", null, "0:00");
    seek.append(ui.cur, ui.range, ui.dur);
    bar.append(top, seek);

    imgIn = el("input");
    imgIn.type = "file";
    imgIn.accept = "image/*";
    imgIn.hidden = true;
    buildSheet();

    root.append(bg, back, crumbsEl, h, hi, paneMine, paneBrowse, bar, navBar, imgIn, sheet.bg);
    document.body.append(root);

    ui.range.oninput = () => {
      const d = curDur();
      if (!d) return;
      const t = (ui.range.value / 1000) * d;
      if (ENGINE === "yt") ytCall("seekTo", t, true); else audio.currentTime = t;
    };
    TICK = setInterval(tick, 500);
    audio.addEventListener("play", paint);
    audio.addEventListener("pause", paint);
    audio.addEventListener("ended", () => step(1, true));
    audio.addEventListener("loadedmetadata", () => { if (ENGINE === "audio" && isFinite(audio.duration)) ui.dur.textContent = fmt(audio.duration); });
    audio.addEventListener("error", () => {
      if (CUR < 0 || ENGINE !== "audio" || !audio.src) return;
      fail(new Error("Не получилось воспроизвести трек"));
    });
    if ("mediaSession" in navigator) {
      const hs = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
      hs("play", toggle);
      hs("pause", toggle);
      hs("nexttrack", () => step(1));
      hs("previoustrack", () => step(-1));
    }
  }

  const syncVid = () => { if (vidBox) vidBox.hidden = !(ENGINE === "yt" && TAB === "browse"); };

  function setTab(t) {
    TAB = t;
    tabMine.classList.toggle("on", t === "mine");
    tabBrowse.classList.toggle("on", t === "browse");
    paneMine.hidden = t !== "mine";
    paneBrowse.hidden = t !== "browse";
    const adm = typeof INFO !== "undefined" && INFO && INFO.isAdmin;
    HI.textContent = t === "mine" ? "Песни, которые добавил ты" : adm ? "Популярная русская музыка" : "Музыка группы";
    syncVid();
    if (t === "browse" && adm && !LIST.length) load("player_chart", {}, "chart", chipsBox.firstChild);
  }

  function paint() {
    const playing = isPlaying();
    ui.pp.innerHTML = icon(playing ? "pause" : "play");
    ui.pp.setAttribute("aria-label", playing ? "Пауза" : "Играть");
    root.querySelectorAll(".pl-row").forEach((r) => {
      const on = r.dataset.key === CURKEY;
      r.classList.toggle("on", on);
      r.classList.toggle("go", on && playing);
    });
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  }

  function renderRows(box, list, own, limit, empty) {
    box.replaceChildren();
    if (!list.length) {
      box.append(el("div", "pl-empty", empty || "Ничего не найдено"));
      return;
    }
    list.slice(0, limit || Infinity).forEach((t, i) => {
      const r = el("div", "pl-row pl-glass");
      r.tabIndex = 0;
      r.setAttribute("role", "button");
      r.dataset.key = keyOf(t);
      const n = el("span", "pl-n", String(i + 1));
      const cv = el("div", "pl-cv");
      cover(cv, t.cover);
      const tx = el("div", "pl-tx");
      const isAdm = typeof INFO !== "undefined" && INFO && INFO.isAdmin;
      const sub = (t.artist || (own ? "Неизвестный исполнитель" : "")) + (own && isAdm && t.by ? " · " + t.by : ""); // кто загрузил, видно админу
      tx.append(el("b", null, t.title), el("small", null, sub));
      const eq = el("span", "pl-eq");
      eq.append(el("i"), el("i"), el("i"));
      r.append(n, cv, tx, eq);
      if (own) {
        const mini = (icn, label, fn) => {
          const b = el("button", "pl-mini");
          b.type = "button";
          b.setAttribute("aria-label", label);
          b.append(ico(icn));
          b.onclick = (e) => { e.stopPropagation(); fn(); };
          return b;
        };
        if (isAdm || t.mine) r.append(mini("pencil", "Изменить", () => openEdit(t)));
        if (isAdm) r.append(mini("trash", "Удалить", () => askDel(t)));
      }
      r.onclick = () => (keyOf(t) === CURKEY ? toggle() : playAt(i, list));
      r.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); r.onclick(); } };
      box.append(r);
    });
    paint();
  }
  const renderList = () => renderRows(listBox, LIST, false);
  // MINE — все загруженные песни по порядку загрузки; на главной они идут от новых к старым, в библиотеке — только свои
  function renderMine() {
    SHARED.length = 0;
    SHARED.push(...MINE.slice().reverse());
    OWNL.length = 0;
    OWNL.push(...SHARED.filter((t) => t.mine));
    // порядок поменялся (например, добавили новую песню): играющая остаётся играющей, сдвигается только номер в очереди
    if (CURKEY.startsWith("own:")) {
      const k = QUEUE.findIndex((x) => keyOf(x) === CURKEY);
      if (k >= 0) CUR = k;
    }
    renderRows(sharedList, SHARED, true, homeLimit, "Пока никто ничего не добавил. Нажми «Добавить» внизу и загрузи первый mp3");
    renderRows(mineList, OWNL, true, 0, "Ты пока ничего не добавил. Нажми «Добавить» внизу и выбери свой mp3");
    shHead.textContent = SHARED.length ? `Добавлено участниками · ${SHARED.length}` : "Добавлено участниками";
    shMore.hidden = SHARED.length <= homeLimit;
    shMore.textContent = `Показать все (${SHARED.length})`;
  }

  async function loadMine() {
    sharedList.replaceChildren(el("div", "pl-empty", "Загружаю…"));
    mineList.replaceChildren(el("div", "pl-empty", "Загружаю…"));
    try {
      const j = await api("player_lib");
      MINE.length = 0;
      MINE.push(...(j.tracks || []));
      if (j.limits) LIM = j.limits;
      MINE_LOADED = true;
      renderMine();
    } catch (e) {
      const m = el("div", "pl-empty", e.message || "Не получилось загрузить");
      sharedList.replaceChildren(m);
      mineList.replaceChildren(m.cloneNode(true));
    }
  }

  /* ---------- загрузка и проверка файла ---------- */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const unb64 = (s) => {
    const b = atob(s), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  };
  const toB64 = (blob) => new Promise((ok, bad) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(",")[1] || "");
    fr.onerror = () => bad(new Error("Не получилось прочитать файл"));
    fr.readAsDataURL(blob);
  });

  // обложка: квадрат 256x256, jpeg, чтобы вес был небольшим
  async function coverFrom(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((ok, bad) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = () => bad(new Error("Не получилось открыть картинку"));
        i.src = url;
      });
      const S = 160, c = document.createElement("canvas");
      c.width = c.height = S;
      const x = c.getContext("2d");
      x.fillStyle = "#fff";
      x.fillRect(0, 0, S, S);
      const m = Math.min(img.width, img.height);
      x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
      for (const q of [0.72, 0.6, 0.48, 0.36, 0.28]) {
        const d = c.toDataURL("image/jpeg", q);
        if (d.length <= 23000) return d;
      }
      throw new Error("Картинка слишком сложная, выбери другую");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function durationOf(file) {
    return new Promise((res) => {
      const a = new Audio(), u = URL.createObjectURL(file);
      let done = false;
      const fin = (v) => { if (done) return; done = true; URL.revokeObjectURL(u); res(v); };
      a.preload = "metadata";
      a.onloadedmetadata = () => fin(isFinite(a.duration) ? Math.round(a.duration * 1000) : 0);
      a.onerror = () => fin(0);
      setTimeout(() => fin(0), 6000);
      a.src = u;
    });
  }

  function buildSheet() {
    const bgd = el("div", "pl-sheet-bg");
    bgd.hidden = true;
    const box = el("div", "pl-sheet");
    sheet.h = el("h2", null, "");
    const head = el("div", "pl-shead");
    sheet.cv = el("div", "pl-cv");
    const cb = el("div", "pl-cvb");
    const pick = el("button", null, "Выбрать обложку");
    pick.type = "button";
    pick.onclick = () => imgIn.click();
    const drop = el("button", null, "Убрать обложку");
    drop.type = "button";
    drop.onclick = () => { SH.cover = ""; SH.coverChanged = true; sheet.paintCover(); };
    cb.append(pick, drop);
    head.append(sheet.cv, cb);
    sheet.fCover = el("div", "pl-found");
    const l1 = el("label", "pl-lbl", "Название");
    sheet.title = el("input", "pl-in");
    sheet.title.maxLength = 120;
    sheet.title.placeholder = "Название песни";
    sheet.fTitle = el("div", "pl-found");
    const l2 = el("label", "pl-lbl", "Исполнитель");
    sheet.artist = el("input", "pl-in");
    sheet.artist.maxLength = 120;
    sheet.artist.placeholder = "Исполнитель";
    sheet.fArtist = el("div", "pl-found");
    sheet.prog = el("div", "pl-prog");
    sheet.bar = el("i");
    sheet.prog.append(sheet.bar);
    sheet.prog.hidden = true;
    const btns = el("div", "pl-sbtns");
    sheet.cancel = el("button", null, "Отмена");
    sheet.cancel.type = "button";
    sheet.cancel.onclick = () => closeSheet();
    sheet.save = el("button", "pl-go", "Сохранить");
    sheet.save.type = "button";
    sheet.save.onclick = () => (SH.mode === "new" ? saveNew() : saveEdit());
    btns.append(sheet.cancel, sheet.save);
    box.append(sheet.h, head, sheet.fCover, l1, sheet.title, sheet.fTitle, l2, sheet.artist, sheet.fArtist, sheet.prog, btns);
    bgd.append(box);
    bgd.onclick = (e) => { if (e.target === bgd && !SH?.busy) closeSheet(); };
    sheet.bg = bgd;
    sheet.paintCover = () => {
      cover(sheet.cv, SH.cover);
      drop.hidden = !SH.cover;
      pick.textContent = SH.cover ? "Заменить обложку" : "Выбрать обложку";
    };
    imgIn.onchange = async () => {
      const f = imgIn.files && imgIn.files[0];
      imgIn.value = "";
      if (!f || !SH || SH.busy) return;
      try {
        SH.cover = await coverFrom(f);
        SH.coverChanged = true;
        sheet.paintCover();
      } catch (e) { fail(e); }
    };
  }

  const found = (node, ok, yes, no) => {
    node.textContent = ok ? yes : no;
    node.className = "pl-found " + (ok ? "ok" : "no");
  };

  function showSheet(heading, saveLabel) {
    sheet.h.textContent = heading;
    sheet.save.textContent = saveLabel;
    sheet.title.value = SH.title;
    sheet.artist.value = SH.artist;
    sheet.paintCover();
    sheet.prog.hidden = true;
    sheet.save.disabled = sheet.cancel.disabled = false;
    sheet.title.disabled = sheet.artist.disabled = false;
    sheet.bg.hidden = false;
  }

  function closeSheet() {
    SH = null;
    sheet.bg.hidden = true;
  }

  async function pickFile(file) {
    if (!file) return;
    if (!/\.mp3$/i.test(file.name) && file.type !== "audio/mpeg") return fail(new Error("Нужен файл в формате mp3"));
    if (file.size > LIM.sizeMb * 1048576) return fail(new Error(`Файл больше ${LIM.sizeMb} МБ`));
    if (file.size < 1024) return fail(new Error("Файл пустой"));
    if (MINE.length >= LIM.tracks) return fail(new Error("Библиотека заполнена. Пусть админ удалит ненужные треки"));
    if (MINE.filter((t) => t.mine).length >= LIM.perUser) return fail(new Error(`Ты уже добавил ${LIM.perUser} треков, это максимум`));
    SH = { mode: "new", file, title: "", artist: "", cover: "", coverChanged: true, busy: true, durationMs: 0 };
    sheet.title.value = sheet.artist.value = "";
    sheet.title.disabled = sheet.artist.disabled = true;
    sheet.paintCover();
    sheet.h.textContent = "Читаю файл…";
    sheet.save.disabled = true;
    sheet.bg.hidden = false;
    let tags = { title: "", artist: "", cover: null };
    try { tags = await window.ReyId3.read(file); } catch {}
    let cov = "";
    if (tags.cover) { try { cov = await coverFrom(new Blob([tags.cover.bytes], { type: tags.cover.mime })); } catch {} }
    const dur = await durationOf(file);
    if (!SH || SH.file !== file) return; // пока читали, закрыли окно
    let title = tags.title, artist = tags.artist, guessed = false;
    const base = file.name.replace(/\.mp3$/i, "").replace(/_/g, " ").trim();
    if (!title) {
      // «Исполнитель - Название» в имени файла
      const m = /^(.{1,80}?)\s+[-–—]\s+(.{1,120})$/.exec(base);
      if (m) {
        if (!artist) artist = m[1];
        title = m[2];
      } else title = base;
      guessed = true;
    }
    Object.assign(SH, { title, artist, cover: cov, durationMs: dur, busy: false });
    showSheet("Проверь данные трека", "Добавить в библиотеку");
    sheet.fCover.textContent = "";
    found(sheet.fTitle, !!tags.title, "Название найдено в файле. Проверь, что всё верно.", guessed ? "В файле нет названия: подставил из имени файла. Проверь или впиши своё." : "Название не найдено, впиши сам.");
    found(sheet.fArtist, !!tags.artist, "Исполнитель найден в файле. Проверь, что всё верно.", artist ? "В файле нет исполнителя: взял из имени файла. Проверь." : "Исполнитель не найден, впиши сам (можно оставить пустым).");
    found(sheet.fCover, !!cov, "Обложка найдена в файле.", "Обложки в файле нет. Можно выбрать свою картинку (или оставить без неё).");
  }

  function openEdit(t) {
    SH = { mode: "edit", id: t.id, track: t, title: t.title, artist: t.artist || "", cover: t.cover || "", coverChanged: false, busy: false };
    showSheet("Изменить трек", "Сохранить");
    for (const n of [sheet.fTitle, sheet.fArtist, sheet.fCover]) { n.textContent = ""; n.className = "pl-found"; }
  }

  const readFields = () => {
    SH.title = sheet.title.value.replace(/\s+/g, " ").trim();
    SH.artist = sheet.artist.value.replace(/\s+/g, " ").trim();
    return SH.title ? true : (fail(new Error("Укажи название")), false);
  };
  const busy = (on, text) => {
    SH.busy = on;
    sheet.save.disabled = sheet.cancel.disabled = on;
    sheet.title.disabled = sheet.artist.disabled = on;
    sheet.prog.hidden = !on;
    if (text) sheet.h.textContent = text;
  };

  async function saveNew() {
    if (!readFields()) return;
    const file = SH.file, chunk = LIM.chunk, chunks = Math.ceil(file.size / chunk);
    let id = null;
    busy(true, "Загружаю… 0%");
    sheet.bar.style.width = "0%";
    try {
      const st = await api("player_up_start", { title: SH.title, artist: SH.artist, cover: SH.cover || "", size: file.size, chunks, durationMs: SH.durationMs });
      id = st.id;
      for (let n = 0; n < chunks; n++) {
        const data = await toB64(file.slice(n * chunk, (n + 1) * chunk));
        for (let a = 0; ; a++) {
          try { await api("player_up_chunk", { id, n, data }); break; }
          catch (e) { if (a >= 2 || e.status === 400 || e.status === 403) throw e; await sleep(900); }
        }
        const pct = Math.round(((n + 1) / chunks) * 100);
        sheet.bar.style.width = pct + "%";
        sheet.h.textContent = `Загружаю… ${pct}%`;
      }
      const d = await api("player_up_done", { id });
      MINE.push(d.track);
      renderMine();
      closeSheet();
      try { note("#ok", "Трек добавлен в общую библиотеку", 3000); } catch {}
    } catch (e) {
      if (id) api("player_del", { id }).catch(() => {});
      if (SH) { busy(false, "Проверь данные трека"); }
      fail(e);
    }
  }

  async function saveEdit() {
    if (!readFields()) return;
    busy(true);
    sheet.prog.hidden = true;
    try {
      const body = { id: SH.id, title: SH.title, artist: SH.artist };
      if (SH.coverChanged) body.cover = SH.cover || "";
      const d = await api("player_edit", body);
      Object.assign(SH.track, d.track);
      renderMine();
      if (CURKEY === "own:" + SH.id) fillBar(SH.track);
      closeSheet();
    } catch (e) {
      busy(false);
      fail(e);
    }
  }

  function askDel(t) {
    ask(`Удалить «${t.title}» из библиотеки?`, async () => {
      try {
        await api("player_del", { id: t.id });
        const i = MINE.indexOf(t);
        if (i >= 0) MINE.splice(i, 1);
        const u = CACHE.get(t.id);
        if (u) { URL.revokeObjectURL(u); CACHE.delete(t.id); }
        if (CURKEY === "own:" + t.id) {
          audio.pause();
          audio.removeAttribute("src");
          CURKEY = "";
          CUR = -1;
          bar.hidden = true;
          ENGINE = "";
        }
        renderMine();
      } catch (e) { fail(e); }
    });
  }

  /* ---------- проигрывание своих файлов ---------- */
  // файл приходит кусками, собирается в Blob и играет из памяти; последние несколько треков хранятся в кэше
  function ownUrl(t) {
    if (CACHE.has(t.id)) {
      const u = CACHE.get(t.id);
      CACHE.delete(t.id);
      CACHE.set(t.id, u); // «свежий» в конец
      return Promise.resolve(u);
    }
    if (FETCH.has(t.id)) return FETCH.get(t.id).p;
    const ent = { cb: null };
    ent.p = (async () => {
      try {
        const parts = [];
        for (let n = 0; n < t.chunks; n++) {
          const j = await api("player_get", { id: t.id, n });
          parts.push(unb64(j.data));
          if (ent.cb) ent.cb(n + 1, t.chunks);
        }
        const u = URL.createObjectURL(new Blob(parts, { type: "audio/mpeg" }));
        CACHE.set(t.id, u);
        const keep = CURKEY.startsWith("own:") ? CURKEY.slice(4) : "";
        for (const [k, v] of CACHE) {
          if (CACHE.size <= 6) break;
          if (k === keep || k === t.id) continue;
          URL.revokeObjectURL(v);
          CACHE.delete(k);
        }
        return u;
      } finally {
        FETCH.delete(t.id);
      }
    })();
    FETCH.set(t.id, ent);
    return ent.p;
  }

  function fillBar(t) {
    bar.hidden = false;
    ui.title.textContent = t.title;
    ui.artist.textContent = t.artist || (t.own ? "Неизвестный исполнитель" : "");
    cover(ui.cv, t.cover);
    bg.style.backgroundImage = t.cover ? `url("${t.cover.replace(/"/g, "%22")}")` : "";
  }

  function clearStuck() {
    clearTimeout(STUCK);
    actBox.hidden = true;
    actBox.replaceChildren();
    setNote(FULL ? "" : lastWarn);
  }

  // видео не пошло за 8 секунд: чаще всего YouTube просит подтвердить, что это не бот
  function showStuck(t) {
    noteBox.textContent = "Видео не запустилось: YouTube, похоже, просит подтвердить, что вы не бот. Нажми «Войти» в рамке видео (лучше без VPN) или включи фрагмент.";
    noteBox.hidden = false;
    actBox.replaceChildren();
    const mk = (label, fn) => {
      const b = el("button", "pl-glass", label);
      b.type = "button";
      b.onclick = fn;
      actBox.append(b);
    };
    mk("Фрагмент 30 с", async () => {
      try {
        const j = await api("player_preview", { q: (t.artist + " " + t.title).trim() });
        if (!j.track || CURKEY !== t.yt) return fail(new Error("Фрагмент не нашёлся"));
        ytCall("pauseVideo");
        ENGINE = "audio";
        syncVid();
        clearStuck();
        audio.src = j.track.url;
        audio.play().catch(() => {});
        noteBox.textContent = "Играет 30-секундный фрагмент.";
        noteBox.hidden = false;
        paint();
      } catch (e) { fail(e); }
    });
    mk("Открыть на YouTube", () => {
      const u = "https://www.youtube.com/watch?v=" + encodeURIComponent(t.yt);
      try { if (window.Telegram && Telegram.WebApp && Telegram.WebApp.openLink) return Telegram.WebApp.openLink(u); } catch {}
      window.open(u, "_blank");
    });
    actBox.hidden = false;
  }

  async function playAt(i, list) {
    if (list) QUEUE = list;
    const t = QUEUE[i];
    if (!t) return;
    const tok = ++PLAYTOK;
    clearStuck();
    CUR = i;
    CURKEY = keyOf(t);
    const wasYt = ENGINE === "yt";
    ENGINE = t.yt ? "yt" : "audio";
    syncVid();
    fillBar(t);
    ui.range.value = 0;
    ui.cur.textContent = "0:00";
    ui.dur.textContent = fmt(t.durationMs / 1000);
    ui.prev.disabled = QUEUE.length < 2;
    ui.next.disabled = QUEUE.length < 2;
    if ("mediaSession" in navigator && !t.yt) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || "", album: t.album || "", artwork: t.cover ? [{ src: t.cover, sizes: "160x160" }] : [] });
      } catch {}
    }
    paint();
    if (t.yt) {
      audio.pause();
      try {
        await loadYT();
        if (tok !== PLAYTOK) return; // пока грузился плеер, выбрали другое
        ytCall("loadVideoById", t.yt);
        STUCK = setTimeout(() => { if (CURKEY === t.yt && ENGINE === "yt" && YTSTATE !== 1 && YTSTATE !== 3) showStuck(t); }, 8000);
      } catch (e) { fail(e); }
    } else if (t.own) {
      if (wasYt) ytCall("pauseVideo");
      audio.pause();
      const ent = () => FETCH.get(t.id);
      ui.artist.textContent = "Загружаю…";
      try {
        const p = ownUrl(t);
        const e = ent();
        if (e) e.cb = (n, c) => { if (tok === PLAYTOK) ui.artist.textContent = `Загружаю… ${n}/${c}`; };
        const url = await p;
        if (tok !== PLAYTOK) return;
        audio.src = url;
        audio.play().catch(() => {}); // автозапуск мог быть заблокирован: тогда человек нажмёт ещё раз
        ui.artist.textContent = t.artist || "Неизвестный исполнитель";
        const nx = QUEUE[i + 1];
        if (nx && nx.own && !CACHE.has(nx.id)) ownUrl(nx).catch(() => {}); // следующий догружаем заранее
      } catch (e) {
        if (tok === PLAYTOK) ui.artist.textContent = "Не загрузилось, нажми ещё раз";
        fail(e);
      }
    } else {
      if (wasYt) ytCall("pauseVideo");
      audio.src = t.url;
      audio.play().catch(() => {});
    }
    paint();
  }

  function step(d, auto) {
    if (!QUEUE.length) return;
    let n = CUR + d;
    if (n >= QUEUE.length) {
      if (auto && QUEUE.length === 1) return;
      n = 0;
    }
    if (n < 0) n = QUEUE.length - 1;
    playAt(n);
  }

  function toggle() {
    if (CUR < 0) return QUEUE.length && playAt(0);
    if (ENGINE === "yt") return isPlaying() ? ytCall("pauseVideo") : ytCall("playVideo");
    if (!audio.src) return playAt(CUR);
    audio.paused ? audio.play().catch(() => {}) : audio.pause();
  }

  async function load(action, extra, mode, chip) {
    const my = ++REQ;
    MODE = mode;
    chipsBox.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === chip));
    listBox.replaceChildren(el("div", "pl-empty", "Загружаю…"));
    try {
      const j = await api(action, extra);
      if (my !== REQ) return; // пока грузилось, нажали другое
      if (j.genres && !GENRES.length) {
        GENRES = j.genres;
        buildChips();
      }
      LIST = j.tracks || [];
      FULL = !!j.full;
      lastWarn = j.warn || "";
      setNote(j.warn);
      renderList();
      if (mode !== "search") chipsBox.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === chip));
    } catch (e) {
      if (my !== REQ) return;
      listBox.replaceChildren(el("div", "pl-empty", e.message || "Не получилось загрузить"));
      fail(e);
    }
  }

  function setNote(warn) {
    const m = {
      "": FULL ? "Полные песни с YouTube." : "",
      no_key: "Играют 30-секундные фрагменты. Для полных песен добавь ключ YOUTUBE_API_KEY в настройки Netlify.",
      bad_key: "Ключ YouTube не подошёл: проверь YOUTUBE_API_KEY и что включён YouTube Data API v3. Пока играют 30-секундные фрагменты.",
      quota: "Дневная квота YouTube закончилась (обновляется ночью). Пока играют 30-секундные фрагменты.",
      empty: "YouTube ничего не вернул. Пока играют 30-секундные фрагменты.",
      error: "YouTube сейчас не отвечает. Пока играют 30-секундные фрагменты.",
    };
    noteBox.textContent = m[warn || ""] ?? "";
    noteBox.hidden = !noteBox.textContent;
  }

  function buildChips() {
    chipsBox.replaceChildren();
    const mk = (label, action, extra, mode) => {
      const b = el("button", "pl-glass", label);
      b.type = "button";
      b.onclick = () => {
        qInput.value = "";
        load(action, extra, mode, b);
      };
      chipsBox.append(b);
      return b;
    };
    const first = mk("Чарт России", "player_chart", {}, "chart");
    GENRES.forEach((g) => mk(g, "player_genre", { name: g }, "genre"));
    first.classList.add("on");
  }

  // from: откуда открыли («apanel» — из админ-панели, «home» — с главной); по кнопке «Назад» вернёмся туда же
  function open(from) {
    build();
    from = from === "apanel" ? "apanel" : "home";
    PARENT.player = from;
    crumbsEl.hidden = from !== "apanel";
    show("player");
    if (!SHOWN) {
      SHOWN = true;
      setTab("browse");
      loadMine();
    }
  }

  window.ReyPlayer = { open };
})();
