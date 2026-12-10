// Scroll-driven rebuilding bars (data/rebuild.json): each part of the figure appears in sequence as you scroll.
// To change the order or timing, edit STAGES: each entry is [what appears, scroll position where it starts,
// where it is fully shown], positions from 0 (top of #rebuild-scroller) to 1 (bottom).
(function () {
  const scroller = document.getElementById("rebuild-scroller");
  if (!scroller) return;

  const STAGES = [
    ["axes",                 0.00, 0.04],
    ["Eaton bar 0",          0.04, 0.12],   // bar 0 = lower income, 1 = middle, 2 = higher
    ["Eaton bar 1",          0.12, 0.20],
    ["Eaton bar 2",          0.20, 0.28],
    ["Eaton error bars",     0.32, 0.38],
    ["Eaton County",         0.42, 0.48],
    ["Eaton p",              0.50, 0.54],
    ["Palisades bar 0",      0.58, 0.66],
    ["Palisades bar 1",      0.66, 0.74],
    ["Palisades bar 2",      0.74, 0.82],
    ["Palisades error bars", 0.86, 0.91],
    ["Palisades p",          0.93, 0.97],
  ];

  const NS = "http://www.w3.org/2000/svg";
  const COL = ["#D9333A", "#8C8C8C", "#2E3035"];          // lower, middle, higher income (same as the figures)
  const HATCH = ["diag", "dots", null];                    // second encoding besides color
  const INK = "#2E3035", MUTED = "#6B6B6B", GRID = "#E2E0DD";
  const FIRES = ["Eaton", "Palisades"];
  const holder = scroller.querySelector(".rebuild-chart");
  let data = null, parts = null;

  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const ease = t => 1 - Math.pow(1 - t, 3);
  function progress(name, p) {
    const s = STAGES.find(d => d[0] === name);
    return s ? Math.min(1, Math.max(0, (p - s[1]) / (s[2] - s[1]))) : 1;
  }

  function build() {
    holder.innerHTML = "";
    const narrow = holder.clientWidth < 640;
    const W = Math.floor(holder.clientWidth) - 1;
    const H = Math.round(narrow ? Math.min(420, window.innerHeight * 0.6) : Math.min(460, window.innerHeight * 0.62));
    const m = { l: 48, r: 10, t: 28, b: narrow ? 70 : 56 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b, ymax = 0.7;
    const y = v => m.t + (1 - v / ymax) * ih;
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "presentation" }, holder);

    // hatch patterns
    const defs = el("defs", {}, svg);
    const pd = el("pattern", { id: "h-diag", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 7, height: 7, fill: COL[0] }, pd);
    el("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: "#FFFFFF", "stroke-width": 2, "stroke-opacity": 0.7 }, pd);
    const pdt = el("pattern", { id: "h-dots", width: 6, height: 6, patternUnits: "userSpaceOnUse" }, defs);
    el("rect", { width: 6, height: 6, fill: COL[1] }, pdt);
    el("circle", { cx: 3, cy: 3, r: 1.2, fill: "#FFFFFF", "fill-opacity": 0.8 }, pdt);

    const axes = el("g", {}, svg);
    [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].forEach(v => {
      el("line", { x1: m.l, x2: m.l + iw, y1: y(v), y2: y(v), stroke: GRID }, axes);
      const t = el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end", "font-size": 11.5, fill: MUTED }, axes);
      t.textContent = `${Math.round(v * 100)}%`;
    });
    const yl = el("text", { x: 0, y: 14, "font-size": 12, fill: MUTED }, axes);
    yl.textContent = narrow ? "Homes being rebuilt, 2026 (10 m model)" : "Destroyed homes being rebuilt, 2026 (10 m satellite model)";

    const groupW = iw / 2, barW = Math.min(70, groupW / 4.2), gap = barW * 0.18;
    const fires = {};
    FIRES.forEach((fire, fi) => {
      const f = data.fires[fire];
      const cx = m.l + groupW * (fi + 0.5);
      const g = { bars: [], vals: [], err: el("g", { opacity: 0 }, svg), county: el("g", { opacity: 0 }, svg) };
      const name = el("text", { x: cx, y: H - (narrow ? 44 : 30), "text-anchor": "middle", "font-size": 15, "font-weight": 700, fill: INK,
        "font-family": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", opacity: 0 }, svg);
      name.textContent = fire;
      g.name = name;
      g.p = el("text", { x: cx, y: H - (narrow ? 26 : 12), "text-anchor": "middle", "font-size": 12.5, fill: MUTED, opacity: 0 }, svg);
      if (narrow) {   // two short lines on phones
        el("tspan", { x: cx }, g.p).textContent = `${f.homes.toLocaleString()} homes`;
        el("tspan", { x: cx, dy: 16 }, g.p).textContent = `p = ${f.p.toFixed(2)}`;
      } else {
        g.p.textContent = `${f.homes.toLocaleString()} homes · income difference p = ${f.p.toFixed(2)}`;
      }
      f.share.forEach((v, j) => {
        const x = cx + (j - 1) * (barW + gap) - barW / 2;
        g.bars.push(el("rect", { x, width: barW, y: y(0), height: 0, rx: 3,
          fill: HATCH[j] ? `url(#h-${HATCH[j]})` : COL[j] }, svg));
        g.vals.push(el("text", { x: x + barW / 2, "text-anchor": "middle", "font-size": 12.5, fill: INK, opacity: 0 }, svg));
        const xm = x + barW / 2;
        el("line", { x1: xm, x2: xm, y1: y(f.lo[j]), y2: y(f.hi[j]), stroke: INK, "stroke-width": 1.4 }, g.err);
        [f.lo[j], f.hi[j]].forEach(e => el("line", { x1: xm - 5, x2: xm + 5, y1: y(e), y2: y(e), stroke: INK, "stroke-width": 1.4 }, g.err));
        if (f.county[j] !== null) {
          el("line", { x1: x - 3, x2: x + barW + 3, y1: y(f.county[j]), y2: y(f.county[j]), stroke: INK, "stroke-width": 3 }, g.county);
        }
      });
      if (!narrow && f.county.some(c => c !== null)) {   // on phones the legend names the County marks
        const c = el("text", { x: cx + 1.5 * (barW + gap) + 6, y: y(Math.max(...f.county.filter(v => v !== null))) + 4,
          "font-size": 11.5, fill: INK }, g.county);
        c.textContent = "County records";
      }
      fires[fire] = g;
    });
    parts = { axes, fires, y, ymax };
    update();
  }

  function update() {
    if (!parts) return;
    const r = scroller.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / (scroller.offsetHeight - window.innerHeight)));
    parts.axes.setAttribute("opacity", progress("axes", p));
    FIRES.forEach(fire => {
      const f = data.fires[fire], g = parts.fires[fire];
      g.name.setAttribute("opacity", Math.min(1, progress(`${fire} bar 0`, p) * 3));
      f.share.forEach((v, j) => {
        const t = ease(progress(`${fire} bar ${j}`, p));
        const top = parts.y(v * t);
        g.bars[j].setAttribute("y", top);
        g.bars[j].setAttribute("height", parts.y(0) - top);
        // once the error bars appear, the value label slides up above the whisker
        const e = progress(`${fire} error bars`, p);
        g.vals[j].setAttribute("y", top - 6 + (parts.y(f.hi[j]) - top) * e);
        g.vals[j].setAttribute("opacity", t > 0 ? 1 : 0);
        g.vals[j].textContent = `${Math.round(v * t * 100)}%`;
      });
      g.err.setAttribute("opacity", progress(`${fire} error bars`, p));
      g.county.setAttribute("opacity", progress(`${fire} County`, p));
      g.p.setAttribute("opacity", progress(`${fire} p`, p));
    });
  }

  fetch(scroller.dataset.src).then(r => r.json()).then(d => {
    data = d;
    build();
    window.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
    window.addEventListener("resize", build);
  });
})();
