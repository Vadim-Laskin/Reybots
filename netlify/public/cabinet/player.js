/* Плеер (пока только для админа): чарт России, поиск, жанры. Стеклянный интерфейс.
   Полные песни играет встроенный плеер YouTube (нужен YOUTUBE_API_KEY на сервере).
   Без ключа или при исчерпанной квоте сервер отдаёт бесплатные 30-секундные фрагменты (аудио-тег).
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
.pl-vid{position:relative;aspect-ratio:16/9;border-radius:20px;overflow:hidden;margin-bottom:12px;background:#000;padding:0}
.pl-vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.pl-acts{display:flex;gap:8px;flex-wrap:wrap;margin:-4px 0 12px}
.pl-acts button{border-radius:16px;padding:10px 14px;color:var(--text);font:inherit;font-size:14px;font-weight:600}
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

  let built = false, LIST = [], CUR = -1, GENRES = [], MODE = "chart", REQ = 0, FULL = false;
  let audio, root, listBox, chipsBox, qInput, bg, bar, noteBox, vidBox, actBox, ui = {}, STUCK = 0;
  // YouTube: плеер создаётся при первой песне, пока играет другое — на паузе
  let lastWarn = "", YT = null, YTREADY = null, YTSTATE = -1, TICK = 0, ENGINE = "";
  const keyOf = (t) => (t ? t.yt || t.url : "");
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
            onError: () => { fail(new Error("Это видео нельзя воспроизвести здесь. Пробую следующее")); step(1, true); },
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

    const crumbs = el("div", "crumbs", "Админ-панель › Контент › Плеер");
    const h = el("h1", null, "Плеер");
    const hi = el("div", "hi", "Популярная русская музыка");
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

    root.append(bg, back, crumbs, h, hi, vidBox, noteBox, actBox, form, chipsBox, listBox, bar);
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
    audio.addEventListener("error", () => {
      if (CUR < 0 || ENGINE !== "audio") return;
      fail(new Error("Не получилось воспроизвести трек. Пробую следующий"));
      step(1, true);
    });
  }

  function paint() {
    const playing = isPlaying();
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
        vidBox.hidden = true;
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

  async function playAt(i) {
    const t = LIST[i];
    if (!t) return;
    clearStuck();
    CUR = i;
    CURKEY = keyOf(t);
    const wasYt = ENGINE === "yt";
    ENGINE = t.yt ? "yt" : "audio";
    if (t.yt) {
      audio.pause();
      vidBox.hidden = false;
      try {
        await loadYT();
        if (CURKEY !== t.yt) return; // пока грузился плеер, выбрали другое
        ytCall("loadVideoById", t.yt);
        STUCK = setTimeout(() => { if (CURKEY === t.yt && ENGINE === "yt" && YTSTATE !== 1 && YTSTATE !== 3) showStuck(t); }, 8000);
      } catch (e) { fail(e); }
    } else {
      if (wasYt) ytCall("pauseVideo");
      vidBox.hidden = true;
      audio.src = t.url;
      audio.play().catch(() => {}); // автозапуск мог быть заблокирован: тогда человек нажмёт ещё раз
    }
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
        if (ENGINE === "audio") navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: t.cover ? [{ src: t.cover, sizes: "400x400" }] : [] });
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
    if (ENGINE === "yt") return isPlaying() ? ytCall("pauseVideo") : ytCall("playVideo");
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
      LIST = j.tracks || [];
      CUR = CURKEY ? LIST.findIndex((t) => keyOf(t) === CURKEY) : -1;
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

  function open() {
    build();
    show("player");
    if (!LIST.length) load("player_chart", {}, "chart", chipsBox.firstChild);
  }

  window.ReyPlayer = { open };
})();
