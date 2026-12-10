// Opening animation: both fires spread on a real clock, driven by scroll (data/spread.json, built by make_intro.py).
// Each spot burns at the time NASA VIIRS satellites first detected fire there. Satellites pass about every 12 hours,
// so growth between passes is interpolated (it fills in from the area already burning). The rail at the bottom marks
// every satellite pass. Flames flicker while the section is on screen, unless the reader has "reduce motion" on.
(function () {
  const scroller = document.getElementById("intro-scroller");
  if (!scroller) return;

  // ---- timing (edit here) -------------------------------------------------------------------------------
  const CLOCK_END_AT = 0.88;          // scroll position (0-1) where the clock reaches the last detection
  const EASE = 1.7;                   // > 1 gives the first hours more scroll than the later days
  const OUTLINES_AT = [0.90, 0.97];   // final perimeters and acreage fade in
  // -------------------------------------------------------------------------------------------------------

  const canvas = scroller.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const clockEl = scroller.querySelector(".intro-clock");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let data = null, bg = null, fires = [], view = null, onScreen = false, running = false;
  let tStart = 0, tEnd = 0, t0ms = 0, passes = [], boxes = null, W = 0, Hh = 0, narrow = false;

  const clamp = v => Math.min(1, Math.max(0, v));
  const prog = () => {
    const r = scroller.getBoundingClientRect();
    return clamp(-r.top / (scroller.offsetHeight - window.innerHeight));
  };
  const minuteAt = p => tStart + (tEnd - tStart) * Math.pow(clamp(p / CLOCK_END_AT), EASE);
  const when = m => new Date(t0ms + m * 60000);
  const fmtClock = m => when(m).toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "short",
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const fmtShort = m => when(m).toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" });

  function setup() {
    t0ms = Date.parse(data.t0);
    fires = data.fires.map(f => {
      const g = f.grid;
      const raw = atob(g.arrival), bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const arr = new Uint16Array(bytes.buffer);           // minutes after t0, plus 1; 0 = outside
      const off = document.createElement("canvas");
      off.width = g.nx; off.height = g.ny;
      const phase = new Float32Array(arr.length);
      for (let i = 0; i < phase.length; i++) phase[i] = Math.random() * 6.283;
      let last = 0;
      for (let i = 0; i < arr.length; i++) if (arr[i] > last) last = arr[i];
      return { ...f, arr, last, off, octx: off.getContext("2d"), img: new ImageData(g.nx, g.ny), phase };
    });
    tStart = Math.min(...fires.map(f => f.ignition)) - 30;
    tEnd = Math.max(...fires.map(f => f.last)) + 60;
    passes = [...new Set(fires.flatMap(f => f.passes))].sort((a, b) => a - b);
    resize();
  }

  // ---- camera ---------------------------------------------------------------------------------------------
  function box(rings, mxf, myf) {
    const xs = rings.flat().map(c => c[0]), ys = rings.flat().map(c => c[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const mx = mxf * (x1 - x0), my = myf * (y1 - y0);
    return [x0 - mx, y0 - my, x1 + mx, y1 + my];
  }
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    W = canvas.clientWidth; Hh = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = Hh * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    narrow = W < 640;
    boxes = { both: box(data.fires.flatMap(f => f.outline), 0.12, 0.3),
              ...Object.fromEntries(data.fires.map(f => [f.name, box(f.outline, 0.15, 0.35)])) };
    draw(performance.now());
  }
  // wide screens show both fires throughout; phones follow the fire that is spreading, then pull back
  function camera(m) {
    const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const smooth = k => k * k * (3 - 2 * k);
    let b = boxes.both;
    if (narrow) {
      const eaton = fires.find(f => f.name === "Eaton");
      b = lerp(boxes.Palisades, boxes.Eaton, smooth(clamp((m - (eaton.ignition - 90)) / 90)));
      b = lerp(b, boxes.both, smooth(clamp((m - (eaton.ignition + 1200)) / 240)));
    }
    const s = Math.min(W / (b[2] - b[0]), Hh / (b[3] - b[1]));
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    view = { s, ox: W / 2 - cx * s, oy: Hh / 2 + cy * s, w: W, h: Hh };
  }
  const X = x => view.ox + x * view.s, Y = y => view.oy - y * view.s;

  function label(text, x, y, font, color) {
    ctx.font = font; ctx.fillStyle = color;
    const tw = ctx.measureText(text).width;
    ctx.fillText(text, Math.max(8, Math.min(x, view.w - tw - 8)), y);
  }

  // ---- fire colors by how long ago each spot ignited (minutes) -------------------------------------------
  function paintFire(f, m, t) {
    const d = f.img.data, a = f.arr, ph = f.phase;
    for (let i = 0; i < a.length; i++) {
      const k = i * 4;
      if (a[i] === 0) { d[k + 3] = 0; continue; }
      const age = m - (a[i] - 1);
      if (age < 0) { d[k + 3] = 0; continue; }
      const flick = reduceMotion ? 1 : 0.75 + 0.25 * Math.sin(t * 0.012 + ph[i]);
      if (age < 60) {                         // flame front: first hour
        d[k] = 255; d[k + 1] = 215 + 35 * flick; d[k + 2] = 120 * flick; d[k + 3] = 255;
      } else if (age < 300) {                 // burning: up to 5 hours
        d[k] = 255; d[k + 1] = 110 + 40 * flick; d[k + 2] = 20; d[k + 3] = 245;
      } else if (age < 900) {                 // cooling: up to 15 hours
        d[k] = 217; d[k + 1] = 51; d[k + 2] = 58; d[k + 3] = 230;
      } else {                                // burned, a few embers still glowing
        const ember = !reduceMotion && ph[i] > 6.2 ? 0.5 + 0.5 * Math.sin(t * 0.006 + ph[i] * 7) : 0;
        d[k] = 105 + 120 * ember; d[k + 1] = 26 + 40 * ember; d[k + 2] = 30; d[k + 3] = 215;
      }
    }
    f.octx.putImageData(f.img, 0, 0);
  }

  // ---- time rail: one tick per satellite pass, marker at the current time ---------------------------------
  function rail(m) {
    const note = scroller.querySelector(".intro-note");
    const x0 = 20, x1 = view.w - 20, y = (note ? note.offsetTop : view.h - 40) - 30;
    const X_ = mm => x0 + (x1 - x0) * (mm - tStart) / (tEnd - tStart);
    ctx.strokeStyle = "rgba(245,245,245,0.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    passes.forEach(pm => {
      ctx.strokeStyle = pm <= m ? "rgba(255,200,120,0.95)" : "rgba(245,245,245,0.45)";
      ctx.beginPath(); ctx.moveTo(X_(pm), y - 5); ctx.lineTo(X_(pm), y + 5); ctx.stroke();
    });
    ctx.font = "11.5px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillStyle = "#A9A9A9";
    for (let day = Math.ceil(tStart / 1440); day * 1440 <= tEnd; day++) {      // midnight labels
      const xm = X_(day * 1440);
      ctx.fillRect(xm, y - 2, 1, 4);
      ctx.fillText(when(day * 1440).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" }), xm + 3, y + 17);
    }
    ctx.fillText("ticks = satellite passes", x0, y - 10);
    ctx.fillStyle = "#FFD08A";
    ctx.beginPath(); ctx.arc(X_(m), y, 5, 0, 6.283); ctx.fill();
  }

  function draw(t) {
    if (!boxes) return;
    const p = prog(), m = minuteAt(p);
    camera(m);
    ctx.clearRect(0, 0, view.w, view.h);
    const [x0, y0, x1, y1] = data.extent;
    ctx.drawImage(bg, X(x0), Y(y1), (x1 - x0) * view.s, (y1 - y0) * view.s);
    clockEl.textContent = fmtClock(m);

    const oa = clamp((p - OUTLINES_AT[0]) / (OUTLINES_AT[1] - OUTLINES_AT[0]));
    const eatonIgn = fires.find(q => q.name === "Eaton").ignition;
    fires.forEach(f => {
      const g = f.grid;
      const gx = X(g.x0), gy = Y(g.y1), gw = g.nx * g.cell * view.s, gh = g.ny * g.cell * view.s;
      if (m >= f.ignition) {
        paintFire(f, m, t);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(f.off, gx, gy, gw, gh);
        if (m < f.last + 300) {              // glow while anything is still burning
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.filter = "blur(8px)";
          ctx.globalAlpha = 0.55;
          ctx.drawImage(f.off, gx, gy, gw, gh);
          ctx.restore();
        }
      }
      // point of origin: pulsing ring around ignition
      const ox = X(f.origin[0]), oy = Y(f.origin[1]);
      const near = clamp(1 - Math.abs(m - f.ignition) / 150);
      if (near > 0) {
        const pulse = reduceMotion ? 0.5 : (t * 0.002) % 1;
        ctx.strokeStyle = `rgba(255,215,140,${near * (1 - pulse)})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ox, oy, 6 + 22 * pulse, 0, 6.283); ctx.stroke();
        ctx.fillStyle = `rgba(255,235,180,${near})`;
        ctx.beginPath(); ctx.arc(ox, oy, 4, 0, 6.283); ctx.fill();
      }
      // label from ignition on (phones: only for the fire the camera is on)
      let la = clamp((m - f.ignition + 60) / 60) * (1 - oa);
      if (narrow && f.name === "Palisades" && m > eatonIgn - 90 && m < eatonIgn + 1200) la = 0;
      if (la > 0) {
        ctx.globalAlpha = la;
        label(f.name, ox + 12, oy - 22, "700 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "#F5F5F5");
        label(`discovered ${fmtShort(f.ignition)}`, ox + 12, oy - 6, "12.5px system-ui, -apple-system, Segoe UI, sans-serif", "#C9C9C9");
        ctx.globalAlpha = 1;
      }
      if (oa > 0) {                          // final perimeter and acreage
        ctx.globalAlpha = oa;
        ctx.strokeStyle = "#F5F5F5"; ctx.lineWidth = 1.3;
        f.outline.forEach(ring => {
          ctx.beginPath();
          ring.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)));
          ctx.closePath(); ctx.stroke();
        });
        const top = Math.min(...f.outline.flat().map(([, y]) => Y(y)));
        label(f.name, ox - 20, top - 22, "700 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "#F5F5F5");
        label(`${f.acres.toLocaleString()} acres`, ox - 20, top - 6, "12.5px system-ui, -apple-system, Segoe UI, sans-serif", "#C9C9C9");
        ctx.globalAlpha = 1;
      }
    });
    rail(m);
  }

  function loop(t) {
    draw(t);
    if (onScreen && !reduceMotion) requestAnimationFrame(loop);
    else running = false;
  }
  function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }

  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) kick(); }).observe(scroller);
  window.addEventListener("scroll", () => { if (reduceMotion) requestAnimationFrame(draw); }, { passive: true });
  window.addEventListener("resize", () => data && resize());

  bg = new Image();
  bg.onload = () => fetch(scroller.dataset.src).then(r => r.json()).then(d => { data = d; setup(); kick(); });
  bg.src = scroller.dataset.bg;
})();
