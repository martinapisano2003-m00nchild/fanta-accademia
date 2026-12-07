/* Quiz Show: schermate informative. Solo disegno: dati e regole di visibilità sono quelli del motore (app.js).
   Sezioni: Personaggi, Regolamento, Secret Rules, Soffiate del Master, Evento, Profilo. */
(function () {
  const toList = QuizShowApp.toList;

  // Raggruppa per fascia mantenendo l'ordine in cui compaiono in data.js
  function groupByTier(list) {
    const map = new Map();
    list.forEach(c => {
      if (!map.has(c.fascia)) map.set(c.fascia, []);
      map.get(c.fascia).push(c);
    });
    return [...map.entries()].map(([fascia, items]) => ({ fascia, items }));
  }

  const smoothScroll = () => !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  Object.assign(QuizShowApp.prototype, {

    // ---------- Regole di visibilità (le stesse di renderSecretRules / renderMasterTips / switchTab del Default) ----------

    // Collega schierato nella squadra confermata dell'utente, oppure null
    qsMyDeployedCollega() {
      if (!this.isUserTeamConfirmed()) return null;
      const teams = this.getData('fanta_teams') || {};
      const myTeam = teams[this.currentUser?.username];
      return myTeam?.collega || null;
    },

    qsIsMaster() {
      return !!this.currentUser && this.currentUser.role === 'master';
    },

    // ============================================================
    // PERSONAGGI & REGOLAMENTO (il Default li disegna entrambi in renderCatalog)
    // ============================================================

    renderCatalog() {
      this.qsRenderPersonaggi();
      this.qsRenderRegolamento();
    },

    qsSetCatalogView(view) {
      this._qsCatView = view === 'colleghi' ? 'colleghi' : 'docenti';
      this.qsRenderPersonaggi();
    },

    qsRenderPersonaggi() {
      const root = this.qsScreenRoot('tab-personaggi', 'qs-cat');
      if (!root) return;
      const view = this._qsCatView === 'colleghi' ? 'colleghi' : 'docenti';
      const list = view === 'docenti' ? DOCENTI : COLLEGHI;
      const sw = (id, label, n) => `
        <button type="button" class="qs-switcher-btn${view === id ? ' is-on' : ''}" data-qs-key="cat-${id}" aria-pressed="${view === id}" onclick="app.qsSetCatalogView('${id}')">
          <span>${label}</span><span class="qs-switcher-n">${n}</span>
        </button>`;
      const groups = groupByTier(list).map(g => `
        <div class="qs-mk-group">
          <h4 class="qs-mk-tier"><span>${this.escapeHtml(g.fascia)}</span><span class="qs-mk-tier-cost">${Number(g.items[0].costoCFA) || 0} CFA</span></h4>
          <ul class="qs-mk-grid" role="list">
            ${g.items.map(c => `
              <li class="qs-mk-card">
                <button type="button" class="qs-mk-main" data-id="${this.escapeHtml(c.id)}" data-qs-key="char-${this.escapeHtml(c.id)}" onclick="app.openCharacterCard(this.dataset.id)" aria-label="Scheda di ${this.escapeHtml(c.nome)}">
                  ${this.qsSticker(c.avatar)}
                  <span class="qs-mk-name">${this.escapeHtml(c.nome)}</span>
                  <span class="qs-mk-foot"><span class="qs-mk-cost">${Number(c.costoCFA) || 0} CFA</span></span>
                </button>
              </li>`).join('')}
          </ul>
        </div>`).join('');

      this.qsPaint(root, `
        <p class="qs-help">Tutti i ${DOCENTI.length} docenti e i ${COLLEGHI.length} colleghi con le quotazioni. Tocca una figurina per leggere la scheda.</p>
        <div class="qs-switcher" role="group" aria-label="Personaggi">
          ${sw('docenti', 'Docenti', DOCENTI.length)}${sw('colleghi', 'Colleghi', COLLEGHI.length)}
        </div>
        <div class="qs-cat-list">${groups}</div>`);
    },

    qsRuleRow(name, desc, pt) {
      return `
        <li class="qs-rule-row">
          <div class="qs-rule-text">
            ${name ? `<b>${this.escapeHtml(name)}</b>` : ''}
            ${desc ? `<span>${this.escapeHtml(desc)}</span>` : ''}
          </div>
          ${this.qsPoints(pt)}
        </li>`;
    },

    // L'indice porta lì anche il fuoco (sul titolo della sezione), così da tastiera e con lettore di schermo si prosegue da lì
    qsScrollToRule(id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: smoothScroll() ? 'smooth' : 'auto', block: 'start' });
      const head = document.getElementById(`${id}-h`);
      if (head) head.focus({ preventScroll: true });
    },

    qsRenderRegolamento() {
      const root = this.qsScreenRoot('tab-regolamento', 'qs-rules');
      if (!root) return;
      const att = EVENTI_CATALOGO.attivita;
      const campus = EVENTI_CATALOGO.campus;
      const block = (id, letter, title, entries) => `
        <section class="qs-card qs-rule-block" id="${id}" aria-labelledby="${id}-h">
          <h3 class="qs-card-title" id="${id}-h" tabindex="-1"><span class="qs-rule-letter" aria-hidden="true">${letter}</span>${title}</h3>
          <ul class="qs-rule-list" role="list">${entries.map(e => this.qsRuleRow(e.nome, e.desc, e.pt)).join('')}</ul>
        </section>`;
      const docs = DOCENTI.map(d => `
        <article class="qs-card qs-rule-doc">
          <div class="qs-rule-doc-head">
            ${this.qsSticker(d.avatar, 'sm')}
            <h4>${this.escapeHtml(d.nome)}</h4>
            <span class="qs-mk-cost">${Number(d.costoCFA) || 0} CFA</span>
          </div>
          <ul class="qs-rule-list" role="list">${toList(d.specificEvents).map(se => this.qsRuleRow('', se.desc, se.pt)).join('')}</ul>
        </article>`).join('');

      const idx = (id, label) => `<button type="button" class="qs-chip qs-chip--pick qs-rule-jump" data-qs-key="idx-${id}" onclick="app.qsScrollToRule('${id}')">${label}</button>`;
      this.qsPaint(root, `
        <p class="qs-help">Tabella completa di tutte le dinamiche d'aula, vita da campus ed eventi specifici.</p>
        <nav class="qs-rule-index" aria-label="Indice rapido del regolamento">
          ${idx('qs-reg-a', 'A · Lezioni')}${idx('qs-reg-b', 'B · Campus')}${idx('qs-reg-d', 'C · Docenti')}
        </nav>
        ${block('qs-reg-a', 'A', 'Attività &amp; Lezioni Generali', att)}
        ${block('qs-reg-b', 'B', 'Vita da Campus &amp; Lore Accademica', campus)}
        <section id="qs-reg-d" class="qs-rule-docs" aria-labelledby="qs-reg-d-h">
          <h3 class="qs-card-title qs-rule-docs-title" id="qs-reg-d-h" tabindex="-1"><span class="qs-rule-letter" aria-hidden="true">C</span>Eventi Specifici dei ${DOCENTI.length} Docenti</h3>
          <div class="qs-rule-docs-grid">${docs}</div>
        </section>`);
    },

    // ============================================================
    // SECRET RULES
    // ============================================================

    renderSecretRules() {
      const root = this.qsScreenRoot('tab-secret', 'qs-secret');
      if (!root) return;
      const myCollegaId = this.qsMyDeployedCollega();
      const isMaster = this.qsIsMaster();

      const cards = COLLEGHI.map((col, k) => {
        const deployed = !!myCollegaId && col.id === myCollegaId;
        const open = deployed || isMaster;
        const head = `
          <div class="qs-sec-head">
            ${this.qsSticker(col.avatar)}
            <div class="qs-sec-who">
              <h3>${this.escapeHtml(col.nome)}</h3>
              <span>${this.escapeHtml(col.fascia)} (${Number(col.costoCFA) || 0} CFA)</span>
            </div>
            ${open
              ? `<span class="qs-chip qs-chip--ok">${this.qsIcon('lock-simple-open', 'fill')}${deployed ? 'Sbloccata in squadra' : 'Anteprima Master'}</span>`
              : `<span class="qs-chip qs-chip--no">${this.qsIcon('lock-simple', 'fill')}Top secret</span>`}
          </div>`;
        // Il testo delle regole entra nel DOM solo per chi può leggerlo
        if (open) {
          return `
            <article class="qs-card qs-sec-card qs-sec-card--open">
              ${head}
              <ul class="qs-rule-list" role="list">${toList(col.secretRules).map(r => this.qsRuleRow('', r.desc, r.pt)).join('')}</ul>
            </article>`;
        }
        return `
          <article class="qs-card qs-sec-card qs-sec-card--sealed" style="--qs-tilt:${k % 2 ? '0.5deg' : '-0.5deg'}">
            ${head}
            <div class="qs-sec-envelope">
              <span class="qs-sec-seal" aria-hidden="true">${this.qsIcon('seal', 'fill')}</span>
              <div class="qs-sec-cipher" aria-hidden="true">████████████████████████████████████████████████</div>
            </div>
            <p class="qs-sec-hint">Regola criptata! Schiera <strong>${this.escapeHtml(col.nome)}</strong> e conferma definitivamente la tua squadra per decrittare questa regola segreta.</p>
          </article>`;
      }).join('');

      this.qsPaint(root, `
        <p class="qs-help">Attenzione: la regola è mostrata in chiaro solo per il collega che hai schierato nella tua squadra confermata.</p>
        <div class="qs-sec-list">${cards}</div>`);
    },

    // ============================================================
    // SOFFIATE DEL MASTER
    // ============================================================

    renderMasterTips() {
      const root = this.qsScreenRoot('tab-soffiate', 'qs-tips');
      if (!root) return;
      const allowed = this.qsMyDeployedCollega() === 'collega-martina' || this.qsIsMaster();

      if (!allowed) {
        // Schermata misteriosa: non svela come sbloccarla (come nel Default)
        root.innerHTML = this.qsBachecaGate('lock-simple', 'Sezione ad accesso riservato',
          'Questo canale è protetto dal Master. Verrà sbloccato solo al verificarsi di determinate condizioni segrete di gioco!', '');
        return;
      }

      const tips = toList(this.getData('fanta_tips')).filter(Boolean);
      const body = tips.length ? tips.map((tip, k) => `
        <article class="qs-card qs-tip" style="--qs-tilt:${k % 2 ? '0.5deg' : '-0.5deg'}">
          <div class="qs-tip-top">
            <span class="qs-chip qs-chip--yellow">${this.qsIcon('crown', 'fill')}Canale riservato Master</span>
            ${tip.data ? `<span class="qs-notice-date">${this.escapeHtml(tip.data)}</span>` : ''}
          </div>
          <h3 class="qs-tip-title">${this.escapeHtml(tip.titolo || '')}</h3>
          <p class="qs-tip-text">${this.escapeHtml(tip.testo || '')}</p>
        </article>`).join('')
        : `<p class="qs-home-empty">Nessuna soffiata nel caveau, per ora.</p>`;

      this.qsPaint(root, `
        <p class="qs-help">Gossip confidenziale, probabilità di bonus e leak dal collegio docenti.</p>
        <div class="qs-tip-list">${body}</div>`);
    },

    // ============================================================
    // PROFILO (avatar, emoji, foto, statistiche, tema). Palette: solo nel Default.
    // Le azioni sono quelle ereditate: setProfileEmoji, handleProfilePhotoUpload, removeProfilePhoto.
    // ============================================================

    renderUserProfile(containerId = 'userProfilePanel') {
      const container = document.getElementById(containerId);
      if (!container) return;
      const user = this.currentUser;
      if (!user) {
        container.innerHTML = '';
        return;
      }
      const prof = this.getUserProfile(user.username);
      const isMaster = user.role === 'master';
      const hasPhoto = !!this.safeImageUrl(prof.avatarPhoto);
      const users = this.getData('fanta_users') || INITIAL_USERS;
      const me = users.find(x => x.username === user.username);
      const current = prof.avatarEmoji || (me && me.avatar) || '';
      const emojis = ['👑', '🎨', '🎭', '🦊', '🐱', '☕', '🍷', '⚽', '🚀', '💎', '🌸', '⚡', '🕶️', '🎀', '📚'];

      const standing = this.getStandings().find(r => r.username === user.username);
      const approved = toList(this.getData('fanta_reports')).filter(r => r && r.autore === user.username && r.stato === 'approvata').length;
      const stat = (label, value, extra = '') => `
        <div class="qs-pstat">
          <span class="qs-pstat-label">${label}</span>
          <span class="qs-pstat-value${extra}">${value}</span>
        </div>`;
      const stats = [
        standing && !isMaster ? stat('Posizione', `${standing.rank}°`) : '',
        standing && !isMaster ? stat('Punti', this.qsPoints(standing.points)) : '',
        stat('Segnalazioni approvate', approved)
      ].join('');

      container.innerHTML = `
        <div class="qs-profile">
          <span class="qs-sticker qs-sticker--xl">${this.qsAvatarFace(user.username)}</span>
          <h2 class="qs-modal-title">${this.escapeHtml(user.username)}</h2>
          <span class="qs-chip${isMaster ? ' qs-chip--yellow' : ''}">${isMaster ? `${this.qsIcon('crown', 'fill')} Master` : 'Allenatore'}</span>
        </div>
        <div class="qs-pstats">${stats}</div>

        <h3 class="qs-card-title qs-profile-h">${this.qsIcon('smiley')}Scegli la tua emoji</h3>
        <div class="qs-emoji-grid" role="group" aria-label="Emoji del profilo">
          ${emojis.map(em => `
            <button type="button" class="qs-emoji-btn${!hasPhoto && em === current ? ' is-on' : ''}" onclick="app.setProfileEmoji('${em}')" aria-label="Emoji ${em}" aria-pressed="${!hasPhoto && em === current}">${em}</button>`).join('')}
        </div>

        <h3 class="qs-card-title qs-profile-h">${this.qsIcon('camera')}Foto profilo</h3>
        <div class="qs-photo-row">
          <label class="qs-btn qs-btn--ghost qs-file-btn">
            ${this.qsIcon('camera')}<span>Carica una foto</span>
            <input type="file" accept="image/*" class="qs-visually-hidden" onchange="app.handleProfilePhotoUpload(event)">
          </label>
          ${hasPhoto ? `<button type="button" class="qs-btn qs-btn--no qs-file-btn" onclick="app.removeProfilePhoto()">${this.qsIcon('trash')}<span>Rimuovi foto</span></button>` : ''}
        </div>

        <button type="button" class="qs-btn qs-btn--primary qs-btn--block qs-profile-theme" onclick="app.closeAllModals(); FantaTheme.openPicker()">${this.qsIcon('palette')}<span>Tema</span></button>`;
    },

    // ============================================================
    // EVENTO (HALLOWEEN / CALENDARIO DELL'AVVENTO)
    // ============================================================

    qsAdventSeenKey(day) {
      const who = (this.currentUser && this.currentUser.username) || 'ospite';
      return `qs_adv_seen_${who}_${day}`;
    },

    qsIsAdventSeen(day) {
      try { return localStorage.getItem(this.qsAdventSeenKey(day)) === '1'; } catch (e) { return false; }
    },

    qsMarkAdventSeen(day) {
      try { localStorage.setItem(this.qsAdventSeenKey(day), '1'); } catch (e) {}
    },

    qsOpenAdventDay(day, fromGrid = false) {
      const d = Number(day);
      if (!this.isAdventDayUnlocked(d)) return;
      const firstOpen = !this.qsIsAdventSeen(d);
      this.qsMarkAdventSeen(d);
      this._qsOpenAdventDay = d;

      if (firstOpen) {
        this.playSound('coin');
        this.fireConfetti();
        if (fromGrid) {
          const btn = document.querySelector(`[data-qs-adv-door="${d}"]`);
          if (btn) {
            btn.classList.remove('qs-adv-door--new');
            btn.classList.add('is-unwrapping');
            const badge = btn.querySelector('.qs-adv-new-tag');
            if (badge) badge.remove();
          }
        }
      } else {
        this.playSound('click');
      }

      this.qsPaintAdventModal(d);
      this.openModal('adventDayModal');
    },

    qsPaintAdventModal(day) {
      const body = document.getElementById('adventDayModalBody');
      if (!body) return;
      const d = this.getAdventDayConfig(day);
      if (!d || !this.isAdventDayUnlocked(d.day)) {
        body.innerHTML = '';
        return;
      }

      const closed = this.isAdventDayClosed(d.day);
      const actions = toList(d.actions);
      const myName = this.currentUser ? this.currentUser.username : '';
      const answers = d.quiz ? this.getAdventQuizAnswers(d.day) : [];
      const myAnswer = myName ? answers.find(a => a.username === myName) : null;
      const isMaster = this.qsIsMaster();

      const actionsHtml = actions.length ? `
          <ul class="qs-adv-actions" role="list">
            ${actions.map(a => `
              <li class="qs-adv-action-row">
                <span class="qs-adv-action-label">${this.escapeHtml(a.label)}</span>
                ${this.qsPoints(a.pt)}
              </li>`).join('')}
          </ul>` : '';

      // Nei giorni del Quiz Lampo la domanda viene PRIMA dei punti: conta la velocità, niente scroll
      body.innerHTML = `
        <div class="qs-adv-modal-head">
          ${this.qsSticker(d.icon || '🎄', 'lg')}
          <div>
            <div class="qs-adv-modal-meta">
              <span class="qs-chip qs-chip--yellow">Casella ${d.day} / 24</span>
              <span class="qs-chip">${this.escapeHtml(d.date)}</span>
              <span class="qs-chip${closed ? ' qs-chip--ok' : ''}">${closed ? 'Risolta' : this.escapeHtml(d.tag || 'Aperta')}</span>
            </div>
            <h2 class="qs-modal-title" id="qsAdventTitle">${this.escapeHtml(d.title)}</h2>
          </div>
        </div>
        <p class="qs-adv-modal-desc">${this.escapeHtml(d.desc)}</p>
        ${d.quiz ? '' : actionsHtml}
        ${d.quiz ? `
          <div class="qs-adv-quiz-box">
            <h3 class="qs-adv-quiz-title">${this.qsIcon('lightning', 'fill')}<span>Quiz Lampo in diretta</span></h3>
            <p class="qs-adv-quiz-prompt">${this.escapeHtml(d.quiz.prompt)}</p>
            ${myAnswer ? `
              <div class="qs-adv-quiz-sent">
                Risposta inviata alle <b>${this.escapeHtml(myAnswer.timeLabel || '…')}</b>: «${this.escapeHtml(myAnswer.text)}»
              </div>` : closed ? `
              <div class="qs-adv-quiz-sent">Quiz chiuso: le risposte non sono più accettate.</div>` : `
              <form class="qs-adv-quiz-form" onsubmit="event.preventDefault(); app.qsSubmitAdventQuiz(${d.day})">
                <input type="text" id="qsAdvQuizInput" class="qs-input" placeholder="${this.escapeHtml(d.quiz.placeholder || 'Scrivi la tua risposta...')}" autocomplete="off" required>
                <button type="submit" class="qs-btn qs-btn--primary qs-btn--block">${this.qsIcon('paper-plane-tilt', 'fill')}<span>Prenotati e invia risposta</span></button>
              </form>`}
            ${isMaster && answers.length ? `
              <div class="qs-adv-quiz-list">
                <b>Ordine di arrivo (${answers.length}):</b>
                ${answers.map((a, i) => `<div>${i + 1}° · <b>${this.escapeHtml(a.username)}</b> (${this.escapeHtml(a.timeLabel)}): ${this.escapeHtml(a.text)}</div>`).join('')}
              </div>` : ''}
          </div>
          ${actionsHtml}` : `
          <button type="button" class="qs-btn qs-btn--primary qs-btn--block" onclick="app.qsSendAdventProof(${d.day})">
            ${this.qsIcon('camera', 'fill')}<span>Manda una prova in Bacheca</span>
          </button>`}`;
    },

    // "Manda una prova in Bacheca": apre la nuova segnalazione già compilata con la casella
    // (prima chiamava app.openNewReportModal, che non esiste: il pulsante chiudeva la finestra e basta)
    qsSendAdventProof(day) {
      const d = this.getAdventDayConfig(day);
      this.closeAllModals();
      const plus = document.getElementById('btnOpenNewReportModal');
      if (!d || !plus) return;
      plus.click();
      const modal = document.getElementById('newReportModal');
      if (!modal || !modal.classList.contains('active')) return; // es. squadra non confermata: c'è già l'avviso
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal('reportEventoSelect', '');
      setVal('reportCustomCatInput', `Calendario dell'Avvento · Casella ${d.day}`);
      setVal('reportTitoloInput', `Casella ${d.day}: ${QSLogic.stripLeadingEmoji(d.title || '')}`);
      const firstBonus = toList(d.actions).find(a => Number(a.pt) > 0);
      if (firstBonus) setVal('reportPuntiInput', Number(firstBonus.pt));
      const desc = document.getElementById('reportDescInput');
      if (desc) desc.focus();
    },

    qsSubmitAdventQuiz(day) {
      const inp = document.getElementById('qsAdvQuizInput');
      if (!inp) return;
      this.submitAdventQuizAnswer(day, inp.value).then(ok => {
        if (ok) this.qsPaintAdventModal(day);
      });
    },

    qsRenderAdvent(root, event) {
      const days = toList(event.days);
      const order = Array.isArray(event.gridOrder) && event.gridOrder.length === days.length
        ? event.gridOrder
        : days.map(d => d.day);
      const unlockedDays = days.filter(d => this.isAdventDayUnlocked(d.day));
      const newDays = unlockedDays.filter(d => !this.qsIsAdventSeen(d.day));
      const latestDay = newDays.length
        ? newDays[newDays.length - 1]
        : (unlockedDays.length ? unlockedDays[unlockedDays.length - 1] : null);
      const clean = t => this.escapeHtml(QSLogic.stripLeadingEmoji(t || ''));

      const doorsHtml = order.map(num => {
        const d = days.find(x => x.day === num);
        if (!d) return '';
        const unlocked = this.isAdventDayUnlocked(d.day);
        const closed = this.isAdventDayClosed(d.day);
        const seen = unlocked && this.qsIsAdventSeen(d.day);
        const isNew = unlocked && !seen;

        if (!unlocked) {
          return `
            <div class="qs-adv-door qs-adv-door--locked" aria-label="Casella ${d.day}, sigillata">
              <span class="qs-adv-num">${d.day}</span>
              <span>${this.qsIcon('lock-simple', 'fill')}</span>
              <span class="qs-adv-door-date">Sigillata</span>
            </div>`;
        }

        return `
          <button type="button" class="qs-adv-door${isNew ? ' qs-adv-door--new' : ''}${closed ? ' qs-adv-door--closed' : ''}" data-qs-adv-door="${d.day}" onclick="app.qsOpenAdventDay(${d.day}, true)">
            ${isNew ? '<span class="qs-adv-new-tag">Nuova!</span>' : ''}
            <span class="qs-adv-num">${d.day}</span>
            <span class="qs-adv-door-icon" aria-hidden="true">${this.escapeHtml(d.icon || '🎄')}</span>
            ${closed
              ? `<span class="qs-adv-done-tag">${this.qsIcon('check', 'bold')}Risolta</span>`
              : `<span class="qs-adv-door-date">${this.escapeHtml(d.date)}</span>`}
          </button>`;
      }).join('');

      this.qsPaint(root, `
        <div class="qs-stage qs-adv-stage">
          <span class="qs-badge-sticker">${clean(event.badge)}</span>
          <h3 class="qs-ev-title">${clean(event.titolo)}</h3>
          <span class="qs-chip qs-chip--yellow">${this.escapeHtml(event.dateLabel || '')}</span>
          <p class="qs-ev-text">${this.escapeHtml(event.intro || '')}</p>
          <div class="qs-adv-stats">
            <span class="qs-chip qs-chip--ok">${this.qsIcon('gift', 'fill')}Sbloccate: ${unlockedDays.length} / ${days.length}</span>
            ${newDays.length ? `<span class="qs-chip qs-chip--yellow">${this.qsIcon('sparkle', 'fill')}Da scartare: ${newDays.length}</span>` : ''}
          </div>
          ${latestDay ? `
            <button type="button" class="qs-btn qs-btn--primary qs-adv-quick" onclick="app.qsOpenAdventDay(${latestDay.day}, false)">
              ${this.qsIcon(newDays.length ? 'gift' : 'star', 'fill')}
              <span>${newDays.length ? `Scarta la casella #${latestDay.day}` : `Rivedi l'ultima casella (#${latestDay.day})`}</span>
            </button>` : ''}
        </div>
        <div class="qs-adv-grid" role="list" aria-label="Caselle del Calendario dell'Avvento">
          ${doorsHtml}
        </div>`);

      // Se la modale di una casella è aperta, aggiornala in diretta (es. dopo invio Quiz Lampo)
      const modal = document.getElementById('adventDayModal');
      if (modal && modal.classList.contains('active') && this._qsOpenAdventDay) {
        this.qsPaintAdventModal(this._qsOpenAdventDay);
      }
    },

    renderEvent() {
      const root = this.qsScreenRoot('tab-evento', 'qs-event');
      if (!root) return;
      const event = typeof CURRENT_EVENT !== 'undefined' ? CURRENT_EVENT : null;
      const clean = t => this.escapeHtml(QSLogic.stripLeadingEmoji(t || ''));

      if (event && event.active && event.type === 'advent') {
        this.qsRenderAdvent(root, event);
        return;
      }

      if (!event || !event.active) {
        this.qsPaint(root, `
          <div class="qs-stage qs-ev-stage">
            <span class="qs-badge-sticker qs-badge-sticker--down">Chiuso</span>
            <span class="qs-ev-icon" aria-hidden="true">${this.qsIcon('confetti', 'fill')}</span>
            <h3 class="qs-ev-title">Sezione Evento Momentaneamente Chiusa</h3>
            <span class="qs-chip qs-chip--yellow">${this.qsIcon('ghost', 'fill')}Evento Halloween 2026 Concluso</span>
            <p class="qs-ev-text">L'evento speciale di Halloween del 30 e 31 Ottobre si è concluso con successo e tutti i bonus e malus sono stati conteggiati nella classifica generale.<br>Questa sezione si riaprirà in occasione del prossimo evento a sorpresa annunciato dal Master!</p>
            <button type="button" class="qs-btn qs-btn--primary" onclick="app.switchTab('classifica')">${this.qsIcon('trophy')}<span>Vai alla Classifica Live</span></button>
          </div>`);
        return;
      }

      const bonus = toList(event.bonus);
      const malus = toList(event.malus);
      const team = event.specialTeam;
      const rows = list => list.map(r => `
        <li class="qs-rule-row">
          ${this.qsSticker(r.icon, 'sm')}
          <div class="qs-rule-text"><b>${this.escapeHtml(r.nome)}</b><span>${this.escapeHtml(r.desc)}</span></div>
          ${this.qsPoints(r.pt)}
        </li>`).join('');

      this.qsPaint(root, `
        <div class="qs-stage qs-ev-stage">
          <span class="qs-badge-sticker">${clean(event.badge)}</span>
          <h3 class="qs-ev-title">${clean(event.titolo)}</h3>
          <span class="qs-chip qs-chip--yellow">${this.escapeHtml(event.dateLabel || '')}</span>
          <p class="qs-ev-text">${this.escapeHtml(event.intro || '')}</p>
        </div>
        ${team ? `
          <section class="qs-card qs-ev-team">
            ${this.qsSticker(team.icon, 'lg')}
            <div>
              <h3 class="qs-card-title">Regola Speciale Squadra: ${this.escapeHtml(team.nome)}</h3>
              <p class="qs-help">${this.escapeHtml(team.desc)}</p>
              <span class="qs-points qs-up">+${Number(team.pt) || 0} pt a ciascuna squadra presente</span>
            </div>
          </section>` : ''}
        <section class="qs-card qs-rule-block">
          <h3 class="qs-card-title">${this.qsIcon('medal', 'fill')}Bonus Collega (${bonus.length} Azioni)</h3>
          <p class="qs-help">I punti bonus conseguiti dal collega al Madween o durante la festa vengono accreditati a tutte le squadre che lo hanno schierato compagno di banco!</p>
          <ul class="qs-rule-list" role="list">${rows(bonus)}</ul>
        </section>
        <section class="qs-card qs-rule-block">
          <h3 class="qs-card-title">${this.qsIcon('skull', 'fill')}Malus Collega (${malus.length} Penalità)</h3>
          <p class="qs-help">Se il collega incorre in una di queste situazioni, i punti di penalità verranno sottratti da tutte le squadre che lo hanno in formazione.</p>
          <ul class="qs-rule-list" role="list">${rows(malus)}</ul>
        </section>`);
    }
  });
})();
