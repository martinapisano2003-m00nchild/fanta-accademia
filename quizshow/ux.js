/* ============================================================
   FANTA-ACCADEMIA · PROPOSTA UX
   Si carica dopo gli screen-*.js e ne ridefinisce alcuni metodi.
   Non cambia dati, regole o salvataggi: solo ordine, testi e comportamento dell'interfaccia.

   1. Navigazione: le pagine secondarie (dal menu) hanno "Indietro"
   2. Home: prima ciò che chiede un'azione, poi lo stato, poi lo storico
   3. Avvisi del Master: l'ultimo in evidenza e accorciato, gli altri raccolti
   4. Squadra sigillata: niente doppioni, numeri in primo piano
   5. Bacheca: la barra dei voti dice "x su y sì"
   6. Segnala: regola → punti automatici, categoria libera solo se serve, ricerca personaggi
   ============================================================ */
(function () {
  const P = QuizShowApp.prototype;
  const toList = QuizShowApp.toList;
  const qsNum = QuizShowApp.num;
  const QS_INTRO_MS = 1600;
  const MAIN_TABS = ['home', 'classifica', 'social', 'evento'];
  // Segnala: altezza della parte ferma in alto (titolo, passi, riassunto), per non nascondere sotto il titolo del passo
  const qsSheetHeadOff = () => {
    const h = document.querySelector('#newReportModal .qs-sheet-head');
    const p = document.querySelector('#newReportModal .qs-modal-panel');
    if (!h || !p) return 84;
    return h.offsetHeight + 10;
  };
  const BACK_LABEL = { home: 'Home', classifica: 'Classifica', social: 'Bacheca', evento: 'Evento' };
  const pct = n => `${Math.max(0, Math.min(100, n)).toFixed(1)}%`;

  // ---------- 1. Indietro nelle pagine secondarie ----------

  const baseSwitch = P.switchTab;
  P.switchTab = function (tabName) {
    const from = this.currentTab;
    baseSwitch.call(this, tabName);
    if (this.currentTab !== tabName) return;
    if (MAIN_TABS.includes(from) && !MAIN_TABS.includes(tabName)) this._qsBackTab = from;
    this.qsUxBack();
  };

  P.qsUxBack = function () {
    const tab = this.currentTab;
    if (!tab || MAIN_TABS.includes(tab)) return;
    const title = document.querySelector(`#tab-${tab} > .qs-section-title`);
    if (!title) return;
    const back = this._qsBackTab || 'home';
    // la freccia esiste già (pagina non ridisegnata): aggiorna solo dove porta, se no restava "Torna a Home" anche tornando in Classifica
    const old = title.querySelector('.qs-back-btn');
    if (old) { old.setAttribute('aria-label', `Torna a ${BACK_LABEL[back]}`); return; }
    title.insertAdjacentHTML('afterbegin',
      `<button type="button" class="qs-back-btn" onclick="app.switchTab(app._qsBackTab || 'home')" aria-label="Torna a ${BACK_LABEL[back]}">${this.qsIcon('arrow-left')}</button>`);
  };

  const baseRender = P.render;
  P.render = function () {
    baseRender.apply(this, arguments);
    this.qsUxBack();
  };

  // ---------- 2. Home ----------

  P.renderHome = function () {
    const sec = document.getElementById('tab-home');
    if (!sec) return;
    this.qsHookVisit();

    const user = this.currentUser;
    if (!user) { sec.innerHTML = this.qsHomeGuest(); return; }

    const gate = document.getElementById('gatekeeperOverlay');
    const login = document.getElementById('loginModal');
    const visible = sec.classList.contains('active') && !(gate && !gate.classList.contains('hidden'))
      && !(login && login.classList.contains('active'));
    if (visible && !this._qsHomeAnimated) { this._qsHomeAnimated = true; this._qsIntroAt = Date.now(); }
    const elapsed = this._qsIntroAt ? Date.now() - this._qsIntroAt : Infinity;
    const intro = elapsed < QS_INTRO_MS;

    const isMaster = user.role === 'master';
    const confirmed = this.isUserTeamConfirmed();
    const standings = this.getStandings();
    const me = standings.find(r => r.username === user.username) || null;
    const toVote = isMaster ? [] : this.qsPendingToVote(user.username);
    const pendingAll = this.qsPendingReportsCount();

    const delta = me ? QSLogic.visitDelta(this.getVisitBaseline(), { points: me.points, rank: me.rank }) : { pointsDelta: 0, rankDelta: 0 };
    const situation = QSLogic.hostSituation({
      isMaster, confirmed, rank: me ? me.rank : 0, total: standings.length,
      pointsDelta: delta.pointsDelta, rankDelta: delta.rankDelta, pendingVotes: toVote.length
    });
    const deltaVar = (situation === 'salito' || situation === 'sceso') ? Math.abs(delta.rankDelta) : qsNum(Math.abs(delta.pointsDelta));
    const line = QSLogic.fillLine(QSLogic.pickHostLine(window.QS_HOST_LINES, situation, user.username + this.qsTodayKey()), {
      nome: user.username, posizione: me ? me.rank : '', punti: me ? qsNum(me.points) : '0',
      delta: deltaVar, voti: isMaster ? pendingAll : toVote.length
    });

    let i = 0;
    const step = (extra = '') => ` data-qs-in style="--i:${i++}${extra}"`;
    const b = [`<h2 class="qs-visually-hidden">Home</h2>`];

    // a) Dove sei: la tua posizione è la prima cosa
    b.push(this.qsHomeHost(line, situation, step()));
    if (isMaster) b.push(this.qsHomeMasterStage(pendingAll, step()));
    else if (!confirmed) b.push(this.qsHomeDraftStage(step()));
    else b.push(this.qsHomeStage(me, standings, delta, step()));

    // b) Cosa aspetta il tuo voto
    if (confirmed && toVote.length) b.push(`<section class="qs-home-todo" aria-label="Da votare"${step()}>${this.qsHomeVoteCta(toVote, '')}</section>`);
    else if (confirmed && !isMaster) { const done = this.qsHomeVotedAll(user.username, step); if (done) b.push(done); }

    // c) Cos'è successo: le segnalazioni decise dal Master, con le foto
    if (isMaster || confirmed) b.push(this.qsHomeFeed(step));

    // d) L'evento in corso
    const ev = this.qsHomeEventCard();
    if (ev) b.push(`<div${step()}>${ev}</div>`);

    // e) Notizie dal Master
    b.push(this.qsHomeNotices(step));

    // f) La tua partita
    if (isMaster || confirmed) {
      if (!isMaster) b.push(this.qsHomeSquad(me && me.team, step()));
      b.push(this.qsHomeMiniBoard(standings, isMaster ? null : user.username, step()));
    }

    sec.innerHTML = `<div class="qs-home qs-home--ux${intro ? ' qs-home--intro' : ''}"${intro ? ` style="--qs-t:${elapsed}ms"` : ''}>${b.join('')}</div>`;
  };

  // Titoli di sezione: un solo verbo per "vai alla pagina completa"
  P.qsHomeHead = function (title, linkLabel, linkTab, linkAria) {
    return `
      <div class="qs-home-h">
        <h3>${title}</h3>
        ${linkLabel ? `<button type="button" class="qs-home-link" onclick="app.switchTab('${linkTab}')" aria-label="${linkAria}"><span>Vedi tutto</span>${this.qsIcon('arrow-right')}</button>` : ''}
      </div>`;
  };

  // Evento in corso: una riga d'ingresso in Home al posto della voce fissa nella barra
  P.qsHomeEventCard = function () {
    if (typeof CURRENT_EVENT === 'undefined' || !CURRENT_EVENT.active) return '';
    const days = toList(CURRENT_EVENT.days);
    const open = days.length && this.isAdventDayUnlocked ? days.filter(d => this.isAdventDayUnlocked(d.day)).length : null;
    const pctOpen = open !== null && days.length ? Math.round(open / days.length * 100) : 0;
    const prog = open !== null ? `${open} / ${days.length} caselle aperte` : this.escapeHtml(CURRENT_EVENT.dateLabel || 'In corso');
    return `
      <button type="button" class="qs-event-hero qs-event-row" onclick="app.switchTab('evento')" aria-label="Apri l'evento: ${this.escapeHtml(CURRENT_EVENT.titolo || 'Evento speciale')}, ${prog}">
        <span class="qs-badge-sticker qs-event-hero-live">${this.qsIcon('broadcast', 'fill')} In corso</span>
        <span class="qs-event-hero-icon" aria-hidden="true">${this.qsIcon('confetti', 'fill')}</span>
        <span class="qs-event-row-txt">
          <span class="qs-event-row-title">${this.escapeHtml(CURRENT_EVENT.titolo || 'Evento speciale')}</span>
          <span class="qs-event-row-prog">${open !== null ? `<b>${open}</b> / ${days.length} caselle aperte` : prog}</span>
        </span>
        <span class="qs-event-row-go" aria-hidden="true">${this.qsIcon('arrow-right')}</span>
      </button>`;
  };

  // ---------- 3. Avvisi: l'ultimo in evidenza, gli altri raccolti ----------

  P.qsHomeNotices = function (step) {
    const notices = toList(this.getData('fanta_notices')).filter(n => n && n.tipo !== 'RISULTATO SEGNALAZIONE');
    const head = `<div${step()}>${this.qsHomeHead('Dal Master')}</div>`;
    if (!notices.length) return head + `<p class="qs-home-empty"${step()}>Nessun avviso ufficiale al momento.</p>`;
    this._qsNoticeOpen = this._qsNoticeOpen || new Set();
    const card = (n, k, compact, more) => {
      const id = String(n.id || k);
      const tab = n.actionBtn && n.actionBtn.tab ? n.actionBtn.tab : null;
      const tipo = QSLogic.stripLeadingEmoji(n.tipo || n.badge || 'Avviso');
      const text = String(n.testo || '');
      const long = text.length > 180;
      const open = this._qsNoticeOpen.has(id);
      return `
        <article class="qs-card qs-notice${compact ? ' qs-notice--compact' : ''}">
          <div class="qs-notice-top">
            <span class="qs-notice-kind">${this.qsIcon('megaphone-simple', 'fill')}${this.escapeHtml(tipo)}</span>
            ${n.data ? `<span class="qs-notice-date">${this.escapeHtml(n.data)}</span>` : ''}
          </div>
          <h4 class="qs-notice-title">${this.escapeHtml(QSLogic.stripLeadingEmoji(n.titolo || ''))}</h4>
          ${text ? `<p class="qs-notice-text${long && !open ? ' is-clamped' : ''}">${this.escapeHtml(text)}</p>` : ''}
          ${(long || tab || more) ? `<div class="qs-notice-actions">
            <span class="qs-notice-links">
              ${long ? `<button type="button" class="qs-textlink" aria-expanded="${open}" onclick="app.qsToggleNotice('${this.escapeHtml(id)}')">${open ? 'Mostra meno' : 'Leggi tutto'}</button>` : ''}
              ${more ? `<button type="button" class="qs-textlink qs-notice-more" aria-expanded="${!!this._qsMoreNotices}" aria-controls="qsMoreNotices" onclick="app.qsToggleMoreNotices()">${this._qsMoreNotices ? 'Nascondi precedenti' : 'Avvisi precedenti'} <span class="qs-more-n">${more}</span></button>` : ''}
            </span>
            ${tab ? `<button type="button" class="qs-btn qs-btn--sm qs-notice-cta" onclick="app.switchTab('${tab}')"><span>${this.escapeHtml(QSLogic.stripLeadingEmoji(n.actionBtn.label || 'Vai'))}</span>${this.qsIcon('arrow-right')}</button>` : ''}
          </div>` : ''}
        </article>`;
    };
    const [first, ...rest] = notices;
    let html = head + `<div${step()}>${card(first, 0, false, rest.length)}</div>`;
    if (rest.length && this._qsMoreNotices) {
      html += `<div class="qs-more-body" id="qsMoreNotices"${step()}>${rest.map((n, k) => card(n, k + 1, true, 0)).join('')}</div>`;
    }
    return html;
  };

  P.qsToggleMoreNotices = function () {
    this._qsMoreNotices = !this._qsMoreNotices;
    this.renderHome();
  };

  P.qsToggleNotice = function (id) {
    this._qsNoticeOpen = this._qsNoticeOpen || new Set();
    if (this._qsNoticeOpen.has(id)) this._qsNoticeOpen.delete(id); else this._qsNoticeOpen.add(id);
    this.renderHome();
  };

  // ---------- 4. Squadra sigillata ----------

  P.qsSealedSquad = function () {
    const user = this.currentUser;
    const team = this.normalizeTeam((this.getData('fanta_teams') || {})[user.username]);
    const docs = team.docenti.map(id => DOCENTI.find(d => d.id === id)).filter(Boolean);
    const col = team.collega ? COLLEGHI.find(c => c.id === team.collega) : null;
    const all = [...docs.map(c => ({ c, col: false })), ...(col ? [{ c: col, col: true }] : [])];
    const spent = Number(team.cfaSpesi) || all.reduce((acc, x) => acc + x.c.costoCFA, 0);
    const me = this.getStandings().find(r => r.username === user.username);

    // Punti portati da ognuno: somma delle segnalazioni approvate che lo riguardano
    const gained = {};
    toList(this.getData('fanta_reports')).forEach(r => {
      if (!r || r.stato !== 'approvata') return;
      const ids = toList(r.personaggiIds).length ? toList(r.personaggiIds) : [r.personaggioId];
      new Set(ids.filter(Boolean).map(String)).forEach(id => {
        const g = gained[id] || (gained[id] = { pt: 0, n: 0 });
        g.pt += Number(r.punti) || 0; g.n += 1;
      });
    });
    const ptOf = c => gained[String(c.id)] || { pt: 0, n: 0 };
    const best = all.reduce((m, x) => (ptOf(x.c).pt > (m ? ptOf(m.c).pt : 0) ? x : m), null);
    const byPts = (a, b) => ptOf(b.c).pt - ptOf(a.c).pt;

    const row = x => {
      const g = ptOf(x.c);
      const info = g.n
        ? `<b class="qs-sq-pt${g.pt < 0 ? ' is-neg' : ''}">${QSLogic.formatPoints(g.pt)} pt</b> · ${g.n} ${g.n === 1 ? 'segnalazione' : 'segnalazioni'}`
        : 'Ancora nessun punto';
      const mvp = best && best === x ? `<span class="qs-sq-mvp">${this.qsIcon('star', 'fill')}MVP</span>` : '';
      return `
      <li><button type="button" class="qs-list-row${x.col ? ' qs-list-row--col' : ''}" data-id="${this.escapeHtml(x.c.id)}" onclick="app.openCharacterCard(this.dataset.id)">
        ${this.qsSticker(x.c.avatar)}
        <span class="qs-row-label"><span class="qs-sq-name">${this.escapeHtml(x.c.nome)}${mvp}</span><small>${info}</small></span>
        <span class="qs-chip qs-sq-cfa">${x.c.costoCFA} CFA</span>
        <span class="qs-row-go" aria-hidden="true">${this.qsIcon('caret-right')}</span>
      </button></li>`;
    };
    const faces = all.map(x => `
      <li${x.col ? ' class="qs-sealed-col"' : ''}>${this.qsSticker(x.c.avatar)}<span>${this.escapeHtml(x.c.nome)}</span></li>`).join('');

    return `
      <div class="qs-squadra qs-squadra--ux">
        <section class="qs-stage qs-sealed" aria-label="I numeri della tua squadra">
          <ul class="qs-sealed-row" role="list" aria-label="La tua squadra">${faces}</ul>
          <div class="qs-sealed-stats">
            <div><b>${me ? `${me.rank}°` : '–'}</b><span>posto</span></div>
            <div><b>${me ? qsNum(me.points) : 0}</b><span>punti</span></div>
            <div><b>${spent}</b><span>CFA spesi</span></div>
          </div>
        </section>
        <p class="qs-sealed-note">${this.qsIcon('lock-simple', 'fill')}<span>Squadra sigillata: solo il Master può riaprirla.</span></p>
        <h3 class="qs-list-h">Docenti <span>${docs.length}</span></h3>
        <ul class="qs-sealed-list" role="list">${all.filter(x => !x.col).sort(byPts).map(row).join('')}</ul>
        ${col ? `<h3 class="qs-list-h">Collega</h3><ul class="qs-sealed-list" role="list">${row({ c: col, col: true })}</ul>` : ''}
      </div>`;
  };

  // ---------- 4b. Evento: il palco resta quello originale, la descrizione si apre col pallino "i" ----------
  // La descrizione lunga serve la prima volta: accanto alla data c'è un pallino "i" che la apre e la chiude,
  // così le caselle si vedono subito. Tutto il resto del palco e della griglia resta com'era.
  const baseRenderAdvent = P.qsRenderAdvent;
  if (baseRenderAdvent) P.qsRenderAdvent = function (root) {
    const out = baseRenderAdvent.apply(this, arguments);
    try {
      const stage = root && root.querySelector('.qs-adv-stage');
      if (!stage || stage.dataset.qsUx) return out;
      const chip = stage.querySelector(':scope > .qs-chip--yellow');
      const text = stage.querySelector(':scope > .qs-ev-text');
      if (!chip || !text || !text.textContent.trim()) return out;
      stage.dataset.qsUx = '1';
      // La prima volta che si entra nell'Evento la descrizione parte aperta; dalle volte dopo chiusa
      if (this._qsEvInfoOpen === undefined) {
        let seen = false;
        try { seen = localStorage.getItem(this.qsEvIntroKey()) === '1'; } catch (e) {}
        this._qsEvInfoOpen = !seen;
      }
      const open = !!this._qsEvInfoOpen;
      stage.classList.toggle('is-info-open', open);
      const row = document.createElement('div');
      row.className = 'qs-ev-daterow';
      chip.before(row);
      row.appendChild(chip);
      row.insertAdjacentHTML('beforeend', `<button type="button" class="qs-ev-info" title="Come funziona" aria-expanded="${open}" aria-controls="qsEvIntro" onclick="app.qsToggleEvInfo()">${this.qsIcon('info', 'bold')}<span class="qs-visually-hidden">Come funziona l'evento</span></button>`);
      const more = document.createElement('div');
      more.className = 'qs-ev-more';
      more.id = 'qsEvIntro';
      if (!open) more.inert = true;
      text.before(more);
      more.appendChild(text);
    } catch (e) {}
    // Caselle sigillate: al tocco un piccolo scossone e un avviso, invece di non fare niente
    try {
      root.querySelectorAll('.qs-adv-door--locked:not([data-qs-lock])').forEach(door => {
        const n = (door.querySelector('.qs-adv-num') || {}).textContent || '';
        door.dataset.qsLock = n.trim();
        door.setAttribute('role', 'button');
        door.tabIndex = 0;
        door.setAttribute('onclick', 'app.qsAdvLockedTap(this)');
        door.setAttribute('onkeydown', "if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}");
      });
    } catch (e) {}
    // Caselle: la data al posto di "Sigillata" e la casella di oggi evidenziata
    try {
      const days = this.getAdventDays ? this.getAdventDays() : [];
      const now = new Date();
      const today = now.getMonth() === 11 ? now.getDate() : 0;   // il calendario va dall'1 al 24 dicembre
      root.querySelectorAll('.qs-adv-door').forEach(door => {
        const n = Number(((door.querySelector('.qs-adv-num') || {}).textContent || '').trim());
        if (!n) return;
        const locked = door.classList.contains('qs-adv-door--locked');
        if (locked) {
          const d = days.find(x => Number(x.day) === n);
          const parts = d && d.date ? String(d.date).split('·').map(x => x.trim()) : [];
          const short = parts[0] || '';
          const wday = parts[1] || short;                     // sotto il numero basta il giorno della settimana ("Ven")
          const lab = door.querySelector('.qs-adv-door-date');
          if (lab && wday) lab.textContent = wday;
          if (short) door.setAttribute('aria-label', `Casella ${n}, ${short}, sigillata`);
          if (today && n < today) door.classList.add('is-past');
        }
        // Neve: piena sulle caselle chiuse e sui pacchi da aprire; più leggera su quelle già aperte
        // dei giorni prima; nessuna su quella di oggi già aperta (le è caduta aprendola).
        const opened = !locked && !door.classList.contains('qs-adv-door--new');
        door.classList.toggle('qs-snow-gone', opened && n === today);
        door.classList.toggle('qs-snow-light', opened && n !== today);
        if (n === today && !door.querySelector('.qs-adv-today-tag')) {
          door.classList.add('is-today');
          door.insertAdjacentHTML('afterbegin', '<span class="qs-adv-today-tag">Oggi</span>');
        }
      });
    } catch (e) {}
    return out;
  };
  P.qsEvIntroKey = function () {
    return `qs_ev_intro_seen_${(this.currentUser && this.currentUser.username) || 'ospite'}`;
  };
  P.qsAdvLockedTap = function (door) {
    if (!door) return;
    door.classList.remove('is-locked-shake'); void door.offsetWidth; door.classList.add('is-locked-shake');
    // la neve sopra si scuote e ne cadono 4 fiocchi (in ux.css, sezione 43)
    if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      door.querySelectorAll('.qs-cap-flakes').forEach(el => el.remove());
      door.insertAdjacentHTML('beforeend', '<span class="qs-cap-flakes" aria-hidden="true"><i></i><i></i><i></i><i></i></span>');
      const fl = door.lastElementChild;
      setTimeout(() => fl && fl.remove(), 1100);
    }
    if (this.playSound) this.playSound('click');
    const now = Date.now();
    if (this._qsLockToastAt && now - this._qsLockToastAt < 1500) return;   // niente raffica di avvisi
    this._qsLockToastAt = now;
    this.showToast(`🔒 La casella ${this.escapeHtml(door.dataset.qsLock || '')} è ancora sigillata: il Master le apre giorno per giorno.`, 'info');
  };
  // Appena si apre la scheda Evento la descrizione conta come vista: la prossima volta parte chiusa
  const baseSwitchTabEv = P.switchTab;
  P.switchTab = function (tab) {
    const r = baseSwitchTabEv.apply(this, arguments);
    if (tab === 'evento') { try { localStorage.setItem(this.qsEvIntroKey(), '1'); } catch (e) {} }
    return r;
  };
  P.qsToggleEvInfo = function () {
    this._qsEvInfoOpen = !this._qsEvInfoOpen;
    const open = this._qsEvInfoOpen;
    const stage = document.querySelector('#tab-evento .qs-adv-stage');
    if (!stage) return;
    stage.classList.toggle('is-info-open', open);
    const btn = stage.querySelector('.qs-ev-info');
    if (btn) btn.setAttribute('aria-expanded', String(open));
    const more = stage.querySelector('.qs-ev-more');
    if (more) more.inert = !open;
  };

  // ---------- 4c. Casella dell'Avvento: regole al centro, ognuna si tocca per segnalarla ----------
  // In alto una sola riga piccola (casella · data · tipo) al posto delle tre etichette, così il titolo respira.
  // Le regole diventano schede: quelle su docenti e compagni aprono Segnala già compilato;
  // quelle per gli allenatori restano ferme (i punti li dà il Master). La descrizione, che ripete
  // le regole, scende sotto in piccolo. Il bottone unico "Manda una prova" resta solo dove non c'è
  // nessuna regola da toccare.
  // anche le regole per gli allenatori si segnalano: gli allenatori sono anche colleghi (sezione 64)
  const ADV_REPORTABLE = a => a && (a.target === 'docente' || a.target === 'collega' || a.target === 'coach');
  const baseAdvModal = P.qsPaintAdventModal;
  if (baseAdvModal) P.qsPaintAdventModal = function (day) {
    baseAdvModal.apply(this, arguments);
    const body = document.getElementById('adventDayModalBody');
    const d = this.getAdventDayConfig(day);
    if (!body || !d || !body.firstElementChild) return;
    const esc = s => this.escapeHtml(s == null ? '' : String(s));
    const closed = this.isAdventDayClosed(d.day);

    const head = body.querySelector('.qs-adv-modal-head');
    if (head) head.classList.add('qs-advm-head');
    const meta = body.querySelector('.qs-adv-modal-meta');
    if (meta) {
      const k = document.createElement('p');
      k.className = 'qs-advm-kicker';
      k.innerHTML = `<b>Casella ${d.day}</b><span aria-hidden="true"> · </span>${esc(d.date)}<span aria-hidden="true"> · </span>`
        + (closed ? `<span class="qs-advm-ok">${this.qsIcon('check', 'bold')}Risolta</span>` : esc(d.tag || 'Aperta'));
      meta.remove();
      if (head) head.before(k); else body.prepend(k);
    }

    const actions = toList(d.actions);
    if (d.quiz || !actions.length) return;
    const oldList = body.querySelector('.qs-adv-actions');
    const desc = body.querySelector('.qs-adv-modal-desc');
    const proof = body.querySelector('.qs-adv-modal-desc ~ .qs-btn');
    const canTap = !closed && actions.some(ADV_REPORTABLE);

    const card = a => {
      const label = `<span class="qs-advm-rule-txt"><b>${esc(a.label)}</b>`;
      if (canTap && ADV_REPORTABLE(a)) {
        return `<li><button type="button" class="qs-advm-rule" onclick="app.qsSendAdventProof(${d.day}, '${this.jsId(a.id)}')">`
          + `${label}<small>${this.qsIcon('camera', 'fill')}Tocca per segnalarlo</small></span>`
          + `${this.qsPoints(a.pt)}<span class="qs-advm-go" aria-hidden="true">${this.qsIcon('caret-right', 'bold')}</span></button></li>`;
      }
      const note = closed ? '' : a.target === 'coach' ? 'Punti all\'allenatore: li assegna il Master' : '';
      return `<li><div class="qs-advm-rule is-static">${label}${note ? `<small>${note}</small>` : ''}</span>${this.qsPoints(a.pt)}</div></li>`;
    };

    const sec = document.createElement('div');
    sec.className = 'qs-advm-rules-wrap';
    sec.innerHTML = `<h3 class="qs-advm-h">${closed ? 'Le regole della casella' : 'Come si fanno punti'}</h3>`
      + `<ul class="qs-advm-rules" role="list">${actions.map(card).join('')}</ul>`;
    (desc || oldList || body.lastElementChild).before(sec);
    if (oldList) oldList.remove();
    if (desc) desc.classList.add('qs-advm-note');
    if (desc) sec.after(desc);
    if (proof && canTap) proof.remove();
  };

  // ---------- 5. Barra dei voti più chiara ----------

  // La barra dei voti resta quella originale (sì / no, bandierina della soglia, "servono N sì")

  // ---------- 6. Segnala: tre passi che si aprono uno alla volta ----------

  const STEPS = 3;
  const $ = id => document.getElementById(id);

  P.qsWizardReset = function () {
    this._qsStep = 1;
    this._qsStepDone = new Set();
    this._qsPickKind = 'doc';
    this._qsAllowedIds = null;
    const pre = $('qsAdvPrefill'); if (pre) pre.remove();
    const search = $('qsCharSearch'); if (search) search.value = '';
    const sel = $('reportEventoSelect'); if (sel) sel.value = '';
    ['reportTitoloInput', 'reportDescInput', 'reportCustomCatInput', 'reportFotoUrlInput'].forEach(id => { const el = $(id); if (el) el.value = ''; });
    const pts = $('reportPuntiInput'); if (pts) pts.value = '0';
    this.qsCatMode('rule', true);
    this.qsPickKind('doc');
    this.qsPtsSync();
    for (let n = 1; n <= STEPS; n++) { const e = $(`qsStepErr${n}`); if (e) e.textContent = ''; }
    this.qsStepRender(false);
  };

  P.qsStepRender = function (animate = true) {
    const form = $('formNewReport');
    if (!form) return;
    form.classList.toggle('is-last', this._qsStep === STEPS);
    form.querySelectorAll('.qs-step').forEach(sec => {
      const n = Number(sec.dataset.step);
      const open = n === this._qsStep;
      const done = this._qsStepDone.has(n) && !open;
      const locked = !open && !done && n > this._qsStep;
      sec.classList.toggle('is-open', open);
      sec.classList.toggle('is-done', done);
      sec.classList.toggle('is-locked', locked);
      sec.classList.toggle('no-anim', !animate);
      const head = sec.querySelector('.qs-step-head');
      head.setAttribute('aria-expanded', String(open));
      head.disabled = locked;
      sec.querySelector('.qs-step-body').inert = !open;
    });
    this.qsStepsBar();
    this.qsStepSummaries();
  };

  // Barra dei passi sotto il titolo: 1 Cosa · 2 Chi · 3 Prova. Si colora man mano;
  // toccando un passo già fatto ci si torna. I passi ancora chiusi non occupano più spazio in fondo.
  P.qsStepsBar = function () {
    const head = document.querySelector('#newReportModal .qs-sheet-head');
    if (!head) return;
    // Titolo come quelli delle pagine (Home, Classifica, Bacheca…): tessera gialla con l'icona + scritta
    const title = document.getElementById('qsReportTitle');
    if (title && !title.querySelector('.qs-title-icon')) {
      title.classList.add('qs-report-title');
      title.insertAdjacentHTML('afterbegin', `<span class="qs-title-icon" aria-hidden="true">${this.qsIcon('megaphone-simple')}</span>`);
    }
    let bar = document.getElementById('qsStepsBar');
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'qsStepsBar';
      bar.className = 'qs-steps-bar';
      bar.setAttribute('aria-label', 'Passi della segnalazione');
      bar.innerHTML = [['1', 'Cosa'], ['2', 'Chi'], ['3', 'Prova']].map(([n, t], i) =>
        `${i ? '<span class="qs-steps-line" aria-hidden="true"></span>' : ''}<button type="button" class="qs-steps-dot" data-go="${n}" onclick="app.qsStepGo(${n})"><span class="qs-steps-n">${n}</span><span class="qs-steps-t">${t}</span></button>`).join('');
      head.appendChild(bar);
    }
    const cur = this._qsStep || 1;
    const done = this._qsStepDone || new Set();
    bar.querySelectorAll('.qs-steps-dot').forEach(b => {
      const n = Number(b.dataset.go);
      const isCur = n === cur;
      const isDone = done.has(n) && !isCur;
      let reachable = true;
      for (let k = 1; k < n; k++) if (!done.has(k)) reachable = false;
      b.classList.toggle('is-current', isCur);
      b.classList.toggle('is-done', isDone);
      b.disabled = !isCur && !reachable;
      if (isCur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    bar.querySelectorAll('.qs-steps-line').forEach((l, i) => l.classList.toggle('is-done', done.has(i + 1)));
  };

  // Tastiera del telefono: mentre scrivi, il foglio si adatta allo spazio che resta sopra la tastiera,
  // il piede (passi + Invia) si nasconde per non coprire il campo e il campo resta in vista.
  (function () {
    const vv = window.visualViewport;
    const modal = () => document.getElementById('newReportModal');
    const isText = el => el && el.matches && el.matches('input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select');
    const coarse = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    let typing = false;
    const sync = () => {
      const m = modal();
      if (!m) return;
      const kbH = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      const kb = typing || kbH > 120;
      m.classList.toggle('qs-kb', kb && m.classList.contains('active'));
      if (vv) {
        m.style.setProperty('--qs-vvh', `${Math.round(vv.height)}px`);
        m.style.setProperty('--qs-vvt', `${Math.round(vv.offsetTop)}px`);
      }
    };
    const keepInView = el => setTimeout(() => {
      if (document.activeElement === el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 320);
    document.addEventListener('focusin', e => {
      const m = modal();
      if (!m || !m.contains(e.target) || !isText(e.target) || !coarse()) return;
      typing = true; sync(); keepInView(e.target);
    });
    document.addEventListener('focusout', e => {
      const m = modal();
      if (!m || !m.contains(e.target)) return;
      setTimeout(() => {
        if (isText(document.activeElement) && m.contains(document.activeElement)) return;
        typing = false; sync();
      }, 60);
    });
    if (vv) { vv.addEventListener('resize', sync); vv.addEventListener('scroll', sync); }
  })();

  P.qsStepSummaries = function () {
    const t = ($('reportTitoloInput') || {}).value || '';
    const sel = $('reportEventoSelect');
    const cat = this._qsCatMode === 'free' ? (($('reportCustomCatInput') || {}).value || '') : (sel && sel.value) || '';
    const s1 = $('qsStepSum1'); if (s1) s1.textContent = this._qsStepDone.has(1) ? [t, cat].filter(Boolean).join(' · ') : '';
    const ids = this._selectedReportCharIds || [];
    const names = ids.map(id => (this.qsFindCharacter(id) || {}).nome).filter(Boolean);
    const s2 = $('qsStepSum2'); if (s2) s2.textContent = this._qsStepDone.has(2) ? names.join(', ') : '';
    const s3 = $('qsStepSum3'); if (s3) s3.textContent = '';
  };

  P.qsStepValid = function (n) {
    if (n === 1) {
      if (!($('reportTitoloInput').value || '').trim()) return { msg: 'Scrivi un titolo.', el: 'reportTitoloInput' };
      if (!($('reportDescInput').value || '').trim()) return { msg: 'Racconta cosa è successo.', el: 'reportDescInput' };
      if (this._qsCatMode === 'free' && !($('reportCustomCatInput').value || '').trim()) return { msg: 'Dai un nome alla categoria, o scegline una dal regolamento.', el: 'reportCustomCatInput' };
    }
    if (n === 2 && !(this._selectedReportCharIds || []).length) return { msg: 'Scegli almeno una persona.', el: 'qsCharSearch' };
    if (n === 3 && !(Number($('reportPuntiInput').value) || 0)) return { msg: 'Scegli quanti punti proporre: non possono essere zero.', el: 'reportPuntiInput' };
    return null;
  };

  P.qsStepNext = function (n) {
    const err = this.qsStepValid(n);
    const box = $(`qsStepErr${n}`);
    if (err) {
      if (box) box.textContent = err.msg;
      const el = $(err.el); if (el) el.focus();
      const sec = document.querySelector(`.qs-step[data-step="${n}"]`);
      if (sec) { sec.classList.remove('is-shake'); void sec.offsetWidth; sec.classList.add('is-shake'); }
      return false;
    }
    if (box) box.textContent = '';
    this._qsStepDone.add(n);
    if (n < STEPS) this.qsStepGo(n + 1);
    return true;
  };

  P.qsStepGo = function (n) {
    // Si torna liberamente indietro; avanti solo passando dai passi precedenti
    for (let k = 1; k < n; k++) if (!this._qsStepDone.has(k)) return;
    this._qsStep = n;
    this.qsStepRender(true);
    const sec = document.querySelector(`.qs-step[data-step="${n}"]`);
    const panel = document.querySelector('#newReportModal .qs-modal-panel');
    if (sec && panel) setTimeout(() => {
      const top = sec.offsetTop - qsSheetHeadOff();
      panel.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      const first = [...sec.querySelectorAll('.qs-step-body input:not([type=hidden]):not([type=file]), .qs-step-body textarea')].find(el => el.offsetParent !== null);
      // con mouse e tastiera (anche sui PC che "dicono" di avere il touch) il cursore va nel passo nuovo
      const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (first && n !== 2 && fine) first.focus({ preventScroll: true });
      else if (fine) { const h = sec.querySelector('.qs-step-head'); if (h) h.focus({ preventScroll: true }); }
    }, 280);
  };

  // Categoria: dal regolamento (punti automatici) oppure a scelta
  P.qsCatMode = function (mode, silent) {
    this._qsCatMode = mode;
    document.querySelectorAll('[data-cat-mode]').forEach(b => {
      const on = b.dataset.catMode === mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
    });
    document.querySelectorAll('[data-cat-pane]').forEach(p => { p.hidden = p.dataset.catPane !== mode; });
    const sel = $('reportEventoSelect');
    if (mode === 'free' && sel && sel.value) { sel.value = ''; this.qsRuleHint(); }
    if (mode === 'rule') { const c = $('reportCustomCatInput'); if (c) c.value = ''; }
    if (!silent) { const f = $(mode === 'free' ? 'reportCustomCatInput' : 'qsRuleTrigger'); if (f) f.focus(); }
  };

  P.qsRuleHint = function () {
    const sel = $('reportEventoSelect'); const hint = $('qsReportRuleHint');
    if (!sel || !hint) return;
    const o = sel.options[sel.selectedIndex];
    const p = o ? Number(o.getAttribute('data-pts')) : 0;
    hint.innerHTML = sel.value
      ? `Punti dal regolamento: <b class="${p < 0 ? 'is-neg' : 'is-pos'}">${p > 0 ? '+' : ''}${p}</b>. Al passo 3 puoi cambiarli.`
      : 'Scegliendo una regola, titolo e punti si compilano da soli.';
  };

  // Punti: + e − di 5 in 5, verde se bonus, rosso se malus
  P.qsPtsStep = function (d) {
    const el = $('reportPuntiInput'); if (!el) return;
    const v = Math.round((Number(el.value) || 0) / 5) * 5 + d;
    el.value = String(Math.max(-500, Math.min(500, v)));
    this.qsPtsSync(true);
  };

  P.qsPtsSync = function (bump) {
    const el = $('reportPuntiInput'); const box = $('qsPtsBox'); const hint = $('qsPtsHint');
    if (!el || !box) return;
    const v = Number(el.value) || 0;
    const sign = v > 0 ? 'pos' : v < 0 ? 'neg' : 'zero';
    box.dataset.sign = sign;
    const lbl = $('qsPtsLabel'); if (lbl) lbl.textContent = sign === 'pos' ? 'punti bonus' : sign === 'neg' ? 'punti malus' : 'punti';
    if (hint) hint.textContent = sign === 'zero'
      ? 'Usa + e − (5 alla volta): sopra lo zero è un bonus, sotto un malus.'
      : sign === 'pos' ? `Bonus di ${v} punti a chi ha in squadra le persone scelte.` : `Malus di ${Math.abs(v)} punti a chi ha in squadra le persone scelte.`;
    if (bump) { box.classList.remove('is-bump'); void box.offsetWidth; box.classList.add('is-bump'); }
    const e3 = $('qsStepErr3'); if (e3 && v) e3.textContent = '';
  };

  // Chi era presente: schede Docenti / Compagni, ricerca, contatori
  P.qsPickKind = function (kind) {
    this._qsPickKind = kind;
    document.querySelectorAll('[data-kind-tab]').forEach(b => {
      const on = b.dataset.kindTab === kind;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    this.renderReportCharPicker();
  };

  P.renderReportCharPicker = function () {
    const container = $('reportCharPickerMulti');
    const hidden = $('reportSelectedCharsHidden');
    if (!container) return;
    if (!Array.isArray(this._selectedReportCharIds)) this._selectedReportCharIds = [];
    const sel = this._selectedReportCharIds;
    const kind = this._qsPickKind || 'doc';
    const needle = (($('qsCharSearch') || {}).value || '').trim().toLowerCase();
    const allowed = this._qsAllowedIds;
    const list = (kind === 'doc' ? DOCENTI : COLLEGHI).filter(c => !allowed || allowed.includes(c.id));
    // Chi hai in squadra viene per primo, col bollino "In squadra": di solito segnali proprio loro
    const mine = this.qsMySquadIds();
    const shown = list.filter(c => !needle || c.nome.toLowerCase().includes(needle))
      .map((c, i) => ({ c, i, m: mine.has(c.id) ? 0 : 1 }))
      .sort((x, y) => x.m - y.m || x.i - y.i).map(x => x.c);
    const only = allowed ? `<p class="qs-help qs-advm-only">${this.qsIcon('gift', 'fill')}Per questa regola della casella valgono solo queste persone.</p>` : '';
    // Pillole come nella prima versione: faccina + nome intero; la scelta diventa gialla con la spunta.
    // Quelli della tua squadra in un gruppo in cima, senza fasce sopra il nome.
    const focusId = document.activeElement && document.activeElement.closest && document.activeElement.closest('#reportCharPickerMulti [data-pick-id]')
      ? document.activeElement.closest('[data-pick-id]').dataset.pickId : null;
    const pill = c => {
      const on = sel.includes(c.id);
      return `<button type="button" class="qs-chip qs-chip--pick qs-pick-pill${on ? ' is-on' : ''}" data-pick-id="${this.escapeHtml(String(c.id))}" aria-pressed="${on}" onclick="app.toggleReportChar('${this.jsId(c.id)}')">`
        + `${this.qsSticker(c.avatar, 'sm')}<span class="qs-pick-name">${this.escapeHtml(c.nome)}</span>`
        + `<i class="ph-bold ph-check qs-pick-check" aria-hidden="true"></i></button>`;
    };
    const mineList = shown.filter(c => mine.has(c.id)), rest = shown.filter(c => !mine.has(c.id));
    const group = (title, ic, arr, cls) => arr.length
      ? `<div class="qs-pick-group${cls ? ' ' + cls : ''}" role="group" aria-label="${title}"><p class="qs-pick-gh">${this.qsIcon(ic, 'fill')}${title}</p><div class="qs-pick-pills">${arr.map(pill).join('')}</div></div>` : '';
    container.classList.remove('qs-pick-grid');
    container.classList.add('qs-pick-wrap');
    container.innerHTML = only + (shown.length
      ? (mineList.length ? group('La tua squadra', 'star', mineList, 'is-mine') + group(kind === 'doc' ? 'Tutti gli altri docenti' : 'Tutti gli altri compagni', kind === 'doc' ? 'chalkboard-teacher' : 'users-three', rest) : `<div class="qs-pick-pills">${rest.map(pill).join('')}</div>`)
      : `<p class="qs-help">${allowed && !needle ? `Questa regola non riguarda i ${kind === 'doc' ? 'docenti' : 'compagni'}.` : `Nessun nome trovato tra i ${kind === 'doc' ? 'docenti' : 'compagni'}.`}</p>`);
    if (focusId) { const b = container.querySelector(`[data-pick-id="${CSS.escape(focusId)}"]`); if (b) b.focus({ preventScroll: true }); }
    const nd = DOCENTI.filter(c => sel.includes(c.id)).length;
    const nc = COLLEGHI.filter(c => sel.includes(c.id)).length;
    const a = $('qsKindNdoc'); if (a) { a.textContent = nd; a.classList.toggle('is-on', nd > 0); }
    const b = $('qsKindNcol'); if (b) { b.textContent = nc; b.classList.toggle('is-on', nc > 0); }
    if (hidden) hidden.value = sel.join(',');
    this.qsPickedRow();
    if (sel.length) { const e2 = $('qsStepErr2'); if (e2) e2.textContent = ''; }
    if (this._qsStepDone) this.qsStepSummaries();
  };

  // Le persone della mia squadra (docenti + collega)
  P.qsMySquadIds = function () {
    const me = this.currentUser && this.currentUser.username;
    if (!me) return new Set();
    const raw = (this.getData('fanta_teams') || {})[me];
    if (!raw) return new Set();
    const t = this.normalizeTeam ? this.normalizeTeam(raw) : raw;
    return new Set([...toList(t.docenti), t.collega].filter(Boolean));
  };

  // Scelti in cima: sopra le schede una riga con chi hai già messo (anche dall'altra scheda), × per toglierlo
  P.qsPickedRow = function () {
    const tabs = document.querySelector('#qsStepBody2 .qs-seg--tabs');
    if (!tabs) return;
    let row = $('qsPickedRow');
    if (!row) {
      row = document.createElement('div');
      row.id = 'qsPickedRow';
      row.className = 'qs-picked';
      row.setAttribute('aria-live', 'polite');
      tabs.before(row);
    }
    const sel = this._selectedReportCharIds || [];
    const chars = sel.map(id => this.qsFindCharacter(id)).filter(Boolean);
    row.hidden = !chars.length;
    row.innerHTML = chars.length ? `<span class="qs-picked-h">Scelti (${chars.length})</span><div class="qs-picked-list">${chars.map(c =>
      `<button type="button" class="qs-picked-chip" onclick="app.toggleReportChar('${this.jsId(c.id)}')" aria-label="Togli ${this.escapeHtml(c.nome)}">`
      + `${this.qsSticker(c.avatar, 'sm')}<span>${this.escapeHtml(c.nome)}</span>${this.qsIcon('x')}</button>`).join('')}</div>` : '';
  };

  const baseSetupReport = P.setupReportForm;
  P.setupReportForm = function () {
    const form = $('formNewReport');
    // Prima del salvataggio originale: si invia solo con tutti e tre i passi a posto
    if (form) form.addEventListener('submit', e => {
      for (let n = 1; n <= STEPS; n++) {
        const err = this.qsStepValid(n);
        if (err) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (n < STEPS) this._qsStepDone.delete(n);
          this.qsStepGo(n);
          setTimeout(() => this.qsStepNext(n), 320);
          return;
        }
      }
    }, true);

    baseSetupReport.apply(this, arguments);

    const sel = $('reportEventoSelect');
    if (sel) {
      [...sel.options].forEach(o => {
        const p = Number(o.getAttribute('data-pts'));
        o.textContent = o.value ? `${o.value} · ${p > 0 ? '+' : ''}${p}` : 'Scegli una regola…';
      });
      // Dopo il listener originale (che copia i punti): aggiorna colore e testi
      sel.addEventListener('change', () => { this.qsRuleHint(); this.qsPtsSync(); });
    }
    const pts = $('reportPuntiInput');
    if (pts) pts.addEventListener('input', () => this.qsPtsSync());
    const search = $('qsCharSearch');
    if (search) search.addEventListener('input', () => this.renderReportCharPicker());
    // Invio dalla tastiera nei campi del passo: va avanti invece di inviare
    if (form) form.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return;
      const sec = e.target.closest('.qs-step');
      if (!sec) return;
      e.preventDefault();
      const n = Number(sec.dataset.step);
      if (n < STEPS) this.qsStepNext(n);
    });
    const open = $('btnOpenNewReportModal');
    if (open) open.addEventListener('click', () => this.qsWizardReset());
    this._qsStepDone = new Set();
    this.qsWizardReset();
  };
  // Prova dell'Avvento: il form arriva già compilato, i passi lo mostrano per bene
  const baseAdventProof = P.qsSendAdventProof;
  // Se arriva da una regola della casella: titolo, punti e persone giuste già messi
  if (baseAdventProof) P.qsSendAdventProof = function (day, actionId) {
    baseAdventProof.call(this, day);
    const modal = $('newReportModal');
    if (!modal || !modal.classList.contains('active')) return;
    this.qsCatMode('free', true);
    const d = this.getAdventDayConfig(day);
    const a = actionId && d ? toList(d.actions).find(x => x.id === actionId) : null;
    if (a) {
      const t = $('reportTitoloInput'); if (t) t.value = `Casella ${d.day}: ${QSLogic.stripLeadingEmoji(a.label || '')}`;
      const p = $('reportPuntiInput'); if (p) p.value = String(Number(a.pt) || 0);
      const allowed = toList(a.allowedIds);
      this._qsAllowedIds = allowed.length ? allowed : null;
      const pre = toList(a.defaultSelectedIds).length ? toList(a.defaultSelectedIds) : (allowed.length === 1 ? allowed : []);
      this._selectedReportCharIds = [...pre];
      this.qsPickKind(a.target === 'collega' ? 'col' : 'doc');
      const form = $('formNewReport');
      if (form) {
        const note = document.createElement('p');
        note.id = 'qsAdvPrefill';
        note.className = 'qs-adv-prefill';
        const who = pre.map(id => (this.qsFindCharacter(id) || {}).nome).filter(Boolean);
        note.innerHTML = `${this.qsIcon('gift', 'fill')}<span>Dalla <b>casella ${d.day}</b>: titolo, punti (${this.escapeHtml(QSLogic.formatPoints(Number(a.pt) || 0))})${who.length ? ` e ${this.escapeHtml(who.join(', '))}` : ''} già inseriti. Racconta solo cosa è successo.</span>`;
        form.prepend(note);
      }
    }
    this.qsPtsSync();
    const desc = $('reportDescInput'); if (desc) desc.focus();
  };
  // ---------- 7. "Cos'è successo" in Home ----------

  P.qsHomeFeed = function (step) {
    const items = this.qsHomeFeedItems().slice(0, 4);
    const head = `<div${step()}>${this.qsHomeHead("Cos'è successo", 'tutto', 'social', 'Tutte le segnalazioni in Bacheca')}</div>`;
    if (!items.length) return head + `<p class="qs-home-empty qs-home-empty--soft"${step()}>${this.qsIcon('hourglass-medium')} Ancora nessun verdetto del Master: le segnalazioni approvate compariranno qui.</p>`;
    const tilts = ['-1deg', '0.8deg', '-0.6deg', '1deg', '-0.8deg'];
    return head + `<ul class="qs-feed qs-feed--ux" role="list">${items.map((x, k) => {
      const attrs = step(`;--fr:${tilts[k % tilts.length]}`);
      return x.kind === 'report' ? this.qsHomeFeedReport(x.item, attrs) : this.qsHomeFeedNotice(x.item, attrs);
    }).join('')}</ul>`;
  };

  P.qsHomeFeedReport = function (r, attrs) {
    const rid = this.jsId(r.id);
    const ids = toList(r.personaggiIds).length ? toList(r.personaggiIds) : [r.personaggioId];
    const chars = ids.map(id => this.qsFindCharacter(id)).filter(Boolean);
    const foto = this.safeImageUrl(r.foto);
    const ok = r.stato === 'approvata';
    const pts = Number(r.punti) || 0;
    const visual = foto
      ? `<span class="qs-feed-photo"><img src="${this.escapeHtml(foto)}" alt="" loading="lazy"><span class="qs-feed-photo-tag">${this.qsIcon('camera', 'fill')}</span></span>`
      : (chars[0] ? this.qsSticker(chars[0].avatar, 'sm') : `<span class="qs-row-icon">${this.qsIcon('note-pencil')}</span>`);
    const ptsHtml = ok
      ? this.qsPoints(pts)
      : `<span class="qs-points qs-zero qs-points--void"><s>${QSLogic.formatPoints(pts)}</s><span class="qs-visually-hidden"> nessun punto</span></span>`;
    const nC = this.qsTalk(r).length;
    const com = nC ? ` · <span class="qs-feed-com">${this.qsIcon('chat-circle-dots', 'fill')}${nC}</span>` : '';
    return `
      <li${attrs}>
        <button type="button" class="qs-feed-item qs-feed-card${ok ? '' : ' qs-feed-item--no'}" onclick="app.qsOpenReportFromHome('${rid}')">
          ${visual}
          <span class="qs-feed-text">
            <b>${this.escapeHtml(r.titolo)}</b>
            <span><em class="qs-feed-state">${ok ? 'Approvata' : 'Rifiutata'}</em> · da ${this.escapeHtml(r.autore || '?')}${com}</span>
          </span>
          ${ptsHtml}
        </button>
      </li>`;
  };

  P.qsOpenReportFromHome = function (rid) {
    this.switchTab('social');
    if (this.currentTab === 'social') this.qsBachecaOpen(rid);
  };

  // ---------- 8. Badge sul tasto Bacheca: quante segnalazioni aspettano te ----------

  P.qsUxNavBadge = function () {
    const user = this.currentUser;
    let n = 0;
    if (user) {
      if (user.role === 'master') n = this.qsPendingReportsCount();
      else if (this.isUserTeamConfirmed()) n = this.qsPendingToVote(user.username).length;
    }
    const label = user && user.role === 'master' ? 'da approvare' : 'da votare';
    document.querySelectorAll('.qs-nav [data-tab="social"]').forEach(btn => {
      let badge = btn.querySelector('.qs-nav-badge');
      if (!n) { if (badge) badge.remove(); return; }
      if (!badge) {
        btn.querySelector('.qs-nav-icon').insertAdjacentHTML('beforeend', '<span class="qs-nav-badge"></span>');
        badge = btn.querySelector('.qs-nav-badge');
      }
      const txt = n > 9 ? '9+' : String(n);
      if (badge.textContent !== txt) {
        badge.textContent = txt;
        badge.classList.remove('is-pop'); void badge.offsetWidth; badge.classList.add('is-pop');
      }
      badge.setAttribute('aria-label', `${n} ${label}`);
    });
  };
  const baseRender2 = P.render;
  P.render = function () {
    baseRender2.apply(this, arguments);
    this.qsUxNavBadge();
  };

  // ---------- 9. Bacheca "Tutte": più recenti in cima, icone nei titoli ----------

  const baseList = P.qsBachecaList;
  P.qsBachecaList = function (all, deck) {
    // Le più recenti in cima, in entrambi i gruppi
    const when = r => this.qsParseItDate(r.data) || 0;
    all = [...all].sort((a, b) => when(b) - when(a));
    const html = baseList.call(this, all, deck)
      // icone nei titoli dei gruppi
      .replace('<h3 class="qs-blist-h">In attesa del Master', `<h3 class="qs-blist-h">${this.qsIcon('hourglass-medium', 'fill')} In attesa del Master`)
      .replace('<h3 class="qs-blist-h">Già decise', `<h3 class="qs-blist-h">${this.qsIcon('gavel', 'fill')} Già decise`);
    // La striscia "Prove fotografiche" è stata tolta: le foto si vedono già nelle righe e nella scheda
    return html;
  };

  // ---------- 10. Menu delle regole disegnato: bonus in verde, malus in rosso ----------

  const ptsText = p => `${p > 0 ? '+' : ''}${p}`;

  P.qsRuleBuild = function () {
    const sel = $('reportEventoSelect'); const list = $('qsRuleList');
    if (!sel || !list) return;
    const rules = [...sel.options].filter(o => o.value).map(o => ({ name: o.value, pts: Number(o.getAttribute('data-pts')) || 0 }));
    const bonus = rules.filter(r => r.pts > 0).sort((a, b) => a.pts - b.pts);
    const malus = rules.filter(r => r.pts < 0).sort((a, b) => b.pts - a.pts);
    const row = r => `
      <li class="qs-rule-opt ${r.pts < 0 ? 'is-neg' : 'is-pos'}" role="option" tabindex="-1" aria-selected="false" data-rule="${this.escapeHtml(r.name)}">
        <span class="qs-rule-name">${this.escapeHtml(r.name)}</span>
        <span class="qs-rule-pts">${ptsText(r.pts)}</span>
      </li>`;
    const group = (cls, icon, title, sub, arr) => arr.length ? `
      <li class="qs-rule-group ${cls}" role="presentation">${this.qsIcon(icon, 'fill')}<b>${title}</b><span>${sub}</span></li>
      ${arr.map(row).join('')}` : '';
    list.innerHTML =
      group('is-pos', 'arrow-circle-up', 'Bonus', 'fanno guadagnare punti', bonus) +
      group('is-neg', 'arrow-circle-down', 'Malus', 'fanno perdere punti', malus);
    if (this._qsRuleBound) return;
    this._qsRuleBound = true;
    list.addEventListener('click', e => {
      const li = e.target.closest('.qs-rule-opt');
      if (li) this.qsRulePick(li.dataset.rule);
    });
    list.addEventListener('keydown', e => {
      const opts = [...list.querySelectorAll('.qs-rule-opt')];
      const i = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const n = opts[Math.max(0, Math.min(opts.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (n) n.focus();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation();
        if (i >= 0) this.qsRulePick(opts[i].dataset.rule);
      } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        this.qsRuleToggle(false); $('qsRuleTrigger').focus();
      }
    });
    document.addEventListener('pointerdown', e => {
      const dd = $('qsRuleDD');
      if (this._qsRuleOpen && dd && !dd.contains(e.target)) this.qsRuleToggle(false);
    });
  };

  P.qsRuleToggle = function (force) {
    const dd = $('qsRuleDD'); const trig = $('qsRuleTrigger');
    if (!dd || !trig) return;
    const open = typeof force === 'boolean' ? force : !this._qsRuleOpen;
    this._qsRuleOpen = open;
    dd.classList.toggle('is-open', open);
    trig.setAttribute('aria-expanded', String(open));
    $('qsRulePop').inert = !open;
    if (open) {
      const list = $('qsRuleList');
      const cur = list.querySelector('[aria-selected="true"]') || list.querySelector('.qs-rule-opt');
      // La lista scorre da sola: la pagina non salta; si porta solo in vista la voce già scelta
      list.scrollTop = 0;
      const sel = list.querySelector('[aria-selected="true"]');
      if (sel) list.scrollTop = Math.max(0, sel.offsetTop - list.clientHeight / 2 + sel.offsetHeight / 2);
      setTimeout(() => {
        if (cur && !('ontouchstart' in window)) cur.focus({ preventScroll: true });
        const panel = document.querySelector('#newReportModal .qs-modal-panel');
        if (panel) {
          // Se il menu finisce sotto il bordo, si sale quel tanto che basta (mai oltre il bottone)
          const r = dd.getBoundingClientRect(); const pr = panel.getBoundingClientRect();
          const over = r.bottom - (pr.bottom - 24);
          const room = r.top - (pr.top + 96);
          if (over > 0 && room > 0) panel.scrollBy({ top: Math.min(over, room), behavior: 'smooth' });
        }
      }, 300);
    }
  };

  P.qsRulePick = function (name) {
    const sel = $('reportEventoSelect');
    if (!sel) return;
    sel.value = name;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    this.qsRuleToggle(false);
    const t = $('qsRuleTrigger'); if (t) t.focus({ preventScroll: true });
    const box = $('qsStepErr1'); if (box) box.textContent = '';
  };

  // Il suggerimento sotto il menu aggiorna anche il bottone e la voce scelta
  const baseRuleHint = P.qsRuleHint;
  P.qsRuleHint = function () {
    baseRuleHint.apply(this, arguments);
    const sel = $('reportEventoSelect'); const txt = $('qsRuleTriggerText'); const trig = $('qsRuleTrigger');
    if (!sel || !txt || !trig) return;
    const o = sel.options[sel.selectedIndex];
    const p = o && sel.value ? Number(o.getAttribute('data-pts')) || 0 : 0;
    trig.dataset.sign = !sel.value ? 'none' : p < 0 ? 'neg' : 'pos';
    txt.innerHTML = sel.value
      ? `<span class="qs-rule-name">${this.escapeHtml(sel.value)}</span><span class="qs-rule-pts">${ptsText(p)}</span>`
      : 'Scegli una regola…';
    document.querySelectorAll('#qsRuleList .qs-rule-opt').forEach(li => li.setAttribute('aria-selected', String(li.dataset.rule === sel.value)));
  };

  const baseWizardReset = P.qsWizardReset;
  P.qsWizardReset = function () {
    baseWizardReset.apply(this, arguments);
    this.qsRuleToggle(false);
    this.qsRuleHint();
  };

  const baseSetupReport2 = P.setupReportForm;
  P.setupReportForm = function () {
    baseSetupReport2.apply(this, arguments);
    this.qsRuleBuild();
    this.qsRuleToggle(false);
    this.qsRuleHint();
  };

  // ---------- 11. Voto: i tasti restano a portata solo accanto alla scheda, e non scattano per sbaglio ----------

  const baseSocial = P.renderSocialFeed;
  P.renderSocialFeed = function () {
    if (this._qsChatFull && this.currentTab !== 'social') this._qsChatFull = null;
    baseSocial.apply(this, arguments);
    const isFull = !!document.querySelector('#tab-social.active .qs-chat.is-full');
    if (!isFull) this._qsChatFull = null;
    document.documentElement.classList.toggle('qs-chat-lock', isFull);
    const root = document.querySelector('#tab-social .qs-bacheca');
    if (!root) return;
    const vote = root.querySelector('.qs-vote');
    if (!root._qsSwipeFx) {
      root._qsSwipeFx = true;
      let armed = false;
      const sync = () => {
        const card = root.querySelector('.qs-vcard.is-dragging');
        const stick = root.querySelector('.qs-vote-stick');
        if (!stick) return;
        const v = card ? Number(card.style.getPropertyValue('--qs-swp')) || 0 : 0;
        stick.style.setProperty('--qs-swp', v.toFixed(3));
        const on = Math.abs(v) >= 1;
        stick.classList.toggle('is-swiping', !!card);
        stick.classList.toggle('is-armed-yes', on && v < 0);
        stick.classList.toggle('is-armed-no', on && v > 0);
        if (on && !armed && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(12); } catch (e) {} }
        armed = on;
      };
      root.addEventListener('pointermove', sync);
      const reset = () => { armed = false; root.querySelectorAll('.qs-vote-stick').forEach(st => { st.style.setProperty('--qs-swp', '0'); st.classList.remove('is-swiping', 'is-armed-yes', 'is-armed-no'); }); };
      root.addEventListener('pointerup', reset);
      root.addEventListener('pointercancel', reset);
    }
    // Swipe più morbido e "mazzo di carte": la scheda ruota poco e attorno al dito; dietro compare già la prossima
    // segnalazione, un po' più piccola, che sale al suo posto man mano che trascini. (Il voto resta quello di sempre.)
    if (!root._qsSwipeSoft) {
      root._qsSwipeSoft = true;
      let peekFor = null;
      const clearPeek = () => {
        // si ricorda dov'era la scheda di dietro: la nuova scheda parte da lì (sezione 80)
        const pk = root.querySelector('.qs-vpeek--real');
        const fresh = this._qsPeekSnap && Date.now() - this._qsPeekSnap.at < 100;
        if (pk && pk.isConnected && !fresh) this.qsPeekSnap(pk);
        peekFor = null;
        root.querySelectorAll('.qs-vpeek').forEach(el => el.remove());
        root.querySelectorAll('.qs-vcard--swipe').forEach(c => { c.style.transformOrigin = ''; c._qsSoft = false; });
      };
      const buildPeek = (card) => {
        const stick = card.closest('.qs-vote-stick');
        if (!stick) return;
        const deck = this.qsVoteDeck ? this.qsVoteDeck() : [];
        const i = deck.findIndex(r => this.jsId(r.id) === card.dataset.qsSwipe);
        const next = deck.length > 1 ? deck[(i + 1) % deck.length] : null;
        if (!next || this.jsId(next.id) === card.dataset.qsSwipe) return;
        const el = document.createElement('div');
        el.className = 'qs-vpeek qs-vpeek--real';
        el.dataset.rid = this.jsId(next.id);
        el.setAttribute('aria-hidden', 'true');
        el.inert = true;
        el.style.height = card.offsetHeight + 'px';
        // Come Tinder: dietro c'è la vera prossima segnalazione, disegnata come la scheda davanti
        // (foto, chi l'ha segnalata, titolo, descrizione, voti), solo che non si può toccare.
        const anim = this._qsAnim; this._qsAnim = null; // niente animazione d'entrata sulla copia
        let html = '';
        try { html = this.qsReportCard(next); } catch (err) { html = ''; } finally { this._qsAnim = anim; }
        el.innerHTML = html;
        const real = el.firstElementChild;
        if (!real) return;
        real.removeAttribute('data-qs-vcard'); real.removeAttribute('data-qs-swipe'); real.removeAttribute('style');
        real.classList.remove('qs-vcard--in', 'qs-vcard--next', 'qs-vcard--prev', 'qs-vcard--swipe', 'is-dragging');
        el.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
        el.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
        card.before(el);
      };
      root.addEventListener('pointermove', (e) => {
        const card = root.querySelector('.qs-vcard--swipe.is-dragging');
        if (!card) return;
        if (!card._qsSoft) {
          if (peekFor !== card) { clearPeek(); peekFor = card; buildPeek(card); }
          card._qsSoft = true;
          const r = card.getBoundingClientRect();
          card.style.transformOrigin = `50% ${Math.round(Math.max(40, Math.min(r.height - 40, e.clientY - r.top)))}px`;
        }
        const m = /translateX\((-?[\d.]+)px\)/.exec(card.style.transform || '');
        if (!m) return;
        const dx = parseFloat(m[1]);
        const rot = Math.max(-6, Math.min(6, dx / 40));
        card.style.transform = `translateX(${dx}px) rotate(${rot.toFixed(2)}deg)`;
      });
      root._qsPeek = (card) => { clearPeek(); peekFor = card; card._qsSoft = true; buildPeek(card); };
      root._qsPeekClear = clearPeek;
      const done = () => setTimeout(clearPeek, 0);
      root.addEventListener('pointerup', done);
      root.addEventListener('pointercancel', done);
    }
    // Il segno del voto è un'icona grande al centro della scheda: ✔ verde per VERO, ✖ rosso per FAKE
    root.querySelectorAll('.qs-swipe-stamp:not([data-qs-ic])').forEach(st => {
      st.dataset.qsIc = '1';
      const yes = st.classList.contains('qs-swipe-stamp--yes');
      st.innerHTML = this.qsIcon(yes ? 'check-fat' : 'x', yes ? 'fill' : 'bold') + `<span class="qs-visually-hidden">${yes ? 'Vero' : 'Fake'}</span>`;
    });
    const nav = vote && vote.querySelector(':scope > .qs-vote-nav');
    const chat = vote && vote.querySelector(':scope > .qs-comments');
    const judge = vote && vote.querySelector(':scope > .qs-judge');
    // Ordine: commenti → verdetto del Master → Indietro / Salta
    if (chat && judge) chat.after(judge);
    if (nav && chat) (judge || chat).after(nav);
    const card = vote && vote.querySelector(':scope > .qs-vcard');
    const btns = vote && vote.querySelector(':scope > .qs-vote-btns');
    if (card && btns && !card.parentElement.classList.contains('qs-vote-stick')) {
      const wrap = document.createElement('div');
      wrap.className = 'qs-vote-stick';
      card.before(wrap);
      // tutto ciò che sta tra la scheda e i tasti (es. il riquadro del proprietario) segue la scheda
      let n = card;
      while (n) { const next = n.nextElementSibling; wrap.appendChild(n); if (n === btns) break; n = next; }
    }
  };

  // Un tocco subito dopo aver scorso è quasi sempre involontario: si ignora
  window.addEventListener('scroll', () => { P._qsLastScroll = Date.now(); }, { passive: true, capture: true });
  const baseVote = P.qsVote;
  P.qsVote = function (rid, val, dragTransform) {
    if (!dragTransform && Date.now() - (this._qsLastScroll || 0) < 350) return;
    return baseVote.apply(this, arguments);
  };

  // Premere "SÌ, VERO!" o "NO, FAKE" fa la stessa animazione del trascinamento: la scheda scivola dal lato del voto,
  // si colora, mostra il segno e poi vola via (stessa partenza del voto trascinato).
  const voteSwipeLike = P.qsVote;
  P.qsVote = function (rid, val, dragTransform) {
    if (dragTransform || this._qsBtnAnim) return voteSwipeLike.apply(this, arguments);
    if (Date.now() - (this._qsLastScroll || 0) < 350) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const card = [...document.querySelectorAll('#tab-social [data-qs-swipe]')].find(c => c.dataset.qsSwipe === String(rid));
    const rep = this.findReport && this.findReport(rid);
    const user = this.currentUser;
    const prev = rep && user && rep.voters ? (rep.voters[user.username] || 0) : 0;
    if (reduce || !card || !rep || prev === val) return voteSwipeLike.apply(this, arguments);
    const r = card.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return voteSwipeLike.apply(this, arguments);

    this._qsBtnAnim = true;
    this._qsDragging = true; // un aggiornamento da Firebase aspetta la fine dell'animazione
    const stick = card.closest('.qs-vote-stick');
    card.style.animation = 'none';
    card.style.transformOrigin = '50% 50%';
    card.classList.add('is-dragging');
    if (stick) stick.classList.add('is-swiping');
    const broot = card.closest('.qs-bacheca');
    if (broot && broot._qsPeek) broot._qsPeek(card); // anche con i bottoni dietro compare la prossima
    const dist = QSLogic.swipeDistance(card.offsetWidth);
    const target = -val * dist * 1.15; // SÌ = a sinistra, FAKE = a destra, come lo swipe
    const T = 300, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / T);
      const e = 1 - Math.pow(1 - k, 3);
      const dx = target * e;
      const swp = Math.max(-1, Math.min(1, dx / dist));
      card.style.transform = `translateX(${dx.toFixed(1)}px) rotate(${Math.max(-6, Math.min(6, dx / 40)).toFixed(2)}deg)`;
      card.style.setProperty('--qs-swp', swp.toFixed(3));
      if (stick) {
        stick.style.setProperty('--qs-swp', swp.toFixed(3));
        stick.classList.toggle('is-armed-yes', swp <= -1);
        stick.classList.toggle('is-armed-no', swp >= 1);
      }
      if (k < 1) { requestAnimationFrame(step); return; }
      setTimeout(() => {
        const pose = card.style.transform;
        // la scheda di dietro è ancora a misura piena: è da qui che parte la nuova (sezione 80)
        const pkNow = broot && broot.querySelector('.qs-vpeek--real');
        if (pkNow && this.qsPeekSnap) this.qsPeekSnap(pkNow);
        card.style.transform = '';
        card.style.transformOrigin = '';
        card.classList.remove('is-dragging');
        if (stick) { stick.style.setProperty('--qs-swp', '0'); stick.classList.remove('is-swiping', 'is-armed-yes', 'is-armed-no'); }
        this._qsDragging = false;
        this._qsRenderPending = false;
        if (broot && broot._qsPeekClear) broot._qsPeekClear();
        try { voteSwipeLike.call(this, rid, val, pose); } finally { this._qsBtnAnim = false; }
      }, 140); // una piccola pausa: il segno "batte" prima che la scheda voli via
    };
    requestAnimationFrame(step);
  };

  // ---------- 12. Commenti in primo piano ----------

  const QUICK = ["😂 Leggendario", "👀 C'ero anch'io!", "🤔 Mah, sospetto…", "Io darei +10"];

  // Una proposta di punteggio dentro un commento ("io darei +20") diventa una pillola colorata
  const PROPOSAL = /(^|[\s(])([+\-−–]\s?\d{1,3})(?=\b|\s|$)/;

  P.qsComments = function (r) {
    const rid = this.jsId(r.id);
    const list = this.normalizeComments(r.commenti);
    const full = this._qsChatFull === rid;
    const closed = r.stato !== 'in_attesa';
    const all = full || this._qsCommentsOpen.has(rid);
    const SHOWN = 4;
    const shown = all ? list : list.slice(-SHOWN);
    const me = this.currentUser ? this.currentUser.username : '';
    const face = (a, cls = '') => `<span class="qs-sticker qs-sticker--sm ${cls}" aria-hidden="true">${this.getUserAvatarHtml(a, '100%', '14px')}</span>`;

    // Giorno di ogni commento: nella chat a tutto schermo un separatore "3 dicembre" tra giorni diversi (e l'ora nei fumetti è solo "12:31")
    const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    const dayOf = c => { const t = c && c.data && this.qsParseItDate ? this.qsParseItDate(c.data) : 0; return t ? new Date(t) : null; };
    const days = shown.map(c => { const d = dayOf(c); return d ? this.qsTodayKey(d) : ''; });
    const dayLabel = d => {
      const now = new Date(); const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      if (this.qsTodayKey(d) === this.qsTodayKey(now)) return 'Oggi';
      if (this.qsTodayKey(d) === this.qsTodayKey(y)) return 'Ieri';
      return `${d.getDate()} ${MESI[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''}`;
    };
    const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    // Ogni persona ha sempre lo stesso colore per il nome (6 colori)
    // (se due persone della stessa chat capitano sullo stesso colore, la seconda prende il primo libero)
    const hue = a => { let h = 0; for (const ch of String(a || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h % 6; };
    const hueMap = new Map(), used = new Set();
    [...new Set(list.map(c => c.autore).filter(Boolean))].forEach(a => {
      let k = hue(a);
      for (let j = 0; j < 6 && used.has(k); j++) k = (k + 1) % 6;
      used.add(k); hueMap.set(a, k);
    });
    const who = a => hueMap.has(a) ? hueMap.get(a) : hue(a);

    const items = shown.map((c, i) => {
      const prev = shown[i - 1]; const next = shown[i + 1];
      const newDay = full && days[i] && days[i] !== (i ? days[i - 1] : '');
      const first = !prev || prev.autore !== c.autore || newDay;
      const last = !next || next.autore !== c.autore || (full && days[i + 1] && days[i + 1] !== days[i]);
      const mine = c.autore === me;
      const m = String(c.testo || '').match(PROPOSAL);
      const n = m ? Number(m[2].replace(/[−–]/, '-').replace(/\s/g, '')) : 0;
      const prop = n ? `<span class="qs-chat-prop">propone ${this.qsPoints(n)}</span>` : '';
      const d = full ? dayOf(c) : null;
      const time = d && /\d{1,2}:\d{2}/.test(String(c.data)) ? hhmm(d) : (c.data ? this.qsFriendlyDate(c.data) : '');
      const op = r.autore && c.autore === r.autore ? `<span class="qs-chat-op">Ha segnalato</span>` : '';
      const sep = newDay ? `<li class="qs-chat-day"><span>${dayLabel(dayOf(c))}</span></li>` : '';
      return `${sep}
        <li class="qs-chat-msg${mine ? ' is-mine' : ''}${first ? ' is-first' : ''}${last ? ' is-last' : ''}">
          ${mine ? '' : (last ? face(c.autore, `qs-chat-face qs-ring-${who(c.autore)}`) : '<span class="qs-chat-face is-gap"></span>')}
          <div class="qs-chat-col">
            <p class="qs-chat-bubble">${first && !mine ? `<b class="qs-chat-name qs-who-${who(c.autore)}">${this.escapeHtml(c.autore || '?')}${op}</b>` : ''}${this.escapeHtml(c.testo)}${prop}${last && time ? `<span class="qs-chat-time">${mine ? 'Tu · ' : ''}${this.escapeHtml(time)}</span>` : ''}</p>
          </div>
        </li>`;
    }).join('');

    const older = !full && list.length > SHOWN
      ? `<button type="button" class="qs-chat-older" onclick="app.qsChatFull('${rid}')">${this.qsIcon('caret-up')}${list.length - SHOWN === 1 ? 'Un altro commento' : `Altri ${list.length - SHOWN} commenti`}</button>`
      : '';
    const verdict = r.stato === 'approvata' ? 'approvata' : 'rifiutata';
    const empty = closed
      ? `<p class="qs-chat-empty">Nessuno ha commentato prima del verdetto.</p>`
      : `<div class="qs-chat-empty is-open">${this.qsIcon('microphone-stage', 'fill')}<b>Il microfono è tuo</b><span>C'eri? Confermi? Daresti altri punti? Scrivilo per primo.</span></div>`;
    const quick = QUICK.map(q => `<button type="button" class="qs-quick" onpointerdown="event.preventDefault()" onclick="app.qsQuickComment('${rid}', this)">${this.escapeHtml(q)}</button>`).join('');
    const foot = closed
      ? `<p class="qs-chat-locked">${this.qsIcon('lock-simple', 'fill')}<span>Commenti chiusi: la segnalazione è stata <b>${verdict}</b> dal Master.</span></p>`
      : `
        <div class="qs-chat-quick" aria-label="Risposte veloci">${quick}</div>
        <form class="qs-comment-form qs-chat-form" onsubmit="event.preventDefault(); app.addComment('${rid}')">
          ${me ? face(me, 'qs-chat-me') : ''}
          <label class="qs-visually-hidden" for="commentInput-${rid}">Scrivi un commento</label>
          <input type="text" id="commentInput-${rid}" class="qs-input" placeholder="${list.length ? 'Scrivi un commento…' : 'Scrivi il primo commento…'}" maxlength="200" autocomplete="off" enterkeyhint="send">
          <button type="submit" class="qs-icon-btn qs-comment-send" aria-label="Invia il commento">${this.qsIcon('paper-plane-tilt', 'fill')}</button>
        </form>`;

    const people = [...new Set(list.map(c => c.autore).filter(Boolean))];
    const stack = people.slice(0, 3).map(a => face(a, 'qs-chat-stack-face')).join('') + (people.length > 3 ? `<span class="qs-chat-stack-more">+${people.length - 3}</span>` : '');
    const sub = closed
      ? (list.length ? `${list.length} ${list.length === 1 ? 'commento' : 'commenti'} · discussione chiusa` : 'Discussione chiusa')
      : (list.length ? `${list.length} ${list.length === 1 ? 'commento' : 'commenti'} · ${people.length} ${people.length === 1 ? 'persona' : 'persone'}` : 'Ancora tutto tace');

    // Vista espansa: un foglio come "Segnala un fatto"; nella pagina: la card con la testata della sala
    const head = '';
    const cardHead = `
          <header class="qs-chat-head">
            <span class="qs-chat-mic">${this.qsIcon(closed ? 'lock-simple' : 'microphone-stage', 'fill')}</span>
            <span class="qs-chat-titles">
              <h4 class="qs-chat-title" id="qsCommentsTitle-${rid}">La sala commenta</h4>
              ${full && r.titolo ? `<span class="qs-chat-about">${this.qsIcon('chat-circle-text', 'fill')}<span>${this.escapeHtml(r.titolo)}</span></span>` : ''}
              <span class="qs-chat-sub">${sub}</span>
            </span>
            ${people.length ? `<span class="qs-chat-stack">${stack}</span>` : ''}
            ${full
              ? `<button type="button" class="qs-chat-expand" onclick="app.qsChatFull(null)" aria-label="Chiudi i commenti">${this.qsIcon('x', 'bold')}</button>`
              : list.length ? `<button type="button" class="qs-chat-expand" onclick="app.qsChatFull('${rid}')" aria-label="Apri i commenti a tutto schermo">${this.qsIcon('arrows-out-simple', 'bold')}</button>` : ''}
          </header>`;

    return `
      <section class="qs-comments qs-chat${full ? ' is-full' : ''}${closed ? ' is-closed' : ''}" aria-labelledby="qsCommentsTitle-${rid}"${full ? ' role="dialog" aria-modal="true"' : ''}>
        ${head}
        <div class="qs-chat-card">
          ${cardHead}
          <div class="qs-chat-body">
            ${older}
            ${list.length ? `<ul class="qs-chat-list" role="list">${items}</ul>` : empty}
          </div>
          ${foot}
        </div>
      </section>`;
  };

  // Sulle segnalazioni già decise non si commenta più
  const baseAddComment = P.addComment;
  P.addComment = function (reportId) {
    const rep = this.findReport(reportId);
    if (rep && rep.stato !== 'in_attesa') { this.showToast('🔒 Commenti chiusi: il Master ha già deciso.', 'info'); return; }
    return baseAddComment.apply(this, arguments);
  };

  // Chat a tutto schermo: si apre dalla testata, si chiude con la X, con Esc o cambiando pagina
  P.qsChatFull = function (rid) {
    this._qsChatFull = rid && this._qsChatFull !== rid ? rid : null;
    this.renderSocialFeed();
    const chat = document.querySelector('#tab-social .qs-chat.is-full');
    if (!chat) return;
    const body = chat.querySelector('.qs-chat-body');
    if (body) body.scrollTop = body.scrollHeight;
    const btn = chat.querySelector('.qs-chat-expand'); if (btn) btn.focus({ preventScroll: true });
  };
  const baseSwitch2 = P.switchTab;
  P.switchTab = function () {
    if (this._qsChatFull) { this._qsChatFull = null; document.documentElement.classList.remove('qs-chat-lock'); }
    return baseSwitch2.apply(this, arguments);
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && window.app && app._qsChatFull) { e.preventDefault(); app.qsChatFull(null); }
  });

  // Le risposte veloci riempiono il campo (si può ancora modificare prima di inviare)
  P.qsQuickComment = function (rid, btn) {
    const inp = document.getElementById(`commentInput-${rid}`);
    if (!inp) return;
    const q = btn.textContent.trim();
    inp.value = inp.value.trim() ? `${inp.value.trim()} ${q}` : q;
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  };

  // Elenco della Bacheca: quanti commenti ha ogni segnalazione
  const baseRow = P.qsReportRow;
  P.qsReportRow = function (r) {
    const html = baseRow.apply(this, arguments);
    const n = this.qsTalk(r).length;
    const tag = `<span class="qs-brow-com${n ? '' : ' is-zero'}">${this.qsIcon('chat-circle-dots', 'fill')}${n}</span>`;
    return html.replace('<span class="qs-brow-votes">', tag + '<span class="qs-brow-votes">');
  };


  // ---------- 13. Segnalazioni nate dall'evento ----------

  // La "prova" dell'evento compila la categoria "Calendario dell'Avvento · Casella N": da lì si riconosce
  P.qsReportEvent = function (r) {
    if (!r) return null;
    const cat = String(r.categoria || '');
    const m = cat.match(/^Calendario dell'Avvento(?:\s*·\s*Casella\s*(\d+))?/i);
    if (!m) return null;
    return { label: 'Avvento', day: m[1] ? Number(m[1]) : null };
  };
  P.qsEventChip = function (r, small) {
    const ev = this.qsReportEvent(r);
    if (!ev) return '';
    return `<span class="qs-chip qs-chip--event${small ? ' qs-chip--event-sm' : ''}">${this.qsIcon('confetti', 'fill')}<span>${ev.label}${ev.day ? ` · Casella ${ev.day}` : ''}</span></span>`;
  };

  // Nella scheda: al posto della categoria "Calendario dell'Avvento · Casella N" c'è l'etichetta dell'evento
  const baseChips = P.qsReportChips;
  P.qsReportChips = function (r) {
    const html = baseChips.apply(this, arguments);
    if (!this.qsReportEvent(r)) return html;
    return this.qsEventChip(r) + html.replace(/<span class="qs-chip qs-vcard-catchip">[\s\S]*?<\/span><\/span>/, '');
  };

  // Nella testata della scheda: un nastro "Evento"
  const baseCard = P.qsReportCard;
  P.qsReportCard = function (r) {
    const html = baseCard.apply(this, arguments);
    if (!this.qsReportEvent(r)) return html;
    return html.replace('<div class="qs-vcard-media', `<div class="qs-vcard-media has-event`)
      .replace(/(<div class="qs-vcard-media[^>]*>)/, `$1<span class="qs-vcard-event">${this.qsIcon('confetti', 'fill')}Evento</span>`);
  };

  // ---------- 14. Commenti non letti ----------

  const seenKey = () => `qsSeenComments:${(P._qsMe && P._qsMe()) || ''}`;
  P._qsMe = function () { return window.app && app.currentUser ? app.currentUser.username : ''; };
  P.qsSeenMap = function () {
    try { return JSON.parse(localStorage.getItem(seenKey()) || '{}') || {}; } catch (e) { return {}; }
  };
  P.qsUnread = function (r) {
    const list = this.qsTalk(r);
    const me = this.currentUser ? this.currentUser.username : '';
    const seen = Number(this.qsSeenMap()[this.jsId(r.id)]) || 0;
    return list.slice(seen).filter(c => c.autore !== me).length;
  };
  P.qsMarkSeen = function (rid, n) {
    const map = this.qsSeenMap();
    if (map[rid] === n) return;
    map[rid] = n;
    try { localStorage.setItem(seenKey(), JSON.stringify(map)); } catch (e) {}
  };

  // Il fumetto del primo commento nuovo è preceduto da "Nuovi commenti": la riga resta finché si resta sulla scheda
  const baseComments2 = P.qsComments;
  P.qsComments = function (r) {
    const rid = this.jsId(r.id);
    const list = this.normalizeComments(r.commenti);
    this._qsSeenSnap = this._qsSeenSnap || {};
    if (!(rid in this._qsSeenSnap)) this._qsSeenSnap[rid] = Number(this.qsSeenMap()[rid]) || 0;
    const seen = this._qsSeenSnap[rid];
    const me = this.currentUser ? this.currentUser.username : '';
    const fresh = list.slice(seen).filter(c => c.autore !== me).length;
    this._qsShownChats = this._qsShownChats || new Set();
    this._qsShownChats.add(rid);
    this.qsMarkSeen(rid, list.length);
    // se il primo nuovo è tra quelli nascosti, la lista si apre da lì
    if (fresh && seen < list.length - 4) this._qsCommentsOpen.add(rid);
    let html = baseComments2.apply(this, arguments);
    if (!fresh) return html;
    // segna il primo fumetto nuovo (tra quelli mostrati) e la testata
    const full = this._qsChatFull === rid || this._qsCommentsOpen.has(rid);
    const shownFrom = full ? 0 : Math.max(0, list.length - 4);
    const idx = Math.max(seen, shownFrom) - shownFrom;
    let k = -1;
    html = html.replace(/<li class="qs-chat-msg/g, m => (++k === idx ? `<li class="qs-chat-new" role="separator"><span>${fresh === 1 ? '1 commento nuovo' : `${fresh} commenti nuovi`}</span></li>` + m : m));
    html = html.replace(/<span class="qs-chat-sub">[\s\S]*?<\/span>/, `<span class="qs-chat-sub"><span class="qs-chat-newtag">${fresh} ${fresh === 1 ? 'nuovo' : 'nuovi'}</span> su ${list.length} commenti</span>`);
    return html;
  };

  // Elenco: commenti nuovi in evidenza + etichetta evento
  const baseRow2 = P.qsReportRow;
  P.qsReportRow = function (r) {
    let html = baseRow2.apply(this, arguments);
    const unread = this.qsUnread(r);
    if (unread) html = html.replace(/<span class="qs-brow-com[^"]*">([\s\S]*?)<\/span>/, `<span class="qs-brow-com is-new">${this.qsIcon('chat-circle-dots', 'fill')}${unread} ${unread === 1 ? 'nuovo' : 'nuovi'}</span>`);
    if (this.qsReportEvent(r)) {
      html = html.replace('<span class="qs-brow-tags">', `<span class="qs-brow-tags">${this.qsEventChip(r, true)}`)
        .replace('<button type="button" class="qs-brow ', '<button type="button" class="qs-brow is-event ');
    }
    return html;
  };

  // Galleria: etichetta evento
  const baseList2 = P.qsBachecaList;
  P.qsBachecaList = function (all) {
    let html = baseList2.apply(this, arguments);
    all.forEach(r => {
      if (!this.qsReportEvent(r) || !this.safeImageUrl(r.foto)) return;
      const rid = this.jsId(r.id);
      html = html.replace(`onclick="app.qsBachecaOpen('${rid}')">\n          <span class="qs-gallery-img">`, `onclick="app.qsBachecaOpen('${rid}')">\n          <span class="qs-gallery-img">${this.qsEventChip(r, true)}`);
    });
    return html;
  };

  // Interruttore "Da votare / Tutte": un pallino se in "Tutte" ci sono commenti nuovi
  const baseSwitch3 = P.qsBachecaSwitch;
  P.qsBachecaSwitch = function (view, nVote, nAll) {
    const html = baseSwitch3.apply(this, arguments);
    const reports = toList(this.getData('fanta_reports'));
    const any = reports.some(r => r && this.qsUnread(r) > 0);
    if (!any) return html;
    return html.replace(/(onclick="app\.qsBachecaView\('tutte'\)">\s*<span>Tutte<\/span><span class="qs-switcher-n">\d+<\/span>)/, `$1<span class="qs-new-dot" aria-label="commenti nuovi"></span>`);
  };

  // Lasciata la scheda, la riga "Nuovi commenti" sparisce
  const baseSocial2 = P.renderSocialFeed;
  P.renderSocialFeed = function () {
    this._qsShownChats = new Set();
    baseSocial2.apply(this, arguments);
    const snap = this._qsSeenSnap || {};
    Object.keys(snap).forEach(k => { if (!this._qsShownChats.has(k)) delete snap[k]; });
  };

  // ---------- 15. Profilo: punti bonus/malus, segnalazioni e commenti ----------
  // Le schede "Profilo" e "Dettaglio allenatore" restano quelle originali: qui si aggiungono solo i pezzi nuovi.

  const LIST_SHOWN = 4;
  const HIST_SHOWN = 5;
  const when = (app, x) => Number(x && x.creataAt) || app.idTimestamp(x && x.id) || 0;
  const LEAD_EMOJI = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:[️‍]|\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;
  const ADV_TAG = /^\[Avvento G(\d+)\]\s*/i;

  P.qsProfileRecap = function (username) {
    const raw = (this.getData('fanta_teams') || {})[username];
    const team = raw ? this.normalizeTeam(raw) : null;
    if (!team || !team.confirmed) return '';
    const hist = toList(team.puntiStorico).filter(h => h && typeof h === 'object');
    let bonus = 0, malus = 0, nb = 0, nm = 0;
    hist.forEach(h => { const v = Number(h.pt) || 0; if (v > 0) { bonus += v; nb++; } else if (v < 0) { malus += v; nm++; } });
    const tot = bonus + malus;
    const share = bonus - malus ? Math.round(bonus / (bonus - malus) * 100) : 100;
    return `
      <section class="qs-precap" aria-label="Punti bonus e malus">
        <div class="qs-precap-tiles">
          <div class="qs-precap-tile is-pos"><span class="qs-precap-label">${this.qsIcon('arrow-circle-up', 'fill')}Bonus</span><b>+${bonus}</b><small>${nb} ${nb === 1 ? 'volta' : 'volte'}</small></div>
          <div class="qs-precap-tile is-neg"><span class="qs-precap-label">${this.qsIcon('arrow-circle-down', 'fill')}Malus</span><b>${malus}</b><small>${nm} ${nm === 1 ? 'volta' : 'volte'}</small></div>
        </div>
        <div class="qs-precap-bar" aria-hidden="true"><span style="width:${share}%"></span></div>
        <p class="qs-precap-note">Saldo: <b>${QSLogic.formatPoints(tot)}</b> punti dalla squadra</p>
      </section>`;
  };

  // --- Righe delle liste (usate sia nel profilo sia nella scheda "Vedi tutte") ---
  P.qsProfileReportItems = function (username) {
    return toList(this.getData('fanta_reports')).filter(r => r && r.autore === username).sort((a, b) => when(this, b) - when(this, a));
  };
  P.qsProfileReportRow = function (r) {
    const st = r.stato === 'approvata' ? ['ok', 'Approvata'] : r.stato === 'rifiutata' ? ['no', 'Rifiutata'] : ['yellow', 'In attesa'];
    const pts = Number(r.punti) || 0;
    const ptsHtml = r.stato === 'rifiutata' ? `<span class="qs-points qs-zero qs-points--void"><s>${QSLogic.formatPoints(pts)}</s></span>` : this.qsPoints(pts);
    return `
      <li><button type="button" class="qs-pl-row" onclick="app.qsProfileOpenReport('${this.jsId(r.id)}')">
        <span class="qs-pl-text">
          <b>${this.escapeHtml(r.titolo || '')}</b>
          <span class="qs-pl-meta"><span class="qs-chip qs-chip--${st[0]}">${st[1]}</span>${this.qsEventChip(r, true)}${r.data ? `<span>${this.escapeHtml(this.qsFriendlyDate(r.data))}</span>` : ''}</span>
        </span>
        ${ptsHtml}
      </button></li>`;
  };
  P.qsProfileCommentItems = function (username) {
    const all = [];
    toList(this.getData('fanta_reports')).forEach(r => {
      if (!r) return;
      this.qsTalk(r).forEach(c => { if (c.autore === username) all.push({ c, r }); });
    });
    return all.sort((a, b) => this.idTimestamp(b.c.id) - this.idTimestamp(a.c.id));
  };
  P.qsProfileCommentRow = function ({ c, r }) {
    return `
      <li><button type="button" class="qs-pl-row qs-pl-row--com" onclick="app.qsProfileOpenReport('${this.jsId(r.id)}')">
        <span class="qs-pl-text">
          <span class="qs-pl-bubble">${this.escapeHtml(c.testo)}</span>
          <span class="qs-pl-meta"><span class="qs-pl-where">${this.qsIcon('arrow-bend-down-right')}su <b>${this.escapeHtml(r.titolo || '')}</b></span>${c.data ? `<span>${this.escapeHtml(this.qsFriendlyDate(c.data))}</span>` : ''}</span>
        </span>
        ${this.qsIcon('caret-right')}
      </button></li>`;
  };
  // Storico: dal più recente, ognuno col totale raggiunto dopo quella voce
  P.qsProfileHistoryItems = function (username) {
    const raw = (this.getData('fanta_teams') || {})[username];
    const team = raw ? this.normalizeTeam(raw) : null;
    if (!team) return [];
    let run = Number(team.puntiBase) || 0;
    return toList(team.puntiStorico).filter(h => h && typeof h === 'object')
      .map(h => { run += Number(h.pt) || 0; return { h, run }; })
      .reverse();
  };
  P.qsProfileHistoryRow = function ({ h, run }) {
    const pt = Number(h.pt) || 0;
    let text = String(h.motivo || 'Punti').trim();
    const em = text.match(LEAD_EMOJI);
    if (em) text = text.slice(em[0].length);
    const adv = text.match(ADV_TAG);
    if (adv) text = text.slice(adv[0].length);
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(h.data || ''));
    const date = h.data ? this.qsFriendlyDate(iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : h.data) : '';
    const kind = pt > 0 ? ['pos', 'Bonus'] : pt < 0 ? ['neg', 'Malus'] : ['zero', 'Nessun punto'];
    const ico = em ? `<span class="qs-ph-emoji">${em[1]}</span>` : this.qsIcon(pt < 0 ? 'arrow-circle-down' : 'arrow-circle-up', 'fill');
    const advChip = adv ? `<span class="qs-chip qs-chip--event qs-chip--sm">${this.qsIcon('confetti', 'fill')}Avvento · Casella ${adv[1]}</span>` : '';
    return `
      <li class="qs-ph-row is-${kind[0]}">
        <span class="qs-ph-ico" aria-hidden="true">${ico}</span>
        <span class="qs-pl-text">
          <b>${this.escapeHtml(text || 'Punti')}</b>
          <span class="qs-pl-meta"><span class="qs-ph-kind">${kind[1]}</span>${advChip}${date ? `<span>${this.escapeHtml(date)}</span>` : ''}</span>
        </span>
        <span class="qs-ph-pts">${this.qsPoints(pt)}<small>totale ${QSLogic.formatPoints(run).replace(/^\+/, '')}</small></span>
      </li>`;
  };

  // "Vedi tutte": bottone che apre la scheda con l'elenco completo
  const seeAll = (app, kind, username, label) =>
    `<button type="button" class="qs-home-link qs-pl-all" onclick="app.qsProfileSheet('${kind}', '${app.jsId(username)}', this)"><span>${label}</span>${app.qsIcon('arrow-right')}</button>`;

  P.qsProfileReports = function (username, mine) {
    const list = this.qsProfileReportItems(username);
    const more = list.length > LIST_SHOWN ? seeAll(this, 'reports', username, 'Vedi tutte') : '';
    // Il numero di segnalazioni fatte lo vedi solo nel tuo profilo
    const count = mine ? ` <span class="qs-comments-n">${list.length}</span>` : '';
    return `
      <section class="qs-plist" aria-label="Segnalazioni fatte">
        <h3 class="qs-char-h qs-pl-h">${this.qsIcon('megaphone-simple', 'fill')}${mine ? 'Le tue segnalazioni' : 'Segnalazioni fatte'}${count}</h3>
        ${list.length ? `<ul class="qs-pl-list" role="list">${list.slice(0, LIST_SHOWN).map(r => this.qsProfileReportRow(r)).join('')}</ul>${more}` : `<p class="qs-home-empty">${mine ? 'Non hai ancora segnalato niente: tocca + in basso quando succede qualcosa.' : 'Nessuna segnalazione per ora.'}</p>`}
      </section>`;
  };

  P.qsProfileComments = function (username) {
    const all = this.qsProfileCommentItems(username);
    const more = all.length > LIST_SHOWN ? seeAll(this, 'comments', username, 'Vedi tutti') : '';
    return `
      <section class="qs-plist" aria-label="Commenti fatti">
        <h3 class="qs-char-h qs-pl-h">${this.qsIcon('chat-circle-dots', 'fill')}I tuoi commenti <span class="qs-comments-n">${all.length}</span></h3>
        ${all.length ? `<ul class="qs-pl-list" role="list">${all.slice(0, LIST_SHOWN).map(x => this.qsProfileCommentRow(x)).join('')}</ul>${more}` : `<p class="qs-home-empty">Non hai ancora commentato. Di' la tua in Bacheca!</p>`}
      </section>`;
  };

  const HIST_FILTER = { pos: x => Number(x.h.pt) > 0, neg: x => Number(x.h.pt) < 0 };
  P.qsProfileHistory = function (username, filter) {
    const items = this.qsProfileHistoryItems(username).filter(HIST_FILTER[filter] || (() => true));
    const more = items.length > HIST_SHOWN ? seeAll(this, 'history', username, 'Vedi tutto lo storico') : '';
    return `
      <section class="qs-plist qs-phist" aria-label="Storico punti">
        <h3 class="qs-char-h qs-pl-h">${this.qsIcon('clock-counter-clockwise', 'fill')}Storico punti</h3>
        ${items.length ? `<p class="qs-ph-hint">Dal più recente. A destra i punti della voce e il totale raggiunto.</p>
        <ul class="qs-pl-list" role="list">${items.slice(0, HIST_SHOWN).map(x => this.qsProfileHistoryRow(x)).join('')}</ul>${more}` : `<p class="qs-home-empty">Nessun punto ancora: lo show è appena cominciato.</p>`}
      </section>`;
  };

  // Scheda con l'elenco completo, dentro lo stesso profilo: "Indietro" riporta al profilo dov'eri
  P.qsProfileSheet = function (kind, username, btn) {
    const body = btn && btn.closest('#profileModalBody, #coachDetailsModalBody');
    if (!body) return;
    const panel = body.closest('.qs-modal-panel') || body;
    const mine = this.currentUser && this.currentUser.username === username;
    let title, rows, n;
    if (kind === 'reports') {
      const l = this.qsProfileReportItems(username); n = l.length;
      title = mine ? 'Le tue segnalazioni' : `Segnalazioni di ${this.escapeHtml(username)}`;
      rows = l.map(r => this.qsProfileReportRow(r));
    } else if (kind === 'comments') {
      const l = this.qsProfileCommentItems(username); n = l.length;
      title = 'I tuoi commenti';
      rows = l.map(x => this.qsProfileCommentRow(x));
    } else {
      const l = this.qsProfileHistoryItems(username).filter(HIST_FILTER[mine && this._qsHistFilter] || (() => true)); n = l.length;
      title = mine ? 'Il tuo storico punti' : `Storico di ${this.escapeHtml(username)}`;
      rows = l.map(x => this.qsProfileHistoryRow(x));
    }
    body.querySelectorAll('.qs-psheet:not(.qs-pedit)').forEach(s => s.remove());
    body._qsSheetScroll = panel.scrollTop;
    body._qsSheetOpener = kind;
    const sheet = document.createElement('section');
    sheet.className = 'qs-psheet' + (kind === 'history' ? ' qs-phist' : '');
    sheet.setAttribute('aria-label', title.replace(/<[^>]+>/g, ''));
    sheet.innerHTML = `
      <header class="qs-psheet-head">
        <button type="button" class="qs-back-btn" onclick="app.qsProfileSheetBack(this)" aria-label="Indietro, torna al profilo">${this.qsIcon('arrow-left')}</button>
        <h3 class="qs-char-h">${title}${mine || kind === 'history' ? ` <span class="qs-comments-n">${n}</span>` : ''}</h3>
      </header>
      <ul class="qs-pl-list" role="list">${rows.join('')}</ul>`;
    body.appendChild(sheet);
    body.classList.add('is-sub');
    panel.scrollTop = 0;
    const back = sheet.querySelector('.qs-back-btn');
    if (back) back.focus({ preventScroll: true });
  };

  P.qsProfileSheetBack = function (btn) {
    const body = btn && btn.closest('#profileModalBody, #coachDetailsModalBody');
    if (!body) return;
    const panel = body.closest('.qs-modal-panel') || body;
    body.querySelectorAll('.qs-psheet:not(.qs-pedit)').forEach(s => s.remove());
    const edit = body.querySelector('.qs-pedit');
    if (edit) edit.hidden = true;
    this._qsEditOpen = false;
    body.classList.remove('is-sub');
    panel.scrollTop = body._qsSheetScroll || 0;
    const opener = body.querySelector(`.qs-pl-all[onclick*="'${body._qsSheetOpener}'"]`);
    if (opener) opener.focus({ preventScroll: true });
  };

  P.qsProfileOpenReport = function (rid) {
    this.closeAllModals();
    this.qsOpenReportFromHome(rid);
  };

  // Il tuo profilo, sullo stesso modello di quello degli altri:
  // testata (foto, nome, Modifica in alto a destra) → palco con posto e punti → bonus/malus →
  // linguette Segnalazioni / Commenti / Storico. Emoji, foto e tema nella scheda "Modifica profilo".
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const baseOpenProfile = P.openProfileModal;
  P.openProfileModal = function () {
    this._qsProfileFromMenu = false;
    this._qsEditOpen = false;
    this._qsMeTab = 'reports';
    this._qsHistFilter = 'all';
    this._qsMeCount = true; // il numero dei punti "sale" solo all'apertura
    return baseOpenProfile.apply(this, arguments);
  };

  P.qsMePanel = function (tab, name) {
    if (tab === 'comments') return this.qsProfileComments(name);
    if (tab === 'history') {
      const f = this._qsHistFilter || 'all';
      const chip = (k, label) => `<button type="button" class="qs-me-filter${f === k ? ' is-on' : ''}" aria-pressed="${f === k}" onclick="app.qsMeFilter('${k}')">${label}</button>`;
      return `<div class="qs-me-filters" role="group" aria-label="Filtra lo storico">${chip('all', 'Tutti')}${chip('pos', 'Solo bonus')}${chip('neg', 'Solo malus')}</div>` + this.qsProfileHistory(name, f);
    }
    const reps = this.qsProfileReportItems(name);
    const ok = reps.filter(r => r.stato === 'approvata').length;
    const wait = reps.filter(r => r.stato !== 'approvata' && r.stato !== 'rifiutata').length;
    const sum = reps.length ? `<p class="qs-ph-hint"><b>${ok}</b> ${ok === 1 ? 'approvata' : 'approvate'}${wait ? ` · <b>${wait}</b> in attesa` : ''} su ${reps.length}</p>` : '';
    return sum + this.qsProfileReports(name, true);
  };

  P.qsMeTab = function (tab, filter) {
    const body = document.getElementById('profileModalBody');
    const box = body && body.querySelector('.qs-me');
    if (!box || !this.currentUser) return;
    this._qsMeTab = tab;
    if (filter) this._qsHistFilter = filter;
    box.querySelectorAll('.qs-me-tab').forEach(b => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    });
    const panel = box.querySelector('.qs-me-panel');
    panel.innerHTML = this.qsMePanel(tab, this.currentUser.username);
    panel.querySelectorAll('.qs-pl-h').forEach(h => h.classList.add('qs-visually-hidden'));
    panel.setAttribute('aria-labelledby', 'qsMeTab-' + tab);
    panel.classList.remove('is-in'); void panel.offsetWidth; panel.classList.add('is-in');
    if (filter) {
      const tabs = box.querySelector('.qs-me-tabs');
      const sc = body.closest('.qs-modal-panel');
      if (tabs && sc) sc.scrollTo({ top: tabs.offsetTop - 12, behavior: reduceMotion() ? 'auto' : 'smooth' });
    }
  };
  P.qsMeFilter = function (f) {
    this.qsMeTab('history', f);
    const on = document.querySelector('#qsMePanel .qs-me-filter.is-on');
    if (on) on.focus({ preventScroll: true });
  };

  // Matita "Modifica profilo": nella stessa riga della X, con la stessa misura; resta in vista scorrendo
  P.qsMeEditButton = function (box) {
    const panel = box.closest('.qs-modal-panel');
    const close = panel && panel.querySelector(':scope > .qs-modal-close');
    if (!close || panel.querySelector(':scope > .qs-me-edit')) return;
    close.insertAdjacentHTML('afterend', `<button type="button" class="qs-modal-close qs-me-edit" onclick="app.qsProfileEdit(true)" aria-label="Modifica profilo: emoji, foto e tema" title="Modifica profilo">${this.qsIcon('pencil-simple', 'fill')}</button>`);
  };

  // Scheda "Modifica profilo": anteprima in alto, poi riquadri Emoji · Foto
  // (i controlli sono quelli originali, solo raccolti in riquadri; il tema resta nelle Impostazioni)
  P.qsMeEditLayout = function (editBody, custom, name) {
    const prof = this.getUserProfile(name);
    const hasPhoto = !!this.safeImageUrl(prof.avatarPhoto);
    editBody.insertAdjacentHTML('beforeend', `
      <div class="qs-pedit-hero">
        <span class="qs-sticker qs-sticker--xl" aria-hidden="true">${this.qsAvatarFace(name)}</span>
        <div><b>${this.escapeHtml(name)}</b><small>Così ti vedono gli altri: in classifica, in Bacheca e nei commenti.</small></div>
      </div>`);
    const hints = {
      emoji: hasPhoto ? 'Scegliendo un\'emoji togli la foto.' : 'Tocca quella che ti rappresenta.',
      foto: hasPhoto ? 'Ora usi una foto.' : 'Una foto prende il posto dell\'emoji.'
    };
    let card = null;
    custom.forEach(el => {
      if (el.matches('.qs-profile-h')) {
        const kind = /emoji/i.test(el.textContent) ? 'emoji' : 'foto';
        card = document.createElement('section');
        card.className = 'qs-pedit-card';
        el.className = 'qs-char-h qs-pl-h';
        el.querySelectorAll('i').forEach(i => i.className = i.className.replace('ph-bold', 'ph-fill'));
        card.appendChild(el);
        card.insertAdjacentHTML('beforeend', `<p class="qs-pedit-hint">${hints[kind]}</p>`);
        editBody.appendChild(card);
      } else if (el.matches('.qs-profile-theme')) {
        el.remove();
        card = null;
      } else if (card) {
        card.appendChild(el);
      } else {
        editBody.appendChild(el);
      }
    });
  };

  // La tua squadra, come nel profilo degli altri, con il collegamento alla pagina Squadra
  P.qsMeSquad = function (name) {
    const raw = (this.getData('fanta_teams') || {})[name];
    const team = raw ? this.normalizeTeam(raw) : null;
    // Al posto dei CFA spesi, la linguetta che apre la pagina Squadra
    const go = `<button type="button" class="qs-me-squad-go" onclick="app.closeAllModals(); app.switchTab('squadra')">${team && team.confirmed ? 'Vedi squadra' : 'Componi'}${this.qsIcon('arrow-right')}</button>`;
    if (!team || !team.confirmed) {
      return `<h3 class="qs-char-h qs-coach-h"><span>La tua squadra</span>${go}</h3><p class="qs-home-empty">Squadra non ancora confermata.</p>`;
    }
    const cell = (c, isCol) => `
      <li><div class="qs-squad-pl${isCol ? ' qs-squad-pl--col' : ''}">
        ${this.qsSticker(c.avatar)}
        <span class="qs-squad-name">${this.escapeHtml(c.nome)}</span>
      </div></li>`;
    const docs = toList(team.docenti).map(id => this.qsFindCharacter(id)).filter(Boolean);
    const col = team.collega ? this.qsFindCharacter(team.collega) : null;
    return `
      <h3 class="qs-char-h qs-coach-h"><span>La tua squadra</span>${go}</h3>
      <ul class="qs-squad" role="list" aria-label="La tua squadra">${docs.map(c => cell(c, false)).join('')}${col ? cell(col, true) : ''}</ul>`;
  };

  // Esc dentro una scheda del profilo ("Vedi tutte", "Modifica") torna al profilo invece di chiudere tutto
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !window.app) return;
    const body = document.querySelector('.modal-overlay.active #profileModalBody.is-sub, .modal-overlay.active #coachDetailsModalBody.is-sub');
    if (!body) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const back = body.querySelector('.qs-psheet:not([hidden]) .qs-back-btn');
    if (back) back.click();
  }, true);
  P.qsMeTabKey = function (e) {
    const order = [...e.currentTarget.querySelectorAll('.qs-me-tab')];
    const i = order.indexOf(document.activeElement);
    if (i < 0 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const next = order[(i + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
    next.focus(); next.click();
  };

  P.qsProfileEdit = function (open) {
    const body = document.getElementById('profileModalBody');
    const edit = body && body.querySelector('.qs-pedit');
    if (!edit) return;
    const panel = body.closest('.qs-modal-panel') || body;
    if (open && !this._qsEditOpen) body._qsSheetScroll = panel.scrollTop;
    this._qsEditOpen = !!open;
    edit.hidden = !open;
    body.classList.toggle('is-sub', !!open);
    panel.scrollTop = open ? 0 : (body._qsSheetScroll || 0);
    const focus = open ? edit.querySelector('.qs-back-btn') : panel.querySelector('.qs-me-edit');
    if (focus) focus.focus({ preventScroll: true });
  };

  const countUp = (el, to) => {
    if (!el || reduceMotion() || !to) return;
    const t0 = performance.now(), dur = 700;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    el.textContent = '0';
    requestAnimationFrame(step);
  };

  const baseUserProfile = P.renderUserProfile;
  P.renderUserProfile = function (containerId = 'userProfilePanel') {
    baseUserProfile.apply(this, arguments);
    const box = document.getElementById(containerId);
    const user = this.currentUser;
    if (!box || !user || !box.querySelector('.qs-profile')) return;
    box.classList.remove('is-sub');
    const name = user.username;
    const isMaster = user.role === 'master';
    const users = this.getData('fanta_users') || INITIAL_USERS;
    const me = users.find(u => u.username === name);
    const table = isMaster ? [] : this.getStandings();
    const standing = table.find(r => r.username === name);
    const nRep = this.qsProfileReportItems(name).length;
    const nCom = this.qsProfileCommentItems(name).length;
    const nHist = this.qsProfileHistoryItems(name).length;

    // Emoji, foto e tema originali: spostati nella scheda "Modifica profilo"
    const custom = [];
    let n = box.querySelector('.qs-profile-h');
    while (n) { custom.push(n); n = n.nextElementSibling; }

    let stage = '';
    if (standing) {
      const ahead = table.filter(r => r.points > standing.points).sort((a, b) => a.points - b.points)[0];
      const gap = this.qsGapLine(standing, table);
      stage = `
        <button type="button" class="qs-stage qs-coach-stage qs-me-stage" onclick="app.closeAllModals(); app.switchTab('classifica')" aria-label="${standing.rank}° posto in classifica, ${standing.points} punti. ${gap.replace(/<[^>]+>/g, '')}. Apri la classifica">
          <small class="qs-stage-kicker">${standing.rank}° posto in classifica</small>
          <div class="qs-stage-big" data-qs-count="${Math.max(0, standing.points)}">${standing.points}</div>
          <div class="qs-coach-stage-sub">punti</div>
          <span class="qs-me-gap" aria-hidden="true">${this.qsIcon(ahead ? 'trend-up' : 'crown', 'fill')}<span>${gap}</span></span>
        </button>`;
    }
    const tabs = [['reports', 'Segnalazioni', nRep, 'megaphone-simple'], ['comments', 'Commenti', nCom, 'chat-circle-dots']];
    if (standing) tabs.push(['history', 'Storico', nHist, 'clock-counter-clockwise']);
    let cur = this._qsMeTab || 'reports';
    if (!tabs.some(t => t[0] === cur)) cur = 'reports';

    box.innerHTML = `
      <div class="qs-coach qs-me">
        <div class="qs-coach-head qs-me-head">
          <button type="button" class="qs-me-face" onclick="app.qsProfileEdit(true)" aria-label="Cambia emoji o foto del profilo">
            <span class="qs-sticker qs-sticker--xl" aria-hidden="true">${this.qsAvatarFace(name)}</span>
            <span class="qs-me-face-pen" aria-hidden="true">${this.qsIcon('pencil-simple', 'fill')}</span>
          </button>
          <div class="qs-coach-who">
            <h2 class="qs-modal-title">${this.escapeHtml(name)}</h2>
            <div class="qs-char-chips">
              <span class="qs-chip${isMaster ? ' qs-chip--yellow' : ''}">${isMaster ? `${this.qsIcon('crown', 'fill')} Master` : 'Allenatore'}</span>
            </div>
          </div>
        </div>
        ${me && me.bio ? `<p class="qs-coach-bio">${this.escapeHtml(me.bio)}</p>` : ''}
        ${stage}
        ${standing ? this.qsProfileRecap(name) : ''}
        ${isMaster ? '' : this.qsMeSquad(name)}
        <h3 class="qs-visually-hidden">Le tue attività</h3>
        <div class="qs-me-tabs" role="tablist" aria-label="Le tue attività" onkeydown="app.qsMeTabKey(event)">
          ${tabs.map(([k, label, num, ic]) => `
            <button type="button" role="tab" id="qsMeTab-${k}" class="qs-me-tab${k === cur ? ' is-on' : ''}" data-tab="${k}" aria-controls="qsMePanel" aria-selected="${k === cur}" tabindex="${k === cur ? 0 : -1}" onclick="app.qsMeTab('${k}')">
              ${this.qsIcon(ic, 'fill')}<span>${label}</span><b aria-label="${num} ${num === 1 ? 'elemento' : 'elementi'}">${num}</b>
            </button>`).join('')}
        </div>
        <div class="qs-me-panel" id="qsMePanel" role="tabpanel" tabindex="0"></div>
      </div>
      <section class="qs-psheet qs-pedit" hidden aria-label="Modifica profilo">
        <header class="qs-psheet-head">
          <button type="button" class="qs-back-btn" onclick="app.qsProfileEdit(false)" aria-label="Indietro, torna al profilo">${this.qsIcon('arrow-left')}</button>
          <h3 class="qs-char-h">Modifica profilo</h3>
        </header>
        <div class="qs-pedit-body"></div>
      </section>`;
    this.qsMeEditButton(box);
    const editBody = box.querySelector('.qs-pedit-body');
    this.qsMeEditLayout(editBody, custom, name);

    // Bonus e malus si toccano: aprono lo storico filtrato
    box.querySelectorAll('.qs-me .qs-precap-tile').forEach(t => {
      const f = t.classList.contains('is-pos') ? 'pos' : 'neg';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = t.className;
      b.innerHTML = t.innerHTML + `<span class="qs-precap-go">Vedi nello storico ${this.qsIcon('arrow-right')}</span>`;
      b.setAttribute('onclick', `app.qsMeTab('history', '${f}')`);
      b.setAttribute('aria-label', `${t.textContent.replace(/\s+/g, ' ').trim()}. Vedi nello storico`);
      t.replaceWith(b);
    });

    this.qsMeTab(cur);
    box.querySelector('.qs-me-panel').classList.remove('is-in');
    if (this._qsEditOpen) this.qsProfileEdit(true);
    if (this._qsMeCount && containerId === 'profileModalBody') {
      this._qsMeCount = false;
      const big = box.querySelector('.qs-me-stage .qs-stage-big');
      if (big) countUp(big, Number(big.dataset.qsCount) || 0);
    }
  };

  // Profilo degli altri: dopo il totale il riepilogo bonus/malus, dopo la squadra le segnalazioni fatte
  // (senza il numero) e lo storico punti più leggibile
  const baseInspect = P.inspectCoach;
  P.inspectCoach = function (username) {
    baseInspect.apply(this, arguments);
    const body = document.getElementById('coachDetailsModalBody');
    if (!body || !body.querySelector('.qs-coach')) return;
    body.classList.remove('is-sub');
    body.querySelectorAll('.qs-coach-h .qs-chip').forEach(c => { if (/CFA/.test(c.textContent)) c.remove(); });
    const stage = body.querySelector('.qs-coach-stage');
    if (stage) stage.insertAdjacentHTML('afterend', this.qsProfileRecap(username));
    const hs = [...body.querySelectorAll('.qs-char-h')];
    const histH = hs.find(h => /Storico/i.test(h.textContent));
    const mine = this.currentUser && this.currentUser.username === username;
    if (!histH) return;
    histH.insertAdjacentHTML('beforebegin', this.qsProfileReports(username, mine) + (mine ? this.qsProfileComments(username) : ''));
    // Storico originale (titolo + elenco) sostituito dalla versione con tipo, data e totale
    const old = histH.nextElementSibling;
    if (old && (old.matches('.qs-char-events') || old.matches('.qs-home-empty'))) old.remove();
    histH.outerHTML = this.qsProfileHistory(username);
  };

  // ---------- 16. Menu: il profilo è la scheda fissa in alto ----------
  // Sotto il nome: posto e punti; e "Vedi il tuo profilo" (o "Accedi" per l'ospite).
  const baseHeader = P.renderHeader;
  P.renderHeader = function () {
    const out = baseHeader.apply(this, arguments);
    const user = this.currentUser;
    const stats = document.getElementById('qsMenuStats');
    const btn = document.getElementById('userBadgeBtn');
    let st = null;
    if (user && user.role !== 'master') st = this.getStandings().find(r => r.username === user.username);
    const pts = st ? QSLogic.formatPoints(st.points).replace(/^\+/, '') : '';
    if (stats) {
      stats.innerHTML = !user
        ? `<span class="qs-menu-cta">${this.qsIcon('sign-in', 'fill')}Accedi per giocare</span>`
        : st ? `<b>${st.rank}°</b> posto · <b>${pts}</b> punti` : '';
    }
    if (btn) btn.setAttribute('aria-label', user ? `Apri il tuo profilo: ${user.username}${st ? `, ${st.rank}° posto, ${pts} punti` : ''}` : 'Accedi');
    return out;
  };

  // Il menu, su telefono, si trascina giù dalla testata: si abbassa dove vuoi (la scheda profilo arriva sotto il pollice),
  // si rialza fino all'altezza piena; trascinato quasi in fondo si chiude.
  const menuSheetMode = sheet => {
    const g = sheet.querySelector('.qs-menu-grab');
    return !!g && getComputedStyle(g).display !== 'none';
  };
  const resetMenuSize = sheet => { sheet.style.height = ''; sheet.style.maxHeight = ''; sheet.classList.remove('is-dragging', 'is-resized'); };
  const initMenuDrag = () => {
    const sheet = $('appDrawer');
    const top = sheet && sheet.querySelector('.qs-menu-top');
    if (!top || top._qsDrag) return;
    top._qsDrag = true;
    let y0 = 0, h0 = 0, h = 0, minH = 0, maxH = 0, on = false, moved = false;
    top.addEventListener('pointerdown', e => {
      if (!menuSheetMode(sheet) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      on = true; moved = false; y0 = e.clientY;
      h0 = h = sheet.getBoundingClientRect().height;
      const foot = sheet.querySelector('.qs-menu-foot');
      minH = top.offsetHeight + (foot ? foot.offsetHeight : 0) + 24;
      maxH = Math.round(window.innerHeight * 0.88);
    });
    window.addEventListener('pointermove', e => {
      if (!on) return;
      const dy = e.clientY - y0;
      if (!moved && Math.abs(dy) < 8) return;
      if (!moved) { moved = true; sheet.classList.add('is-dragging'); try { top.setPointerCapture(e.pointerId); } catch (err) {} }
      h = Math.max(minH - 140, Math.min(maxH, h0 - dy));
      sheet.style.maxHeight = 'none';
      sheet.style.height = h + 'px';
    });
    const end = () => {
      if (!on) return;
      on = false;
      if (!moved) return;
      sheet.classList.remove('is-dragging');
      if (h < minH - 60) { window.app && app.closeAvatarMenu(); return; }
      sheet.style.height = Math.max(minH, h) + 'px';
      sheet.classList.toggle('is-resized', h < maxH - 4);
      // il tocco che ha concluso il trascinamento non apre la scheda profilo
      const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
      top.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => top.removeEventListener('click', stop, { capture: true }), 0);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const baseCloseDrawer = P.closeDrawer;
  P.closeDrawer = function () {
    const sheet = $('appDrawer');
    if (sheet) sheet._qsLastH = sheet.classList.contains('is-resized') ? sheet.style.height : '';
    const out = baseCloseDrawer.apply(this, arguments);
    if (sheet) setTimeout(() => { if (!sheet.classList.contains('open')) resetMenuSize(sheet); }, 320);
    return out;
  };
  // PC: il menu del profilo parte dalla pillola cliccata (vedi ux.css "si apre dal tasto")
  const menuFromButton = () => {
    const sheet = $('appDrawer'), btn = $('qsAvatarBtn');
    if (!sheet || !btn || !window.matchMedia('(min-width: 900px)').matches) return;
    const s = sheet.getBoundingClientRect(), b = btn.getBoundingClientRect();
    const px = v => Math.round(v) + 'px';
    sheet.style.setProperty('--qs-from-t', px(b.top - s.top));
    sheet.style.setProperty('--qs-from-l', px(Math.max(0, b.left - s.left)));
    sheet.style.setProperty('--qs-from-r', px(Math.max(0, s.right - b.right)));
    sheet.style.setProperty('--qs-from-b', px(Math.max(0, s.bottom - b.bottom)));
  };
  const baseOpenDrawerFrom = P.openDrawer;
  P.openDrawer = function () { menuFromButton(); return baseOpenDrawerFrom.apply(this, arguments); };
  const baseCloseDrawerFrom = P.closeDrawer;
  P.closeDrawer = function () { menuFromButton(); return baseCloseDrawerFrom.apply(this, arguments); };

  // Barra in alto: sfumatura appena si scorre; sul telefono si nasconde scendendo e torna risalendo
  (() => {
    let lastY = window.scrollY, ticking = false;
    const update = () => {
      ticking = false;
      const h = document.querySelector('.qs-header');
      if (!h) return;
      const y = Math.max(0, window.scrollY);
      h.classList.toggle('is-scrolled', y > 4);
      const phone = !window.matchMedia('(min-width: 900px)').matches;
      const menuOpen = document.body.classList.contains('drawer-open');
      if (!phone || y < 80 || menuOpen) h.classList.remove('is-hidden');
      else if (y > lastY + 6) h.classList.add('is-hidden');
      else if (y < lastY - 6) h.classList.remove('is-hidden');
      if (Math.abs(y - lastY) > 6 || y < 80) lastY = y;
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update);
    update();
  })();

  const baseOpenDrawer = P.openDrawer;
  P.openDrawer = function () {
    initMenuDrag();
    const sheet = $('appDrawer');
    const keep = this._qsKeepMenuSize && sheet && sheet._qsLastH;
    this._qsKeepMenuSize = false;
    if (sheet) {
      resetMenuSize(sheet);
      sheet.scrollTop = 0;
      if (keep) { sheet.style.maxHeight = 'none'; sheet.style.height = sheet._qsLastH; sheet.classList.add('is-resized'); }
    }
    return baseOpenDrawer.apply(this, arguments);
  };

  // Profilo aperto dal menu: la sua X (ed Esc) riporta al menu invece di chiudere tutto
  document.addEventListener('click', e => {
    if (!window.app) return;
    if (e.target.closest('#userBadgeBtn')) {
      setTimeout(() => {
        app._qsProfileFromMenu = !!app.currentUser && $('profileModal').classList.contains('active');
        const x = document.querySelector('#profileModal .qs-modal-panel > .qs-modal-close:not(.qs-me-edit)');
        if (x) x.setAttribute('aria-label', app._qsProfileFromMenu ? 'Chiudi e torna al menu' : 'Chiudi');
      }, 0);
      return;
    }
    const x = e.target.closest('#profileModal .qs-modal-panel > .qs-modal-close:not(.qs-me-edit)');
    if (x && app._qsProfileFromMenu) {
      app._qsProfileFromMenu = false;
      x.setAttribute('aria-label', 'Chiudi');
      setTimeout(() => { app._qsKeepMenuSize = true; app.openDrawer(); }, 0);
    }
  });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !window.app || !app._qsProfileFromMenu) return;
    const m = $('profileModal');
    if (!m || !m.classList.contains('active') || $('profileModalBody').classList.contains('is-sub')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    app._qsProfileFromMenu = false;
    app.closeAllModals();
    app._qsKeepMenuSize = true;
    app.openDrawer();
  }, true);

  // ---------- 17. Classifica: lista dal 4°, niente emoji della squadra, movimento della settimana, la tua barra ----------

  // Una sola frase per "quanto manca", uguale in Home, profilo e Classifica: dice chi superare.
  // "24 pt per superare Masi" · "A pari punti con Masi" · "Sei in testa!"
  P.qsGapLine = function (me, rows) {
    if (!me) return '';
    const esc = n => this.escapeHtml(n);
    const above = rows.filter(r => r.points > me.points);
    if (!above.length) {
      const tied = rows.filter(r => r.points === me.points && r.username !== me.username);
      return tied.length ? `In testa a pari punti con <b>${esc(tied[0].username)}</b>` : 'Sei in testa alla classifica!';
    }
    const best = Math.min(...above.map(r => r.points));
    const next = above.filter(r => r.points === best);
    const who = esc(next[0].username) + (next.length > 1 ? ` e altri ${next.length - 1}` : '');
    return `<b>${qsNumUx(best - me.points)} pt</b> per superare <b>${who}</b>`;
  };
  const qsNumUx = n => Number(n).toLocaleString('it-IT');

  const WEEK = 7 * 24 * 3600e3;
  const histTime = (app, d) => {
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
    return iso ? new Date(+iso[1], +iso[2] - 1, +iso[3]).getTime() : app.qsParseItDate(d);
  };
  // Punti presi negli ultimi 7 giorni e posti guadagnati/persi rispetto a 7 giorni fa (calcolati dallo storico punti)
  P.qsWeekMoves = function (rows) {
    const teams = this.getData('fanta_teams') || {};
    const now = Date.now();
    const week = {};
    rows.forEach(r => {
      const raw = teams[r.username];
      const hist = raw ? toList(this.normalizeTeam(raw).puntiStorico) : [];
      week[r.username] = hist.reduce((a, h) => {
        const t = h && histTime(this, h.data);
        return t && now - t <= WEEK && t <= now + 864e5 ? a + (Number(h.pt) || 0) : a;
      }, 0);
    });
    const old = rows.map(r => ({ u: r.username, p: r.points - week[r.username] }));
    const out = {};
    rows.forEach(r => {
      const op = r.points - week[r.username];
      const oldRank = 1 + old.filter(o => o.p > op).length;
      out[r.username] = { pts: week[r.username], d: oldRank - r.rank };
    });
    return out;
  };
  const moveChip = (app, m, cls) => {
    if (!m || !m.d) return '';
    const up = m.d > 0;
    return `<span class="${cls} ${up ? 'is-up' : 'is-down'}" title="${up ? 'Su' : 'Giù'} di ${Math.abs(m.d)} ${Math.abs(m.d) === 1 ? 'posto' : 'posti'} in 7 giorni">${app.qsIcon(up ? 'caret-up' : 'caret-down', 'fill')}${Math.abs(m.d)}</span>`;
  };

  // Podio: accanto ai punti la freccia dei posti guadagnati/persi
  const basePodium = P.qsPodium;
  P.qsPodium = function (rows, me) {
    const html = basePodium.apply(this, arguments);
    const moves = this._qsBoardMode === 'week' ? {} : (this._qsMoves || {});
    const box = document.createElement('div');
    box.innerHTML = html;
    if (this._qsBoardMode === 'week') {
      const k = box.querySelector('.qs-stage-kicker');
      if (k) k.textContent = 'Il podio della settimana';
      box.querySelectorAll('.qs-pod-btn').forEach(b => {
        const r = rows.find(x => x.username === b.dataset.coach);
        const pts = b.querySelector('.qs-pod-pts');
        if (r && pts) pts.innerHTML = `${QSLogic.formatPoints(r.points)}<small> pt</small>`;
        if (r) b.setAttribute('aria-label', b.getAttribute('aria-label').replace(/, -?[\d.]+ punti/, `, ${QSLogic.formatPoints(r.points)} punti questa settimana`));
      });
      const badge = box.querySelector('.qs-badge-sticker');
      if (badge && me && me.rank <= 3) badge.textContent = 'Sul podio della settimana!';
    }
    // "Tu sei 9°" è già nella barra in basso: l'adesivo resta solo come festa quando sei sul podio
    if (!me || me.rank > 3) box.querySelectorAll('.qs-badge-sticker').forEach(x => x.remove());
    box.querySelectorAll('.qs-pod-btn').forEach(b => {
      const m = moves[b.dataset.coach];
      const chip = moveChip(this, m, 'qs-pod-move');
      if (chip) b.querySelector('.qs-pod-name').insertAdjacentHTML('afterend', chip);
      if (m && m.d) b.setAttribute('aria-label', b.getAttribute('aria-label').replace('. Apri', `, ${m.d > 0 ? 'su' : 'giù'} di ${Math.abs(m.d)} in 7 giorni. Apri`));
      // Gradino oro / argento / bronzo: dentro il posto e i punti; sulla faccia una piccola freccia "apri"
      const block = b.querySelector('.qs-pod-block');
      const pts = b.querySelector('.qs-pod-pts');
      if (block && pts) {
        block.innerHTML = `<span class="qs-pod-rank">${block.textContent.trim()}</span>`;
        block.appendChild(pts);
      }
      const face = b.querySelector('.qs-pod-face');
      if (face) {
        const wrap = document.createElement('span');
        wrap.className = 'qs-pod-facewrap';
        wrap.setAttribute('aria-hidden', 'true');
        face.replaceWith(wrap);
        wrap.appendChild(face);
        wrap.insertAdjacentHTML('beforeend', `<span class="qs-pod-go">${this.qsIcon('arrow-up-right', 'bold')}</span>`);
      }
    });
    return box.innerHTML;
  };

  // Lista completa dal 1° all'ultimo, anche con il podio sopra (richiesta della Master, 23 dicembre).
  // Accanto al nome solo il segno verde/rosso dei posti guadagnati o persi in 7 giorni: niente punti della settimana.
  const baseBoardList = P.qsBoardList;
  P.qsBoardList = function (rows, me) {
    const html = baseBoardList.apply(this, arguments);
    const week = this._qsBoardMode === 'week';
    const moves = week ? {} : (this._qsMoves || {});
    // Chi hai davanti (da superare) e chi hai dietro (ti insegue), solo nella vista Generale
    const rival = {};
    if (!week && me) {
      const up = rows.filter(r => r.points > me.points);
      const down = rows.filter(r => r.points < me.points && r.role !== 'master');
      if (up.length) { const p = Math.min(...up.map(r => r.points)); up.filter(r => r.points === p).forEach(r => { rival[r.username] = ['target', `${this.qsIcon('target', 'fill')}Obiettivo · ${qsNumUx(p - me.points)} pt`]; }); }
      if (down.length) { const p = Math.max(...down.map(r => r.points)); down.filter(r => r.points === p).forEach(r => { rival[r.username] = ['chaser', `${this.qsIcon('eyes', 'fill')}Ti insegue · ${qsNumUx(me.points - p)} pt`]; }); }
    }
    const box = document.createElement('div');
    box.innerHTML = html;
    box.querySelectorAll('.qs-board-row').forEach(b => {
      const r = rows.find(x => x.username === b.dataset.coach);
      // Primi cinque: oro, argento, bronzo, verde acqua e lilla
      if (r && r.rank <= 5) {
        b.classList.add(`qs-board-row--${r.rank}`);
        const rk = b.querySelector('.qs-board-rank');
        if (rk) rk.classList.add(`qs-board-rank--${r.rank}`);
      }
      const squad = b.querySelector('.qs-board-squad:not(.qs-board-squad--none)');
      const m = moves[b.dataset.coach];
      const line = week ? `<span class="qs-board-move-line"><span><b>${qsNumUx(r ? r.total : 0)}</b> pt in totale</span></span>` : '';
      const chip = moveChip(this, m, 'qs-board-move');
      if (chip) b.querySelector('.qs-board-name').insertAdjacentHTML('beforeend', chip);
      // Il totale non è un bonus: numero grande e neutro, non la pillola verde (in Settimana: i punti della settimana)
      const pill = b.querySelector(':scope > .qs-points');
      if (pill && r) pill.outerHTML = week
        ? `<span class="qs-board-pts qs-board-pts--week${r.points < 0 ? ' is-neg' : r.points > 0 ? ' is-pos' : ''}"><b>${QSLogic.formatPoints(r.points)}</b><small>pt</small></span>`
        : `<span class="qs-board-pts${r.points < 0 ? ' is-neg' : ''}"><b>${qsNumUx(r.points)}</b><small>pt</small></span>`;
      const rv = rival[b.dataset.coach];
      if (rv) b.querySelector('.qs-board-who').insertAdjacentHTML('beforeend', `<span class="qs-board-rival qs-board-rival--${rv[0]}">${rv[1]}</span>`);
      if (squad) squad.outerHTML = line;
      else { const none = b.querySelector('.qs-board-squad--none'); if (none && r && r.role !== 'master' && r.confirmed) none.outerHTML = line; }
    });
    const h = box.querySelector('#qsBoardTitle');
    if (h) h.textContent = 'Classifica completa';
    return box.innerHTML;
  };

  // La tua barra: fissa in basso finché la tua riga non è sullo schermo; toccandola ci arrivi
  const baseLeaderboard = P.renderLeaderboard;
  // Due viste: "Generale" (punti totali) e "Settimana" (chi ha fatto più punti negli ultimi 7 giorni).
  // Nella vista Settimana il podio e la lista originali ricevono le righe riordinate: il disegno resta quello.
  P.renderLeaderboard = function () {
    const user = this.currentUser;
    const mode = this._qsBoardMode === 'week' ? 'week' : 'total';
    const total = this.getStandings();
    this._qsMoves = user ? this.qsWeekMoves(total) : {};
    let rows = total;
    if (mode === 'week') {
      rows = total.map(r => ({ ...r, total: r.points, points: (this._qsMoves[r.username] || {}).pts || 0 }))
        .sort((a, b) => b.points - a.points || b.total - a.total);
      rows.forEach((r, i) => { r.rank = i + 1; });
    }
    this._qsBoardRows = rows;
    if (mode === 'week') this.getStandings = () => rows.map(r => ({ ...r }));
    try { baseLeaderboard.apply(this, arguments); } finally { if (mode === 'week') delete this.getStandings; }
    const root = document.querySelector('#tab-classifica .qs-board');
    if (this._qsMeObs) { this._qsMeObs.disconnect(); this._qsMeObs = null; }
    if (!root || !root.querySelector('.qs-podium-stage, .qs-board-all')) return;
    const tab = (k, ic, label) => `<button type="button" class="qs-board-mode${mode === k ? ' is-on' : ''}" aria-pressed="${mode === k}" onclick="app.qsBoardSetMode('${k}')">${this.qsIcon(ic, 'fill')}<span>${label}</span></button>`;
    root.insertAdjacentHTML('afterbegin', `
      <div class="qs-board-modes" role="group" aria-label="Tipo di classifica">${tab('total', 'trophy', 'Generale')}${tab('week', 'lightning', 'Settimana')}</div>
      <p class="qs-board-modes-hint">${mode === 'week' ? 'Chi ha fatto più punti negli ultimi 7 giorni.' : 'Tutti i punti dall\'inizio dello show.'}</p>`);
    root.querySelectorAll('.qs-board-list > li').forEach((li, i) => li.style.setProperty('--i', i));
    if (!user || user.role === 'master') return;
    const me = rows.find(r => r.username === user.username);
    const row = root.querySelector('.qs-board-row.is-me');
    if (!me || !row || me.rank <= 3) return;   // sul podio ti vedi già in alto
    const week = mode === 'week';
    const gap = this.qsGapLine(me, rows);
    const m = week ? null : this._qsMoves[user.username];
    root.insertAdjacentHTML('beforeend', `
      <button type="button" class="qs-board-mebar is-hidden" onclick="app.qsBoardGoMe()" aria-label="Sei ${me.rank}° con ${me.points} punti. ${gap.replace(/<[^>]+>/g, '')}. Vai alla tua riga">
        <span class="qs-board-mebar-face">
          <span class="qs-sticker qs-sticker--sm" aria-hidden="true">${this.qsAvatarFace(user.username)}</span>
          <span class="qs-board-mebar-rank" aria-hidden="true">${me.rank}°</span>
        </span>
        <span class="qs-board-mebar-txt" aria-hidden="true"><b>Tu · ${week ? `${QSLogic.formatPoints(me.points)} pt` : `${qsNumUx(me.points)} pt`} ${moveChip(this, m, 'qs-board-move')}</b><small>${gap}</small></span>
        <span class="qs-board-mebar-go" aria-hidden="true">${this.qsIcon('arrow-down')}</span>
      </button>`);
    const bar = root.querySelector('.qs-board-mebar');
    if ('IntersectionObserver' in window) {
      this._qsMeObs = new IntersectionObserver(([e]) => bar.classList.toggle('is-hidden', e.isIntersecting), { rootMargin: '0px 0px -90px 0px' });
      this._qsMeObs.observe(row);
    } else bar.classList.remove('is-hidden');
  };

  P.qsBoardSetMode = function (mode) {
    if ((this._qsBoardMode || 'total') === mode) return;
    this._qsBoardMode = mode;
    this.renderLeaderboard();
    const root = document.querySelector('#tab-classifica .qs-board');
    if (!root) return;
    root.classList.remove('is-switch'); void root.offsetWidth; root.classList.add('is-switch');
    const on = root.querySelector('.qs-board-mode.is-on');
    if (on) on.focus({ preventScroll: true });
  };

  P.qsBoardGoMe = function () {
    const row = document.querySelector('#tab-classifica .qs-board-row.is-me');
    if (!row) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    row.classList.remove('is-flash'); void row.offsetWidth; row.classList.add('is-flash');
    row.focus({ preventScroll: true });
  };


  // ---------- 18. Bacheca: pallini al posto di "1 di 3" ----------
  // verdi con la spunta quelli già votati in questo giro, giallo quello aperto, vuoti quelli che mancano

  const baseBReset = P.qsBachecaReset;
  P.qsBachecaReset = function () {
    baseBReset.apply(this, arguments);
    this._qsRoundVoted = new Set();
  };
  const baseVote18 = P.qsVote;
  P.qsVote = function (rid, val, dragTransform) {
    // stesso controllo del tocco dopo lo scorrimento (sezione 11): lì il voto non parte
    const skipped = !dragTransform && Date.now() - (this._qsLastScroll || 0) < 350;
    const r = toList(this.getData('fanta_reports')).find(x => x && this.jsId(x.id) === rid);
    const me = this.currentUser ? this.currentUser.username : '';
    if (!this._qsRoundVoted) this._qsRoundVoted = new Set();
    if (!skipped && r && r.stato === 'in_attesa') {
      const before = (r.voters && r.voters[me]) || 0;
      if (val && before !== val) this._qsRoundVoted.add(String(r.id));
      else if (before === val) this._qsRoundVoted.delete(String(r.id));
    }
    return baseVote18.apply(this, arguments);
  };
  const QS_VOTE_Q = /<div class="qs-vote-q">[\s\S]*?<\/h3>\s*<\/div>/;
  const baseBVote = P.qsBachecaVote;
  P.qsBachecaVote = function (deck) {
    const html = baseBVote.apply(this, arguments);
    if (!deck.length) return html;
    const inDeck = new Set(deck.map(r => String(r.id)));
    const done = [...(this._qsRoundVoted || [])].filter(id => !inDeck.has(id)).length;
    const total = done + deck.length;
    const cur = done + (this._qsVoteIndex || 0);
    // In alto: la domanda (il cartello giallo di sempre) e sotto, piccolo, "1 di 3"
    const label = `Segnalazione ${cur + 1} di ${total}${done ? `, ${done} già votate` : ''}`;
    const top = `
      <div class="qs-vote-top">
        <h3 class="qs-vote-question"><span>È SUCCESSO DAVVERO?</span></h3>
        <span class="qs-vote-pos" role="img" aria-label="${label}">${cur + 1} di ${total}</span>
      </div>`;
    return html.replace(QS_VOTE_Q, top).replace(/<div class="qs-vote-nav">[\s\S]*?<\/div>/, '');
  };

  // ---------- 19. Bacheca più pulita e più "social" ----------

  // Scheda come un post: in cima chi l'ha segnalata (foto, nome, quando), al posto della riga "Segnalata da"
  const baseCard19 = P.qsReportCard;
  P.qsReportCard = function (r) {
    const html = baseCard19.apply(this, arguments);
    const who = r.autore || '?';
    const me = this.currentUser ? this.currentUser.username : '';
    const when = r.data ? this.escapeHtml(this.qsFriendlyDate(r.data)) : '';
    const head = `
            <div class="qs-vcard-author">
              <span class="qs-sticker qs-sticker--sm" aria-hidden="true">${this.getUserAvatarHtml(who, '100%', '15px')}</span>
              <span class="qs-vcard-author-txt"><b>${this.escapeHtml(who)}${who === me ? ' <small>(tu)</small>' : ''}</b><span>ha segnalato${when ? ` · ${when}` : ''}${this.qsEditedTag(r)}</span></span>
            </div>`;
    return html
      .replace(/\s*<p class="qs-vcard-meta">[\s\S]*?<\/p>/, '')
      .replace('<div class="qs-vcard-body">', `<div class="qs-vcard-body">${head}`);
  };

  // "Il Master dà il verdetto finale" ripeteva l'etichetta "In attesa del Master" della scheda: via (resta il verdetto, quando c'è)
  // Nelle già decise anche "Verdetto del Master: approvata" ripeteva il timbro sulla scheda e la nota dei commenti chiusi
  const dropJudge = html => html.replace(/\s*<p class="qs-judge">[\s\S]*?<\/p>/, '');
  const baseBVote19 = P.qsBachecaVote;
  P.qsBachecaVote = function () { return dropJudge(baseBVote19.apply(this, arguments)); };
  const baseDetail19 = P.qsBachecaDetail;
  P.qsBachecaDetail = function () { return dropJudge(baseDetail19.apply(this, arguments)); };

  // Elenco: la faccina di chi ha segnalato accanto al nome
  const baseRow19 = P.qsReportRow;
  P.qsReportRow = function (r) {
    const html = baseRow19.apply(this, arguments);
    const face = `<span class="qs-brow-face" aria-hidden="true">${this.getUserAvatarHtml(r.autore || '?', '100%', '11px')}</span>`;
    const me = this.currentUser ? this.currentUser.username : '';
    const name = this.escapeHtml(r.autore || '?');
    const who = r.autore && r.autore === me ? `${name} <small class="qs-brow-you">(tu)</small>` : name;
    return html.replace(`<span class="qs-brow-meta">${name}`, `<span class="qs-brow-meta">${face}${who}`);
  };

  // ---------- 20. Bacheca "Tutte": punti in attesa con il "?" ----------
  // finché il Master non decide i punti sono una proposta: numero neutro con "?", come "+25?" sulla scheda
  const baseRow20 = P.qsReportRow;
  P.qsReportRow = function (r) {
    const html = baseRow20.apply(this, arguments);
    if (r.stato !== 'in_attesa') return html;
    const pts = QSLogic.formatPoints(Number(r.punti) || 0);
    return html.replace(/<span class="qs-points[^"]*">[\s\S]*?<\/span>(\s*<\/button>)/,
      `<span class="qs-points qs-points--pending"><span class="qs-visually-hidden">Punti proposti, in attesa del Master: </span>${pts}<i aria-hidden="true">?</i></span>$1`);
  };

  // Passando a "Tutte" le righe entrano a cascata, come nella Classifica al cambio vista
  const baseBView21 = P.qsBachecaView;
  P.qsBachecaView = function (view) {
    const out = baseBView21.apply(this, arguments);
    const list = view === 'tutte' && document.querySelector('#tab-social .qs-bacheca-list');
    if (list) {
      list.querySelectorAll('.qs-blist > li').forEach((li, i) => li.style.setProperty('--i', i));
      list.classList.remove('is-enter'); void list.offsetWidth; list.classList.add('is-enter');
    }
    return out;
  };

  // Segnalazione già decisa e senza commenti: al posto della "sala" vuota (titolo, "Nessuno ha commentato…" e nota)
  // basta una riga sola
  const baseComments22 = P.qsComments;
  P.qsComments = function (r) {
    const closed = r && r.stato !== 'in_attesa';
    if (!closed || this.qsTalk(r).length) return baseComments22.apply(this, arguments);
    const verdict = r.stato === 'approvata' ? 'approvata' : 'rifiutata';
    return `<p class="qs-chat-locked qs-chat-locked--solo">${this.qsIcon('lock-simple', 'fill')}<span>Nessun commento: la segnalazione è stata <b>${verdict}</b> dal Master.</span></p>`;
  };

  // ---------- 23. "Segnala un fatto": menu che si chiudono bene, punti coerenti, link della foto ----------

  // Esc con il menu delle regole aperto chiude solo il menu (prima chiudeva tutto il foglio e il menu restava "aperto")
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !window.app || !app._qsRuleOpen) return;
    e.preventDefault(); e.stopImmediatePropagation();
    app.qsRuleToggle(false);
    const t = $('qsRuleTrigger'); if (t) t.focus({ preventScroll: true });
  }, true);

  // Chiudendo il foglio (X, Esc, fuori) si chiude anche il menu delle regole
  const baseCloseAll23 = P.closeAllModals;
  P.closeAllModals = function () {
    if (this._qsRuleOpen) this.qsRuleToggle(false);
    return baseCloseAll23.apply(this, arguments);
  };

  // Togliendo la regola (passando ad "A scelta") se ne vanno anche i suoi punti, se non li avevi già cambiati
  const baseCatMode23 = P.qsCatMode;
  P.qsCatMode = function (mode) {
    const sel = $('reportEventoSelect'); const pts = $('reportPuntiInput');
    const o = sel && sel.value ? sel.options[sel.selectedIndex] : null;
    const rulePts = o ? Number(o.getAttribute('data-pts')) || 0 : null;
    const out = baseCatMode23.apply(this, arguments);
    if (mode === 'free' && rulePts !== null && pts && Number(pts.value) === rulePts) { pts.value = '0'; this.qsPtsSync(); }
    return out;
  };

  // Prova: link controllato subito (non solo all'invio) e con l'anteprima; foto caricata e link si escludono a vicenda
  P.qsPhotoLinkSync = function () {
    const inp = $('reportFotoUrlInput'); const box = $('reportPhotoPreviewContainer'); const img = $('reportPhotoPreviewImg');
    if (!inp || !box || !img) return;
    const v = inp.value.trim();
    const err = $('qsStepErr3');
    if (this.reportUploadedPhoto) return;
    if (v && /^https:\/\//i.test(v) && this.safeImageUrl(v)) {
      if (img.getAttribute('src') !== v) img.src = v;
      box.style.display = 'block';
      if (err && /link/.test(err.textContent)) err.textContent = '';
    } else {
      box.style.display = 'none';
      img.removeAttribute('src');
      if (err && /nessuna immagine/.test(err.textContent)) err.textContent = '';
    }
  };
  const baseUpload23 = P.handleReportPhotoUpload;
  P.handleReportPhotoUpload = function () {
    const inp = $('reportFotoUrlInput'); if (inp) inp.value = '';
    const err = $('qsStepErr3'); if (err && /link/.test(err.textContent)) err.textContent = '';
    return baseUpload23.apply(this, arguments);
  };
  const baseRemovePhoto23 = P.removeReportPhotoUpload;
  P.removeReportPhotoUpload = function () {
    const out = baseRemovePhoto23.apply(this, arguments);
    const inp = $('reportFotoUrlInput');
    // "Rimuovi" su un'anteprima del link: si svuota anche il link
    if (inp && inp.value && document.activeElement && document.activeElement.closest && document.activeElement.closest('.qs-photo-remove')) inp.value = '';
    return out;
  };
  const baseStepValid23 = P.qsStepValid;
  P.qsStepValid = function (n) {
    const err = baseStepValid23.apply(this, arguments);
    if (err || n !== 3) return err;
    const v = (($('reportFotoUrlInput') || {}).value || '').trim();
    if (v && !this.reportUploadedPhoto && !(/^https:\/\//i.test(v) && this.safeImageUrl(v))) return { msg: 'Il link della foto deve iniziare con https://. Correggilo o cancellalo.', el: 'reportFotoUrlInput' };
    return null;
  };
  const baseSetupReport23 = P.setupReportForm;
  P.setupReportForm = function () {
    baseSetupReport23.apply(this, arguments);
    const inp = $('reportFotoUrlInput');
    if (inp) inp.addEventListener('input', () => {
      if (this.reportUploadedPhoto && inp.value.trim()) baseRemovePhoto23.call(this);
      this.qsPhotoLinkSync();
    });
    const img = $('reportPhotoPreviewImg');
    if (img) img.addEventListener('error', () => {
      const cur = (($('reportFotoUrlInput') || {}).value || '').trim();
      if (this.reportUploadedPhoto || !img.getAttribute('src') || img.getAttribute('src') !== cur) return;
      $('reportPhotoPreviewContainer').style.display = 'none';
      const e3 = $('qsStepErr3'); if (e3) e3.textContent = 'Da questo link non si vede nessuna immagine: controlla che sia il link della foto.';
    });
    if (img) img.addEventListener('load', () => {
      const e3 = $('qsStepErr3'); if (e3 && /nessuna immagine/.test(e3.textContent)) e3.textContent = '';
    });
  };

  // ---------- 24. Home: testo del riquadro voti corretto ("e un altro", non "e altri 1") ----------
  const baseVoteCta24 = P.qsHomeVoteCta;
  P.qsHomeVoteCta = function () {
    return baseVoteCta24.apply(this, arguments)
      .replace(/ e altri 1 aspettano il tuo giudizio/, ' e un altro aspettano il tuo voto')
      .replace(/aspettano il tuo giudizio/, 'aspettano il tuo voto')
      .replace(/aspetta il tuo giudizio/, 'aspetta il tuo voto');
  };

  // ---------- 25. Evento: le lucine di Natale partono e finiscono sul bordo dello schermo ----------
  // christmas.js le disegna larghe quanto il palco: qui, dopo di lui, si ridisegnano da bordo a bordo
  // (stessa ondina, stessi colori) e si riallineano riflessi e velo colorato sulla neve.
  const XMAS_HUE = ['#ff4f2e', '#ffd23f', '#7be38f', '#8fd3ff', '#ff8fd6'];
  const xf = n => Math.round(n * 10) / 10;
  function qsWideLights(W) {
    const n = Math.max(9, Math.round(W / 34)), sag = 24;
    const bulbs = []; let g = '', halos = '';
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = W * t, y = 2 + 4 * sag * t * (1 - t), cy = y + 13, rot = i % 2 ? 6 : -6;
      const b = { x, cy, c: XMAS_HUE[i % 5], l: (i * 0.29).toFixed(2), h: (-(i % 5) * 2.4).toFixed(1) };
      bulbs.push(b);
      const vars = `color:${b.c};--l:${b.l}s;--h:${b.h}s`;
      halos += `<span class="halo" style="left:${xf(x)}px;top:${xf(cy)}px;${vars}"></span>`;
      g += `<g class="lb" style="${vars}" transform="rotate(${rot} ${xf(x)} ${xf(y)})">`
        + `<rect class="sock" x="${xf(x - 3)}" y="${xf(y - 1)}" width="6" height="6" rx="1.5"/>`
        + `<ellipse class="glass" cx="${xf(x)}" cy="${xf(cy)}" rx="6" ry="8.5" fill="currentColor"/>`
        + `<ellipse class="dim" cx="${xf(x)}" cy="${xf(cy)}" rx="6" ry="8.5"/>`
        + `<ellipse cx="${xf(x - 2)}" cy="${xf(cy - 3)}" rx="1.6" ry="2.8" fill="#fff" opacity=".85"/></g>`;
    }
    const svg = `<svg width="${xf(W)}" height="64" viewBox="0 0 ${xf(W)} 64" focusable="false"><path class="wire" d="M0 2 Q${xf(W / 2)} ${2 + 2 * sag} ${xf(W)} 2"/>${g}</svg>`;
    return { html: halos + svg, bulbs };
  }
  function qsWidenStage(stage) {
    const lights = stage.querySelector(':scope > .qs-xmas-lights');
    if (!lights) return;
    const vw = document.documentElement.clientWidth;
    // posizione del palco senza le animazioni d'entrata (offsetLeft ignora le trasformazioni)
    let left = 0;
    for (let el = stage; el; el = el.offsetParent) left += el.offsetLeft + (el === stage ? 0 : el.clientLeft);
    const b = stage.clientLeft || 3;
    const key = `${vw}|${Math.round(left)}|${stage.offsetWidth}`;
    if (lights.dataset.qsWide === key) return;
    const ox = -(left + b), oy = parseFloat(lights.style.top) || -(b + 10);
    const L = qsWideLights(vw);
    lights.style.left = `${xf(ox)}px`;
    lights.style.width = `${vw}px`;
    lights.innerHTML = L.html;
    lights.dataset.qsWide = key;
    const refl = stage.querySelector(':scope > .qs-xmas-stagelight');
    if (refl) refl.innerHTML = L.bulbs.map(bl =>
      `<span class="qs-xmas-refl" style="left:${xf(bl.x + ox)}px;top:${xf(bl.cy + oy - 42)}px;color:${bl.c};--l:${bl.l}s;--h:${bl.h}s"></span>`).join('');
    const tint = stage.querySelector(':scope > .qs-xmas-cap .qs-xmas-caplight');
    if (tint) tint.innerHTML = L.bulbs.map(bl =>
      `<span style="left:${xf(bl.x + ox + b + 4)}px;color:${bl.c};--l:${bl.l}s;--h:${bl.h}s"></span>`).join('');
  }
  let qsWideQueued = false;
  function qsWidenAll() {
    if (qsWideQueued) return;
    qsWideQueued = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      qsWideQueued = false;
      document.querySelectorAll('.qs-adv-stage.qs-xmas-decked').forEach(qsWidenStage);
    }));
  }
  function qsWatchLights() {
    if (!window.MutationObserver) return;
    new MutationObserver(muts => {
      if (muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.classList.contains('qs-xmas-lights') || (n.querySelector && n.querySelector('.qs-xmas-lights')))))) qsWidenAll();
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', qsWidenAll);
    // il palco entra con un'animazione: si ricontrolla quando è fermo
    document.addEventListener('animationend', e => { if (e.target.closest && e.target.closest('.qs-adv-stage, #evento, [data-view="evento"]')) qsWidenAll(); }, true);
    qsWidenAll();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', qsWatchLights); else qsWatchLights();

  // ---------- 26. PC: in alto a destra l'avatar mostra anche il nome ----------
  const baseRenderHeader26 = P.renderHeader;
  P.renderHeader = function () {
    const out = baseRenderHeader26.apply(this, arguments);
    const n = $('qsAvatarName'); if (n) n.textContent = this.currentUser ? this.currentUser.username : 'Accedi';
    return out;
  };

  // ---------- Barra in basso: l'icona toccata fa un piccolo salto (anche il bollino del +) ----------
  // Il salto parte al tocco (pointerdown), così si vede anche con un tocco velocissimo.
  // L'animazione è solo sul telefono (vedi ux.css); chi ha "riduci movimento" non la vede.
  document.addEventListener('pointerdown', e => {
    const item = e.target.closest && e.target.closest('.qs-nav .qs-nav-item');
    if (!item) return;
    const icon = item.querySelector('.qs-nav-icon, .qs-plus-disc');
    if (!icon) return;
    icon.classList.remove('is-pop');
    void icon.offsetWidth;
    icon.classList.add('is-pop');
    // Dal +: ricordo dove sta, così Segnala si apre allargandosi da lì
    if (item.id === 'btnOpenNewReportModal') {
      const r = icon.getBoundingClientRect();
      window.app && (app._qsPlusFrom = { x: r.left + r.width / 2, y: r.top + r.height / 2, at: Date.now() });
    }
  }, { passive: true });
  const baseOpenModalPlus = P.openModal;
  P.openModal = function (id) {
    const out = baseOpenModalPlus.apply(this, arguments);
    const from = this._qsPlusFrom;
    this._qsPlusFrom = null;
    const modal = document.getElementById(id);
    if (!modal) return out;
    modal.classList.remove('qs-from-plus');
    if (id === 'newReportModal' && from && Date.now() - from.at < 1200 && window.innerWidth < 900) {
      const panel = modal.querySelector('.qs-modal-panel');
      const pr = panel ? panel.getBoundingClientRect() : { left: 0, top: 0 };
      modal.style.setProperty('--qs-px', `${Math.round(from.x - pr.left)}px`);
      modal.style.setProperty('--qs-py', `${Math.round(from.y - pr.top)}px`);
      void modal.offsetWidth;
      modal.classList.add('qs-from-plus');
      clearTimeout(this._qsPlusT);
      this._qsPlusT = setTimeout(() => modal.classList.remove('qs-from-plus'), 650);
    }
    return out;
  };
  document.addEventListener('animationend', e => {
    if (e.target.classList && e.target.classList.contains('is-pop')) e.target.classList.remove('is-pop');
  });

  // ---------- Segnala, passo 3: prima i punti, punti più chiari, prova compatta ----------
  // I punti (obbligatori) vanno in alto, la prova (facoltativa) sotto. Il numero è verde con BONUS
  // o rosso con MALUS e sotto c'è una riga corta "+25 a chi ha in squadra Gucci" (con "dal regolamento"
  // se arrivano dalla regola). La foto si aggiunge da una riga sola e si vede come miniatura con la ×;
  // il campo per il link compare solo toccando "oppure incolla un link".
  P.qsStep3Layout = function () {
    const inner = document.querySelector('#qsStepBody3 .qs-step-inner');
    if (!inner || inner.dataset.qsLayout) return;
    inner.dataset.qsLayout = '1';
    const ptsLabel = inner.querySelector('label[for="reportPuntiInput"]');
    const first = inner.firstElementChild;
    [ptsLabel, $('qsPtsBox'), $('qsPtsHint')].forEach(el => { if (el && first) inner.insertBefore(el, first); });
    if (ptsLabel) ptsLabel.classList.add('qs-label--flush');
    if (first && first !== ptsLabel) { first.classList.remove('qs-label--flush'); first.classList.add('qs-proof-label'); }
    const span = inner.querySelector('.qs-file-btn span');
    if (span) span.textContent = 'Aggiungi una foto';
    const url = $('reportFotoUrlInput');
    if (url && !$('qsLinkToggle')) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'qsLinkToggle';
      b.className = 'qs-link-toggle';
      b.innerHTML = `${this.qsIcon('link')}<span>oppure incolla un link</span>`;
      b.addEventListener('click', () => this.qsLinkShow(true, true));
      url.before(b);
      this.qsLinkShow(false);
    }
  };
  P.qsLinkShow = function (open, focus) {
    const url = $('reportFotoUrlInput'); const b = $('qsLinkToggle');
    if (!url || !b) return;
    const show = open || !!(url.value || '').trim();
    url.classList.toggle('qs-url-collapsed', !show);
    b.hidden = show;
    if (show && focus) url.focus();
  };
  const baseSetupStep3 = P.setupReportForm;
  P.setupReportForm = function () {
    const out = baseSetupStep3.apply(this, arguments);
    try { this.qsStep3Layout(); } catch (e) {}
    return out;
  };
  const baseResetStep3 = P.qsWizardReset;
  P.qsWizardReset = function () {
    const out = baseResetStep3.apply(this, arguments);
    this.qsLinkShow(false);
    return out;
  };
  const baseGoStep3 = P.qsStepGo;
  P.qsStepGo = function (n) {
    const out = baseGoStep3.apply(this, arguments);
    if (Number(n) === 3) this.qsPtsSync();
    return out;
  };
  const basePtsSync3 = P.qsPtsSync;
  P.qsPtsSync = function () {
    const out = basePtsSync3.apply(this, arguments);
    const el = $('reportPuntiInput'); const hint = $('qsPtsHint'); const lbl = $('qsPtsLabel');
    if (!el) return out;
    const v = Number(el.value) || 0;
    if (lbl) lbl.textContent = v > 0 ? 'Bonus' : v < 0 ? 'Malus' : 'Punti';
    const names = (this._selectedReportCharIds || []).map(id => (this.qsFindCharacter(id) || {}).nome).filter(Boolean);
    const who = !names.length ? 'le persone scelte'
      : names.length <= 2 ? names.join(' e ') : `${names[0]}, ${names[1]} e altri ${names.length - 2}`;
    const sel = $('reportEventoSelect');
    const o = sel && sel.value ? sel.options[sel.selectedIndex] : null;
    const fromRule = !!o && v !== 0 && Number(o.getAttribute('data-pts')) === v;
    if (hint) hint.innerHTML = v === 0
      ? 'Scegli i punti con − e + (5 alla volta).'
      : `<b class="${v > 0 ? 'is-pos' : 'is-neg'}">${v > 0 ? '+' : '−'}${Math.abs(v)}</b> a chi ha in squadra ${this.escapeHtml(who)}${fromRule ? ' · <span class="qs-pts-rule">dal regolamento</span>' : ''}`;
    return out;
  };

  // ---------- Segnala, passo 1: prima la regola, racconto che cresce ----------
  // Il passo parte da "Che tipo di fatto è?": scelta la regola, il titolo si scrive da solo
  // (si può cambiare) e i punti si mettono da soli. Poi titolo e racconto. Il riquadro del racconto
  // si allunga mentre scrivi e mostra quanti caratteri restano (massimo 300).
  const DESC_MAX = 300;
  P.qsStep1Layout = function () {
    const inner = document.querySelector('#qsStepBody1 .qs-step-inner');
    if (!inner || inner.dataset.qsLayout) return;
    inner.dataset.qsLayout = '1';
    const catLabel = [...inner.querySelectorAll(':scope > .qs-label')].find(l => /Categoria/.test(l.textContent));
    const seg = inner.querySelector(':scope > .qs-seg');
    const panes = [...inner.querySelectorAll(':scope > .qs-cat-pane')];
    const first = inner.firstElementChild;
    if (catLabel) { catLabel.textContent = 'Che tipo di fatto è?'; catLabel.classList.add('qs-label--flush'); }
    [catLabel, seg, ...panes].forEach(el => { if (el && first) inner.insertBefore(el, first); });
    if (first) first.classList.add('qs-step1-after');
    const hint = $('qsReportRuleHint');
    if (hint && !$('reportEventoSelect').value) hint.textContent = 'Scegliendo una regola, titolo e punti si compilano da soli.';
    const free = inner.querySelector('[data-cat-pane="free"] .qs-field-hint');
    if (free) free.textContent = 'Scrivi tu il tipo di fatto: i punti li scegli al passo 3.';

    const desc = $('reportDescInput');
    if (desc && !$('qsDescCount')) {
      desc.setAttribute('maxlength', String(DESC_MAX));
      desc.classList.add('qs-desc-grow');
      const n = document.createElement('p');
      n.id = 'qsDescCount';
      n.className = 'qs-desc-count';
      n.setAttribute('aria-live', 'polite');
      desc.after(n);
      desc.addEventListener('input', () => this.qsDescSync());
      this.qsDescSync();
    }
    const sel = $('reportEventoSelect');
    if (sel) sel.addEventListener('change', () => this.qsAutoTitle());
    const t = $('reportTitoloInput');
    if (t) t.addEventListener('input', () => { this._qsAutoTitle = null; });
  };
  // Titolo dalla regola: solo se è vuoto o se era già quello messo da una regola (non si cancella il tuo)
  P.qsAutoTitle = function () {
    const sel = $('reportEventoSelect'); const t = $('reportTitoloInput');
    if (!sel || !t || !sel.value) return;
    const cur = (t.value || '').trim();
    if (cur && cur !== this._qsAutoTitle) return;
    const name = QSLogic.stripLeadingEmoji(sel.value).trim();
    t.value = name;
    this._qsAutoTitle = name;
    t.classList.remove('is-autofill'); void t.offsetWidth; t.classList.add('is-autofill');
  };
  P.qsDescSync = function () {
    const d = $('reportDescInput'); const n = $('qsDescCount');
    if (!d) return;
    d.style.height = 'auto';
    d.style.height = `${Math.max(d.scrollHeight + 4, 92)}px`;
    if (n) {
      const len = (d.value || '').length;
      n.textContent = `${len} / ${DESC_MAX}`;
      n.classList.toggle('is-near', len >= DESC_MAX - 30);
    }
  };
  const baseSetupStep1 = P.setupReportForm;
  P.setupReportForm = function () {
    const out = baseSetupStep1.apply(this, arguments);
    try { this.qsStep1Layout(); } catch (e) {}
    return out;
  };
  const baseResetStep1 = P.qsWizardReset;
  P.qsWizardReset = function () {
    const out = baseResetStep1.apply(this, arguments);
    this._qsAutoTitle = null;
    if (this.qsDescSync) this.qsDescSync();
    return out;
  };
  // Quando il modulo arriva già compilato (es. dalla casella dell'Avvento) il riquadro si adatta al testo
  const baseOpenStep1 = P.openModal;
  P.openModal = function (id) {
    const out = baseOpenStep1.apply(this, arguments);
    if (id === 'newReportModal') requestAnimationFrame(() => this.qsDescSync());
    return out;
  };

  // ---------- 13. Segnala più facile e fluido ----------
  // Un passo alla volta (i passi fatti finiscono riassunti nella barra in alto), bottone sempre in basso,
  // errori accanto al campo, bozza che resta se chiudi, passi che scorrono di lato.

  const FLOW_REDUCED = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  P.qsDraftKey = function () {
    const u = (this.currentUser && this.currentUser.username) || 'anon';
    return `qs_report_draft_${u}`;
  };

  // Bottone in basso: "Avanti" nei primi due passi, "Invia al Master" all'ultimo
  P.qsFootSync = function () {
    const form = $('formNewReport');
    if (!form) return;
    const foot = form.querySelector('.qs-sheet-foot');
    if (!foot) return;
    const submit = foot.querySelector('[type="submit"]');
    let next = $('qsFootNext');
    if (!next) {
      next = document.createElement('button');
      next.type = 'button';
      next.id = 'qsFootNext';
      next.className = 'qs-btn qs-btn--primary qs-btn--block qs-foot-next';
      next.addEventListener('click', () => this.qsStepNext(this._qsStep || 1));
      foot.prepend(next);
    }
    const step = this._qsStep || 1;
    const last = step === STEPS;
    next.hidden = last;
    if (submit) submit.hidden = !last;
    if (!last) {
      const n = (this._selectedReportCharIds || []).length;
      const label = step === 1 ? 'Avanti: chi era presente'
        : n ? `Avanti con ${n} ${n === 1 ? 'persona' : 'persone'}` : 'Avanti: prova e punti';
      next.innerHTML = `<span>${label}</span>${this.qsIcon('arrow-right', 'bold')}`;
    }
  };

  // Riassunto dei passi fatti sotto i bottoni della barra
  P.qsStepsBarSums = function () {
    const bar = $('qsStepsBar');
    if (!bar) return;
    const done = this._qsStepDone || new Set();
    const t = (($('reportTitoloInput') || {}).value || '').trim();
    const n = (this._selectedReportCharIds || []).length;
    const sums = { 1: t, 2: n ? `${n} ${n === 1 ? 'persona' : 'persone'}` : '', 3: '' };
    let any = false;
    bar.querySelectorAll('.qs-steps-dot').forEach(b => {
      const k = Number(b.dataset.go);
      let s = b.querySelector('.qs-steps-s');
      if (!s) { s = document.createElement('span'); s.className = 'qs-steps-s'; b.appendChild(s); }
      const txt = done.has(k) && k !== this._qsStep ? sums[k] : '';
      s.textContent = txt;
      if (txt) any = true;
    });
    bar.classList.toggle('has-sums', any);
  };

  const baseRenderFlow = P.qsStepRender;
  P.qsStepRender = function () {
    const form = $('formNewReport');
    if (form) form.classList.add('qs-flow');
    const out = baseRenderFlow.apply(this, arguments);
    this.qsFootSync();
    this.qsStepsBarSums();
    return out;
  };
  const basePickedFlow = P.qsPickedRow;
  P.qsPickedRow = function () {
    const out = basePickedFlow.apply(this, arguments);
    this.qsFootSync();
    if ((this._selectedReportCharIds || []).length) this.qsFieldErr('reportCharPickerMulti', null);
    return out;
  };

  // Errori gentili: il campo si colora, il messaggio compare proprio sotto e lo si porta in vista
  const ERR_TARGET = { qsCharSearch: 'reportCharPickerMulti', reportPuntiInput: 'qsPtsBox' };
  P.qsFieldErr = function (id, msg) {
    const el = $(id);
    if (!el) return;
    const old = el.parentNode && el.parentNode.querySelector(`.qs-inline-err[data-for="${id}"]`);
    if (!msg) {
      el.classList.remove('qs-field-err');
      if (old) old.remove();
      return;
    }
    el.classList.add('qs-field-err');
    const p = old || document.createElement('p');
    p.className = 'qs-inline-err';
    p.dataset.for = id;
    p.setAttribute('role', 'alert');
    p.innerHTML = `${this.qsIcon('warning-circle', 'fill')}<span>${this.escapeHtml(msg)}</span>`;
    if (!old) el.after(p);
  };
  P.qsClearFieldErrs = function () {
    document.querySelectorAll('#formNewReport .qs-field-err').forEach(el => el.classList.remove('qs-field-err'));
    document.querySelectorAll('#formNewReport .qs-inline-err').forEach(el => el.remove());
  };
  const baseNextFlow = P.qsStepNext;
  P.qsStepNext = function (n) {
    const err = this.qsStepValid(n);
    if (!err) { this.qsClearFieldErrs(); return baseNextFlow.apply(this, arguments); }
    const ok = baseNextFlow.apply(this, arguments);
    const box = $(`qsStepErr${n}`); if (box) box.textContent = '';
    const target = ERR_TARGET[err.el] || err.el;
    this.qsFieldErr(target, err.msg.replace(/\.$/, ''));
    const el = $(target);
    if (el) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: FLOW_REDUCED() ? 'auto' : 'smooth' }), 40);
    return ok;
  };
  const basePtsFlow = P.qsPtsSync;
  P.qsPtsSync = function () {
    const out = basePtsFlow.apply(this, arguments);
    if (Number(($('reportPuntiInput') || {}).value) && this.qsFieldErr) this.qsFieldErr('qsPtsBox', null);
    return out;
  };

  // Passi che scorrono: avanti esce a sinistra ed entra da destra, indietro al contrario
  const baseGoFlow = P.qsStepGo;
  P.qsStepGo = function (n) {
    n = Number(n);
    const from = this._qsStep || 1;
    const done = this._qsStepDone || new Set();
    for (let k = 1; k < n; k++) if (!done.has(k)) return;
    const form = $('formNewReport');
    const oldSec = form && form.querySelector(`.qs-step[data-step="${from}"]`);
    const modal = $('newReportModal');
    const visible = modal && modal.classList.contains('active');
    const go = () => {
      baseGoFlow.call(this, n);
      const sec = form && form.querySelector(`.qs-step[data-step="${n}"]`);
      const panel = document.querySelector('#newReportModal .qs-modal-panel');
      // Subito al punto giusto, mentre il passo nuovo è ancora invisibile: niente salti dopo
      if (sec && panel) panel.scrollTop = Math.max(0, sec.offsetTop - qsSheetHeadOff());
      if (sec && n !== from && visible && !FLOW_REDUCED()) {
        sec.classList.remove('qs-in-next', 'qs-in-prev'); void sec.offsetWidth;
        sec.classList.add(n > from ? 'qs-in-next' : 'qs-in-prev');
        setTimeout(() => sec.classList.remove('qs-in-next', 'qs-in-prev'), 260);
      }
    };
    // Lo scossone di un errore passato non deve ripartire quando il passo esce o rientra
    if (form) form.querySelectorAll('.qs-step.is-shake').forEach(x => x.classList.remove('is-shake'));
    if (n === from || !oldSec || !visible || FLOW_REDUCED()) return go();
    oldSec.classList.add(n > from ? 'qs-out-next' : 'qs-out-prev');
    setTimeout(() => { oldSec.classList.remove('qs-out-next', 'qs-out-prev'); go(); }, 130);
  };

  // Bozza: quello che scrivi resta se chiudi; si cancella quando la segnalazione parte o con "Ricomincia"
  P.qsDraftRead = function () {
    const sel = $('reportEventoSelect');
    return {
      titolo: ($('reportTitoloInput') || {}).value || '',
      desc: ($('reportDescInput') || {}).value || '',
      mode: this._qsCatMode || 'rule',
      rule: (sel && sel.value) || '',
      custom: ($('reportCustomCatInput') || {}).value || '',
      ids: [...(this._selectedReportCharIds || [])],
      punti: Number(($('reportPuntiInput') || {}).value) || 0,
      url: ($('reportFotoUrlInput') || {}).value || '',
      step: this._qsStep || 1,
      done: [...(this._qsStepDone || [])]
    };
  };
  P.qsDraftSave = function () {
    try {
      const d = this.qsDraftRead();
      const empty = !d.titolo.trim() && !d.desc.trim() && !d.custom.trim() && !d.url.trim() && !d.ids.length && !d.rule;
      if (empty) localStorage.removeItem(this.qsDraftKey());
      else localStorage.setItem(this.qsDraftKey(), JSON.stringify(d));
    } catch (e) {}
  };
  P.qsDraftClear = function () {
    clearTimeout(this._qsDraftT);
    try { localStorage.removeItem(this.qsDraftKey()); } catch (e) {}
    const n = $('qsDraftNote'); if (n) n.remove();
  };
  P.qsDraftRestore = function () {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.qsDraftKey()) || 'null'); } catch (e) {}
    if (!d) return false;
    this.qsCatMode(d.mode === 'free' ? 'free' : 'rule', true);
    const sel = $('reportEventoSelect');
    if (d.mode !== 'free' && d.rule && sel && [...sel.options].some(o => o.value === d.rule)) {
      sel.value = d.rule;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const set = (id, v) => { const el = $(id); if (el) el.value = v || ''; };
    set('reportCustomCatInput', d.custom);
    set('reportTitoloInput', d.titolo);
    set('reportDescInput', d.desc);
    set('reportPuntiInput', String(Number(d.punti) || 0));
    set('reportFotoUrlInput', d.url);
    this._qsAutoTitle = null;
    this._selectedReportCharIds = toList(d.ids).filter(id => this.qsFindCharacter(id));
    this.renderReportCharPicker();
    if (d.url && this.qsLinkShow) this.qsLinkShow(true);
    this._qsStepDone = new Set(toList(d.done).map(Number).filter(k => k >= 1 && k < STEPS));
    let step = Number(d.step) || 1;
    for (let k = 1; k < step; k++) if (!this._qsStepDone.has(k)) { step = k; break; }
    this._qsStep = Math.min(Math.max(step, 1), STEPS);
    this.qsPtsSync();
    if (this.qsRuleHint) this.qsRuleHint();
    this.qsStepRender(false);
    if (this.qsDescSync) this.qsDescSync();
    const form = $('formNewReport');
    if (form && !$('qsDraftNote')) {
      const note = document.createElement('p');
      note.id = 'qsDraftNote';
      note.className = 'qs-draft-note';
      note.innerHTML = `${this.qsIcon('clock-counter-clockwise', 'bold')}<span>Bozza ripresa</span>`
        + `<button type="button" class="qs-draft-reset" onclick="app.qsDraftRestart()">Ricomincia</button>`;
      form.prepend(note);
    }
    return true;
  };
  // "Ricomincia" cancella testo, persone e foto: prima si chiede conferma
  P.qsDraftRestart = function () {
    if (!this.showConfirmModal) return this.qsDraftRestartNow();
    this.showConfirmModal('Ricominciare da capo?', 'Si cancellano il testo, le persone scelte e la foto di questa segnalazione.', () => this.qsDraftRestartNow());
  };
  P.qsDraftRestartNow = function () {
    this.qsDraftClear();
    this._selectedReportCharIds = [];
    if (this.removeReportPhotoUpload) this.removeReportPhotoUpload();
    this.qsWizardReset();
    this.renderReportCharPicker();
    const t = $('reportTitoloInput'); if (t && !('ontouchstart' in window)) t.focus({ preventScroll: true });
  };
  const baseResetFlow = P.qsWizardReset;
  P.qsWizardReset = function () {
    const out = baseResetFlow.apply(this, arguments);
    const n = $('qsDraftNote'); if (n) n.remove();
    this.qsClearFieldErrs();
    return out;
  };
  // Dalla casella dell'Avvento il modulo arriva già compilato: lì la bozza non si riprende
  const baseProofFlow = P.qsSendAdventProof;
  if (baseProofFlow) P.qsSendAdventProof = function () {
    this._qsNoDraft = true;
    try { return baseProofFlow.apply(this, arguments); } finally { this._qsNoDraft = false; }
  };

  const baseSetupFlow = P.setupReportForm;
  P.setupReportForm = function () {
    const out = baseSetupFlow.apply(this, arguments);
    const form = $('formNewReport');
    if (form) {
      const later = () => { clearTimeout(this._qsDraftT); this._qsDraftT = setTimeout(() => this.qsDraftSave(), 300); };
      form.addEventListener('input', e => {
        if (e.target && e.target.classList.contains('qs-field-err')) this.qsFieldErr(e.target.id, null);
        later();
      });
      form.addEventListener('change', later);
      form.addEventListener('click', later);
      // L'invio riuscito svuota il modulo (form.reset): la bozza non serve più
      form.addEventListener('reset', () => this.qsDraftClear());
    }
    const open = $('btnOpenNewReportModal');
    if (open) open.addEventListener('click', () => {
      const m = $('newReportModal');
      if (!this._qsNoDraft && m && m.classList.contains('active')) this.qsDraftRestore();
    });
    try { this.qsStepRender(false); } catch (e) {}
    return out;
  };

  // ---------- 14. Segnala: Invia fisso, anteprima, punti a pressione ----------

  // "Vedi anteprima" sopra "Invia al Master" all'ultimo passo
  const baseFootPrev = P.qsFootSync;
  P.qsFootSync = function () {
    const out = baseFootPrev.apply(this, arguments);
    const foot = document.querySelector('#formNewReport .qs-sheet-foot');
    if (!foot) return out;
    let pv = $('qsPreviewBtn');
    if (!pv) {
      pv = document.createElement('button');
      pv.type = 'button';
      pv.id = 'qsPreviewBtn';
      pv.className = 'qs-preview-btn';
      pv.innerHTML = `${this.qsIcon('eye', 'bold')}<span>Vedi anteprima</span>`;
      pv.addEventListener('click', () => this.qsPreviewOpen());
      const submit = foot.querySelector('[type="submit"]');
      foot.insertBefore(pv, submit || null);
    }
    pv.hidden = (this._qsStep || 1) !== STEPS;
    return out;
  };

  // La segnalazione come comparirà in Bacheca (stessa scheda, con i dati scritti ora)
  P.qsPreviewReport = function () {
    const sel = $('reportEventoSelect');
    const me = (this.currentUser && this.currentUser.username) || '?';
    const ids = [...(this._selectedReportCharIds || [])];
    const names = ids.map(id => (this.qsFindCharacter(id) || {}).nome).filter(Boolean).join(', ');
    const url = (($('reportFotoUrlInput') || {}).value || '').trim();
    const now = new Date();
    return {
      id: 'qs-anteprima',
      titolo: (($('reportTitoloInput') || {}).value || '').trim() || 'Senza titolo',
      descrizione: (($('reportDescInput') || {}).value || '').trim(),
      personaggioId: ids[0], personaggiIds: ids, personaggioNome: names, personaggiNomi: names,
      categoria: (sel && sel.value) || (($('reportCustomCatInput') || {}).value || '').trim() || 'Evento Straordinario',
      punti: parseInt(($('reportPuntiInput') || {}).value, 10) || 0,
      autore: me,
      data: now.toLocaleDateString('it-IT') + ' ' + now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
      foto: this.reportUploadedPhoto || url || null,
      stato: 'in_attesa', creataAt: Date.now(), upvotes: 1, downvotes: 0, voters: { [me]: 1 }
    };
  };
  P.qsPreviewOpen = function () {
    const modal = $('newReportModal');
    if (!modal) return;
    let card = '';
    try { card = this.qsReportCard(this.qsPreviewReport()); } catch (e) { card = '<p class="qs-help">Anteprima non disponibile.</p>'; }
    let box = $('qsPreview');
    if (!box) {
      box = document.createElement('div');
      box.id = 'qsPreview';
      box.className = 'qs-preview';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-labelledby', 'qsPreviewTitle');
      box.addEventListener('click', e => { if (e.target === box) this.qsPreviewClose(); });
      modal.appendChild(box);
    }
    box.innerHTML = `<div class="qs-preview-sheet">
        <div class="qs-preview-head"><h3 id="qsPreviewTitle">Così apparirà in Bacheca</h3>
          <button type="button" class="qs-icon-btn qs-preview-x" onclick="app.qsPreviewClose()" aria-label="Chiudi l'anteprima">${this.qsIcon('x', 'bold')}</button></div>
        <div class="qs-preview-card" inert>${card}</div>
        <div class="qs-preview-actions">
          <button type="button" class="qs-btn qs-btn--ghost" onclick="app.qsPreviewClose()">${this.qsIcon('pencil-simple', 'bold')}<span>Modifica</span></button>
          <button type="button" class="qs-btn qs-btn--primary" onclick="app.qsPreviewSend()"><span>Invia al Master</span>${this.qsIcon('paper-plane-tilt', 'bold')}</button>
        </div>
      </div>`;
    box.hidden = false;
    requestAnimationFrame(() => box.classList.add('is-open'));
    const x = box.querySelector('.qs-preview-x'); if (x) x.focus({ preventScroll: true });
  };
  P.qsPreviewClose = function () {
    const box = $('qsPreview');
    if (!box || box.hidden) return;
    box.classList.remove('is-open');
    setTimeout(() => { box.hidden = true; }, FLOW_REDUCED() ? 0 : 200);
    const pv = $('qsPreviewBtn'); if (pv && !pv.hidden) pv.focus({ preventScroll: true });
  };
  P.qsPreviewSend = function () {
    this.qsPreviewClose();
    const form = $('formNewReport');
    if (!form) return;
    if (form.requestSubmit) form.requestSubmit(); else form.querySelector('[type="submit"]').click();
  };
  // Esc chiude prima l'anteprima, non tutto il foglio
  document.addEventListener('keydown', e => {
    const box = $('qsPreview');
    if (e.key === 'Escape' && box && !box.hidden) { e.stopImmediatePropagation(); e.preventDefault(); app.qsPreviewClose(); }
  }, true);
  const baseCloseAllPrev = P.closeAllModals;
  P.closeAllModals = function () {
    const box = $('qsPreview'); if (box) { box.classList.remove('is-open'); box.hidden = true; }
    return baseCloseAllPrev.apply(this, arguments);
  };

  // Punti: tenendo premuto + o − il numero va avanti da solo (sempre più veloce)
  P.qsPtsHold = function () {
    const box = $('qsPtsBox');
    if (!box || box.dataset.hold) return;
    box.dataset.hold = '1';
    let timer = null, repeated = false, count = 0;
    const stop = () => { clearTimeout(timer); timer = null; };
    const tick = d => {
      repeated = true; count++;
      this.qsPtsStep(d);
      timer = setTimeout(() => tick(d), count < 6 ? 140 : count < 16 ? 80 : 45);
    };
    box.querySelectorAll('.qs-pts-btn').forEach(btn => {
      const d = /Togli/.test(btn.getAttribute('aria-label') || '') ? -5 : 5;
      btn.addEventListener('pointerdown', e => {
        if (e.button) return;
        repeated = false; count = 0; stop();
        timer = setTimeout(() => tick(d), 420);
      });
      ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(ev => btn.addEventListener(ev, stop));
      btn.addEventListener('contextmenu', e => e.preventDefault());
    });
    // Dopo una pressione lunga il clic finale non aggiunge altri 5
    box.addEventListener('click', e => {
      if (repeated && e.target.closest('.qs-pts-btn')) { e.stopPropagation(); e.preventDefault(); repeated = false; }
    }, true);

    // Scrivere il numero: tocchi il riquadro e il numero si seleziona, così lo riscrivi subito.
    // Sul telefono la tastiera numerica spesso non ha il "−": se eri in malus, il numero scritto resta malus.
    const el = $('reportPuntiInput');
    if (!el) return;
    let neg = false;
    el.addEventListener('focus', () => {
      neg = (Number(el.value) || 0) < 0;
      setTimeout(() => { try { el.select(); } catch (e) {} }, 0);
    });
    el.addEventListener('input', () => {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      const raw = String(el.value || '');
      if (coarse && neg && raw && raw[0] !== '-' && Number(raw) > 0) { el.value = String(-Number(raw)); this.qsPtsSync(); }
    });
    el.addEventListener('change', () => {
      const v = Math.round(Number(el.value) || 0);
      el.value = String(Math.max(-500, Math.min(500, v)));
      this.qsPtsSync(true);
    });
  };
  const baseSetupPrev = P.setupReportForm;
  P.setupReportForm = function () {
    const out = baseSetupPrev.apply(this, arguments);
    try { this.qsPtsHold(); this.qsFootSync(); } catch (e) {}
    return out;
  };

  // ---------- 15. Bacheca: schede senza foto più pulite ----------
  // Senza foto non c'è la testata a puntini: stato e punti stanno in una riga in cima.
  // Sotto, tutto come nelle schede con foto (chi ha segnalato, titolo, persone e regola, racconto, voti).
  const baseCardText = P.qsReportCard;
  P.qsReportCard = function (r) {
    const html = baseCardText.apply(this, arguments);
    if (this.safeImageUrl(r && r.foto)) return html;
    return html.replace('class="qs-vcard qs-vcard--', 'class="qs-vcard qs-vcard--text qs-vcard--');
  };

  // ---------- 16. Bacheca "Tutte": righe pulite, filtri veloci, "Già decise" raccolte ----------

  // Righe: il fumetto dei commenti solo se ce ne sono; nelle decise niente più "1 sì · 0 no"
  const baseRowClean = P.qsReportRow;
  P.qsReportRow = function (r) {
    let html = baseRowClean.apply(this, arguments);
    html = html.replace(/<span class="qs-brow-com is-zero">[\s\S]*?<\/span>/, '');
    if (r && r.stato !== 'in_attesa') html = html.replace(/<span class="qs-brow-votes">[\s\S]*?<\/span>/, '');
    // Nella riga l'etichetta dell'evento è corta: "Casella 3" (il nome completo è nella scheda)
    html = html.replace(/(<span class="qs-chip qs-chip--event[^"]*">\s*<i[^>]*><\/i>)<span>[^<]*?·\s*(Casella \d+)<\/span>/, '$1<span>$2</span>');
    return html;
  };

  P.qsBlistFilterIds = function (r) {
    const ids = toList(r.personaggiIds).length ? toList(r.personaggiIds) : [r.personaggioId];
    return ids.filter(Boolean);
  };
  P.qsBlistFilter = function (f) {
    this._qsBlistFilter = f;
    this._qsDecidedOpen = false;
    if (this.playSound) this.playSound('click');
    this.renderSocialFeed();
  };
  // ---------- 18. PC: "Segnala" in cima alla barra laterale, staccato dalle pagine ----------
  // Sul PC il + Segnala è un'azione, non una pagina: va in cima alla colonna, sopra una linea,
  // e le quattro pagine restano insieme sotto. Si sposta proprio il bottone (non solo l'aspetto),
  // così anche con il tasto Tab l'ordine è quello che si vede. Sotto i 900px torna al centro della barra.
  (function () {
    const mq = window.matchMedia ? window.matchMedia('(min-width: 900px)') : null;
    if (!mq) return;
    const place = () => {
      const nav = document.querySelector('.qs-nav');
      const plus = nav && nav.querySelector('.qs-nav-plus');
      if (!plus) return;
      // Richiesta della Master: anche sul PC il + sta al centro, come sul telefono (Home, Classifica, +, Bacheca, Evento)
      const items = nav.querySelectorAll('.qs-nav-item:not(.qs-nav-plus)');
      const after = items[1];
      if (after && after.nextElementSibling !== plus) after.after(plus);
    };
    const start = () => {
      place();
      if (mq.addEventListener) mq.addEventListener('change', place); else if (mq.addListener) mq.addListener(place);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  })();

  // ---------- 19. Telefono: il + Segnala si fa piccolo quando qualcosa gli sta sopra ----------
  // I bottoni "SÌ, VERO! / NO, FAKE", l'avviso giallo, la tua barra in Classifica e la barra del mercato
  // stanno subito sopra la barra in basso e coprivano il + rosso (che sporge di 22px). Quando uno di questi
  // tocca la zona del +, il + rientra nella barra più piccolo; appena se ne va torna com'era.
  (function () {
    const root = document.documentElement;
    const SEL = '.qs-vote-btns, .qs-push, .qs-toasts .qs-toast, .qs-board-mebar, .qs-dock, .qs-climb-sum:not(.is-out) .qs-climb-sum-card';   // anche gli avvisi bianchi
    let raf = 0;
    const visible = (el) => {
      if (!el.getClientRects().length) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.opacity !== '0';
    };
    const check = () => {
      raf = 0;
      let tuck = false;
      const nav = document.querySelector('.qs-nav');
      const plus = nav && nav.querySelector('.qs-nav-plus');
      if (plus && window.innerWidth < 900 && nav.getClientRects().length) {
        const n = nav.getBoundingClientRect(), p = plus.getBoundingClientRect();
        const zone = { top: n.top - 30, bottom: n.top + 2, left: p.left - 6, right: p.right + 6 };   // dove sporge il +
        tuck = Array.prototype.some.call(document.querySelectorAll(SEL), (el) => {
          if (!visible(el)) return false;
          const r = el.getBoundingClientRect();
          return r.bottom > zone.top && r.top < zone.bottom && r.right > zone.left && r.left < zone.right;
        });
      }
      if (root.classList.contains('qs-plus-tuck') !== tuck) root.classList.toggle('qs-plus-tuck', tuck);
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(check); };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    document.addEventListener('click', () => setTimeout(ask, 60), true);
    // avvisi che compaiono e spariscono da soli: si misura solo se c'è un avviso (o se il + è già abbassato),
    // altrimenti il controllo costa quasi nulla (niente misure della pagina)
    // Si ricontrolla ogni 300 ms solo se in pagina c'è qualcosa che può coprire il + (tasti del voto, barra
    // "il tuo posto", avvisi, scheda del podio...) o se il + è già abbassato; altrimenti non si misura niente.
    setInterval(() => {
      if (document.hidden || window.innerWidth >= 900) return;
      if (root.classList.contains('qs-plus-tuck') || document.querySelector(SEL)) ask();
    }, 300);
    // Cambio pagina: la pagina nuova entra con un'animazione, quindi si ricontrolla più volte mentre arriva
    const burst = () => [0, 120, 300, 550, 850].forEach(ms => setTimeout(ask, ms));
    const baseTabTuck = P.switchTab;
    P.switchTab = function () { const r = baseTabTuck.apply(this, arguments); burst(); return r; };
    window.addEventListener('scrollend', ask, { passive: true });
  })();

  // ---------- 20. La sala commenta a tutto schermo: la barra per scrivere resta sopra la tastiera ----------
  // La barra per scrivere è fissa in basso come la barra di navigazione: con la tastiera aperta il foglio
  // si stringe allo spazio visibile e la barra si appoggia subito sopra la tastiera.
  (function () {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const sync = () => {
      const full = document.querySelector('#tab-social.active .qs-chat.is-full .qs-chat-form');
      const kbH = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const on = !!full && (kbH > 120 || vv.height < window.innerHeight - 120);
      root.classList.toggle('qs-chat-kb', on);
      if (on) {
        root.style.setProperty('--qs-chat-vvh', `${Math.round(vv.height)}px`);
        root.style.setProperty('--qs-chat-vvt', `${Math.round(vv.offsetTop)}px`);
      }
    };
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    document.addEventListener('focusin', () => setTimeout(sync, 50));
    document.addEventListener('focusout', () => setTimeout(sync, 250));
  })();

  // ---------- 21. La sala commenta: entrata animata ----------
  // Quando il foglio dei commenti si apre (html.qs-chat-lock compare) mettiamo qs-chat-opening per un attimo:
  // l'animazione parte solo all'apertura, non a ogni aggiornamento.
  (function () {
    const root = document.documentElement;
    let was = root.classList.contains('qs-chat-lock');
    let t = 0;
    const pulse = (cls, ms) => {
      root.classList.remove('qs-chat-opening');
      void root.offsetWidth;
      root.classList.add(cls);
      clearTimeout(t);
      t = setTimeout(() => root.classList.remove(cls), ms);
    };
    new MutationObserver(() => {
      const now = root.classList.contains('qs-chat-lock');
      if (now === was) return;
      was = now;
      if (now) pulse('qs-chat-opening', 450);
    }).observe(root, { attributes: true, attributeFilter: ['class'] });
  })();

  // ---------- 23. Tema: si sceglie dentro le impostazioni, senza uscire dal menu ----------
  // La riga "Tema" apriva una finestra a parte e, scelto il tema, chiudeva tutto. Ora nella riga ci sono
  // due tasti (Classico / Notturno) con il loro colore: si tocca e il sito cambia subito, il menu resta aperto.
  (function () {
    const T = window.FantaTheme;
    if (!T || !Array.isArray(T.THEMES)) return;
    const SHORT = { quizshow: 'Classico', 'quizshow-notturno': 'Notturno' };
    // Il nuovo tema si allarga come un cerchio partendo dal tasto toccato (mezzo secondo).
    // Con View Transitions si vede il sito vero che cambia; senza, un disco del colore del nuovo tema.
    const themeReveal = async (btn, change) => {
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce || !btn) return change();
      // Prima si salva sul profilo (può servire la rete): l'animazione parte solo quando il cambio è sicuro,
      // così lo schermo non resta fermo ad aspettare. Se il salvataggio non riesce, avviso come prima e niente cambio.
      const app = window.app;
      if (app && app.currentUser && app.saveUserProfile) {
        let ok = false;
        try { ok = (await app.saveUserProfile({ theme: btn.dataset.theme })) !== false; } catch (e) { ok = false; }
        if (!ok) { if (app.showToast) app.showToast('Tema non salvato: controlla la connessione e riprova.', 'danger'); return; }
      }
      const r = btn.getBoundingClientRect();
      const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
      const rad = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
      const html = document.documentElement;
      html.style.setProperty('--qs-vt-x', x + 'px');
      html.style.setProperty('--qs-vt-y', y + 'px');
      html.style.setProperty('--qs-vt-r', rad + 'px');
      if (document.startViewTransition) {
        html.classList.add('qs-vt-theme');
        try {
          const vt = document.startViewTransition(() => change());
          await vt.updateCallbackDone.catch(() => {});
          vt.finished.finally(() => html.classList.remove('qs-vt-theme'));
        } catch (e) { html.classList.remove('qs-vt-theme'); await change(); }
        return;
      }
      const night = btn.dataset.theme === 'quizshow-notturno';
      const disc = document.createElement('div');
      disc.className = 'qs-theme-disc';
      disc.style.background = night ? '#15122a' : '#f3ecdf';
      document.body.appendChild(disc);
      await new Promise(res => setTimeout(res, 480));
      try { await change(); } finally {
        disc.classList.add('is-out');
        setTimeout(() => disc.remove(), 320);
      }
    };
    const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const sync = row => {
      const on = T.get();
      row.querySelectorAll('.qs-theme-opt').forEach(b => {
        const is = b.dataset.theme === on;
        b.classList.toggle('is-on', is);
        b.setAttribute('aria-checked', String(is));
      });
    };
    const build = () => {
      const old = document.querySelector('#appDrawer button.qs-list-row[onclick*="openPicker"]');
      if (!old) { const r = document.querySelector('#appDrawer .qs-theme-row'); if (r) sync(r); return; }
      const row = document.createElement('div');
      row.className = 'qs-list-row qs-theme-row';
      row.innerHTML = `<span class="qs-row-icon"><i class="ph-bold ph-palette" aria-hidden="true"></i></span>
        <span class="qs-row-label" id="qsThemeLbl">Tema</span>
        <span class="qs-theme-seg" role="radiogroup" aria-labelledby="qsThemeLbl">${T.THEMES.map(t => `
          <button type="button" class="qs-theme-opt" role="radio" data-theme="${esc(t.id)}" title="${esc(t.nome)}">
            <span class="qs-theme-dot qs-theme-dot--${/notturno/.test(t.id) ? 'night' : 'day'}" aria-hidden="true"><i class="ph-fill ph-${/notturno/.test(t.id) ? 'moon-stars' : 'sun'}"></i></span>
            <span>${esc(SHORT[t.id] || t.nome)}</span>
          </button>`).join('')}</span>`;
      old.replaceWith(row);
      row.addEventListener('click', async e => {
        const b = e.target.closest('.qs-theme-opt');
        if (!b || b.classList.contains('is-on') || row.classList.contains('is-busy')) return;
        const app = window.app;
        const close = app && app.closeAllModals;
        row.classList.add('is-busy');
        if (app) app.closeAllModals = function () {};      // il tema cambia, ma il menu resta aperto
        try { await themeReveal(b, () => T.set(b.dataset.theme)); }
        finally { if (app) app.closeAllModals = close; row.classList.remove('is-busy'); sync(row); }
      });
      sync(row);
    };
    build();
    document.addEventListener('DOMContentLoaded', build);
    const baseOpen = P.openDrawer;
    P.openDrawer = function () { const r = baseOpen.apply(this, arguments); build(); return r; };
  })();

  // ---------- 24. Home più ordinata: ogni parte ha il suo titolo con icona, barra verso il prossimo posto ----------
  // Titoli: stessa forma per tutte le parti (icona tonda + nome), così si capisce dove finisce una e inizia l'altra.
  const HOME_ICONS = { "Cos'è successo": 'newspaper', 'Evento': 'confetti', 'Dal Master': 'megaphone',
    'La tua squadra': 'users-three', 'Classifica': 'trophy' };
  const baseHomeHead = P.qsHomeHead;
  P.qsHomeHead = function (title) {
    const html = baseHomeHead.apply(this, arguments);
    const ic = HOME_ICONS[title];
    return ic ? html.replace('<h3>', `<h3><span class="qs-home-h-ic" aria-hidden="true">${this.qsIcon(ic, 'fill')}</span>`) : html;
  };
  // L'evento in corso aveva solo il riquadro: ora ha anche il suo titolo, come le altre parti
  const baseEventCard = P.qsHomeEventCard;
  P.qsHomeEventCard = function () {
    const html = baseEventCard.apply(this, arguments);
    return html ? this.qsHomeHead('Evento') + html : html;
  };
  // "La tua posizione", versione semplice (telefono e PC).
  // Sopra: la scritta, il posto grande e i punti, centrati. Sotto: la casella delle novità.
  // La prima riga dice sempre quanto manca ("24 pt per superare Masi"); le altre dicono cosa è cambiato
  // dall'ultima visita ("Sei salito di 3 posti", "+15 punti"). Sul telefono la casella si apre col tocco;
  // sul PC sta a destra, sempre aperta, con il tasto "Vedi la classifica".
  // Dal 1° al 5° posto il riquadro prende il colore della Classifica e una scritta sua.
  const RANK_KICK = { 1: 'Sei in testa!', 2: "Medaglia d'argento", 3: 'Sei sul podio', 4: 'A un passo dal podio', 5: 'Nella top 5' };
  const RANK_IC = { 1: 'crown-simple', 2: 'medal', 3: 'medal', 4: 'star', 5: 'star' };
  let qsNewsId = 0;
  P.qsHomeStage = function (me, standings, delta, attrs = '') {
    if (!me) return '';
    const d = delta || { pointsDelta: 0, rankDelta: 0 };
    const r = me.rank;
    const top = r >= 1 && r <= 5;
    const kick = top ? `${this.qsIcon(RANK_IC[r], 'fill')} ${RANK_KICK[r]}` : 'La tua posizione';
    const lead = !standings.some(x => x.points > me.points);

    const items = [], slides = [];
    if (d.rankDelta) {
      const n = Math.abs(d.rankDelta), up = d.rankDelta > 0;
      items.push(`<li class="${up ? 'is-up' : 'is-down'}">${this.qsIcon(up ? 'arrow-fat-up' : 'arrow-fat-down', 'fill')}<span>Sei ${up ? 'salito' : 'sceso'} di <b>${n} ${n === 1 ? 'posto' : 'posti'}</b></span></li>`);
      slides.push(`<span class="qs-tick-slide ${up ? 'is-up' : 'is-down'}">${this.qsIcon(up ? 'arrow-fat-up' : 'arrow-fat-down', 'fill')}<span>Sei ${up ? 'salito' : 'sceso'} di <b>${n} ${n === 1 ? 'posto' : 'posti'}</b></span></span>`);
    }
    if (d.pointsDelta) {
      const up = d.pointsDelta > 0;
      items.push(`<li class="${up ? 'is-up' : 'is-down'}">${this.qsIcon(up ? 'plus-circle' : 'minus-circle', 'fill')}<span><b>${up ? '+' : '−'}${qsNumUx(Math.abs(d.pointsDelta))} punti</b> dall'ultima visita</span></li>`);
      slides.push(`<span class="qs-tick-slide ${up ? 'is-up' : 'is-down'}">${this.qsIcon(up ? 'plus-circle' : 'minus-circle', 'fill')}<span><b>${up ? '+' : '−'}${qsNumUx(Math.abs(d.pointsDelta))} punti</b> dall'ultima visita</span></span>`);
    }
    const id = `qsNews${++qsNewsId}`;
    const gapIc = `<span class="qs-home-news-ic" aria-hidden="true">${this.qsIcon(lead ? 'crown-simple' : 'flag-checkered', 'fill')}</span>`;
    const gap = `<span class="qs-gap">${this.qsGapLine(me, standings)}</span>`;
    // Riga 1: quanto manca (sempre intera). Riga 2: "2 novità dall'ultima visita" che apre la casella.
    const gapRow = `<div class="qs-home-news-gap">${gapIc}${gap}</div>`;
    const n = items.length;
    // Novità già viste: la "firma" è da dove partivi (ultima visita) e dove sei ora. Quando apri la casella la firma
    // viene salvata; alla prossima Home, se è la stessa, sul telefono resta solo la riga "24 pt per superare Masi".
    const base = this.getVisitBaseline ? this.getVisitBaseline() : null;
    const sig = `${this.currentUser ? this.currentUser.username : ''}|${base ? base.points + ':' + base.rank : '-'}|${me.points}:${r}`;
    let seen = false;
    try { seen = n > 0 && localStorage.getItem('qs_news_seen') === sig; } catch (e) { seen = false; }
    const simple = !n || seen;
    const head = n
      ? `<button type="button" class="qs-home-news-head" aria-expanded="false" aria-controls="${id}"
           onclick="const o=this.closest('.qs-home-news').classList.toggle('is-open');this.setAttribute('aria-expanded',o);try{localStorage.setItem('qs_news_seen',this.dataset.sig)}catch(e){}" data-sig="${this.escapeHtml(sig)}">
           <span class="qs-home-news-count">${n}</span><span>${n === 1 ? 'Novità' : 'Novità'} dall'ultima visita</span>${this.qsIcon('caret-down')}
         </button>`
      : `<div class="qs-home-news-head is-none"><span>Nessuna novità dall'ultima visita</span></div>`;
    // Telefono: al posto della riga con la freccia, le novità scorrono da sole una alla volta (quanto manca → salito di
    // 3 posti → +15 punti) con i pallini sotto; un tocco apre l'elenco completo e ferma lo scorrimento.
    const tick = n && !simple
      ? `<button type="button" class="qs-home-news-tick" aria-expanded="false" aria-controls="${id}" data-sig="${this.escapeHtml(sig)}"
           aria-label="${n} ${n === 1 ? 'novità' : 'novità'} dall'ultima visita: tocca per vederle tutte" onclick="app.qsNewsToggle(this)">
           <span class="qs-tick-track" aria-hidden="true"><span class="qs-tick-slide is-gap is-on">${gapIc}${gap}</span>${slides.join('')}</span>
           <span class="qs-tick-foot" aria-hidden="true"><span class="qs-tick-dots">${'<i></i>'.repeat(n + 1).replace('<i>', '<i class="is-on">')}</span></span>
         </button>`
      : '';
    const body = `<div class="qs-home-news-body" id="${id}"><div><small>Dall'ultima visita</small>${n ? `<ul>${items.join('')}</ul>` : `<p class="qs-home-news-none">Nessuna novità dall'ultima visita</p>`}</div></div>`;
    return `
      <section class="qs-stage qs-home-stage qs-home-stage--v2${top ? ` qs-home-stage--r${r}` : ''}" aria-label="La tua posizione"${attrs}>
        <div class="qs-home-me">
          <small class="qs-stage-kicker">${kick}</small>
          <div class="qs-stage-big qs-home-rank">${r}<span class="qs-home-rank-deg">°</span></div>
          <div class="qs-home-pts">${qsNumUx(me.points)} punti</div>
        </div>
        <span class="qs-home-split" aria-hidden="true"></span>
        <div class="qs-home-news${n ? ' has-news' : ''}${simple ? ' is-simple' : ''}${tick ? ' has-tick' : ''}">${gapRow}${head}${tick}${body}</div>
        <button type="button" class="qs-home-stage-go" onclick="app.switchTab('classifica')">Vedi la classifica${this.qsIcon('arrow-right')}</button>
      </section>`;
  };

  // Apre/chiude l'elenco completo delle novità (telefono) e le segna come viste
  P.qsNewsToggle = function (btn) {
    const box = btn.closest('.qs-home-news');
    const open = box.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
    const hint = btn.querySelector('.qs-tick-hint');
    if (hint) hint.textContent = open ? 'Tocca per chiudere' : 'Tocca per vedere tutto';
    if (open) tickTo(btn, 0);
    try { localStorage.setItem('qs_news_seen', btn.dataset.sig); } catch (e) {}
  };
  // Scorrimento automatico: ogni 3,2 secondi la novità dopo (solo se la casella si vede, è chiusa e
  // il telefono non chiede meno movimento)
  function tickTo(btn, i) {
    const sl = btn.querySelectorAll('.qs-tick-slide'), dots = btn.querySelectorAll('.qs-tick-dots i');
    const cur = [...sl].findIndex(x => x.classList.contains('is-on'));
    if (cur === i) return;
    sl.forEach((x, k) => { x.classList.toggle('is-on', k === i); x.classList.toggle('is-out', k === cur); });
    dots.forEach((x, k) => x.classList.toggle('is-on', k === i));
  }
  const calmTick = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  // ogni 5,5 s; se l'hai appena toccata (o ci passi sopra col mouse) aspetta 8 s prima di cambiare
  let tickHold = 0;
  ['pointerdown', 'pointerover', 'focusin'].forEach(ev => document.addEventListener(ev, e => {
    if (e.target.closest && e.target.closest('.qs-home-news-tick')) tickHold = Date.now() + 8000;
  }, { passive: true }));
  setInterval(() => {
    if (document.hidden || calmTick.matches || Date.now() < tickHold) return;
    document.querySelectorAll('.qs-home-news-tick').forEach(btn => {
      if (!btn.offsetParent || btn.closest('.qs-home-news').classList.contains('is-open')) return;
      const sl = btn.querySelectorAll('.qs-tick-slide');
      const cur = [...sl].findIndex(x => x.classList.contains('is-on'));
      tickTo(btn, (cur + 1) % sl.length);
    });
  }, 5500);

  // ---------- 26. PC: il menu si apre dal tasto del profilo ----------
  // Il pannello nasce dalla pillola "Kiril · Profilo e menu" e si allarga in modo uniforme fino alla sua misura:
  // una cornice con lo stesso bordo va dalla pillola al pannello, e il pannello si "scopre" insieme a lei.
  // Alla chiusura fa il percorso inverso e rientra nel tasto. Solo da 900px e se il computer non chiede meno movimento.
  // Il pannello parte dall'altezza della pillola (la copre: si capisce che si apre da lì) e la X sta
  // esattamente dove c'era il simbolo ≡ della pillola: per chiudere si clicca nello stesso punto in cui si è aperto.
  const placeMenu = () => {
    const drawer = document.getElementById('appDrawer'), btn = document.getElementById('qsAvatarBtn');
    if (!drawer || !btn) return;
    if (!window.matchMedia('(min-width: 900px)').matches) { ['--qs-menu-top', '--qs-x-top', '--qs-x-right'].forEach(v => drawer.style.removeProperty(v)); return; }
    const b = btn.getBoundingClientRect();
    if (!b.width) return;
    drawer.style.setProperty('--qs-menu-top', `${Math.round(b.top)}px`);
    const dot = btn.querySelector('.qs-avatar-menu-dot');
    const X = 40;
    const right = Math.round(b.right);
    // La X sta dentro la testata del pannello (che non si muove): la si mette col centro sul centro del ≡
    const head = drawer.querySelector('.qs-menu-top');
    if (dot && head) {
      // posizione "a riposo" della testata, dalle misure fisse del pannello (durante l'apertura la testata,
      // che è sticky, si sposta di qualche pixel: misurarla lì darebbe una X fuori posto)
      const r = dot.getBoundingClientRect(), dr = drawer.getBoundingClientRect();
      const dcs = getComputedStyle(drawer), hcs = getComputedStyle(head);
      const hTop = dr.top + parseFloat(dcs.borderTopWidth) + parseFloat(dcs.paddingTop) + parseFloat(hcs.marginTop);
      const hRight = dr.right - parseFloat(dcs.borderRightWidth) - parseFloat(dcs.paddingRight) - parseFloat(hcs.marginRight);
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      drawer.style.setProperty('--qs-x-top', `${Math.round(cy - hTop - X / 2)}px`);
      drawer.style.setProperty('--qs-x-right', `${Math.round(hRight - cx - X / 2)}px`);
    }
  };
  window.addEventListener('resize', () => { const d = document.getElementById('appDrawer'); if (d && d.classList.contains('open')) placeMenu(); });
  const MENU_EASE = 'cubic-bezier(.45,.05,.2,1)'; // parte morbida, cresce regolare, si posa piano
  const menuMorph = (opening) => {
    if (!window.matchMedia('(min-width: 900px)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const drawer = document.getElementById('appDrawer');
    const btn = document.getElementById('qsAvatarBtn');
    if (!drawer || !btn || !drawer.animate) return;
    if (opening) placeMenu();
    const b = btn.getBoundingClientRect(), d = drawer.getBoundingClientRect();
    if (!b.width || !d.width) return;
    const rad = getComputedStyle(drawer).borderTopRightRadius || '22px';
    const pill = `${b.height / 2}px`;
    const fromClip = `inset(0px ${d.right - b.right}px ${d.height - b.height}px ${b.left - d.left}px round ${pill})`;
    const toClip = `inset(-4px -12px -12px -4px round ${rad})`;
    const dy = `translateY(${b.top - d.top}px)`;
    const dur = opening ? 420 : 260;
    const kf = [{ clipPath: fromClip, transform: dy }, { clipPath: toClip, transform: 'none' }];
    if (drawer._qsMorph) drawer._qsMorph.forEach(a => a.cancel());
    const anims = [drawer.animate(opening ? kf : kf.slice().reverse(), { duration: dur, easing: MENU_EASE, fill: opening ? 'none' : 'forwards' })];
    // la cornice: stesso bordo del pannello, va dalla pillola al pannello (o al contrario)
    let frame = document.getElementById('qsMenuFrame');
    if (!frame) { frame = document.createElement('div'); frame.id = 'qsMenuFrame'; frame.className = 'qs-menu-frame'; frame.setAttribute('aria-hidden', 'true'); document.body.appendChild(frame); }
    const box = (r, radius) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius });
    const fk = [box(b, pill), box(d, rad)];
    frame.hidden = false;
    const fa = frame.animate(opening ? fk : fk.reverse(), { duration: dur, easing: MENU_EASE, fill: 'forwards' });
    fa.onfinish = () => { frame.hidden = true; };
    anims.push(fa);
    // il contenuto compare quando il pannello è quasi aperto (e sparisce subito in chiusura)
    [...drawer.children].forEach(c => anims.push(c.animate(
      opening ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }],
      opening ? { duration: 200, delay: 240, easing: 'ease-out', fill: 'backwards' } : { duration: 110, easing: 'ease-in', fill: 'forwards' })));
    drawer._qsMorph = anims;
    if (!opening) anims[0].onfinish = () => { anims.forEach(a => a.cancel()); drawer._qsMorph = null; };
    else anims[0].onfinish = () => { drawer._qsMorph = null; };
  };
  const baseOpenDrawer2 = P.openDrawer;
  P.openDrawer = function () {
    const r = baseOpenDrawer2.apply(this, arguments);
    menuMorph(true);
    // a pannello aperto la testata può spostarsi di qualche pixel: si ricontrolla la X (il contenuto è ancora invisibile)
    requestAnimationFrame(() => requestAnimationFrame(placeMenu));
    return r;
  };
  const baseCloseDrawer2 = P.closeDrawer;
  P.closeDrawer = function () {
    const d = document.getElementById('appDrawer');
    const wasOpen = d && d.classList.contains('open');
    const r = baseCloseDrawer2.apply(this, arguments);
    if (wasOpen) menuMorph(false);
    return r;
  };

  // ===================================================================================================
  // 27. Titoli di sezione uguali in tutto il sito (Personaggi, La tua squadra, schede profilo)
  //     Stessa forma di Home e Bacheca: icona in un tondino giallo + nome, linea tratteggiata sopra.
  //     I titoli sono disegnati da file diversi: invece di riscriverli tutti, appena compaiono nella pagina
  //     ricevono la classe comune e l'icona (una volta sola, segnati con data-qs-sec).
  // ===================================================================================================
  const tierIcon = t => /molto/i.test(t) ? 'crown-simple' : /costos/i.test(t) ? 'star' : /medi/i.test(t) ? 'circle-half' : 'coin';
  const charIcon = t => /squadra/i.test(t) ? 'users-three' : /eventi/i.test(t) ? 'sparkle' : /storico/i.test(t) ? 'clock-counter-clockwise'
    : /segnalaz/i.test(t) ? 'megaphone-simple' : 'star';
  const RANKED = /^\s*([1-5])°\s*posto/;
  function decorate(root) {
    const app = window.app; if (!app || !app.qsIcon) return;
    const ic = (h, name) => {
      const own = h.querySelector(':scope > i');
      const span = document.createElement('span');
      span.className = 'qs-sec-ic'; span.setAttribute('aria-hidden', 'true');
      if (own) { own.replaceWith(span); span.appendChild(own); } else { span.innerHTML = app.qsIcon(name, 'fill'); h.prepend(span); }
      h.classList.add('qs-sec-h'); h.dataset.qsSec = '1';
    };
    root.querySelectorAll('.qs-mk-tier:not([data-qs-sec])').forEach(h => ic(h, tierIcon(h.textContent)));
    root.querySelectorAll('.qs-list-h:not([data-qs-sec])').forEach(h => ic(h, /coll/i.test(h.textContent) ? 'student' : 'chalkboard-teacher'));
    root.querySelectorAll('.qs-modal .qs-char-h:not([data-qs-sec])').forEach(h => {
      if (h.closest('.qs-psheet-head, .qs-pedit-card')) { h.dataset.qsSec = '0'; return; }
      ic(h, charIcon(h.textContent));
    });
    // nella scheda di un allenatore il posto 1°–5° prende il colore della classifica (come la card della Home)
    root.querySelectorAll('.qs-char-chips .qs-chip--yellow:not([data-qs-sec])').forEach(c => {
      c.dataset.qsSec = '1'; const m = c.textContent.match(RANKED); if (m) c.classList.add('qs-chip--rank', `qs-chip--r${m[1]}`);
    });
  }
  let decQueued = false;
  const decObs = new MutationObserver(() => {
    if (decQueued) return; decQueued = true;
    requestAnimationFrame(() => { decQueued = false; decorate(document); });
  });
  const startDec = () => { decorate(document); decObs.observe(document.body, { childList: true, subtree: true }); };
  if (document.body) startDec(); else document.addEventListener('DOMContentLoaded', startDec);

  // ---------- 28. Finestra "Nuova puntata": tolta su richiesta della Master (resta la grafica originale) ----------

  // ---------- 29. Home: nel riquadro "segnalazioni da votare" le foto di chi aspetta il tuo voto ----------
  // Fino a 3 figurine sovrapposte (foto del profilo o emoji) prima dei nomi, come nei gruppi delle chat.
  // Il numero fa un piccolo battito ogni tanto (spento con "riduci movimento", in ux.css).
  const baseVoteCta29 = P.qsHomeVoteCta;
  P.qsHomeVoteCta = function (toVote) {
    const html = baseVoteCta29.apply(this, arguments);
    const authors = [...new Set((toVote || []).map(r => r.autore).filter(Boolean))].slice(0, 3);
    if (!authors.length) return html;
    const faces = `<span class="qs-vote-faces" aria-hidden="true">${authors.map(a => `<span class="qs-vote-face">${this.qsAvatarFace(a)}</span>`).join('')}</span>`;
    return html.replace(/(<\/strong>\s*)<span>([\s\S]*?)<\/span>(\s*<\/span>\s*<span class="qs-vote-cta-go">)/,
      (m, a, txt, b) => `${a}<span class="qs-vote-cta-who">${faces}<span class="qs-vote-cta-names">${txt}</span></span>${b}`);
  };

  // ---------- 30. Home: il riquadro voti porta alla prima da votare; "Hai votato tutto" quando hai finito ----------
  // Toccandolo si apre la Bacheca già su "Da votare", dall'inizio della pagina, con la prima scheda in vista
  // (prima si apriva nella vista scelta l'ultima volta). Al tocco il numero smette di pulsare (ux.css).
  P.qsHomeGoVote = function () {
    this._qsBachecaView = 'voto';
    this._qsBachecaOpen = null;
    this.switchTab('social');
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'auto' }));
  };
  const baseVoteCta30 = P.qsHomeVoteCta;
  P.qsHomeVoteCta = function () {
    return baseVoteCta30.apply(this, arguments).replace(`onclick="app.switchTab('social')"`, `onclick="app.qsHomeGoVote()"`);
  };
  // Niente più da votare ma segnalazioni ancora aperte (le hai votate tutte, aspettano il Master):
  // al posto del riquadro giallo una riga verde calma. Se non c'è niente di aperto la riga non compare.
  P.qsHomeVotedAll = function (username, step) {
    const open = toList(this.getData('fanta_reports')).filter(r => r && r.stato === 'in_attesa' && r.autore !== username);
    if (!open.length) return '';
    const n = open.length;
    return `<section class="qs-home-todo" aria-label="Voti"${step()}>
      <button type="button" class="qs-voted-all" onclick="app.qsBachecaView('tutte');app.switchTab('social')">
        <span class="qs-voted-all-ic" aria-hidden="true">${this.qsIcon('check', 'bold')}</span>
        <span class="qs-voted-all-text"><b>Hai votato tutto</b><span>${n === 1 ? '1 segnalazione aspetta' : `${n} segnalazioni aspettano`} il Master</span></span>
        ${this.qsIcon('arrow-right')}
      </button>
    </section>`;
  };

  // ---------- 31. Accesso e uscita ----------
  // a) Nome o password sbagliati: niente avviso che copre il modulo; i campi si colorano di rosso, fanno uno
  //    scossone e sotto compare la frase. Si controlla prima del modulo originale (stessa regola: nome senza
  //    maiuscole/minuscole, password esatta); se è giusto, il modulo originale fa l'accesso come sempre.
  // b) Occhio nel campo password per vedere cosa si è scritto.
  // c) "Esci" chiede conferma con la finestrella del sito; poi "A presto, Kiril!".
  // d) All'accesso "Ciao Kiril, si va in onda!" invece di "Accesso effettuato come Kiril (Allenatore)".
  const loginSetup = () => {
    const form = document.getElementById('formManualLogin');
    const pwd = document.getElementById('loginPassword');
    if (!form || !pwd || form.dataset.qsLogin) return;
    if (!window.app || !app.qsIcon) { setTimeout(loginSetup, 100); return; }
    form.dataset.qsLogin = '1';
    form.noValidate = true; // i messaggi li scriviamo noi sotto i campi, non il fumetto del browser
    const wrap = document.createElement('div');
    wrap.className = 'qs-pwd';
    pwd.before(wrap); wrap.appendChild(pwd);
    const eye = document.createElement('button');
    eye.type = 'button'; eye.className = 'qs-pwd-eye';
    eye.setAttribute('aria-label', 'Mostra la password'); eye.setAttribute('aria-pressed', 'false');
    eye.innerHTML = app.qsIcon('eye');
    eye.addEventListener('click', () => {
      const show = pwd.type === 'password';
      pwd.type = show ? 'text' : 'password';
      eye.setAttribute('aria-pressed', String(show));
      eye.setAttribute('aria-label', show ? 'Nascondi la password' : 'Mostra la password');
      eye.innerHTML = app.qsIcon(show ? 'eye-slash' : 'eye');
      pwd.focus({ preventScroll: true });
    });
    wrap.appendChild(eye);
    const err = document.createElement('p');
    err.className = 'qs-login-err'; err.id = 'qsLoginErr'; err.setAttribute('role', 'alert');
    wrap.after(err);
    const user = document.getElementById('loginUsername');
    [user, pwd].forEach(i => {
      i.setAttribute('aria-describedby', 'qsLoginErr');
      i.addEventListener('input', () => { err.textContent = ''; [user, pwd].forEach(x => { x.classList.remove('qs-field-err'); x.removeAttribute('aria-invalid'); }); });
    });
    // reset() del modulo dopo l'accesso: la password torna nascosta
    form.addEventListener('reset', () => { pwd.type = 'password'; eye.setAttribute('aria-pressed', 'false'); eye.innerHTML = app.qsIcon('eye'); err.textContent = ''; });
  };
  document.addEventListener('submit', e => {
    if (!e.target || e.target.id !== 'formManualLogin' || !window.app) return;
    const user = document.getElementById('loginUsername');
    const pwd = document.getElementById('loginPassword');
    const err = document.getElementById('qsLoginErr');
    if (!user || !pwd || !err) return;
    const u = user.value.trim(), p = pwd.value.trim();
    const users = app.getData('fanta_users') || (typeof INITIAL_USERS !== 'undefined' ? INITIAL_USERS : []);
    const ok = u && p && users.some(x => x.username.toLowerCase() === u.toLowerCase() && x.password === p);
    if (ok) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const bad = !u ? [user] : !p ? [pwd] : [user, pwd];
    err.textContent = !u ? 'Scrivi il tuo nome utente.' : !p ? 'Scrivi la tua password.' : 'Nome o password non corretti. Riprova, o chiedi al Master Martina.';
    bad.forEach(x => { x.classList.remove('qs-field-err'); void x.offsetWidth; x.classList.add('qs-field-err'); x.setAttribute('aria-invalid', 'true'); });
    (bad[bad.length - 1] === pwd ? pwd : bad[0]).focus({ preventScroll: true });
    if (app.playSound) app.playSound('glitch');
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loginSetup); else setTimeout(loginSetup, 0);

  P.logout = function () {
    const name = this.currentUser ? this.currentUser.username : '';
    this.showConfirmModal(`Vuoi uscire${name ? ', ' + this.escapeHtml(name) : ''}?`,
      'Per rientrare ti serviranno di nuovo nome e password.', () => {
        localStorage.removeItem('fanta_active_user');
        this.currentUser = null;
        this.render();
        this.playSound('click');
        this.showToast(name ? `A presto, ${name}!` : 'Sei uscito.', 'info');
        this.openModal('loginModal');
      });
    const ok = document.getElementById('confirmModalOk'), no = document.getElementById('confirmModalCancel');
    const ic = document.querySelector('#customConfirmModal .qs-confirm-icon');
    if (ic) ic.innerHTML = this.qsIcon('sign-out', 'fill');
    if (no) no.textContent = 'Resta';
    if (ok) { ok.className = 'qs-btn qs-btn--no'; ok.innerHTML = `${this.qsIcon('sign-out')}<span>Esci</span>`; }
    if (no) no.focus({ preventScroll: true });
  };

  const baseToast31 = P.showToast;
  P.showToast = function (message, type) {
    const m = /^Accesso effettuato come (.+?) \((.*)\)$/.exec(String(message || ''));
    if (m) return baseToast31.call(this, /master/i.test(m[2]) ? `Ciao ${m[1]}, la regia è tua!` : `Ciao ${m[1]}, si va in onda!`, 'success');
    return baseToast31.apply(this, arguments);
  };

  // ---------- 32. Tema Notturno: ombre scure, bordi più tenui, icone leggibili sui colori ----------
  // Nel Notturno l'"inchiostro" diventa crema: testi chiari (giusto), ma anche bordi e ombre spostate crema, che
  // sul fondo scuro sembrano un doppio contorno al neon; e le icone nei tondini gialli/verdi diventano crema su
  // giallo, invisibili. Invece di correggere centinaia di regole una per una, qui si leggono i fogli di stile del
  // Quiz Show e per ogni regola che usa l'inchiostro si crea la versione notturna (valida solo con
  // <html data-qs-tema="notturno">):
  //  - ombre con l'inchiostro → quasi nere (--qs-night-shadow);
  //  - bordi con l'inchiostro → crema smorzato (--qs-night-line), ma scuri sui fondi gialli/verdi/rossi, come di giorno;
  //  - testo/icone su fondo giallo, verde o rosso → scuri (--qs-night-on-color), come di giorno.
  (function nightRules() {
    const NIGHT = ':root[data-qs-tema="notturno"]';
    const INK = /var\(--qs-ink\)/g, HAS_INK = /var\(--qs-ink\)/;
    const COLORED = /var\(--qs-(yellow|green|tomato)\)/;
    const BORDERS = ['border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color',
      'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color'];
    const split = sel => {
      const out = []; let depth = 0, cur = '';
      for (const ch of sel) {
        if (ch === '(' || ch === '[') depth++;
        else if (ch === ')' || ch === ']') depth--;
        if (ch === ',' && !depth) { out.push(cur.trim()); cur = ''; } else cur += ch;
      }
      if (cur.trim()) out.push(cur.trim());
      return out;
    };
    // :where() = stessa priorità della regola originale; la regola notturna va subito dopo di lei, così tutto
    // quello che nel foglio viene dopo (es. "bordo: niente" in un caso particolare) continua a valere
    const prefix = sel => split(sel).map(x => {
      if (/^:root\b/.test(x)) return x.replace(/^:root/, ':root:where([data-qs-tema="notturno"])');
      if (/^html\b/.test(x)) return x.replace(/^html/, 'html:where([data-qs-tema="notturno"])');
      return `:where(${NIGHT}) ${x}`;
    }).join(', ');
    const ruleCss = r => {
      const st = r.style;
      if (!st || /data-qs-tema/.test(r.selectorText) || /::?(-webkit-)?(scrollbar|placeholder|selection)/.test(r.selectorText)) return '';
      const bg = (st.getPropertyValue('background') || '') + ' ' + (st.getPropertyValue('background-color') || '') + ' ' + (st.getPropertyValue('background-image') || '');
      const colored = COLORED.test(bg) && !/--qs-cobalt|--qs-paper|--qs-card/.test(bg);
      const decl = [];
      const imp = n => st.getPropertyPriority(n) ? ' !important' : '';
      const sh = st.getPropertyValue('box-shadow');
      if (sh && HAS_INK.test(sh)) decl.push(`box-shadow: ${sh.replace(INK, 'var(--qs-night-shadow)')}${imp('box-shadow')}`);
      BORDERS.forEach(n => {
        const v = st.getPropertyValue(n);
        if (v && HAS_INK.test(v)) decl.push(`${n}: ${v.replace(INK, colored ? 'var(--qs-night-on-color)' : 'var(--qs-night-line)')}${imp(n)}`);
      });
      const col = st.getPropertyValue('color');
      if (colored && (!col || HAS_INK.test(col) || /inherit|currentcolor/i.test(col))) decl.push(`color: var(--qs-night-on-color)${col ? imp('color') : ''}`);
      return decl.length ? `${prefix(r.selectorText)} { ${decl.join('; ')}; }` : '';
    };
    let added = 0;
    const walk = list => {
      for (let k = list.cssRules.length - 1; k >= 0; k--) {
        const r = list.cssRules[k];
        if (r.type === 1) {
          const css = ruleCss(r);
          if (css) { try { list.insertRule(css, k + 1); added++; } catch (e) { /* selettore non valido qui: si salta */ } }
        } else if ((r.type === 4 || r.type === 12) && r.cssRules) walk(r);
      }
    };
    const build = () => {
      if (document.documentElement.dataset.qsNightBuilt) return;
      document.documentElement.dataset.qsNightBuilt = '1';
      // Le regole notturne sono già scritte in ux.css (funziona anche aprendo il file con un doppio clic):
      // qui si adattano solo le regole aggiunte a ux.css dopo la riga ".qs-night-static-end".
      const pre = getComputedStyle(document.documentElement).getPropertyValue('--qs-night-static').trim() === '1';
      for (const sh of document.styleSheets) {
        if (!/quizshow\/(quizshow|ux|christmas)\.css/.test(sh.href || '')) continue;
        try {
          if (!pre) { walk(sh); continue; }
          if (!/quizshow\/ux\.css/.test(sh.href || '')) continue;
          const all = sh.cssRules;
          let end = -1;
          for (let k = all.length - 1; k >= 0; k--) { if (all[k].selectorText === '.qs-night-static-end') { end = k; break; } }
          if (end < 0) continue;
          for (let k = all.length - 1; k > end; k--) {
            const r = all[k];
            if (r.type === 1) { const css = ruleCss(r); if (css) { try { sh.insertRule(css, k + 1); added++; } catch (e) {} } }
            else if ((r.type === 4 || r.type === 12) && r.cssRules) walk(r);
          }
        } catch (e) { /* foglio non leggibile (file aperto con un doppio clic): bastano le regole scritte in ux.css */ }
      }
      window.__qsNightRules = added;
    };
    if (document.readyState === 'complete') build(); else window.addEventListener('load', build);
  })();

  // ---------- 33. Notifiche: si chiudono trascinandole di lato ----------
  // Avvisi (.qs-toast) e scheda "Il Master ha parlato" (.qs-push): col dito (o il mouse) si trascinano a destra
  // o a sinistra; oltre un terzo della larghezza (o con un colpo veloce) volano via, altrimenti tornano a posto.
  // Un tocco su un avviso lo chiude subito. La scheda del Master chiusa così conta come "letta", come con la X.
  (function () {
    const SEL = '.qs-toast, .qs-push';
    let drag = null;
    const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dismiss = (el, dir) => {
      if (!el || el.dataset.qsGone) return;
      el.dataset.qsGone = '1';
      const done = () => {
        if (el.classList.contains('qs-push')) {
          const x = el.querySelector('.qs-push-close');
          if (x) x.click(); else el.remove();
          if (el.isConnected) el.remove();
        } else el.remove();
      };
      if (reduce()) { done(); return; }
      el.style.transition = 'transform .22s ease-out, opacity .22s ease-out';
      el.style.transform = `translateX(${dir * 110}%) rotate(${dir * 4}deg)`;
      el.style.opacity = '0';
      setTimeout(done, 220);
    };
    document.addEventListener('pointerdown', (e) => {
      const el = e.target.closest(SEL);
      if (!el || el.dataset.qsGone || e.button > 0) return;
      if (e.target.closest('.qs-push-close')) return;          // la X fa già il suo lavoro
      drag = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: Date.now(), dx: 0, moved: false };
    }, true);
    document.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved) {
        if (Math.abs(dx) < 8) return;
        if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }   // scorrimento in su/giù: lascia stare
        drag.moved = true;
        drag.el.classList.add('is-dragging');
        drag.el.style.animation = 'none';
        try { drag.el.setPointerCapture(e.pointerId); } catch (err) {}
      }
      drag.dx = dx;
      const w = drag.el.offsetWidth || 300;
      drag.el.style.transition = 'none';
      drag.el.style.transform = `translateX(${dx}px) rotate(${dx / w * 6}deg)`;
      drag.el.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / w));
    }, true);
    const end = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag; drag = null;
      d.el.classList.remove('is-dragging');
      if (!d.moved) {
        // un tocco su un avviso lo chiude; sulla scheda del Master il tocco la apre (come prima)
        if (d.el.classList.contains('qs-toast') && e && e.type === 'pointerup') dismiss(d.el, 1);
        return;
      }
      const w = d.el.offsetWidth || 300, fast = Math.abs(d.dx) / Math.max(1, Date.now() - d.t0) > 0.6;
      if (Math.abs(d.dx) > w / 3 || (fast && Math.abs(d.dx) > 40)) { dismiss(d.el, d.dx > 0 ? 1 : -1); }
      else {
        d.el.style.transition = 'transform .25s cubic-bezier(.34,1.4,.64,1), opacity .2s ease';
        d.el.style.transform = ''; d.el.style.opacity = '';
      }
      // dopo un trascinamento il clic che segue non deve aprire la scheda del Master
      const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', stop, true), 50);
    };
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', end, true);
  })();

  // ---------- 34. Home: si capisce che parla Martina ----------
  // Sopra la frase c'è il nome di chi parla ("Martina · la Master"), come nelle chat.
  // Quando apri la Home, per un attimo compaiono i tre puntini e poi la frase, come se Martina stesse scrivendo.
  // (Non più di una volta ogni 20 secondi, così gli aggiornamenti della pagina non la fanno "riscrivere".)
  const baseHost = P.qsHomeHost;
  P.qsHomeHost = function (line, situation, attrs) {
    const html = baseHost.apply(this, arguments);
    const users = this.getData('fanta_users') || (typeof INITIAL_USERS !== 'undefined' ? INITIAL_USERS : []);
    const master = (users || []).find(u => u && u.role === 'master');
    const who = master ? master.username : 'Il Master';
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const now = Date.now();
    const typing = !reduce && now - (this._qsHostTypedAt || 0) > 20000;
    if (typing) this._qsHostTypedAt = now;
    return html
      .replace('class="qs-host"', `class="qs-host${typing ? ' qs-host--typing' : ''}"`)
      .replace(/(<p class="qs-bubble qs-host-bubble">)(<span class="qs-visually-hidden">[^<]*<\/span>)([\s\S]*?)(<\/p>)/,
        (m, open, sr, text, close) => `${open}<span class="qs-host-name" aria-hidden="true">${this.escapeHtml(who)}<small> · la Master</small>`
          + `<span class="qs-host-dots"><i></i><i></i><i></i></span></span>${sr}<span class="qs-host-line">${text}</span>${close}`);
  };

  // ---------- 35. Impostazioni: lo stato sta a destra, il nome resta corto ----------
  // "Notifiche bloccate (guida)" sembrava un errore: ora la riga si chiama "Notifiche" e a destra c'è lo stato
  // ("Attive", "Bloccate ›", "Attiva ›", "Guida ›"). Suoni e Neve: il nome resta fisso, l'interruttore dice se sono accesi.
  const NOTIF_STATE = { on: 'Attive', off: 'Bloccate', ask: 'Attiva', guide: 'Guida' };
  const baseNotifBtn = P.updateNotificationButtonState;
  if (baseNotifBtn) P.updateNotificationButtonState = function () {
    const r = baseNotifBtn.apply(this, arguments);
    const btn = document.getElementById('drawerNotifBtn');
    const label = document.getElementById('drawerNotifLabel');
    if (btn && label) {
      const st = btn.dataset.state;
      const full = label.textContent;
      label.textContent = 'Notifiche';
      let tag = btn.querySelector('.qs-row-state');
      if (!tag) { tag = document.createElement('span'); tag.className = 'qs-row-state'; btn.appendChild(tag); }
      tag.innerHTML = `${NOTIF_STATE[st] || ''}${st === 'on' ? '' : this.qsIcon('caret-right')}`;
      btn.setAttribute('aria-label', full.replace(/\s*\(guida\)/, ', apri la guida'));
    }
    return r;
  };
  const shortRow = (base, id, name) => function () {
    const r = base.apply(this, arguments);
    const btn = document.getElementById(id);
    const lbl = btn && btn.querySelector('.qs-row-label');
    if (lbl) { btn.setAttribute('aria-label', lbl.textContent); lbl.textContent = name; }
    return r;
  };
  if (P.qsRenderSoundItem) P.qsRenderSoundItem = shortRow(P.qsRenderSoundItem, 'soundToggleBtn', 'Suoni');
  if (P.qsRenderSnowItem) P.qsRenderSnowItem = shortRow(P.qsRenderSnowItem, 'snowToggleBtn', 'Neve');
  const refreshSettings = () => {
    const a = window.app;
    if (!a) return;
    try { a.updateNotificationButtonState && a.updateNotificationButtonState(); } catch (e) {}
    try { a.qsRenderSoundItem && a.qsRenderSoundItem(); } catch (e) {}
    try { a.qsRenderSnowItem && a.qsRenderSnowItem(); } catch (e) {}
  };
  refreshSettings();
  document.addEventListener('DOMContentLoaded', refreshSettings);
  window.addEventListener('load', refreshSettings);

  // ---------- 36. Parola d'ordine: l'errore si legge sotto il campo ----------
  // Prima una parola sbagliata mostrava solo un avviso in basso, sopra il pulsante. Ora il campo si scuote,
  // diventa rosso e sotto compare la frase (come nell'accesso). Campo vuoto: si chiede di scriverla.
  // Scrivendo di nuovo, l'errore sparisce.
  (function gateErr() {
    const setup = () => {
      const input = document.getElementById('gatekeeperPassword');
      const group = input && input.closest('.qs-input-group');
      if (!group || document.getElementById('qsGateErr')) return;
      const err = document.createElement('p');
      err.id = 'qsGateErr'; err.className = 'qs-login-err qs-gate-err'; err.setAttribute('role', 'alert');
      group.after(err);
      input.setAttribute('aria-describedby', 'qsGateErr');
      input.addEventListener('input', () => {
        err.textContent = ''; group.classList.remove('qs-field-err'); input.removeAttribute('aria-invalid');
      });
    };
    const baseToast36 = P.showToast;
    P.showToast = function (message, type) {
      const gate = document.getElementById('gatekeeperOverlay');
      const err = document.getElementById('qsGateErr');
      const input = document.getElementById('gatekeeperPassword');
      if (err && input && gate && !gate.classList.contains('hidden') && /Parola d'ordine errata/i.test(String(message || ''))) {
        const group = input.closest('.qs-input-group');
        err.textContent = input.value.trim() ? 'Non è quella giusta: attento a maiuscole e simboli.' : 'Scrivi la parola d\'ordine per entrare.';
        group.classList.remove('qs-field-err'); void group.offsetWidth; group.classList.add('qs-field-err');
        input.setAttribute('aria-invalid', 'true');
        return;
      }
      return baseToast36.apply(this, arguments);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
  })();

  // ---------- 37. Animazioni: cambio pagina a gradini ----------
  // Tra Home, Classifica, Bacheca ed Evento la pagina non cambia più di colpo: le sue parti (titolo, riquadri,
  // liste) entrano dal lato del tasto toccato una dopo l'altra, velocissime (35 ms l'una, al massimo 7 gradini).
  // Il cambio avviene subito come prima: si anima solo l'entrata. Testata, barra in basso e le barre fisse
  // (es. "Tu" in Classifica) restano ferme. Con "riduci movimento" nessuna animazione.
  (function tabSteps() {
    const ORDER = ['home', 'classifica', 'social', 'evento'];
    const parts = sec => {
      const out = [];
      const add = (el, depth) => {
        if (!(el instanceof HTMLElement) || el.offsetParent === null) return;
        if (getComputedStyle(el).position === 'fixed') return;
        // i contenitori alti (es. .qs-board, .qs-home, .qs-bacheca) si aprono: contano le loro parti
        const kids = [...el.children].filter(k => k.offsetParent !== null);
        if (depth < 2 && kids.length >= 2 && kids.length <= 8 && el.offsetHeight > innerHeight * 0.5) { kids.forEach(k => add(k, depth + 1)); return; }
        out.push(el);
      };
      [...sec.children].forEach(k => add(k, 0));
      return out;
    };
    const base = P.switchTab;
    P.switchTab = function (tabName) {
      const from = this.currentTab;
      const r = base.apply(this, arguments);
      const to = this.currentTab;
      if (!from || !to || from === to || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return r;
      const sec = document.getElementById('tab-' + to);
      if (!sec) return r;
      const a = ORDER.indexOf(from), b = ORDER.indexOf(to);
      sec.style.setProperty('--qs-tab-dir', (a < 0 || b < 0) ? 1 : (b > a ? 1 : -1));
      sec.querySelectorAll('.qs-tab-part').forEach(el => el.classList.remove('qs-tab-part'));
      sec.classList.remove('qs-tab-enter'); void sec.offsetWidth;
      parts(sec).forEach((el, k) => { el.style.setProperty('--qs-part', Math.min(k, 7)); el.classList.add('qs-tab-part'); });
      sec.classList.add('qs-tab-enter');
      clearTimeout(sec._qsTabT);
      sec._qsTabT = setTimeout(() => {
        sec.classList.remove('qs-tab-enter');
        sec.querySelectorAll('.qs-tab-part').forEach(el => el.classList.remove('qs-tab-part'));
      }, 700);
      return r;
    };
  })();

  // ---------- 38. Animazioni: i numeri contano ----------
  // In Home la posizione e i punti, in Classifica i punti del podio e della lista: la prima volta che si vedono
  // salgono in un attimo fino al valore (come un tabellone), e quando cambiano scorrono dal vecchio al nuovo.
  // Se il numero è lo stesso di prima non si muove nulla. La posizione "rotola" all'ingiù fino al posto giusto.
  (function countNumbers() {
    const seen = new Map();
    const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fmt = n => Math.round(n).toLocaleString('it-IT');
    const textNode = el => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (/\d/.test(n.nodeValue)) return n;
      return null;
    };
    const run = (el, key, opts) => {
      if (!el || el.dataset.qsCounted) return;
      el.dataset.qsCounted = '1';
      const node = textNode(el);
      if (!node) return;
      const m = /\d[\d.]*/.exec(node.nodeValue);
      if (!m) return;
      const to = parseInt(m[0].replace(/\./g, ''), 10);
      const before = node.nodeValue.slice(0, m.index), after = node.nodeValue.slice(m.index + m[0].length);
      const prev = seen.get(key);
      seen.set(key, to);
      if (prev === to || reduce()) return;
      const from = prev !== undefined ? prev : (opts && opts.rank ? to + 8 : 0);
      if (from === to) return;
      const dur = prev !== undefined ? 600 : 750, t0 = performance.now();
      el.classList.add('qs-counting');
      const step = now => {
        const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
        node.nodeValue = before + fmt(from + (to - from) * e) + after;
        if (k < 1 && node.isConnected) requestAnimationFrame(step);
        else { node.nodeValue = before + fmt(to) + after; el.classList.remove('qs-counting'); }
      };
      node.nodeValue = before + fmt(from) + after;
      requestAnimationFrame(step);
    };
    const scan = () => {
      const home = document.querySelector('#tab-home.active');
      if (home) {
        run(home.querySelector('.qs-home-stage .qs-home-rank'), 'home-rank', { rank: true });
        run(home.querySelector('.qs-home-stage .qs-home-pts:not(.qs-home-pts--label)'), 'home-pts');
      }
      const board = document.querySelector('#tab-classifica.active .qs-board');
      if (board) {
        const mode = app && app._qsBoardMode === 'week' ? 'w' : 't';
        board.querySelectorAll('.qs-pod-btn').forEach(b => run(b.querySelector('.qs-pod-pts'), `pod-${mode}-${b.dataset.coach}`));
        board.querySelectorAll('.qs-board-row').forEach(b => run(b.querySelector('.qs-board-pts b, .qs-points'), `row-${mode}-${b.dataset.coach}`));
      }
    };
    let queued = false;
    const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; scan(); }); };
    P.qsCountScan = later;
    const baseR = P.render;
    P.render = function () { const r = baseR.apply(this, arguments); later(); return r; };
    const baseS = P.switchTab;
    P.switchTab = function () { const r = baseS.apply(this, arguments); later(); return r; };
  })();

  // ---------- 39. Animazioni: la classifica si riordina ----------
  // Quando l'ordine cambia (nuovi punti, oppure passando da "Generale" a "Settimana") le righe non ricompaiono
  // già al loro posto: scivolano dalla vecchia posizione alla nuova. La tua riga, se ha cambiato posto, si illumina.
  (function boardFlip() {
    const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rects = () => {
      const out = new Map();
      const list = document.querySelector('#tab-classifica.active .qs-board-list');
      if (!list) return out;
      const top0 = list.getBoundingClientRect().top;
      list.querySelectorAll('.qs-board-row[data-coach]').forEach(r => {
        out.set(r.dataset.coach, { top: r.getBoundingClientRect().top - top0, rank: (r.querySelector('.qs-board-rank') || {}).textContent });
      });
      return out;
    };
    const base = P.renderLeaderboard;
    P.renderLeaderboard = function () {
      const before = reduce() ? new Map() : rects();
      const r = base.apply(this, arguments);
      this._qsFlipRan = false;
      if (!before.size) { if (this.qsCountScan) this.qsCountScan(); return r; }
      let moved = 0;
      const list = document.querySelector('#tab-classifica.active .qs-board-list');
      const top0 = list ? list.getBoundingClientRect().top : 0;
      (list ? list.querySelectorAll('.qs-board-row[data-coach]') : []).forEach(row => {
        const old = before.get(row.dataset.coach);
        if (!old) return;
        const dy = old.top - (row.getBoundingClientRect().top - top0);
        const newRank = (row.querySelector('.qs-board-rank') || {}).textContent;
        if (old.rank === newRank) return; // stesso posto: niente scivolata (anche se la riga si è spostata di poco)
        moved++;
        if (Math.abs(dy) >= 2 && row.animate) {
          row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
            { duration: 520, easing: 'cubic-bezier(.2,.8,.25,1)', delay: Math.min(moved, 8) * 18, fill: 'backwards' });
        }
        if (row.classList.contains('is-me') && old.rank !== newRank) {
          row.classList.add('qs-row-glow');
          setTimeout(() => row.classList.remove('qs-row-glow'), 1500);
        }
      });
      this._qsFlipRan = moved > 0;
      if (this.qsCountScan) this.qsCountScan();
      return r;
    };
    const baseMode = P.qsBoardSetMode;
    P.qsBoardSetMode = function () {
      const r = baseMode.apply(this, arguments);
      if (this._qsFlipRan) {
        const root = document.querySelector('#tab-classifica .qs-board');
        if (root) root.classList.remove('is-switch');
      }
      return r;
    };
  })();

  // ---------- 40. Animazioni: caricamento con le sagome ----------
  // Appena aperto il sito, finché le segnalazioni non arrivano dal database, "Cos'è successo" in Home e la Bacheca
  // dicevano "ancora nessuna segnalazione" (falso: stavano solo arrivando). Ora al loro posto ci sono le sagome
  // grigie delle schede che luccicano. Arrivati i dati, compaiono le schede vere. Dopo 12 secondi senza risposta
  // si torna al messaggio normale.
  (function loadingSkeleton() {
    const t0 = Date.now(), LIMIT = 12000;
    const loading = () => !!window.fantaDB && window.app && app._cache && !('fanta_reports' in app._cache) && Date.now() - t0 < LIMIT;
    const card = () => `<div class="qs-skel-card"><span class="qs-skel-dot"></span><span class="qs-skel-lines"><span class="qs-skel-line"></span><span class="qs-skel-line qs-skel-line--short"></span></span><span class="qs-skel-pill"></span></div>`;
    const skel = n => `<div class="qs-skel" role="status" aria-label="Caricamento delle segnalazioni…">${card().repeat(n)}</div>`;
    const paint = () => {
      if (!loading()) return;
      const feed = document.querySelector('#tab-home .qs-home-empty--soft');
      if (feed) feed.outerHTML = skel(3);
      const gate = document.querySelector('#tab-social .qs-bgate--empty');
      if (gate) gate.outerHTML = skel(3);
    };
    const baseR = P.render;
    P.render = function () { const r = baseR.apply(this, arguments); paint(); return r; };
    const baseS = P.switchTab;
    P.switchTab = function () { const r = baseS.apply(this, arguments); paint(); return r; };
    setTimeout(() => { if (window.app && app._appReady && document.querySelector('.qs-skel')) app.render(); }, LIMIT + 50);
    P.qsSkeleton = skel;
  })();

  // ---------- 41. Adesivi: si attaccano con uno "schiaffo", poi ogni tanto un dondolio ----------
  // Prima gli adesivi che ondeggiano ("Sei sul podio!", "+20 dall'ultima visita", "Area riservata") si muovevano
  // di continuo. Ora arrivano schiaffati sul riquadro, stanno fermi e ogni 5 secondi fanno un piccolo dondolio
  // (in ux.css). Se lo stesso adesivo è già comparso nell'ultimo minuto (la pagina si è solo ridisegnata) non si
  // ri-attacca: resta lì e fa solo il dondolio.
  (function stickers() {
    const seen = new Map();
    const mark = () => {
      const now = Date.now();
      document.querySelectorAll('.qs-wiggle:not([data-qs-st])').forEach(el => {
        el.dataset.qsSt = '1';
        const key = el.textContent.trim();
        if (seen.has(key) && now - seen.get(key) < 60000) el.classList.add('qs-stuck');
        seen.set(key, now);
      });
    };
    const baseR = P.render;
    P.render = function () { const r = baseR.apply(this, arguments); mark(); return r; };
    const baseS = P.switchTab;
    P.switchTab = function () { const r = baseS.apply(this, arguments); mark(); return r; };
    const baseB = P.renderLeaderboard;
    P.renderLeaderboard = function () { const r = baseB.apply(this, arguments); mark(); return r; };
  })();

  // ---------- 42. Calendario dell'Avvento: il pacco regalo si apre ----------
  // La casella di oggi non pulsa più: è un pacco con il nastro a croce che ogni tanto "freme" (in ux.css).
  // Aprendola la prima volta: la neve gli scivola giù, il coperchio si solleva piano e dalla scatola sale
  // l'icona del giorno (più i coriandoli che c'erano già).
  // Intanto il pacco si ingrandisce e le altre caselle si oscurano; poi torna com'era e (1,15 s) si apre la
  // finestra del giorno. Con "riduci movimento" si apre subito come prima.
  (function adventGift() {
    const base = P.qsOpenAdventDay;
    if (!base) return;
    const OPEN_AFTER = 1150;   // il pacco si ingrandisce, si apre e torna com'era (1,2 s), poi la finestra
    P.qsOpenAdventDay = function (day, fromGrid) {
      const d = Number(day);
      const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const first = fromGrid && !reduce && this.isAdventDayUnlocked(d) && !this.qsIsAdventSeen(d);
      const btn = first && document.querySelector(`[data-qs-adv-door="${d}"]`);
      if (!btn) return base.apply(this, arguments);
      const cfg = (this.getAdventDayConfig && this.getAdventDayConfig(d)) || {};
      btn.querySelectorAll('.qs-adv-gift').forEach(el => el.remove());
      btn.classList.add('qs-gifting');
      const grid = btn.closest('.qs-adv-grid');
      if (grid) { grid.classList.add('qs-gift-focus'); setTimeout(() => grid.classList.remove('qs-gift-focus'), OPEN_AFTER - 150); }
      btn.insertAdjacentHTML('beforeend',
        '<span class="qs-adv-gift" aria-hidden="true">'
        + '<i class="qs-gift-body"></i>'
        + '<b class="qs-gift-pop">' + (this.escapeHtml ? this.escapeHtml(cfg.icon || '🎁') : '🎁') + '</b>'
        + '<i class="qs-gift-lid"></i>'
        + '</span>');
      btn.classList.remove('qs-snow-light');
      btn.classList.add('qs-snow-gone');   // la neve cade aprendo il pacco (in ux.css) e non torna
      setTimeout(() => {
        btn.classList.remove('qs-gifting');
        btn.querySelectorAll('.qs-adv-gift').forEach(el => el.remove());
      }, OPEN_AFTER + 500);
      const open = this.openModal;
      this.openModal = id => { delete this.openModal; setTimeout(() => open.call(this, id), OPEN_AFTER); };
      try { return base.apply(this, arguments); } finally { if (Object.prototype.hasOwnProperty.call(this, 'openModal')) delete this.openModal; }
    };
  })();

  // ---------- 43. Avvento: la neve che si posa sulle caselle ----------
  // Ogni 5 secondi circa un fiocco "si posa" su una casella visibile: la neve sopra fa un piccolo sbuffo
  // (solo una classe per 0,9 s, il disegno è in ux.css). Gira solo con l'Evento aperto e la pagina in vista;
  // con "riduci movimento" niente.
  (function snowSettles() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setInterval(() => {
      if (document.hidden) return;
      const sec = document.getElementById('tab-evento');
      if (!sec || !sec.classList.contains('active')) return;
      const doors = [...sec.querySelectorAll('.qs-adv-door:not(.qs-snow-gone):not(.qs-gifting)')].filter(d => {
        if (!d.querySelector(':scope > .qs-xmas-cap')) return false;
        const r = d.getBoundingClientRect();
        return r.bottom > 60 && r.top < innerHeight - 80;
      });
      if (!doors.length) return;
      const d = doors[Math.floor(Math.random() * doors.length)];
      d.classList.remove('qs-cap-puff'); void d.offsetWidth; d.classList.add('qs-cap-puff');
      setTimeout(() => d.classList.remove('qs-cap-puff'), 950);
    }, 4800);
  })();

  // ---------- 44. Avvento: il tasto "Scarta la casella" apre col pacco ----------
  // Prima apriva subito la finestra. Ora, se la casella è ancora da scartare, la pagina scende fino a lei
  // e la apre con l'animazione del pacco (sezione 42). Con "riduci movimento" o già vista: come prima.
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('.qs-adv-quick');
    if (!b || !window.app) return;
    const m = /qsOpenAdventDay\((\d+)/.exec(b.getAttribute('onclick') || '');
    const d = m && Number(m[1]);
    const door = d && document.querySelector(`[data-qs-adv-door="${d}"]`);
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!door || reduce || !app.isAdventDayUnlocked(d) || app.qsIsAdventSeen(d)) return;
    ev.stopPropagation(); ev.preventDefault();
    if (b.dataset.qsBusy) return;
    b.dataset.qsBusy = '1';
    door.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => { delete b.dataset.qsBusy; app.qsOpenAdventDay(d, true); }, 520);
  }, true);

  // ---------- 45. Avvento: la finestra del giorno ha la testata a pacchetto ----------
  // La riga "Casella N · data · tipo", l'emoji e il titolo vanno in una fascia blu con il nastro d'angolo,
  // come la casella appena aperta. Solo un contenitore in più: il disegno è in ux.css.
  const baseAdvPack = P.qsPaintAdventModal;
  if (baseAdvPack) P.qsPaintAdventModal = function () {
    const r = baseAdvPack.apply(this, arguments);
    const body = document.getElementById('adventDayModalBody');
    const head = body && body.querySelector('.qs-advm-head');
    if (!head || head.closest('.qs-advm-pack')) return r;
    const pack = document.createElement('div');
    pack.className = 'qs-advm-pack';
    const kick = body.querySelector('.qs-advm-kicker');
    head.before(pack);
    if (kick) pack.appendChild(kick);
    pack.appendChild(head);
    return r;
  };

  // ---------- 46. Avvento: finestra del giorno accessibile ----------
  // - Il tipo del giorno non ripete il giorno della settimana ("12 Dic · Sab · Sabato" → "12 Dic · Sab").
  // - Le schede delle regole hanno un nome chiaro per i lettori di schermo ("…: più 70 punti. Segnalalo…").
  // - Aprendo la finestra il focus va sul titolo, Tab resta dentro la finestra,
  //   chiudendola torna alla casella o al tasto da cui si era partiti.
  const baseAdvA11y = P.qsPaintAdventModal;
  if (baseAdvA11y) P.qsPaintAdventModal = function (day) {
    const r = baseAdvA11y.apply(this, arguments);
    const body = document.getElementById('adventDayModalBody');
    const d = this.getAdventDayConfig && this.getAdventDayConfig(day);
    if (!body || !d) return r;
    const panel = body.closest('.qs-modal-panel');
    if (panel) panel.setAttribute('aria-modal', 'true');
    const kick = body.querySelector('.qs-advm-kicker');
    const tag = String(d.tag || '').trim(), date = String(d.date || '');
    if (kick && tag && !this.isAdventDayClosed(d.day) && date.toLowerCase().includes(tag.slice(0, 3).toLowerCase())) {
      const last = kick.lastChild, sep = last && last.previousSibling;
      if (last && last.nodeType === 3 && last.textContent.trim() === tag && sep && sep.nodeType === 1 && sep.getAttribute('aria-hidden')) { last.remove(); sep.remove(); }
    }
    body.querySelectorAll('button.qs-advm-rule').forEach(b => {
      const t = b.querySelector('.qs-advm-rule-txt b'), p = b.querySelector('.qs-points');
      if (!t || !p) return;
      const v = p.textContent.trim().replace('−', '-'), n = parseInt(v.replace(/[^\d-]/g, ''), 10);
      const pts = isNaN(n) ? v : (n < 0 ? `meno ${Math.abs(n)} punti` : `più ${n} punti`);
      b.setAttribute('aria-label', `${t.textContent.trim()}: ${pts}. Segnalalo con una prova in Bacheca.`);
    });
    const title = body.querySelector('#qsAdventTitle');
    if (title) title.setAttribute('tabindex', '-1');
    return r;
  };
  const baseOpenA11y = P.openModal;
  P.openModal = function (id) {
    const from = document.activeElement;
    const out = baseOpenA11y.apply(this, arguments);
    // Segnala aperto con mouse e tastiera: il cursore parte dal titolo della finestra (Tab porta alla X e poi ai campi)
    if (id === 'newReportModal' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      setTimeout(() => {
        const m = document.getElementById('newReportModal');
        const t = document.getElementById('qsReportTitle');
        if (!t || !m || !m.classList.contains('active') || m.contains(document.activeElement)) return;
        if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
        t.focus({ preventScroll: true });
      }, 60);
    }
    if (id === 'adventDayModal') {
      const d = this._qsOpenAdventDay;
      this._qsAdvReturn = { el: from && from !== document.body ? from : null, day: d };
      requestAnimationFrame(() => {
        const t = document.getElementById('qsAdventTitle');
        if (t) t.focus({ preventScroll: true });
      });
    }
    return out;
  };
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const m = document.getElementById('adventDayModal');
    if (!m || !m.classList.contains('active')) return;
    const list = [...m.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')]
      .filter(el => !el.disabled && el.offsetParent !== null);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (!m.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && (document.activeElement === first || document.activeElement.id === 'qsAdventTitle')) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  // quando la finestra si chiude (X, sfondo, Esc), il focus torna da dove si era partiti
  (function watchAdvClose() {
    const m = document.getElementById('adventDayModal');
    if (!m) return;
    new MutationObserver(() => {
      if (m.classList.contains('active') || !window.app || !app._qsAdvReturn) return;
      const back = app._qsAdvReturn; app._qsAdvReturn = null;
      if (document.querySelector('.qs-modal.active')) return;   // si è aperta un'altra finestra (es. Segnala)
      let el = back.el && document.contains(back.el) ? back.el : null;
      if (!el && back.day) el = document.querySelector(`[data-qs-adv-door="${back.day}"]`);
      if (el && el.focus) el.focus({ preventScroll: true });
    }).observe(m, { attributes: true, attributeFilter: ['class'] });
  })();

  // ---------- 47. Avvento: regole chiare e tasti Segnala in fondo ----------
  // Le regole diventano righe semplici con freccia su/giù e punti; sotto, "Come funziona" in 3 passi.
  // I tasti "Segnala" (uno per regola su docenti o compagni) stanno in fondo alla finestra, sempre visibili.
  // Giorni del Quiz Lampo, caselle risolte o solo per allenatori: niente tasti, le righe restano informative.
  const baseAdvRules = P.qsPaintAdventModal;
  if (baseAdvRules) P.qsPaintAdventModal = function (day) {
    const r = baseAdvRules.apply(this, arguments);
    const body = document.getElementById('adventDayModalBody');
    const d = this.getAdventDayConfig && this.getAdventDayConfig(day);
    const wrap = body && body.querySelector('.qs-advm-rules-wrap');
    if (!wrap || !d || d.quiz) return r;
    const esc = v => this.escapeHtml(v == null ? '' : String(v));
    const closed = this.isAdventDayClosed(d.day);
    const actions = toList(d.actions);
    const canTap = !closed && actions.some(ADV_REPORTABLE);
    const num = a => { const n = Number(a.pt); return isNaN(n) ? 0 : n; };
    const say = a => { const n = num(a); return n < 0 ? `meno ${Math.abs(n)} punti` : `più ${n} punti`; };
    const row = a => {
      const down = num(a) < 0;
      const note = !closed && a.target === 'coach' ? '<small>Punti all\'allenatore: li assegna il Master</small>' : '';
      return `<li class="qs-advm-line ${down ? 'is-down' : 'is-up'}">`
        + `<span class="qs-advm-arrow" aria-hidden="true">${this.qsIcon(down ? 'arrow-down' : 'arrow-up', 'bold')}</span>`
        + `<span class="qs-advm-line-txt">${esc(a.label)}${note}</span>`
        + `<span class="qs-advm-line-pt" aria-hidden="true">${this.qsPoints(a.pt)}</span>`
        + `<span class="qs-sr-only">: ${say(a)}</span></li>`;
    };
    wrap.innerHTML = `<h3 class="qs-advm-h">${closed ? 'Le regole della casella' : 'Come si fanno punti'}</h3>`
      + `<ul class="qs-advm-lines" role="list">${actions.map(row).join('')}</ul>`
      + (canTap ? `<div class="qs-advm-how"><h4 class="qs-advm-h4">Come funziona</h4><ol class="qs-advm-steps">`
        + `<li><b>1</b><span>Lo vedi succedere in aula</span></li>`
        + `<li><b>2</b><span>Mandi una prova con Segnala</span></li>`
        + `<li><b>3</b><span>Il Master conferma i punti</span></li></ol></div>` : '');
    body.querySelectorAll('.qs-advm-foot').forEach(el => el.remove());
    if (canTap) {
      const btns = actions.filter(ADV_REPORTABLE).map(a => {
        const down = num(a) < 0;
        return `<button type="button" class="qs-btn qs-advm-send ${down ? 'is-down' : 'is-up'}" onclick="app.qsSendAdventProof(${d.day}, '${this.jsId(a.id)}')" aria-label="Segnala: ${esc(a.label)}, ${say(a)}">`
          + `${this.qsIcon('camera', 'fill')}<span>Segnala</span><span class="qs-advm-send-pt" aria-hidden="true">${this.qsPoints(a.pt)}</span></button>`;
      }).join('');
      body.insertAdjacentHTML('beforeend', `<div class="qs-advm-foot${actions.filter(ADV_REPORTABLE).length > 2 ? ' is-many' : ''}">${btns}</div>`);
    }
    return r;
  };

  // ---------- 48. Avvento: finestra del giorno come le altre schede del sito ----------
  // Stesso schema della scheda di un docente: tondo con l'emoji e, accanto, "Casella N" e il titolo;
  // sotto le etichette (giorno, tipo), la descrizione della casella, i badge dei punti
  // (verdi se ti fanno guadagnare, rossi se ti fanno perdere) e in fondo "Manda la prova".
  // Sostituisce l'impaginazione delle sezioni 45 e 47; il Quiz Lampo resta com'era, sotto la descrizione.
  const baseAdvCard = P.qsPaintAdventModal;
  if (baseAdvCard) P.qsPaintAdventModal = function (day) {
    const r = baseAdvCard.apply(this, arguments);
    const body = document.getElementById('adventDayModalBody');
    const d = this.getAdventDayConfig && this.getAdventDayConfig(day);
    if (!body || !d || !body.firstElementChild) return r;
    const esc = v => this.escapeHtml(v == null ? '' : String(v));
    const closed = this.isAdventDayClosed(d.day);
    const actions = toList(d.actions);
    const canSend = !closed && !d.quiz && actions.some(ADV_REPORTABLE);
    const num = a => { const n = Number(a.pt); return isNaN(n) ? 0 : n; };
    const tag = String(d.tag || '').trim(), date = String(d.date || '');
    const tagIsDay = tag && date.toLowerCase().includes(tag.slice(0, 3).toLowerCase());
    const quiz = body.querySelector('.qs-adv-quiz-box');
    if (quiz) quiz.remove();

    // stessi elementi della scheda di un docente (qs-char-*): titolo, etichette, testo, "Punti in palio"
    const ev = a => {
      const n = num(a), down = n < 0;
      const sub = !closed && a.target === 'coach' ? 'Punti all\'allenatore, li assegna il Master' : (down ? 'Ti fa perdere punti' : 'Ti fa guadagnare punti');
      return `<li class="qs-char-event qs-advx-ev ${down ? 'is-down' : 'is-up'}"><div><b>${esc(a.label)}</b><span>${sub}</span></div>`
        + `${this.qsPoints(a.pt)}<span class="qs-sr-only">: ${down ? 'meno' : 'più'} ${Math.abs(n)} punti</span></li>`;
    };
    body.innerHTML = `
      <div class="qs-char qs-advx">
        <div class="qs-advx-top">
          <div class="qs-advx-kickrow">${this.qsSticker(d.icon || '🎄', 'md')}<span class="qs-advx-kick">Casella ${esc(d.day)}</span></div>
          <h2 class="qs-modal-title qs-advx-title" id="qsAdventTitle" tabindex="-1">${esc(d.title)}</h2>
          <div class="qs-char-chips qs-advx-chips">
            ${date ? `<span class="qs-chip">${this.qsIcon('calendar-blank', 'fill')}${esc(date)}</span>` : ''}
            ${closed ? `<span class="qs-chip qs-chip--ok">Risolta</span>` : (tag && !tagIsDay ? `<span class="qs-chip qs-chip--yellow">${esc(tag)}</span>` : '')}
          </div>
        </div>
        ${d.desc ? `<p class="qs-char-bio">${esc(d.desc)}</p>` : ''}
        <span class="qs-advx-quiz-slot"></span>
        ${actions.length ? `<h3 class="qs-char-h qs-sec-h" data-qs-sec="1"><span class="qs-sec-ic" aria-hidden="true">${this.qsIcon('star', 'fill')}</span>Punti in palio</h3>
        <ul class="qs-char-events" role="list">${actions.map(ev).join('')}</ul>` : ''}
      </div>
      ${canSend ? `<div class="qs-advm-foot qs-advx-foot">
        <button type="button" class="qs-btn qs-btn--primary qs-btn--block" onclick="app.qsSendAdventProof(${d.day})">
          ${this.qsIcon('camera', 'fill')}<span>Manda la prova</span></button></div>` : ''}`;
    const slot = body.querySelector('.qs-advx-quiz-slot');
    if (quiz) slot.replaceWith(quiz); else slot.remove();
    const panel = body.closest('.qs-modal-panel');
    if (panel) panel.setAttribute('aria-modal', 'true');
    return r;
  };

  // ---------- 49. Avvento: segnalare la regola giusta, tornare alla casella, frecce, caselle passate ----------
  // - In "Punti in palio" si tocca la regola successa (se ce n'è una sola è già scelta); il tasto in fondo
  //   diventa "Segnala: <regola> +70" e apre Segnala già compilato per QUELLA regola (titolo, punti, persone).
  // - Chiudendo Segnala senza inviare si torna alla finestra della casella.
  // - Dopo l'invio la regola mostra "Prova già inviata" e la casella un piccolo segno di spunta.
  // - Frecce "Casella 2 / Casella 4" per passare tra le caselle già aperte.
  // - Solo il pacco di oggi resta giallo con "NUOVA!": quelli dei giorni prima mai aperti sono blu con un puntino giallo.
  // - "Scarta la casella" apre la più vecchia non ancora vista e dice quante ne restano.
  const ADV_SENT_KEY = (app, d, id) => `qs_adv_sent_${(app.currentUser && app.currentUser.username) || 'ospite'}_${d}_${id}`;
  const advProofTitle = (d, a) => `Casella ${d.day}: ${QSLogic.stripLeadingEmoji(a.label || '')}`;
  P.qsAdvIsSent = function (d, a) {
    try { if (localStorage.getItem(ADV_SENT_KEY(this, d.day, a.id)) === '1') return true; } catch (e) {}
    const me = this.currentUser && this.currentUser.username;
    const list = toList(this._cache && this._cache.fanta_reports);
    const t = advProofTitle(d, a);
    return !!me && list.some(r => r && r.autore === me && r.titolo === t);
  };
  P.qsAdvDaySent = function (day) {
    const d = this.getAdventDayConfig && this.getAdventDayConfig(day);
    return !!d && toList(d.actions).some(a => ADV_REPORTABLE(a) && this.qsAdvIsSent(d, a));
  };
  P.qsAdvPick = function (day, id) {
    this._qsAdvPick = { day: Number(day), id };
    const panel = document.querySelector('#adventDayModal .qs-modal-panel');
    const keep = panel ? panel.scrollTop : 0;
    this._qsAdvPop = true;
    try { this.qsPaintAdventModal(day); } finally { this._qsAdvPop = false; }
    if (panel) panel.scrollTop = keep;
    if (this.playSound) this.playSound('click');
    const b = document.querySelector(`#adventDayModalBody [data-qs-act="${CSS.escape(id)}"]`);
    if (b) b.focus({ preventScroll: true });
  };
  P.qsAdvNeedPick = function () {
    const list = document.querySelector('#adventDayModalBody .qs-char-events');
    if (!list) return;
    list.classList.remove('is-nudge'); void list.offsetWidth; list.classList.add('is-nudge');
    list.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const first = list.querySelector('button[data-qs-act]');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 300);
  };

  const baseAdvFlow = P.qsPaintAdventModal;
  if (baseAdvFlow) P.qsPaintAdventModal = function (day) {
    const r = baseAdvFlow.apply(this, arguments);
    const body = document.getElementById('adventDayModalBody');
    const d = this.getAdventDayConfig && this.getAdventDayConfig(day);
    if (!body || !d || !body.querySelector('.qs-advx')) return r;
    const esc = v => this.escapeHtml(v == null ? '' : String(v));
    const closed = this.isAdventDayClosed(d.day);
    const actions = toList(d.actions);
    const canSend = !closed && !d.quiz && actions.some(ADV_REPORTABLE);
    const rep = actions.filter(ADV_REPORTABLE);
    let pick = this._qsAdvPick && this._qsAdvPick.day === d.day ? this._qsAdvPick.id : null;
    if (!rep.some(a => a.id === pick)) pick = rep.length === 1 ? rep[0].id : null;

    // regole: quelle segnalabili diventano schede da toccare (una sola scelta)
    const items = body.querySelectorAll('.qs-char-events > li');
    actions.forEach((a, k) => {
      const li = items[k];
      if (!li) return;
      const sent = ADV_REPORTABLE(a) && this.qsAdvIsSent(d, a);
      if (sent) {
        const sub = li.querySelector('div > span');
        if (sub) sub.innerHTML = `${this.qsIcon('check-circle', 'fill')}Prova già inviata`;
        li.classList.add('is-sent');
      }
      if (!canSend || !ADV_REPORTABLE(a)) return;
      const on = a.id === pick;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = li.className + ' qs-advx-pick' + (on ? ' is-on' : '');
      btn.dataset.qsAct = a.id;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('onclick', `app.qsAdvPick(${d.day}, '${this.jsId(a.id)}')`);
      btn.innerHTML = `<span class="qs-advx-radio" aria-hidden="true">${on ? this.qsIcon('check', 'bold') : ''}</span>` + li.innerHTML;
      li.className = 'qs-advx-li';
      li.innerHTML = '';
      li.appendChild(btn);
    });
    const list = body.querySelector('.qs-char-events');
    if (list && canSend && rep.length > 1) list.setAttribute('aria-label', 'Tocca la regola che è successa');
    if (canSend && rep.length > 1) {
      const h = body.querySelector('.qs-char-h');
      // (la frase "Tocca quello che è successo" è stata tolta: lo dicono già i tondini e il tasto Segnala)
    }

    // tasto in fondo
    const foot = body.querySelector('.qs-advx-foot');
    if (foot) {
      const a = rep.find(x => x.id === pick);
      foot.innerHTML = a
        ? `<button type="button" class="qs-btn qs-btn--primary qs-btn--block qs-advx-send ${Number(a.pt) < 0 ? 'is-down' : 'is-up'}${this._qsAdvPop ? ' is-pop' : ''}" onclick="app.qsSendAdventProof(${d.day}, '${this.jsId(a.id)}')">`
          + `${this.qsIcon('megaphone-simple', 'fill')}<span class="qs-advx-send-txt"><b>Segnala</b><small>${esc(a.label)}</small></span>${this.qsPoints(a.pt)}</button>`
        : `<button type="button" class="qs-btn qs-btn--primary qs-btn--block qs-advx-send is-empty" aria-describedby="qsAdvPickHint" onclick="app.qsAdvNeedPick()">`
          + `${this.qsIcon('gift', 'fill')}<span>Segnala</span></button><span id="qsAdvPickHint" class="qs-sr-only">Prima tocca la regola che è successa</span>`;
    }

    // frecce tra le caselle già aperte
    const open = (this.getAdventDays ? this.getAdventDays() : []).map(x => Number(x.day))
      .filter(n => this.isAdventDayUnlocked(n) && (n === d.day || this.qsIsAdventSeen(n))).sort((x, y) => x - y);
    const at = open.indexOf(d.day);
    const prev = at > 0 ? open[at - 1] : null, next = at >= 0 && at < open.length - 1 ? open[at + 1] : null;
    if (prev || next) {
      const nav = `<nav class="qs-advx-nav" aria-label="Altre caselle">`
        + (prev ? `<button type="button" class="qs-advx-navbtn" onclick="app.qsOpenAdventDay(${prev}, false)">${this.qsIcon('caret-left', 'bold')}<span>Casella ${prev}</span></button>` : '<span></span>')
        + (next ? `<button type="button" class="qs-advx-navbtn is-next" onclick="app.qsOpenAdventDay(${next}, false)"><span>Casella ${next}</span>${this.qsIcon('caret-right', 'bold')}</button>` : '<span></span>')
        + `</nav>`;
      body.querySelector('.qs-advx').insertAdjacentHTML('beforeend', nav);
    }
    return r;
  };

  // Segnala: ricorda da quale casella si arriva; chiudendo senza inviare si torna lì
  const baseAdvSendBack = P.qsSendAdventProof;
  if (baseAdvSendBack) P.qsSendAdventProof = function (day, actionId) {
    const out = baseAdvSendBack.apply(this, arguments);
    const m = document.getElementById('newReportModal');
    this._qsAdvBack = m && m.classList.contains('active') ? { day: Number(day), id: actionId || null } : null;
    return out;
  };
  (function watchAdvBack() {
    const m = document.getElementById('newReportModal');
    const form = document.getElementById('formNewReport');
    if (!m) return;
    // l'invio riuscito chiude il modulo e poi lo svuota (form.reset): lì la prova è partita
    if (form) form.addEventListener('reset', () => {
      const a = window.app && app._qsAdvBack;
      if (!a || m.classList.contains('active')) return;
      a.sent = true;
      if (a.id) { try { localStorage.setItem(ADV_SENT_KEY(app, a.day, a.id), '1'); } catch (e) {} }
    });
    new MutationObserver(() => {
      const app = window.app;
      if (m.classList.contains('active') || !app || !app._qsAdvBack) return;
      const a = app._qsAdvBack;
      setTimeout(() => {          // dopo l'invio il sito porta in Bacheca: lì non si torna indietro
        if (app._qsAdvBack !== a) return;
        app._qsAdvBack = null;
        if (a.sent || document.querySelector('.qs-modal.active')) return;
        const ev = document.getElementById('tab-evento');
        if (ev && ev.classList.contains('active')) app.qsOpenAdventDay(a.day, false);
      }, 0);
    }).observe(m, { attributes: true, attributeFilter: ['class'] });
  })();

  // Griglia: pacchi dei giorni prima più tranquilli, spunta "prova inviata", tasto "Scarta" in ordine
  const baseAdvGridFlow = P.qsRenderAdvent;
  if (baseAdvGridFlow) P.qsRenderAdvent = function (root, event) {
    const out = baseAdvGridFlow.apply(this, arguments);
    try {
      const days = toList(event && event.days).map(x => Number(x.day)).sort((x, y) => x - y);
      const unlocked = days.filter(n => this.isAdventDayUnlocked(n));
      const now = new Date();
      const today = now.getMonth() === 11 ? now.getDate() : (unlocked[unlocked.length - 1] || 0);
      const top = unlocked.includes(today) ? today : (unlocked[unlocked.length - 1] || 0);
      (root || document).querySelectorAll('.qs-adv-door').forEach(door => {
        const n = Number(door.dataset.qsAdvDoor || ((door.querySelector('.qs-adv-num') || {}).textContent || '').trim());
        if (!n) return;
        door.classList.toggle('qs-adv-door--late', door.classList.contains('qs-adv-door--new') && n !== top);
        const sent = !door.classList.contains('qs-adv-door--locked') && this.qsAdvDaySent(n);
        door.classList.toggle('is-sent', sent);
        if (sent && !door.querySelector('.qs-adv-sent-tag')) door.insertAdjacentHTML('beforeend', `<span class="qs-adv-sent-tag" aria-hidden="true">${this.qsIcon('check', 'bold')}</span>`);
        if (sent && door.tagName === 'BUTTON' && !/prova inviata/.test(door.getAttribute('aria-label') || '')) {
          const lab = door.getAttribute('aria-label') || door.textContent.replace(/\s+/g, ' ').trim();
          door.setAttribute('aria-label', `${lab}, prova inviata`);
        }
      });
      const unseen = unlocked.filter(n => !this.qsIsAdventSeen(n));
      const quick = (root || document).querySelector('.qs-adv-quick');
      if (quick && unseen.length) {
        const first = unseen[0], rest = unseen.length - 1;
        quick.setAttribute('onclick', `app.qsOpenAdventDay(${first}, false)`);
        const txt = quick.querySelector('span');
        if (txt) txt.innerHTML = `Scarta la casella #${first}` + (rest ? `<small class="qs-adv-quick-rest">poi ne restano ${rest}</small>` : '');
      }
    } catch (e) {}
    return out;
  };

  // ---------- 50. Avvento: riquadro in cima più semplice ----------
  // Come gli altri palchi del sito: adesivo "★ Evento speciale", titolo con la "i" accanto,
  // una sola etichetta "12 di 24 scartate" e il tasto "Scarta la casella".
  // Via la pillola delle date e i chip "Sbloccate" e "Da scartare" (le date restano nella descrizione della "i").
  const baseAdvStage = P.qsRenderAdvent;
  if (baseAdvStage) P.qsRenderAdvent = function (root, event) {
    const out = baseAdvStage.apply(this, arguments);
    try {
      const stage = (root || document).querySelector('.qs-adv-stage');
      if (!stage || stage.dataset.qsSimple) return out;
      stage.dataset.qsSimple = '1';
      stage.classList.add('qs-adv-stage--simple');
      const days = toList(event && event.days);
      const total = days.length || 24;
      const open = days.filter(x => this.isAdventDayUnlocked(x.day)).length;
      const sticker = stage.querySelector(':scope > .qs-badge-sticker');
      const title = stage.querySelector(':scope > .qs-ev-title');
      const row = stage.querySelector(':scope > .qs-ev-daterow');
      const stats = stage.querySelector(':scope > .qs-adv-stats');
      if (sticker) { sticker.classList.add('qs-badge-sticker--yellow'); if (!sticker.querySelector('i')) sticker.insertAdjacentHTML('afterbegin', this.qsIcon('star', 'fill') + ' '); }
      if (title) {
        title.textContent = title.textContent.replace(/\s+\d{4}\s*$/, '');
        const head = document.createElement('div');
        head.className = 'qs-adv-titlerow';
        title.before(head);
        head.appendChild(title);
        const info = row && row.querySelector('.qs-ev-info');
        if (info) head.appendChild(info);
      }
      if (row) row.remove();
      if (stats) {
        // una sola etichetta, come gli altri palchi del sito: quante caselle hai già scartato
        const opened = days.filter(x => this.isAdventDayUnlocked(x.day) && this.qsIsAdventSeen(x.day)).length;
        stats.outerHTML = `<span class="qs-chip qs-adv-count">${this.qsIcon('gift', 'fill')}<span><b>${opened}</b> di ${total} scartate</span></span>`;
      }
    } catch (e) {}
    return out;
  };

  // ---------- 51. Avvento: fiocchi che cadono nella testata, risposta del Quiz Lampo in fondo ----------
  // - Nella fascia blu della finestra cadono gli stessi fiocchi del resto del sito (pochi, solo CSS;
  //   con "riduci movimento" niente).
  // - Nei giorni del Quiz Lampo il campo per la risposta e il tasto "Invia" stanno fissi in fondo alla finestra,
  //   come Segnala: la domanda e le regole scorrono sopra.
  const ADV_FLAKE = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2.2 2.2M12 2l2.2 2.2M12 22l-2.2-2.2M12 22l2.2-2.2M3.3 7l.8 3M3.3 7l3-.8M20.7 17l-.8-3M20.7 17l-3 .8M3.3 17l3 .8M3.3 17l.8-3M20.7 7l-3-.8M20.7 7l-.8 3"/></svg>';
  const baseAdvSnowTop = P.qsPaintAdventModal;
  if (baseAdvSnowTop) P.qsPaintAdventModal = function (day) {
    const oldFlakes = document.querySelector('#adventDayModalBody .qs-advx-flakes');
    const r = baseAdvSnowTop.apply(this, arguments);
    const body = document.getElementById('adventDayModalBody');
    if (!body) return r;
    const top = body.querySelector('.qs-advx-top');
    // la neve continua a cadere anche quando la finestra si ridisegna (scelta di una regola, cambio di casella)
    if (top && oldFlakes && !top.querySelector('.qs-advx-flakes')) top.prepend(oldFlakes);
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (top && !reduce && !top.querySelector('.qs-advx-flakes')) {
      let html = '';
      for (let k = 0; k < 9; k++) {
        const x = (k * 37 + 7) % 96, sz = [9, 13, 16][k % 3], dur = [7, 5.5, 4.5][k % 3] + (k % 4) * .6, del = -((k * 1.7) % 6);
        html += `<span style="left:${x}%;width:${sz}px;height:${sz}px;opacity:${[.5, .75, .9][k % 3]};animation-duration:${dur}s;animation-delay:${del.toFixed(1)}s;--sw:${k % 2 ? 6 : -6}px">${ADV_FLAKE}</span>`;
      }
      top.insertAdjacentHTML('afterbegin', `<span class="qs-advx-flakes" aria-hidden="true">${html}</span>`);
    }
    const form = body.querySelector('.qs-adv-quiz-form');
    if (form && !form.closest('.qs-advx-foot')) {
      const btn = form.querySelector('[type="submit"]');
      if (btn) {
        btn.classList.remove('qs-btn--block');
        btn.setAttribute('aria-label', 'Prenotati e invia la risposta');
        btn.innerHTML = `${this.qsIcon('paper-plane-tilt', 'fill')}<span>Invia</span>`;
      }
      const inp = form.querySelector('input');
      if (inp) { inp.setAttribute('aria-label', 'La tua risposta al Quiz Lampo'); inp.placeholder = 'Scrivi la tua risposta…'; }
      // se c'è già il tasto Segnala in fondo, la risposta va nello stesso spazio (mai due barre sovrapposte)
      let foot = body.querySelector('.qs-advx-foot');
      if (foot) { foot.classList.add('qs-advx-quizfoot'); foot.prepend(form); }
      else {
        foot = document.createElement('div');
        foot.className = 'qs-advm-foot qs-advx-foot qs-advx-quizfoot';
        (body.querySelector('.qs-advx') || body).after(foot);
        foot.appendChild(form);
      }
      const box = body.querySelector('.qs-adv-quiz-box');
      if (box && !box.querySelector('.qs-advx-quiz-note')) box.insertAdjacentHTML('beforeend', `<p class="qs-advx-quiz-note">${this.qsIcon('arrow-down', 'bold')}Scrivi la risposta qui sotto: vince chi arriva prima.</p>`);
    }
    return r;
  };

  // ---------- 52. Avvento: si cambia casella trascinando, senza frecce ----------
  // Le frecce "Casella 2 / Casella 4" diventano dei pallini nella fascia blu (dove sei tra le caselle aperte).
  // Trascinando di lato la finestra segue il dito e passa alla casella vicina; ai bordi fa resistenza.
  // Da tastiera: frecce ← →. Un avviso "Trascina di lato" compare finché non lo hai usato una volta.
  const ADV_SWIPED = 'qs_adv_swiped';
  const baseAdvSwipePaint = P.qsPaintAdventModal;
  if (baseAdvSwipePaint) P.qsPaintAdventModal = function (day) {
    const r = baseAdvSwipePaint.apply(this, arguments);
    const body = document.getElementById('adventDayModalBody');
    const nav = body && body.querySelector('.qs-advx-nav');
    if (body) { delete body.dataset.qsPrev; delete body.dataset.qsNext; }
    if (!nav) return r;
    nav.remove();
    const d = Number(day);
    const open = (this.getAdventDays ? this.getAdventDays() : []).map(x => Number(x.day))
      .filter(n => this.isAdventDayUnlocked(n) && (n === d || this.qsIsAdventSeen(n))).sort((x, y) => x - y);
    const at = open.indexOf(d);
    if (at < 0 || open.length < 2) return r;
    body.dataset.qsDay = d;
    if (at > 0) body.dataset.qsPrev = open[at - 1];
    if (at < open.length - 1) body.dataset.qsNext = open[at + 1];
    let seen = false; try { seen = !!localStorage.getItem(ADV_SWIPED); } catch (e) {}
    const dots = open.map(n => n === d
      ? `<button type="button" class="qs-advx-dot is-on" aria-current="true" aria-label="Casella ${n}, sei qui"><i></i></button>`
      : `<button type="button" class="qs-advx-dot" aria-label="Vai alla casella ${n}" onclick="app.qsAdvSwipeTo(${n})"><i></i></button>`).join('');
    const html = `<div class="qs-advx-dots"><nav class="qs-advx-dotrow" aria-label="Caselle già aperte (${at + 1} di ${open.length})">${dots}</nav>`
      + (seen ? '' : `<span class="qs-advx-swipehint" aria-hidden="true">${this.qsIcon('hand-swipe-left', 'fill')}Trascina di lato per cambiare casella</span>`)
      + `</div>`;
    const top = body.querySelector('.qs-advx-top');
    if (top) top.insertAdjacentHTML('beforeend', html);
    return r;
  };


  // le parti che scorrono: tutto tranne la fascia blu (fiocchi e pallini restano fermi)
  const advParts = () => [...document.querySelectorAll('#adventDayModalBody .qs-advx-top > :not(.qs-advx-flakes):not(.qs-advx-dots), #adventDayModalBody .qs-advx > :not(.qs-advx-top)')];
  (function advSwipe() {
    const modal = document.getElementById('adventDayModal');
    if (!modal) return;
    let x0 = 0, y0 = 0, dx = 0, mode = '', moved = false, card = null;
    const app = () => window.app;
    const reset = (anim) => {
      if (!card) return;
      const ps = advParts();
      ps.forEach(el => { el.style.transition = anim ? 'transform .22s ease, opacity .22s ease' : ''; el.style.transform = ''; el.style.opacity = ''; });
      setTimeout(() => ps.forEach(el => { el.style.transition = ''; }), 240);
    };
    modal.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('input, textarea, select, .qs-advx-foot')) return;
      card = modal.querySelector('.qs-advx'); if (!card) return;
      x0 = e.clientX; y0 = e.clientY; dx = 0; mode = 'wait'; moved = false;
    });
    modal.addEventListener('pointermove', (e) => {
      if (!mode || !card) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (mode === 'wait') {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        mode = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : '';
        if (!mode) return;
      }
      const body = document.getElementById('adventDayModalBody');
      const can = mx < 0 ? body.dataset.qsNext : body.dataset.qsPrev;
      dx = can ? mx : mx * .25;
      moved = true;
      if (!modal.classList.contains('is-dragging')) { modal.classList.add('is-dragging'); try { getSelection().removeAllRanges(); } catch (e2) {} }
      const op = String(1 - Math.min(Math.abs(dx) / 500, .5));
      advParts().forEach(el => { el.style.transition = 'none'; el.style.transform = `translateX(${dx}px)`; el.style.opacity = op; });
    });
    const up = () => {
      modal.classList.remove('is-dragging');
      // il click (se arriva) parte subito dopo pointerup: poi il blocco si toglie, così il tocco dopo non si perde
      if (moved) setTimeout(() => { moved = false; }, 0);
      if (mode !== 'x' || !card) { mode = ''; return; }
      mode = '';
      const a = app();
      if (Math.abs(dx) > 70 && a && a.qsAdvSwipeGo(dx < 0 ? 1 : -1)) { card = null; }
      else reset(true);
    };
    modal.addEventListener('pointerup', up);
    modal.addEventListener('pointercancel', () => { modal.classList.remove('is-dragging'); mode = ''; reset(true); });
    modal.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    document.addEventListener('keydown', (e) => {
      if (!modal.classList.contains('active') || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      if (e.target.closest && e.target.closest('input, textarea, select')) return;
      const a = app(); if (!a) return;
      if (a.qsAdvSwipeGo(e.key === 'ArrowRight' ? 1 : -1)) { e.preventDefault(); const t = document.getElementById('qsAdventTitle'); if (t) t.focus({ preventScroll: true }); }
    });
  })();

  // ---------- 53. Avvento: cambio casella "come carte" ed entrata a cascata ----------
  // - Cambio casella (trascinando, coi pallini o con le frecce della tastiera): il contenuto esce dal lato
  //   verso cui vai e quello nuovo entra dall'altro. La fascia blu con la neve resta ferma.
  // - Aprendo la finestra: icona, titolo, etichette, descrizione e regole compaiono uno dopo l'altro (~0,3 s).
  // Con "riduci movimento" niente animazioni.
  const advReduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  P.qsAdvSwipeGo = function (dir) {
    const body = document.getElementById('adventDayModalBody');
    const to = body && Number(dir > 0 ? body.dataset.qsNext : body.dataset.qsPrev);
    if (!to) return false;
    if (this._qsAdvBusy) return true;
    try { localStorage.setItem('qs_adv_swiped', '1'); } catch (e) {}
    const panel = document.querySelector('#adventDayModal .qs-modal-panel');
    const ae = document.activeElement;
    const wasDot = !!(ae && ae.classList && ae.classList.contains('qs-advx-dot'));
    const go = () => {
      this._qsAdvSwiping = true;
      try { this.qsOpenAdventDay(to, false); } finally { this._qsAdvSwiping = false; }
      if (panel) panel.scrollTop = 0;
      // il fuoco resta nella finestra: sul pallino nuovo se si usavano i pallini, altrimenti sul titolo
      const m = document.getElementById('adventDayModal');
      const t = wasDot ? document.querySelector('#adventDayModalBody .qs-advx-dot.is-on') : null;
      if (t) t.focus({ preventScroll: true });
      else if (m && !m.contains(document.activeElement)) { const h = document.getElementById('qsAdventTitle'); if (h) h.focus({ preventScroll: true }); }
    };
    if (advReduce()) { go(); return true; }
    this._qsAdvBusy = true;
    const out = dir > 0 ? '-105%' : '105%', inn = dir > 0 ? '105%' : '-105%';
    advParts().forEach(el => { el.style.transition = 'transform .17s ease-in, opacity .17s ease-in'; el.style.transform = `translateX(${out})`; el.style.opacity = '0'; });
    setTimeout(() => {
      try { go(); } catch (e) { this._qsAdvBusy = false; throw e; }
      const np = advParts();
      np.forEach(el => { el.style.transition = 'none'; el.style.transform = `translateX(${inn})`; el.style.opacity = '0'; });
      void document.body.offsetWidth;
      np.forEach((el, k) => {
        el.style.transition = `transform .3s cubic-bezier(.2, .85, .25, 1) ${Math.min(k, 6) * 18}ms, opacity .25s ease ${Math.min(k, 6) * 18}ms`;
        el.style.transform = ''; el.style.opacity = '';
      });
      setTimeout(() => {
        np.forEach(el => { el.style.transition = ''; }); this._qsAdvBusy = false;
        // l'apertura della finestra rimette il fuoco sul titolo: se si usavano i pallini, torna sul pallino
        if (wasDot) { const t = document.querySelector('#adventDayModalBody .qs-advx-dot.is-on'); if (t) t.focus({ preventScroll: true }); }
      }, 460);
    }, 170);
    return true;
  };

  const baseAdvOpenCascade = P.qsOpenAdventDay;
  if (baseAdvOpenCascade) P.qsOpenAdventDay = function (day, gift) {
    const m = document.getElementById('adventDayModal');
    const wasOpen = !!(m && m.classList.contains('active'));
    const r = baseAdvOpenCascade.apply(this, arguments);
    if (!wasOpen && !this._qsAdvSwiping && !advReduce()) {
      const card = document.querySelector('#adventDayModalBody .qs-advx');
      if (card) {
        advParts().forEach((el, k) => { el.style.setProperty('--qs-cd', `${Math.min(k, 8) * 40}ms`); });
        card.classList.add('qs-advx-cascade');
        setTimeout(() => card.classList.remove('qs-advx-cascade'), 900);
      }
    }
    return r;
  };

  // ---------- 54. Bacheca: scorrere le segnalazioni su cui non puoi votare ----------
  // Nella scheda singola di una segnalazione già decisa (o tua, o già votata) si passa alla precedente/successiva
  // trascinando di lato, come le carte. Ordine = quello dell'elenco "Tutte" (prima in attesa, poi già decise).
  // In alto: "2 di 214" e una fila di al massimo 7 pallini che segue la posizione (quelli ai bordi più piccoli).
  // Da tastiera: frecce ← →. Quelle ancora da votare restano fuori: lì il trascinamento è il voto.
  const BNAV_SEEN = 'qs_bnav_swiped';
  P.qsBnavList = function () {
    // stesso ordine e stesso filtro (Tutte / Le mie / La mia squadra) dell'elenco: le più recenti prima
    const when = r => this.qsParseItDate(r.data) || 0;
    const me = this.currentUser ? this.currentUser.username : '';
    const squad = this.qsMySquadIds ? this.qsMySquadIds() : new Set();
    let f = this._qsBlistFilter || 'all';
    if (f === 'squad' && !squad.size) f = 'all';
    const pass = f === 'mine' ? (r => !!me && r.autore === me)
      : f === 'squad' ? (r => (this.qsBlistFilterIds ? this.qsBlistFilterIds(r) : []).some(id => squad.has(id))) : (() => true);
    const all = toList(this.getData('fanta_reports')).filter(r => r && r.id !== undefined && r.id !== null)
      .sort((a, b) => when(b) - when(a)).filter(pass);
    const toVote = new Set(this.qsVoteDeck().map(r => String(r.id)));
    const ok = r => !toVote.has(String(r.id));
    return all.filter(r => r.stato === 'in_attesa').filter(ok).concat(all.filter(r => r.stato !== 'in_attesa').filter(ok));
  };
  const baseBnavDetail = P.qsBachecaDetail;
  if (baseBnavDetail) P.qsBachecaDetail = function (r) {
    const html = baseBnavDetail.apply(this, arguments);
    try {
      const list = this.qsBnavList();
      const i = list.findIndex(x => String(x.id) === String(r.id));
      const n = list.length;
      if (i < 0 || n < 2) return html;
      const id = k => this.jsId(list[k].id);
      const W = 7, start = Math.max(0, Math.min(i - 3, n - W)), stop = Math.min(n - 1, start + W - 1);
      let dots = '';
      for (let k = start; k <= stop; k++) {
        const edge = (k === start && start > 0) || (k === stop && stop < n - 1);
        dots += k === i
          ? `<button type="button" class="qs-bnav-dot is-on" aria-current="true" aria-label="Segnalazione ${k + 1}, sei qui"><i></i></button>`
          : `<button type="button" class="qs-bnav-dot${edge ? ' is-sm' : ''}" aria-label="Vai alla segnalazione ${k + 1}" onclick="app.qsBnavGo(${k > i ? 1 : -1}, '${id(k)}')"><i></i></button>`;
      }
      let seen = false; try { seen = !!localStorage.getItem(BNAV_SEEN); } catch (e) {}
      const nav = `<div class="qs-bnav" data-prev="${i > 0 ? id(i - 1) : ''}" data-next="${i < n - 1 ? id(i + 1) : ''}">`
        + `<span class="qs-bnav-count"><b>${i + 1}</b> di ${n}</span>`
        + `<nav class="qs-bnav-dots" aria-label="Segnalazioni senza voto (${i + 1} di ${n})">${dots}</nav>`
        + (seen ? '' : `<span class="qs-bnav-hint" aria-hidden="true">${this.qsIcon('hand-swipe-left', 'fill')}Trascina di lato</span>`)
        + `</div>`;
      return html.replace('<span>Tutte le segnalazioni</span></button>', '<span>Tutte le segnalazioni</span></button>' + nav);
    } catch (e) { return html; }
  };

  const bnavParts = () => [...document.querySelectorAll('#tab-social .qs-vote--detail > :not(.qs-back):not(.qs-bnav)')];
  const bnavReduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  P.qsBnavGo = function (dir, to) {
    const nav = document.querySelector('#tab-social .qs-bnav');
    to = to || (nav && (dir > 0 ? nav.dataset.next : nav.dataset.prev));
    if (!to) return false;
    if (this._qsBnavBusy) return true;
    try { localStorage.setItem(BNAV_SEEN, '1'); } catch (e) {}
    const ae = document.activeElement;
    const wasDot = !!(ae && ae.classList && ae.classList.contains('qs-bnav-dot'));
    const go = () => {
      this._qsBachecaOpen = to;
      this.qsBachecaAnimate('none', '__none');
      this.renderSocialFeed();
      this.qsBachecaScrollTop();
      if (wasDot) { const d = document.querySelector('#tab-social .qs-bnav-dot.is-on'); if (d) d.focus({ preventScroll: true }); }
    };
    if (this.playSound) this.playSound('click');
    if (bnavReduce()) { go(); return true; }
    this._qsBnavBusy = true;
    const out = dir > 0 ? '-105%' : '105%', inn = dir > 0 ? '105%' : '-105%';
    bnavParts().forEach(el => { el.style.transition = 'transform .17s ease-in, opacity .17s ease-in'; el.style.transform = `translateX(${out})`; el.style.opacity = '0'; });
    setTimeout(() => {
      try { go(); } catch (e) { this._qsBnavBusy = false; throw e; }
      const np = bnavParts();
      np.forEach(el => { el.style.transition = 'none'; el.style.transform = `translateX(${inn})`; el.style.opacity = '0'; });
      void document.body.offsetWidth;
      np.forEach((el, k) => {
        el.style.transition = `transform .3s cubic-bezier(.2, .85, .25, 1) ${Math.min(k, 5) * 18}ms, opacity .25s ease ${Math.min(k, 5) * 18}ms`;
        el.style.transform = ''; el.style.opacity = '';
      });
      setTimeout(() => { np.forEach(el => { el.style.transition = ''; }); this._qsBnavBusy = false; }, 440);
    }, 170);
    return true;
  };

  (function bnavSwipe() {
    let x0 = 0, y0 = 0, dx = 0, mode = '', moved = false, box = null;
    const can = d => { const nav = document.querySelector('#tab-social .qs-bnav'); return !!(nav && (d < 0 ? nav.dataset.next : nav.dataset.prev)); };
    const reset = () => {
      const ps = bnavParts();
      ps.forEach(el => { el.style.transition = 'transform .22s ease, opacity .22s ease'; el.style.transform = ''; el.style.opacity = ''; });
      setTimeout(() => ps.forEach(el => { el.style.transition = ''; }), 240);
    };
    document.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      box = e.target.closest && e.target.closest('#tab-social .qs-vote--detail');
      if (!box || !box.querySelector('.qs-bnav') || e.target.closest('input, textarea, select, .qs-comment-form, .qs-bnav')) { box = null; return; }
      x0 = e.clientX; y0 = e.clientY; dx = 0; mode = 'wait'; moved = false;
    });
    document.addEventListener('pointermove', e => {
      if (!mode || !box) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (mode === 'wait') {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        mode = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : '';
        if (!mode) return;
      }
      if (!box.classList.contains('is-dragging')) { box.classList.add('is-dragging'); try { getSelection().removeAllRanges(); } catch (e2) {} }
      dx = can(mx) ? mx : mx * .25; moved = true;
      const op = String(1 - Math.min(Math.abs(dx) / 500, .5));
      bnavParts().forEach(el => { el.style.transition = 'none'; el.style.transform = `translateX(${dx}px)`; el.style.opacity = op; });
    });
    const up = () => {
      if (box) box.classList.remove('is-dragging');
      if (moved) setTimeout(() => { moved = false; }, 0);
      if (mode !== 'x') { mode = ''; return; }
      mode = '';
      const a = window.app;
      if (!(Math.abs(dx) > 70 && a && a.qsBnavGo(dx < 0 ? 1 : -1))) reset();
    };
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', () => { if (box) box.classList.remove('is-dragging'); if (mode === 'x') reset(); mode = ''; });
    document.addEventListener('click', e => {
      if (moved && e.target.closest && e.target.closest('#tab-social .qs-vote--detail')) { e.stopPropagation(); e.preventDefault(); }
      moved = false;
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (document.querySelector('.modal-overlay.active')) return;
      const pv = document.getElementById('qsPreview');
      if ((pv && !pv.hidden) || (window.app && app._qsChatFull)) return;
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
      const tab = document.getElementById('tab-social');
      if (!tab || !tab.offsetParent || !tab.querySelector('.qs-bnav')) return;
      const a = window.app;
      if (a && a.qsBnavGo(e.key === 'ArrowRight' ? 1 : -1)) e.preventDefault();
    });
  })();

  // ---------- 55. La sala commenta: testimoni, reazioni, "La sala propone", sala compatta ----------
  // Testimoni e reazioni NON sono commenti: stanno in un ramo a parte della segnalazione,
  //   fanta_reports/<id>/sala/<nome>/<voce> = quando (es. .../sala/Erika/ride = 1797786954955)
  //   voci: "cero" = "Io c'ero" (solo finché la segnalazione è in attesa, non per chi l'ha scritta)
  //         "ride" 😂, "fuoco" 🔥, "wow" 😱, "applausi" 👏 (una per tipo a persona, anche dopo il verdetto)
  // Toccando di nuovo si tolgono. Non fanno partire notifiche né suoni (né qui né nelle versioni vecchie
  // del sito, che guardano solo segnalazioni nuove, stato e commenti) e non toccano punti e voti.
  // - Sopra SÌ/NO: la barra con "Io c'ero", le reazioni e l'ultimo commento (le prove prima di votare).
  // - Sotto: la sala compatta (titolo come le altre sezioni, "La sala propone", l'ultimo commento, "Rispondi"),
  //   che apre la chat a tutto schermo già esistente. Nella chat le risposte veloci di testo non ci sono più.
  const SALA_WIT = 'cero';
  const SALA_REACT = ['😂', '🔥', '😱', '👏'];
  const SALA_CODE = { '😂': 'ride', '🔥': 'fuoco', '😱': 'wow', '👏': 'applausi' };
  const SALA_REACT_NAME = { '😂': 'Che ridere', '🔥': 'Leggendario', '😱': 'Incredibile', '👏': 'Applausi' };
  const SALA_PROP = /(^|[\s(])([+\-−–]\s?\d{1,3})(?=\b|\s|$)/;
  // "-30 è troppo", "too much", "esagerato": è una critica, non una proposta
  const SALA_NOT_PROP = /tropp|too much|esager|iperbol/i;

  P.qsTalk = function (r) { return this.normalizeComments(r && r.commenti); };
  P.qsSalaSocial = function (r) {
    const wit = [], reacts = {};
    SALA_REACT.forEach(e => { reacts[e] = []; });
    const sala = r && r.sala && typeof r.sala === 'object' ? r.sala : {};
    Object.keys(sala).forEach(a => {
      const mine = sala[a];
      if (!mine || typeof mine !== 'object') return;
      if (mine[SALA_WIT] && a !== r.autore) wit.push(a);
      SALA_REACT.forEach(e => { if (mine[SALA_CODE[e]]) reacts[e].push(a); });
    });
    // chi è arrivato prima, prima
    wit.sort((x, y) => (Number(sala[x][SALA_WIT]) || 0) - (Number(sala[y][SALA_WIT]) || 0));
    return { wit, reacts };
  };
  // Le proposte di punti ("io darei +20"): l'ultima di ogni persona; si mostra il valore di mezzo (mediana).
  // Non contano: chi ha scritto la segnalazione (i suoi punti sono già quelli chiesti), i numeri che non sono
  // multipli di 5 (es. "+67") e le critiche ("-30 è troppo").
  P.qsSalaProposal = function (talk, r) {
    const by = new Map();
    const author = r && r.autore;
    talk.forEach(c => {
      const txt = String(c.testo || '');
      const m = txt.match(SALA_PROP);
      if (!m || !c.autore || c.autore === author || SALA_NOT_PROP.test(txt)) return;
      const n = Number(m[2].replace(/[−–]/, '-').replace(/\s/g, ''));
      if (n && n % 5 === 0) by.set(c.autore, n);
    });
    const v = [...by.values()].sort((a, b) => a - b);
    if (!v.length) return null;
    const mid = v.length % 2 ? v[(v.length - 1) / 2] : Math.round((v[v.length / 2 - 1] + v[v.length / 2]) / 2 / 5) * 5;
    return { pts: mid, n: v.length };
  };

  const salaFace = (app, a, cls = '') => `<span class="qs-sticker qs-sticker--sm ${cls}" aria-hidden="true">${app.getUserAvatarHtml(a, '100%', '12px')}</span>`;

  // Una riga sotto i voti (o sotto la scheda, se la segnalazione è già decisa): "Io c'ero", il fumetto dei commenti
  // al centro e "Reagisci" (scelta della Master, 23 dicembre). Il fumetto apre i commenti a metà schermo;
  // "Reagisci" apre le quattro faccine sopra il tasto.
  P.qsSalaBar = function (r) {
    const rid = this.jsId(r.id);
    const me = this.currentUser ? this.currentUser.username : '';
    const closed = r.stato !== 'in_attesa';
    const { wit, reacts } = this.qsSalaSocial(r);
    const sr = x => `<span class="qs-visually-hidden">${x}</span>`;
    const iWit = !!me && wit.includes(me), nw = wit.length;
    const witWord = nw === 1 ? 'testimone' : 'testimoni';
    const witHtml = !closed && r.autore !== me
      ? `<button type="button" class="qs-trio-b qs-sala-wit${iWit ? ' is-on' : ''}" aria-pressed="${iWit}" onclick="app.qsSalaWitness('${rid}', this)">${iWit ? this.qsIcon('check-fat', 'fill') : this.qsIcon('eyes', 'fill')}<b>Io c'ero</b>${nw ? `<span class="qs-sala-n">${nw}</span>${sr(` ${witWord}`)}` : ''}</button>`
      : `<span class="qs-trio-b is-static">${this.qsIcon('eyes', 'fill')}<b>${nw} ${witWord}</b></span>`;
    const talk = this.qsTalk(r), n = talk.length, fresh = this.qsUnread(r);
    let ball = '';
    if (n || !closed) {
      const say = n ? `${n} ${n === 1 ? 'commento' : 'commenti'}${fresh ? `, ${fresh} ${fresh === 1 ? 'nuovo' : 'nuovi'}` : ''}` : 'ancora nessuno';
      ball = `<button type="button" class="qs-ball" onclick="app.qsChatFull('${rid}')" aria-haspopup="dialog" aria-label="Commenti: ${say}">${this.qsIcon('chat-circle-dots', 'fill')}${n ? `<span class="qs-ball-n${fresh ? ' is-new' : ''}" aria-hidden="true">${n}</span>` : ''}</button>`;
      this._qsSalaPeekFor = rid;
    }
    const tot = SALA_REACT.reduce((t, e) => t + reacts[e].length, 0);
    const mineRe = SALA_REACT.find(e => !!me && reacts[e].includes(me));
    const top = mineRe || (tot ? SALA_REACT.slice().sort((a, b) => reacts[b].length - reacts[a].length)[0] : SALA_REACT[0]);
    const open = this._qsReactOpen === rid;
    const reHtml = `<span class="qs-trio-re"><button type="button" class="qs-trio-b${mineRe ? ' is-mine' : ''}" aria-expanded="${open}" onclick="app.qsReactToggle('${rid}')"><span class="qs-trio-em" aria-hidden="true">${top}</span><b>Reagisci</b>${tot ? `<span class="qs-sala-n">${tot}</span>${sr(tot === 1 ? ' reazione' : ' reazioni')}` : ''}</button>`
      + `<span class="qs-trio-pop"${open ? '' : ' hidden'}>${this.qsSalaReactHtml(r)}</span></span>`;
    return `<div class="qs-trio${ball ? '' : ' is-two'}">${witHtml}${ball}${reHtml}</div>`;
  };

  // Le quattro faccine: si aprono e si chiudono senza ridisegnare la pagina; un tocco fuori o Esc le chiude
  P.qsReactToggle = function (rid) {
    this._qsReactOpen = rid && this._qsReactOpen !== rid ? rid : null;
    const box = document.querySelector('#tab-social .qs-trio-re');
    if (!box) return;
    box.querySelector('.qs-trio-pop').hidden = !this._qsReactOpen;
    box.querySelector('.qs-trio-b').setAttribute('aria-expanded', String(!!this._qsReactOpen));
  };
  document.addEventListener('pointerdown', e => {
    if (window.app && app._qsReactOpen && !(e.target.closest && e.target.closest('.qs-trio-re'))) app.qsReactToggle(null);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && window.app && app._qsReactOpen) app.qsReactToggle(null); });

  const baseSalaBtns = P.qsVoteButtons;
  if (baseSalaBtns) P.qsVoteButtons = function (r) {
    const html = baseSalaBtns.apply(this, arguments);
    let bar = ''; try { bar = this.qsSalaBar(r); } catch (e) {}
    // subito sotto SÌ e NO, prima di "Hai votato sì…"
    const i = html.indexOf('<p class="qs-vote-hint">');
    return i < 0 ? html + bar : html.slice(0, i) + bar + html.slice(i);
  };
  const baseSalaOwner = P.qsOwnerBox;
  if (baseSalaOwner) P.qsOwnerBox = function (r) {
    const html = baseSalaOwner.apply(this, arguments);
    if (!r || r.stato === 'in_attesa') return html;
    let bar = ''; try { bar = this.qsSalaBar(r); } catch (e) {}
    return bar + html;
  };

  // Mette o toglie una voce nel ramo "sala" della segnalazione (scrive solo quella voce)
  P.qsSalaToggle = function (rep, code, on, okMsg) {
    if (!this.currentUser) { this.showToast('Accedi per partecipare!', 'danger'); return; }
    const me = this.currentUser.username;
    const ref = this.dbRef(`fanta_reports/${this.safeKey(rep.id)}/sala/${this.safeKey(me)}/${code}`);
    const when = this.serverNow ? this.serverNow() : Date.now();
    this.dbWrite(ref && (on ? ref.set(when) : ref.remove()), '❌ Non salvato! Controlla la connessione e riprova.').then(ok => {
      if (ok && okMsg) this.showToast(okMsg, 'info');
    });
  };
  const salaPop = btn => { if (!btn) return; btn.classList.remove('is-pop'); void btn.offsetWidth; btn.classList.add('is-pop'); };
  P.qsSalaWitness = function (rid, btn) {
    const rep = this.findReport(rid); if (!rep) return;
    const me = this.currentUser ? this.currentUser.username : '';
    if (rep.stato !== 'in_attesa') { this.showToast('🔒 Il Master ha già deciso: niente più testimoni.', 'info'); return; }
    if (rep.autore === me) { this.showToast('È la tua segnalazione: i testimoni sono gli altri.', 'info'); return; }
    const was = this.qsSalaSocial(rep).wit.includes(me);
    salaPop(btn);
    this.qsSalaToggle(rep, SALA_WIT, !was, was ? 'Non sei più tra i testimoni.' : '👀 Sei tra i testimoni!');
  };
  P.qsSalaReact = function (rid, e, btn) {
    const rep = this.findReport(rid); if (!rep || !SALA_REACT.includes(e)) return;
    const me = this.currentUser ? this.currentUser.username : '';
    const was = this.qsSalaSocial(rep).reacts[e].includes(me);
    salaPop(btn);
    if (this._qsReactOpen) setTimeout(() => this.qsReactToggle(null), 260);
    this.qsSalaToggle(rep, SALA_CODE[e], !was, '');
  };

  // La sala: compatta nella pagina, chat completa a tutto schermo (senza risposte veloci, con "La sala propone")
  const baseSalaComments = P.qsComments;
  P.qsComments = function (r) {
    const rid = this.jsId(r.id);
    const talk = this.qsTalk(r);
    const r2 = Object.assign({}, r, { commenti: talk });
    const prop = this.qsSalaProposal(talk, r);
    const asked = Number(r.punti);
    let cmp = '';
    if (prop && Number.isFinite(asked) && asked) {
      const d = prop.pts - asked;
      const what = d === 0 ? 'come chiesto' : d < 0 ? 'meno del chiesto' : 'più del chiesto';
      cmp = `<span class="qs-sala-cmp is-${d === 0 ? 'eq' : d < 0 ? 'less' : 'more'}">${this.qsIcon(d === 0 ? 'equals' : d < 0 ? 'arrow-down' : 'arrow-up', 'bold')}${what}</span>`;
    }
    const propHtml = prop ? `<div class="qs-sala-prop"><span class="qs-sala-prop-main">${this.qsIcon('scales', 'fill')}<span>La sala propone</span>${this.qsPoints(prop.pts)}</span>`
      + `<span class="qs-sala-prop-sub">${cmp}<small>${Number.isFinite(asked) && asked ? `chiesti ${QSLogic.formatPoints(asked)} · ` : ''}${prop.n === 1 ? '1 persona' : `${prop.n} persone`}</small></span></div>` : '';
    const peeked = this._qsSalaPeekFor === rid; this._qsSalaPeekFor = null;
    if (this._qsChatFull === rid) {
      let html = baseSalaComments.call(this, r2);
      html = html.replace(/<div class="qs-chat-quick"[\s\S]*?<\/div>\s*(?=<form)/, '');
      try { html = this.qsSalaFullHead(r, html, talk.length); } catch (e) {}
      const { wit } = this.qsSalaSocial(r);
      const witLine = wit.length ? `<p class="qs-sheet-wit">${this.qsIcon('eyes', 'fill')}<span>${wit.length === 1 ? "C'era" : "C'erano"} <b>${wit.map(w => this.escapeHtml(w)).join(', ')}</b></span></p>` : '';
      html = html.replace('</header>', `</header>${witLine}${propHtml}`);
      return html.replace('aria-modal="true"', 'aria-modal="true" onclick="if (event.target === this) app.qsChatFull(null)"');
    }
    const closed = r.stato !== 'in_attesa';
    if (closed && !talk.length) return baseSalaComments.call(this, r2);
    // I commenti stanno dietro il fumetto: qui sotto non si ripetono (e contano come letti solo quando li apri)
    if (peeked) return '';
    // "letti": come prima, la sala vista nella pagina conta come letta (la chat ricorda da dove iniziano i nuovi)
    const fresh = this.qsUnread(r);
    this._qsSeenSnap = this._qsSeenSnap || {};
    if (!(rid in this._qsSeenSnap)) this._qsSeenSnap[rid] = Number(this.qsSeenMap()[rid]) || 0;
    this._qsShownChats = this._qsShownChats || new Set();
    this._qsShownChats.add(rid);
    this.qsMarkSeen(rid, talk.length);
    const people = [...new Set(talk.map(c => c.autore).filter(Boolean))];
    const stack = people.slice(0, 3).map(a => salaFace(this, a, 'qs-chat-stack-face')).join('') + (people.length > 3 ? `<span class="qs-chat-stack-more">+${people.length - 3}</span>` : '');
    const last = talk[talk.length - 1];
    const lastHtml = last && !peeked
      ? `<button type="button" class="qs-sala-last" onclick="app.qsChatFull('${rid}')">${salaFace(this, last.autore)}<span class="qs-sala-last-txt"><b>${this.escapeHtml(last.autore || '?')}</b><span>${this.escapeHtml(last.testo)}</span></span>${last.data ? `<small>${this.escapeHtml(this.qsFriendlyDate(last.data))}</small>` : ''}</button>`
      : '';
    const n = talk.length;
    const label = closed ? (n === 1 ? 'Leggi il commento' : `Leggi i ${n} commenti`)
      : n ? `Rispondi · ${n === 1 ? '1 commento' : `${n} commenti`}` : 'Scrivi il primo commento';
    return `
      <section class="qs-comments qs-sala${closed ? ' is-closed' : ''}" aria-labelledby="qsCommentsTitle-${rid}">
        <div class="qs-sala-head">
          <h3 class="qs-sec-h qs-sala-h" id="qsCommentsTitle-${rid}" data-qs-sec="1"><span class="qs-sec-ic">${this.qsIcon(closed ? 'lock-simple' : 'microphone-stage', 'fill')}</span>La sala commenta</h3>
          ${fresh ? `<span class="qs-chat-newtag">${fresh} ${fresh === 1 ? 'nuovo' : 'nuovi'}</span>` : ''}
          ${people.length ? `<span class="qs-chat-stack">${stack}</span>` : ''}
        </div>
        ${propHtml}
        ${lastHtml}
        ${!n ? `<p class="qs-sala-empty">C'eri? Confermi? Daresti altri punti? Scrivilo per primo.</p>` : ''}
        <button type="button" class="qs-btn qs-btn--block qs-sala-open${closed ? ' qs-btn--ghost' : ''}" onclick="app.qsChatFull('${rid}')">${this.qsIcon(closed ? 'chats-circle' : 'chat-circle-text', 'fill')}<span>${label}</span></button>
        ${closed ? `<p class="qs-sala-locked">${this.qsIcon('lock-simple', 'fill')}Commenti chiusi: il Master ha deciso. Le reazioni restano aperte.</p>` : ''}
      </section>`;
  };

  // ---------- 56. La sala a tutto schermo: in testata c'è la segnalazione, nel colore del suo stato ----------
  // Foto (o volto di chi l'ha segnalata), titolo grande, punti chiesti e stato; "La sala commenta" diventa la scritta piccola sopra.
  // Il colore della testata segue lo stato: giallo in attesa, verde approvata, rosso rifiutata.
  P.qsSalaFullHead = function (r, html, n) {
    const subM = html.match(/<span class="qs-chat-sub">([\s\S]*?)<\/span>\s*<\/span>/);
    const newTag = subM ? (subM[1].match(/<span class="qs-chat-newtag">[\s\S]*?<\/span>/) || [''])[0] : '';
    const rid = this.jsId(r.id);
    const st = r.stato === 'approvata' ? 'ok' : r.stato === 'rifiutata' ? 'no' : 'wait';
    // Testata più semplice: titolo su una riga e sotto una sola riga "In attesa · +25 pt · di Erika · 3 commenti"
    const stText = st === 'ok' ? 'Approvata' : st === 'no' ? 'Rifiutata' : 'In attesa';
    const stLabel = st === 'ok' ? `${this.qsIcon('check-fat', 'fill')}Approvata` : st === 'no' ? `${this.qsIcon('x', 'bold')}Rifiutata` : `${this.qsIcon('hourglass-medium', 'fill')}In attesa`;
    const foto = this.safeImageUrl ? this.safeImageUrl(r.foto) : '';
    const thumb = foto
      ? `<span class="qs-sala-thumb"><img src="${this.escapeHtml(foto)}" alt=""></span>`
      : `<span class="qs-sala-thumb is-face">${this.getUserAvatarHtml(r.autore, '100%', '20px')}</span>`;
    const pts = Number(r.punti);
    const head = `<header class="qs-chat-head qs-sala-fullhead is-${st}">
            ${thumb}
            <span class="qs-chat-titles">
              <h4 class="qs-chat-title qs-sala-rtitle" id="qsCommentsTitle-${rid}">${this.escapeHtml(r.titolo || 'Segnalazione')}</h4>
              <span class="qs-sala-line"><span class="qs-sala-dot" aria-hidden="true"></span><span class="qs-sala-line-txt">${[stText, Number.isFinite(pts) && pts ? `${QSLogic.formatPoints(pts)} pt` : '', r.autore ? `di ${this.escapeHtml(r.autore)}` : '', n ? (n === 1 ? '1 commento' : `${n} commenti`) : ''].filter(Boolean).join(' · ')}</span>${newTag}</span>
            </span>
            `;
    return html.replace(/<header class="qs-chat-head">[\s\S]*?(?=<button type="button" class="qs-chat-expand")/, head);
  };

  // ---------- 57. La sala a tutto schermo: barra chiusa nera con le reazioni ----------
  // A commenti chiusi, in fondo alla chat c'è la stessa pillola nera della barra per scrivere (e della navbar):
  // lucchetto, "Commenti chiusi" con il verdetto e le reazioni da toccare.
  P.qsSalaReactHtml = function (r) {
    const rid = this.jsId(r.id);
    const me = this.currentUser ? this.currentUser.username : '';
    const { reacts } = this.qsSalaSocial(r);
    return `<span class="qs-sala-res" role="group" aria-label="Reazioni">` + SALA_REACT.map(e => {
      const n = reacts[e].length, on = !!me && reacts[e].includes(me);
      return `<button type="button" class="qs-sala-re${on ? ' is-on' : ''}${n ? '' : ' is-zero'}" aria-pressed="${on}" aria-label="${SALA_REACT_NAME[e]}: ${n} ${n === 1 ? 'reazione' : 'reazioni'}" onclick="app.qsSalaReact('${rid}', '${e}', this)"><span aria-hidden="true">${e}</span>${n ? `<span class="qs-sala-n">${n}</span>` : ''}</button>`;
    }).join('') + `</span>`;
  };
  const baseSalaComments57 = P.qsComments;
  P.qsComments = function (r) {
    const html = baseSalaComments57.apply(this, arguments);
    if (!r || this._qsChatFull !== this.jsId(r.id) || r.stato === 'in_attesa') return html;
    const verdict = r.stato === 'approvata' ? 'Approvata' : 'Rifiutata';
    let bar = '';
    try {
      bar = `<div class="qs-sala-lockbar">
          <span class="qs-sala-lock-ic">${this.qsIcon('lock-simple', 'fill')}</span>
          <span class="qs-sala-lock-txt"><b>Commenti chiusi</b><small>${verdict} · reagisci</small></span>
          ${this.qsSalaReactHtml(r)}
        </div>`;
    } catch (e) { return html; }
    return html.replace(/<p class="qs-chat-locked">[\s\S]*?<\/p>/, bar);
  };

  // ---------- 58. Master: il numero dei commenti non conta testimoni e reazioni ----------
  const baseSalaMasterCard = P.qsMasterPendingCard;
  if (baseSalaMasterCard) P.qsMasterPendingCard = function (r) {
    if (!r) return baseSalaMasterCard.apply(this, arguments);
    return baseSalaMasterCard.call(this, Object.assign({}, r, { commenti: this.qsTalk(r) }));
  };

  // ---------- 59. Foto delle segnalazioni intere, senza bande; foto profilo non più schiacciata ----------
  // Scheda: la foto prende la sua forma vera (niente bande ai lati). Se è molto alta e va limitata, ai lati
  // c'è la stessa foto sfocata invece delle bande scure.
  const baseCard59 = P.qsReportCard;
  P.qsReportCard = function (r) {
    const html = baseCard59.apply(this, arguments);
    const foto = r && this.safeImageUrl(r.foto);
    if (!foto) return html;
    return html.replace(/(<div class="qs-vcard-media[^"]*has-photo[^"]*"[^>]*>)/,
      `$1<img class="qs-vcard-phbg" src="${this.escapeHtml(foto)}" alt="" aria-hidden="true" loading="lazy">`);
  };
  // Foto profilo: l'originale sbagliava le misure delle foto verticali (larghezza intera, altezza 140px:
  // la foto usciva schiacciata). Ora si ritaglia un quadrato al centro (come il cerchio dell'avatar), 200×200.
  P.handleProfilePhotoUpload = function (e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { this.showToast('⚠️ File troppo grande (max 5MB)', 'danger'); return; }
    const reader = new FileReader();
    reader.onload = (evt) => {
      const img = new Image();
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        if (!side) { this.showToast('⚠️ Foto non valida', 'danger'); return; }
        const out = Math.min(200, side);
        const canvas = document.createElement('canvas');
        canvas.width = out; canvas.height = out;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        this.saveUserProfile({ avatarPhoto: dataUrl, avatarEmoji: null });
        this.renderHeader();
        this.renderUserProfile('userProfilePanel');
        const modalBody = document.getElementById('profileModalBody');
        const modal = document.getElementById('profileModal');
        if (modalBody && modal && modal.classList.contains('active')) this.renderUserProfile('profileModalBody');
        this.renderLeaderboard();
        this.showToast('📷 Foto profilo salvata e sincronizzata con successo!', 'success');
      };
      img.onerror = () => this.showToast('⚠️ Foto non leggibile', 'danger');
      img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
    try { e.target.value = ''; } catch (err) {}
  };

  // ---------- 60. La sala: entrata animata, foto sfumata dietro la chat, anteprima del commento mentre scrivi ----------
  // - Aprendo: la testata scende,
  //   il titolo si scrive in circa mezzo secondo (il testo intero è già nella pagina per i lettori di schermo),
  //   gli ultimi 8 commenti salgono a cascata (50 ms l'uno dall'altro). Con "riduci movimento" tutto compare subito.
  // - Mentre scrivi, in fondo compare il tuo fumetto giallo chiaro con i tre puntini: solo sul tuo telefono, nessun dato nuovo.
  const salaReduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // (la foto sfocata dietro la chat è stata provata e tolta: non piaceva)

  P.qsSalaEnter = function (chat) {
    // titolo che si scrive
    const h = chat.querySelector('.qs-sala-rtitle');
    if (h && !h.querySelector('.qs-type-ch')) {
      const text = h.textContent;
      const chars = [...text];
      const per = Math.min(28, 480 / Math.max(1, chars.length));
      h.setAttribute('aria-label', text);
      h.innerHTML = chars.map((ch, i) => `<span class="qs-type-ch" aria-hidden="true" style="animation-delay:${Math.round(140 + i * per)}ms">${this.escapeHtml(ch)}</span>`).join('');
      h.classList.add('is-typing');
      setTimeout(() => h.classList.remove('is-typing'), 140 + chars.length * per + 450);
    }
    // commenti a cascata (gli ultimi 8, dall'alto verso il basso)
    const lis = [...chat.querySelectorAll('.qs-chat-list > li')].slice(-8);
    lis.forEach((li, k) => { li.style.animationDelay = `${160 + k * 50}ms`; li.classList.add('qs-sala-in'); });
    setTimeout(() => lis.forEach(li => { li.classList.remove('qs-sala-in'); li.style.animationDelay = ''; }), 160 + lis.length * 50 + 400);
  };

  const baseSalaFull60 = P.qsChatFull;
  P.qsChatFull = function (rid) {
    const opening = !!rid && this._qsChatFull !== rid;
    const motion = opening && !salaReduce();
    const out = baseSalaFull60.apply(this, arguments);
    const chat = document.querySelector('#tab-social .qs-chat.is-full');
    if (chat && motion) { try { this.qsSalaEnter(chat); } catch (e) {} }
    if (chat) this.qsSalaDraft();
    return out;
  };

  // Anteprima del mio commento mentre scrivo
  P.qsSalaDraft = function () {
    const chat = document.querySelector('#tab-social .qs-chat.is-full:not(.is-closed)');
    if (!chat) return;
    const inp = chat.querySelector('.qs-chat-form .qs-input');
    const body = chat.querySelector('.qs-chat-body');
    if (!inp || !body) return;
    const txt = inp.value.trim();
    let li = body.querySelector('.qs-chat-draft');
    if (!txt) { if (li) li.remove(); return; }
    let ul = body.querySelector('.qs-chat-list');
    if (!ul) { ul = document.createElement('ul'); ul.className = 'qs-chat-list'; ul.setAttribute('role', 'list'); body.appendChild(ul); }
    if (!li) {
      li = document.createElement('li');
      li.className = 'qs-chat-msg is-mine is-last qs-chat-draft';
      li.setAttribute('aria-hidden', 'true');
      li.innerHTML = '<div class="qs-chat-col"><p class="qs-chat-bubble"><span class="qs-chat-draft-txt"></span><span class="qs-chat-dots"><i></i><i></i><i></i></span></p></div>';
      ul.appendChild(li);
    }
    li.querySelector('.qs-chat-draft-txt').textContent = txt;
    if (body.scrollHeight - body.scrollTop - body.clientHeight < 160) body.scrollTop = body.scrollHeight;
  };
  document.addEventListener('input', e => {
    const t = e.target;
    if (t && t.matches && t.matches('.qs-chat.is-full .qs-chat-form .qs-input') && window.app && app.qsSalaDraft) app.qsSalaDraft();
  });
  // dopo ogni aggiornamento della Bacheca (es. arriva un commento) l'anteprima torna al suo posto
  const baseSocial60 = P.renderSocialFeed;
  P.renderSocialFeed = function () {
    const out = baseSocial60.apply(this, arguments);
    if (this._qsChatFull) setTimeout(() => this.qsSalaDraft(), 0);
    return out;
  };


  // ============================================================
  // 61. Regolamento e Secret Rules: stesse righe compatte, filtro Bonus/Malus, docenti a fisarmonica,
  //     la mia regola segreta in alto e le altre come buste piccole in griglia (una sola spiegazione)
  // ============================================================
  (function regoleEasy() {
    const toList = QuizShowApp.toList;
    const sign = pt => (Number(pt) > 0 ? 'pos' : Number(pt) < 0 ? 'neg' : 'zero');
    const signs = list => {
      const s = new Set(list.map(e => sign(e.pt)));
      return `${s.has('pos') ? ' has-pos' : ''}${s.has('neg') ? ' has-neg' : ''}${s.has('zero') ? ' has-zero' : ''}`;
    };
    // una regola = una riga: nome (se c'è) + descrizione piccola, punti a destra
    P.qsRbRow = function (name, desc, pt) {
      return `<li class="qs-rb-row is-${sign(pt)}"><div class="qs-rb-txt">${name ? `<b>${this.escapeHtml(name)}</b>` : ''}`
        + `${desc ? `<span>${this.escapeHtml(desc)}</span>` : ''}</div>${this.qsPoints(pt)}</li>`;
    };
    // "2 regole" / "1 bonus" / "1 malus": il CSS mostra quello del filtro attivo
    const foldN = list => {
      const n = { all: list.length, pos: list.filter(e => sign(e.pt) === 'pos').length, neg: list.filter(e => sign(e.pt) === 'neg').length };
      return `<span class="is-all">${n.all} ${n.all === 1 ? 'regola' : 'regole'}</span><span class="is-pos">${n.pos} bonus</span><span class="is-neg">${n.neg} malus</span>`;
    };
    // voce a fisarmonica (docente, o collega nell'anteprima del Master)
    P.qsRbFold = function (key, avatar, name, meta, list) {
      const open = (this._qsRbOpen || new Set()).has(key);
      return `<details class="qs-card qs-rb-fold${signs(list)}" data-qs-key="fold-${this.escapeHtml(key)}"${open ? ' open' : ''}
          ontoggle="app.qsRbToggle('${this.escapeHtml(key)}', this.open)">
          <summary onclick="app.qsRbFoldTap(event, this)">${this.qsSticker(avatar, 'sm')}<span class="qs-rb-fold-who"><b>${this.escapeHtml(name)}</b><small>${meta}</small></span>
            <span class="qs-rb-fold-n">${foldN(list)}</span>${this.qsIcon('caret-down', 'bold')}</summary>
          <ul class="qs-rb-list" role="list">${list.map(e => this.qsRbRow('', e.desc, e.pt)).join('')}</ul>
        </details>`;
    };
    P.qsRbToggle = function (key, open) {
      this._qsRbOpen = this._qsRbOpen || new Set();
      this._qsRbOpen[open ? 'add' : 'delete'](key);
    };
    // filtro Tutte / Bonus / Malus: cambia solo un attributo, niente ridisegno
    P.qsRbFilter = function (f) {
      this._qsRbF = f;
      const root = document.querySelector('#tab-regolamento .qs-rules');
      if (!root) return;
      root.dataset.rbFilter = f;
      root.querySelectorAll('.qs-rb-seg .qs-seg-btn').forEach(b => {
        const on = b.dataset.f === f; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    };

    P.qsRenderRegolamento = function () {
      const root = this.qsScreenRoot('tab-regolamento', 'qs-rules');
      if (!root) return;
      const att = toList(EVENTI_CATALOGO.attivita), campus = toList(EVENTI_CATALOGO.campus);
      const f = this._qsRbF || 'all';
      root.dataset.rbFilter = f;
      // il numero accanto al titolo segue il filtro (tutte / solo bonus / solo malus)
      const nOf = list => ({ all: list.length, pos: list.filter(e => sign(e.pt) === 'pos').length, neg: list.filter(e => sign(e.pt) === 'neg').length });
      const head = (id, letter, title, n) => `<h3 class="qs-sec-h qs-rb-h" id="${id}-h" tabindex="-1" data-qs-sec="1">`
        + `<span class="qs-sec-ic" aria-hidden="true">${letter}</span>${title}`
        + ['all', 'pos', 'neg'].map(k => `<span class="qs-rb-count is-${k}">${n[k]}</span>`).join('') + `</h3>`;
      const docLists = DOCENTI.map(d => toList(d.specificEvents));
      const nDoc = { all: DOCENTI.length, pos: docLists.filter(l => l.some(e => sign(e.pt) === 'pos')).length, neg: docLists.filter(l => l.some(e => sign(e.pt) === 'neg')).length };
      const nA = nOf(att), nB = nOf(campus);
      const block = (id, letter, title, list) => `<section class="qs-rb-sec${signs(list)}" id="${id}" aria-labelledby="${id}-h">
          ${head(id, letter, title, nOf(list))}
          <ul class="qs-card qs-rb-list" role="list">${list.map(e => this.qsRbRow(e.nome, e.desc, e.pt)).join('')}</ul>
        </section>`;
      const docs = DOCENTI.map(d => this.qsRbFold(d.id || d.nome, d.avatar, d.nome, `${Number(d.costoCFA) || 0} CFA`, toList(d.specificEvents))).join('');
      const seg = (k, icon, label) => `<button type="button" class="qs-seg-btn${f === k ? ' is-on' : ''}" role="radio" aria-checked="${f === k}" data-f="${k}" onclick="app.qsRbFilter('${k}')">${icon ? this.qsIcon(icon, 'bold') : ''}${label}</button>`;
      const idx = (id, label, n) => `<button type="button" class="qs-chip qs-chip--pick qs-rule-jump${n.pos ? ' has-pos' : ''}${n.neg ? ' has-neg' : ''}" data-qs-key="idx-${id}" data-sec="${id}" onclick="app.qsScrollToRule('${id}')">${label}</button>`;
      this.qsPaint(root, `
        <p class="qs-help">Tutte le regole con i loro punti. Tocca un docente per vedere le sue.</p>
        <div class="qs-rb-bar">
          <div class="qs-seg qs-rb-seg" role="radiogroup" aria-label="Mostra le regole">
            ${seg('all', '', 'Tutte')}${seg('pos', 'trend-up', 'Bonus')}${seg('neg', 'trend-down', 'Malus')}
          </div>
          <nav class="qs-rule-index" aria-label="Indice rapido del regolamento">
            ${idx('qs-reg-a', 'A · Lezioni', nA)}${idx('qs-reg-b', 'B · Campus', nB)}${idx('qs-reg-d', 'C · Docenti', nDoc)}
          </nav>
        </div>
        ${block('qs-reg-a', 'A', 'Attività &amp; Lezioni', att)}
        ${block('qs-reg-b', 'B', 'Vita da Campus', campus)}
        <section class="qs-rb-sec" id="qs-reg-d" aria-labelledby="qs-reg-d-h">
          ${head('qs-reg-d', 'C', 'Eventi dei Docenti', nDoc)}
          <div class="qs-rb-folds">${docs}</div>
        </section>
        <p class="qs-rb-none">Nessuna regola di questo tipo.</p>`);
    };

    P.renderSecretRules = function () {
      const root = this.qsScreenRoot('tab-secret', 'qs-secret');
      if (!root) return;
      const mineId = this.qsMyDeployedCollega();
      const isMaster = this.qsIsMaster();
      const mine = mineId ? COLLEGHI.find(c => c.id === mineId) : null;
      const meta = c => `${this.escapeHtml(c.fascia)} · ${Number(c.costoCFA) || 0} CFA`;
      const h = (icon, title, n) => `<h3 class="qs-sec-h qs-rb-h" data-qs-sec="1"><span class="qs-sec-ic" aria-hidden="true">${this.qsIcon(icon, 'fill')}</span>${title}${n != null ? `<span class="qs-rb-count">${n}</span>` : ''}</h3>`;
      // il testo delle regole entra nel DOM solo per chi può leggerlo (come prima)
      const mineHtml = mine ? `
          <article class="qs-card qs-rb-mine">
            <div class="qs-rb-mine-head">${this.qsSticker(mine.avatar)}<span class="qs-rb-fold-who"><b>${this.escapeHtml(mine.nome)}</b><small>${meta(mine)}</small></span>
              <span class="qs-chip qs-chip--ok">${this.qsIcon('lock-simple-open', 'fill')}Sbloccata</span></div>
            <ul class="qs-rb-list" role="list">${toList(mine.secretRules).map(r => this.qsRbRow('', r.desc, r.pt)).join('')}</ul>
          </article>`
        : `<div class="qs-card qs-rb-empty">${this.qsIcon('detective', 'fill')}<p><b>Non hai ancora una regola segreta.</b> Schiera un collega e conferma la squadra.</p>
            <button type="button" class="qs-btn qs-btn--primary" onclick="app.switchTab('squadra')">${this.qsIcon('users-three')}<span>Vai alla squadra</span></button></div>`;
      const others = COLLEGHI.filter(c => !mine || c.id !== mine.id);
      const othersHtml = isMaster
        ? `${h('eye', 'Anteprima del Master', others.length)}<div class="qs-rb-folds">${others.map(c => this.qsRbFold(c.id, c.avatar, c.nome, meta(c), toList(c.secretRules))).join('')}</div>`
        : `${h('lock-simple', 'Ancora segrete', others.length)}
          <ul class="qs-rb-envs" role="list">${others.map(c => `<li><button type="button" class="qs-rb-env" data-qs-key="env-${this.escapeHtml(c.id)}"
            data-name="${this.escapeHtml(c.nome)}" onclick="app.qsRbEnvTap(this)" aria-label="${this.escapeHtml(c.nome)}: regola segreta, chiusa">
            ${this.qsSticker(c.avatar, 'sm')}<b>${this.escapeHtml(c.nome)}</b><small>${Number(c.costoCFA) || 0} CFA</small>
            <span class="qs-rb-env-lock" aria-hidden="true">${this.qsIcon('lock-simple', 'fill')}</span></button></li>`).join('')}</ul>`;
      this.qsPaint(root, `
        <p class="qs-help">Ogni collega ha una regola segreta: la leggi solo per il collega che hai schierato, dopo aver confermato la squadra.</p>
        ${mine || !isMaster ? h('lock-simple-open', 'La tua regola segreta') + mineHtml : ''}
        ${othersHtml}`);
    };
  })();

  // ============================================================
  // 62. Regolamento e Secret Rules: navigazione più piacevole
  //     barra fissa con la sezione accesa, fisarmonica morbida, tasto "Torna su", buste che rispondono
  // ============================================================
  (function regoleNav() {
    const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const active = () => {
      const t = window.app && window.app.currentTab;
      return (t === 'regolamento' || t === 'secret') && !document.documentElement.classList.contains('qs-chat-lock');
    };
    const headBottom = () => {
      const h = document.querySelector('.qs-header');
      if (!h) return 0;
      const pos = getComputedStyle(h).position;
      return (pos === 'sticky' || pos === 'fixed') ? Math.max(0, h.getBoundingClientRect().bottom) : 0;
    };
    const navTop = () => {
      const n = document.querySelector('.qs-nav');
      if (!n || innerWidth >= 900) return innerHeight;
      return n.getBoundingClientRect().top;
    };

    // "Torna su": un solo tasto, sopra la barra in basso, solo in queste due pagine e solo dopo aver scorso
    let topBtn = null;
    const ensureTop = () => {
      if (topBtn) return topBtn;
      topBtn = document.createElement('button');
      topBtn.type = 'button';
      topBtn.className = 'qs-rb-top';
      topBtn.setAttribute('aria-label', 'Torna su');
      topBtn.innerHTML = app.qsIcon ? app.qsIcon('arrow-up', 'bold') : '↑';
      topBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' });
        const h = document.querySelector(`#tab-${app.currentTab} .qs-section-title`);
        if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      });
      document.body.appendChild(topBtn);
      return topBtn;
    };

    let ticking = false;
    const update = () => {
      ticking = false;
      if (!window.app || !document.body) return;                 // il sito non è ancora pronto
      const on = active();
      const btn = ensureTop();
      btn.classList.toggle('is-on', on && scrollY > 500);
      if (!on) return;
      const root = document.querySelector('#tab-regolamento .qs-rules');
      if (!root || app.currentTab !== 'regolamento') return;
      const bar = root.querySelector('.qs-rb-bar');
      // altezza della testata quando è visibile: la barra sta sotto di lei e, quando sul telefono la testata
      // si nasconde scendendo, sale insieme a lei con la stessa animazione (CSS), senza aspettare lo scroll
      const hd = document.querySelector('.qs-header');
      const hs = hd ? getComputedStyle(hd).position : '';
      const headH = hd && (hs === 'sticky' || hs === 'fixed') ? hd.offsetHeight : 0;
      root.style.setProperty('--qs-rb-head', `${headH}px`);
      const barB = bar ? bar.getBoundingClientRect().bottom : headH;
      root.style.setProperty('--qs-rb-off', `${Math.round((bar ? bar.offsetHeight : 0) + headH + 10)}px`);
      if (bar) bar.classList.toggle('is-stuck', scrollY > 40 && bar.getBoundingClientRect().top <= headBottom() + 1);
      // la sezione "in cui sei": l'ultima il cui titolo è salito sotto la barra
      let here = '';
      root.querySelectorAll('.qs-rb-sec[id]').forEach(sec => {
        // stessa soglia del salto (scroll-margin = testata + barra + 10), così dopo un salto si accende la sezione giusta
        if (sec.offsetParent && sec.getBoundingClientRect().top <= Math.max(barB, headH + (bar ? bar.offsetHeight : 0)) + 24) here = sec.id;
      });
      root.querySelectorAll('.qs-rule-jump').forEach(b => {
        const isHere = b.dataset.sec === here;
        b.classList.toggle('is-here', isHere);
        if (isHere) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
    };
    const kick = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick);
    const baseSwitch = P.switchTab;
    if (baseSwitch) P.switchTab = function () { const r = baseSwitch.apply(this, arguments); setTimeout(kick, 60); return r; };
    const baseReg = P.qsRenderRegolamento;
    P.qsRenderRegolamento = function () { const r = baseReg.apply(this, arguments); setTimeout(kick, 0); return r; };
    // il salto porta il titolo appena sotto la barra fissa (scroll-margin nel CSS usa --qs-rb-off)
    const baseJump = P.qsScrollToRule;
    P.qsScrollToRule = function (id) { update(); return baseJump.apply(this, arguments); };

    // fisarmonica: si apre e si chiude scorrendo, e quando si apre la porta in vista
    P.qsRbFoldTap = function (ev, summary) {
      const d = summary && summary.parentElement;
      const list = d && d.querySelector('.qs-rb-list');
      if (!d || !list || reduce() || !list.animate) return;          // senza animazioni: comportamento normale
      ev.preventDefault();
      if (d._qsAnim) d._qsAnim.cancel();
      const ease = 'cubic-bezier(.2,.8,.2,1)';
      list.style.overflow = 'hidden';
      if (!d.open) {
        d.open = true;
        const h = list.offsetHeight;
        const a = d._qsAnim = list.animate([{ height: '0px', opacity: 0 }, { height: `${h}px`, opacity: 1 }], { duration: 260, easing: ease });
        a.onfinish = () => {
          d._qsAnim = null; list.style.overflow = '';
          const over = d.getBoundingClientRect().bottom - (navTop() - 12);
          if (over > 0) window.scrollBy({ top: Math.min(over, d.getBoundingClientRect().top - headBottom() - 90), behavior: 'smooth' });
        };
      } else {
        const h = list.offsetHeight;
        const a = d._qsAnim = list.animate([{ height: `${h}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 200, easing: ease });
        a.onfinish = () => { d._qsAnim = null; d.open = false; list.style.overflow = ''; };
      }
    };

    // busta chiusa: il lucchetto si scuote e un avviso dice come aprirla
    P.qsRbEnvTap = function (btn) {
      if (!btn) return;
      btn.classList.remove('is-shake'); void btn.offsetWidth; btn.classList.add('is-shake');
      if (this.playSound) this.playSound('click');
      const now = Date.now();
      if (this._qsEnvToastAt && now - this._qsEnvToastAt < 1200 && this._qsEnvToastName === btn.dataset.name) return;
      this._qsEnvToastAt = now; this._qsEnvToastName = btn.dataset.name;
      this.showToast(`🔒 Schiera ${this.escapeHtml(btn.dataset.name || 'questo collega')} e conferma la squadra per leggere la sua regola.`, 'info');
    };
  })();

  // ============================================================
  // 63. Lucine di Natale sul palco dell'Avvento: si accendono una a una entrando in Evento,
  //     ogni tanto un'onda di luce corre lungo il filo (CSS, con --i), e al tocco una lucina
  //     lampeggia, la luce passa alle vicine e il filo dondola
  // ============================================================
  (function lucineVive() {
    const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const SVGNS = 'http://www.w3.org/2000/svg';
    // numera lampadine, aloni, riflessi e veli (stesso ordine) e aggiunge un'area di tocco più grande
    const index = lights => {
      lights.querySelectorAll('.lb').forEach((g, i) => {
        g.style.setProperty('--i', i); g.dataset.i = i;
        if (!g.querySelector('.hit')) {
          const e = g.querySelector('.glass');
          if (!e) return;
          const c = document.createElementNS(SVGNS, 'circle');
          c.setAttribute('class', 'hit'); c.setAttribute('r', '15');
          c.setAttribute('cx', e.getAttribute('cx')); c.setAttribute('cy', e.getAttribute('cy'));
          g.appendChild(c);
        }
      });
      lights.querySelectorAll(':scope > .halo').forEach((h, i) => h.style.setProperty('--i', i));
      const stage = lights.parentElement;
      if (stage) {
        stage.querySelectorAll(':scope > .qs-xmas-stagelight .qs-xmas-refl').forEach((r, i) => r.style.setProperty('--i', i));
        stage.querySelectorAll(':scope > .qs-xmas-cap .qs-xmas-caplight span').forEach((r, i) => r.style.setProperty('--i', i));
      }
    };
    // le lucine vengono ridisegnate (larghezza dello schermo): si rinumerano ogni volta
    let queued = false;
    const reindexAll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; document.querySelectorAll('.qs-adv-stage > .qs-xmas-lights').forEach(index); });
    };
    if (window.MutationObserver) {
      new MutationObserver(muts => {
        if (muts.some(m => m.target.nodeType === 1 && (m.target.closest('.qs-xmas-lights, .qs-xmas-stagelight, .qs-xmas-caplight')
          || [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches('.qs-xmas-lights, .qs-adv-stage') || (n.querySelector && n.querySelector('.qs-xmas-lights')))))))
          reindexAll();
      }).observe(document.documentElement, { childList: true, subtree: true });
    }

    // accensione una a una (una volta per ogni ingresso in Evento)
    const boot = () => {
      if (reduce()) return;
      document.querySelectorAll('.qs-adv-stage.qs-xmas-decked').forEach(stage => {
        const lights = stage.querySelector(':scope > .qs-xmas-lights');
        if (!lights || !lights.querySelector('.lb')) return;
        index(lights);
        const n = lights.querySelectorAll('.lb').length;
        stage.classList.remove('qs-lights-boot'); void stage.offsetWidth; stage.classList.add('qs-lights-boot');
        clearTimeout(stage._qsBootT);
        stage._qsBootT = setTimeout(() => stage.classList.remove('qs-lights-boot'), n * 70 + 1000);
      });
    };
    const later = () => setTimeout(boot, 420);   // dopo che il palco è entrato e le lucine sono state allargate
    const baseSwitch = P.switchTab;
    if (baseSwitch) P.switchTab = function (tab) {
      const was = this.currentTab;
      const r = baseSwitch.apply(this, arguments);
      if (tab === 'evento' && was !== 'evento' && this.currentTab === 'evento') later();
      return r;
    };
    window.addEventListener('load', () => { if (window.app && window.app.currentTab === 'evento') later(); });

    // al tocco: lampo, la luce passa alle vicine, il filo dondola
    document.addEventListener('click', e => {
      const g = e.target.closest && e.target.closest('.qs-xmas-lights .lb');
      if (!g) return;
      const lights = g.closest('.qs-xmas-lights');
      const all = [...lights.querySelectorAll('.lb')];
      const i = all.indexOf(g);
      const flash = el => { if (!el) return; el.classList.remove('is-flash'); void el.getBoundingClientRect(); el.classList.add('is-flash'); setTimeout(() => el.classList.remove('is-flash'), 480); };
      if (reduce()) { flash(g); return; }
      for (let d = 0; d <= 5; d++) setTimeout(() => { flash(all[i - d]); if (d) flash(all[i + d]); }, d * 75);
      lights.classList.remove('is-sway'); void lights.offsetWidth; lights.classList.add('is-sway');
      clearTimeout(lights._qsSwayT); lights._qsSwayT = setTimeout(() => lights.classList.remove('is-sway'), 1300);
      if (window.app && app.playSound) app.playSound('click');
    });
  })();

  // ============================================================
  // 64. Avvento: caselle aperte come le chiuse (numero grande al centro, emoji colorata sotto,
  //     dietro l'emoji del giorno e qualche emoji di Natale sbiadite come neve), neve che cade
  //     nel riquadro del calendario, anche le regole degli allenatori si scelgono e si segnalano
  //     (Segnala già compilato), pallini che non perdono il tocco mentre la casella scorre
  // ============================================================
  (function avventoAperte() {
    const XMAS = ['🎄', '⭐', '🎁', '❄️', '🔔', '🍪', '🧦', '☃️'];
    const SPOTS = [[12, 22, 15, -14], [70, 16, 13, 12], [24, 62, 13, 10], [78, 58, 16, -8], [48, 84, 12, 6]];
    const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const FLAKE = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2.2 2.2M12 2l2.2 2.2M12 22l-2.2-2.2M12 22l2.2-2.2M3.3 7l.8 3M3.3 7l3-.8M20.7 17l-.8-3M20.7 17l-3 .8M3.3 17l3 .8M3.3 17l.8-3M20.7 7l-3-.8M20.7 7l-.8 3"/></svg>';

    const baseRender = P.qsRenderAdvent;
    if (baseRender) P.qsRenderAdvent = function (root) {
      const out = baseRender.apply(this, arguments);
      const scope = root || document;
      // caselle aperte: emoji sbiadite dietro
      scope.querySelectorAll('.qs-adv-door:not(.qs-adv-door--locked):not(.qs-adv-door--new)').forEach(door => {
        if (door.querySelector('.qs-adv-door-bg')) return;
        const n = Number(((door.querySelector('.qs-adv-num') || {}).textContent || '').trim()) || 1;
        const ic = ((door.querySelector('.qs-adv-door-icon') || {}).textContent || '🎄').trim();
        const bg = SPOTS.map(([x, y, sz, rot], k) => {
          const e = (k === 0 || k === 3) ? ic : XMAS[(n * 3 + k) % XMAS.length];
          return `<i style="left:${x}%;top:${y}%;font-size:${sz}px;transform:translate(-50%,-50%) rotate(${rot}deg)">${e}</i>`;
        }).join('');
        door.insertAdjacentHTML('afterbegin', `<span class="qs-adv-door-bg" aria-hidden="true">${bg}</span>`);
      });
      // neve che cade nel riquadro, come nella finestra della casella
      const stage = scope.querySelector ? scope.querySelector('.qs-adv-stage') : null;
      if (stage && !reduce() && !stage.querySelector(':scope > .qs-adv-snowfall')) {
        let html = '';
        for (let k = 0; k < 12; k++) {
          const x = (k * 37 + 7) % 96, sz = [9, 13, 16][k % 3], dur = [9, 7, 6][k % 3] + (k % 4) * .7, del = -((k * 1.9) % 8);
          html += `<span style="left:${x}%;width:${sz}px;height:${sz}px;opacity:${[.45, .7, .85][k % 3]};animation-duration:${dur}s;animation-delay:${del.toFixed(1)}s;--sw:${k % 2 ? 7 : -7}px">${FLAKE}</span>`;
        }
        stage.insertAdjacentHTML('afterbegin', `<span class="qs-adv-snowfall qs-advx-flakes" aria-hidden="true">${html}</span>`);
      }
      return out;
    };

    // regola per gli allenatori: gli allenatori sono anche colleghi, quindi si sceglie fra loro (tu già spuntato)
    const baseSend = P.qsSendAdventProof;
    if (baseSend) P.qsSendAdventProof = function (day, actionId) {
      const out = baseSend.apply(this, arguments);
      const m = document.getElementById('newReportModal');
      if (!m || !m.classList.contains('active') || !actionId) return out;
      const d = this.getAdventDayConfig(day);
      const a = d && toList(d.actions).find(x => x.id === actionId);
      if (!a || a.target !== 'coach') return out;
      const norm = v => String(v || '').trim().toLowerCase();
      const names = toList(a.allowedIds).map(norm);
      const allowed = names.length ? COLLEGHI.filter(c => names.includes(norm(c.nome))).map(c => c.id) : null;
      this._qsAllowedIds = allowed && allowed.length ? allowed : null;
      const me = COLLEGHI.find(c => norm(c.nome) === norm(this.currentUser && this.currentUser.username));
      this._selectedReportCharIds = me && (!this._qsAllowedIds || this._qsAllowedIds.includes(me.id)) ? [me.id] : [];
      this.qsPickKind('col');
      const note = document.getElementById('qsAdvPrefill');
      if (note) {
        const who = this._selectedReportCharIds.map(id => (this.qsFindCharacter(id) || {}).nome).filter(Boolean);
        note.innerHTML = `${this.qsIcon('gift', 'fill')}<span>Dalla <b>casella ${Number(d.day)}</b>: titolo, punti (${this.escapeHtml(QSLogic.formatPoints(Number(a.pt) || 0))})${who.length ? ` e ${this.escapeHtml(who.join(', '))}` : ''} già inseriti. È una regola per gli allenatori: i punti li dà il Master. Racconta cosa è successo${/foto/i.test(a.label + ' ' + (d.desc || '')) ? ' e aggiungi la foto' : ''}.</span>`;
      }
      if (this.qsStepSummaries) try { this.qsStepSummaries(); } catch (e) {}
      return out;
    };

    // pallini: se la casella sta ancora scorrendo, il tocco aspetta invece di perdersi
    P.qsAdvSwipeTo = function (to) {
      const body = document.getElementById('adventDayModalBody');
      if (!body) return;
      to = Number(to);
      if (this._qsAdvBusy) { clearTimeout(this._qsAdvWaitT); this._qsAdvWaitT = setTimeout(() => this.qsAdvSwipeTo(to), 90); return; }
      const cur = Number(body.dataset.qsDay) || 0;
      if (!to || to === cur) return;
      body.dataset[to > cur ? 'qsNext' : 'qsPrev'] = to;
      this.qsAdvSwipeGo(to > cur ? 1 : -1);
    };
    // trascinare mentre la casella scorre non deve mescolare le due animazioni
    const modal = document.getElementById('adventDayModal');
    if (modal) modal.addEventListener('pointerdown', e => { if (window.app && app._qsAdvBusy) e.stopImmediatePropagation(); }, true);
  })();

  // ============================================================
  // 65. Riquadro dell'Avvento più natalizio: stelline dorate che brillano nel cielo blu
  //     (il cappello sul titolo è stato provato e tolto)
  // ============================================================
  (function avventoNatalizio() {
    const STARS = [[8, 18, 12, 0], [22, 46, 9, 1.4], [90, 30, 13, .6], [80, 62, 9, 2.1], [14, 78, 10, 2.8], [64, 12, 8, 1.1], [94, 84, 10, 3.3], [40, 8, 9, 2.5]];
    const STAR = '<svg viewBox="0 0 24 24"><path d="M12 0c.8 6.6 4.6 10.6 12 12-7.4 1.4-11.2 5.4-12 12-.8-6.6-4.6-10.6-12-12C7.4 10.6 11.2 6.6 12 0z"/></svg>';
    const base = P.qsRenderAdvent;
    if (base) P.qsRenderAdvent = function (root) {
      const out = base.apply(this, arguments);
      const scope = root || document;
      const stage = scope.querySelector ? scope.querySelector('.qs-adv-stage') : null;
      if (!stage) return out;
      if (!stage.querySelector(':scope > .qs-adv-stars')) {
        const html = STARS.map(([x, y, sz, d]) => `<span style="left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;animation-delay:-${d}s">${STAR}</span>`).join('');
        stage.insertAdjacentHTML('afterbegin', `<span class="qs-adv-stars" aria-hidden="true">${html}</span>`);
      }
      return out;
    };
  })();

  // ============================================================
  // 66. Home più chiara: prima le cose da fare (posizione → da votare → Evento → Dal Master →
  //     Cos'è successo → Squadra → Classifica; poi: Cos'è successo prima di Dal Master), "Dal Master" a tendina, "Cos'è successo" con 2 righe
  //     e "Mostra altre", "Dall'ultima visita" a tendina anche sul telefono, un colore per ogni parte
  // ============================================================
  (function homeChiara() {
    // ordine: "Cos'è successo" si costruisce dopo gli avvisi (così anche l'entrata a cascata segue il nuovo ordine)
    const baseFeed = P.qsHomeFeed;
    P.qsHomeFeed = function (step) {
      this._qsFeedLater = () => baseFeed.call(this, step);
      return '';
    };
    const baseNotices = P.qsHomeNotices;
    P.qsHomeNotices = function (step) {
      const html = baseNotices.apply(this, arguments);
      const later = this._qsFeedLater; this._qsFeedLater = null;
      return (later ? later() : '') + html;
    };

    const SEC = { "Cos'è successo": 'feed', 'Evento': 'event', 'Dal Master': 'master', 'La tua squadra': 'squad', 'Classifica': 'board' };
    const FEED_SHOW = 2;
    const baseHome = P.renderHome;
    P.renderHome = function () {
      const out = baseHome.apply(this, arguments);
      const home = document.querySelector('#tab-home .qs-home');
      if (!home) return out;
      // un colore per ogni parte
      home.querySelectorAll('.qs-home-h').forEach(h => {
        const t = ((h.querySelector('h3') || {}).textContent || '').trim();
        if (SEC[t]) h.dataset.sec = SEC[t];
      });
      // il riquadro dell'evento si spiega da solo: via il titolo "Evento"
      const evH = home.querySelector('.qs-home-h[data-sec="event"]');
      if (evH) evH.remove();
      // "Vedi tutto" di Cos'è successo: apre la Bacheca su "Tutte", alle segnalazioni già decise
      const feedLink = home.querySelector('.qs-home-h[data-sec="feed"] .qs-home-link');
      if (feedLink) {
        feedLink.setAttribute('onclick', 'app.qsHomeSeeDecided()');
        feedLink.setAttribute('aria-label', 'Tutte le segnalazioni approvate e rifiutate, in Bacheca');
      }
      // "Cos'è successo": le ultime 2, le altre sotto "Mostra altre"
      const feed = home.querySelector('.qs-feed--ux');
      if (feed) {
        const rows = [...feed.children];
        const extra = rows.length - FEED_SHOW;
        if (extra > 0) {
          const open = !!this._qsFeedMore;
          feed.id = 'qsHomeFeedList';
          feed.classList.add('qs-feed--fold');
          feed.classList.toggle('is-open', open);
          rows.forEach((li, k) => { if (k >= FEED_SHOW) li.classList.add('qs-feed-more'); });
          feed.insertAdjacentHTML('afterend', `<button type="button" class="qs-feed-morebtn" aria-expanded="${open}" aria-controls="qsHomeFeedList" onclick="app.qsFeedMoreToggle(this)">`
            + `<span>${open ? 'Mostra meno' : `Mostra altre ${extra}`}</span>${this.qsIcon('caret-down', 'bold')}</button>`);
        }
      }
      // "Dal Master": si vedono tipo, data e titolo; il testo e i tasti si aprono col tocco
      const card = home.querySelector('.qs-notice:not(.qs-notice--compact)');
      if (card && !card.querySelector('.qs-notice-fold-head')) {
        const top = card.querySelector('.qs-notice-top'), title = card.querySelector('.qs-notice-title');
        const rest = [...card.children].filter(c => c !== top && c !== title);
        if (top && title && rest.length) {
          const open = !!this._qsNoticeFold;
          const head = document.createElement('button');
          head.type = 'button';
          head.className = 'qs-notice-fold-head';
          head.setAttribute('aria-expanded', String(open));
          head.setAttribute('aria-controls', 'qsNoticeFoldBody');
          head.setAttribute('onclick', 'app.qsNoticeFoldToggle(this)');
          head.append(top, title);
          const fullTxt = card.querySelector('.qs-notice-text');
          if (fullTxt) head.insertAdjacentHTML('beforeend', `<span class="qs-notice-preview" aria-hidden="true">${this.escapeHtml(fullTxt.textContent)}</span>`);
          head.insertAdjacentHTML('beforeend', `<span class="qs-notice-fold-hint"><span>${open ? 'Chiudi' : "Leggi l'avviso"}</span>${this.qsIcon('caret-down', 'bold')}</span>`);
          // "Nuovo": avviso degli ultimi 10 giorni che non hai ancora aperto
          const first = toList(this.getData('fanta_notices')).filter(n => n && n.tipo !== 'RISULTATO SEGNALAZIONE')[0];
          const nid = first ? String(first.id || 0) : '';
          const t = first && this.qsParseItDate ? this.qsParseItDate(first.data) : 0;
          let seen = [];
          try { seen = JSON.parse(localStorage.getItem('qs_notice_seen') || '[]'); } catch (e) { seen = []; }
          if (nid && t && Date.now() - t < 10 * 864e5 && !seen.includes(nid) && !open) {
            title.insertAdjacentHTML('afterbegin', '<span class="qs-notice-new">Nuovo</span>');
          }
          head.dataset.nid = nid;
          const body = document.createElement('div');
          body.className = 'qs-notice-fold-body'; body.id = 'qsNoticeFoldBody';
          const inner = document.createElement('div');
          rest.forEach(c => inner.appendChild(c));
          body.appendChild(inner);
          card.append(head, body);
          card.classList.add('qs-notice--fold');
          card.classList.toggle('is-open', open);
          // aperto, il testo si legge tutto: "Leggi tutto" non serve più
          const txt = inner.querySelector('.qs-notice-text'); if (txt) txt.classList.remove('is-clamped');
          inner.querySelectorAll('.qs-textlink:not(.qs-notice-more)').forEach(b => b.remove());
          // "Avvisi precedenti" sempre in vista, sotto la scheda
          const prev = inner.querySelector('.qs-notice-more');
          if (prev) {
            const row = document.createElement('div');
            row.className = 'qs-notice-prev';
            row.appendChild(prev);
            card.after(row);
          }
          const acts = inner.querySelector('.qs-notice-actions');
          if (acts && !acts.querySelector('button')) acts.remove();
          if (!open) inner.querySelectorAll('button, a').forEach(b => b.setAttribute('tabindex', '-1'));
        }
      }
      // ("Dall'ultima visita" a tendina sempre visibile: provato e tolto, è tornata quella di prima)
      return out;
    };

    // Riga di "Cos'è successo": sotto il titolo chi prende i punti e quando ("Pittores · oggi")
    const baseFeedReport = P.qsHomeFeedReport;
    P.qsHomeFeedReport = function (r) {
      const html = baseFeedReport.apply(this, arguments);
      try {
        const tpl = document.createElement('template');
        tpl.innerHTML = html.trim();
        const line = tpl.content.querySelector('.qs-feed-text > span');
        if (!line) return html;
        const ids = toList(r.personaggiIds).length ? toList(r.personaggiIds) : [r.personaggioId];
        const names = ids.map(id => this.qsFindCharacter(id)).filter(Boolean).map(c => c.nome || c.name).filter(Boolean);
        const who = names.length > 2 ? `${names[0]} e altri ${names.length - 1}` : names.join(' e ');
        const when = r.data && this.qsFriendlyDate ? this.qsFriendlyDate(r.data) : '';
        const com = line.querySelector('.qs-feed-com');
        const ok = r.stato === 'approvata';
        const parts = [];
        if (!ok) parts.push('<em class="qs-feed-state">Rifiutata</em>');
        if (who) parts.push(`<b class="qs-feed-who">${this.escapeHtml(who)}</b>`);
        if (when) parts.push(this.escapeHtml(when));
        if (!parts.length) return html;
        line.innerHTML = parts.join(' · ') + (com ? ' · ' + com.outerHTML : '');
        return tpl.innerHTML;
      } catch (e) { return html; }
    };
    P.qsFeedMoreToggle = function (btn) {
      const list = document.getElementById('qsHomeFeedList');
      if (!list) return;
      this._qsFeedMore = !list.classList.contains('is-open');
      list.classList.toggle('is-open', this._qsFeedMore);
      btn.setAttribute('aria-expanded', String(this._qsFeedMore));
      const n = list.querySelectorAll('.qs-feed-more').length;
      btn.querySelector('span').textContent = this._qsFeedMore ? 'Mostra meno' : `Mostra altre ${n}`;
    };
    P.qsNoticeFoldToggle = function (btn) {
      const card = btn.closest('.qs-notice--fold');
      if (!card) return;
      this._qsNoticeFold = !card.classList.contains('is-open');
      card.classList.toggle('is-open', this._qsNoticeFold);
      btn.setAttribute('aria-expanded', String(this._qsNoticeFold));
      if (this._qsNoticeFold) {
        const nb = card.querySelector('.qs-notice-new'); if (nb) nb.remove();
        try {
          const seen = JSON.parse(localStorage.getItem('qs_notice_seen') || '[]');
          if (btn.dataset.nid && !seen.includes(btn.dataset.nid)) { seen.push(btn.dataset.nid); localStorage.setItem('qs_notice_seen', JSON.stringify(seen.slice(-40))); }
        } catch (e) {}
      }
      const hint = btn.querySelector('.qs-notice-fold-hint > span');
      if (hint) hint.textContent = this._qsNoticeFold ? 'Chiudi' : "Leggi l'avviso";
      card.querySelectorAll('.qs-notice-fold-body button, .qs-notice-fold-body a').forEach(b => {
        if (this._qsNoticeFold) b.removeAttribute('tabindex'); else b.setAttribute('tabindex', '-1');
      });
    };
  })();

  // ============================================================
  // 67. Tasto evento in Home con la grafica dell'evento ("tema"), cambiabile.
  //     Temi: "natale" (blu notte, neve, stelline), "capodanno" (notte, oro e fuochi d'artificio),
  //     "verde" (countdown), "base" (quello di sempre).
  //     L'evento sceglie il tema con  tema: "verde"  (se manca: Avvento → natale, il resto → base).
  //     Altri eventi, per esempio un countdown, si aggiungono in data.js con  const EXTRA_EVENTS = [ … ]:
  //       { id: "doomsday", type: "countdown", active: true, tema: "verde",
  //         titolo: "Avengers: Doomsday", countdownTo: "2026-12-18T00:00:00",
  //         logo: "img/logo-evento.png",  // immagine sullo sfondo (facoltativa)
  //         bgLetter: "A",                // se non c'è il logo: una lettera grande sullo sfondo
  //         fineTesto: "È uscito!" }      // cosa scrivere quando il timer arriva a zero
  // ============================================================
  (function eventoTemi() {
    const THEMES = ['natale', 'capodanno', 'verde', 'base'];
    const themeOf = ev => {
      const t = String(ev && (ev.tema || ev.homeTheme) || '').toLowerCase();
      if (THEMES.includes(t)) return t;
      return ev && ev.type === 'advent' ? 'natale' : 'base';
    };
    const FLAKE = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2.2 2.2M12 2l2.2 2.2M12 22l-2.2-2.2M12 22l2.2-2.2M3.3 7l.8 3M3.3 7l3-.8M20.7 17l-.8-3M20.7 17l-3 .8M3.3 17l3 .8M3.3 17l.8-3M20.7 7l-3-.8M20.7 7l-.8 3"/></svg>';
    const STAR = '<svg viewBox="0 0 24 24"><path d="M12 0c.8 6.6 4.6 10.6 12 12-7.4 1.4-11.2 5.4-12 12-.8-6.6-4.6-10.6-12-12C7.4 10.6 11.2 6.6 12 0z"/></svg>';
    const STARS = [[6, 22, 10, 0], [30, 80, 8, 1.4], [58, 16, 9, .6], [72, 74, 8, 2.1], [44, 40, 7, 2.8], [86, 50, 10, 3.3]];
    const calm = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const deco = function (ev, theme) {
      if (theme === 'natale') {
        let flakes = '';
        if (!calm()) for (let k = 0; k < 10; k++) {
          const x = (k * 37 + 5) % 96, sz = [8, 11, 14][k % 3], dur = [8, 6.5, 5.5][k % 3] + (k % 4) * .6, del = -((k * 1.7) % 7);
          flakes += `<span style="left:${x}%;width:${sz}px;height:${sz}px;opacity:${[.4, .65, .8][k % 3]};animation-duration:${dur}s;animation-delay:${del.toFixed(1)}s;--sw:${k % 2 ? 6 : -6}px">${FLAKE}</span>`;
        }
        const stars = STARS.map(([x, y, sz, d]) => `<i style="left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;animation-delay:-${d}s">${STAR}</i>`).join('');
        return `<span class="qs-evt-deco" aria-hidden="true"><span class="qs-evt-stars">${stars}</span><span class="qs-evt-snow">${flakes}</span></span>`;
      }
      if (theme === 'capodanno') {
        // l'anno grande in trasparenza, stelline d'oro e tre fuochi che scoppiano a turno
        const year = new Date(Date.parse(ev.countdownTo) || Date.now()).getFullYear();
        const stars = STARS.map(([x, y, sz, d]) => `<i style="left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;animation-delay:-${d}s">${STAR}</i>`).join('');
        let fw = '';
        if (!calm()) [[16, 28, '#ffd23f', 0], [82, 22, '#ff8fd6', 1.1], [64, 70, '#8fd3ff', 2.2]].forEach(([x, y, c, d]) => {
          let sparks = '';
          for (let k = 0; k < 10; k++) sparks += `<i style="transform:rotate(${k * 36}deg) translateY(-22px)"></i>`;
          fw += `<span class="qs-ny-fw" style="left:${x}%;top:${y}%;--c:${c};animation-delay:${d}s">${sparks}</span>`;
        });
        return `<span class="qs-evt-deco" aria-hidden="true"><b class="qs-ny-year">${year}</b><span class="qs-evt-stars">${stars}</span>${fw}</span>`;
      }
      // logo: un file del sito (es. "img/logo-evento.png") oppure un link https
      const logo = logoOf.call(this, ev);
      if (logo) return `<span class="qs-evt-deco" aria-hidden="true"><img class="qs-evt-logo" src="${this.escapeHtml(logo)}" alt=""></span>`;
      if (ev.bgLetter) return `<span class="qs-evt-deco" aria-hidden="true"><b class="qs-evt-letter">${this.escapeHtml(String(ev.bgLetter).slice(0, 2))}</b></span>`;
      return '';
    };
    const pad = n => String(n).padStart(2, '0');
    const parts = ms => {
      const s = Math.max(0, Math.floor(ms / 1000));
      return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
    };
    const UNITS = ['giorni', 'ore', 'min', 'sec'];
    const digits = str => [...str].map(c => `<i class="qs-cd-d" data-d="${c}"><span>${c}</span></i>`).join('');
    // una cifra cambia: la vecchia scende e sparisce, la nuova arriva dall'alto
    const setDigits = (b, str) => {
      const ds = b.querySelectorAll('.qs-cd-d');
      if (ds.length !== str.length) { b.innerHTML = digits(str); return; }
      [...str].forEach((c, k) => {
        const d = ds[k];
        if (d.dataset.d === c) return;
        d.innerHTML = calm() ? `<span>${c}</span>` : `<span class="is-out">${d.dataset.d}</span><span class="is-in">${c}</span>`;
        d.dataset.d = c;
      });
    };
    const timerHtml = function (ev) {
      const t = Date.parse(ev.countdownTo);
      if (!t) return '';
      if (t <= Date.now()) return `<span class="qs-evt-done">${this.escapeHtml(ev.fineTesto || 'Ci siamo!')}</span>`;
      const p = parts(t - Date.now());
      return `<span class="qs-evt-timer" data-qs-cd="${t}" data-qs-cd-end="${this.escapeHtml(ev.fineTesto || 'Ci siamo!')}" role="timer" aria-label="Mancano ${p[0]} giorni e ${p[1]} ore">`
        + p.map((v, k) => `<span><b>${digits(k ? pad(v) : String(v))}</b><small>${UNITS[k]}</small></span>`).join('') + '</span>';
    };
    const logoOf = function (ev) {
      const raw = String(ev.logo || '').trim();
      return /^(?!\/\/)[\w\-./]+\.(png|jpe?g|webp|gif|svg)$/i.test(raw) && !raw.includes('..') ? raw
        : (raw && this.safeImageUrl ? this.safeImageUrl(raw) : '');
    };
    const countdownCard = function (ev) {
      const theme = themeOf(ev);
      const title = this.escapeHtml(ev.titolo || 'Countdown');
      const inner = `
          ${deco.call(this, ev, theme)}
          <span class="qs-badge-sticker qs-event-hero-live">${this.qsIcon('timer', 'fill')} Countdown</span>
          <span class="qs-event-row-txt">
            <span class="qs-event-row-title">${title}</span>
            ${ev.sottotitolo ? `<span class="qs-event-row-prog">${this.escapeHtml(ev.sottotitolo)}</span>` : ''}
            ${timerHtml.call(this, ev)}
          </span>`;
      return ev.tab
        ? `<button type="button" class="qs-event-hero qs-event-row qs-evt qs-evt--${theme} qs-evt--cd" onclick="app.switchTab('${this.escapeHtml(ev.tab)}')" aria-label="${title}">${inner}<span class="qs-event-row-go" aria-hidden="true">${this.qsIcon('arrow-right')}</span></button>`
        : `<div class="qs-event-hero qs-event-row qs-evt qs-evt--${theme} qs-evt--cd" role="group" aria-label="${title}">${inner}</div>`;
    };
    const extraEvents = () => {
      let list = [];
      try { if (typeof EXTRA_EVENTS !== 'undefined') list = list.concat(toList(EXTRA_EVENTS)); } catch (e) {}
      if (window.QS_EXTRA_EVENTS) list = list.concat(toList(window.QS_EXTRA_EVENTS));
      // nascondiDopo: passata quella data il riquadro sparisce da solo
      return list.filter(e => e && e.active !== false && !(Date.parse(e.nascondiDopo) <= Date.now()));
    };

    const baseCard = P.qsHomeEventCard;
    P.qsHomeEventCard = function () {
      let html = baseCard.apply(this, arguments) || '';
      if (html && typeof CURRENT_EVENT !== 'undefined') {
        const theme = themeOf(CURRENT_EVENT);
        html = html.replace('class="qs-event-hero qs-event-row"', `class="qs-event-hero qs-event-row qs-evt qs-evt--${theme}"`);
        const d = deco.call(this, CURRENT_EVENT, theme);
        if (d) html = html.replace(/(<button[^>]*qs-evt[^>]*>)/, `$1${d}`);
      }
      const extra = extraEvents().map(ev => ev.type === 'countdown' || ev.countdownTo ? countdownCard.call(this, ev) : '').join('');
      return html + extra;
    };

    // il timer scorre ogni secondo (solo se si vede)
    setInterval(() => {
      document.querySelectorAll('.qs-evt-timer[data-qs-cd]').forEach(el => {
        if (!el.offsetParent) return;
        const left = Number(el.dataset.qsCd) - Date.now();
        if (left <= 0) { el.outerHTML = `<span class="qs-evt-done">${el.dataset.qsCdEnd}</span>`; return; }
        const p = parts(left);
        el.querySelectorAll('b').forEach((b, k) => setDigits(b, k ? pad(p[k]) : String(p[k])));
        el.setAttribute('aria-label', `Mancano ${p[0]} giorni e ${p[1]} ore`);
      });
    }, 1000);
  })();

  // ============================================================
  // 68. La pagina Evento usa lo stesso tema del tasto in Home: il riquadro principale (il "palco")
  //     prende la grafica dell'evento. Natale = blu notte che sfuma verso il blu chiaro, con neve e stelline.
  //     Per cambiare grafica all'evento basta  tema: "natale" | "verde" | "base"  in CURRENT_EVENT.
  // ============================================================
  (function eventoPalcoTema() {
    const THEMES = ['natale', 'verde', 'base'];
    P.qsEventTheme = function (ev) {
      ev = ev || (typeof CURRENT_EVENT !== 'undefined' ? CURRENT_EVENT : null);
      const t = String(ev && (ev.tema || ev.homeTheme) || '').toLowerCase();
      if (THEMES.includes(t)) return t;
      return ev && ev.type === 'advent' ? 'natale' : 'base';
    };
    const paint = function (scope) {
      const theme = this.qsEventTheme();
      (scope && scope.querySelectorAll ? scope : document).querySelectorAll('.qs-adv-stage').forEach(st => {
        THEMES.forEach(t => st.classList.toggle(`qs-evt-stage--${t}`, t === theme));
        st.classList.add('qs-evt-stage');
      });
    };
    const base = P.qsRenderAdvent;
    if (base) P.qsRenderAdvent = function (root) {
      const out = base.apply(this, arguments);
      paint.call(this, root);
      return out;
    };
  })();

  // ============================================================
  // 70. Menu impostazioni: testata "⚙ Impostazioni" a sinistra e X a destra (via la lineetta, che resta
  //     invisibile: il menu si trascina ancora dalla testata); nella scheda profilo il nome è bianco e
  //     leggibile, e posto e punti diventano due numeri grandi a destra (al posto di "9° posto · 25 punti").
  // ============================================================
  (function menuImpostazioni() {
    const addTitle = () => {
      const top = document.querySelector('#appDrawer .qs-menu-top');
      if (!top || top.querySelector('.qs-menu-title')) return;
      const t = document.createElement('p');
      t.className = 'qs-menu-title';
      t.setAttribute('aria-hidden', 'true');
      t.innerHTML = '<span class="qs-menu-title-ic"><i class="ph-bold ph-gear-six"></i></span>Impostazioni';
      top.insertBefore(t, top.firstChild);
      const h = document.getElementById('qsMenuTitle');
      if (h) h.textContent = 'Impostazioni';
    };
    const base = P.renderHeader;
    P.renderHeader = function () {
      const out = base.apply(this, arguments);
      try {
        addTitle();
        const stats = document.getElementById('qsMenuStats'), btn = document.getElementById('userBadgeBtn');
        if (stats && btn) {
          const user = this.currentUser;
          const st = user && user.role !== 'master' ? this.getStandings().find(r => r.username === user.username) : null;
          const who = btn.querySelector('.qs-menu-who'), meta = btn.querySelector('.qs-menu-meta');
          if (st) {
            const pts = QSLogic.formatPoints(st.points).replace(/^\+/, '');
            stats.innerHTML = `<span class="qs-menu-num"><b>${st.rank}°</b><small>posto</small></span><span class="qs-menu-num"><b>${pts}</b><small>punti</small></span>`;
            if (who && stats.parentElement !== btn) who.after(stats);
            btn.classList.add('has-nums');
          } else {
            if (meta && stats.parentElement !== meta) meta.appendChild(stats);
            btn.classList.remove('has-nums');
          }
        }
      } catch (e) {}
      return out;
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addTitle); else addTitle();
  })();

  // ============================================================
  // 71. Classifica: salita sul podio, dentro la pagina vera. Quando apri la Classifica e, dall'ultima volta che
  //     l'hai vista, sei passato da un posto dal 4° in giù a uno dei primi tre: la pagina (con la sua barra in
  //     basso, tutto uguale) si ridisegna com'era l'ultima volta, scende fino alla tua casella e fa zoom; la tua
  //     casella sale piano scavalcando gli altri (il loro posto scende di uno a ogni sorpasso) mentre i punti di
  //     tutti contano fino ai valori nuovi; arrivata in cima la pagina torna su, la tua faccia vola sul podio e
  //     chi c'era scende di un gradino o nella lista. Coriandoli e vibrazione. Toccando lo schermo si salta.
  //     Facoltativa: interruttore "Animazione classifica" nelle Impostazioni (localStorage qs_climb_anim = '0' spenta).
  //     L'ultima classifica vista (posti e punti) si salva sul telefono in qs_board_snap_<nome>, solo con la
  //     Classifica aperta, vista Generale e dati veri arrivati. Il simulatore la fa vedere con app.qsClimbDemo().
  // ============================================================
  (function podioSalita() {
    const SNAP = u => 'qs_board_snap_' + u;
    const calm = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animOn = () => { try { return localStorage.getItem('qs_climb_anim') !== '0'; } catch (e) { return true; } };
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const buzz = p => { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };
    const fmt = n => (typeof qsNumUx === 'function' ? qsNumUx(n) : String(n));
    const loadSnap = u => {
      try {
        const j = JSON.parse(localStorage.getItem(SNAP(u)) || 'null');
        if (j && j.me) return j;
        const old = +localStorage.getItem('qs_board_seen_' + u); // versione di prova precedente: solo il posto
        return old ? { me: old, r: {} } : null;
      } catch (e) { return null; }
    };
    const saveSnap = (u, rows) => {
      const me = rows.find(r => r.username === u);
      if (!me) return;
      const r = {}; rows.forEach(x => { r[x.username] = [x.rank, x.points]; });
      try { localStorage.setItem(SNAP(u), JSON.stringify({ me: me.rank, r })); localStorage.removeItem('qs_board_seen_' + u); } catch (e) {}
    };

    // ---- interruttore nelle Impostazioni (dopo "Neve") ----
    P.qsRenderClimbItem = function () {
      let btn = document.getElementById('qsClimbToggleBtn');
      if (!btn) {
        const after = document.getElementById('snowToggleBtn') || document.getElementById('soundToggleBtn');
        if (!after) return;
        btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'qs-list-row'; btn.id = 'qsClimbToggleBtn';
        btn.setAttribute('onclick', 'app.qsClimbToggle()');
        after.after(btn);
      }
      const on = animOn();
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', on ? 'Animazione della classifica accesa' : 'Animazione della classifica spenta');
      btn.innerHTML = `<span class="qs-row-icon">${this.qsIcon('ranking')}</span><span class="qs-row-label">Animazione classifica</span><span class="qs-switch${on ? ' is-on' : ''}" aria-hidden="true"></span>`;
    };
    P.qsClimbToggle = function () {
      try { localStorage.setItem('qs_climb_anim', animOn() ? '0' : '1'); } catch (e) {}
      this.qsRenderClimbItem();
    };
    const baseMenu = P.openAvatarMenu;
    P.openAvatarMenu = function () { const r = baseMenu.apply(this, arguments); try { this.qsRenderClimbItem(); } catch (e) {} return r; };

    // ---- quando parte ----
    P.qsClimbCheck = function () {
      if (this._qsClimbBusy) return;
      const user = this.currentUser;
      if (!user || user.role === 'master' || (this._qsBoardMode || 'total') !== 'total') return;
      const tab = document.getElementById('tab-classifica');
      if (!tab || !tab.classList.contains('active') || !tab.querySelector('.qs-podium-stage')) return;
      if (window.fantaDB && (!this._cache || this._cache.fanta_teams === undefined)) return;
      const rows = this.getStandings();
      const me = rows.find(r => r.username === user.username);
      if (!me) return;
      const snap = loadSnap(user.username);
      saveSnap(user.username, rows);
      if (!snap || !(snap.me > 3 && me.rank <= 3) || !animOn() || calm()) return;
      const old = rows.map(r => {
        const o = snap.r[r.username];
        return { ...r, rank: o ? o[0] : r.rank === me.rank ? snap.me : r.rank, points: o ? o[1] : r.points };
      });
      const mo = old.find(r => r.username === user.username); mo.rank = snap.me + .5; // resta sotto chi era pari a lui
      old.sort((a, b) => a.rank - b.rank || a.username.localeCompare(b.username)).forEach((r, i) => { r.rank = i + 1; });
      const dayKey = 'qs_climb_day_' + user.username, today = new Date().toDateString();
      let short = false;
      try { short = localStorage.getItem(dayKey) === today; localStorage.setItem(dayKey, today); } catch (e) {}
      this.qsClimbRun(old, rows, user.username, false, short);
    };

    // Avviso sopra la barra in basso (stesso stile di "Il Master ha parlato"): sei salito sul podio ma non hai
    // ancora aperto la Classifica su questo dispositivo. Toccandolo si apre la Classifica e parte la salita;
    // la X lo nasconde fino alla prossima apertura del sito. Non compare sopra l'avviso del Master.
    P.qsClimbTease = function () {
      const old = document.getElementById('qsClimbPush');
      const user = this.currentUser;
      const hide = () => { if (old) old.remove(); };
      if (!user || user.role === 'master' || !animOn() || calm() || this.currentTab !== 'home' || this._qsClimbBusy) return hide();   // solo in Home: altrove coprirebbe i tasti del voto
      if (window.fantaDB && (!this._cache || this._cache.fanta_teams === undefined)) return hide();
      let closed = false;
      try { closed = sessionStorage.getItem('qs_climb_push_x_' + user.username) === '1'; } catch (e) {}
      const snap = loadSnap(user.username);
      const me = this.getStandings().find(r => r.username === user.username);
      if (closed || !snap || !me || !(snap.me > 3 && me.rank <= 3)) return hide();
      if (old || document.getElementById('pushNotifCard')) return;
      const card = document.createElement('div');
      card.id = 'qsClimbPush';
      card.className = 'qs-push qs-push--climb';
      card.setAttribute('role', 'status');
      card.innerHTML = `
        <button type="button" class="qs-push-main">
          <span class="qs-push-icon">${this.qsIcon('trophy', 'fill')}</span>
          <span class="qs-push-text"><strong>Sei salito sul podio!</strong><span>Scopri come ci sei arrivato</span></span>
        </button>
        <button type="button" class="qs-push-close" aria-label="Chiudi">${this.qsIcon('x')}</button>`;
      card.querySelector('.qs-push-main').onclick = () => { card.remove(); this.switchTab('classifica'); };
      card.querySelector('.qs-push-close').onclick = () => {
        try { sessionStorage.setItem('qs_climb_push_x_' + user.username, '1'); } catch (e) {}
        card.remove();
      };
      document.body.appendChild(card);
    };
    const baseRenderT = P.render;
    P.render = function () { const r = baseRenderT.apply(this, arguments); try { this.qsClimbTease(); } catch (e) {} return r; };

    // Prova dal simulatore: fa finta (solo in memoria) che tu sia appena salito al 3° posto, con qualche punto in più
    P.qsClimbDemo = function () {
      const user = this.currentUser;
      if (!user || user.role === 'master' || this._qsClimbBusy) return;
      const real = this.getStandings().map(r => ({ ...r }));
      const me = real.find(r => r.username === user.username);
      if (!me) return;
      let old = real.map(r => ({ ...r })), next = real.map(r => ({ ...r }));
      if (me.rank <= 3) { // sei già sul podio: si parte dal 7°
        const m = old.find(r => r.username === me.username);
        old = old.filter(r => r !== m); old.splice(Math.min(6, old.length), 0, m);
        old.forEach((r, i) => { r.rank = i + 1; });
      } else {
        const third = real.find(r => r.rank === 3);
        const nm = next.find(r => r.username === me.username);
        nm.points = (third ? third.points : nm.points) + 4;
        next.forEach(r => { if (r.username !== me.username && r.rank > 3) r.points += (r.rank % 3) * 2; });
        next.sort((a, b) => b.points - a.points);
        next = next.filter(r => r !== nm); next.splice(2, 0, nm);
        next.forEach((r, i) => { r.rank = i + 1; });
      }
      if (this.closeAllModals) this.closeAllModals();
      if (this.closeAvatarMenu) this.closeAvatarMenu();
      this._qsBoardMode = 'total';
      if (this.currentTab !== 'classifica') { this._qsClimbBusy = true; this.switchTab('classifica'); this._qsClimbBusy = false; }
      setTimeout(() => this.qsClimbRun(old, next, user.username, true), 200);
    };

    // ---- i suoni dello show (solo se i Suoni del sito sono accesi): creati al momento, senza file ----
    const sfx = (app, kind, k = 0) => {
      const ctx = app && app.soundEnabled && app.audioCtx;
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended') ctx.resume();
        const t = ctx.currentTime, out = ctx.createGain();
        out.gain.value = .22; out.connect(ctx.destination);
        const tone = (f, at, dur, type = 'triangle', vol = 1, f2) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = type; o.frequency.setValueAtTime(f, t + at);
          if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + at + dur);
          g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(vol, t + at + .01);
          g.gain.exponentialRampToValueAtTime(.001, t + at + dur);
          o.connect(g); g.connect(out); o.start(t + at); o.stop(t + at + dur + .02);
        };
        const noise = (at, dur, vol, from = 800, to = 800) => {
          const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          src.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
          f.frequency.setValueAtTime(from, t + at); f.frequency.exponentialRampToValueAtTime(to, t + at + dur);
          g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + dur);
          src.connect(f); f.connect(g); g.connect(out); src.start(t + at); src.stop(t + at + dur);
        };
        if (kind === 'tick') { const f = 520 * Math.pow(1.09, k); tone(f, 0, .09, 'square', .5); tone(f * 1.5, .03, .08, 'triangle', .4); }
        else if (kind === 'slow') { tone(260, 0, 1.1, 'sawtooth', .25, 620); noise(0, 1.1, .35, 300, 2400); }
        else if (kind === 'roll') { for (let i = 0; i < 26; i++) noise(i * .055, .05, .25 + i * .025, 1800, 1200); }
        else if (kind === 'reveal') tone(660 + k * 110, 0, .16, 'triangle', .8, 990 + k * 110);
        else if (kind === 'whoosh') noise(0, .75, .6, 400, 3200);
        else if (kind === 'fanfare') {
          [523, 659, 784].forEach((f, i) => { tone(f, i * .11, .16, 'square', .45); tone(f / 2, i * .11, .16, 'triangle', .5); });
          [1047, 1319, 1568].forEach(f => tone(f, .36, .75, 'triangle', .45));
          tone(523, .36, .75, 'square', .3);
          noise(.36, .5, .5, 5000, 3000);
        }
      } catch (e) {}
    };

    // ---- l'animazione ----
    P.qsClimbRun = function (old, next, username, demo, short) {
      const tab = document.getElementById('tab-classifica');
      if (!tab) return;
      this._qsClimbBusy = true;
      this._qsClimbExternal = false;
      let stop = false, finished = false;
      const paint = rows => {
        this._qsClimbSelf = true;
        this.getStandings = () => rows.map(r => ({ ...r }));
        try { this.renderLeaderboard(); } finally { delete this.getStandings; this._qsClimbSelf = false; }
        tab.querySelectorAll('.qs-pod-pts, .qs-board-pts b').forEach(el => { el.dataset.qsCounted = '1'; });
      };
      const skipEntrance = () => {
        if (tab.getAnimations) tab.getAnimations({ subtree: true }).forEach(an => {
          if (typeof CSSAnimation !== 'undefined' && an instanceof CSSAnimation && an.effect && an.effect.getTiming().iterations !== Infinity) try { an.finish(); } catch (e) {}
        });
      };
      const nextMap = new Map(next.map(r => [r.username, r]));
      const oldMap = new Map(old.map(r => [r.username, r]));
      paint(old);
      const list = tab.querySelector('.qs-board-list');
      const stage = tab.querySelector('.qs-podium-stage');
      let myLi = list && list.querySelector('.qs-board-row.is-me');
      myLi = myLi && myLi.closest('li');
      if (!list || !myLi || !stage) { this._qsClimbBusy = false; paint(next); return; }
      // il podio resta coperto: si scopre solo quando arrivi in cima
      if (!short) {
        stage.classList.add('qs-climb-cover');
        stage.querySelectorAll('.qs-pod-face').forEach(f => f.insertAdjacentHTML('beforeend', '<span class="qs-climb-q" aria-hidden="true">?</span>'));
      }
      // il riflettore: tutto in ombra tranne la tua casella (la barra in basso resta sopra)
      const spot = document.createElement('div');
      spot.className = 'qs-climb-spot';
      spot.setAttribute('aria-hidden', 'true');
      const hint = document.createElement('div');
      hint.className = 'qs-climb-hint';
      hint.innerHTML = `${this.qsIcon('hand-tap', 'fill')}<span>Tocca per saltare</span>`;
      document.body.append(spot, hint);
      const onTap = () => { stop = true; };
      let follow = true;
      const myRow = myLi.querySelector('.qs-board-row');
      const trackSpot = () => {
        if (!spot.isConnected) return;
        if (follow) {
          const r = myRow.getBoundingClientRect();
          spot.style.transform = `translate(${Math.round(r.left - 8)}px, ${Math.round(r.top - 24)}px)`;
          spot.style.width = Math.round(r.width + 16) + 'px';
          spot.style.height = Math.round(r.height + 32) + 'px';
        }
        requestAnimationFrame(trackSpot);
      };
      requestAnimationFrame(trackSpot);
      const cleanup = () => {
        tab.classList.remove('qs-climbing');
        spot.classList.remove('is-on', 'is-slowmo');
        setTimeout(() => spot.remove(), 450);
        hint.remove();
        tab.removeEventListener('pointerdown', onTap);
        this._qsClimbBusy = false;
        this._qsClimbAbort = null;
        if (this._qsClimbPending) {
          this._qsClimbPending = false;
          setTimeout(() => { if (!this._qsClimbBusy && this.currentTab === 'classifica') { this._qsClimbSelf = true; try { this.renderLeaderboard(); } finally { this._qsClimbSelf = false; } skipEntrance(); } }, 3200);
        }
      };
      this._qsClimbAbort = () => { stop = true; };
      tab.classList.add('qs-climbing');
      tab.addEventListener('pointerdown', onTap);
      myRow.classList.add('qs-climb-me');
      const badge = document.createElement('span');
      badge.className = 'qs-climb-badge is-hidden';
      badge.innerHTML = `${this.qsIcon('arrow-fat-up', 'fill')}<b>0</b><small>posti</small>`;
      myRow.appendChild(badge);
      const center = el => {
        const r = el.getBoundingClientRect();
        window.scrollTo({ top: Math.max(0, scrollY + r.top + r.height / 2 - innerHeight * .45), behavior: 'smooth' });
      };
      const settle = async top => {
        const t = Date.now();
        while (Math.abs(scrollY - top) > 2 && Date.now() - t < 1400) await new Promise(r => requestAnimationFrame(r));
        if (Math.abs(scrollY - top) > 2) window.scrollTo({ top, behavior: 'auto' });
        await new Promise(r => requestAnimationFrame(r));
      };
      const pop = el => { el.classList.remove('qs-climb-pop'); void el.offsetWidth; el.classList.add('qs-climb-pop'); };
      const setRank = (row, n) => {
        const rk = row.querySelector('.qs-board-rank');
        if (!rk) return;
        const t = [...rk.childNodes].reverse().find(x => x.nodeType === 3);
        if (t) t.textContent = n; else rk.append(String(n));
        for (let k = 1; k <= 5; k++) { rk.classList.toggle(`qs-board-rank--${k}`, k === n); row.classList.toggle(`qs-board-row--${k}`, k === n); }
        pop(rk);
      };
      const down = row => {
        const d = document.createElement('span');
        d.className = 'qs-climb-down';
        d.innerHTML = `${this.qsIcon('caret-down', 'fill')}1`;
        row.appendChild(d);
        setTimeout(() => d.remove(), 1500);
      };
      // punti: tutte le caselle contano dal valore vecchio al nuovo mentre si sale
      const counters = [];
      list.querySelectorAll('.qs-board-row[data-coach]').forEach(row => {
        const b = row.querySelector('.qs-board-pts b'), o = oldMap.get(row.dataset.coach), n = nextMap.get(row.dataset.coach);
        if (b && o && n && o.points !== n.points) counters.push({ el: b, a: o.points, z: n.points });
      });
      // nella lista ci sono anche i primi tre: si sale solo fino al posto nuovo
      const steps = Math.max(0, [...list.children].indexOf(myLi) - (nextMap.get(username).rank - 1));
      const durs = Array.from({ length: steps }, (_, k) => Math.max(260, 680 - k * 55));
      const total = durs.reduce((x, y) => x + y + 140, 0) + 500;
      let t0 = 0;
      const tick = now => {
        if (stop || finished) return;
        if (!t0) t0 = now;
        const p = Math.min(1, (now - t0) / total), e = 1 - Math.pow(1 - p, 3);
        counters.forEach(c => { c.el.textContent = fmt(Math.round(c.a + (c.z - c.a) * e)); c.el.classList.toggle('qs-climb-counting', p < 1); });
        if (p < 1) requestAnimationFrame(tick);
      };
      const bail = () => {
        finished = true;
        counters.forEach(c => { c.el.textContent = fmt(c.z); });
        cleanup();
        if (this.currentTab === 'classifica' && !this._qsClimbExternal) paint(next);
        this._qsClimbExternal = false;
      };

      (async () => {
        if (short) {
          // seconda volta nello stesso giorno: niente salita né podio da scoprire, solo l'atterraggio
          finished = true;
          counters.forEach(c => { c.el.textContent = fmt(c.z); });
          window.scrollTo({ top: 0, behavior: 'smooth' });
          await settle(0);
          await wait(250);
          if (stop) return bail();
        } else {
        // 1) la pagina scende fino alla tua casella, poi si accende il riflettore
        center(myLi);
        await wait(700);
        spot.classList.add('is-on');
        await wait(550);
        if (stop) return bail();
        requestAnimationFrame(tick);
        // 2) la salita: un sorpasso alla volta, prima piano poi più svelta
        let myRank = oldMap.get(username).rank, climbed = 0;
        for (let k = 0; k < steps && !stop; k++) {
          const prev = myLi.previousElementSibling;
          if (!prev) break;
          const pRow = prev.querySelector('.qs-board-row');
          const a1 = myLi.getBoundingClientRect().top, b1 = prev.getBoundingClientRect().top;
          list.insertBefore(myLi, prev);
          const a2 = myLi.getBoundingClientRect().top, b2 = prev.getBoundingClientRect().top;
          // l'ultimo sorpasso prima del podio va al rallentatore
          const slow = k === steps - 1 && steps > 1;
          const d = slow ? 1300 : durs[k];
          const ease = slow ? 'cubic-bezier(.65, 0, .25, 1)' : 'cubic-bezier(.35, 0, .25, 1)';
          if (slow) { spot.classList.add('is-slowmo'); sfx(this, 'slow'); }
          else sfx(this, 'tick', k);
          myRow.classList.add('is-moving');
          myLi.animate([{ transform: `translateY(${a1 - a2}px)` }, { transform: 'translateY(-6px)', offset: .7 }, { transform: 'none' }], { duration: d, easing: ease });
          prev.animate([{ transform: `translateY(${b1 - b2}px)` }, { transform: 'translateY(4px)', offset: .75 }, { transform: 'none' }], { duration: d, easing: ease });
          myRank -= 1; climbed += 1;
          setRank(myRow, myRank);
          badge.querySelector('b').textContent = climbed; badge.classList.remove('is-hidden'); pop(badge);
          if (pRow) { setRank(pRow, myRank + 1); pRow.classList.add('qs-climb-passed'); down(pRow); }
          buzz(12);
          center(myLi);
          await wait(d);
          myRow.classList.remove('is-moving');
          if (slow) { spot.classList.remove('is-slowmo'); spot.classList.add('is-flash'); setTimeout(() => spot.classList.remove('is-flash'), 400); sfx(this, 'tick', steps + 3); }
          await wait(slow ? 300 : 140);
        }
        if (stop) return bail();
        finished = true;
        counters.forEach(c => { c.el.textContent = fmt(c.z); c.el.classList.remove('qs-climb-counting'); });
        // 3) in cima alla lista: si spegne il riflettore, la pagina torna su
        await wait(350);
        badge.classList.add('is-out');
        spot.classList.remove('is-on');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        await settle(0);
        if (stop) return bail();
        // 4) si scopre il podio: 3°, 2°, 1°
        sfx(this, 'roll');
        let ri = 0;
        for (const n of [3, 2, 1]) {
          const pod = stage.querySelector(`.qs-pod--${n}`);
          const face = pod && pod.querySelector('.qs-pod-face');
          if (!face) continue;
          await face.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(90deg)' }], { duration: 170, easing: 'ease-in' }).finished;
          pod.classList.add('qs-climb-shown');
          sfx(this, 'reveal', ri++);
          face.animate([{ transform: 'rotateY(-90deg) scale(1.15)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, 1.5, .4, 1)' });
          buzz(15);
          await wait(380);
          if (stop) return bail();
        }
        await wait(450);
        if (stop) return bail();
        }
        // 5) il tuo ingresso: la faccia vola dalla casella al gradino, chi c'era si sposta o cade nella lista
        follow = false;
        const fr0 = myRow.querySelector('.qs-sticker').getBoundingClientRect();
        const maxTop = innerHeight * .7 - fr0.height / 2;
        const from = fr0.top > maxTop ? { left: innerWidth / 2 - fr0.width / 2, top: maxTop, width: fr0.width, height: fr0.height } : fr0;
        const podRects = new Map(), podHtml = new Map();
        stage.querySelectorAll('.qs-pod-btn[data-coach]').forEach(b => {
          const f = b.querySelector('.qs-pod-face');
          if (!f) return;
          podRects.set(b.dataset.coach, f.getBoundingClientRect());
          const c = f.cloneNode(true); c.querySelectorAll('.qs-climb-q').forEach(x => x.remove());
          podHtml.set(b.dataset.coach, c.innerHTML);
        });
        cleanup();
        this._qsClimbBusy = true;
        paint(next);
        this._qsClimbBusy = false;
        skipEntrance();
        const nStage = tab.querySelector('.qs-podium-stage');
        const sticker = [...tab.querySelectorAll('.qs-badge-sticker')].find(x => /podio/i.test(x.textContent));
        if (sticker) sticker.classList.add('qs-climb-wait');
        let mine = null;
        tab.querySelectorAll('.qs-pod-btn[data-coach]').forEach(b => {
          const f = b.querySelector('.qs-pod-face'); if (!f) return;
          const now = f.getBoundingClientRect();
          if (b.dataset.coach === username) { mine = { b, f, now }; return; }
          const was = podRects.get(b.dataset.coach);
          if (was) f.animate([{ translate: `${was.left - now.left}px ${was.top - now.top}px` }, { translate: '0 0' }], { duration: 650, delay: 380, easing: 'cubic-bezier(.3, 1.3, .5, 1)', fill: 'backwards' });
        });
        // chi esce dal podio: la sua faccia cade nella sua nuova casella della lista
        tab.querySelectorAll('.qs-board-row[data-coach]').forEach(row => {
          const was = podRects.get(row.dataset.coach);
          if (!was || (nextMap.get(row.dataset.coach) || {}).rank <= 3) return;   // chi resta sul podio non cade
          const av = row.querySelector('.qs-sticker');
          const to = av && av.getBoundingClientRect();
          row.classList.add('qs-climb-dropped');
          setTimeout(() => row.classList.remove('qs-climb-dropped'), 2600);
          if (!to) return;
          const ghost = document.createElement('span');
          ghost.className = 'qs-sticker qs-climb-ghost';
          ghost.innerHTML = podHtml.get(row.dataset.coach) || '';
          ghost.style.cssText = `left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px`;
          document.body.appendChild(ghost);
          av.style.visibility = 'hidden';
          const s = was.width / to.width;
          ghost.animate([
            { transform: `translate(${was.left - to.left}px, ${was.top - to.top}px) scale(${s}) rotate(0)` },
            { transform: `translate(${(was.left - to.left) * .8}px, ${(was.top - to.top) * .8 - 30}px) scale(${s}) rotate(-25deg)`, offset: .25 },
            { transform: 'translate(0, 0) scale(1) rotate(8deg)', offset: .85 },
            { transform: 'none' }
          ], { duration: 900, delay: 380, easing: 'cubic-bezier(.5, 0, .7, 1)', fill: 'both' }).onfinish = () => { av.style.visibility = ''; ghost.remove(); pop(row.querySelector('.qs-board-rank') || row); };
        });
        if (!mine) return;
        const n = mine.now;
        const dx = from.left + from.width / 2 - (n.left + n.width / 2), dy = from.top + from.height / 2 - (n.top + n.height / 2), s0 = from.width / n.width;
        const pod = mine.b.closest('.qs-pod');
        pod.classList.add('qs-climb-landing');
        sfx(this, 'whoosh');
        const fly = mine.f.animate([
          { translate: `${dx}px ${dy}px`, scale: s0, rotate: '0deg' },
          { translate: `${dx * .5}px ${dy * .5 - 90}px`, scale: 1.45, rotate: '-14deg', offset: .55 },
          { translate: '0 0', scale: 1, rotate: '0deg' }
        ], { duration: 820, easing: 'cubic-bezier(.3, .7, .4, 1)' });
        fly.onfinish = () => {
          pod.classList.remove('qs-climb-landing'); pod.classList.add('qs-climb-landed');
          if (sticker) { sticker.classList.remove('qs-climb-wait'); sticker.classList.add('qs-climb-stick'); setTimeout(() => sticker.classList.remove('qs-climb-stick'), 700); }
          const fr = mine.f.getBoundingClientRect(), blk = pod.querySelector('.qs-pod-block').getBoundingClientRect();
          const fx = document.createElement('div');
          fx.className = 'qs-climb-fx'; fx.setAttribute('aria-hidden', 'true');
          const cols = ['var(--qs-yellow)', 'var(--qs-tomato)', 'var(--qs-cobalt)', 'var(--qs-green)', '#fff'];
          let h = `<i class="qs-climb-wave" style="left:${fr.left + fr.width / 2}px;top:${fr.top + fr.height / 2}px"></i><i class="qs-climb-wave qs-climb-wave--2" style="left:${fr.left + fr.width / 2}px;top:${fr.top + fr.height / 2}px"></i>`;
          for (let k = 0; k < 56; k++) {
            const ang = (-90 + (Math.random() - .5) * 160) * Math.PI / 180, v = 140 + Math.random() * 260;
            h += `<span style="left:${blk.left + blk.width / 2}px;top:${blk.top + 6}px;--tx:${Math.round(Math.cos(ang) * v)}px;--ty:${Math.round(Math.sin(ang) * v)}px;--fy:${Math.round(260 + Math.random() * 260)}px;--r:${Math.round((Math.random() - .5) * 900)}deg;--d:${Math.round(Math.random() * 140)}ms;--c:${cols[k % cols.length]}"></span>`;
          }
          fx.innerHTML = h;
          document.body.appendChild(fx);
          setTimeout(() => fx.remove(), 2400);
          if (nStage) {
            nStage.insertAdjacentHTML('beforeend', `<div class="qs-climb-big" aria-hidden="true"><b>${nextMap.get(username).rank}°</b><span>posto!</span></div>`);
            setTimeout(() => { const bg = nStage.querySelector('.qs-climb-big'); if (bg) bg.remove(); }, 2300);
            nStage.classList.add('qs-climb-shake');
            setTimeout(() => nStage.classList.remove('qs-climb-shake'), 500);
          }
          setTimeout(() => pod.classList.remove('qs-climb-landed'), 2400);
          buzz([40, 60, 100]);
          sfx(this, 'fanfare');
          // il pubblico applaude: dal basso salgono mani e coriandoli
          const crowd = document.createElement('div');
          crowd.className = 'qs-climb-crowd'; crowd.setAttribute('aria-hidden', 'true');
          const em = ['👏', '🎉', '🙌', '👏', '🥳', '👏', '✨'];
          let ch = '';
          for (let k = 0; k < 20; k++) ch += `<span style="left:${4 + Math.round(Math.random() * 92)}%;--d:${Math.round(Math.random() * 700)}ms;--s:${(0.8 + Math.random() * .8).toFixed(2)};--w:${Math.round((Math.random() - .5) * 60)}px">${em[k % em.length]}</span>`;
          crowd.innerHTML = ch;
          document.body.appendChild(crowd);
          setTimeout(() => crowd.remove(), 3200);
          // il riepilogo "Promosso!"
          setTimeout(() => {
            if (short || this.currentTab !== 'classifica') return;
            const o = oldMap.get(username), nw = nextMap.get(username);
            const gained = nw.points - o.points, passed = steps;
            const sheet = document.createElement('div');
            sheet.className = 'qs-climb-sum';
            sheet.setAttribute('role', 'dialog');
            sheet.setAttribute('aria-label', 'Promosso sul podio');
            sheet.innerHTML = `<div class="qs-climb-sum-card">
                <span class="qs-climb-sum-medal qs-climb-sum-medal--${nw.rank}" aria-hidden="true">${this.qsIcon(nw.rank === 1 ? 'crown-simple' : 'medal', 'fill')}</span>
                <small class="qs-climb-sum-kicker">Promosso!</small>
                <h3 class="qs-climb-sum-title">Sei salito sul podio</h3>
                <div class="qs-climb-sum-hero" aria-label="Dal ${o.rank}° al ${nw.rank}° posto">
                  <span class="qs-climb-sum-from"><small>prima</small><b>${o.rank}°</b></span>
                  <span class="qs-climb-sum-arrow" aria-hidden="true"><i></i></span>
                  <span class="qs-climb-sum-to qs-climb-sum-to--${nw.rank}"><small>ora</small><b>${nw.rank}°</b></span>
                </div>
                <div class="qs-climb-sum-chips">
                  <span class="qs-climb-sum-chip is-pass">${this.qsIcon('arrow-fat-up', 'fill')}<b data-n="${passed}">0</b> ${passed === 1 ? 'superato' : 'superati'}</span>
                  ${gained ? `<span class="qs-climb-sum-chip is-pts">${this.qsIcon('star', 'fill')}<b data-n="${gained}" data-sign="1">0</b> punti</span>` : ''}
                </div>
                <button type="button" class="qs-btn qs-btn--primary qs-climb-sum-go"><span>Continua</span>${this.qsIcon('arrow-right')}</button>
              </div>`;
            const nav = window.innerWidth < 900 && document.querySelector('.qs-nav');
            if (nav && nav.getClientRects().length) sheet.style.paddingBottom = Math.round(innerHeight - nav.getBoundingClientRect().top + 8) + 'px';
            document.body.appendChild(sheet);
            sheet.querySelectorAll('.qs-climb-sum-chip b[data-n]').forEach((el, i) => {
              const z = +el.dataset.n, sign = el.dataset.sign && z > 0 ? '+' : '';
              const t0 = performance.now() + 700 + i * 120;
              const step = now => {
                if (!el.isConnected) return;
                const p = Math.max(0, Math.min(1, (now - t0) / 650)), e = 1 - Math.pow(1 - p, 3);
                el.textContent = sign + fmt(Math.round(z * e));
                if (p < 1) requestAnimationFrame(step);
              };
              el.textContent = sign + '0';
              requestAnimationFrame(step);
            });
            const close = () => {
              if (!sheet.isConnected) return;
              sheet.classList.add('is-out');
              setTimeout(() => sheet.remove(), 260);
              document.removeEventListener('keydown', esc);
            };
            const esc = e => { if (e.key === 'Escape') close(); };
            document.addEventListener('keydown', esc);
            sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('.qs-climb-sum-go')) close(); });
            setTimeout(() => { const b = sheet.querySelector('.qs-climb-sum-go'); if (b) b.focus({ preventScroll: true }); }, 400);
            sfx(this, 'reveal', 3);
          }, 1900);
        };
      })();
    };

    const baseLB = P.renderLeaderboard;
    P.renderLeaderboard = function () {
      // ridisegno arrivato da fuori (voti, commenti, punti di altri) durante l'animazione: non la interrompe,
      // la classifica vera si ridisegna una volta sola alla fine
      if (this._qsClimbBusy && !this._qsClimbSelf) { this._qsClimbPending = true; return; }
      const r = baseLB.apply(this, arguments);
      if (!this._qsClimbSelf) try { this.qsClimbCheck(); } catch (e) {}
      return r;
    };
    const baseTab = P.switchTab;
    P.switchTab = function (t) {
      if (this._qsClimbBusy && t !== 'classifica' && this._qsClimbAbort) this._qsClimbAbort();
      if (t !== 'classifica') document.querySelectorAll('.qs-climb-sum').forEach(x => x.remove());   // la scheda "Promosso!" non resta sulle altre pagine
      const r = baseTab.apply(this, arguments);
      if (t === 'classifica') try { this.qsClimbCheck(); } catch (e) {}
      try { this.qsClimbTease(); } catch (e) {}
      return r;
    };
    const ready = () => { try { window.app && app.qsRenderClimbItem && app.qsRenderClimbItem(); } catch (e) {} };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(ready, 0)); else setTimeout(ready, 0);
  })();

  // ---------- 72. Lucine di Natale ferme quando non si vedono ----------
  // Le lucine (circa 90 animazioni infinite) girano solo quando sono sullo schermo: se scorri più in basso si fermano.
  (function lightsOnlyVisible() {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(list => list.forEach(e => e.target.classList.toggle('qs-lights-paused', !e.isIntersecting)));
    const seen = new WeakSet();
    const scan = () => document.querySelectorAll('.qs-xmas-lights, .qs-adv-stage').forEach(l => { if (!seen.has(l)) { seen.add(l); io.observe(l); } });
    const baseR = P.render;
    P.render = function () { const r = baseR.apply(this, arguments); try { scan(); } catch (e) {} return r; };
    const baseT = P.switchTab;
    P.switchTab = function () { const r = baseT.apply(this, arguments); try { scan(); } catch (e) {} return r; };
  })();
  // ---------- 73. Coerenza: interruttori che scivolano, liste che entrano a cascata ----------
  // Interruttori ("Generale / Settimana", "Da votare / Tutte", "Docenti / Colleghi"): toccando l'altra voce
  // la pillola scivola fin lì invece di saltare. La pagina si ridisegna, quindi si ricorda dove stava la pillola
  // e si fa scorrere una pillola "fantasma" dalla vecchia posizione alla nuova; a metà corsa si scambiano i colori
  // delle scritte. Entrando in Classifica, Evento e Bacheca ("Tutte") righe, caselle e schede arrivano una dopo l'altra.
  (function () {
    const calm = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const BOX = '.qs-switcher, .qs-board-modes, .qs-rb-seg', BTN = '.qs-switcher-btn, .qs-board-mode, .qs-seg-btn';
    const keyOf = box => {
      const sec = box.closest('.tab-section, .modal-overlay, [id]');
      const cls = ['qs-board-modes', 'qs-rb-seg', 'qs-switcher'].find(c => box.classList.contains(c));
      const all = sec ? [...sec.querySelectorAll('.' + cls)] : [];
      return { sel: (sec && sec.id ? '#' + sec.id + ' ' : '') + '.' + cls, n: Math.max(0, all.indexOf(box)) };
    };
    document.addEventListener('click', e => {
      const btn = e.target.closest && e.target.closest(BTN);
      const box = btn && btn.closest(BOX);
      if (!box || btn.classList.contains('is-on') || calm()) return;
      const on = box.querySelector(':scope > .is-on');
      if (!on) return;
      const bx = box.getBoundingClientRect(), r = on.getBoundingClientRect();
      const off = [...box.querySelectorAll(':scope > ' + BTN.split(', ').join(', :scope > '))].find(b => !b.classList.contains('is-on'));
      const from = { x: r.left - bx.left, y: r.top - bx.top, w: r.width, h: r.height,
        idx: [...box.children].indexOf(on), onColor: getComputedStyle(on).color, offColor: off ? getComputedStyle(off).color : '' };
      pend = { k: keyOf(box), from };
    }, true);
    // la pagina si ridisegna dentro il clic: si parte subito dopo (stesso fotogramma, niente lampo della pillola nuova)
    let pend = null;
    window.addEventListener('click', () => {
      if (!pend) return;
      const { k, from } = pend; pend = null;
      {
        const nb = document.querySelectorAll(k.sel)[k.n];
        if (!nb) return;
        const kids = [...nb.children], now = nb.querySelector(':scope > .is-on');
        if (!now || kids.indexOf(now) === from.idx) return;
        const old = kids[from.idx];
        const b2 = nb.getBoundingClientRect(), r2 = now.getBoundingClientRect();
        const cs = getComputedStyle(now);
        const g = document.createElement('span');
        g.className = 'qs-sw-ghost'; g.setAttribute('aria-hidden', 'true');
        Object.assign(g.style, { left: from.x + 'px', top: from.y + 'px', width: from.w + 'px', height: from.h + 'px',
          background: cs.backgroundColor, borderRadius: cs.borderRadius, boxShadow: cs.boxShadow });
        nb.prepend(g);
        nb.classList.add('qs-sw-moving');
        now.style.color = from.offColor; if (old) old.style.color = from.onColor;
        void g.offsetWidth;
        Object.assign(g.style, { left: (r2.left - b2.left) + 'px', top: (r2.top - b2.top) + 'px', width: r2.width + 'px', height: r2.height + 'px' });
        setTimeout(() => { now.style.color = ''; if (old) old.style.color = ''; }, 140);
        // fine corsa: la pillola vera prende il posto del fantasma di colpo (senza dissolvenza, se no "arriva due volte")
        setTimeout(() => {
          nb.classList.add('qs-sw-snap');
          g.remove(); nb.classList.remove('qs-sw-moving');
          void nb.offsetWidth;
          nb.classList.remove('qs-sw-snap');
        }, 320);
      }
    });

    // liste a cascata entrando nella pagina
    const casc = (list, items, cls, ms) => {
      if (!list || !items.length) return;
      items.forEach((el, i) => el.style.setProperty('--qs-ci', i));
      list.classList.remove(cls); void list.offsetWidth; list.classList.add(cls);
      clearTimeout(list._qsCascT);
      list._qsCascT = setTimeout(() => list.classList.remove(cls), ms);
    };
    const baseTabCasc = P.switchTab;
    P.switchTab = function () {
      const from = this.currentTab;
      const r = baseTabCasc.apply(this, arguments);
      const to = this.currentTab;
      if (!to || from === to || calm()) return r;
      if (to === 'classifica' && !this._qsClimbBusy) {
        const list = document.querySelector('#tab-classifica .qs-board-list');
        casc(list, list ? [...list.children] : [], 'qs-casc', 1000);
      } else if (to === 'evento') {
        const grid = document.querySelector('#tab-evento .qs-adv-grid');
        casc(grid, grid ? [...grid.children] : [], 'qs-casc', 1200);
      } else if (to === 'social') {
        const list = document.querySelector('#tab-social .qs-bacheca-list');
        if (list) {
          list.querySelectorAll('.qs-blist > li').forEach((li, i) => li.style.setProperty('--i', i));
          list.classList.remove('is-enter'); void list.offsetWidth; list.classList.add('is-enter');
        }
      }
      return r;
    };
  })();


  // ---------- 74. Menu Impostazioni e finestre: il tasto Tab resta dentro ----------
  // Con la tastiera il cursore passava dal tasto "Esci" alla pagina dietro (coperta e bloccata).
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    // anche nelle finestre (Segnala, profilo, ...): il calendario dell'Avvento ha già la sua regola
    const d = document.getElementById('appDrawer');
    const m = d && d.classList.contains('open') ? d
      : [...document.querySelectorAll('.modal-overlay.active')].find(x => x.id !== 'adventDayModal');
    if (!m) return;
    const list = [...m.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')]
      .filter(el => !el.disabled && el.offsetParent !== null);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (!m.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });


  // ---------- 75. Tasto/gesto "indietro" del telefono ----------
  // Prima "indietro" (Android, o scorrere dal bordo su iPhone) usciva dal sito anche con il menu o una finestra aperti.
  // Ora, finché c'è qualcosa da chiudere, il sito tiene un passo nella cronologia: "indietro" chiude, in ordine,
  // la finestrella di conferma, la finestra aperta, il menu, e dalle pagine secondarie (Regolamento, ecc.) torna
  // alla pagina di prima, come la freccia ←. Con niente aperto, "indietro" fa quello che faceva prima.
  (() => {
    if (!window.history || !history.pushState) return;
    const GUARD = 'qsBack';
    let skip = false, timer = 0;
    const openModal = () => [...document.querySelectorAll('.modal-overlay.active')].find(m => m.id !== 'loginModal');
    const drawerOpen = () => { const d = document.getElementById('appDrawer'); return !!d && d.classList.contains('open'); };
    const subPage = () => !!(window.app && app.currentTab && !MAIN_TABS.includes(app.currentTab));
    const oneReport = () => !!(window.app && app.currentTab === 'social' && app._qsBachecaOpen);
    const chatFull = () => !!(window.app && app.currentTab === 'social' && app._qsChatFull);
    const need = () => !!(window.app && app.currentUser) &&
      (!!document.getElementById('customConfirmModal') || !!document.getElementById('qsRegia') || !!openModal() || drawerOpen() || subPage() || oneReport() || chatFull());
    const has = () => !!(history.state && history.state[GUARD]);
    const sync = () => {
      timer = 0;
      if (need()) { if (!has()) history.pushState({ [GUARD]: 1 }, ''); }
      else if (has()) { skip = true; history.back(); }
    };
    const later = () => { if (!timer) timer = setTimeout(sync, 0); };
    // dopo un ricarica il passo in più resta, ma non va usato
    if (has()) history.replaceState(null, '');

    window.addEventListener('popstate', () => {
      if (skip) { skip = false; return; }
      if (!window.app) return;
      const c = document.getElementById('customConfirmModal');
      const m = openModal();
      const pv = document.getElementById('qsPreview');
      if (c) { const no = c.querySelector('#confirmModalCancel'); no ? no.click() : c.remove(); }
      // il foglio del verdetto (solo Master)
      else if (document.getElementById('qsRegia')) app.qsRegiaClose();
      // nel Segnala: prima si chiudono l'anteprima o l'elenco delle regole, non tutta la finestra
      else if (pv && pv.classList.contains('is-open') && app.qsPreviewClose) app.qsPreviewClose();
      else if (app._qsRuleOpen && app.qsRuleToggle) app.qsRuleToggle(false);
      else if (m) app.closeAllModals();
      else if (drawerOpen()) app.closeAvatarMenu();
      // Bacheca: i commenti a tutto schermo si chiudono (tornano dentro la scheda)
      else if (chatFull() && app.qsChatFull) app.qsChatFull(null);
      // Bacheca: dalla segnalazione aperta si torna all'elenco, come il tasto "Tutte le segnalazioni"
      else if (oneReport() && app.qsBachecaBack) app.qsBachecaBack();
      else if (subPage()) app.switchTab(app._qsBackTab || 'home');
      later();
    });

    const watch = el => { if (el && !el._qsBackWatch) { el._qsBackWatch = 1; mo.observe(el, { attributes: true, attributeFilter: ['class'] }); } };
    const mo = new MutationObserver(later);
    const scan = () => { document.querySelectorAll('.modal-overlay, #appDrawer').forEach(watch); };
    // la finestrella di conferma viene aggiunta e tolta dal body
    new MutationObserver(() => { scan(); later(); }).observe(document.body, { childList: true });
    scan();
    const baseSwitchBack = P.switchTab;
    P.switchTab = function () { const out = baseSwitchBack.apply(this, arguments); later(); return out; };
    ['qsBachecaOpen', 'qsBachecaBack', 'qsBachecaView', 'qsChatFull'].forEach(k => {
      const base = P[k];
      if (base) P[k] = function () { const out = base.apply(this, arguments); later(); return out; };
    });
  })();


  // ---------- 76. Contatore dei voti: italiano giusto col numero 1 ----------
  // "1 dicono sì" → "1 dice sì"; "servono 1 sì" → "serve ancora 1 sì". "servono 5 sì" diventa "servono ancora 5 sì",
  // così non si confonde con la bandierina della soglia (il totale di sì che servono, es. 6).
  const baseMeter76 = P.qsVoteMeter;
  if (baseMeter76) P.qsVoteMeter = function () {
    return baseMeter76.apply(this, arguments)
      .replace(/<b>1<\/b> dicono (sì|no)/g, '<b>1</b> dice $1')
      .replace(/<span>servono 1 sì<\/span>/, '<span>serve ancora 1 sì</span>')
      .replace(/<span>servono (\d+) sì<\/span>/, '<span>servono ancora $1 sì</span>');
  };


  // ---------- 77. Bacheca: il numerino sul tasto Bacheca segue subito i voti ----------
  // Si aggiornava solo al ridisegno completo (quando risponde il database): votando, la Bacheca diceva
  // "Da votare 2" e il tasto in basso ancora "3". Ora si aggiorna insieme all'elenco.
  const baseFeed77 = P.renderSocialFeed;
  if (baseFeed77) P.renderSocialFeed = function () {
    const out = baseFeed77.apply(this, arguments);
    if (this.qsUxNavBadge) this.qsUxNavBadge();
    return out;
  };
  // le segnalazioni appena votate non si contano più, come fa già il mazzo "Da votare" (anche prima che risponda il database)
  const basePending77 = P.qsPendingToVote;
  if (basePending77) P.qsPendingToVote = function () {
    const list = basePending77.apply(this, arguments);
    const jv = this._qsJustVoted;
    if (!jv || !jv.size) return list;
    const now = Date.now();
    return list.filter(r => !(jv.has(String(r.id)) && now - jv.get(String(r.id)) < 5000));
  };


  // ---------- 78. Intro: la Home entra mentre la sigla svanisce ----------
  // Prima tutto dietro il sipario restava fermo fino alla fine dell'uscita: si vedevano la sigla e la Home ferma
  // una sopra l'altra, e solo dopo partivano le entrate. Ora, appena comincia l'uscita (o "Salta"), riparte tutto.
  document.addEventListener('animationstart', e => {
    if (!e.target || e.target.id !== 'qsApertura') return;
    if (e.animationName === 'qs-op-out' || e.animationName === 'qs-op-skip') document.documentElement.classList.add('qs-op-leaving');
  });
  if (window.FantaApertura && FantaApertura.whenDone) FantaApertura.whenDone(() => document.documentElement.classList.remove('qs-op-leaving'));


  // ---------- 79. Bacheca: la foto della prossima segnalazione si scarica in anticipo ----------
  // così, quando si trascina la scheda, dietro la foto c'è già (e non compare a scatti)
  const baseFeed79 = P.renderSocialFeed;
  if (baseFeed79) P.renderSocialFeed = function () {
    const out = baseFeed79.apply(this, arguments);
    try {
      const card = document.querySelector('#tab-social .qs-vcard--swipe[data-qs-swipe]');
      const deck = card && this.qsVoteDeck ? this.qsVoteDeck() : [];
      const i = deck.findIndex(r => this.jsId(r.id) === card.dataset.qsSwipe);
      const next = deck.length > 1 ? deck[(i + 1) % deck.length] : null;
      const foto = next && this.safeImageUrl(next.foto);
      if (foto && foto !== this._qsPreFoto) { this._qsPreFoto = foto; const im = new Image(); im.src = foto; }
    } catch (e) {}
    return out;
  };


  // ---------- 80. Bacheca: la scheda nuova prende il posto di quella di dietro (niente doppio salto) ----------
  // Prima, dopo il voto, la scheda di dietro spariva, per quasi mezzo secondo non c'era niente e poi la scheda nuova
  // rientrava piccola e trasparente gonfiandosi oltre misura: sembrava arrivare due volte. Ora, se dietro c'era già
  // la prossima, la scheda nuova parte esattamente da lì (posizione, misura, trasparenza) e si assesta in un attimo.
  P.qsPeekSnap = function (pk) {
    const r = pk.getBoundingClientRect();
    this._qsPeekSnap = { id: pk.dataset.rid, left: r.left, top: r.top, width: r.width, op: +getComputedStyle(pk).opacity || 1, at: Date.now() };
  };
  const baseAnim80 = P.qsBachecaAnimate;
  P.qsBachecaAnimate = function (kind) {
    const live = document.querySelector('#tab-social .qs-vpeek--real');
    if (live) this.qsPeekSnap(live);
    const snap = this._qsPeekSnap;
    if (kind === 'in' && snap && Date.now() - snap.at < 600) {
      this._qsFromPeek = snap; this._qsPeekSnap = null;
      this._qsAnim = null; // nessuna entrata: la scheda è già lì
      return;
    }
    return baseAnim80.apply(this, arguments);
  };
  const baseFeed80 = P.renderSocialFeed;
  P.renderSocialFeed = function () {
    const out = baseFeed80.apply(this, arguments);
    const snap = this._qsFromPeek;
    if (!snap) return out;
    this._qsFromPeek = null;
    const card = document.querySelector('#tab-social .qs-vcard--swipe[data-qs-swipe]');
    if (!card || card.dataset.qsSwipe !== snap.id) return out;
    const r = card.getBoundingClientRect();
    const s = r.width ? snap.width / r.width : 1;
    card.style.transition = 'none';
    card.style.transformOrigin = '50% 0';
    card.style.transform = `translate(${(snap.left - r.left).toFixed(1)}px, ${(snap.top - r.top).toFixed(1)}px) scale(${s.toFixed(4)})`;
    card.style.opacity = String(snap.op);
    void card.offsetWidth;
    card.style.transition = 'transform .24s cubic-bezier(.2,.8,.3,1), opacity .18s ease-out';
    card.style.transform = '';
    card.style.opacity = '';
    setTimeout(() => { if (card.isConnected) { card.style.transition = ''; card.style.transformOrigin = ''; } }, 280);
    return out;
  };


  // ---------- 81. Bacheca "Tutte": divisa per giorni, cerca, filtri per stato, righe compatte, torna su ----------
  // Sul sito vero le segnalazioni sono tante: una lista unica non faceva capire di che giorno fosse ognuna.
  // Ora: un titoletto per giorno ("Oggi", "Ieri", "Sabato 13 dicembre" · quante sono);
  // si vedono gli ultimi 7 giorni e poi "Mostra i giorni prima". Cerca (docente, titolo, chi ha segnalato, categoria),
  // filtri e calendario stanno in un pannello che si apre dalla lente accanto a "Già decise" (scelta della Master, 23 dicembre).
  // Riga: foto solo se c'è, titolo, chi e quando, punti (verde +, rosso −, barrati se rifiutata, con "?" se da decidere);
  // in quelle da decidere anche i voti sì/no, che si aggiornano da soli.
  (function bachecaDays() {
    const DAYS_STEP = 7;
    const PEND_SHOWN = 3;
    const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
    const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const dayKey = t => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
    const dayLabel = t => {
      const d = new Date(t), now = new Date();
      const k = dayKey(t), today = dayKey(now.getTime());
      const yest = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime());
      if (k === today) return 'Oggi';
      if (k === yest) return 'Ieri';
      const g = GIORNI[d.getDay()];
      return g.charAt(0).toUpperCase() + g.slice(1) + ' ' + d.getDate() + ' ' + MESI[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '');
    };
    const hhmm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

    P.qsBachecaList = function (all, deck) {
      const toVote = new Set(deck.map(r => String(r.id)));
      const me = this.currentUser ? this.currentUser.username : '';
      const squad = this.qsMySquadIds ? this.qsMySquadIds() : new Set();
      const tests = {
        all: () => true,
        mine: r => !!me && r.autore === me,
        squad: r => this.qsBlistFilterIds(r).some(id => squad.has(id)),
        ok: r => r.stato === 'approvata',
        no: r => r.stato === 'rifiutata'
      };
      let f = this._qsBlistFilter || 'all';
      if (!tests[f] || (f === 'squad' && !squad.size)) f = 'all';
      const q = String(this._qsBlistQ || '').trim();
      const words = norm(q).split(/\s+/).filter(Boolean);
      const hay = r => norm([r.titolo, r.descrizione, r.autore, r.personaggiNomi || r.personaggioNome, r.categoria].join(' '));
      const match = r => !words.length || words.every(w => hay(r).includes(w));
      const when = r => this.qsParseItDate(r.data) || Number(r.creataAt) || 0;
      const seenAt = this._qsSeenAt || 0;
      const isNew = r => !!seenAt && r.autore !== me && (Number(r.creataAt) || when(r)) > seenAt;

      // 1. In cima: tutte quelle che il Master deve ancora decidere, dalla più nuova
      const pending = all.filter(r => r.stato === 'in_attesa').sort((a, b) => when(b) - when(a));
      // 2. Sotto: le decise (con ricerca, calendario e filtro), per giorno dalla più recente
      const decidedAll = all.filter(r => r.stato !== 'in_attesa');
      const list = decidedAll.filter(r => tests[f](r) && match(r)).sort((a, b) => when(b) - when(a));

      const days = [];
      list.forEach(r => {
        const t = when(r);
        const k = t ? dayKey(t) : 0;
        let d = days[days.length - 1];
        if (!d || d.k !== k) { d = { k, t, items: [] }; days.push(d); }
        d.items.push(r);
      });
      this._qsDayIndex = new Map(days.filter(d => d.k).map(d => [d.k, d.items.length]));
      const shownDays = words.length ? days.length : Math.max(DAYS_STEP, this._qsDaysShown || DAYS_STEP);
      const visible = days.slice(0, shownDays);
      const hiddenDays = days.slice(shownDays);

      const searchAnim = !!this._qsSearchAnim; this._qsSearchAnim = false;
      const reW = words.filter(w => w.length > 1).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const hl = txt => reW.length ? txt.replace(new RegExp(`(${reW.join('|')})`, 'gi'), '<mark class="qs-hl">$1</mark>') : txt;
      const people = toList(this.getData('fanta_users')).length || INITIAL_USERS.length;
      const boss = !!this.currentUser && this.currentUser.role === 'master';
      const ready = r => QSLogic.voteStatus(r.voters, people).reached;
      const lastVotes = this._qsLastVotes || (this._qsLastVotes = {});
      const row = (r, decided) => {
        const pts = Number(r.punti) || 0, num = QSLogic.formatPoints(pts), t = when(r);
        const foto = this.safeImageUrl(r.foto);
        const name = this.escapeHtml(r.autore || '?');
        const n = this.qsTalk(r).length, unread = this.qsUnread(r);
        const time = decided ? (t && r.data ? hhmm(t) : '') : (r.data ? this.escapeHtml(this.qsFriendlyDate(r.data)) : '');
        const sr = x => `<span class="qs-visually-hidden">${x}</span>`;
        let side, live = '';
        if (r.stato === 'approvata') side = `<span class="qs-rw-pt${pts > 0 ? ' is-pos' : pts < 0 ? ' is-neg' : ''}">${sr('Approvata: ')}${num}${sr(' punti')}</span>`;
        else if (r.stato === 'rifiutata') side = `<span class="qs-rw-pt is-void">${sr('Rifiutata, nessun punto. Erano ')}<s>${num}</s></span>`;
        else {
          side = `<span class="qs-rw-pt">${sr(`${toVote.has(String(r.id)) ? 'Da votare. ' : ''}Punti proposti: `)}${num}<i aria-hidden="true">?</i></span>`;
          const { yes, no } = QSLogic.voteTally(r.voters);
          const now = `${yes}-${no}`, was = lastVotes[r.id];
          lastVotes[r.id] = now;
          const w = k => Math.min(100, k / people * 100).toFixed(1);
          live = `<span class="qs-rw-live${was && was !== now ? ' is-bump' : ''}"><b class="is-yes">${yes} sì</b><span class="qs-rw-bar" aria-hidden="true"><i style="width:${w(yes)}%"></i><i style="width:${w(no)}%"></i></span><b class="is-no">${no} no</b></span>`;
        }
        const talk = n ? `<span class="qs-rw-com${unread ? ' is-new' : ''}">${this.qsIcon('chat-circle-dots', 'fill')}${unread || n}${sr(unread ? (unread === 1 ? ' commento nuovo' : ' commenti nuovi') : n === 1 ? ' commento' : ' commenti')}</span>` : '';
        // Solo per il Master: i punti da decidere sono un tasto con la corona (sezione 85)
        const crown = boss && r.stato === 'in_attesa';
        return `<li${crown ? ' class="qs-rwk"' : ''}>
          <button type="button" class="qs-rw${isNew(r) ? ' is-new' : ''}" onclick="app.qsBachecaOpen('${this.jsId(r.id)}')">
            ${foto ? `<span class="qs-rw-foto"><img src="${this.escapeHtml(foto)}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.remove()"></span>` : ''}
            <span class="qs-rw-txt">
              <b class="qs-rw-t">${isNew(r) ? '<span class="qs-rw-new">Nuova</span> ' : ''}${decided ? hl(this.escapeHtml(r.titolo)) : this.escapeHtml(r.titolo)}</b>
              <span class="qs-rw-meta"><span class="qs-rw-face" aria-hidden="true">${this.getUserAvatarHtml(r.autore || '?', '100%', '11px')}</span><span class="qs-rw-who">${decided ? hl(name) : name}${me && r.autore === me ? ' (tu)' : ''}${time ? ` · <time>${time}</time>` : ''}</span>${talk}</span>
              ${live}
            </span>
            ${crown ? '' : side}
          </button>${crown ? `
          <button type="button" class="qs-crown${ready(r) ? ' is-ready' : ''}" aria-haspopup="dialog" aria-label="Decidi il verdetto: ${this.escapeHtml(r.titolo)}, ${num} punti${ready(r) ? ', voti raggiunti' : ''}" onclick="app.qsRegiaOpen('${this.jsId(r.id)}', true)">${this.qsIcon('crown', 'fill')}<span>${num}<i>?</i></span></button>` : ''}
        </li>`;
      };

      const nNew = pending.filter(isNew).length;
      const pendHtml = `<section class="qs-bpend" aria-labelledby="qsPendH">
          <h3 class="qs-bsec-h" id="qsPendH"><span class="qs-bsec-t">Da decidere</span><span class="qs-bsec-n">${pending.length}</span>${nNew ? `<span class="qs-bsec-new">${nNew} ${nNew === 1 ? 'nuova' : 'nuove'}</span>` : ''}</h3>
          ${boss && pending.length
            ? [['Pronte: voti raggiunti', 'is-ready', pending.filter(ready)], ['Si vota ancora', '', pending.filter(r => !ready(r))]].filter(g => g[2].length)
              .map(g => `<h4 class="qs-bgrp ${g[1]}">${g[0]} · ${g[2].length}</h4><ul class="qs-blist" role="list">${g[2].map(r => row(r, false)).join('')}</ul>`).join('')
            : pending.length
            ? `<ul class="qs-blist qs-bpend-list" role="list" id="qsPendList">${pending.map((r, i) => {
                const li = row(r, false);
                return i < PEND_SHOWN || this._qsPendOpen ? li : li.replace('<li>', `<li hidden class="qs-bpend-more" style="--i:${i - PEND_SHOWN}">`);
              }).join('')}</ul>${pending.length > PEND_SHOWN ? `<button type="button" class="qs-blist-more qs-bpend-toggle" onclick="app.qsPendToggle()" aria-expanded="${!!this._qsPendOpen}" aria-controls="qsPendList"><span>${this._qsPendOpen ? 'Mostra meno' : `Mostra le altre ${pending.length - PEND_SHOWN}`}</span>${this.qsIcon(this._qsPendOpen ? 'caret-up' : 'caret-down', 'bold')}</button>` : ''}`
            : `<p class="qs-bsec-sub">Nessuna da decidere: il Master è in pari.</p>`}
        </section>`;

      const FL = { all: 'Tutte', mine: 'Le mie', squad: 'La mia squadra', ok: 'Approvate', no: 'Rifiutate' };
      const fOpts = ['all', 'mine', 'squad', 'ok', 'no'].filter(k => k !== 'squad' || squad.size).map(k => {
        const n = decidedAll.filter(r => tests[k](r) && match(r)).length;
        return `<button type="button" class="qs-bchip${f === k ? ' is-on' : ''}" aria-pressed="${f === k}" data-f="${k}" onclick="app.qsFiltPick('${k}')">${FL[k]} <small>${n}</small></button>`;
      }).join('');
      const filtOn = f !== 'all';

      let rowN = 0;
      const daysHtml = visible.map(d => {
        const id = `qsDay${d.k || 'x'}`;
        return `<section class="qs-bday" aria-labelledby="${id}">
          <h3 class="qs-bday-h" id="${id}"><span class="qs-bday-name">${d.t ? dayLabel(d.t) : 'Senza data'}</span></h3>
          <ul class="qs-blist" role="list">${d.items.map(r => row(r, true).replace('<li>', `<li style="--i:${rowN++}">`)).join('')}</ul>
        </section>`;
      }).join('');
      const left = hiddenDays.reduce((a, d) => a + d.items.length, 0);
      const more = hiddenDays.length
        ? `<button type="button" class="qs-blist-more qs-bday-more" onclick="app.qsDaysMore()"><span>Mostra i giorni prima (${left} ${left === 1 ? 'segnalazione' : 'segnalazioni'})</span>${this.qsIcon('caret-down', 'bold')}</button>`
        : '';
      const emptyText = words.length ? `Nessuna segnalazione decisa trovata per “${this.escapeHtml(q)}”.`
        : f === 'mine' ? 'Nessuna tua segnalazione è stata ancora decisa.'
        : f === 'squad' ? 'Nessuna segnalazione decisa sulle persone della tua squadra, per ora.'
        : 'Nessuna segnalazione decisa, per ora.';
      const found = words.length ? (list.length === 1 ? '1 trovata' : `${list.length} trovate`) : '';

      // Lente chiusa: ricerca o filtro attivi restano scritti sotto il titolo, con "Togli"
      const open = !!this._qsToolsOpen, active = filtOn || !!words.length;
      const status = active
        ? `<p class="qs-bstat"><span aria-live="polite" id="qsBlistFound">Stai vedendo: <b>${[filtOn ? FL[f] : '', words.length ? `“${this.escapeHtml(q)}”` : ''].filter(Boolean).join(' · ')}</b>${found ? ` · ${found}` : ''}</span> <button type="button" onclick="app.qsToolsClear()">Togli</button></p>`
        : '';
      const histHtml = `<section class="qs-bhist" aria-labelledby="qsHistH">
          <span class="qs-bhist-anchor" id="qsHistAnchor" aria-hidden="true"></span>
          <div class="qs-bhist-top">
            <h3 class="qs-bsec-h" id="qsHistH"><span class="qs-bsec-t">Già decise</span><span class="qs-bsec-n">${decidedAll.length}</span></h3>
            <button type="button" class="qs-blens${active ? ' is-active' : ''}" id="qsToolsBtn" onclick="app.qsToolsToggle()" aria-expanded="${open}" aria-controls="qsTools" aria-label="Cerca e filtra">${this.qsIcon('magnifying-glass', 'bold')}</button>
          </div>
          <div class="qs-btool" id="qsTools"${open ? '' : ' hidden'}>
            <div class="qs-bsearch" role="search">
              <label class="qs-visually-hidden" for="qsBlistQ">Cerca nelle segnalazioni già decise</label>
              ${this.qsIcon('magnifying-glass', 'fill')}
              <input id="qsBlistQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="Cerca" value="${this.escapeHtml(q)}" oninput="app.qsBlistSearch(this.value)">
              ${q ? `<button type="button" class="qs-bsearch-x" onclick="app.qsBlistSearch('', true)" aria-label="Cancella la ricerca">${this.qsIcon('x', 'bold')}</button>` : ''}
            </div>
            <div class="qs-bchips" role="group" aria-label="Mostra">${fOpts}</div>
            <button type="button" class="qs-bgoday" id="qsCalBtn" onclick="app.qsCalToggle()" aria-expanded="${!!this._qsCalOpen}" aria-controls="qsCal">${this.qsIcon('calendar-dots', 'fill')}<span>Vai a un giorno</span>${this.qsIcon('caret-down', 'bold')}</button>
            ${this._qsCalOpen ? this.qsCalHtml() : ''}
          </div>
          ${status}
          ${list.length ? daysHtml + more : `<p class="qs-blist-empty" role="status">${emptyText}</p>`}
        </section>`;

      return `<div class="qs-bacheca-list qs-bdays${searchAnim ? ' is-searched' : ''}">${pendHtml}${histHtml}</div>`;
    };

    // La lente apre e chiude il pannello con Cerca, filtri e calendario (senza ridisegnare la lista)
    P.qsToolsToggle = function () {
      this._qsToolsOpen = !this._qsToolsOpen;
      if (this.playSound) this.playSound('click');
      const box = document.getElementById('qsTools'), btn = document.getElementById('qsToolsBtn');
      if (!box || !btn) return;
      if (!this._qsToolsOpen) { this._qsCalOpen = false; const c = document.getElementById('qsCal'); if (c) c.remove(); const g = document.getElementById('qsCalBtn'); if (g) g.setAttribute('aria-expanded', 'false'); }
      box.hidden = !this._qsToolsOpen;
      box.classList.toggle('is-in', this._qsToolsOpen);
      btn.setAttribute('aria-expanded', String(this._qsToolsOpen));
    };
    P.qsToolsClear = function () {
      this._qsBlistQ = '';
      this.qsBlistFilter('all');
      const b = document.getElementById('qsToolsBtn');
      if (b) b.focus({ preventScroll: true });
    };
    P.qsFiltPick = function (k) {
      this.qsBlistFilter(k);
      const b = document.querySelector(`#qsTools .qs-bchip[data-f="${k}"]`);
      if (b) b.focus({ preventScroll: true });
    };

    P.qsDaysMore = function () {
      const shown = document.querySelectorAll('#tab-social .qs-bday').length;
      this._qsDaysShown = shown + DAYS_STEP;
      const before = shown;
      this.renderSocialFeed();
      // il primo giorno nuovo riceve il focus (chi usa la tastiera non torna in cima)
      const secs = document.querySelectorAll('#tab-social .qs-bday');
      const first = secs[before] && secs[before].querySelector('.qs-bday-h');
      if (first) { first.setAttribute('tabindex', '-1'); first.focus({ preventScroll: true }); }
      secs.forEach((s, i) => { if (i >= before) s.classList.add('qs-bday-reveal'); });
    };

    let qTimer = 0;
    P.qsBlistSearch = function (v, now) {
      this._qsBlistQ = v;
      clearTimeout(qTimer);
      const box = document.querySelector('#tab-social .qs-bsearch');
      if (box && !now) box.classList.add('is-busy');
      const run = () => {
        this._qsSearchAnim = true;
        const inp = document.getElementById('qsBlistQ');
        const had = inp && document.activeElement === inp;
        const pos = had ? inp.selectionStart : null;
        this.renderSocialFeed();
        const n = document.getElementById('qsBlistQ');
        if (n && (had || now)) { n.focus({ preventScroll: true }); const p = now ? 0 : pos; try { n.setSelectionRange(p, p); } catch (e) {} }
      };
      if (now) run(); else qTimer = setTimeout(run, 260);
    };

    // cambiando filtro si riparte dagli ultimi 7 giorni
    const baseFilter81 = P.qsBlistFilter;
    P.qsBlistFilter = function () { this._qsDaysShown = 0; return baseFilter81.apply(this, arguments); };

    // Dalla Home ("vedi le decise"): si apre "Tutte" con il filtro sulle approvate, in cima
    P.qsHomeSeeDecided = function () {
      this._qsBlistFilter = 'ok'; this._qsBlistQ = ''; this._qsDaysShown = 0;
      this.switchTab('social');
      if (this.currentTab !== 'social') return;
      if (this.qsBachecaView) this.qsBachecaView('tutte');
      setTimeout(() => {
        const h = document.querySelector('#tab-social .qs-bhist');
        if (h) window.scrollTo({ top: Math.max(0, h.getBoundingClientRect().top + scrollY - 90), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }, 120);
    };

    // Il titoletto del giorno resta sotto la barra in alto (che sul telefono si nasconde scendendo)
    const setHead = () => {
      const hd = document.querySelector('.qs-header');
      const pos = hd ? getComputedStyle(hd).position : '';
      document.documentElement.style.setProperty('--qs-bday-top', `${hd && (pos === 'sticky' || pos === 'fixed') ? hd.offsetHeight : 0}px`);
    };
    window.addEventListener('resize', setHead);

    // "Torna su" (stesso tasto del Regolamento): solo in Bacheca › Tutte, dopo aver scorso un po'
    let topBtn = null, ticking = false;
    const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const listOn = () => window.app && app.currentTab === 'social' && !!document.querySelector('#tab-social .qs-bdays')
      && !document.documentElement.classList.contains('qs-chat-lock');
    const update = () => {
      ticking = false;
      if (!document.body) return;
      const on = listOn() && scrollY > 700;
      if (!topBtn && !on) return;
      if (!topBtn) {
        topBtn = document.createElement('button');
        topBtn.type = 'button';
        topBtn.className = 'qs-rb-top qs-bl-top';
        topBtn.setAttribute('aria-label', 'Torna su');
        topBtn.innerHTML = window.app && app.qsIcon ? app.qsIcon('arrow-up', 'bold') : '↑';
        topBtn.addEventListener('click', () => {
          window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' });
          topBtn.blur();
        });
        document.body.appendChild(topBtn);
      }
      topBtn.classList.toggle('is-on', on);
      if (!on && topBtn.contains(document.activeElement)) topBtn.blur();
    };
    const kick = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', kick, { passive: true });
    const baseFeed81 = P.renderSocialFeed;
    P.renderSocialFeed = function () { const out = baseFeed81.apply(this, arguments); setHead(); kick(); return out; };
    const baseTab81 = P.switchTab;
    if (baseTab81) P.switchTab = function () { const out = baseTab81.apply(this, arguments); kick(); return out; };
  })();


  // ---------- 82. Bacheca "Tutte": calendario per saltare a un giorno ----------
  // Nel pannello della lente, "Vai a un giorno" apre il mese (sotto, dentro il pannello);
  // i giorni con segnalazioni hanno un pallino e il numero; toccandone uno la lista ci arriva
  // (caricando i giorni che servono) e il calendario si chiude. Frecce per cambiare mese, Esc per chiudere.
  (function bachecaCalendar() {
    const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
    const GG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
    const key = (y, m, d) => y * 10000 + (m + 1) * 100 + d;
    const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    P.qsCalHtml = function () {
      const idx = this._qsDayIndex || new Map();
      const keys = [...idx.keys()].sort((a, b) => a - b);
      const now = new Date();
      const mk = k => Math.floor(k / 10000) * 12 + (Math.floor(k / 100) % 100) - 1;
      const minM = keys.length ? mk(keys[0]) : now.getFullYear() * 12 + now.getMonth();
      const maxM = Math.max(keys.length ? mk(keys[keys.length - 1]) : minM, now.getFullYear() * 12 + now.getMonth());
      let cur = this._qsCalMonth != null ? this._qsCalMonth : (keys.length ? mk(keys[keys.length - 1]) : maxM);
      cur = Math.max(minM, Math.min(maxM, cur));
      this._qsCalMonth = cur;
      const y = Math.floor(cur / 12), m = cur % 12;
      const first = new Date(y, m, 1), nDays = new Date(y, m + 1, 0).getDate();
      const lead = (first.getDay() + 6) % 7; // si parte dal lunedì
      const today = key(now.getFullYear(), now.getMonth(), now.getDate());
      let cells = '';
      for (let i = 0; i < lead; i++) cells += '<span class="qs-bcal-d is-pad" aria-hidden="true"></span>';
      let monthTot = 0;
      for (let d = 1; d <= nDays; d++) {
        const k = key(y, m, d), n = idx.get(k) || 0;
        monthTot += n;
        const cls = `qs-bcal-d${k === today ? ' is-today' : ''}`;
        if (n) {
          const lab = `${GG[new Date(y, m, d).getDay()]} ${d} ${MESI[m].toLowerCase()}, ${n} ${n === 1 ? 'segnalazione' : 'segnalazioni'}${k === today ? ', oggi' : ''}`;
          cells += `<button type="button" class="${cls} has-n" data-k="${k}" onclick="app.qsCalGo(${k})" aria-label="${lab}"><b>${d}</b><i>${n > 9 ? '9+' : n}</i></button>`;
        } else {
          cells += `<span class="${cls}" aria-hidden="true"><b>${d}</b></span>`;
        }
      }
      const prev = cur > minM, next = cur < maxM;
      return `<div class="qs-bcal" id="qsCal" role="group" aria-label="Calendario delle segnalazioni">
        <div class="qs-bcal-head">
          <button type="button" class="qs-bcal-nav" onclick="app.qsCalMonth(-1)" aria-label="Mese prima"${prev ? '' : ' disabled'}>${this.qsIcon('caret-left', 'bold')}</button>
          <p class="qs-bcal-title" aria-live="polite"><b>${MESI[m]} ${y}</b><span>${monthTot ? `${monthTot} ${monthTot === 1 ? 'segnalazione' : 'segnalazioni'}` : 'Nessuna segnalazione'}</span></p>
          <button type="button" class="qs-bcal-nav" onclick="app.qsCalMonth(1)" aria-label="Mese dopo"${next ? '' : ' disabled'}>${this.qsIcon('caret-right', 'bold')}</button>
        </div>
        <div class="qs-bcal-wd" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>G</span><span>V</span><span>S</span><span>D</span></div>
        <div class="qs-bcal-grid">${cells}</div>
      </div>`;
    };

    const keepFocus = (sel) => { const el = document.querySelector(sel); if (el) el.focus({ preventScroll: true }); };
    P.qsCalToggle = function (open) {
      this._qsCalOpen = open === undefined ? !this._qsCalOpen : !!open;
      if (this._qsCalOpen) this._qsCalMonth = null;
      if (this.playSound) this.playSound('click');
      this.renderSocialFeed();
      const cal = document.getElementById('qsCal');
      if (cal) {
        if (!reduce()) cal.classList.add('is-in');
      }
      if (!this._qsCalOpen) { keepFocus('#qsCalBtn'); return; }
      // a fuoco il giorno più recente del mese aperto
      const days = document.querySelectorAll('#qsCal .qs-bcal-d.has-n');
      if (days.length) days[days.length - 1].focus({ preventScroll: true }); else keepFocus('#qsCal .qs-bcal-nav');
    };
    P.qsCalMonth = function (delta) {
      this._qsCalMonth = (this._qsCalMonth || 0) + delta;
      this.renderSocialFeed();
      const b = document.querySelector(`#qsCal .qs-bcal-nav:${delta < 0 ? 'first-child' : 'last-child'}`);
      if (b && !b.disabled) b.focus({ preventScroll: true }); else keepFocus('#qsCal .qs-bcal-d.has-n');
    };
    P.qsCalGo = function (k) {
      this._qsCalOpen = false;
      // carica abbastanza giorni da arrivare a quello scelto
      const keys = [...(this._qsDayIndex || new Map()).keys()].sort((a, b) => b - a);
      const pos = keys.indexOf(k);
      // +7: qualche giorno dopo quello scelto, così la pagina è abbastanza lunga da portarlo sotto la fascia
      if (pos >= 0) this._qsDaysShown = Math.max(this._qsDaysShown || 7, Math.ceil((pos + 1) / 7) * 7 + 7);
      this.renderSocialFeed();
      const h = document.getElementById(`qsDay${k}`);
      if (!h) return;
      const top = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--qs-bday-top')) || 0) + 6;
      const y = h.closest('.qs-bday').getBoundingClientRect().top + scrollY - top + 2;
      // vicino: scivola; lontano: salta subito (una scivolata di migliaia di pixel stanca)
      const far = Math.abs(y - scrollY) > innerHeight * 1.5;
      window.scrollTo({ top: Math.max(0, y), behavior: reduce() || far ? 'auto' : 'smooth' });
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    };

    // Esc chiude il calendario; il focus torna al tasto
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !window.app || !app._qsCalOpen) return;
      if (!document.getElementById('qsCal')) return;
      e.preventDefault(); e.stopPropagation();
      app.qsCalToggle(false);
    }, true);
    // cambiando pagina il calendario si chiude
    const baseTab82 = P.switchTab;
    if (baseTab82) P.switchTab = function (tab) { this._qsCalOpen = false; if (tab !== 'social') this._qsToolsOpen = false; return baseTab82.apply(this, arguments); };
  })();


  // ---------- 83. Bacheca: "Nuova" dall'ultima visita ----------
  // "Nuova": arrivata dopo l'ultima volta che hai aperto la Bacheca. Il momento si legge entrando e si salva subito,
  // così le etichette restano finché sei in Bacheca e spariscono alla visita dopo. La prima volta nessuna è "nuova".
  const seenKey83 = () => `qsBachecaSeen:${window.app && app.currentUser ? app.currentUser.username : ''}`;
  const baseTab83 = P.switchTab;
  if (baseTab83) P.switchTab = function (tab) {
    if (tab === 'social' && this.currentTab !== 'social' && this.currentUser) {
      let prev = 0;
      try { prev = Number(localStorage.getItem(seenKey83())) || 0; localStorage.setItem(seenKey83(), String(Date.now())); } catch (e) {}
      this._qsSeenAt = prev;
    }
    return baseTab83.apply(this, arguments);
  };


  // ---------- 84. Bacheca: "Da decidere" le prime tre (le altre si espandono) e Cerca che segue la tastiera ----------
  P.qsPendToggle = function () {
    this._qsPendOpen = !this._qsPendOpen;
    if (this.playSound) this.playSound('click');
    const list = document.getElementById('qsPendList');
    const btn = document.querySelector('#tab-social .qs-bpend-toggle');
    if (!list || !btn) { this.renderSocialFeed(); return; }
    // senza ridisegnare: si mostrano/nascondono le righe, entrano a cascata
    list.querySelectorAll('li.qs-bpend-more').forEach(li => {
      li.hidden = !this._qsPendOpen;
      li.classList.toggle('qs-blist-reveal', this._qsPendOpen);
    });
    const n = list.querySelectorAll('li.qs-bpend-more').length;
    btn.setAttribute('aria-expanded', String(this._qsPendOpen));
    btn.innerHTML = `<span>${this._qsPendOpen ? 'Mostra meno' : `Mostra le altre ${n}`}</span>${this.qsIcon(this._qsPendOpen ? 'caret-up' : 'caret-down', 'bold')}`;
    if (!this._qsPendOpen) {
      // chiudendo, se il tasto è finito fuori vista si torna al titolo
      const h = document.getElementById('qsPendH');
      if (h && h.getBoundingClientRect().top < 0) window.scrollTo({ top: h.getBoundingClientRect().top + scrollY - 90, behavior: 'auto' });
    }
  };
  // uscendo dalla Bacheca "Da decidere" torna chiusa
  const baseTab84 = P.switchTab;
  if (baseTab84) P.switchTab = function (tab) { if (tab !== 'social') this._qsPendOpen = false; return baseTab84.apply(this, arguments); };

  // Cerca sul telefono: toccando il campo, "Già decise" sale in cima (pannello in alto, risultati subito sotto,
  // sopra la tastiera); mentre scrivi resta lì anche se i risultati sono pochi; "Cerca" sulla tastiera la chiude.
  (function searchKeyboard() {
    const phone = () => !(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) || innerWidth < 900;
    const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    // scivolata fatta a mano: la meta si ricalcola a ogni fotogramma, così arriva sempre esatta sotto il bordo
    let anim = 0;
    const target = () => {
      // si sale finché "Già decise" (con Cerca) arriva in cima; i risultati sono subito sotto
      const a = document.getElementById('qsHistAnchor');
      return a ? Math.max(0, a.getBoundingClientRect().top + scrollY) : null;
    };
    const pin = (smooth) => {
      cancelAnimationFrame(anim);
      const y0 = scrollY, y1 = target();
      if (y1 == null || Math.abs(y1 - y0) < 4) return;
      if (!smooth || reduce()) { window.scrollTo(0, y1); return; }
      const t0 = performance.now(), T = 320;
      const step = now => {
        const k = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - k, 3);
        const goal = target(); if (goal == null) return;
        window.scrollTo(0, y0 + (goal - y0) * e);
        if (k < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    };
    const setOn = on => document.documentElement.classList.toggle('qs-bq-on', !!on);
    document.addEventListener('focusin', e => {
      if (!e.target || e.target.id !== 'qsBlistQ' || !phone()) return;
      setOn(true);
      // la tastiera impiega un attimo ad aprirsi: si sale dopo, così la posizione è quella giusta
      setTimeout(() => pin(true), 60);
      // a scorrimento finito si corregge l'ultimo pezzetto (il telefono a volte sposta ancora la pagina)
      let fix = 0;
      const settle = () => { clearTimeout(fix); fix = setTimeout(() => { if (document.documentElement.classList.contains('qs-bq-on')) pin(false); }, 120); };
      window.addEventListener('scroll', settle, { passive: true });
      setTimeout(() => window.removeEventListener('scroll', settle), 1500);
    });
    document.addEventListener('focusout', e => {
      if (!e.target || e.target.id !== 'qsBlistQ') return;
      setTimeout(() => { const a = document.activeElement; if (!a || a.id !== 'qsBlistQ') setOn(false); }, 80);
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target || e.target.id !== 'qsBlistQ') return;
      e.preventDefault();
      if (window.app) app.qsBlistSearch(e.target.value, true);
      const inp = document.getElementById('qsBlistQ');
      if (inp && phone()) inp.blur(); // chiude la tastiera, i risultati restano
    });
    // dopo ogni ridisegno della ricerca il campo resta in cima
    const baseSearch84 = P.qsBlistSearch;
    P.qsBlistSearch = function () {
      const out = baseSearch84.apply(this, arguments);
      if (document.documentElement.classList.contains('qs-bq-on')) setTimeout(() => pin(false), 300);
      return out;
    };
    // con la tastiera aperta (lo spazio visibile si accorcia) si rimette in posizione
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => {
      if (document.documentElement.classList.contains('qs-bq-on')) pin(false);
    });
  })();

  // ---------- 85. Bacheca del Master: la corona sui punti e il foglio del verdetto (scelta della Master, 24 dicembre) ----------
  // Solo per il Master. In "Tutte" i punti delle segnalazioni da decidere sono un tasto con la corona (giallo se i voti
  // necessari ci sono già); dentro la segnalazione, al posto della "Regia del Master", un tasto solo. Tutti e due aprono
  // lo stesso foglio: testimoni, punti proposti, chi prende i punti, commenti, punti da dare, Approva e Rifiuta.
  // Il Pannello Master non cambia.
  (function regia() {
    const isBoss = app => !!app.currentUser && app.currentUser.role === 'master';
    const listNames = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}`;
    const who = r => r.personaggiNomi || r.personaggioNome || '';
    // Le voci dello storico nate da questa segnalazione: quella dell'approvazione (scritta da approveReport) e quella che la annulla
    const creditOf = r => `${who(r)}: ${r.titolo} (Approvata dal Master)`;
    const undoOf = r => `${who(r)}: ${r.titolo} (Approvazione annullata dal Master)`;

    // Le squadre che prenderebbero i punti: stessa regola di approveReport
    P.qsRegiaWinners = function (r) {
      const ids = Array.isArray(r.personaggiIds) && r.personaggiIds.length ? r.personaggiIds : [r.personaggioId].filter(Boolean);
      const teams = this.getData('fanta_teams') || {};
      return Object.keys(teams).filter(c => {
        const t = this.normalizeTeam(teams[c]);
        return t.confirmed && ids.some(id => t.docenti.includes(id) || t.collega === id);
      });
    };
    // Quanti punti di questa segnalazione ha oggi una squadra (approvazione meno annullamenti)
    const netOf = (app, team, r) => {
      const a = creditOf(r), b = undoOf(r);
      const net = app.toList(team && team.puntiStorico).reduce((t, h) => t + (h && (h.motivo === a || h.motivo === b) ? Number(h.pt) || 0 : 0), 0);
      if (!net) return 0;
      // due approvate con lo stesso titolo e le stesse persone: si toglie solo la parte di questa
      const twin = toList(app.getData('fanta_reports')).some(x => x && x.id !== r.id && x.stato === 'approvata' && creditOf(x) === a);
      return twin ? Number(r.punti) || 0 : net;
    };
    P.qsRegiaPaid = function (r) {
      const teams = this.getData('fanta_teams') || {};
      return Object.keys(teams).map(c => ({ c, pt: netOf(this, teams[c], r) })).filter(x => x.pt);
    };

    // Rifiutare una segnalazione già approvata toglie davvero i punti: una voce contraria nello storico di chi li aveva presi
    const baseReject = P.rejectReport;
    P.rejectReport = function (rid) {
      if (!isBoss(this)) return;
      const found = this.findReport(rid);
      if (!found || found.stato !== 'approvata') return baseReject.apply(this, arguments);
      const rep = { ...found };
      const paid = this.qsRegiaPaid(rep);
      const ref = this.dbRef(`fanta_reports/${this.safeKey(rep.id)}`);
      return this.dbWrite(ref && ref.update({ stato: 'rifiutata' })).then(ok => {
        if (!ok) return false;
        const date = new Date().toLocaleDateString('it-IT');
        return Promise.all(paid.map(({ c }) => {
          const tRef = this.dbRef(`fanta_teams/${c}`);
          return this.dbWrite(tRef && tRef.transaction(cur => {
            const t = this.normalizeTeam(cur);
            const net = netOf(this, t, rep);
            if (net) t.puntiStorico.push({ data: date, motivo: undoOf(rep), pt: -net });
            return t;
          }));
        })).then(res => {
          const names = paid.map(x => x.c), pt = paid.length ? QSLogic.formatPoints(paid[0].pt) : '';
          this.dbPrependToList('fanta_notices', {
            id: 'notice-rejected-' + Date.now(),
            tipo: 'RISULTATO SEGNALAZIONE', icona: '❌', badge: 'Annullata',
            titolo: `❌ Approvazione Annullata: ${who(rep)}`,
            data: date,
            testo: `Il Master ha cambiato verdetto: "${rep.titolo}" non è più approvata.${names.length ? ` Punti annullati (${pt}) a: ${names.join(', ')}.` : ' Nessun punto da togliere.'}`
          });
          if (res.every(Boolean)) {
            this.playSound('click');
            this.showToast(names.length ? `Verdetto cambiato: ${pt} ${paid[0].pt > 0 ? 'tolti' : 'annullati'} a ${listNames(names)}.` : 'Verdetto cambiato: nessun punto da togliere.', 'info');
          }
          this.render();
          return true;
        });
      });
    };

    // Dentro la segnalazione: un tasto al posto del riquadro. Nel Pannello Master resta il riquadro di sempre.
    const basePanelCard = P.qsMasterPendingCard;
    if (basePanelCard) P.qsMasterPendingCard = function () {
      this._qsInPanel = true;
      try { return basePanelCard.apply(this, arguments); } finally { this._qsInPanel = false; }
    };
    const baseBox = P.qsMasterBox;
    P.qsMasterBox = function (r) {
      if (this._qsInPanel || !isBoss(this)) return baseBox.apply(this, arguments);
      const wait = r.stato === 'in_attesa';
      return `<button type="button" class="qs-regia-open${wait ? '' : ' is-done'}" aria-haspopup="dialog" onclick="app.qsRegiaOpen('${this.jsId(r.id)}')">${this.qsIcon('crown', 'fill')}<span>${wait ? 'Decidi il verdetto' : 'Cambia verdetto'}</span></button>`;
    };

    // Finito di votare: al Master si offre il passo dopo
    const baseDone = P.qsBachecaVote;
    P.qsBachecaVote = function (deck) {
      const html = baseDone.apply(this, arguments);
      if (deck.length || !isBoss(this)) return html;
      const n = toList(this.getData('fanta_reports')).filter(r => r && r.stato === 'in_attesa').length;
      const out = html.replace(/(<p class="qs-bdone-sub">)[\s\S]*?(<\/p>)/, `$1${n ? 'Ora tocca a te decidere.' : 'Nessun verdetto in sospeso.'}$2`);
      return n ? out.replace(/<button type="button" class="qs-btn qs-btn--primary"[\s\S]*?<\/button>/,
        `<button type="button" class="qs-btn qs-btn--primary" onclick="app.qsBachecaView('tutte');window.scrollTo(0, 0)">${this.qsIcon('crown', 'fill')}<span>${n === 1 ? 'Hai 1 verdetto da dare' : `Hai ${n} verdetti da dare`}</span></button>`) : out;
    };

    // ----- Chi ha votato sì e chi no: solo per il Master, chiuso finché non lo tocchi -----
    // Nel Pannello Master e per gli altri giocatori non compare niente.
    const whoVoted = (app, r, sheet) => {
      const esc = t => app.escapeHtml(t), rid = app.jsId(r.id), v = r.voters || {};
      const open = (sheet ? app._qsWhoSheet : app._qsWhoCard) === rid, id = `qsWho${sheet ? 'S' : ''}-${rid}`;
      const users = toList(app.getData('fanta_users')).map(u => u && u.username).filter(Boolean);
      const people = users.length ? users : INITIAL_USERS.map(u => u.username);
      const voted = n => v[n] === 1 || v[n] === -1;
      const all = people.concat(Object.keys(v).filter(n => !people.includes(n) && voted(n)));
      const name = n => `<li><span class="qs-sticker qs-sticker--sm" aria-hidden="true">${app.getUserAvatarHtml(n, '100%', '14px')}</span><span>${n === app.currentUser.username ? 'Tu' : esc(n)}${n === r.autore ? ' <small>ha segnalato</small>' : ''}</span></li>`;
      const group = (cls, label, list) => `<div class="${cls}"><b>${label} · ${list.length}</b>${list.length ? `<ul role="list">${list.map(name).join('')}</ul>` : '<p>Nessuno</p>'}</div>`;
      const miss = all.filter(n => !voted(n));
      return `
        <div class="qs-who">
          <button type="button" class="qs-who-btn" aria-expanded="${open}" aria-controls="${id}" onclick="app.qsWhoToggle('${rid}', ${!!sheet}, this)"><span>Chi ha votato</span>${app.qsIcon('caret-down', 'bold')}</button>
          <div class="qs-who-list" id="${id}"${open ? '' : ' hidden'}>
            ${group('qs-who-y', 'Sì', all.filter(n => v[n] === 1))}
            ${group('qs-who-n', 'No', all.filter(n => v[n] === -1))}
            ${miss.length ? group('qs-who-m', r.stato !== 'in_attesa' ? 'Non ha votato' : miss.length === 1 ? 'Manca' : 'Mancano', miss) : ''}
          </div>
        </div>`;
    };
    P.qsWhoToggle = function (rid, sheet, btn) {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      this[sheet ? '_qsWhoSheet' : '_qsWhoCard'] = open ? rid : null;
      btn.setAttribute('aria-expanded', open);
      btn.nextElementSibling.hidden = !open;
    };
    const baseMeter85 = P.qsVoteMeter;
    P.qsVoteMeter = function (r) {
      const html = baseMeter85.apply(this, arguments);
      return this._qsInPanel || !isBoss(this) ? html : html + whoVoted(this, r, false);
    };
    const baseOpen85 = P.qsBachecaOpen;
    P.qsBachecaOpen = function () { this._qsWhoCard = null; return baseOpen85.apply(this, arguments); };

    // ----- Il foglio -----
    const box = () => document.getElementById('qsRegia');
    const inputOf = d => d.querySelector('.qs-regia-step input');

    P.qsRegiaHtml = function (r, full) {
      const esc = t => this.escapeHtml(t), rid = this.jsId(r.id);
      const people = toList(this.getData('fanta_users')).length || INITIAL_USERS.length;
      const v = QSLogic.voteStatus(r.voters, people), wait = r.stato === 'in_attesa', ok = r.stato === 'approvata';
      const { wit } = this.qsSalaSocial(r), talk = this.qsTalk(r), prop = this.qsSalaProposal(talk, r);
      const foto = full && this.safeImageUrl(r.foto);
      const fact = (icon, html) => `<li>${this.qsIcon(icon, 'fill')}<span>${html}</span></li>`;
      const facts = [fact('eyes', wit.length ? `${wit.length === 1 ? "C'era" : "C'erano"} <b>${esc(listNames(wit))}</b>` : 'Nessun testimone')];
      if (prop && !ok) facts.push(fact('scales', `Nei commenti ${prop.n === 1 ? 'propongono' : `${prop.n} persone propongono`} <b>${QSLogic.formatPoints(prop.pts)}</b> <button type="button" onclick="app.qsRegiaSet(${prop.pts})">Usa ${QSLogic.formatPoints(prop.pts)}</button>`));
      let paid = [];
      if (ok) {
        paid = this.qsRegiaPaid(r);
        facts.push(fact('users-three', paid.length ? `Li ${paid.length === 1 ? 'ha' : 'hanno'} presi <b>${esc(listNames(paid.map(x => x.c)))}</b>` : 'Nello storico delle squadre non risultano punti dati per questa segnalazione'));
      } else {
        const win = this.qsRegiaWinners(r);
        facts.push(fact('users-three', win.length ? `I punti vanno a <b>${esc(listNames(win))}</b>${who(r) ? ` (in squadra: ${esc(who(r))})` : ''}` : `Nessuna squadra ha ${esc(who(r) || 'questa persona')}: i punti non vanno a nessuno`));
      }
      if (talk.length) {
        const last = talk.slice(-3), more = talk.length - last.length;
        facts.push(fact('chat-circle-dots', `${more ? `<small>Gli ultimi 3 di ${talk.length} commenti</small>` : ''}${last.map(c => `<span class="qs-regia-say"><b>${esc(c.autore || '?')}:</b> ${esc(c.testo)}</span>`).join('')}`));
      }
      const pts = Number(r.punti) || 0;
      const undo = paid.length ? `Rifiuta e ${paid[0].pt > 0 ? 'togli' : 'annulla'} ${QSLogic.formatPoints(paid[0].pt)}` : 'Rifiuta';
      return `
        <div class="qs-regia-card">
          <header class="qs-regia-head">
            <span class="qs-row-icon qs-row-icon--cobalt">${this.qsIcon('crown', 'fill')}</span>
            <div>
              <h2 id="qsRegiaT" tabindex="-1" autofocus>${esc(r.titolo || 'Segnalazione')}</h2>
              <p>di ${esc(r.autore || '?')} · <b class="is-yes">${v.yes} sì</b> <b class="is-no">${v.no} no</b>${wait ? (v.reached ? ' · voti raggiunti' : ` · ${v.missing === 1 ? 'manca 1 sì' : `mancano ${v.missing} sì`}`) : ok ? ' · approvata' : ' · rifiutata'}</p>
            </div>
            <button type="button" class="qs-regia-x" onclick="app.qsRegiaClose()" aria-label="Chiudi">${this.qsIcon('x', 'bold')}</button>
          </header>
          <div class="qs-regia-body">
            ${foto ? `<img class="qs-regia-foto" src="${esc(foto)}" alt="" onerror="this.remove()">` : ''}
            ${full && r.descrizione ? `<p class="qs-regia-txt">${esc(r.descrizione)}</p>` : ''}
            ${whoVoted(this, r, true)}
            <ul class="qs-regia-facts" role="list">${facts.join('')}</ul>
          </div>
          <footer class="qs-regia-foot">
            ${ok ? '' : `<div class="qs-regia-step">
              <label for="masterPtEdit-${rid}">Punti da dare</label>
              <button type="button" onclick="app.qsRegiaStep(-5)" aria-label="5 punti in meno">−</button>
              <input type="number" id="masterPtEdit-${rid}" class="qs-input" value="${pts}" oninput="app.qsRegiaSync()">
              <button type="button" onclick="app.qsRegiaStep(5)" aria-label="5 punti in più">+</button>
            </div>`}
            <div class="qs-regia-act">
              ${ok ? '' : `<button type="button" class="qs-btn qs-btn--yes" data-ok onclick="app.qsRegiaDo('ok')">Approva <span>${QSLogic.formatPoints(pts)}</span></button>`}
              ${wait || ok ? `<button type="button" class="qs-btn qs-btn--no" onclick="app.qsRegiaDo('no')">${ok ? undo : 'Rifiuta'}</button>` : ''}
            </div>
          </footer>
        </div>`;
    };

    P.qsRegiaOpen = function (rid, full) {
      const r = this.findReport(rid);
      if (!r || !isBoss(this)) return;
      this.qsRegiaClose(true);
      const d = document.createElement('dialog');
      d.id = 'qsRegia'; d.className = 'qs-regia';
      d.setAttribute('aria-labelledby', 'qsRegiaT');
      this._qsWhoSheet = null;
      d.innerHTML = this.qsRegiaHtml(r, !!full);
      this._qsRegia = { rid, full: !!full, stato: r.stato, back: document.activeElement, sig: '' };
      d.addEventListener('cancel', e => { e.preventDefault(); this.qsRegiaClose(); });
      d.addEventListener('click', e => { if (e.target === d) this.qsRegiaClose(); });
      document.body.appendChild(d);
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
      document.documentElement.classList.add('qs-regia-lock');
      if (this.playSound) this.playSound('click');
    };
    P.qsRegiaClose = function (quiet) {
      const d = box(), st = this._qsRegia;
      this._qsRegia = null;
      document.documentElement.classList.remove('qs-regia-lock');
      if (!d) return;
      if (d.open && d.close) d.close();
      d.remove();
      if (!quiet && st && st.back && st.back.isConnected) st.back.focus({ preventScroll: true });
    };
    const read = d => { const i = inputOf(d); const n = i ? parseInt(i.value, 10) : NaN; return n; };
    P.qsRegiaSync = function () {
      const d = box(); if (!d) return;
      const b = d.querySelector('[data-ok]'); if (!b) return;
      const n = read(d);
      b.disabled = isNaN(n);
      b.querySelector('span').textContent = isNaN(n) ? '' : QSLogic.formatPoints(n);
    };
    P.qsRegiaSet = function (n) { const d = box(), i = d && inputOf(d); if (i) { i.value = n; this.qsRegiaSync(); } };
    P.qsRegiaStep = function (k) { const d = box(); if (d) this.qsRegiaSet((read(d) || 0) + k); };

    P.qsRegiaDo = function (what) {
      const d = box(), st = this._qsRegia;
      if (!d || !st) return;
      const { rid } = st, r = this.findReport(rid);
      // nel frattempo il verdetto è cambiato (altro dispositivo): niente doppioni
      if (!r || r.stato !== st.stato) { this.qsRegiaClose(); this.showToast('Il verdetto è già cambiato: riapri la segnalazione.', 'info'); return; }
      if (what === 'ok') {
        const n = read(d);
        if (isNaN(n) || r.stato === 'approvata') return;
        // approveReport legge i punti dai campi con questo nome: tutti uguali a quello che vedi qui
        document.querySelectorAll(`[id="masterPtEdit-${rid}"]`).forEach(i => { i.value = n; });
        this.approveReport(rid);
      } else this.rejectReport(rid);
      this.qsRegiaClose();
    };

    // Arriva un voto o un commento mentre il foglio è aperto: si aggiorna, i punti che stai scrivendo restano
    const baseFeed85 = P.renderSocialFeed;
    P.renderSocialFeed = function () {
      const out = baseFeed85.apply(this, arguments);
      const st = this._qsRegia, d = box();
      if (st && d) {
        const r = this.findReport(st.rid);
        if (!r || !isBoss(this)) this.qsRegiaClose();
        else if (r.stato === st.stato) {
          const tmp = document.createElement('div');
          tmp.innerHTML = this.qsRegiaHtml(r, st.full);
          ['.qs-regia-head p', '.qs-who-list', '.qs-regia-facts'].forEach(q => {
            const a = d.querySelector(q), b = tmp.querySelector(q);
            if (a && b && a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML;
          });
        }
      }
      return out;
    };
    const baseTab85 = P.switchTab;
    if (baseTab85) P.switchTab = function () { if (this._qsRegia) this.qsRegiaClose(true); return baseTab85.apply(this, arguments); };

    // Con la tastiera del telefono aperta il foglio sta sopra la tastiera
    if (window.visualViewport) {
      const fit = () => {
        const d = box(); if (!d) return;
        const vv = window.visualViewport, gap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        d.style.setProperty('--qs-regia-kb', gap > 80 ? `${Math.round(gap)}px` : '0px');
        d.style.setProperty('--qs-regia-h', gap > 80 ? `${Math.round(vv.height - 8)}px` : '');
      };
      visualViewport.addEventListener('resize', fit);
      visualViewport.addEventListener('scroll', fit);
    }
  })();

})();
