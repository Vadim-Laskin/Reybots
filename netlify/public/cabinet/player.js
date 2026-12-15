/* Плеер (пока только для админа): чарт России, поиск, жанры. Стеклянный интерфейс.
   Источник: бесплатный API Apple без ключа, поэтому играют 30-секундные фрагменты.
   Использует функции страницы кабинета: $, el, api, show, fail. */
(function () {
  "use strict";
  const css = `
#player{position:relative;padding-bottom:150px}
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
.pl-bar{position:fixed;left:12px;right:12px;bottom:calc(var(--bot) + 12px);z-index:60;border-radius:24px;padding:12px 14px 10px;max-width:560px;margin:0 auto}
.pl-top{display:flex;align-items:center;gap:12px}
.pl-top .pl-cv{width:56px;height:56px}
.pl-ctl{display:flex;align-items:center;gap:4px;flex:none}
.pl-ctl button{width:44px;height:44px;border:0;border-radius:50%;background:none;color:var(--text);display:flex;align-items:center;justify-content:center}
.pl-ctl button svg{width:24px;height:24px}
.pl-ctl .pp{background:var(--accent);color:#fff}
.pl-ctl .pp:disabled,.pl-ctl button:disabled{opacity:.4}
.pl-seek{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.pl-seek input{flex:1;min-width:0;accent-color:var(--accent);height:18px}
.pl-empty{text-align:center;color:var(--muted);padding:30px 10px}
.pl-note{font-size:12px;color:var(--muted);margin:0 2px 12px;line-height:1.4}`;
  document.head.append(el("style", null, css));

  const SVG = {
    play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor" stroke="none"/>',
    prev: '<path d="M6 5v14" /><path d="M20 5.5v13L9 12z" fill="currentColor"/>',
    next: '<path d="M18 5v14" /><path d="M4 5.5v13L15 12z" fill="currentColor"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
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

  let built = false, LIST = [], CUR = -1, GENRES = [], MODE = "chart", REQ = 0;
  let audio, root, listBox, chipsBox, qInput, bg, bar, ui = {};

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

    const crumbs = el("div", "crumbs", "Админ-панель › Контент › Плеер");
    const h = el("h1", null, "Плеер");
    const hi = el("div", "hi", "Популярная русская музыка");
    const note = el("div", "pl-note", "Бесплатный источник без ключа: играют 30-секундные фрагменты. Для полных треков нужен другой источник.");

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
      if (q) load("search", { q }, "search");
    };

    chipsBox = el("div", "pl-chips");
    listBox = el("div", "pl-list");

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

    root.append(bg, back, crumbs, h, hi, note, form, chipsBox, listBox, bar);
    document.body.append(root);

    ui.range.oninput = () => {
      if (audio.duration) audio.currentTime = (ui.range.value / 1000) * audio.duration;
    };
    audio.addEventListener("timeupdate", () => {
      ui.cur.textContent = fmt(audio.currentTime);
      if (audio.duration && document.activeElement !== ui.range) ui.range.value = Math.round((audio.currentTime / audio.duration) * 1000);
    });
    audio.addEventListener("loadedmetadata", () => (ui.dur.textContent = fmt(audio.duration)));
    audio.addEventListener("play", paint);
    audio.addEventListener("pause", paint);
    audio.addEventListener("ended", () => step(1, true));
    audio.addEventListener("error", () => {
      if (CUR < 0) return;
      fail(new Error("Не получилось воспроизвести трек. Пробую следующий"));
      step(1, true);
    });
  }

  function paint() {
    const playing = !audio.paused && !audio.ended;
    ui.pp.innerHTML = icon(playing ? "pause" : "play");
    ui.pp.setAttribute("aria-label", playing ? "Пауза" : "Играть");
    listBox.querySelectorAll(".pl-row").forEach((r, i) => {
      r.classList.toggle("on", i === CUR);
      r.classList.toggle("go", i === CUR && playing);
    });
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  }

  function renderList() {
    listBox.replaceChildren();
    if (!LIST.length) {
      listBox.append(el("div", "pl-empty", "Ничего не найдено"));
      return;
    }
    LIST.forEach((t, i) => {
      const r = el("button", "pl-row pl-glass");
      r.type = "button";
      const n = el("span", "pl-n", String(i + 1));
      const cv = el("div", "pl-cv");
      cover(cv, t.cover);
      const tx = el("div", "pl-tx");
      tx.append(el("b", null, t.title), el("small", null, t.artist));
      const eq = el("span", "pl-eq");
      eq.append(el("i"), el("i"), el("i"));
      r.append(n, cv, tx, eq);
      r.onclick = () => (i === CUR ? toggle() : playAt(i));
      listBox.append(r);
    });
    paint();
  }

  function playAt(i) {
    const t = LIST[i];
    if (!t) return;
    CUR = i;
    audio.src = t.url;
    audio.play().catch(() => {}); // автозапуск мог быть заблокирован: тогда человек нажмёт ещё раз
    bar.hidden = false;
    ui.title.textContent = t.title;
    ui.artist.textContent = t.artist;
    cover(ui.cv, t.cover);
    bg.style.backgroundImage = t.cover ? `url("${t.cover.replace(/"/g, "%22")}")` : "";
    ui.range.value = 0;
    ui.cur.textContent = "0:00";
    ui.dur.textContent = fmt(t.durationMs / 1000);
    ui.prev.disabled = LIST.length < 2;
    ui.next.disabled = LIST.length < 2;
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: t.cover ? [{ src: t.cover, sizes: "400x400" }] : [] });
      } catch {}
    }
    paint();
  }

  function step(d, auto) {
    if (!LIST.length) return;
    let n = CUR + d;
    if (n >= LIST.length) {
      if (auto && LIST.length === 1) return;
      n = 0;
    }
    if (n < 0) n = LIST.length - 1;
    playAt(n);
  }

  function toggle() {
    if (CUR < 0) return LIST.length && playAt(0);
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
      // трек, который играет сейчас, остаётся в очереди, пока человек не выберет другой
      const playingUrl = CUR >= 0 ? audio.src : "";
      LIST = j.tracks || [];
      CUR = playingUrl ? LIST.findIndex((t) => t.url === playingUrl) : -1;
      renderList();
      if (mode !== "search") chipsBox.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === chip));
    } catch (e) {
      if (my !== REQ) return;
      listBox.replaceChildren(el("div", "pl-empty", e.message || "Не получилось загрузить"));
      fail(e);
    }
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

  function open() {
    build();
    show("player");
    if (!LIST.length) load("player_chart", {}, "chart", chipsBox.firstChild);
  }

  window.ReyPlayer = { open };
})();
