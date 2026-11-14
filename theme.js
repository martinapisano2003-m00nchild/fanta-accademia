/* Sistema temi: sceglie la pagina (index.html = Default, quizshow.html = Quiz Show).
   UMD: window.FantaTheme nel browser, module.exports in Node (per i test). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FantaTheme = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  const THEMES = [
    { id: 'default', nome: 'Default', page: 'index.html',
      descrizione: 'Il look scuro e viola di sempre.', colori: ['#8b5cf6', '#0c0919'] },
    { id: 'quizshow', nome: 'Quiz Show', page: 'quizshow.html',
      descrizione: 'Studio televisivo, presentatore e montepremi: si gioca in diretta!', colori: ['#2b4bff', '#ffd23f'] },
    { id: 'quizshow-notturno', nome: 'Quiz Show Notturno', page: 'quizshow.html',
      descrizione: 'Lo stesso studio televisivo, ma con le luci della notte.', colori: ['#15122a', '#ffd23f'] }
  ];
  const DEFAULT_THEME = 'quizshow';
  const STORAGE_KEY = 'fanta_theme';
  const REDIRECT_KEY = 'fanta_theme_redirect';
  const REDIRECT_GAP_MS = 3000;

  const byId = id => THEMES.find(t => t.id === id) || null;
  const isValid = id => !!byId(id);

  function resolve(o) {
    const { local, profile } = o || {};
    if (isValid(profile)) return profile;
    if (isValid(local)) return local;
    return DEFAULT_THEME;
  }

  function redirectUrl(currentHref, targetPage) {
    const m = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(currentHref);
    const path = m[1], query = m[2] || '', hash = m[3] || '';
    const slash = path.lastIndexOf('/');
    const file = path.slice(slash + 1);
    if (file === targetPage) return null;
    return path.slice(0, slash + 1) + targetPage + query + hash;
  }

  function readLocal() {
    try { return root.localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }
  function writeLocal(id) {
    try { root.localStorage.setItem(STORAGE_KEY, id); } catch (e) { /* ignora */ }
  }
  function get() { return resolve({ local: readLocal() }); }

  function currentPageTheme() {
    const href = (root.location && root.location.href) || '';
    return /quizshow\.html/.test(href.split(/[?#]/)[0]) ? 'quizshow' : 'default';
  }

  // Quiz Show e Quiz Show Notturno usano la stessa pagina: il notturno è solo un attributo che cambia i colori
  function applyVariant() {
    const doc = root.document;
    if (!doc || !doc.documentElement) return;
    const night = get() === 'quizshow-notturno';
    if (night) doc.documentElement.setAttribute('data-qs-tema', 'notturno');
    else doc.documentElement.removeAttribute('data-qs-tema');
    const meta = doc.querySelector && doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', night ? '#15122a' : '#f3ecdf');
  }

  let warnedGuard = false;
  function ensurePage(pageThemeId) {
    const wanted = get();
    if (wanted === pageThemeId) return;
    const url = redirectUrl(root.location.href, byId(wanted).page);
    if (!url) return;
    try {
      const last = Number(root.sessionStorage.getItem(REDIRECT_KEY));
      if (last && Date.now() - last < REDIRECT_GAP_MS) {
        // Anti-ping-pong: la pagina resta quella sbagliata, ma non in silenzio
        if (!warnedGuard && root.console && root.console.warn) {
          warnedGuard = true;
          root.console.warn('FantaTheme: reindirizzamento sospeso (anti-loop), la pagina non corrisponde al tema "' + wanted + '".');
        }
        return;
      }
      root.sessionStorage.setItem(REDIRECT_KEY, String(Date.now()));
    } catch (e) { /* senza sessionStorage si reindirizza comunque */ }
    root.location.replace(url);
  }

  function syncFromProfile(profile) {
    const t = profile && profile.theme;
    if (!isValid(t) || t === readLocal()) return;
    writeLocal(t);
    applyVariant();
    ensurePage(currentPageTheme());
  }

  async function set(themeId) {
    if (!isValid(themeId)) return;
    const app = root.app;
    if (app && app.currentUser) {
      // Con un utente il profilo ha la precedenza: se il salvataggio fallisce non si cambia nulla,
      // altrimenti il tema vecchio nel profilo riporterebbe indietro la scelta.
      let saved = false;
      try { saved = (await app.saveUserProfile({ theme: themeId })) !== false; } catch (e) { saved = false; }
      if (!saved) {
        if (app.showToast) app.showToast('Tema non salvato: controlla la connessione e riprova.', 'danger');
        return;
      }
    }
    writeLocal(themeId);
    // Scelta dell'utente: il blocco anti-loop (impostato da un reindirizzamento automatico) non deve fermarla
    try { root.sessionStorage.removeItem(REDIRECT_KEY); } catch (e) { /* ignora */ }
    const url = redirectUrl(root.location.href, byId(themeId).page);
    if (url) root.location.replace(url);
    else {
      applyVariant();
      if (app && app.closeAllModals) app.closeAllModals();
    }
  }

  // Scheda tema nel look del Default (riusa palette-grid / palette-card-btn).
  function renderPickerDefault(active) {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    return `
      <div style="padding:8px 4px 4px;">
        <label class="form-label" style="font-weight:700;color:#fff;">🎭 Scegli il tema</label>
        <div class="palette-grid" style="grid-template-columns:repeat(2,1fr);">
          ${THEMES.map(t => `
            <button type="button" class="palette-card-btn ${t.id === active ? 'active' : ''}" onclick="FantaTheme.set('${t.id}')">
              <span class="palette-color-preview" style="background:linear-gradient(135deg,${t.colori[0]} 50%,${t.colori[1]} 50%);"></span>
              <span style="font-size:0.88rem;font-weight:700;">${esc(t.nome)}</span>
              <span style="font-size:0.72rem;opacity:0.75;text-align:center;">${esc(t.descrizione)}</span>
              ${t.id === active ? '<span style="font-size:0.7rem;color:#34d399;font-weight:800;">● ATTIVO</span>' : ''}
            </button>`).join('')}
        </div>
      </div>`;
  }

  // Scheda tema nel look Quiz Show (classi .qs-*): nome, descrizione, anteprima colori, segno di quello attivo.
  function renderPickerQuizShow(active) {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    return `
      <h2 class="qs-modal-title">Scegli il tema</h2>
      <p class="qs-help">Cambi aspetto in un attimo: la scelta resta salvata sul tuo profilo.</p>
      <div class="qs-theme-grid" role="group" aria-label="Temi">
        ${THEMES.map(t => `
          <button type="button" class="qs-theme-card${t.id === active ? ' is-on' : ''}" aria-pressed="${t.id === active}" onclick="FantaTheme.set('${t.id}')">
            <span class="qs-theme-swatch" aria-hidden="true" style="background:linear-gradient(135deg,${esc(t.colori[0])} 50%,${esc(t.colori[1])} 50%)"></span>
            <span class="qs-theme-text">
              <span class="qs-theme-name">${esc(t.nome)}</span>
              <span class="qs-theme-desc">${esc(t.descrizione)}</span>
            </span>
            ${t.id === active ? '<span class="qs-chip qs-chip--yellow qs-theme-mark">Attivo</span>' : ''}
          </button>`).join('')}
      </div>`;
  }

  // Quale scheda usare: dove c'è il motore Quiz Show (window.QSLogic) la variante .qs-*, altrimenti il Default
  function pickerVariant() { return root.QSLogic ? 'quizshow' : 'default'; }

  function openPicker() {
    const body = root.document && root.document.getElementById('themeModalBody');
    if (!body) return;
    body.innerHTML = pickerVariant() === 'quizshow' ? renderPickerQuizShow(get()) : renderPickerDefault(get());
    if (root.app) root.app.openModal('themeModal');
  }

  return { THEMES, DEFAULT_THEME, STORAGE_KEY, resolve, redirectUrl, get, ensurePage,
           syncFromProfile, set, applyVariant, openPicker, pickerVariant, renderPickerQuizShow, renderPickerDefault };
});
