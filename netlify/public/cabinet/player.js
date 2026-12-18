/* Плеер. Стеклянный интерфейс.
   Песни общие (lib/music/library.js): mp3 загружают и слушают все, кому открыт плеер, править и удалять каждый может только свои.
   «Главная» — все добавленные песни, поиск и фильтр по жанрам. «Библиотека» — только то, что добавил сам человек.
   Название, исполнитель и обложка берутся из тегов файла (id3.js), жанр подсказывает ИИ (ищет песню в интернете),
   перед сохранением человек всё проверяет и правит.
   Использует функции страницы кабинета: $, el, api, show, fail, ask, note, ico, back, PARENT, INFO. */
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
.pl-chips{display:flex;gap:8px;overflow-x:auto;margin:0 -16px 14px;padding:0 16px;scrollbar-width:none}
.pl-chips::-webkit-scrollbar{display:none}
.pl-chips button{flex:none;border-radius:20px;padding:8px 14px;color:var(--text);font:inherit;font-size:14px;font-weight:600;white-space:nowrap}
.pl-chips button.on{background:var(--accent);border-color:transparent;color:#fff}
.pl-chips button small{opacity:.65;font-weight:500;margin-left:4px}
.pl-list{display:flex;flex-direction:column;gap:8px}
.pl-row{display:flex;align-items:center;gap:12px;border-radius:18px;padding:8px 12px 8px 8px;color:var(--text);font:inherit;text-align:left;width:100%;cursor:pointer}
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
.pl-mini{flex:none;width:36px;height:36px;border:0;border-radius:50%;background:none;color:var(--muted);display:flex;align-items:center;justify-content:center}
.pl-mini .i{width:19px;height:19px}
.pl-bar{position:fixed;left:12px;right:12px;bottom:calc(var(--bot) + 92px);z-index:60;border-radius:24px;padding:12px 14px 10px;max-width:560px;margin:0 auto}
.pl-top{display:flex;align-items:center;gap:12px}
.pl-top .pl-cv{width:56px;height:56px}
.pl-ctl{display:flex;align-items:center;gap:4px;flex:none}
.pl-ctl button{width:44px;height:44px;border:0;border-radius:50%;background:none;color:var(--text);display:flex;align-items:center;justify-content:center}
.pl-ctl button svg{width:24px;height:24px}
.pl-ctl .pp{background:var(--accent);color:#fff}
.pl-ctl button:disabled{opacity:.4}
.pl-seek{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.pl-seek input{flex:1;min-width:0;accent-color:var(--accent);height:18px}
.pl-nav{position:fixed;left:12px;right:12px;bottom:calc(var(--bot) + 12px);z-index:61;max-width:560px;margin:0 auto;height:62px;border-radius:26px;display:flex;align-items:stretch;padding:6px;gap:4px}
.pl-nav button{flex:1;min-width:0;border:0;border-radius:20px;background:none;color:var(--muted);font:inherit;font-size:11.5px;font-weight:600;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.pl-nav button svg{width:23px;height:23px}
.pl-nav button.on{background:var(--accent);color:#fff}
.pl-nav button.add{color:var(--text)}
.pl-sec{font-size:12.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin:4px 2px 10px}
.pl-more{display:block;width:100%;margin:10px 0 0;border-radius:16px;padding:12px;color:var(--text);font:inherit;font-weight:600}
.pl-empty{text-align:center;color:var(--muted);padding:30px 10px}
.pl-note{font-size:12px;color:var(--muted);margin:0 2px 12px;line-height:1.4}
.pl-sheet-bg{position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}
.pl-sheet{width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:26px 26px 0 0;padding:18px 16px calc(var(--bot) + 18px);background:var(--card);color:var(--text)}
.pl-sheet h2{font-size:20px;margin-bottom:12px}
.pl-shead{display:flex;gap:14px;align-items:flex-start;margin-bottom:12px}
.pl-shead .pl-cv{width:96px;height:96px;border-radius:16px}
.pl-shead .pl-cv .i{width:36px;height:36px}
.pl-cvb{display:flex;flex-direction:column;gap:8px;flex:1;min-width:0}
.pl-cvb button,.pl-sbtns button,.pl-ai{border:1px solid var(--line);background:none;color:var(--text);border-radius:14px;padding:10px 12px;font:inherit;font-weight:600;font-size:14px}
.pl-lbl{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}
.pl-in{width:100%;border:1px solid var(--line);background:rgba(128,128,128,.12);color:var(--text);border-radius:14px;padding:12px;font:inherit;outline:0}
select.pl-in{appearance:auto}
.pl-found{font-size:12.5px;line-height:1.35;margin-top:4px;color:var(--muted)}
.pl-found.ok{color:var(--green)}.pl-found.no{color:var(--amber)}
.pl-ai{margin-top:8px;width:100%}
.pl-sbtns{display:flex;gap:8px;margin-top:16px}
.pl-sbtns button{flex:1;padding:13px}
.pl-sbtns .pl-go{background:var(--accent);border-color:transparent;color:#fff;font-weight:700}
.pl-sbtns button:disabled,.pl-ai:disabled{opacity:.5}
.pl-dup-bg{position:fixed;inset:0;z-index:110;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:20px}
.pl-dup{width:100%;max-width:360px;border-radius:26px;padding:22px 18px 18px;background:var(--card);color:var(--text);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.pl-dup h2{font-size:19px;margin:0 0 6px}
.pl-dup p{color:var(--muted);font-size:14px;line-height:1.4;margin:0 0 14px}
.pl-dup .pl-row{cursor:default;margin-bottom:14px;text-align:left}
.pl-sheet.reading>:not(.pl-read):not(h2){display:none}
.pl-read{display:none;flex-direction:column;align-items:center;text-align:center;padding:10px 0 18px}
.pl-sheet.reading .pl-read{display:flex}
.pl-disc{position:relative;width:132px;height:132px;border-radius:50%;margin:8px 0 18px;background:repeating-radial-gradient(circle at center,#15161c 0 3px,#23252e 3px 4px);box-shadow:0 10px 40px rgba(139,123,255,.35),inset 0 0 0 2px rgba(255,255,255,.06);animation:pl-spin 2.4s linear infinite}
.pl-disc::before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,transparent 0 20%,rgba(255,255,255,.16) 28%,transparent 36% 70%,rgba(255,255,255,.12) 78%,transparent 86%)}
.pl-disc::after{content:"";position:absolute;inset:40px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 6px rgba(0,0,0,.35)}
.pl-wave{display:flex;gap:4px;align-items:center;height:30px;margin-bottom:12px}
.pl-wave i{width:4px;border-radius:2px;background:var(--accent);animation:pl-wave 1s ease-in-out infinite}
.pl-wave i:nth-child(2n){animation-delay:.15s}.pl-wave i:nth-child(3n){animation-delay:.3s}.pl-wave i:nth-child(5n){animation-delay:.45s}
@keyframes pl-wave{0%,100%{height:5px;opacity:.5}50%{height:28px;opacity:1}}
@keyframes pl-spin{to{transform:rotate(360deg)}}
.pl-rstep{font-size:15px;font-weight:600;min-height:22px;transition:opacity .25s}
.pl-rfile{font-size:12.5px;color:var(--muted);margin-top:4px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-rbar{width:70%;height:4px;border-radius:2px;background:rgba(128,128,128,.25);overflow:hidden;margin-top:16px;position:relative}
.pl-rbar::after{content:"";position:absolute;top:0;bottom:0;width:40%;border-radius:2px;background:var(--accent);animation:pl-slide 1.2s ease-in-out infinite}
@keyframes pl-slide{0%{left:-40%}100%{left:100%}}
@media (prefers-reduced-motion:reduce){.pl-disc,.pl-wave i,.pl-rbar::after{animation:none}}
.pl-prog{height:8px;border-radius:4px;background:rgba(128,128,128,.25);overflow:hidden;margin-top:14px}
.pl-prog i{display:block;height:100%;width:0;background:var(--accent);transition:width .25s}`;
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
  const isAdm = () => typeof INFO !== "undefined" && !!INFO && !!INFO.isAdmin;

  // MINE — все загруженные песни по порядку загрузки (массив один и тот же, его меняют на месте);
  // SHARED — они же от новых к старым; OWNL — из них только свои; VIEW — то, что показано на главной с учётом поиска и жанра;
  // QUEUE — снимок списка, по которому идут «Далее/Назад»
  let built = false, TAB = "browse", SHOWN = false, MINE_LOADED = false;
  const MINE = [], SHARED = [], OWNL = [], VIEW = [];
  let GENRES = ["Поп", "Рэп", "Рок", "Инди", "Электроника", "Шансон", "Метал", "Фонк", "R&B", "Фолк", "Классика", "Джаз", "Другое"];
  let LIM = { tracks: 150, perUser: 15, sizeMb: 15, chunk: 2621440 };
  const FILTER = { q: "", genre: "" }; // genre: "" все, "none" без жанра, иначе название жанра
  let homeLimit = 20, QUEUE = [], CUR = -1, CURKEY = "", PLAYTOK = 0, SH = null, TICK = 0;
  const CACHE = new Map(), FETCH = new Map(); // id трека -> адрес собранного файла / идущая загрузка
  let audio, root, bg, bar, crumbsEl, HI, navBar, tabHome, tabLib, tabAdd, paneHome, paneLib, searchIn, chipsBox, shHead, sharedList, shMore, mineList, fileIn, imgIn;
  const ui = {}, sheet = {};
  const keyOf = (t) => (t ? "own:" + t.id : "");
  const isPlaying = () => !!audio && !!audio.src && !audio.paused && !audio.ended;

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
    HI = el("div", "hi", "Музыка группы");

    // нижнее меню: «Главная» (все песни), «Библиотека» (только свои) и кнопка «Добавить»
    navBar = el("div", "pl-nav pl-glass");
    const nb = (label, ic, fn) => {
      const b = el("button");
      b.type = "button";
      b.innerHTML = icon(ic);
      b.append(el("span", null, label));
      b.onclick = fn;
      return b;
    };
    tabHome = nb("Главная", "discover", () => setTab("browse"));
    tabLib = nb("Библиотека", "lib", () => setTab("mine"));
    tabAdd = nb("Добавить", "plus", () => { setTab("mine"); fileIn.click(); });
    tabAdd.classList.add("add");
    navBar.append(tabHome, tabLib, tabAdd);

    fileIn = el("input");
    fileIn.type = "file";
    fileIn.accept = "audio/mpeg,.mp3";
    fileIn.hidden = true;
    fileIn.onchange = () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = "";
      pickFile(f);
    };

    // ---- «Главная»: все песни, поиск и жанры ----
    paneHome = el("div");
    const form = el("form", "pl-search");
    searchIn = el("input", "pl-glass");
    searchIn.type = "search";
    searchIn.placeholder = "Поиск: название, исполнитель или жанр";
    searchIn.maxLength = 100;
    searchIn.enterKeyHint = "search";
    const go = el("button", "pl-mini pl-glass");
    go.type = "submit";
    go.setAttribute("aria-label", "Найти");
    go.style.cssText = "width:48px;height:auto;border-radius:16px;color:var(--text)";
    go.innerHTML = icon("search");
    go.firstChild.style.cssText = "width:20px;height:20px";
    form.append(searchIn, go);
    form.onsubmit = (e) => { e.preventDefault(); searchIn.blur(); };
    searchIn.oninput = () => { FILTER.q = searchIn.value.trim().toLowerCase(); renderHome(); };
    chipsBox = el("div", "pl-chips");
    shHead = el("div", "pl-sec", "Добавлено участниками");
    sharedList = el("div", "pl-list");
    shMore = el("button", "pl-more pl-glass", "Показать все");
    shMore.type = "button";
    shMore.hidden = true;
    shMore.onclick = () => { homeLimit = Infinity; renderHome(); };
    paneHome.append(form, chipsBox, shHead, sharedList, shMore);

    // ---- «Библиотека»: только песни, которые добавил сам человек ----
    paneLib = el("div");
    paneLib.hidden = true;
    mineList = el("div", "pl-list");
    paneLib.append(mineList);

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

    root.append(bg, back, crumbsEl, h, HI, paneHome, paneLib, bar, navBar, fileIn, imgIn, sheet.bg);
    document.body.append(root);

    ui.range.oninput = () => {
      const d = audio.duration;
      if (d && isFinite(d)) audio.currentTime = (ui.range.value / 1000) * d;
    };
    TICK = setInterval(tick, 500);
    audio.addEventListener("play", paint);
    audio.addEventListener("pause", paint);
    audio.addEventListener("ended", () => step(1, true));
    audio.addEventListener("loadedmetadata", () => { if (isFinite(audio.duration)) ui.dur.textContent = fmt(audio.duration); });
    audio.addEventListener("error", () => {
      if (CUR < 0 || !audio.src) return;
      fail(new Error("Не получилось воспроизвести трек"));
    });
    if ("mediaSession" in navigator) {
      const hs = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
      hs("play", toggle);
      hs("pause", toggle);
      hs("nexttrack", () => step(1));
      hs("previoustrack", () => step(-1));
      hs("seekto", (d) => { if (d && isFinite(d.seekTime)) audio.currentTime = d.seekTime; });
      hs("seekbackward", (d) => { audio.currentTime = Math.max(0, audio.currentTime - ((d && d.seekOffset) || 10)); });
      hs("seekforward", (d) => { audio.currentTime = Math.min(audio.duration || 1e9, audio.currentTime + ((d && d.seekOffset) || 10)); });
    }
  }

  function tick() {
    if (!audio || !audio.src) return;
    const d = audio.duration, t = audio.currentTime;
    ui.cur.textContent = fmt(t);
    if ("mediaSession" in navigator && d && isFinite(d) && navigator.mediaSession.setPositionState) {
      try { navigator.mediaSession.setPositionState({ duration: d, playbackRate: 1, position: Math.min(t, d) }); } catch {}
    }
    if (d && isFinite(d)) ui.dur.textContent = fmt(d);
    if (d && isFinite(d) && document.activeElement !== ui.range) ui.range.value = Math.round((t / d) * 1000);
  }

  function setTab(t) {
    TAB = t;
    tabHome.classList.toggle("on", t === "browse");
    tabLib.classList.toggle("on", t === "mine");
    paneHome.hidden = t !== "browse";
    paneLib.hidden = t !== "mine";
    HI.textContent = t === "mine" ? "Песни, которые добавил ты" : "Музыка группы";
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

  function renderRows(box, list, limit, empty) {
    box.replaceChildren();
    if (!list.length) {
      box.append(el("div", "pl-empty", empty));
      return;
    }
    const adm = isAdm();
    list.slice(0, limit || Infinity).forEach((t, i) => {
      const r = el("div", "pl-row pl-glass");
      r.tabIndex = 0;
      r.setAttribute("role", "button");
      r.dataset.key = keyOf(t);
      const n = el("span", "pl-n", String(i + 1));
      const cv = el("div", "pl-cv");
      cover(cv, t.cover);
      const tx = el("div", "pl-tx");
      // под названием: исполнитель · жанр; админу ещё и кто загрузил
      const sub = [t.artist || "Неизвестный исполнитель", t.genre, adm ? t.by : ""].filter(Boolean).join(" · ");
      tx.append(el("b", null, t.title), el("small", null, sub));
      const eq = el("span", "pl-eq");
      eq.append(el("i"), el("i"), el("i"));
      r.append(n, cv, tx, eq);
      const mini = (icn, label, fn) => {
        const b = el("button", "pl-mini");
        b.type = "button";
        b.setAttribute("aria-label", label);
        b.append(ico(icn));
        b.onclick = (e) => { e.stopPropagation(); fn(); };
        return b;
      };
      if (t.mine) {
        r.append(mini("pencil", "Изменить", () => openEdit(t)));
        r.append(mini("trash", "Удалить", () => askDel(t)));
      }
      r.onclick = () => (keyOf(t) === CURKEY ? toggle() : playAt(i, list));
      r.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); r.onclick(); } };
      box.append(r);
    });
    paint();
  }

  // главная: поиск + жанр. Без фильтров показываем первые homeLimit, с фильтрами — все подходящие
  function renderHome() {
    const g = FILTER.genre, q = FILTER.q;
    const counts = new Map();
    let none = 0;
    for (const t of SHARED) {
      if (t.genre) counts.set(t.genre, (counts.get(t.genre) || 0) + 1);
      else none++;
    }
    if (g && g !== "none" && !counts.has(g)) FILTER.genre = "";
    if (g === "none" && !none) FILTER.genre = "";
    chipsBox.replaceChildren();
    const chip = (label, key, count) => {
      const b = el("button", "pl-glass" + (FILTER.genre === key ? " on" : ""), label);
      b.type = "button";
      b.append(el("small", null, String(count)));
      b.onclick = () => { FILTER.genre = key; homeLimit = 20; renderHome(); };
      chipsBox.append(b);
    };
    chip("Все", "", SHARED.length);
    for (const name of GENRES) if (counts.has(name)) chip(name, name, counts.get(name));
    for (const [name, c] of counts) if (!GENRES.includes(name)) chip(name, name, c); // жанр, которого уже нет в списке
    if (none) chip("Без жанра", "none", none);
    chipsBox.hidden = !SHARED.length;
    const gg = FILTER.genre;
    VIEW.length = 0;
    VIEW.push(...SHARED.filter((t) => (!gg || (gg === "none" ? !t.genre : t.genre === gg)) && (!q || [t.title, t.artist, t.genre].join(" ").toLowerCase().includes(q))));
    const filtered = !!(q || gg);
    const label = gg === "none" ? "Без жанра" : gg || "Добавлено участниками";
    shHead.textContent = SHARED.length ? `${label} · ${filtered ? VIEW.length + " из " + SHARED.length : SHARED.length}` : "Добавлено участниками";
    renderRows(sharedList, VIEW, filtered ? 0 : homeLimit, SHARED.length ? "Ничего не найдено. Измени поиск или выбери другой жанр" : "Пока никто ничего не добавил. Нажми «Добавить» внизу и загрузи первый mp3");
    shMore.hidden = filtered || SHARED.length <= homeLimit;
    shMore.textContent = `Показать все (${SHARED.length})`;
  }

  // MINE — все песни по порядку загрузки; на главной они идут от новых к старым, в библиотеке — только свои
  function renderAll() {
    SHARED.length = 0;
    SHARED.push(...MINE.slice().reverse());
    OWNL.length = 0;
    OWNL.push(...SHARED.filter((t) => t.mine));
    renderHome();
    renderRows(mineList, OWNL, 0, "Ты пока ничего не добавил. Нажми «Добавить» внизу и выбери свой mp3");
  }

  async function loadMine() {
    sharedList.replaceChildren(el("div", "pl-empty", "Загружаю…"));
    mineList.replaceChildren(el("div", "pl-empty", "Загружаю…"));
    try {
      const j = await api("player_lib");
      MINE.length = 0;
      MINE.push(...(j.tracks || []));
      if (j.limits) LIM = j.limits;
      if (Array.isArray(j.genres) && j.genres.length) GENRES = j.genres;
      fillGenreSelect();
      MINE_LOADED = true;
      renderAll();
    } catch (e) {
      const m = el("div", "pl-empty", e.message || "Не получилось загрузить");
      sharedList.replaceChildren(m);
      mineList.replaceChildren(m.cloneNode(true));
      chipsBox.hidden = true;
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

  // обложка: квадрат 160x160, jpeg, чтобы вес был небольшим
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

  function fillGenreSelect() {
    if (!sheet.genre) return;
    const cur = sheet.genre.value;
    sheet.genre.replaceChildren(new Option("— не выбран —", ""), ...GENRES.map((g) => new Option(g, g)));
    sheet.genre.value = GENRES.includes(cur) ? cur : "";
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
    const l3 = el("label", "pl-lbl", "Жанр");
    sheet.genre = el("select", "pl-in");
    sheet.genre.onchange = () => { if (SH) SH.genreTouched = true; };
    sheet.fGenre = el("div", "pl-found");
    sheet.ai = el("button", "pl-ai", "Определить жанр с помощью ИИ");
    sheet.ai.type = "button";
    sheet.ai.onclick = () => { if (SH) SH.genreTouched = false; guessGenre(); };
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
    const rd = el("div", "pl-read");
    const disc = el("div", "pl-disc");
    const wave = el("div", "pl-wave");
    for (let i = 0; i < 9; i++) wave.append(el("i"));
    sheet.rStep = el("div", "pl-rstep", "");
    sheet.rFile = el("div", "pl-rfile", "");
    rd.append(disc, wave, sheet.rStep, sheet.rFile, el("div", "pl-rbar"));
    sheet.box = box;
    box.append(sheet.h, rd, head, sheet.fCover, l1, sheet.title, sheet.fTitle, l2, sheet.artist, sheet.fArtist, l3, sheet.genre, sheet.fGenre, sheet.ai, sheet.prog, btns);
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
    // окно «такая песня уже есть»
    const dbg = el("div", "pl-dup-bg");
    dbg.hidden = true;
    const dbox = el("div", "pl-dup");
    sheet.dupRow = el("div", "pl-row pl-glass");
    sheet.dupText = el("p", null, "");
    const dok = el("button", "pl-ai", "Понятно");
    dok.type = "button";
    dok.style.cssText = "margin:0;background:var(--accent);border-color:transparent;color:#fff";
    dok.onclick = () => { dbg.hidden = true; };
    dbox.append(el("h2", null, "Такая песня уже есть"), sheet.dupText, sheet.dupRow, dok);
    dbg.append(dbox);
    dbg.onclick = (e) => { if (e.target === dbg) dbg.hidden = true; };
    sheet.dup = dbg;
    root.append(dbg);
    fillGenreSelect();
  }

  // уже есть такая песня: сообщаем красиво, добавлять не даём
  function showDup(d, closeToo) {
    const cv = el("div", "pl-cv");
    cover(cv, d.cover);
    const tx = el("div", "pl-tx");
    tx.append(el("b", null, d.title), el("small", null, d.artist || "Неизвестный исполнитель"));
    sheet.dupRow.replaceChildren(cv, tx);
    sheet.dupText.textContent = closeToo ? "Повторно её добавлять не нужно: найди её на главной и слушай." : "Повторы не нужны. Поменяй название или исполнителя, если это другая песня.";
    if (closeToo && SH && !SH.busy) closeSheet();
    sheet.dup.hidden = false;
  }
  const dupOf = (e) => (e && e.status === 409 && e.data && e.data.dup) || null;
  async function sha256(file) {
    try {
      if (!(window.crypto && crypto.subtle)) return "";
      const h = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
      return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
    } catch { return ""; }
  }

  const found = (node, ok, yes, no) => {
    node.textContent = ok ? yes : no;
    node.className = "pl-found " + (ok ? "ok" : "no");
  };
  const setG = (text, cls) => { sheet.fGenre.textContent = text; sheet.fGenre.className = "pl-found" + (cls ? " " + cls : ""); };

  // ИИ ищет песню в интернете и предлагает жанр; человек может не согласиться и выбрать свой
  async function guessGenre() {
    if (!SH || SH.busy) return;
    const title = sheet.title.value.replace(/\s+/g, " ").trim(), artist = sheet.artist.value.replace(/\s+/g, " ").trim();
    if (!title) return setG("Сначала укажи название: по нему ИИ найдёт песню.", "no");
    const my = (SH.gTok = (SH.gTok || 0) + 1), sh = SH;
    sheet.ai.disabled = true;
    setG("ИИ ищет песню в интернете и определяет жанр…", "");
    try {
      const j = await api("player_genre_guess", { title, artist });
      if (SH !== sh || sh.gTok !== my) return;
      if (!j.genre) setG("Не удалось определить жанр. Выбери его сам.", "no");
      else {
        const label = { web: "Нашёл песню в интернете (MusicBrainz), жанр определил ИИ", ai: "В интернете данных не нашёл, ИИ определил жанр по своим знаниям", tags: "Жанр по тегам из интернета (MusicBrainz)" }[j.source] || "Жанр определён";
        if (sh.genreTouched) setG(`${label}: ${j.genre}. Ты выбрал другой жанр, оставил твой.`, "");
        else {
          sheet.genre.value = j.genre;
          setG(`${label}: ${j.genre}. Проверь, что всё верно.`, "ok");
        }
      }
    } catch (e) {
      if (SH === sh && sh.gTok === my) setG(`Не получилось определить жанр (${e.message}). Выбери его сам.`, "no");
    } finally {
      if (SH === sh) sheet.ai.disabled = false;
    }
  }

  function showSheet(heading, saveLabel) {
    sheet.box.classList.remove("reading");
    sheet.h.textContent = heading;
    sheet.save.textContent = saveLabel;
    sheet.title.value = SH.title;
    sheet.artist.value = SH.artist;
    fillGenreSelect();
    sheet.genre.value = GENRES.includes(SH.genre) ? SH.genre : "";
    setG("", "");
    sheet.paintCover();
    sheet.prog.hidden = true;
    sheet.save.disabled = sheet.cancel.disabled = false;
    sheet.title.disabled = sheet.artist.disabled = sheet.genre.disabled = false;
    sheet.ai.disabled = false;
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
    SH = { mode: "new", file, title: "", artist: "", genre: "", cover: "", coverChanged: true, busy: true, durationMs: 0 };
    sheet.title.value = sheet.artist.value = "";
    sheet.title.disabled = sheet.artist.disabled = sheet.genre.disabled = true;
    sheet.ai.disabled = true;
    sheet.paintCover();
    sheet.h.textContent = "Читаю файл…";
    sheet.save.disabled = true;
    sheet.rFile.textContent = file.name;
    sheet.box.classList.add("reading");
    sheet.bg.hidden = false;
    // подписи меняются по ходу чтения; общее время не меньше ~1,3 с, чтобы анимация не мелькала
    const t0 = Date.now();
    const step = (t) => { if (SH && SH.file === file) { sheet.rStep.style.opacity = 0; setTimeout(() => { sheet.rStep.textContent = t; sheet.rStep.style.opacity = 1; }, 120); } };
    step("Читаю теги…");
    let tags = { title: "", artist: "", cover: null };
    try { tags = await window.ReyId3.read(file); } catch {}
    let cov = "";
    step("Достаю обложку…");
    if (tags.cover) { try { cov = await coverFrom(new Blob([tags.cover.bytes], { type: tags.cover.mime })); } catch {} }
    step("Считаю длительность…");
    const dur = await durationOf(file);
    step("Проверяю, нет ли такой песни…");
    const hash = await sha256(file);
    if (Date.now() - t0 < 1300) await sleep(1300 - (Date.now() - t0));
    if (!SH || SH.file !== file) return; // пока читали, закрыли окно
    if (hash) {
      try { await api("player_dup", { hash, title: tags.title || "", artist: tags.artist || "" }); }
      catch (e) {
        const d = dupOf(e);
        if (d) { if (SH && SH.file === file) { SH.busy = false; showDup(d, true); } return; }
      }
      if (!SH || SH.file !== file) return;
    }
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
    Object.assign(SH, { title, artist, cover: cov, durationMs: dur, hash, busy: false });
    showSheet("Проверь данные трека", "Добавить в библиотеку");
    sheet.fCover.textContent = "";
    found(sheet.fTitle, !!tags.title, "Название найдено в файле. Проверь, что всё верно.", guessed ? "В файле нет названия: подставил из имени файла. Проверь или впиши своё." : "Название не найдено, впиши сам.");
    found(sheet.fArtist, !!tags.artist, "Исполнитель найден в файле. Проверь, что всё верно.", artist ? "В файле нет исполнителя: взял из имени файла. Проверь." : "Исполнитель не найден, впиши сам (можно оставить пустым).");
    found(sheet.fCover, !!cov, "Обложка найдена в файле.", "Обложки в файле нет. Можно выбрать свою картинку (или оставить без неё).");
    guessGenre(); // жанр подсказывает ИИ, пока человек проверяет остальное
  }

  function openEdit(t) {
    SH = { mode: "edit", id: t.id, track: t, title: t.title, artist: t.artist || "", genre: t.genre || "", cover: t.cover || "", coverChanged: false, busy: false, genreTouched: true };
    showSheet("Изменить трек", "Сохранить");
    for (const n of [sheet.fTitle, sheet.fArtist, sheet.fCover]) { n.textContent = ""; n.className = "pl-found"; }
  }

  const readFields = () => {
    SH.title = sheet.title.value.replace(/\s+/g, " ").trim();
    SH.artist = sheet.artist.value.replace(/\s+/g, " ").trim();
    SH.genre = sheet.genre.value;
    return SH.title ? true : (fail(new Error("Укажи название")), false);
  };
  const busy = (on, text) => {
    SH.busy = on;
    sheet.save.disabled = sheet.cancel.disabled = on;
    sheet.title.disabled = sheet.artist.disabled = sheet.genre.disabled = on;
    sheet.ai.disabled = on;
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
      const st = await api("player_up_start", { hash: SH.hash, title: SH.title, artist: SH.artist, genre: SH.genre, cover: SH.cover || "", size: file.size, chunks, durationMs: SH.durationMs });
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
      renderAll();
      closeSheet();
      try { note("#ok", "Трек добавлен в общую библиотеку", 3000); } catch {}
    } catch (e) {
      if (id) api("player_del", { id }).catch(() => {});
      if (SH) { busy(false, "Проверь данные трека"); }
      const d = dupOf(e);
      if (d) return showDup(d, false);
      fail(e);
    }
  }

  async function saveEdit() {
    if (!readFields()) return;
    busy(true);
    sheet.prog.hidden = true;
    try {
      const body = { id: SH.id, title: SH.title, artist: SH.artist, genre: SH.genre };
      if (SH.coverChanged) body.cover = SH.cover || "";
      const d = await api("player_edit", body);
      Object.assign(SH.track, d.track);
      renderAll();
      if (CURKEY === keyOf(SH.track)) fillBar(SH.track);
      closeSheet();
    } catch (e) {
      busy(false);
      const d = dupOf(e);
      if (d) return showDup(d, false);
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
        if (CURKEY === keyOf(t)) {
          audio.pause();
          audio.removeAttribute("src");
          CURKEY = "";
          CUR = -1;
          bar.hidden = true;
        } else {
          const qi = QUEUE.indexOf(t);
          if (qi >= 0) { QUEUE.splice(qi, 1); if (qi < CUR) CUR--; }
        }
        const qj = QUEUE.indexOf(t);
        if (qj >= 0) QUEUE.splice(qj, 1);
        renderAll();
      } catch (e) { fail(e); }
    });
  }

  /* ---------- проигрывание ---------- */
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
          if (CACHE.size <= 8) break;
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
    ui.artist.textContent = t.artist || "Неизвестный исполнитель";
    cover(ui.cv, t.cover);
    bg.style.backgroundImage = t.cover ? `url("${t.cover.replace(/"/g, "%22")}")` : "";
  }

  // заранее грузим два следующих трека (по кругу), по очереди, чтобы переключение не ждало сеть
  let PF = 0;
  async function prefetch(i) {
    const my = ++PF;
    for (let k = 1; k <= 2 && QUEUE.length > k; k++) {
      const nx = QUEUE[(i + k) % QUEUE.length];
      if (!nx || my !== PF) return;
      if (!CACHE.has(nx.id)) { try { await ownUrl(nx); } catch { return; } }
    }
  }

  async function playAt(i, list) {
    if (list) QUEUE = list.slice(); // снимок: поиск и фильтры на главной очередь не меняют
    const t = QUEUE[i];
    if (!t) return;
    const tok = ++PLAYTOK;
    CUR = i;
    CURKEY = keyOf(t);
    // трек уже загружен заранее: запускаем сразу, без пауз и ожидания. Так музыка переключается сама и в фоне,
    // когда приложение свёрнуто или экран выключен (там таймеры и запросы замедляются)
    const hot = CACHE.get(t.id);
    if (hot) {
      audio.src = hot;
      audio.play().catch(() => {});
    }
    fillBar(t);
    ui.range.value = 0;
    ui.cur.textContent = "0:00";
    ui.dur.textContent = fmt(t.durationMs / 1000);
    ui.prev.disabled = QUEUE.length < 2;
    ui.next.disabled = QUEUE.length < 2;
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || "", artwork: t.cover ? [{ src: t.cover, sizes: "160x160" }] : [] });
      } catch {}
    }
    if (hot) {
      ui.artist.textContent = t.artist || "Неизвестный исполнитель";
      paint();
      prefetch(i);
      return;
    }
    audio.pause();
    paint();
    ui.artist.textContent = "Загружаю…";
    try {
      const p = ownUrl(t);
      const e = FETCH.get(t.id);
      if (e) e.cb = (n, c) => { if (tok === PLAYTOK) ui.artist.textContent = `Загружаю… ${n}/${c}`; };
      const url = await p;
      if (tok !== PLAYTOK) return;
      audio.src = url;
      audio.play().catch(() => {}); // автозапуск мог быть заблокирован: тогда человек нажмёт ещё раз
      ui.artist.textContent = t.artist || "Неизвестный исполнитель";
      prefetch(i); // следующие треки догружаем заранее
    } catch (e) {
      if (tok === PLAYTOK) ui.artist.textContent = "Не загрузилось, нажми ещё раз";
      fail(e);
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
    if (!audio.src) return playAt(CUR);
    audio.paused ? audio.play().catch(() => {}) : audio.pause();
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
