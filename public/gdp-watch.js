/* gdp-watch.js · CONTENT-02 (2026-12-06, Hark)
   1) The Watch tab for lessons that have `watch: true` and no YouTube video: a SILENT animated lesson with captions,
      built from the lesson's own steps (no TTS, no narration, no YouTube). Motion follows video/render_video.py:
      mango band wipe between scenes, chapter label underline wipe, bullets slide up + fade on their cue,
      diagrams reveal group by group (lines draw along their length, the current group glows mango),
      the Job Cue Card rows slide in. A clock drives everything, so pause / resume / chapter jumps are exact.
   2) Reading-view extras for every lesson: the "Shop forms for this lesson" block (GDPForms, gdp-forms.js),
      the printable Job Cue Card section, and the same diagram reveal when a figure scrolls into view.
   prefers-reduced-motion: no reveal, no wipe, no autoplay; everything shows at once.
   Used by public/index.html (lesson renderer hooks: tab visibility, renderWatch, clearWatch, renderRead, slide set()).
   Styles: gdp-content.css. API: window.GDPWatch = { has, mount, stop, enhanceRead, revealIn }. */
(function () {
  "use strict";
  var reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var I = {
    play: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>',
    pause: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
    prev: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    replay: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/></svg>'
  };

  function has(les) { return !!(les && les.watch && les.steps && les.steps.length); }

  /* ---------------------------------------------------------------- scenes + timing */
  function sentences(t) { return (String(t || "").match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || []).map(function (s) { return s.trim(); }).filter(Boolean); }
  function capDur(s) { return clamp(s.split(/\s+/).length * 0.40, 2.6, 7.5); }
  function build(les) {
    var sc = [];
    sc.push({ k: "title", label: "Intro", caps: [les.title + ".", les.summary || ""].filter(Boolean).slice(0, 2) });
    les.steps.forEach(function (s, i) { sc.push({ k: "step", i: i, label: s.h, caps: sentences((s.slide && s.slide.notes) || (s.body || [])[0]) }); });
    if (les.cue && les.cue.rows) sc.push({ k: "cue", label: "Job Cue Card", caps: ["Your Job Cue Card: what you see, what to check, the likely cause to verify, and the next step.", "A pattern alone does not prove a failed part. Verify with the OEM procedure and specification."] });
    sc.push({ k: "end", label: "Quiz yourself", caps: ["That's the lesson. Take the quiz, then print the cue card for the bay."] });
    var t0 = 0;
    sc.forEach(function (s) {
      var d = 0.9; s.cap = s.caps.map(function (c) { var o = { t: d, text: c }; d += capDur(c); return o; });
      s.dur = Math.max(s.k === "title" ? 6 : s.k === "end" ? 5 : 8, d + 0.8); s.t0 = t0; t0 += s.dur;
    });
    return { scenes: sc, total: t0 };
  }

  function sceneHTML(les, s) {
    if (s.k === "title") {
      return '<div class="gw-title"><p class="gw-kicker">' + esc(les.id) + ' · ' + esc(les.track || "") + '</p><h2 class="gw-h gw-in">' + esc(les.title) + '</h2>' +
        '<p class="gw-sum gw-in">' + esc(les.summary || "") + '</p><p class="gw-note gw-in">Silent animated lesson · captions on · ' + les.steps.length + ' steps</p></div>';
    }
    if (s.k === "step") {
      var st = les.steps[s.i], b = (st.slide && st.slide.bullets && st.slide.bullets.length) ? st.slide.bullets : (st.body || []).slice(0, 1);
      return '<div class="gw-step' + (st.diagram ? ' has-fig' : '') + '"><div class="gw-copy"><p class="gw-chap"><span>Step ' + pad(s.i + 1) + '</span><i></i></p><h2 class="gw-h">' + esc(st.h) + '</h2><ul class="gw-bul">' +
        b.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join("") + '</ul></div>' +
        (st.diagram && st.diagram.svg ? '<figure class="gw-fig"><div class="gw-diag gw-anim" role="img" aria-label="' + esc(st.diagram.caption || st.h) + '">' + st.diagram.svg + '</div><figcaption>' + esc(st.diagram.caption || "") + '</figcaption></figure>' : '') + '</div>';
    }
    if (s.k === "cue") {
      var c = les.cue;
      return '<div class="gw-cue"><p class="gw-chap"><span>Job Cue Card · ' + esc(c.title) + '</span><i></i></p><div class="gw-cue__t" role="table" aria-label="' + esc("Job Cue Card: " + c.title) + '">' +
        '<div class="gw-cue__r gw-cue__hd" role="row">' + c.cols.map(function (h) { return '<span role="columnheader">' + esc(h) + '</span>'; }).join("") + '</div>' +
        c.rows.map(function (r) { return '<div class="gw-cue__r" role="row">' + r.map(function (x) { return '<span role="cell">' + esc(x) + '</span>'; }).join("") + '</div>'; }).join("") + '</div></div>';
    }
    return '<div class="gw-end"><p class="gw-kicker">' + esc(les.id) + '</p><h2 class="gw-h gw-in">Quiz yourself</h2><p class="gw-sum gw-in">' + (les.quiz ? les.quiz.length : 0) + ' questions, one at a time, with the answer explained. Then print the Job Cue Card for the bay.</p>' +
      '<div class="gw-endctas gw-in"><button class="x-btn x-btn--primary" type="button" data-take-quiz>Take the quiz</button>' +
      (cueFile(les.id) ? '<a class="x-btn x-btn--outline gw-dark-btn" href="worksheets/cue-cards/' + cueFile(les.id) + '.pdf" download>Cue card PDF</a>' : '') + '</div></div>';
  }
  function cueFile(id) { var F = window.GDPForms, c = F && F.CUES.filter(function (x) { return x.id === id; })[0]; return c ? c.f : ""; }

  /* ---------------------------------------------------------------- player */
  var P = null; /* the one mounted player */
  function stop() { if (P) { P.playing = false; if (P.raf) cancelAnimationFrame(P.raf); P.raf = 0; P = null; } }

  function mount(root, les, id, opts) {
    stop(); opts = opts || {};
    var plan = build(les), S = plan.scenes;
    var p = P = { root: root, les: les, id: id, plan: plan, i: -1, t: 0, playing: false, raf: 0, last: 0, cc: true, done: false, opts: opts };
    root.innerHTML = '<div class="gw">' +
      '<div class="gw-main"><div class="gw-stage x-dark" aria-roledescription="animated lesson" aria-label="' + esc("Animated lesson: " + les.title) + '"><div class="gw-wipe" aria-hidden="true"></div><div class="gw-scene"></div>' +
      '<p class="gw-cap" aria-live="polite"></p></div>' +
      '<div class="gw-bar"><button type="button" class="gw-b gw-play" data-gw="play" aria-label="Play">' + I.play + '</button>' +
      '<button type="button" class="gw-b" data-gw="prev" aria-label="Previous scene">' + I.prev + '</button>' +
      '<button type="button" class="gw-b" data-gw="next" aria-label="Next scene">' + I.next + '</button>' +
      '<div class="gw-prog" role="progressbar" aria-label="Lesson progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i>' +
      S.map(function (s) { return '<b style="left:' + (s.t0 / plan.total * 100).toFixed(2) + '%"></b>'; }).join("") + '</div>' +
      '<span class="gw-time x-mono" aria-hidden="true"></span>' +
      '<button type="button" class="gw-b gw-ccbtn" data-gw="cc" aria-pressed="true" aria-label="Captions">CC</button></div></div>' +
      '<div class="x-w__ch gw-ch"><p class="x-label">Chapters · silent, captioned</p><ol>' + S.map(function (s, k) {
        return '<li><button type="button" data-gw-ch="' + k + '"><span class="x-mono">' + clock(s.t0) + '</span><span>' + esc(s.label) + '</span></button></li>';
      }).join("") + '</ol></div></div>';
    p.stage = root.querySelector(".gw-stage"); p.scene = root.querySelector(".gw-scene"); p.capEl = root.querySelector(".gw-cap");
    p.bar = root.querySelector(".gw-prog i"); p.prog = root.querySelector(".gw-prog"); p.time = root.querySelector(".gw-time"); p.wipe = root.querySelector(".gw-wipe");
    root.querySelector(".gw").addEventListener("click", function (e) {
      if (P !== p) return;
      var b = e.target.closest("[data-gw],[data-gw-ch]"); if (!b) return;
      var a = b.getAttribute("data-gw");
      if (b.hasAttribute("data-gw-ch")) { go(p, +b.getAttribute("data-gw-ch"), true); if (!reduced) play(p); }
      else if (a === "play") { if (p.playing) pause(p); else { if (p.done) { p.done = false; go(p, 0, true); } play(p); } }
      else if (a === "prev") go(p, Math.max(0, (p.t - S[p.i].t0 > 1.5) ? p.i : p.i - 1), true);
      else if (a === "next") go(p, Math.min(S.length - 1, p.i + 1), true);
      else if (a === "cc") { p.cc = !p.cc; b.setAttribute("aria-pressed", p.cc); p.capEl.hidden = !p.cc; }
    });
    p.prog.addEventListener("click", function (e) {
      if (P !== p) return;
      var r = p.prog.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 0.999) * plan.total, k = 0;
      S.forEach(function (s, j) { if (x >= s.t0) k = j; });
      go(p, k, true); p.t = x; frame(p, true);
    });
    go(p, 0, true);
    return p;
  }
  function clock(t) { t = Math.round(t); return Math.floor(t / 60) + ":" + pad(t % 60); }
  function play(p) {
    if (p.playing) return; p.playing = true; p.last = 0; btn(p);
    var loop = function (ts) {
      if (P !== p || !p.playing) return;
      if (!document.contains(p.root.querySelector(".gw"))) { stop(); return; }
      if (p.last) p.t += Math.min(0.1, (ts - p.last) / 1000);
      p.last = ts; frame(p); p.raf = requestAnimationFrame(loop);
    };
    p.raf = requestAnimationFrame(loop);
  }
  function pause(p) { p.playing = false; if (p.raf) cancelAnimationFrame(p.raf); p.raf = 0; btn(p); }
  function btn(p) { var b = p.root.querySelector(".gw-play"); if (!b) return; b.innerHTML = p.playing ? I.pause : (p.done ? I.replay : I.play); b.setAttribute("aria-label", p.playing ? "Pause" : p.done ? "Replay" : "Play"); }
  function go(p, k, jump) {
    var S = p.plan.scenes, s = S[k];
    if (jump) p.t = s.t0;
    if (k !== p.i) {
      p.i = k;
      p.scene.innerHTML = sceneHTML(p.les, s);
      p.scene.setAttribute("data-k", s.k);
      p.stage.setAttribute("aria-label", "Scene " + (k + 1) + " of " + S.length + ": " + s.label);
      if (!reduced) { p.wipe.classList.remove("is-go"); void p.wipe.offsetWidth; p.wipe.classList.add("is-go"); }
      [].forEach.call(p.root.querySelectorAll("[data-gw-ch]"), function (b) { var on = +b.getAttribute("data-gw-ch") === k; b.classList.toggle("is-cur", on); if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
      if (reduced) [].forEach.call(p.scene.querySelectorAll("[data-r], .gw-bul li, .gw-cue__r, .gw-in, .gw-chap"), function (el) { el.classList.add("on"); });
      fit(p);
    }
    frame(p, true);
  }
  /* shrink the scene's type (--k) until it fits the fixed 16:9 stage; on phones the stage grows instead */
  function fit(p) {
    var sc = p.scene, k = 1; sc.style.setProperty("--k", "1");
    if (getComputedStyle(p.stage).aspectRatio === "auto") return;
    while (k > 0.62 && sc.scrollHeight > sc.clientHeight + 2) { k -= 0.06; sc.style.setProperty("--k", k.toFixed(2)); }
  }
  /* set every element's state from the clock (idempotent, so pause / seek just work) */
  function frame(p, force) {
    var S = p.plan.scenes, s = S[p.i];
    if (p.t >= s.t0 + s.dur) {
      if (p.i < S.length - 1) { go(p, p.i + 1); s = S[p.i]; }
      else { p.t = s.t0 + s.dur; if (!p.done) { p.done = true; pause(p); if (p.opts.done) try { p.opts.done(); } catch (e) {} } }
    }
    var lt = p.t - s.t0, all = reduced;
    var on = function (el, at) { var v = all || lt >= at; if (el.classList.contains("on") !== v) el.classList.toggle("on", v); };
    var chap = p.scene.querySelector(".gw-chap"); if (chap) on(chap, 0.35);
    [].forEach.call(p.scene.querySelectorAll(".gw-in"), function (el, j) { on(el, 0.4 + j * 0.5); });
    var bl = p.scene.querySelectorAll(".gw-bul li"), n = bl.length, span = s.dur * 0.62;
    [].forEach.call(bl, function (el, j) { on(el, 0.9 + (n > 1 ? j * span / (n - 1) : 0)); });
    var grp = groups(p.scene), m = grp.length, gs = s.dur * 0.70, cur = -1;
    grp.forEach(function (el, j) { var at = 0.7 + (m > 1 ? j * gs / (m - 1) : 0); on(el, at); if (lt >= at) cur = j; });
    grp.forEach(function (el, j) { var c = !all && j === cur && lt - (0.7 + (m > 1 ? j * gs / (m - 1) : 0)) < 1.6; if (el.classList.contains("is-cur") !== c) el.classList.toggle("is-cur", c); });
    [].forEach.call(p.scene.querySelectorAll(".gw-cue__r:not(.gw-cue__hd)"), function (el, j) { on(el, 1 + j * 0.9); });
    var hd = p.scene.querySelector(".gw-cue__hd"); if (hd) on(hd, 0.5);
    /* captions */
    var c = ""; s.cap.forEach(function (x) { if (lt >= x.t) c = x.text; });
    if (all) c = s.cap.map(function (x) { return x.text; }).join(" ");
    if (p.capEl.textContent !== c) p.capEl.textContent = c;
    var pct = clamp(p.t / p.plan.total * 100, 0, 100);
    p.bar.style.width = pct.toFixed(2) + "%"; p.prog.setAttribute("aria-valuenow", Math.round(pct));
    p.time.textContent = clock(p.t) + " / " + clock(p.plan.total);
  }
  function groups(root) {
    return [].slice.call(root.querySelectorAll("[data-r]")).sort(function (a, b) { return (+a.getAttribute("data-r")) - (+b.getAttribute("data-r")); });
  }

  /* ---------------------------------------------------------------- reveal (reading view + slides) */
  var io = null;
  function revealNow(svgHost) {
    var gs = groups(svgHost); if (!gs.length) return;
    svgHost.classList.add("gw-anim");
    gs.forEach(function (el) { el.classList.remove("on"); });
    gs.forEach(function (el, j) { setTimeout(function () { el.classList.add("on", "is-cur"); setTimeout(function () { el.classList.remove("is-cur"); }, 900); }, 250 + j * 420); });
  }
  function revealIn(root) {
    if (reduced || !root) return;
    [].forEach.call(root.querySelectorAll(".x-diag"), function (d) { if (d.querySelector("[data-r]")) revealNow(d); });
  }
  function armRead(root) {
    if (reduced || !("IntersectionObserver" in window)) return;
    if (io) io.disconnect();
    io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { io.unobserve(x.target); revealNow(x.target); } }); }, { rootMargin: "0px 0px -15% 0px" });
    [].forEach.call(root.querySelectorAll(".x-diag"), function (d) {
      if (!d.querySelector("[data-r]")) return;
      d.classList.add("gw-anim"); /* hidden until it scrolls into view */
      io.observe(d);
    });
  }

  /* ---------------------------------------------------------------- reading view extras */
  function cueHTML(les) {
    var c = les.cue, f = cueFile(les.id);
    return '<section class="x-lr-sec gw-cuecard" id="ls-cue" aria-labelledby="ls-cue-h"><p class="x-label">Job Cue Card · print it for the bay</p><h2 id="ls-cue-h">' + esc(c.title) + '</h2>' +
      '<div class="gw-cc-wrap"><table class="gw-cc"><caption class="x-mono">' + esc(les.id) + ' · What you see → what to check → why</caption><thead><tr>' + c.cols.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join("") + '</tr></thead><tbody>' +
      c.rows.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th>' + r.slice(1).map(function (x) { return '<td>' + esc(x) + '</td>'; }).join("") + '</tr>'; }).join("") + '</tbody></table></div>' +
      '<p class="gw-cc-note">' + esc(c.note || "") + '</p>' +
      '<div class="x-ctas gw-cc-ctas"><button class="x-btn x-btn--outline" type="button" data-gw-print>Print cue card</button>' +
      (f ? '<a class="x-btn x-btn--outline" href="worksheets/cue-cards/' + f + '.pdf" download>Cue card PDF (A4)</a>' : '') + '</div></section>';
  }
  function enhanceRead(read, les, id) {
    if (!read || !les) return;
    var anchor = read.querySelector("#ls-safety") || read.querySelector("#ls-gloss") || read.querySelector("#ls-check");
    var lab = read.querySelector("#ls-lab"), at = lab ? lab.nextSibling : anchor;
    var html = "";
    if (les.cue && les.cue.rows) html += cueHTML(les);
    if (window.GDPForms) html += window.GDPForms.block(id, "");
    if (html) {
      var tmp = document.createElement("div"); tmp.innerHTML = html;
      while (tmp.firstChild) { if (at) read.insertBefore(tmp.firstChild, at); else read.appendChild(tmp.firstChild); }
    }
    armRead(read);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-gw-print]"); if (!b) return;
    document.body.classList.add("gw-printing");
    var off = function () { document.body.classList.remove("gw-printing"); window.removeEventListener("afterprint", off); };
    window.addEventListener("afterprint", off);
    try { window.print(); } catch (x) {}
    setTimeout(off, 1500);
  });

  window.GDPWatch = { has: has, mount: mount, stop: stop, enhanceRead: enhanceRead, revealIn: revealIn, _build: build };
})();
