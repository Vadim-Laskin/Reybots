/* Пасхалка гирлянды: куранты бьют двенадцать раз, потом салют, Мурзик и предсказание на новый год. */
(function () {
  "use strict";
  var WISHES = [
    "кто-то сменит отношение к учёбе и начнёт получать хорошие оценки",
    "будет много групповых проектов, где один делает всё, а остальные наблюдают",
    "кто-то случайно ответит правильно и станет любимчиком преподавателя",
    "перед сессией вся группа резко вспомнит, что вообще-то нужно учиться",
    "кто-то получит оценку выше, чем ожидал",
    "будет много разговоров о практике и будущей профессии",
    "один преподаватель окажется намного добрее, чем казался в начале года",
    "кто-то будет регулярно опаздывать, но всё равно успевать на самое важное",
    "наша группа станет намного сплочённее и сама это заметит",
    "случится самое главное: большинство сдаст всё, что казалось невозможным в начале года",
  ];

  // удар колокола без звуковых файлов: несколько затухающих тонов
  function bell(ctx, when) {
    [[220, .5], [440, .25], [523, .18], [880, .1], [1318, .05]].forEach(function (t) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = t[0];
      g.gain.setValueAtTime(.0001, when);
      g.gain.exponentialRampToValueAtTime(t[1] * .5, when + .02);
      g.gain.exponentialRampToValueAtTime(.0001, when + 1.6);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(when);
      o.stop(when + 1.7);
    });
  }

  window.NewYearEgg = function (ctx) {
    if (document.getElementById("egg")) return;
    var now = new Date(Date.now() + 7 * 3600e3); // время Новосибирска
    var before = now.getUTCMonth() === 11, year = now.getUTCFullYear() + (before ? 1 : 0);
    var days = before ? Math.ceil((Date.UTC(year, 0, 1) - now.getTime()) / 864e5) : 0;
    var calm = false;
    try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

    var css = document.createElement("style");
    css.textContent =
      "#egg{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;color:#fff;background:radial-gradient(circle at 50% 35%,#1b2766,#060a24 75%);animation:egg-in .5s ease both;font-family:system-ui,sans-serif;cursor:pointer}" +
      "#egg.out{opacity:0;transition:opacity .35s}" +
      "#egg canvas{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}" +
      "#egg>*:not(canvas){position:relative}" +
      "#egg svg{width:210px;height:210px;filter:drop-shadow(0 0 24px rgba(255,205,80,.55))}" +
      "#egg .n{font-size:54px;font-weight:800;color:#ffd34d;min-height:64px}#egg .n.hit{animation:egg-hit .5s ease-out}" +
      "#egg.done svg,#egg.done .n{display:none}" +
      "#egg .end{display:none;flex-direction:column;align-items:center;gap:12px}#egg.done .end{display:flex}" +
      "#egg img{width:190px;height:190px;animation:egg-jump .9s cubic-bezier(.25,1.6,.5,1) both}" +
      "#egg h2{margin:0;font-size:27px;color:#ffd34d;text-shadow:0 0 18px rgba(255,180,40,.7)}" +
      "#egg p{margin:0;max-width:300px;line-height:1.45}#egg small{color:#aeb8e8;font-size:13px}" +
      "@keyframes egg-in{from{opacity:0}}@keyframes egg-hit{from{transform:scale(1.7);opacity:.3}}@keyframes egg-jump{from{transform:translateY(240px) scale(.5);opacity:0}}";
    document.head.appendChild(css);

    var marks = "";
    for (var i = 0; i < 12; i++) marks += '<rect x="97" y="14" width="6" height="' + (i % 3 ? 10 : 18) + '" rx="3" fill="#ffd34d" transform="rotate(' + i * 30 + ' 100 100)"/>';
    var box = document.createElement("div");
    box.id = "egg";
    box.setAttribute("role", "dialog");
    box.innerHTML = "<canvas></canvas>" +
      '<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="94" fill="#10163d" stroke="#f5cf6b" stroke-width="7"/>' + marks +
      '<line class="h" x1="100" y1="100" x2="100" y2="54" stroke="#fff" stroke-width="8" stroke-linecap="round" transform="rotate(-30 100 100)"/>' +
      '<line class="m" x1="100" y1="100" x2="100" y2="34" stroke="#fff" stroke-width="5" stroke-linecap="round" transform="rotate(-72 100 100)"/>' +
      '<circle cx="100" cy="100" r="8" fill="#e8334a"/></svg>' +
      '<div class="n"></div><div class="end"><img src="/cabinet/cat/calm-xmas.webp" alt="Мурзик в колпаке">' +
      "<h2></h2><p></p><small></small><small>Нажми, чтобы закрыть</small></div>";
    document.body.appendChild(box);
    box.querySelector("h2").textContent = (before ? "С наступающим " : "С Новым ") + year + (before ? "!" : " годом!");
    box.querySelector("p").textContent = "Предсказание от Мурзика: в " + year + " году " + WISHES[Math.floor(Math.random() * WISHES.length)] + ".";
    box.querySelector("small").textContent = days ? "До Нового года дней: " + days : "Мур!";

    var timers = [], raf = 0, hour = box.querySelector(".h"), min = box.querySelector(".m"), num = box.querySelector(".n");
    function later(ms, fn) { timers.push(setTimeout(fn, ms)); }

    // стрелки доезжают до двенадцати, затем удары
    var t0 = performance.now();
    (function hands(t) {
      var k = Math.min(1, Math.max(0, ((t || t0) - t0) / 1200)), e = 1 - Math.pow(1 - k, 3);
      hour.setAttribute("transform", "rotate(" + -30 * (1 - e) + " 100 100)");
      min.setAttribute("transform", "rotate(" + -72 * (1 - e) + " 100 100)");
      if (k < 1) raf = requestAnimationFrame(hands);
    })();
    for (var s = 1; s <= 12; s++) (function (n) {
      try { if (ctx) bell(ctx, ctx.currentTime + 1.3 + (n - 1) * .65); } catch (e) {}
      later(1300 + (n - 1) * 650, function () {
        num.textContent = n;
        num.classList.remove("hit");
        void num.offsetWidth;
        num.classList.add("hit");
        try { Telegram.WebApp.HapticFeedback.impactOccurred("medium"); } catch (e) {}
      });
    })(s);

    function fireworks() {
      var cv = box.querySelector("canvas"), g = cv.getContext("2d"), W = box.clientWidth, H = box.clientHeight;
      cv.width = W; cv.height = H;
      var parts = [], last = performance.now(), next = 0;
      (function step(t) {
        raf = requestAnimationFrame(step);
        t = t || last;
        var dt = Math.min(.05, (t - last) / 1000);
        last = t;
        if (t > next) {
          next = t + 450;
          var x = W * (.15 + Math.random() * .7), y = H * (.1 + Math.random() * .35), hue = Math.random() * 360;
          for (var i = 0; i < 46; i++) {
            var a = i / 46 * 6.283, v = 60 + Math.random() * 110;
            parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, h: hue });
          }
        }
        g.clearRect(0, 0, W, H);
        parts = parts.filter(function (p) { return p.l > 0; });
        parts.forEach(function (p) {
          p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 70 * dt; p.l -= dt * .8;
          g.globalAlpha = Math.max(0, p.l);
          g.fillStyle = "hsl(" + p.h + ",95%,65%)";
          g.beginPath(); g.arc(p.x, p.y, 2.4, 0, 6.3); g.fill();
        });
        g.globalAlpha = 1;
      })();
    }
    later(1300 + 12 * 650, function () {
      box.classList.add("done");
      cancelAnimationFrame(raf);
      if (!calm) fireworks();
    });

    var born = Date.now();
    box.onclick = function () {
      if (Date.now() - born < 1500) return; // лишние быстрые нажатия по гирлянде не закрывают
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      box.classList.add("out");
      try { if (ctx) ctx.close(); } catch (e) {}
      setTimeout(function () { box.remove(); css.remove(); }, 380);
    };
  };
})();
