// Scroll-driven clearance curves: share of lots cleared by income third, Kaplan-Meier (data/km.json).
// Scrolling through #km-scroller draws the curves month by month (January 2025 to November 2026); a cursor shows
// each group's value at the current month. The block-group permutation p-value appears once the curves are complete.
(function () {
  const scroller = document.getElementById("km-scroller");
  if (!scroller) return;
  const NS = "http://www.w3.org/2000/svg";
  const COL = ["#D9333A", "#8C8C8C", "#2E3035"];          // lower, middle, higher income (same as the figures)
  const DASH = ["8 4", "1.5 4", ""];                       // line style = second encoding besides color
  const INK = "#2E3035", MUTED = "#6B6B6B", GRID = "#E2E0DD";
  const ORDER = ["Eaton", "Palisades"];
  const monthEl = scroller.querySelector(".km-month");
  const panelsEl = scroller.querySelector(".km-panels");
  let data = null, panels = [];

  const fmtMonth = s => new Date(s + "-15").toLocaleString("en-US", { month: "long", year: "numeric" });
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };

  function build() {
    panelsEl.innerHTML = "";
    const narrow = panelsEl.clientWidth < 640;
    const W = narrow ? Math.floor(panelsEl.clientWidth) - 1 : Math.floor((panelsEl.clientWidth - 32) / 2) - 2;
    const H = narrow ? Math.min(250, window.innerHeight * 0.33) : Math.min(380, window.innerHeight * 0.55);
    const m = { l: 44, r: narrow ? 92 : 112, t: 50, b: 40 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b, nMonths = data.months.length - 1;
    const x = k => m.l + (k / nMonths) * iw, y = v => m.t + (1 - v) * ih;
    panels = ORDER.map(fire => {
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "presentation" }, panelsEl);
      const title = el("text", { x: 0, y: 18, "font-size": 16, "font-weight": 700, fill: INK,
        "font-family": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" }, svg);
      title.textContent = fire;
      const ptext = el("text", { x: 0, y: 36, "font-size": 12.5, fill: MUTED }, svg);
      [0, 0.25, 0.5, 0.75, 1].forEach(v => {
        el("line", { x1: m.l, x2: m.l + iw, y1: y(v), y2: y(v), stroke: GRID }, svg);
        const t = el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end", "font-size": 11.5, fill: MUTED }, svg);
        t.textContent = `${v * 100}%`;
      });
      [0, 6, 12, 18].forEach(k => {
        const t = el("text", { x: x(k), y: m.t + ih + 16, "text-anchor": "middle", "font-size": 11.5, fill: MUTED }, svg);
        t.textContent = k;
      });
      const xl = el("text", { x: m.l + iw / 2, y: H - 4, "text-anchor": "middle", "font-size": 12, fill: MUTED }, svg);
      xl.textContent = "Months after the fire";
      const cursor = el("line", { y1: m.t, y2: m.t + ih, stroke: INK, "stroke-width": 1 }, svg);
      const paths = COL.map((c, i) => el("path", { fill: "none", stroke: c, "stroke-width": 2.6,
        "stroke-dasharray": DASH[i], "stroke-linecap": "round" }, svg));
      const dots = COL.map(c => el("circle", { r: 4.5, fill: c, stroke: "#FFFFFF", "stroke-width": 2 }, svg));
      const labels = COL.map(() => el("text", { "font-size": 12.5, fill: INK }, svg));
      return { fire, x, y, ptext, cursor, paths, dots, labels };
    });
    update();
  }

  function update() {
    if (!panels.length) return;
    const r = scroller.getBoundingClientRect();
    const span = scroller.offsetHeight - window.innerHeight;
    const p = Math.min(1, Math.max(0, -r.top / span));
    const nMonths = data.months.length - 1;
    const pk = p * nMonths, k = Math.floor(pk);
    monthEl.textContent = `${fmtMonth(data.months[k])} · month ${k}`;
    panels.forEach(P => {
      const f = data.fires[P.fire];
      const ends = [];
      f.curves.forEach((c, i) => {
        let d = `M${P.x(0)},${P.y(c[0])}`;
        for (let j = 1; j <= k; j++) d += `H${P.x(j)}V${P.y(c[j])}`;
        d += `H${P.x(pk)}`;
        P.paths[i].setAttribute("d", d);
        P.dots[i].setAttribute("cx", P.x(pk));
        P.dots[i].setAttribute("cy", P.y(c[k]));
        ends.push({ i, v: c[k], yy: P.y(c[k]) });
      });
      // value labels beside the cursor, pushed apart so they never overlap
      ends.sort((a, b) => a.yy - b.yy);
      for (let j = 1; j < ends.length; j++) ends[j].yy = Math.max(ends[j].yy, ends[j - 1].yy + 15);
      ends.forEach(e => {
        const L = P.labels[e.i];
        L.setAttribute("x", P.x(pk) + 9);
        L.setAttribute("y", e.yy + 4);
        L.textContent = `${data.terciles[e.i].replace(" income", "")} ${Math.round(e.v * 100)}%`;
      });
      P.cursor.setAttribute("x1", P.x(pk));
      P.cursor.setAttribute("x2", P.x(pk));
      P.ptext.textContent = k === nMonths ? `income difference: p = ${f.p.toFixed(2)}` : "";
    });
  }

  fetch(scroller.dataset.src).then(r => r.json()).then(d => {
    data = d;
    build();
    window.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
    window.addEventListener("resize", build);
  });
})();
