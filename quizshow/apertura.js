/* Quiz Show: sigla d'apertura "si apre il sipario".
   - Parte a ogni apertura del Fanta (app riaperta da zero o sito ricaricato).
     Se l'app torna dallo stand-by la pagina non si ricarica, quindi la sigla non riparte.
   - Dura circa 4 secondi; un tocco ovunque, "Salta" o il tasto Esc la chiudono subito.
   - Chi ha chiesto al telefono di ridurre le animazioni vede solo il titolo, fermo, per un attimo.
   - Va caricato subito dopo <body>, così copre la pagina prima che si veda qualsiasi cosa.
   Altri script possono aspettarne la fine con FantaApertura.whenDone(funzione). */
(function () {
  const callbacks = [];
  const api = window.FantaApertura = {
    done: false,
    whenDone(fn) { if (api.done) fn(); else callbacks.push(fn); }
  };

  const body = document.body;
  if (!body) { api.done = true; return; }

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Fuochi: posizione sullo schermo (x, y in %), colore, raggio e momento dello scoppio (secondi).
  // Il primo giro scoppia insieme al lampo che porta in scena ACCADEMIA (1,75s).
  const FIREWORKS = [
    { x: 22, y: 24, c: '#ffd23f', r: 'min(24vw, 17vh)', t: 1.75 },
    { x: 79, y: 19, c: '#ff8fd6', r: 'min(21vw, 15vh)', t: 1.75 },
    { x: 51, y: 20, c: '#8fd3ff', r: 'min(14vw, 10vh)', t: 1.82 },
    { x: 25, y: 67, c: '#7be38f', r: 'min(17vw, 12vh)', t: 2.3 },
    { x: 75, y: 64, c: '#ffd23f', r: 'min(18vw, 13vh)', t: 2.35 },
    { x: 64, y: 27, c: '#ffffff', r: 'min(19vw, 14vh)', t: 2.85 },
    { x: 34, y: 17, c: '#ff8fd6', r: 'min(16vw, 12vh)', t: 2.95 }
  ];
  const SPARKS = 12;
  const wide = window.innerWidth >= 700;

  // Le scintille stanno già al loro posto (due cerchi, uno grande e uno piccolo sfalsato):
  // a muoversi è solo il fuoco intero, che si allarga. Così il telefono fa pochissima fatica.
  let sparks = '';
  for (let k = 0; k < SPARKS; k++) {
    const a = Math.round(k * 360 / SPARKS);
    sparks += `<i style="transform:rotate(${a}deg) translateY(calc(var(--r) * -1))"></i>`
      + `<i class="in" style="transform:rotate(${a + 15}deg) translateY(calc(var(--r) * -0.6))"></i>`;
  }

  let fw = '';
  if (!reduce) {
    fw = FIREWORKS.map(f => {
      const x = wide ? 50 + (f.x - 50) * 1.35 : f.x; // sullo schermo largo si allargano verso i lati
      return `<span class="qs-op-fw" style="left:${x}%;top:${f.y}%;--c:${f.c};--r:${f.r}">`
        + `<span class="qs-op-fw-rocket" style="height:${100 - f.y}vh;animation-delay:${(f.t - 0.5).toFixed(2)}s"></span>`
        + `<span class="qs-op-fw-burst" style="animation-delay:${f.t}s"><span class="qs-op-fw-glow"></span>${sparks}</span></span>`;
    }).join('');
  }

  const el = document.createElement('div');
  el.id = 'qsApertura';
  el.className = 'qs-op is-wait' + (reduce ? ' is-still' : '');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Fanta-Accademia, Stagione 2026');
  el.innerHTML = `
    <div class="qs-op-floor"></div><div class="qs-op-spot"></div>${fw}
    <div class="qs-op-box" aria-hidden="true">
      <span class="qs-op-kick">IN ONDA</span>
      <span class="qs-op-fanta"><span>F</span><span>A</span><span>N</span><span>T</span><span>A</span></span>
      <span class="qs-op-acc">ACCADEMIA</span><br>
      <span class="qs-op-tag">Stagione 2026</span>
    </div>
    <div class="qs-op-flash"></div>
    <div class="qs-op-cur qs-op-cur--l"></div><div class="qs-op-cur qs-op-cur--r"></div>
    <div class="qs-op-pelmet"></div><div class="qs-op-bulbs"><i></i><i></i></div>
    <button type="button" class="qs-op-skip">Salta</button>`;
  body.insertBefore(el, body.firstChild);
  document.documentElement.classList.add('qs-op-on');

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(safety);
    document.removeEventListener('keydown', onKey);
    el.remove();
    document.documentElement.classList.remove('qs-op-on');
    api.done = true;
    callbacks.splice(0).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  };
  const skip = () => {
    if (finished || el.classList.contains('is-skip')) return;
    if (reduce) { finish(); return; }
    el.classList.remove('is-wait');
    el.classList.add('is-skip');
    setTimeout(finish, 320);
  };
  const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); skip(); } };

  el.addEventListener('click', skip);
  el.addEventListener('animationend', e => { if (e.target === el && (e.animationName === 'qs-op-out' || e.animationName === 'qs-op-skip')) finish(); });
  document.addEventListener('keydown', onKey);

  // Si parte quando il carattere del titolo è pronto (al massimo dopo 0,7s): niente titolo che cambia forma.
  // Nel frattempo si vede il sipario chiuso.
  const start = () => {
    if (finished || !el.classList.contains('is-wait')) return;
    el.classList.remove('is-wait');
    if (reduce) setTimeout(finish, 1300);
  };
  let safety = setTimeout(finish, 7000); // in ogni caso la sigla non resta mai davanti al Fanta
  setTimeout(start, 700);
  try {
    if (document.fonts && document.fonts.load) document.fonts.load('400 1em "Archivo Black"').then(start, start);
    else start();
  } catch (e) { start(); }
})();
