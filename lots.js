// Scroll-driven unit chart: one dot per burned 30 m pixel (8,388), red = debris, gray = cleared.
// Scrolling through #lots-scroller moves the month forward from January 2025 to November 2026, and the page
// background shifts from charcoal to light as the share cleared rises.
// Also: sections with class .dark-section switch the page to the dark theme while they are on screen.
(function () {
  const RED = "#D9333A", GRAY = "#B0B0B0";
  const DARK = [46, 48, 53], LIGHT = [243, 242, 240];          // charcoal, paper (same as styles.css)
  const FIRE_ORDER = [1, 0];                                    // Palisades, then Eaton (as in the maps)

  // ------------------------------------------------------------ dark sections
  const darkSections = document.querySelectorAll('.dark-section');
  const visibleDark = new Set();
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => e.isIntersecting ? visibleDark.add(e.target) : visibleDark.delete(e.target));
    document.body.classList.toggle("theme-dark", visibleDark.size > 0);
  }, { rootMargin: "-45% 0px -45% 0px" });
  darkSections.forEach(s => io.observe(s));

  // ------------------------------------------------------------ unit chart
  const scroller = document.getElementById("lots-scroller");
  if (!scroller) return;
  const canvas = scroller.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const monthEl = scroller.querySelector(".lots-month");
  const statEls = scroller.querySelectorAll(".lots-stat");
  let data = null, layout = null, lastMonth = null;

  const fmtMonth = s => new Date(s + "-15").toLocaleString("en-US", { month: "long", year: "numeric" });

  function buildLayout() {
    const w = canvas.clientWidth, narrow = w < 640;
    const dot = narrow ? 2 : 5, gap = 1, step = dot + gap;
    const panelGap = narrow ? 0 : 36, labelH = narrow ? 16 : 18, bandGap = narrow ? 6 : 10, titleH = narrow ? 22 : 26;
    const cols = narrow ? 1 : 2;
    const panelW = (w - panelGap * (cols - 1)) / cols;
    const perRow = Math.floor(panelW / step);
    const dots = [];
    let maxY = 0, panelY = 0;
    FIRE_ORDER.forEach((f, pi) => {
      const x0 = narrow ? 0 : pi * (panelW + panelGap);
      let y = (narrow ? panelY : 0) + titleH;
      const labels = [];
      for (let t = 0; t < 3; t++) {
        const lots = data.lots.filter(d => d[0] === f && d[1] === t);
        labels.push({ x: x0, y: y + 12, text: `${data.terciles[t]} (${lots.length.toLocaleString()})` });
        y += labelH;
        lots.forEach((d, i) => dots.push({ x: x0 + (i % perRow) * step, y: y + Math.floor(i / perRow) * step, m: d[2], f }));
        y += Math.ceil(lots.length / perRow) * step + bandGap;
      }
      dots.labels = (dots.labels || []).concat(labels);
      dots.titles = (dots.titles || []).concat([{ x: x0, y: (narrow ? panelY : 0) + 18, text: data.fires[f] }]);
      maxY = Math.max(maxY, y);
      panelY = y + 16;
    });
    return { dots, dot, height: Math.ceil(maxY) };
  }

  function resize() {
    if (!data) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.style.height = "auto";
    layout = buildLayout();
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = layout.height * dpr;
    canvas.style.height = layout.height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lastMonth = null;
    update();
  }

  function draw(month, ink) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const s = layout.dot;
    layout.dots.forEach(d => {
      ctx.fillStyle = d.m >= 0 && d.m <= month ? GRAY : RED;
      ctx.fillRect(d.x, d.y, s, s);
    });
    ctx.fillStyle = ink;
    ctx.font = "600 16px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    layout.dots.titles.forEach(t => ctx.fillText(t.text, t.x, t.y));
    ctx.font = "13px system-ui, -apple-system, Segoe UI, sans-serif";
    layout.dots.labels.forEach(l => ctx.fillText(l.text, l.x, l.y));
  }

  function update() {
    if (!layout) return;
    const r = scroller.getBoundingClientRect();
    const span = scroller.offsetHeight - window.innerHeight;
    const p = Math.min(1, Math.max(0, -r.top / span));
    const month = Math.min(data.months.length - 1, Math.floor(p * data.months.length));
    // share cleared by fire at this month
    const share = [0, 1].map(f => {
      const lots = data.lots.filter(d => d[0] === f);
      return lots.filter(d => d[2] >= 0 && d[2] <= month).length / lots.length;
    });
    const all = data.lots.filter(d => d[2] >= 0 && d[2] <= month).length / data.lots.length;
    // background: charcoal -> paper as lots are cleared (only while the chart is on screen)
    const onScreen = r.top < window.innerHeight * 0.5 && r.bottom > window.innerHeight * 0.5;
    const k = Math.min(1, all / 0.85);
    const bg = DARK.map((c, i) => Math.round(c + (LIGHT[i] - c) * k));
    const ink = k > 0.55 ? "#2E3035" : "#F5F5F5";
    if (onScreen) {
      document.body.style.backgroundColor = `rgb(${bg.join(",")})`;
      document.body.classList.toggle("lots-ink-dark", k > 0.55);
      document.body.classList.add("lots-active");
    } else if (document.body.classList.contains("lots-active")) {
      document.body.style.backgroundColor = "";
      document.body.classList.remove("lots-active", "lots-ink-dark");
    }
    scroller.style.color = ink;
    if (month !== lastMonth || onScreen) {
      monthEl.textContent = fmtMonth(data.months[month]);
      statEls.forEach(el => {
        const f = +el.dataset.fire;
        el.textContent = `${data.fires[f]}: ${Math.round(share[f] * 100)}% cleared`;
      });
      draw(month, ink);
      lastMonth = month;
    }
  }

  fetch(scroller.dataset.src).then(r => r.json()).then(d => {
    data = d;
    resize();
    window.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
    window.addEventListener("resize", resize);
  });
})();
