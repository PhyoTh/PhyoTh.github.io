// Self-Hosted AI Server page: charts, chat demo and translator replay.
// Plain JS, no libraries. All numbers are a snapshot from Dec 1, 2026.
(() => {
  "use strict";

  const params = new URLSearchParams(location.search);
  const STATIC = params.has("static") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  const DAY = 864e5;

  // ---------- data (aggregates only) ----------
  const TASKS = { // AI agent tasks started from Discord, per day (2026)
    "09-24": 6, "09-28": 4, "10-01": 3, "10-04": 4, "10-05": 1, "10-08": 5, "10-09": 2, "10-12": 4,
    "10-13": 4, "10-14": 6, "10-15": 2, "10-16": 1, "10-17": 3, "10-18": 2, "10-21": 3, "10-22": 4,
    "10-23": 1, "10-24": 2, "10-28": 4, "10-29": 3, "10-30": 2, "10-31": 8, "11-01": 5, "11-02": 1,
    "11-05": 4, "11-06": 3, "11-08": 2, "11-09": 9, "11-10": 11, "11-11": 18, "11-12": 31, "11-13": 15,
    "11-14": 2, "11-15": 3, "11-16": 6, "11-17": 14, "11-18": 10, "11-19": 1, "11-23": 1, "11-28": 1,
    "11-29": 3, "12-01": 2,
  };
  const RANGE = { start: Date.UTC(2026, 8, 24), end: Date.UTC(2026, 11, 1) };

  const SPEED = [ // seconds per sentence on the GTX 1650 Ti (bench/FINDINGS.md)
    { group: "Typical sentence", detail: "median", before: 1.51, after: 0.52 },
    { group: "Slow sentence", detail: "the slowest 1 in 10", before: 2.74, after: 0.90 },
  ];

  const MODELS = [ // character error rate, phone conversations, 200 utterances
    { name: "FireRedASR2", value: 5.2, picked: true },
    { name: "Fun-ASR-Nano", value: 8.8 },
    { name: "Paraformer", value: 10.2 },
    { name: "SenseVoice", value: 10.7 },
  ];

  const CHAT_ANSWERS = [
    { q: "How hot are you right now?", a: "CPU 64 °C, graphics card 46 °C, fan at 38%. All normal 👍" },
    { q: "What do you do at night?", a: "3:30 AM I back up my main drive to my second drive. 4:30 AM I look over anything that failed and fix what I safely can. And every minute I check that everything is still up 😴" },
    { q: "Can you upgrade yourself?", a: "Yes, 21 times so far. When I change my own code, a supervisor starts the new version and checks it's healthy before it takes over. If it isn't, the last working version comes back on its own." },
    { q: "What's your record?", a: "49 days in a row without a restart, from Sep 24 to Nov 12. The lid has been closed the whole time." },
  ];

  const LINES = [ // example sentences, not real conversations
    { who: "them", dir: "中 → EN", orig: "你今天下课以后有空吗？", trans: "Are you free after class today?", lat: "1.8 s" },
    { who: "me", dir: "EN → 中", orig: "Yes! Do you want to get hotpot?", trans: "有空！你想去吃火锅吗？", lat: "1.9 s" },
    { who: "them", dir: "中 → EN", orig: "好啊，我知道一家很好吃的。", trans: "Sure, I know a really good place.", lat: "1.6 s" },
    { who: "me", dir: "EN → 中", orig: "Perfect. See you at six!", trans: "太好了，六点见！", lat: "2.0 s" },
  ];

  // ---------- helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function el(tag, attrs = {}, text) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text != null) n.textContent = text;
    return n;
  }
  function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // bar with a 4px rounded data end, square at the baseline
  function barPath(x0, y, w, hgt, r = 4) {
    if (w <= r) return `M${x0},${y}h${w}v${hgt}h${-w}Z`;
    return `M${x0},${y}h${w - r}a${r},${r} 0 0 1 ${r},${r}v${hgt - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - r)}Z`;
  }
  const fmtDay = (t) => new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const fmtMonthDay = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  // ---------- tooltip ----------
  const tip = $(".tooltip");
  function showTip(value, label, x, y) {
    const v = h("strong", null, value);
    const l = h("span", null, label);
    tip.replaceChildren(v, l);
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = Math.min(Math.max(x, w / 2 + 8), innerWidth - w / 2 - 8) + "px";
    tip.style.top = y + "px";
    tip.style.transform = y < 80 ? "translate(-50%, 18px)" : "";
  }
  function hideTip() { tip.hidden = true; }
  function bindTip(target, group, value, label) {
    target.setAttribute("tabindex", "0");
    target.setAttribute("role", "img");
    target.setAttribute("aria-label", `${label}: ${value}`);
    const on = () => group.classList.add("on");
    const off = () => { group.classList.remove("on"); hideTip(); };
    target.addEventListener("pointermove", (e) => { on(); showTip(value, label, e.clientX, e.clientY); });
    target.addEventListener("pointerleave", off);
    target.addEventListener("focus", () => {
      on();
      const r = target.getBoundingClientRect();
      showTip(value, label, r.left + r.width / 2, r.top);
    });
    target.addEventListener("blur", off);
  }

  // ---------- table views ----------
  function makeTable(head, rows, numCols = []) {
    const t = h("table", "data");
    const tr = h("tr");
    head.forEach((c, i) => { const th = h("th", numCols.includes(i) ? "num" : null, c); th.scope = "col"; tr.append(th); });
    const thead = h("thead"); thead.append(tr);
    const tbody = h("tbody");
    rows.forEach((r) => {
      const row = h("tr");
      r.forEach((c, i) => row.append(h("td", numCols.includes(i) ? "num" : null, c)));
      tbody.append(row);
    });
    t.append(thead, tbody);
    return t;
  }
  function wireTable(fig, table) {
    const btn = $(".table-toggle", fig);
    const wrap = $(".table-wrap", fig);
    wrap.append(table);
    btn.addEventListener("click", () => {
      const open = wrap.hidden;
      wrap.hidden = !open;
      btn.textContent = open ? "Hide table" : "Show table";
      btn.setAttribute("aria-expanded", String(open));
    });
  }

  // ---------- responsive render ----------
  function responsive(container, render) {
    let last = 0;
    const draw = () => {
      const w = Math.floor(container.clientWidth);
      if (w && w !== last) { last = w; container.replaceChildren(render(w)); }
    };
    new ResizeObserver(() => requestAnimationFrame(draw)).observe(container);
    draw();
  }

  // ---------- chart: speed before/after ----------
  function renderSpeed(width) {
    const BAR = 18, IN = 5, LABEL = 26, GAP = 18, AXIS = 22, ROOM = 62;
    const max = 3;
    const plotW = Math.max(120, width - ROOM);
    const x = (v) => (v / max) * plotW;
    const height = SPEED.length * (LABEL + 2 * BAR + IN) + (SPEED.length - 1) * GAP + AXIS;
    const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "group", "aria-label": "Time to recognize one sentence, original versus optimized" });
    const plotBottom = height - AXIS;
    for (let t = 0; t <= max; t++) {
      svg.append(el("line", { class: t ? "gridline" : "baseline", x1: x(t) + 0.5, x2: x(t) + 0.5, y1: 0, y2: plotBottom }));
      svg.append(el("text", { class: "tick", x: x(t), y: height - 4, "text-anchor": t ? "middle" : "start" }, t ? `${t} s` : "0"));
    }
    let y = 0;
    SPEED.forEach((d) => {
      const gl = el("text", { class: "g", x: 0, y: y + 16 }, d.group);
      gl.append(el("tspan", { class: "detail" }, ` (${d.detail})`));
      svg.append(gl);
      y += LABEL;
      [["before", "Original", d.before], ["after", "After my optimization", d.after]].forEach(([key, name, v], i) => {
        const yy = y + i * (BAR + IN);
        const g = el("g", { class: "row" });
        g.append(el("rect", { class: "hit", x: 0, y: yy - IN / 2, width: plotW + ROOM, height: BAR + IN }));
        g.append(el("path", { class: `bar-${key}`, d: barPath(1, yy, x(v), BAR) }));
        g.append(el("text", { class: "v", x: x(v) + 8, y: yy + 13.5 }, `${v.toFixed(2)} s`));
        svg.append(g);
        bindTip(g, g, `${v.toFixed(2)} s`, `${d.group}, ${name.toLowerCase()}`);
      });
      y += 2 * BAR + IN + GAP;
    });
    return svg;
  }

  // ---------- chart: model bake-off ----------
  function renderModels(width) {
    const BAR = 18, ROW = 36, LABELW = Math.min(132, Math.max(104, width * 0.3)), ROOM = 40, AXIS = 22;
    const max = 12;
    const plotW = Math.max(100, width - LABELW - ROOM);
    const x = (v) => LABELW + (v / max) * plotW;
    const height = MODELS.length * ROW + AXIS;
    const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "group", "aria-label": "Mistakes per 100 characters for four speech models" });
    const plotBottom = height - AXIS;
    for (let t = 0; t <= max; t += 3) {
      svg.append(el("line", { class: t ? "gridline" : "baseline", x1: x(t) + 0.5, x2: x(t) + 0.5, y1: 0, y2: plotBottom }));
      svg.append(el("text", { class: "tick", x: x(t), y: height - 4, "text-anchor": "middle" }, String(t)));
    }
    MODELS.forEach((m, i) => {
      const y = i * ROW + (ROW - BAR) / 2;
      const g = el("g", { class: "row" });
      g.append(el("rect", { class: "hit", x: 0, y: i * ROW, width: width, height: ROW }));
      g.append(el("text", { class: m.picked ? "g" : "lbl", x: 0, y: y + 13.5 }, m.picked ? `${m.name} ✓` : m.name));
      g.append(el("path", { class: m.picked ? "bar-after" : "bar-before", d: barPath(x(0) + 1, y, (m.value / max) * plotW, BAR) }));
      g.append(el("text", { class: "v", x: x(m.value) + 8, y: y + 13.5 }, m.value.toFixed(1)));
      svg.append(g);
      bindTip(g, g, `${m.value.toFixed(1)} mistakes per 100 characters`, m.picked ? `${m.name} (picked)` : m.name);
    });
    return svg;
  }

  // ---------- chart: activity calendar ----------
  function binOf(n) { return n === 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 10 ? 3 : 4; }
  function tasksOn(t) {
    const d = new Date(t);
    const k = `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    return TASKS[k] || 0;
  }
  function renderHeat(width) {
    const mon = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
    const gridStart = mon(RANGE.start);
    const gridEnd = mon(RANGE.end) + 6 * DAY;
    const weeks = Math.round((gridEnd - gridStart) / DAY + 1) / 7;
    const LEFT = 34, TOP = 20, GAP = 4;
    const cell = Math.max(12, Math.min(30, Math.floor((width - LEFT - GAP * (weeks - 1)) / weeks)));
    const w = LEFT + weeks * cell + (weeks - 1) * GAP;
    const height = TOP + 7 * cell + 6 * GAP;
    const svg = el("svg", { viewBox: `0 0 ${w} ${height}`, width: w, height, role: "group", "aria-label": "AI agent tasks per day" });
    svg.style.width = w + "px";
    ["Mon", "", "Wed", "", "Fri", "", "Sun"].forEach((d, r) => {
      if (d) svg.append(el("text", { x: 0, y: TOP + r * (cell + GAP) + cell / 2 + 4 }, d));
    });
    let lastMonth = -1;
    for (let c = 0; c < weeks; c++) {
      const colStart = gridStart + c * 7 * DAY;
      for (let r = 0; r < 7; r++) {
        const t = colStart + r * DAY;
        if (t < RANGE.start || t > RANGE.end) continue;
        const m = new Date(t).getUTCMonth();
        if (m !== lastMonth) {
          lastMonth = m;
          const name = new Date(t).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
          svg.append(el("text", { x: LEFT + c * (cell + GAP), y: 12 }, name));
        }
        const n = tasksOn(t);
        const g = el("g", { class: "row" });
        const rect = el("rect", {
          class: "cell", x: LEFT + c * (cell + GAP) - 1, y: TOP + r * (cell + GAP) - 1, width: cell + 2, height: cell + 2, rx: 4,
          style: `fill:var(--h${binOf(n)})`,
        });
        g.append(rect);
        svg.append(g);
        bindTip(rect, rect, n === 1 ? "1 task" : `${n} tasks`, fmtDay(t));
      }
    }
    return svg;
  }

  // ---------- chat demo ----------
  function botAvatar() {
    const a = h("div", "avatar bot");
    a.setAttribute("aria-hidden", "true");
    const s = el("svg", { viewBox: "0 0 24 24" });
    s.append(el("rect", { x: 4, y: 7, width: 16, height: 12, rx: 3 }), el("path", { d: "M12 3v4M9 12h.01M15 12h.01M9 16h6" }));
    a.append(s);
    return a;
  }
  function message(fromBot, text, time) {
    const m = h("div", "msg");
    const av = fromBot ? botAvatar() : h("div", "avatar", "P");
    if (!fromBot) av.setAttribute("aria-hidden", "true");
    const body = h("div");
    const who = h("div", "who", fromBot ? "AI agent" : "Me");
    if (fromBot) who.append(h("span", "tag", "BOT"));
    who.append(h("time", null, time));
    body.append(who);
    const p = h("p", null, text);
    body.append(p);
    m.append(av, body);
    return { m, p };
  }
  function typingInto(p) {
    const t = h("span", "typing");
    t.append(h("i"), h("i"), h("i"));
    p.replaceChildren(t);
  }
  function scrollChat(body) { body.scrollTop = body.scrollHeight; }

  async function playIntro(body) {
    const msgs = [...body.querySelectorAll(".msg")];
    if (STATIC) return;
    const reply = msgs[1].querySelector("p");
    const text = reply.textContent;
    msgs.forEach((m) => m.classList.add("pending"));
    await sleep(300);
    msgs[0].classList.remove("pending");
    await sleep(700);
    typingInto(reply);
    msgs[1].classList.remove("pending");
    await sleep(1500);
    reply.textContent = text;
  }

  function setupChat() {
    const chat = $("#chat");
    const body = $("#chat-body");
    let started = false;
    const start = () => { if (!started) { started = true; playIntro(body); } };
    if (STATIC) start();
    else new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); start(); } }, { threshold: 0.35 }).observe(chat);

    const chips = $("#chips");
    chips.replaceChildren();
    let busy = false;
    CHAT_ANSWERS.forEach((qa) => {
      const b = h("button", "chip-btn", qa.q);
      b.type = "button";
      b.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        b.disabled = true;
        const q = message(false, qa.q, "just now");
        body.append(q.m);
        scrollChat(body);
        await sleep(STATIC ? 0 : 450);
        const a = message(true, "", "just now");
        typingInto(a.p);
        body.append(a.m);
        scrollChat(body);
        await sleep(STATIC ? 0 : 1100);
        a.p.textContent = qa.a;
        scrollChat(body);
        busy = false;
      });
      chips.append(b);
    });
  }

  // ---------- translator replay ----------
  function lineEl(d) {
    const box = h("div", `line ${d.who}`);
    const orig = h("p", "orig");
    const trans = h("p", "trans");
    const meta = h("div", "meta");
    const dir = h("span", null, d.dir);
    const lat = h("span", "lat", "");
    meta.append(dir, lat);
    box.append(orig, trans, meta);
    return { box, orig, trans, lat };
  }
  function setupReplay() {
    const lines = $("#lines");
    if (STATIC) {
      LINES.forEach((d) => {
        const l = lineEl(d);
        l.orig.textContent = d.orig;
        l.trans.textContent = d.trans;
        l.lat.textContent = `⏱ ${d.lat}`;
        lines.append(l.box);
      });
      return;
    }
    let visible = false;
    let wake = null;
    new IntersectionObserver((es) => {
      visible = es.some((e) => e.isIntersecting);
      if (visible && wake) { wake(); wake = null; }
    }).observe(lines);
    const whenVisible = () => (visible ? Promise.resolve() : new Promise((r) => { wake = r; }));

    (async function loop() {
      for (;;) {
        for (const d of LINES) {
          await whenVisible();
          const l = lineEl(d);
          l.box.classList.add("pending");
          typingInto(l.trans);
          lines.append(l.box);
          await sleep(30);
          l.box.classList.remove("pending");
          const chars = [...d.orig];
          for (let i = 1; i <= chars.length; i++) {
            l.orig.textContent = chars.slice(0, i).join("");
            await sleep(d.who === "them" ? 90 : 45);
          }
          await sleep(650);
          l.trans.textContent = d.trans;
          l.lat.textContent = `⏱ ${d.lat}`;
          await sleep(1700);
        }
        await sleep(3500);
        [...lines.children].forEach((c) => c.classList.add("fade"));
        await sleep(500);
        lines.replaceChildren();
        await sleep(400);
      }
    })();
  }

  // ---------- boot ----------
  function boot() {
    responsive($("#speed-plot"), renderSpeed);
    responsive($("#models-plot"), renderModels);
    responsive($("#heat-plot"), renderHeat);

    wireTable($("#speed"), makeTable(
      ["Sentence", "Original", "After"],
      SPEED.map((d) => [`${d.group} (${d.detail})`, `${d.before.toFixed(2)} s`, `${d.after.toFixed(2)} s`]), [1, 2]));
    wireTable($("#models"), makeTable(
      ["Model", "Mistakes per 100 characters"],
      MODELS.map((m) => [m.picked ? `${m.name} (picked)` : m.name, m.value.toFixed(1)]), [1]));
    const days = [];
    for (let t = RANGE.start; t <= RANGE.end; t += DAY) { const n = tasksOn(t); if (n) days.push([fmtMonthDay(t), String(n)]); }
    wireTable($("#activity"), makeTable(["Day", "Tasks"], days, [1]));

    setupChat();
    setupReplay();
    addEventListener("scroll", hideTip, { passive: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
