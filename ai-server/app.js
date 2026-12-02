// Self-Hosted AI Server page: charts, chat demo and translator replay.
// Plain JS, no libraries. The numbers come from stats.js, which the server rewrites every night.
(() => {
  "use strict";

  const params = new URLSearchParams(location.search);
  const STATIC = params.has("static") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  const DAY = 864e5;

  // ---------- data ----------
  const S = window.STATS || null; // totals only (see stats.js); without it the page keeps its built-in numbers
  const dayMs = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
  const TASKS = (S && S.tasks_per_day) || {};
  const RANGE = { start: dayMs((S && S.start) || "2026-09-24"), end: dayMs((S && S.as_of) || "2026-12-01") };
  const nf = new Intl.NumberFormat("en-US");

  const SPEED = [ // seconds per sentence on the GTX 1650 Ti (bench/FINDINGS.md)
    { group: "Typical sentence", detail: "median", before: 1.51, after: 0.52 },
    { group: "Slow sentence", detail: "the slowest 1 in 10", before: 2.72, after: 0.90 },
  ];

  const MODELS = [ // character error rate, phone conversations, 200 utterances
    { name: "FireRedASR2", value: 5.2, picked: true },
    { name: "Fun-ASR-Nano", value: 8.8 },
    { name: "Paraformer", value: 10.2 },
    { name: "SenseVoice", value: 10.7 },
  ];

  function chatAnswers() {
    const t = S && S.temps;
    const up = (S && S.longest_uptime) || { days: 49, from: "2026-09-24", to: "2026-11-12", current: false };
    const upgrades = S ? S.self_upgrades : 21;
    const when = t && t.at ? new Date(t.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric",
      minute: "2-digit", timeZone: "America/Chicago" }) : null;
    const heat = t ? `CPU ${t.cpu_c} °C, graphics card ${t.gpu_c} °C, fan at ${t.fan_pct}%. All normal 👍` +
      (when ? ` (my last reading, ${when} Chicago time)` : "") : "CPU around 50 °C when I'm idle, fan on low. All normal 👍";
    const record = up.current
      ? `${up.days} days in a row without a restart so far, since ${fmtMonthDay(dayMs(up.from))}, and counting. The lid has been closed the whole time.`
      : `${up.days} days in a row without a restart, from ${fmtMonthDay(dayMs(up.from))} to ${fmtMonthDay(dayMs(up.to))}. The lid has been closed the whole time.`;
    return [
      { q: "How hot are you right now?", a: heat },
      { q: "What do you do at night?", a: "3:30 AM I back up my main drive to my second drive. 4:30 AM I look over anything that failed and fix what I safely can. 5:15 AM I update the numbers on this page. And every minute I check that everything is still up 😴" },
      { q: "Can you upgrade yourself?", a: `Yes, ${upgrades} times so far. When I change my own code, a supervisor starts the new version and checks it's healthy before it takes over. If it isn't, the last working version comes back on its own.` },
      { q: "What's your record?", a: record },
    ];
  }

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
  const fmtLong = (t) => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const yearOf = (t) => new Date(t).getUTCFullYear();
  function rangeLabel(a, b) {
    return yearOf(a) === yearOf(b) ? `${fmtMonthDay(a)} – ${fmtMonthDay(b)}, ${yearOf(b)}`
      : `${fmtMonthDay(a)}, ${yearOf(a)} – ${fmtMonthDay(b)}, ${yearOf(b)}`;
  }
  function weekLabel(mon) {
    const a = new Date(mon), b = new Date(mon + 6 * DAY);
    const am = a.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
    const bm = b.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
    return am === bm ? `${am} ${a.getUTCDate()}–${b.getUTCDate()}` : `${am} ${a.getUTCDate()} – ${bm} ${b.getUTCDate()}`;
  }
  const mondayOf = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
  const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
  const byHour = () => (S && Array.isArray(S.tasks_by_hour) && S.tasks_by_hour.length === 24 ? S.tasks_by_hour : null);
  function peakHour() {
    const b = byHour();
    if (!b) return null;
    let best = 0;
    b.forEach((n, i) => { if (n > b[best]) best = i; });
    return best;
  }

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
  const tasksOn = (t) => TASKS[isoOf(t)] || 0;
  function renderHeat(width) {
    const LEFT = 34, TOP = 20, GAP = 4, MIN = 14, MAX = 30;
    const lastMon = mondayOf(RANGE.end);
    const allWeeks = Math.round((lastMon - mondayOf(RANGE.start)) / (7 * DAY)) + 1;
    const weeks = Math.min(allWeeks, Math.max(1, Math.floor((width - LEFT + GAP) / (MIN + GAP)))); // the newest weeks that fit
    const gridStart = lastMon - (weeks - 1) * 7 * DAY;
    const first = Math.max(RANGE.start, gridStart);
    setStat("heat_range", `AI agent tasks per day, ${rangeLabel(first, RANGE.end)}`);
    const cell = Math.max(MIN, Math.min(MAX, Math.floor((width - LEFT - GAP * (weeks - 1)) / weeks)));
    const w = LEFT + weeks * cell + (weeks - 1) * GAP;
    const height = TOP + 7 * cell + 6 * GAP;
    const svg = el("svg", { viewBox: `0 0 ${w} ${height}`, width: w, height, role: "group", "aria-label": "AI agent tasks per day" });
    svg.style.width = w + "px";
    ["Mon", "", "Wed", "", "Fri", "", "Sun"].forEach((d, r) => {
      if (d) svg.append(el("text", { x: 0, y: TOP + r * (cell + GAP) + cell / 2 + 4 }, d));
    });
    let lastMonth = -1;
    for (let c = 0; c < weeks; c++) {
      for (let r = 0; r < 7; r++) {
        const t = gridStart + (c * 7 + r) * DAY;
        if (t < first || t > RANGE.end) continue;
        const m = new Date(t).getUTCMonth();
        if (m !== lastMonth) {
          lastMonth = m;
          const name = new Date(t).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
          svg.append(el("text", { x: LEFT + c * (cell + GAP), y: 12 }, name));
        }
        const n = tasksOn(t);
        const rect = el("rect", {
          class: "cell", x: LEFT + c * (cell + GAP) - 1, y: TOP + r * (cell + GAP) - 1, width: cell + 2, height: cell + 2, rx: 4,
          style: `fill:var(--h${binOf(n)})`,
        });
        svg.append(rect);
        bindTip(rect, rect, n === 1 ? "1 task" : `${n} tasks`, fmtDay(t));
      }
    }
    return svg;
  }

  // ---------- numbers in the page ----------
  function setStat(key, value) {
    document.querySelectorAll(`[data-stat="${key}"]`).forEach((n) => { n.textContent = value; });
  }
  function derive() {
    const days = [];
    for (let t = RANGE.start; t <= RANGE.end; t += DAY) days.push([t, tasksOn(t)]);
    const weeks = new Map();
    for (const [t, n] of days) weeks.set(mondayOf(t), (weeks.get(mondayOf(t)) || 0) + n);
    let week = [RANGE.start, 0];
    for (const [mon, n] of weeks) if (n > week[1]) week = [mon, n];
    let day = [RANGE.start, 0];
    for (const [t, n] of days) if (n > day[1]) day = [t, n];
    return { days, active: days.filter(([, n]) => n > 0).length, week, day };
  }
  function fillStats(d) {
    if (!S) return;
    const up = S.longest_uptime;
    const set = {
      days_running: nf.format(S.days_running), tasks_total: nf.format(S.tasks_total), sentences: nf.format(S.sentences),
      commits: nf.format(S.commits), projects: nf.format(S.projects), backups: nf.format(S.backups),
      self_upgrades: nf.format(S.self_upgrades), uptime_days: nf.format(up.days),
      uptime_note: up.current ? "days in a row without a restart, and counting" : "days in a row without a restart",
      rollbacks: nf.format(S.rollbacks || 0),
      sentences_round: nf.format(Math.floor(S.sentences / 100) * 100),
      translation_cost: S.translation_cost_usd.toFixed(2),
      cost_per_sentence: `${((S.translation_cost_usd / Math.max(1, S.sentences)) * 100).toFixed(1)}¢`,
      active_days: nf.format(d.active), total_days: nf.format(d.days.length),
      week_total: nf.format(d.week[1]), week_label: weekLabel(d.week[0]),
      day_total: nf.format(d.day[1]), day_label: fmtMonthDay(d.day[0]),
      heat_note: "Each square is one day; darker means more tasks." +
        (isoOf(d.week[0]) === "2026-11-09" ? " The busy week in mid-November is when I had it build its own alert system." : ""),
      updated_long: fmtLong(dayMs(S.as_of)),
    };
    const ph = peakHour();
    if (ph !== null) set.peak_hour = hourLabel(ph);
    for (const [k, v] of Object.entries(set)) setStat(k, v);
    // If the nightly update stops (server down), say so instead of claiming it is running.
    if ((Date.now() - new Date(S.updated).getTime()) / DAY > 2) {
      $("#status").classList.add("stale");
      setStat("status_text", `Ran 24/7 from Sep 24, 2026 · last check-in ${fmtMonthDay(dayMs(S.as_of))}`);
    }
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
    chatAnswers().forEach((qa) => {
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
          const screen = lines.closest(".screen");
          screen.classList.add("talking");
          const chars = [...d.orig];
          for (let i = 1; i <= chars.length; i++) {
            l.orig.textContent = chars.slice(0, i).join("");
            await sleep(d.who === "them" ? 90 : 45);
          }
          screen.classList.remove("talking");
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

  // ---------- count-up numbers ----------
  function countUp() {
    if (STATIC) return;
    const run = (el) => {
      const final = el.textContent;
      const m = final.match(/^([^\d]*)([\d,]*\.?\d+)([\s\S]*)$/);
      if (!m) return;
      const decimals = (m[2].split(".")[1] || "").length;
      const target = parseFloat(m[2].replace(/,/g, ""));
      const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      const t0 = performance.now(), dur = 1300;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        el.textContent = k < 1 ? m[1] + fmt.format(target * e) + m[3] : final;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { io.unobserve(e.target); run(e.target); }
    }), { threshold: 0.6 });
    document.querySelectorAll(".count").forEach((el) => io.observe(el));
  }

  // ---------- "last night" ticker ----------
  function setupTicker() {
    const items = (S && Array.isArray(S.last_night) && S.last_night) || [];
    if (!items.length) return;
    const box = $("#ticker"), track = $("#ticker-track");
    const build = (hidden) => items.map((e) => {
      const it = h("span", "ticker-item");
      it.append(h("b", null, e.time), document.createTextNode(e.text));
      if (hidden) it.setAttribute("aria-hidden", "true");
      return it;
    });
    track.replaceChildren(...build(false));
    if (STATIC) box.classList.add("static");
    else track.append(...build(true)); // a second copy makes the loop seamless
    box.hidden = false;
  }

  // ---------- living hero: tilt, bubble pops, LED blinks ----------
  function restartAnim(node, cls) {
    node.classList.remove(cls);
    node.getBoundingClientRect();
    node.classList.add(cls);
  }
  function setupHero() {
    const art = $(".hero-art"), svg = art && art.querySelector("svg");
    if (!svg || STATIC) return;
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      art.addEventListener("pointermove", (e) => {
        const r = art.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        svg.style.transform = `perspective(900px) rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 14).toFixed(2)}deg)`;
      });
      art.addEventListener("pointerleave", () => { svg.style.transform = ""; });
    }
    const pops = [...svg.querySelectorAll(".pop-g")], leds = $("#leds");
    let i = 0;
    const beat = () => {
      if (document.hidden) return;
      restartAnim(pops[i++ % pops.length], "pop");
      restartAnim(leds, "blink");
    };
    setTimeout(() => { beat(); setInterval(beat, 3200); }, 900);
  }

  // ---------- 24-hour clock ----------
  const hourBin = (n, max) => (n === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((4 * n) / max))));
  function renderClock(width) {
    const size = Math.min(360, Math.max(250, width));
    const c = size / 2, rO = size * 0.36, rI = size * 0.245;
    const b = byHour() || new Array(24).fill(0);
    const max = Math.max(1, ...b);
    const svg = el("svg", { viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: "group",
      "aria-label": "Tasks per hour of the day on a 24-hour clock" });
    const pt = (r, hr) => { const a = (hr / 24) * 2 * Math.PI - Math.PI / 2; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
    const rn = rI - 11;
    const [nx1, ny1] = pt(rn, 22), [nx2, ny2] = pt(rn, 30);
    svg.append(el("path", { class: "night-arc", d: `M${nx1},${ny1} A${rn},${rn} 0 0 1 ${nx2},${ny2}` }));
    const [mx, my] = pt(rn - 15, 2);
    svg.append(el("text", { class: "small", x: mx, y: my + 4, "text-anchor": "middle" }, "night"));
    for (let hr = 0; hr < 24; hr++) {
      const n = b[hr] || 0;
      const [x0, y0] = pt(rO, hr + 0.04), [x1, y1] = pt(rO, hr + 0.96), [x2, y2] = pt(rI, hr + 0.96), [x3, y3] = pt(rI, hr + 0.04);
      const path = el("path", { class: "cell", style: `fill:var(--h${hourBin(n, max)})`,
        d: `M${x0},${y0} A${rO},${rO} 0 0 1 ${x1},${y1} L${x2},${y2} A${rI},${rI} 0 0 0 ${x3},${y3} Z` });
      svg.append(path);
      bindTip(path, path, n === 1 ? "1 task" : `${n} tasks`, `${hourLabel(hr)} – ${hourLabel((hr + 1) % 24)}`);
    }
    [[0, "12 AM"], [6, "6 AM"], [12, "12 PM"], [18, "6 PM"]].forEach(([hr, label]) => {
      const [x, y] = pt(rO + 24, hr);
      svg.append(el("text", { class: "hr", x, y: y + 4, "text-anchor": "middle" }, label));
    });
    [[3.5, "1"], [4.5, "2"], [5.25, "3"]].forEach(([hr, label]) => {
      const [x, y] = pt(rO + 10, hr);
      const g = el("g", { class: "marker" });
      g.append(el("circle", { cx: x, cy: y, r: 9 }), el("text", { x, y: y + 4, "text-anchor": "middle" }, label));
      svg.append(g);
    });
    const ph = peakHour();
    svg.append(el("text", { class: "big", x: c, y: c + 4, "text-anchor": "middle" }, ph === null ? "—" : hourLabel(ph)));
    svg.append(el("text", { class: "small", x: c, y: c + 24, "text-anchor": "middle" }, "busiest hour"));
    return svg;
  }

  // ---------- waveform ----------
  function setupWave() {
    const w = $("#wave");
    if (!w) return;
    for (let i = 0; i < 18; i++) {
      const bar = document.createElement("i");
      const amp = (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + 0.4))).toFixed(2);
      bar.style.setProperty("--amp", amp);
      bar.style.transform = `scaleY(${(amp * 0.55).toFixed(2)})`;
      bar.style.animationDelay = `${(-(i * 0.37) % 0.8).toFixed(2)}s`;
      w.append(bar);
    }
  }

  // ---------- boot ----------
  function boot() {
    const d = derive();
    fillStats(d);
    responsive($("#speed-plot"), renderSpeed);
    responsive($("#models-plot"), renderModels);
    responsive($("#heat-plot"), renderHeat);
    if (byHour()) {
      responsive($("#clock-plot"), renderClock);
      wireTable($("#clock"), makeTable(["Hour", "Tasks"], byHour().map((n, hr) => [`${hourLabel(hr)} – ${hourLabel((hr + 1) % 24)}`, String(n)]), [1]));
    } else {
      $("#clock").hidden = true;
    }

    wireTable($("#speed"), makeTable(
      ["Sentence", "Original", "After"],
      SPEED.map((d) => [`${d.group} (${d.detail})`, `${d.before.toFixed(2)} s`, `${d.after.toFixed(2)} s`]), [1, 2]));
    wireTable($("#models"), makeTable(
      ["Model", "Mistakes per 100 characters"],
      MODELS.map((m) => [m.picked ? `${m.name} (picked)` : m.name, m.value.toFixed(1)]), [1]));
    const rows = d.days.filter(([, n]) => n > 0).map(([t, n]) => [fmtLong(t), String(n)]);
    wireTable($("#activity"), makeTable(["Day", "Tasks"], rows, [1]));

    setupChat();
    setupWave();
    setupReplay();
    setupTicker();
    setupHero();
    countUp();
    addEventListener("scroll", hideTip, { passive: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
