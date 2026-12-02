/* Quiz Show: interfaccia sopra il motore FantaApp (app.js).
   Qui si sostituiscono solo le funzioni che disegnano: dati, azioni e scritture Firebase restano quelle ereditate.
   Le schermate (quizshow/screen-*.js) aggiungono i loro metodi con Object.assign(QuizShowApp.prototype, { ... }). */
class QuizShowApp extends FantaApp {

  // ---------- Aiuti comuni alle schermate (senza stato: si usano come QuizShowApp.toList(...)) ----------

  // Firebase restituisce gli elenchi come array oppure come oggetto { id: valore }
  static toList(v) {
    return Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
  }

  // Due cifre: 7 -> "07"
  static pad2(n) {
    return String(n).padStart(2, '0');
  }

  // Numero con i punti delle migliaia, senza segno "+" (es. 1.240, −20)
  static num(n) {
    const v = Math.trunc(Number(n) || 0);
    return (v < 0 ? '−' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  // ---------- Aiuti grafici ----------

  qsIcon(name, weight = 'bold') {
    return `<i class="ph-${weight} ph-${name}" aria-hidden="true"></i>`;
  }

  // Adesivo rotondo con contorno per le emoji di personaggi e avatar (size: sm | md | lg | xl)
  qsSticker(emoji, size = 'md') {
    return `<span class="qs-sticker qs-sticker--${size}" aria-hidden="true">${this.escapeHtml(emoji)}</span>`;
  }

  qsPoints(n) {
    const v = Number(n) || 0;
    const cls = v > 0 ? 'qs-up' : v < 0 ? 'qs-down' : 'qs-zero';
    return `<span class="qs-points ${cls}">${QSLogic.formatPoints(v)}</span>`;
  }

  // Contenuto dell'avatar di un giocatore: foto del profilo se c'è, altrimenti la sua emoji
  qsAvatarFace(username) {
    const prof = this.getUserProfile(username);
    const photo = this.safeImageUrl(prof.avatarPhoto);
    if (photo) return `<img class="qs-avatar-img" src="${this.escapeHtml(photo)}" alt="">`;
    const users = this.getData('fanta_users') || INITIAL_USERS;
    const u = users.find(x => x.username === username);
    return `<span class="qs-emoji">${this.escapeHtml(prof.avatarEmoji || (u && u.avatar) || '👤')}</span>`;
  }

  getStandings() {
    return QSLogic.computeStandings(this.getData('fanta_users') || INITIAL_USERS, this.getData('fanta_teams') || {});
  }

  // ---------- Date ----------

  // Giorno locale come "aaaa-mm-gg" (seme del presentatore, confronti "oggi/ieri")
  qsTodayKey(d = new Date()) {
    const pad2 = QuizShowApp.pad2;
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  // Date del motore: "12/11/2026", "12/11/2026 08:45" oppure "12 Novembre 2026". Restituisce i millisecondi (0 se non la riconosce).
  qsParseItDate(s) {
    const str = String(s || '');
    let m = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)).getTime();
    m = str.match(/(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/);
    if (m) {
      const months = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
      const mi = months.indexOf(m[2].toLowerCase());
      if (mi >= 0) return new Date(+m[3], mi, +m[1]).getTime();
    }
    return 0;
  }

  // ---------- Avvio ----------

  initDOM() {
    super.initDOM();

    // initDOM del Default rimette le emoji nei bottoni occhio e suoni: qui si ridisegnano dopo il suo click
    const gateInput = document.getElementById('gatekeeperPassword');
    const eye = document.getElementById('toggleGatePwd');
    if (eye && gateInput) {
      eye.addEventListener('click', () => {
        const shown = gateInput.type === 'text';
        eye.innerHTML = this.qsIcon(shown ? 'eye-slash' : 'eye');
        eye.setAttribute('aria-pressed', String(shown));
      });
    }
    const sound = document.getElementById('soundToggleBtn');
    if (sound) sound.addEventListener('click', () => this.qsRenderSoundItem());

    // Il "+" è sempre visibile: senza utente apre il login invece dell'avvio ereditato (che richiede un utente)
    const plus = document.getElementById('btnOpenNewReportModal');
    if (plus) {
      plus.addEventListener('click', e => {
        if (this.currentUser) return;
        e.stopImmediatePropagation();
        this.openModal('loginModal');
      }, true);
    }
  }

  // ---------- Header e menu dell'avatar ----------

  // Cambio sezione: ripete in ogni pagina l'ingresso a cascata della Home
  switchTab(tabName) {
    if (tabName === 'home') this._qsHomeAnimated = false; // la Home rifà il suo ingresso (screen-home.js)
    super.switchTab(tabName);
    if (tabName === 'home') return; // la Home usa il proprio ingresso
    if (this.currentTab !== tabName) return; // cambio rifiutato (es. Soffiate bloccate)
    this.qsPlayTabIntro(document.getElementById(`tab-${tabName}`));
  }

  qsPlayTabIntro(sec) {
    if (!sec || !sec.animate) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let box = sec;
    while (box.children.length === 1 && box.firstElementChild.children.length) box = box.firstElementChild;
    const blocks = [...box.children].filter(el => !el.classList.contains('qs-visually-hidden'));
    // la sezione parte dal titolo statico: se il contenuto sta in un wrapper, anima titolo + wrapper insieme ai suoi blocchi
    const items = box === sec ? blocks : [...sec.children].filter(el => el !== box && !el.classList.contains('qs-visually-hidden')).concat(blocks);
    items.slice(0, 13).forEach((el, i) => {
      el.animate([
        { transform: 'translateY(32px) rotate(3deg)', opacity: 0, offset: 0 },
        { transform: 'translateY(-6px) rotate(-1deg)', opacity: 1, offset: 0.65 },
        { transform: 'translateY(0) rotate(0deg)', opacity: 1, offset: 1 }
      ], { duration: 550, delay: Math.min(i, 12) * 70, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.3)', fill: 'backwards' });
    });
  }

  renderHeader() {
    const user = this.currentUser;
    const face = user ? this.qsAvatarFace(user.username) : this.qsIcon('user');
    const avatar = document.getElementById('headerUserAvatar');
    if (avatar) avatar.innerHTML = face;
    document.querySelectorAll('[data-qs-avatar]').forEach(el => { el.innerHTML = face; });

    const avatarBtn = document.getElementById('qsAvatarBtn');
    if (avatarBtn) avatarBtn.setAttribute('aria-label', user ? `Menu di ${user.username}` : 'Accedi');

    const isMaster = !!user && user.role === 'master';
    const nameEl = document.getElementById('headerUserName');
    if (nameEl) nameEl.textContent = user ? user.username : 'Ospite';
    const roleEl = document.getElementById('headerUserRole');
    if (roleEl) {
      roleEl.innerHTML = !user ? 'Non connesso' : isMaster ? `${this.qsIcon('crown', 'fill')} Master` : 'Allenatore';
      roleEl.classList.toggle('qs-chip--yellow', isMaster);
    }
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.hidden = !user;

    // Stesse regole di visibilità del menu laterale del Default
    const teams = this.getData('fanta_teams') || {};
    const myTeam = user ? teams[user.username] : null;
    const hasMartina = !!(myTeam && myTeam.confirmed && myTeam.collega === 'collega-martina');
    document.querySelectorAll('[data-qs-only="master"]').forEach(el => { el.hidden = !isMaster; });
    document.querySelectorAll('[data-qs-only="soffiate"]').forEach(el => { el.hidden = !(hasMartina || isMaster); });

    // Lucchetto sulle sezioni bloccate prima della conferma squadra (come nel Default, solo da connessi)
    const locked = !!user && !isMaster && !this.isUserTeamConfirmed();
    document.querySelectorAll('[data-tab="classifica"], [data-tab="social"], [data-tab="secret"]').forEach(el => {
      el.classList.toggle('qs-locked', locked);
      const lock = el.querySelector('.qs-lock');
      if (locked && !lock) {
        el.insertAdjacentHTML('beforeend', `<span class="qs-lock">${this.qsIcon('lock-simple', 'fill')}<span class="qs-visually-hidden"> (bloccata)</span></span>`);
      } else if (!locked && lock) {
        lock.remove();
      }
    });

    const eventChip = document.querySelector('[data-qs-event-closed]');
    if (eventChip) eventChip.hidden = typeof CURRENT_EVENT !== 'undefined' && !!CURRENT_EVENT.active;

    this.qsRenderSoundItem();
    this.qsRenderSnowItem();
  }

  qsRenderSoundItem() {
    const btn = document.getElementById('soundToggleBtn');
    if (!btn) return;
    const on = this.soundEnabled;
    btn.setAttribute('aria-pressed', String(on));
    btn.innerHTML = `<span class="qs-row-icon">${this.qsIcon(on ? 'speaker-high' : 'speaker-slash')}</span>`
      + `<span class="qs-row-label">${on ? 'Suoni attivi' : 'Suoni spenti'}</span>`
      + `<span class="qs-switch${on ? ' is-on' : ''}" aria-hidden="true"></span>`;
  }

  qsRenderSnowItem() {
    const btn = document.getElementById('snowToggleBtn');
    if (!btn) return;
    const active = window.QSChristmas && window.QSChristmas.isActive();
    btn.hidden = !active;
    if (!active) return;
    const on = window.QSChristmas.isSnowEnabled();
    btn.setAttribute('aria-pressed', String(on));
    btn.innerHTML = `<span class="qs-row-icon">${this.qsIcon('snowflake')}</span>`
      + `<span class="qs-row-label">${on ? 'Neve attiva' : 'Neve spenta'}</span>`
      + `<span class="qs-switch${on ? ' is-on' : ''}" aria-hidden="true"></span>`;
  }

  openAvatarMenu() {
    if (!this.currentUser) {
      this.openModal('loginModal');
      return;
    }
    this.openDrawer();
  }

  closeAvatarMenu() {
    this.closeDrawer();
  }

  // Il menu dell'avatar usa gli id del menu laterale del Default (#appDrawer, #drawerOverlay):
  // apertura e chiusura restano quelle ereditate, qui si aggiornano solo accessibilità e fuoco.
  openDrawer() {
    super.openDrawer();
    this.qsSyncMenu(true);
  }

  closeDrawer() {
    super.closeDrawer();
    this.qsSyncMenu(false);
  }

  qsSyncMenu(open) {
    const sheet = document.getElementById('appDrawer');
    const btn = document.getElementById('qsAvatarBtn');
    if (!sheet) return;
    const hadFocus = sheet.contains(document.activeElement);
    sheet.inert = !open;
    sheet.setAttribute('aria-hidden', String(!open));
    if (btn) btn.setAttribute('aria-expanded', String(open));
    if (open) {
      const first = sheet.querySelector('.qs-menu-head button');
      if (first) first.focus({ preventScroll: true });
    } else if (hadFocus && btn) {
      btn.focus({ preventScroll: true });
    }
  }

  updateNotificationButtonState() {
    const btn = document.getElementById('drawerNotifBtn');
    const icon = document.getElementById('drawerNotifIcon');
    const label = document.getElementById('drawerNotifLabel');
    if (!btn || !label) return;

    let state, text, ic;
    if (!('Notification' in window)) {
      const isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
      state = 'guide'; ic = 'device-mobile';
      text = isIos ? 'Installa per le notifiche' : 'Guida alle notifiche';
    } else if (Notification.permission === 'granted') {
      state = 'on'; ic = 'bell-ringing'; text = 'Notifiche attive';
    } else if (Notification.permission === 'denied') {
      state = 'off'; ic = 'bell-slash'; text = 'Notifiche bloccate (guida)';
    } else {
      state = 'ask'; ic = 'bell'; text = 'Attiva le notifiche';
    }
    btn.dataset.state = state;
    label.textContent = text;
    if (icon) icon.innerHTML = this.qsIcon(ic);
  }

  // ---------- Tema: nessuna palette, solo la sincronizzazione del tema dal profilo ----------

  applyUserPalette(username) {
    if (window.FantaTheme) window.FantaTheme.syncFromProfile(this.getUserProfile(username));
  }

  onFirebaseValue(key, raw) {
    super.onFirebaseValue(key, raw);
    if (key === 'fanta_profiles' && this.currentUser) this.applyUserPalette(this.currentUser.username);
  }

  // ---------- Toast, avvisi, conferme, coriandoli ----------

  showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const icons = { success: 'check-circle', danger: 'warning', bonus: 'star', info: 'info' };
    const kind = icons[type] ? type : 'info';

    const toast = document.createElement('div');
    toast.className = `qs-toast qs-toast--${kind}`;
    toast.setAttribute('role', kind === 'danger' ? 'alert' : 'status');
    // Il messaggio può contenere <b> con testo già passato da escapeHtml (come nel Default)
    toast.innerHTML = `<span class="qs-toast-icon">${this.qsIcon(icons[kind], 'fill')}</span>`
      + `<div class="qs-toast-text">${QSLogic.stripLeadingEmoji(message)}</div>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 260);
    }, 4000);
  }

  showPushNotificationCard(notice, totalUnread = 1) {
    const old = document.getElementById('pushNotifCard');
    if (old) old.remove();

    const card = document.createElement('div');
    card.id = 'pushNotifCard';
    card.className = 'qs-push';
    card.setAttribute('role', 'status');
    const count = totalUnread > 1 ? `<span class="qs-chip qs-chip--yellow">${totalUnread} nuovi</span>` : '';
    const preview = notice && notice.titolo ? this.escapeHtml(notice.titolo) : 'Tocca per leggerli';
    card.innerHTML = `
      <button type="button" class="qs-push-main">
        <span class="qs-push-icon">${this.qsIcon('megaphone-simple', 'fill')}</span>
        <span class="qs-push-text"><strong>Il Master ha parlato ${count}</strong><span>${preview}</span></span>
      </button>
      <button type="button" class="qs-push-close" aria-label="Chiudi e segna come letti">${this.qsIcon('x')}</button>`;
    card.querySelector('.qs-push-main').onclick = () => {
      this.switchTab('home');
      this.markAllNoticesAsSeen();
    };
    card.querySelector('.qs-push-close').onclick = () => this.markAllNoticesAsSeen();
    document.body.appendChild(card);
  }

  showConfirmModal(title, message, onConfirm) {
    const existing = document.getElementById('customConfirmModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'customConfirmModal';
    modal.className = 'qs-confirm';
    // title e message arrivano dal motore, con l'HTML già pronto (come nel Default)
    modal.innerHTML = `
      <div class="qs-confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="qsConfirmTitle" aria-describedby="qsConfirmMsg">
        <span class="qs-confirm-icon">${this.qsIcon('seal-question', 'fill')}</span>
        <h2 class="qs-modal-title" id="qsConfirmTitle">${QSLogic.stripLeadingEmoji(title)}</h2>
        <div class="qs-confirm-msg" id="qsConfirmMsg">${message}</div>
        <div class="qs-confirm-actions">
          <button type="button" id="confirmModalCancel" class="qs-btn qs-btn--ghost">Annulla</button>
          <button type="button" id="confirmModalOk" class="qs-btn qs-btn--primary">Conferma</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    document.getElementById('confirmModalOk').onclick = () => {
      modal.remove();
      onConfirm();
    };
    document.getElementById('confirmModalCancel').onclick = () => modal.remove();
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    document.getElementById('confirmModalOk').focus({ preventScroll: true });
  }

  fireConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const xmas = window.QSChristmas && window.QSChristmas.isActive();
    const colors = xmas
      ? ['var(--qs-yellow)', 'var(--qs-tomato)', 'var(--qs-green)', 'var(--qs-card)']
      : ['var(--qs-yellow)', 'var(--qs-tomato)', 'var(--qs-cobalt)', 'var(--qs-green)', 'var(--qs-card)'];
    const layer = document.createElement('div');
    layer.className = 'qs-confetti';
    layer.setAttribute('aria-hidden', 'true');
    let html = '';
    for (let i = 0; i < 44; i++) {
      const x = Math.round(Math.random() * 100);
      const dx = Math.round((Math.random() - 0.5) * 120);
      const rot = Math.round((Math.random() - 0.5) * 1080);
      const delay = Math.round(Math.random() * 350);
      const dur = 1100 + Math.round(Math.random() * 700);
      html += `<span style="--x:${x}vw;--dx:${dx}px;--r:${rot}deg;--d:${delay}ms;--t:${dur}ms;--c:${colors[i % colors.length]}"></span>`;
    }
    layer.innerHTML = html;
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 2400);
  }

  // ---------- Segnaposto ----------
  // Le schermate Quiz Show arrivano dai quizshow/screen-*.js (Task 5–11), che sostituiscono questi metodi.
  // Fino ad allora i metodi del Default non devono scrivere il loro HTML in questa pagina.

  toggleHeroBanner() {}
  renderBuilder() {}
  renderDocentiMarket() {}
  renderColleghiMarket() {}
  renderCatalog() {}
  renderEvent() {}
  renderSecretRules() {}
  renderMasterTips() {}
  renderLeaderboard() {}
  renderMasterHalloweenPanel() {}
  renderMasterLiveScoring() {}

  renderMasterDashboard() {
    // Le opzioni della select di sblocco servono al form ereditato masterUnlockCoach()
    if (this.currentUser && this.currentUser.role === 'master') this.renderMasterUnlockControls();
  }
}

window.FantaAppClass = QuizShowApp;
