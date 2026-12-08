/* ============================================================
   FANTA-ACCADEMIA · ANIMAZIONI NATALIZIE TEMPORANEE
   Modulo isolato: si attiva solo se CURRENT_EVENT.christmasAnimations === true.
   Per disattivare tutto a gennaio basta mettere christmasAnimations: false in data.js
   (e comunque dopo il 6 gennaio 2027 si spegne da solo).

   Natale 2026 · proposta 5 "Paesaggio & riflessi":
   - fiocchi di cristallo che scendono (interruttore "Neve" nel menu dell'avatar);
   - paesaggio innevato dietro la pagina Evento;
   - neve posata sul palco e sulle caselle del Calendario;
   - lucine a ondina che cambiano colore, con riflesso sul palco.
   Le decorazioni sono aggiunte DOPO che l'app ha disegnato la pagina: l'app non sa
   nulla di loro, quindi togliendo questo file (e christmas.css) tutto torna com'era.
   ============================================================ */
(function (root) {
  const SNOW_OFF_KEY = 'qs_snow_off';
  // Fiocchi: 18 sul telefono, di più sugli schermi larghi (altrimenti sul computer sembrano pochi e sparsi)
  const FLAKE_MIN = 18, FLAKE_MAX = 44, FLAKE_EVERY_PX = 26;
  // Spegnimento automatico: dopo l'Epifania tutto torna normale anche se nessuno tocca data.js
  const LAST_DAY = '2027-01-06';

  const FLAKE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2.2 2.2M12 2l2.2 2.2M12 22l-2.2-2.2M12 22l2.2-2.2M3.3 7l.8 3M3.3 7l3-.8M20.7 17l-.8-3M20.7 17l-3 .8M3.3 17l3 .8M3.3 17l.8-3M20.7 7l-3-.8M20.7 7l-.8 3"/></svg>';
  const HUE = ['#ff4f2e', '#ffd23f', '#7be38f', '#8fd3ff', '#ff8fd6'];

  function isActive() {
    if (typeof CURRENT_EVENT === 'undefined' || !CURRENT_EVENT || !CURRENT_EVENT.christmasAnimations) return false;
    const until = new Date(`${CURRENT_EVENT.christmasUntil || LAST_DAY}T23:59:59`);
    return isNaN(until) || Date.now() <= until.getTime();
  }

  function isSnowEnabled() {
    try { return root.localStorage.getItem(SNOW_OFF_KEY) !== '1'; } catch (e) { return true; }
  }

  function applyAttrs() {
    const doc = root.document;
    if (!doc || !doc.documentElement) return;
    if (isActive()) doc.documentElement.setAttribute('data-qs-xmas', 'on');
    else doc.documentElement.removeAttribute('data-qs-xmas');

    if (isActive() && isSnowEnabled()) doc.documentElement.removeAttribute('data-qs-snow');
    else doc.documentElement.setAttribute('data-qs-snow', 'off');
  }

  // Numero pseudo-casuale stabile: ogni casella ha sempre la stessa forma di neve
  const seeded = (seed, k) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const f = v => v.toFixed(1);

  // ---------- Fiocchi di cristallo (3 profondità: lontani piccoli e sfocati, vicini grandi) ----------

  function mountSnow() {
    const doc = root.document;
    if (!doc || !doc.body || !isActive()) return;
    if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (doc.getElementById('qsSnowLayer')) return;

    const layer = doc.createElement('div');
    layer.id = 'qsSnowLayer';
    layer.className = 'qs-snow';
    layer.setAttribute('aria-hidden', 'true');

    const rnd = (i, a, b, m) => a + ((i * m) % 97) / 97 * (b - a);
    let html = '';
    const width = Math.max(root.innerWidth || 0, (doc.documentElement && doc.documentElement.clientWidth) || 0) || 375;
    const count = Math.round(Math.min(FLAKE_MAX, Math.max(FLAKE_MIN, width / FLAKE_EVERY_PX)));
    for (let i = 0; i < count; i++) {
      const depth = i % 3;
      html += `<span class="qs-snow-flake" style="--sx:${f(rnd(i, 2, 94, 37))}vw;--sz:${[9, 14, 20][depth]}px;`
        + `--so:${[0.55, 0.8, 0.95][depth]};--sb:${[1.2, 0.3, 0][depth]}px;--sd:${[17, 13, 10][depth] + (i % 4)}s;`
        + `--sl:-${f(rnd(i, 0, 16, 53))}s;--sw:${(i % 2 ? 1 : -1) * (3 + depth * 2)}px">${FLAKE_SVG}</span>`;
    }
    layer.innerHTML = html;
    doc.body.appendChild(layer);
  }

  // ---------- Paesaggio innevato (visibile solo sulla pagina Evento) ----------

  function pine(x, y, s, cls) {
    return `<polygon class="tree ${cls}" points="${x},${y - 30 * s} ${x - 9 * s},${y - 14 * s} ${x - 4 * s},${y - 14 * s} ${x - 12 * s},${y} ${x + 12 * s},${y} ${x + 4 * s},${y - 14 * s} ${x + 9 * s},${y - 14 * s}"/>`;
  }

  function mountScene() {
    const doc = root.document;
    if (!doc || !doc.body || !isActive() || doc.getElementById('qsXmasScene')) return;
    const trees = [pine(40, 268, 1.1, ''), pine(70, 262, 0.8, ''), pine(300, 250, 1.2, ''), pine(330, 258, 0.9, ''), pine(205, 276, 0.7, ''),
      pine(22, 330, 1.6, 'n'), pine(352, 322, 1.8, 'n'), pine(120, 338, 1.2, 'n'), pine(262, 342, 1.3, 'n')].join('');
    const scene = doc.createElement('div');
    scene.id = 'qsXmasScene';
    scene.className = 'qs-xmas-scene';
    scene.setAttribute('aria-hidden', 'true');
    // Due disegni: stretto per il telefono, largo per tablet e computer (il CSS mostra quello giusto)
    const wideBack = [[40, 268, 1.1], [75, 262, 0.8], [190, 255, 1], [300, 252, 1.2], [335, 258, 0.9], [470, 262, 1], [615, 258, 1.1],
      [700, 266, 0.8], [830, 262, 1.2], [955, 270, 0.9], [1010, 264, 1.1], [1150, 256, 1], [1265, 258, 1.2], [1300, 264, 0.8],
      [1425, 262, 1], [1540, 266, 1.1], [1575, 270, 0.8]].map(([x, y, sc]) => pine(x, y, sc, '')).join('');
    const wideFront = [[22, 334, 1.6], [125, 340, 1.2], [265, 344, 1.3], [355, 330, 1.8], [520, 338, 1.4], [700, 342, 1.2],
      [885, 336, 1.6], [1080, 344, 1.3], [1250, 340, 1.5], [1385, 334, 1.7], [1480, 342, 1.2], [1578, 332, 1.8]]
      .map(([x, y, sc]) => pine(x, y, sc, 'n')).join('');
    scene.innerHTML = `<svg class="narrow" viewBox="0 0 375 400" preserveAspectRatio="xMidYMax slice">
      <path class="far" d="M0 250 Q60 170 130 215 T260 190 T375 225 V400 H0Z"/>
      <path class="mid" d="M0 290 Q90 235 180 275 T375 262 V400 H0Z"/>
      ${trees}
      <path class="near" d="M0 335 Q110 300 200 330 T375 318 V400 H0Z"/></svg>
      <svg class="wide" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice">
      <path class="far" d="M0 240 Q120 160 260 205 T520 185 T780 215 T1040 180 T1300 210 T1600 190 V400 H0Z"/>
      <path class="mid" d="M0 290 Q160 235 330 272 T660 262 T990 280 T1320 258 T1600 275 V400 H0Z"/>
      ${wideBack}${wideFront}
      <path class="near" d="M0 338 Q200 300 400 330 T800 322 T1200 334 T1600 318 V400 H0Z"/></svg>`;
    doc.body.insertBefore(scene, doc.body.firstChild);
  }

  // ---------- Neve posata: "coperta" irregolare che avvolge la parte alta ----------
  // w = larghezza esterna reale dell'elemento (px). L'SVG è 1:1 in pixel, così la neve non si deforma.
  // Coordinate: il bordo esterno dell'elemento sta a x=4…W-4 e il suo lato alto a y=12.
  let clipCount = 0;
  function capSVG(w, seed, opt = {}) {
    const R = opt.r || 16, D = opt.drape || 7, r = k => seeded(seed, k), j = (k, a) => (r(k) - 0.5) * 2 * a;
    const W = w + 8, H = 40, x0 = 4, x1 = W - 4, yT = 12, k = 0.58;
    const T = 6 + j(1, 0.6);                                   // spessore medio sopra
    const ySL = yT + 19 + r(2) * 8, ySR = yT + 19 + r(3) * 8;  // un lato scende più dell'altro
    const oL = 2.4 + r(4) * 1.4, oR = 2.4 + r(5) * 1.4;        // spessore esterno dei lati
    const tL = 3 + r(6) * 0.8, tR = 3 + r(7) * 0.8;            // raggio delle punte
    const topL = yT - T + j(8, 0.9), topR = yT - T + j(9, 0.9);
    // Bordo esterno: punta sinistra → su lungo il lato → angolo → rigonfiamenti → angolo → giù → punta destra
    let d = `M${f(x0 - oL + 2 * tL)} ${f(ySL)} A${f(tL)} ${f(tL)} 0 0 1 ${f(x0 - oL)} ${f(ySL)} L${f(x0 - oL)} ${yT + R}`;
    d += ` C${f(x0 - oL)} ${f(yT + R - (R + T) * (k + j(10, 0.08)))} ${f(x0 + R - (R + oL) * k)} ${f(topL)} ${f(x0 + R)} ${f(topL)}`;
    const len = (x1 - R) - (x0 + R), n = Math.max(2, Math.round(len / 32));
    const wts = Array.from({ length: n }, (_, i) => 0.6 + r(i + 11) * 0.9), sum = wts.reduce((a, b) => a + b, 0);
    let xa = x0 + R, ya = topL;
    wts.forEach((wt, i) => {
      const st = len * wt / sum, xb = xa + st, yb = i === n - 1 ? topR : yT - T + j(i + 31, 0.9);
      const amp = 0.3 + r(i + 51) * 2.1, sk = j(i + 71, 0.12);
      d += ` C${f(xa + st * (0.3 + sk))} ${f(Math.min(ya, yb) - amp)} ${f(xb - st * (0.3 - sk))} ${f(Math.min(ya, yb) - amp * (0.7 + r(i + 91) * 0.5))} ${f(xb)} ${f(yb)}`;
      xa = xb; ya = yb;
    });
    d += ` C${f(x1 - R + (R + oR) * k)} ${f(topR)} ${f(x1 + oR)} ${f(yT + R - (R + T) * (k + j(12, 0.08)))} ${f(x1 + oR)} ${yT + R}`;
    d += ` L${f(x1 + oR)} ${f(ySR)} A${f(tR)} ${f(tR)} 0 0 1 ${f(x1 + oR - 2 * tR)} ${f(ySR)}`;
    // Bordo interno (destra → sinistra): il davanti ondeggia e scende un po' di più da un lato
    const fyR = yT + D + j(13, 1.2), fyL = yT + D + j(14, 1.2), fyAt = x => fyL + (fyR - fyL) * ((x - x0) / (x1 - x0));
    const xr = x1 + oR - 2 * tR, xl = x0 - oL + 2 * tL;
    let e = ` C${f(xr - 1)} ${f(ySR - 8)} ${f(x1 - 7 + j(15, 1))} ${f(fyR)} ${f(x1 - R - 4)} ${f(fyR)}`;
    const nd = opt.drips != null ? opt.drips : (r(40) > 0.4 ? 1 : 0) + (r(41) > 0.8 ? 1 : 0);
    const dripMax = opt.dripMax || 4;
    const lo = x0 + R + 10, hi = x1 - R - 10, drips = [];
    if (hi > lo) {
      for (let q = 0; q < nd; q++) drips.push({ x: lo + (hi - lo) * ((q + 0.5) / nd) + j(q + 20, 9), len: 2.5 + r(q + 30) * dripMax, h: 2.4 + r(q + 50) * 1.6 });
    }
    let cx = x1 - R - 4, wv = 0;
    const wave = (from, to) => {
      const segs = Math.max(1, Math.round((from - to) / 28));
      let s = '';
      for (let i = 1; i <= segs; i++) {
        const xb = from - (from - to) * i / segs, xm = from - (from - to) * (i - 0.5) / segs;
        s += ` Q${f(xm)} ${f(fyAt(xm) + j(100 + wv++, 1.6))} ${f(xb)} ${f(fyAt(xb))}`;
      }
      return s;
    };
    drips.sort((a, b) => b.x - a.x).forEach(dr => {
      const y0 = fyAt(dr.x), s = dr.x + dr.h + 2.5;
      e += wave(cx, s);
      e += ` C${f(dr.x + dr.h)} ${f(y0)} ${f(dr.x + dr.h * 0.9)} ${f(y0 + dr.len)} ${f(dr.x)} ${f(y0 + dr.len)}`;
      e += ` C${f(dr.x - dr.h * 1.1)} ${f(y0 + dr.len)} ${f(dr.x - dr.h)} ${f(y0)} ${f(dr.x - dr.h - 2.5)} ${f(fyAt(dr.x - dr.h - 2.5))}`;
      cx = dr.x - dr.h - 2.5;
    });
    e += wave(cx, x0 + R + 4);
    e += ` C${f(x0 + 7 + j(16, 1))} ${f(fyL)} ${f(xl + 1)} ${f(ySL - 8)} ${f(xl)} ${f(ySL)}`;
    const shape = d + e + ' Z', id = `qsXmasCap${++clipCount}`;
    const tint = opt.tint ? `<span class="qs-xmas-caplight" style="clip-path:path('${shape}')">${opt.tint.map(t =>
      `<span style="left:${f(t.x)}px;color:${t.c};--l:${t.l}s;--h:${t.h}s"></span>`).join('')}</span>` : '';
    return `<span class="qs-xmas-cap" aria-hidden="true"><svg width="${f(W)}" height="${H}" viewBox="0 0 ${f(W)} ${H}" focusable="false">`
      + `<defs><clipPath id="${id}"><path d="${shape}"/></clipPath></defs>`
      + `<path class="snow" d="${shape}"/><path class="shade" clip-path="url(#${id})" d="M${f(xr)} ${f(ySR)}${e}"/><path class="edge" d="${shape}"/></svg>${tint}</span>`;
  }

  // ---------- Lucine a ondina: una sola curva morbida da un lato all'altro del palco ----------

  function lightsHTML(W) {
    const n = Math.min(19, Math.max(9, Math.round(W / 34))), sag = 24;
    const X = t => W * t, Y = t => 2 + 4 * sag * t * (1 - t);
    const bulbs = [];
    let g = '', halos = '';
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = X(t), y = Y(t), cy = y + 13, rot = i % 2 ? 6 : -6;
      const b = { x, cy, c: HUE[i % 5], l: (i * 0.29).toFixed(2), h: (-(i % 5) * 2.4).toFixed(1) };
      bulbs.push(b);
      const vars = `color:${b.c};--l:${b.l}s;--h:${b.h}s`;
      halos += `<span class="halo" style="left:${f(x)}px;top:${f(cy)}px;${vars}"></span>`;
      g += `<g class="lb" style="${vars}" transform="rotate(${rot} ${f(x)} ${f(y)})">`
        + `<rect class="sock" x="${f(x - 3)}" y="${f(y - 1)}" width="6" height="6" rx="1.5"/>`
        + `<ellipse class="glass" cx="${f(x)}" cy="${f(cy)}" rx="6" ry="8.5" fill="currentColor"/>`
        + `<ellipse class="dim" cx="${f(x)}" cy="${f(cy)}" rx="6" ry="8.5"/>`
        + `<ellipse cx="${f(x - 2)}" cy="${f(cy - 3)}" rx="1.6" ry="2.8" fill="#fff" opacity=".85"/></g>`;
    }
    const wire = `M0 2 Q${f(W / 2)} ${2 + 2 * sag} ${f(W)} 2`;
    const svg = `<svg width="${f(W)}" height="64" viewBox="0 0 ${f(W)} 64" focusable="false"><path class="wire" d="${wire}"/>${g}</svg>`;
    return { html: halos + svg, bulbs };
  }

  // ---------- Decorazione della pagina Evento (dopo ogni disegno dell'app) ----------

  function clearDeco(el) {
    el.querySelectorAll(':scope > .qs-xmas-cap, :scope > .qs-xmas-lights, :scope > .qs-xmas-stagelight').forEach(x => x.remove());
  }

  function deckStage(stage) {
    stage.classList.add('qs-xmas-decked');
    const w = stage.offsetWidth;
    if (!w || stage.dataset.qsXmasW === String(w)) return;
    clearDeco(stage);
    const b = stage.clientLeft || 3;              // bordo del palco
    const ox = -(b + 6), oy = -(b + 10);           // il filo parte 6px fuori dai lati e 10px sopra il bordo
    const W = w + 12;
    const L = lightsHTML(W);
    const lights = `<span class="qs-xmas-lights" aria-hidden="true" style="left:${ox}px;top:${oy}px;width:${f(W)}px">${L.html}</span>`;
    const refl = `<span class="qs-xmas-stagelight" aria-hidden="true">${L.bulbs.map(bl =>
      `<span class="qs-xmas-refl" style="left:${f(bl.x + ox)}px;top:${f(bl.cy + oy - 42)}px;color:${bl.c};--l:${bl.l}s;--h:${bl.h}s"></span>`).join('')}</span>`;
    // La neve del palco parte 4px fuori dal bordo esterno: per lei la lucina sta a x + ox + b + 4
    const cap = capSVG(w, 99, { r: 22, drape: 8, drips: 3, dripMax: 4,
      tint: L.bulbs.map(bl => ({ x: bl.x + ox + b + 4, c: bl.c, l: bl.l, h: bl.h })) });
    stage.insertAdjacentHTML('afterbegin', refl + cap + lights);
    stage.dataset.qsXmasW = String(w);
  }

  function deckGrid(grid) {
    grid.classList.add('qs-xmas-decked');
    grid.querySelectorAll('.qs-adv-door').forEach(door => {
      const w = door.offsetWidth;
      if (!w || door.dataset.qsXmasW === String(w)) return;
      clearDeco(door);
      const num = door.querySelector('.qs-adv-num');
      const seed = Number(num && num.textContent) || 1;
      door.insertAdjacentHTML('afterbegin', capSVG(w, seed + 2, { drape: 6, dripMax: 3 }));
      door.dataset.qsXmasW = String(w);
    });
  }

  function decorate() {
    const doc = root.document;
    if (!doc || !isActive()) return;
    const sec = doc.getElementById('tab-evento');
    const grid = sec && sec.querySelector('.qs-adv-grid');
    const visible = !!(sec && grid && sec.classList.contains('active'));
    if (visible) doc.documentElement.setAttribute('data-qs-scene', 'on');
    else doc.documentElement.removeAttribute('data-qs-scene');
    if (!visible) return;
    const stage = sec.querySelector('.qs-adv-stage');
    if (stage) deckStage(stage);
    deckGrid(grid);
  }

  let decoQueued = false;
  function queueDecorate() {
    if (decoQueued) return;
    decoQueued = true;
    (root.requestAnimationFrame || setTimeout)(() => { decoQueued = false; decorate(); });
  }

  function watchEvento() {
    const doc = root.document;
    const sec = doc && doc.getElementById('tab-evento');
    if (!sec || !isActive() || !root.MutationObserver) return;
    // Ogni volta che l'app ridisegna la pagina Evento (o la apre/chiude) la decorazione si rimette da sola.
    // Le nostre aggiunte fanno scattare di nuovo l'osservatore, ma decorate() non tocca nulla se le misure non cambiano.
    new root.MutationObserver(queueDecorate).observe(sec, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    root.addEventListener('resize', queueDecorate);
    queueDecorate();
  }

  function toggleSnow() {
    try {
      const nextOff = isSnowEnabled();
      root.localStorage.setItem(SNOW_OFF_KEY, nextOff ? '1' : '0');
    } catch (e) { /* ignora */ }
    applyAttrs();
    if (isSnowEnabled()) mountSnow();
    if (root.app && root.app.qsRenderSnowItem) root.app.qsRenderSnowItem();
  }

  function onReady() {
    mountSnow();
    mountScene();
    watchEvento();
  }

  function init() {
    applyAttrs();
    if (root.document && root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', onReady);
    } else {
      onReady();
    }
  }

  init();

  root.QSChristmas = { isActive, isSnowEnabled, toggleSnow, applyAttrs };
})(typeof window !== 'undefined' ? window : this);
