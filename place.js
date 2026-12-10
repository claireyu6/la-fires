// Opening "place" scroller: a drawn Altadena street before the fire, wiped to after; the drawing fades into the real
// aerial photo of the same block; then the camera pulls back through satellite images to both burn scars.
// Images and extents: data/place.json (make_place.py) and the drawings (make_cartoon.py, or your own: set
// data-before / data-after on #place-scroller). Everything is driven by scroll; nothing animates on its own.
(function () {
  const scroller = document.getElementById("place-scroller");
  if (!scroller) return;

  // ---- timing: scroll positions 0 (top of #place-scroller) to 1 (bottom) --------------------------------
  const WIPE = [0.10, 0.34];       // drawing: before -> after
  const TO_PHOTO = [0.40, 0.50];   // drawing fades into the aerial photo
  const ZOOM = [0.53, 0.92];       // camera pulls back from the block to both fires
  // -------------------------------------------------------------------------------------------------------

  const canvas = scroller.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const capEl = scroller.querySelector(".place-caption");
  const titleEl = scroller.querySelector(".place-title");
  const [d0El, d1El] = scroller.querySelectorAll(".place-title .date");
  let data = null, img = {}, W = 0, Hh = 0, narrow = false, queued = false;

  const clamp = v => Math.min(1, Math.max(0, v));
  const ramp = (p, [a, b]) => clamp((p - a) / (b - a));
  const smooth = k => k * k * (3 - 2 * k);
  const prog = () => {
    const r = scroller.getBoundingClientRect();
    return clamp(-r.top / (scroller.offsetHeight - window.innerHeight));
  };
  const fmtMonth = s => new Date(s + "T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const fmtDate = s => new Date(s + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  function load(src) {
    return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    W = canvas.clientWidth; Hh = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = Hh * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    narrow = W < 640;
    draw();
  }

  // ---- the drawing (fills the width on wide screens; on phones it is taller than wide, so it pans) --------
  function drawing(p, alpha) {
    const b = img.before, a = img.after;
    let s = Math.max(W / b.width, Hh / b.height);                  // cover
    if (narrow) s = (Hh * 0.6) / b.height;
    const dw = b.width * s, dh = b.height * s;
    const pan = narrow ? smooth(clamp(p / TO_PHOTO[0])) : 0.5;     // phones: walk down the street
    const x0 = (W - dw) * pan, y0 = (Hh - dh) / 2;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#2E3035"; ctx.fillRect(0, 0, W, Hh);
    ctx.drawImage(b, x0, y0, dw, dh);
    const wx = W * smooth(ramp(p, WIPE));
    if (wx > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, wx, Hh); ctx.clip();
      ctx.fillRect(0, 0, wx, Hh);
      ctx.drawImage(a, x0, y0, dw, dh);
      ctx.restore();
      if (wx < W) {
        ctx.strokeStyle = "rgba(245,245,245,0.6)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(wx, 0); ctx.lineTo(wx, Hh); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---- photo and satellite layers --------------------------------------------------------------------------
  function camera(k) {
    const sb = data.street_box, rb = data.region_box;
    const s0 = Math.max(W / (sb[2] - sb[0]), Hh / (sb[3] - sb[1]));                // block fills the screen
    const s1 = narrow ? Math.min(W / (rb[2] - rb[0]), Hh / (rb[3] - rb[1])) * 1.3
                     : Math.max(W / (rb[2] - rb[0]), Hh / (rb[3] - rb[1]));      // fill the screen
    const s = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * k);
    const u = (1 / s - 1 / s0) / (1 / s1 - 1 / s0);                                 // keeps the block on screen
    const c0 = data.street, c1 = [(rb[0] + rb[2]) / 2, (rb[1] + rb[3]) / 2];
    const cx = c0[0] + (c1[0] - c0[0]) * u, cy = c0[1] + (c1[1] - c0[1]) * u;
    return { s, X: x => W / 2 + (x - cx) * s, Y: y => Hh / 2 - (y - cy) * s };
  }

  function photos(p) {
    const k = smooth(ramp(p, ZOOM));
    const v = camera(k);
    ctx.fillStyle = "#2E3035"; ctx.fillRect(0, 0, W, Hh);
    ctx.imageSmoothingEnabled = true;
    data.layers.forEach(L => {
      const [x0, y0, x1, y1] = L.extent;
      ctx.drawImage(img[L.src], v.X(x0), v.Y(y1), (x1 - x0) * v.s, (y1 - y0) * v.s);
    });
    if (k < 0.05) {                                    // the unfeathered photo while the block fills the screen
      const [x0, y0, x1, y1] = data.street_box;
      ctx.globalAlpha = 1 - k / 0.05;
      ctx.drawImage(img.aerial, v.X(x0), v.Y(y1), (x1 - x0) * v.s, (y1 - y0) * v.s);
      ctx.globalAlpha = 1;
    }
    // where the street is, once the block gets small
    const [bx0, by0, bx1, by1] = data.street_box;
    const bw = (bx1 - bx0) * v.s;
    const ring = clamp((140 - bw) / 80);
    if (ring > 0) {
      const sx = v.X(data.street[0]), sy = v.Y(data.street[1]);
      ctx.globalAlpha = ring;
      ctx.strokeStyle = "#F5F5F5"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(7, bw / 2), 0, 6.283); ctx.stroke();
      const lab = scroller.dataset.label || "";
      ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillStyle = "#F5F5F5"; ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 6;
      const tw = ctx.measureText(lab).width;
      const r0 = Math.max(7, bw / 2);
      if (sx + r0 + 8 + tw < W - 8) ctx.fillText(lab, sx + r0 + 8, sy + 4);       // right of the ring
      else ctx.fillText(lab, Math.max(8, Math.min(sx - tw / 2, W - tw - 8)), sy - r0 - 8);   // or above it
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }
    const pl = clamp((k - 0.8) / 0.15);                // town names at the end
    if (pl > 0) {
      ctx.globalAlpha = pl;
      ctx.font = "600 14px system-ui, -apple-system, Segoe UI, sans-serif";
      ctx.fillStyle = "#F5F5F5"; ctx.shadowColor = "rgba(0,0,0,0.85)"; ctx.shadowBlur = 6;
      data.places.forEach(q => {
        if (q.name === "Altadena" && ring > 0) return;   // the ring label already marks Altadena
        const tw = ctx.measureText(q.name).width;
        ctx.fillText(q.name, Math.max(8, Math.min(v.X(q.xy[0]) - tw / 2, W - tw - 8)), v.Y(q.xy[1]));
      });
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }
    return k;
  }

  function draw() {
    queued = false;
    if (!data || !W) return;
    const p = prog();
    const f = smooth(ramp(p, TO_PHOTO));               // 0 = drawing, 1 = photo
    let k = 0;
    if (f > 0) k = photos(p);
    if (f < 1) drawing(p, 1 - f);
    // title over the drawing: the date cross-fades from before to after during the wipe
    const w = ramp(p, WIPE);
    titleEl.style.opacity = 1 - f;
    d0El.style.opacity = clamp((0.6 - w) / 0.3);
    d1El.style.opacity = clamp((w - 0.4) / 0.3);
    const photoCap = `Aerial photo of the same block, ${fmtDate(data.aerial.date)}. Esri World Imagery Wayback (Esri, Vantor, Earthstar Geographics, GIS User Community).`;
    // once the camera pulls back, two sources with two dates are on screen at once, so name both
    const zoomCap = `Center: aerial photos, ${fmtMonth(data.aerial.date)} (Esri World Imagery Wayback; Esri, Vantor, Earthstar Geographics, GIS User Community). ` +
      `Surroundings: Copernicus Sentinel-2 satellite images, January-February 2025, just after the fires (via Google Earth Engine).`;
    capEl.textContent = f < 0.5 ? "Illustration" + (scroller.dataset.drawn ? `: ${scroller.dataset.drawn}` : "")
      : k < 0.05 ? photoCap : zoomCap;
    if (data.stand_in) {                               // reminder until the street is chosen
      ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const t = narrow ? "STAND-IN STREET (make_place.py)" : "STAND-IN LOCATION: set STREET_LONLAT in make_place.py";
      const tw = ctx.measureText(t).width, tx = Math.max(8, W - tw - 12);
      ctx.fillStyle = "rgba(46,48,53,0.85)"; ctx.fillRect(tx - 6, Hh - 30, tw + 12, 22);
      ctx.fillStyle = "#D9333A";
      ctx.fillText(t, tx, Hh - 14);
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };

  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", () => data && resize());

  fetch(scroller.dataset.src).then(r => r.json()).then(async d => {
    data = d;
    const srcs = [...d.layers.map(L => L.src), d.aerial.src];
    const [before, after, ...rest] = await Promise.all([scroller.dataset.before, scroller.dataset.after, ...srcs].map(load));
    img.before = before; img.after = after;
    srcs.forEach((s, i) => { img[s] = rest[i]; });
    img.aerial = img[d.aerial.src];
    d0El.textContent = fmtMonth(d.aerial.before_date);      // dates of the two aerial photos of this block
    d1El.textContent = fmtMonth(d.aerial.date);
    resize();
  });
})();
