/* ============================================================
   FANTA-ACCADEMIA · ANIMAZIONI NATALIZIE TEMPORANEE
   Modulo isolato: si attiva solo se CURRENT_EVENT.christmasAnimations === true.
   Per disattivare tutto a gennaio basta mettere christmasAnimations: false in data.js.
   ============================================================ */
(function (root) {
  const SNOW_OFF_KEY = 'qs_snow_off';
  const FLAKE_COUNT = 18;

  function isActive() {
    return typeof CURRENT_EVENT !== 'undefined' && !!CURRENT_EVENT && !!CURRENT_EVENT.christmasAnimations;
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

  function mountSnow() {
    const doc = root.document;
    if (!doc || !doc.body || !isActive()) return;
    if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (doc.getElementById('qsSnowLayer')) return;

    const layer = doc.createElement('div');
    layer.id = 'qsSnowLayer';
    layer.className = 'qs-snow';
    layer.setAttribute('aria-hidden', 'true');

    let html = '';
    for (let i = 0; i < FLAKE_COUNT; i++) {
      const sx = ((i * 37 + 13) % 96) + 2;
      const sz = 5 + (i % 4) * 2;
      const sd = 9 + (i % 6) * 2;
      const sl = -((i * 1.7) % 12).toFixed(1);
      const sw = ((i % 2 ? 1 : -1) * (12 + (i % 4) * 6));
      const so = (0.45 + (i % 4) * 0.14).toFixed(2);
      html += `<span class="qs-snow-flake" style="--sx:${sx}vw;--sz:${sz}px;--sd:${sd}s;--sl:${sl}s;--sw:${sw}px;--so:${so}"></span>`;
    }
    layer.innerHTML = html;
    doc.body.appendChild(layer);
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

  function init() {
    applyAttrs();
    if (root.document && root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', mountSnow);
    } else {
      mountSnow();
    }
  }

  init();

  root.QSChristmas = { isActive, isSnowEnabled, toggleSnow, applyAttrs };
})(typeof window !== 'undefined' ? window : this);
