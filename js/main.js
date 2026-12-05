// Portfolio "agentic build": an agent writes the page section by section (spans), and the
// trace panel logs each span the way the text-to-SQL project logs its pipeline steps.
// Plain JS, no dependencies. Content is real HTML from the start; the agent only reveals it.
(() => {
  "use strict";

  const root = document.documentElement;
  const DICT = window.I18N;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const steps = [...document.querySelectorAll("[data-step]")];

  // ---------------------------------------------------------------- i18n
  const PT = {};
  const PT_ARIA = {};
  document.querySelectorAll("[data-i18n]").forEach((el) => { PT[el.dataset.i18n] = el.innerHTML; });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => { PT_ARIA[el.dataset.i18nAria] = el.getAttribute("aria-label"); });

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  const session = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* private mode */ } },
  };

  const urlLang = new URLSearchParams(location.search).get("lang");
  let lang = ["pt", "en"].includes(urlLang) ? urlLang : store.get("lang") === "en" ? "en" : "pt";
  const ui = () => DICT.ui[lang];

  function applyLang(next, animate) {
    lang = next;
    store.set("lang", lang);
    root.lang = lang === "pt" ? "pt-BR" : "en";
    document.title = ui().title;
    document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      const html = lang === "pt" ? PT[key] : DICT.en[key] ?? PT[key];
      if (el.innerHTML === html) return;
      el.innerHTML = html;
      // Already-built text is "rewritten" by the agent; unbuilt text stays a wireframe.
      const host = el.closest("[data-b]");
      if (animate && !reduceMotion && (!host || host.classList.contains("on"))) scramble(el, 320);
    });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      const key = el.dataset.i18nAria;
      el.setAttribute("aria-label", lang === "pt" ? PT_ARIA[key] : DICT.en[key] ?? PT_ARIA[key]);
    });
    renderStatus();
  }

  // ---------------------------------------------------------------- text scramble
  // Every text node under `el` turns into a dotted placeholder, and a band of noisy glyphs
  // sweeps left to right revealing the real text. One shared rAF loop for all jobs.
  const GLYPHS = "<>/\\{}[]=+*#_:;01$%&";
  const jobs = new Set();
  let rafId = 0;

  function scramble(el, minDur = 260) {
    finish(el); // a new scramble on the same element replaces the old one
    const items = [];
    let total = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      items.push({ node: n, text: n.nodeValue, off: total });
      total += n.nodeValue.length;
    }
    if (!total) return Promise.resolve();
    const dur = Math.min(900, Math.max(minDur, total * 3.2));
    // Placeholder glyphs are narrower than letters: lock the height so nothing below jumps.
    el.style.minHeight = `${el.getBoundingClientRect().height}px`;
    return new Promise((resolve) => {
      const job = { el, items, total, dur, start: 0, resolve };
      el._job = job;
      jobs.add(job);
      if (!rafId) rafId = requestAnimationFrame(frame);
    });
  }

  function frame(now) {
    for (const job of jobs) {
      if (!job.start) job.start = now;
      const t = Math.min(1, (now - job.start) / job.dur);
      if (t >= 1) { complete(job); continue; }
      const eased = 1 - Math.pow(1 - t, 2);
      const band = job.total < 24 ? job.total : 10;
      const revealed = Math.floor(eased * (job.total + band)) - band;
      for (const it of job.items) {
        let out = "";
        for (let j = 0; j < it.text.length; j++) {
          const g = it.off + j;
          const ch = it.text[j];
          if (g < revealed || ch === " " || ch === "\n") out += ch;
          else if (g < revealed + band) out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
          else out += "·";
        }
        it.node.nodeValue = out;
      }
    }
    rafId = jobs.size ? requestAnimationFrame(frame) : 0;
  }

  function complete(job) {
    for (const it of job.items) it.node.nodeValue = it.text;
    job.el.style.minHeight = "";
    job.el._job = null;
    jobs.delete(job);
    job.resolve();
  }

  function finish(el) {
    // Completes any scramble running on el or inside it.
    for (const job of [...jobs]) if (el === job.el || el.contains(job.el)) complete(job);
  }

  // ---------------------------------------------------------------- trace panel
  const panel = document.querySelector(".trace");
  const log = panel.querySelector(".trace-log");
  const statusEl = panel.querySelector(".trace-status");
  const toggle = panel.querySelector(".trace-toggle");
  const btnSkip = panel.querySelector(".t-skip");
  const btnReplay = panel.querySelector(".t-replay");

  function line(kind, text, value = "", cls = kind) {
    const li = document.createElement("li");
    li.innerHTML = `<span class="k ${cls}"></span><span class="txt"></span><span class="v"></span>`;
    li.children[0].textContent = kind;
    li.children[1].textContent = text;
    li.children[1].title = text;
    li.children[2].textContent = value;
    log.append(li);
    while (log.children.length > 60) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
    return li;
  }

  function setCollapsed(collapsed) {
    panel.classList.toggle("collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
  }
  let touchedPanel = false;
  toggle.addEventListener("click", () => {
    touchedPanel = true;
    const collapsed = !panel.classList.contains("collapsed");
    setCollapsed(collapsed);
    store.set("traceCollapsed", collapsed ? "1" : "0");
  });
  const savedCollapse = store.get("traceCollapsed");
  setCollapsed(savedCollapse ? savedCollapse === "1" : matchMedia("(max-width: 640px)").matches);

  // ---------------------------------------------------------------- build engine
  // state per step: "pending" | "running" | "done"
  const state = new Map();
  const spanMs = new Map();
  const spanLine = new Map(); // step -> its <li> in the trace
  let runId = 0; // bumps on replay/skip so stale async work stops
  let doneLogged = false;
  let waitLogged = false;

  const nodesOf = (step) => [...step.querySelectorAll("[data-b]")];
  const doneCount = () => steps.filter((s) => state.get(s) === "done").length;
  const totalMs = () => [...spanMs.values()].reduce((a, b) => a + b, 0);

  function renderStatus() {
    const d = doneCount();
    const n = steps.length;
    const running = steps.some((s) => state.get(s) === "running");
    panel.classList.toggle("running", running);
    panel.classList.toggle("idle", d === n);
    statusEl.textContent = d === n ? ui().statusDone(n, ui().ms(totalMs()))
      : running ? ui().statusBuilding(d, n) : ui().statusWaiting(d, n);
    btnSkip.hidden = d === n;
    btnReplay.hidden = d !== n;
  }

  async function buildStep(step) {
    if (state.get(step) !== "pending") return;
    const myRun = runId;
    state.set(step, "running");
    step.setAttribute("aria-busy", "true");
    renderStatus();

    const nodes = nodesOf(step);
    const chars = nodes.reduce((a, el) => a + el.textContent.trim().length, 0);
    const name = ui().steps[step.dataset.step];
    const li = line("span", `${name} · ${ui().nodes(nodes.length, Math.round(chars / 4))}`, ui().running);
    spanLine.set(step, li);
    const t0 = performance.now();
    if (step.classList.contains("hero")) field.scan();

    // Nodes start in sequence with overlap: each waits a fraction of the previous one.
    const pending = [];
    for (const el of nodes) {
      if (myRun !== runId) return;
      el.classList.add("on", "building");
      const p = scramble(el).then(() => el.classList.remove("building"));
      pending.push(p);
      await wait(Math.min(220, 90 + el.textContent.length * 0.6));
    }
    await Promise.all(pending);
    if (myRun !== runId) return;

    const ms = performance.now() - t0;
    finishStep(step, ms);
    li.children[2].textContent = `${ui().ms(ms)} ✓`;
    afterStep();
  }

  function finishStep(step, ms) {
    state.set(step, "done");
    spanMs.set(step, ms);
    step.removeAttribute("aria-busy");
    nodesOf(step).forEach((el) => { el.classList.add("on"); el.classList.remove("building"); });
    onBuilt(step);
  }

  function afterStep() {
    const d = doneCount();
    if (d === steps.length && !doneLogged) {
      doneLogged = true;
      line("done", ui().done(steps.length, 0), ui().ms(totalMs()), "done");
      session.set("built", "1");
      // The log has told its story; fold it so it doesn't cover the content.
      setTimeout(() => { if (!touchedPanel) setCollapsed(true); }, 2500);
    } else if (d === 1 && !waitLogged && steps.some((s) => state.get(s) === "pending")) {
      waitLogged = true;
      line("wait", ui().wait);
    }
    renderStatus();
  }

  // Builds everything at once, no animation (skip, cache hit, reduced motion).
  function buildAllNow(kind, text, spanLabel) {
    runId++;
    jobs.forEach(complete);
    line(kind, text);
    for (const step of steps) {
      if (state.get(step) === "done") continue;
      const running = spanLine.get(step);
      if (state.get(step) === "running" && running) running.children[2].textContent = spanLabel;
      else line("span", ui().steps[step.dataset.step], spanLabel);
      finishStep(step, 0);
    }
    afterStep();
  }

  function reset() {
    runId++;
    jobs.forEach(complete);
    doneLogged = false;
    waitLogged = false;
    spanMs.clear();
    spanLine.clear();
    for (const step of steps) {
      state.set(step, "pending");
      nodesOf(step).forEach((el) => el.classList.remove("on", "building"));
    }
    renderStatus();
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Spans below the fold build when they scroll into view.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) buildStep(e.target);
  }, { rootMargin: "0px 0px -18% 0px", threshold: 0.12 });

  function start() {
    line("plan", ui().plan(steps.map((s) => ui().steps[s.dataset.step])));
    steps.forEach((s) => io.unobserve(s));
    buildStep(steps[0]);
    steps.slice(1).forEach((s) => io.observe(s));
  }

  btnSkip.addEventListener("click", () => buildAllNow("skip", ui().skipped, ui().skippedSpan));
  btnReplay.addEventListener("click", () => {
    session.del("built");
    reset();
    line("replay", ui().replay);
    window.scrollTo({ top: 0, behavior: "instant" });
    // Wait a frame so the observer doesn't see the old scroll position.
    requestAnimationFrame(() => start());
  });

  // ---------------------------------------------------------------- demo video
  const video = document.querySelector(".demo");
  let videoVisible = false;
  function syncVideo() {
    if (!video || reduceMotion) return;
    const built = video.closest("[data-b]").classList.contains("on");
    if (videoVisible && built) {
      if (video.preload !== "auto") video.preload = "auto";
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }
  if (video) {
    if (reduceMotion) video.controls = true;
    new IntersectionObserver(([e]) => { videoVisible = e.isIntersecting; syncVideo(); }, { threshold: 0.25 }).observe(video);
  }
  function onBuilt(step) { if (video && step.contains(video)) syncVideo(); }

  // ---------------------------------------------------------------- dot field (hero)
  const field = (() => {
    const canvas = document.querySelector(".field");
    const hero = document.querySelector(".hero");
    const ctx = canvas.getContext("2d");
    const GAP = 26;
    const RADIUS = 150;
    let dots = [];
    let w = 0, h = 0, dpr = 1;
    let mx = -1e4, my = -1e4;
    let scanStart = 0;
    let running = false;
    let visible = true;
    const interactive = !reduceMotion && matchMedia("(pointer: fine)").matches;

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = hero.clientWidth;
      h = hero.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = [];
      const ox = (w % GAP) / 2;
      const oy = (h % GAP) / 2;
      for (let y = oy; y < h; y += GAP) for (let x = ox; x < w; x += GAP) dots.push({ x, y, dx: 0, dy: 0, glow: 0 });
      draw(performance.now());
    }

    function draw(now) {
      ctx.clearRect(0, 0, w, h);
      const scanT = scanStart ? (now - scanStart) / 1400 : 2;
      const scanY = scanT * (h + 200) - 100;
      let energy = 0;
      for (const d of dots) {
        let tx = 0, ty = 0, tg = 0;
        const ex = d.x - mx, ey = d.y - my;
        const dist = Math.hypot(ex, ey);
        if (dist < RADIUS) {
          const f = 1 - dist / RADIUS;
          tx = (ex / (dist || 1)) * f * 12;
          ty = (ey / (dist || 1)) * f * 12;
          tg = f;
        }
        if (scanT < 1.2) tg = Math.max(tg, Math.max(0, 1 - Math.abs(d.y - scanY) / 70) * 0.8);
        d.dx += (tx - d.dx) * 0.14;
        d.dy += (ty - d.dy) * 0.14;
        d.glow += (tg - d.glow) * 0.18;
        energy += Math.abs(tx - d.dx) + Math.abs(ty - d.dy) + Math.abs(tg - d.glow);
        const s = 1.4 + d.glow * 1.4;
        ctx.fillStyle = d.glow > 0.04 ? `rgba(255,122,69,${0.14 + d.glow * 0.75})` : "rgba(235,232,226,0.13)";
        ctx.fillRect(d.x + d.dx - s / 2, d.y + d.dy - s / 2, s, s);
      }
      return energy > 0.5 || scanT < 1.2 || mx > -1e4;
    }

    function loop(now) {
      if (!visible) { running = false; return; }
      running = draw(now);
      if (running) requestAnimationFrame(loop);
    }
    function kick() { if (!running && visible && !reduceMotion) { running = true; requestAnimationFrame(loop); } }

    if (interactive) {
      hero.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        mx = e.clientX - r.left;
        my = e.clientY - r.top;
        kick();
      });
      hero.addEventListener("pointerleave", () => { mx = my = -1e4; kick(); });
    }
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(hero);
    let rt;
    window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
    resize();

    return { scan() { if (!reduceMotion) { scanStart = performance.now(); kick(); } } };
  })();

  // ---------------------------------------------------------------- small UI bits
  const topbar = document.querySelector(".topbar");
  const onScroll = () => topbar.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.lang === lang) return;
    applyLang(b.dataset.lang, true);
    line("event", ui().lang);
  }));

  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
    } catch {
      return; // the mailto link is still there
    }
    b.classList.add("done");
    b.textContent = ui().copied;
    line("event", ui().copyLog);
    setTimeout(() => {
      b.classList.remove("done");
      b.innerHTML = lang === "pt" ? PT[b.dataset.i18n] : DICT.en[b.dataset.i18n];
    }, 1600);
  }));

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[target=_blank]");
    if (!a) return;
    const u = new URL(a.href, location.href);
    const where = u.host === location.host ? u.pathname : u.host + u.pathname.replace(/\/$/, "");
    line("event", `${ui().open} ${where}`);
  });

  // ---------------------------------------------------------------- go
  applyLang(lang, false);
  for (const s of steps) state.set(s, "pending");

  if (reduceMotion) {
    buildAllNow("init", ui().reduced, "0 ms ✓");
  } else if (session.get("built") === "1") {
    buildAllNow("cache", ui().cache, "cache ✓");
  } else {
    // Wait for the fonts so height locks during the scramble measure the real layout.
    Promise.race([document.fonts.ready, wait(700)]).then(start);
  }
})();
