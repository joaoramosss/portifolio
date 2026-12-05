// Portfolio "agentic build": a small team of simulated agents (visible cursors) builds the
// page from scratch while you scroll. Each [data-b] node is a task: an agent flies to it,
// drags a selection box over it, then types the text / places the block / reveals the media.
// The agent bar at the bottom logs every task, like the per-question traces of the
// text-to-SQL project. Plain JS, no dependencies; the content is real HTML from the start.
(() => {
  "use strict";

  const root = document.documentElement;
  const DICT = window.I18N;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = matchMedia("(max-width: 640px)").matches;

  const AGENTS = [
    { name: "planner", c: "#ff7a45" },
    { name: "writer", c: "#5ad1ff" },
    { name: "designer", c: "#c792ff" },
    { name: "coder", c: "#7bd88f" },
    { name: "reviewer", c: "#ffd166" },
  ].slice(0, narrow ? 3 : 5);

  // ---------------------------------------------------------------- helpers
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // Runs fn(t) for t in [0, 1] over `dur` ms; stops early (resolving false) once alive() is false.
  function tween(dur, fn, alive = () => true) {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        if (!alive()) return resolve(false);
        const t = Math.min(1, (now - t0) / dur);
        fn(t);
        if (t < 1) requestAnimationFrame(step);
        else resolve(true);
      };
      requestAnimationFrame(step);
    });
  }

  function docRect(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
  }

  // ---------------------------------------------------------------- typing
  // Text nodes under el are emptied and refilled left to right, with a caret (CSS ::after).
  // The element's height is locked meanwhile so the page below never jumps.
  const typingJobs = new Map(); // el -> job

  function typeText(el, dur, color) {
    killTyping(el);
    const items = [];
    let total = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      items.push({ node: n, text: n.nodeValue, off: total });
      total += n.nodeValue.length;
    }
    const job = { el, items, killed: false, restored: false };
    typingJobs.set(el, job);
    el.style.minHeight = `${el.getBoundingClientRect().height}px`;
    if (color) el.style.setProperty("--c", color);
    el.classList.add("typing");
    items.forEach((it) => { it.node.nodeValue = ""; });
    return tween(dur, (t) => {
      const shown = Math.round(total * t);
      for (const it of items) it.node.nodeValue = it.text.slice(0, clamp(shown - it.off, 0, it.text.length));
    }, () => !job.killed).then(() => restoreTyping(job));
  }

  function restoreTyping(job) {
    if (job.restored) return;
    job.restored = true;
    job.killed = true;
    for (const it of job.items) it.node.nodeValue = it.text;
    job.el.style.minHeight = "";
    job.el.classList.remove("typing");
    if (typingJobs.get(job.el) === job) typingJobs.delete(job.el);
  }
  function killTyping(el) {
    for (const job of [...typingJobs.values()]) if (el === job.el || el.contains(job.el)) restoreTyping(job);
  }
  const killAllTyping = () => [...typingJobs.values()].forEach(restoreTyping);

  // ---------------------------------------------------------------- i18n
  const PT = {};
  const PT_ARIA = {};
  document.querySelectorAll("[data-i18n]").forEach((el) => { PT[el.dataset.i18n] = el.innerHTML; });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => { PT_ARIA[el.dataset.i18nAria] = el.getAttribute("aria-label"); });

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
      killTyping(el);
      el.innerHTML = html;
      // Text already on the page is quickly retyped; unbuilt text just waits for its agent.
      const host = el.closest("[data-b]");
      if (animate && !reduceMotion && (!host || host.classList.contains("on"))) typeText(el, 260);
    });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      const key = el.dataset.i18nAria;
      el.setAttribute("aria-label", lang === "pt" ? PT_ARIA[key] : DICT.en[key] ?? PT_ARIA[key]);
    });
    renderStatus();
  }

  // ---------------------------------------------------------------- agent bar + log
  const bar = document.querySelector(".agents");
  const log = bar.querySelector(".trace-log");
  const statusEl = bar.querySelector(".agents-status");
  const dotsEl = bar.querySelector(".agent-dots");
  const btnLog = bar.querySelector(".a-log");
  const btnSkip = bar.querySelector(".t-skip");
  const btnReplay = bar.querySelector(".t-replay");

  function line(kind, text, value = "", color = "") {
    const li = document.createElement("li");
    li.innerHTML = '<span class="k"></span><span class="txt"></span><span class="v"></span>';
    if (color) li.style.setProperty("--c", color);
    li.children[0].textContent = kind;
    li.children[1].textContent = text;
    li.children[1].title = text;
    li.children[2].textContent = value;
    log.append(li);
    while (log.children.length > 80) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  btnLog.addEventListener("click", () => {
    const open = log.hidden;
    log.hidden = !open;
    btnLog.setAttribute("aria-expanded", String(open));
    if (open) log.scrollTop = log.scrollHeight;
  });

  // ---------------------------------------------------------------- units (tasks)
  const units = [...document.querySelectorAll("[data-b]")].map((el, i) => ({
    el, i, type: el.dataset.b, parent: null, state: "pending", seen: false, label: "",
  }));
  const unitOf = new Map(units.map((u) => [u.el, u]));
  units.forEach((u) => {
    const p = u.el.parentElement.closest("[data-b]");
    u.parent = p ? unitOf.get(p) : null;
    const cls = [...u.el.classList].find((c) => !["mono", "on", "enter", "small"].includes(c));
    u.label = u.el.tagName.toLowerCase() + (cls ? `.${cls}` : "");
  });
  const doneCount = () => units.filter((u) => u.state === "done").length;

  // ---------------------------------------------------------------- agents (cursors)
  const layer = document.querySelector(".cursor-layer");
  const CURSOR = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2.5 1.8v13.4l3.6-3.4 2.5 5.4 2.3-1-2.5-5.3h5.1z" fill="var(--c)" stroke="#0c0d0f" stroke-width="1.3" stroke-linejoin="round"/></svg>';

  const agents = AGENTS.map((def) => {
    const el = document.createElement("div");
    el.className = "agent gone";
    el.style.setProperty("--c", def.c);
    el.innerHTML = `${CURSOR}<span class="who">${def.name} <em></em></span>`;
    layer.append(el);
    const dot = document.createElement("li");
    dot.style.setProperty("--c", def.c);
    dotsEl.append(dot);
    return { ...def, el, dot, what: el.querySelector("em"), x: 0, y: 0, busy: false, parked: false, token: 0 };
  });

  function setPos(a, x, y) {
    a.x = x;
    a.y = y;
    a.el.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
    // Near the right edge the name tag flips to the left of the arrow.
    const flip = x - scrollX > innerWidth - 200;
    if (flip !== a.flip) { a.flip = flip; a.el.classList.toggle("flip", flip); }
  }

  // More visible work waiting -> agents hurry, so fast scrollers don't stare at empty space.
  function speed() {
    const backlog = units.filter((u) => u.state === "pending" && u.seen).length;
    return 1 + clamp(backlog / 7, 0, 2.2);
  }

  function moveTo(a, x, y, alive, slow = 1) {
    let dx = x - a.x, dy = y - a.y;
    let dist = Math.hypot(dx, dy);
    // Far away (you scrolled): enter from just outside the viewport instead of crossing the page.
    if (dist > innerHeight * 1.1) {
      const k = (innerHeight * 0.55) / dist;
      setPos(a, x - dx * k, y - dy * k);
      dx = x - a.x; dy = y - a.y; dist = Math.hypot(dx, dy);
    }
    const sx = a.x, sy = a.y;
    const nx = dist ? -dy / dist : 0, ny = dist ? dx / dist : 0;
    const bend = (Math.random() - 0.5) * 0.35 * dist;
    const dur = (clamp(260 + dist * 0.4, 300, 800) * slow) / speed();
    return tween(dur, (t) => {
      const e = ease(t);
      const b = Math.sin(Math.PI * e) * bend;
      setPos(a, sx + dx * e + nx * b, sy + dy * e + ny * b);
    }, alive);
  }

  function makeSel(color, label) {
    const sel = document.createElement("div");
    sel.className = "sel";
    sel.style.setProperty("--c", color);
    sel.innerHTML = "<i></i><i></i><i></i><i></i><b></b>";
    sel.querySelector("b").textContent = label;
    layer.append(sel);
    return sel;
  }
  function placeSel(sel, x, y, w, h) {
    sel.style.transform = `translate(${x}px, ${y}px)`;
    sel.style.width = `${Math.max(1, w)}px`;
    sel.style.height = `${Math.max(1, h)}px`;
  }

  // ---------------------------------------------------------------- scheduler
  let runId = 0;
  let running = false;
  let startedAt = 0;
  let finishedMs = 0;

  async function work(a, u) {
    const run = runId;
    const tok = ++a.token;
    const alive = () => run === runId && a.token === tok;
    a.busy = true;
    a.parked = false;
    u.state = "working";
    a.what.textContent = u.label;
    a.dot.classList.add("busy");
    renderStatus();
    const t0 = performance.now();

    // 1. fly to the node's top-left corner
    let r = docRect(u.el);
    if (!(await moveTo(a, r.x, r.y, alive))) return;

    // 2. drag a selection box over it
    r = docRect(u.el);
    const sel = makeSel(a.c, `${u.label} · ${Math.round(r.w)}×${Math.round(r.h)}`);
    const dragged = await tween(clamp(180 + (r.w + r.h) * 0.25, 260, 520) / speed(), (t) => {
      const e = ease(t);
      placeSel(sel, r.x, r.y, r.w * e, r.h * e);
      setPos(a, r.x + r.w * e, r.y + r.h * e);
    }, alive);
    if (!dragged) { sel.remove(); return; }

    // 3. fill it
    u.el.classList.add("on");
    if (u.type === "text") {
      await typeText(u.el, clamp(u.el.textContent.length * 3.2, 220, 900) / speed(), a.c);
    } else if (u.type === "media") {
      u.el.classList.add("enter");
      onBuilt(u);
      await wait(700 / speed());
    } else if (u.type === "group") {
      u.el.classList.add("enter");
      await wait(380 / speed());
    } else {
      await wait(320 / speed());
    }
    if (!alive()) { sel.remove(); return; }

    // 4. release
    sel.classList.add("out");
    setTimeout(() => sel.remove(), 320);
    u.state = "done";
    const chars = u.el.textContent.trim().length;
    const tokens = u.type === "text" ? ` · ~${Math.max(1, Math.round(chars / 4))} tok` : "";
    line(a.name, `${u.label}${tokens}`, ui().ms(performance.now() - t0), a.c);
    a.busy = false;
    a.what.textContent = "";
    a.dot.classList.remove("busy");
    checkFinished();
    dispatch();
  }

  function nextTask() {
    // DOM order = reading order; a node waits for its container to be drawn first.
    return units.find((u) => u.state === "pending" && u.seen && (!u.parent || u.parent.state === "done"));
  }

  function dispatch() {
    if (!running) return;
    for (const a of agents) {
      if (a.busy) continue;
      const u = nextTask();
      if (u) work(a, u);
      else park(a);
    }
    renderStatus();
  }

  // Idle agents wait inside the viewport, so you can see the team is still around.
  function park(a) {
    if (a.busy || a.parked) return;
    const run = runId;
    const tok = ++a.token;
    a.parked = true;
    const x = scrollX + innerWidth * (0.2 + Math.random() * 0.65);
    const y = scrollY + innerHeight * (0.25 + Math.random() * 0.5);
    moveTo(a, x, y, () => run === runId && a.token === tok, 2.2);
  }

  function checkFinished() {
    if (!running || doneCount() < units.length) return;
    running = false;
    finishedMs = performance.now() - startedAt;
    line("done", ui().done(units.length, ui().ms(finishedMs)));
    const run = runId;
    setTimeout(() => { if (run === runId) agents.forEach((a) => a.el.classList.add("gone")); }, 700);
    renderStatus();
  }

  function renderStatus() {
    const d = doneCount();
    const n = units.length;
    const busy = agents.filter((a) => a.busy).length;
    const finished = d === n;
    bar.classList.toggle("done", finished);
    statusEl.textContent = finished ? ui().statusDone(n, agents.length, ui().ms(finishedMs))
      : busy ? ui().statusBuilding(busy, d, n) : ui().statusWaiting(d, n);
    btnSkip.hidden = finished;
    btnReplay.hidden = !finished;
  }

  // A node becomes a task once it scrolls into view (and stays one).
  const io = new IntersectionObserver((entries) => {
    let changed = false;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const u = unitOf.get(e.target);
      if (u && !u.seen) { u.seen = true; changed = true; }
      io.unobserve(e.target);
    }
    if (changed) dispatch();
  }, { rootMargin: "0px 0px -6% 0px" });

  // After a scroll, idle agents left behind come back into view.
  let scrollTimer;
  addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      if (!running) return;
      for (const a of agents) {
        const off = a.y < scrollY - 40 || a.y > scrollY + innerHeight + 40;
        if (!a.busy && off) { a.parked = false; park(a); }
      }
    }, 140);
  }, { passive: true });

  function start() {
    runId++;
    running = true;
    startedAt = performance.now();
    finishedMs = 0;
    line("init", ui().start(agents.length, units.length));
    // Agents launch from their dots in the bar.
    agents.forEach((a) => {
      const r = a.dot.getBoundingClientRect();
      setPos(a, r.left + scrollX, r.top + scrollY);
      a.busy = false;
      a.parked = false;
      a.el.classList.remove("gone");
    });
    units.forEach((u) => io.observe(u.el));
    renderStatus();
  }

  // Everything at once, no animation (skip button, reduced motion).
  function finishNow(kind, text) {
    runId++;
    killAllTyping();
    layer.querySelectorAll(".sel").forEach((s) => s.remove());
    units.forEach((u) => io.unobserve(u.el));
    for (const u of units) {
      u.el.classList.add("on");
      u.el.classList.remove("enter");
      if (u.state !== "done") { u.state = "done"; onBuilt(u); }
    }
    agents.forEach((a) => {
      a.busy = false;
      a.what.textContent = "";
      a.dot.classList.remove("busy");
      a.el.classList.add("gone");
    });
    line(kind, text);
    if (running) {
      checkFinished();
    } else {
      finishedMs = startedAt ? performance.now() - startedAt : 0;
      renderStatus();
    }
  }

  function reset() {
    runId++;
    running = false;
    killAllTyping();
    layer.querySelectorAll(".sel").forEach((s) => s.remove());
    for (const u of units) {
      u.state = "pending";
      u.seen = false;
      u.el.classList.remove("on", "enter");
    }
  }

  btnSkip.addEventListener("click", () => finishNow("skip", ui().skipped));
  btnReplay.addEventListener("click", () => {
    reset();
    line("replay", ui().replay);
    scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(start);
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
  function onBuilt(u) { if (video && u.el.contains(video)) syncVideo(); }

  // ---------------------------------------------------------------- dot field (hero)
  (() => {
    const canvas = document.querySelector(".field");
    const hero = document.querySelector(".hero");
    const ctx = canvas.getContext("2d");
    const GAP = 26;
    const RADIUS = 150;
    let dots = [];
    let w = 0, h = 0;
    let mx = -1e4, my = -1e4;
    let animating = false;
    let visible = true;

    function resize() {
      const dpr = Math.min(2, devicePixelRatio || 1);
      w = hero.clientWidth;
      h = hero.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = [];
      const ox = (w % GAP) / 2, oy = (h % GAP) / 2;
      for (let y = oy; y < h; y += GAP) for (let x = ox; x < w; x += GAP) dots.push({ x, y, dx: 0, dy: 0, g: 0 });
      draw();
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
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
        d.dx += (tx - d.dx) * 0.14;
        d.dy += (ty - d.dy) * 0.14;
        d.g += (tg - d.g) * 0.18;
        energy += Math.abs(tx - d.dx) + Math.abs(ty - d.dy) + Math.abs(tg - d.g);
        const s = 1.4 + d.g * 1.4;
        ctx.fillStyle = d.g > 0.04 ? `rgba(255,122,69,${0.14 + d.g * 0.75})` : "rgba(235,232,226,0.13)";
        ctx.fillRect(d.x + d.dx - s / 2, d.y + d.dy - s / 2, s, s);
      }
      return energy > 0.5 || mx > -1e4;
    }

    function loop() {
      if (!visible) { animating = false; return; }
      animating = draw();
      if (animating) requestAnimationFrame(loop);
    }
    function kick() { if (!animating && visible) { animating = true; requestAnimationFrame(loop); } }

    if (!reduceMotion && matchMedia("(pointer: fine)").matches) {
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
    addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
    resize();
  })();

  // ---------------------------------------------------------------- small UI bits
  const topbar = document.querySelector(".topbar");
  const onScroll = () => topbar.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true });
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
  if (reduceMotion) {
    finishNow("init", ui().reduced);
  } else {
    // Fonts first, so the boxes the agents draw match the final layout.
    Promise.race([document.fonts.ready, wait(700)]).then(start);
  }
})();
