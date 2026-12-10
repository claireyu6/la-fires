// AUC explainer: AUC = the chance that, for a random pair of destroyed homes (one County records list as rebuilding,
// one not), the model gives the rebuilding home the higher score. Shown as 100 pairs, filled when ranked right.
// Two grids: pre-fire images only vs. 2026 images (random forest, whole block groups held out). data/auc.json.
// Dots fill in once when the panel scrolls into view (instantly under "reduce motion").
(function () {
  const panel = document.getElementById("auc-panel");
  if (!panel) return;
  const box = panel.querySelector(".auc-chart");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, a, parent) => {
    const e = document.createElementNS(NS, tag);
    Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v));
    if (parent) parent.appendChild(e);
    return e;
  };

  fetch(panel.dataset.src).then(r => r.json()).then(d => {
    const grids = [
      { label: "Pre-fire images only", auc: d.pre },
      { label: "2026 images", auc: d.post },
    ];
    const narrow = box.clientWidth < 560;
    const cell = narrow ? Math.min(20, Math.floor((box.clientWidth - 4) / 10)) : 17, gap = narrow ? 28 : 70, top = 58;
    const gw = cell * 10;
    const W = narrow ? gw : gw * 2 + gap, H = narrow ? top * 2 + gw * 2 + 56 + 24 : top + gw + 24;
    const svg = el("svg", { viewBox: `0 0 ${W + 2} ${H}`, width: "100%", style: `max-width:${(W + 2) * 1.6}px`,
                            role: "img", "aria-label": `Two grids of 100 pairs of homes. Pre-fire images only: ${Math.round(d.pre * 100)} of 100 pairs ranked correctly. 2026 images: ${Math.round(d.post * 100)} of 100. A coin flip would get 50.` });
    const dots = [];
    grids.forEach((g, gi) => {
      const ox = narrow ? 1 : gi * (gw + gap) + 1, oy = narrow ? gi * (top + gw + 56) : 0;
      const n = Math.round(g.auc * 100);
      const t1 = el("text", { x: ox, y: oy + 18, class: "auc-label" }, svg); t1.textContent = g.label;
      const t2 = el("text", { x: ox, y: oy + 44, class: "auc-num" }, svg);
      t2.textContent = `${n} of 100`;
      const t3 = el("text", { x: ox, y: oy + top + gw + 18, class: "auc-sub" }, svg);   // under the grid: never collides
      t3.textContent = `AUC ${g.auc.toFixed(2)}`;
      for (let i = 0; i < 100; i++) {
        const c = el("circle", { cx: ox + (i % 10) * cell + cell / 2, cy: oy + top + Math.floor(i / 10) * cell + cell / 2,
                                 r: cell * 0.36, class: "auc-dot" }, svg);
        dots.push({ c, on: i < n, order: i + gi * 100 });
      }
      // coin-flip line: halfway through the grid
      el("line", { x1: ox - 1, x2: ox + gw + 1, y1: oy + top + 5 * cell, y2: oy + top + 5 * cell, class: "auc-half" }, svg);
      const t4 = el("text", { x: ox + gw + 4, y: oy + top + 5 * cell + 4, class: "auc-sub" }, svg);
      if (!narrow && gi === 0) t4.textContent = "coin flip";
      if (narrow) t4.textContent = "";
    });
    box.appendChild(svg);

    const fill = () => dots.forEach(o => {
      const go = () => o.c.classList.toggle("on", o.on);
      reduceMotion ? go() : setTimeout(go, o.order * 9);
    });
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { fill(); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(box);
  });
})();
