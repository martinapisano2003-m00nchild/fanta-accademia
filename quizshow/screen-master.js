/* Quiz Show: Pannello Master ("regia dello show").
   Solo disegno: approvazioni, rifiuti, live scoring, sblocco squadre, evento e backup sono le azioni ereditate
   da FantaApp (approveReport, rejectReport, selectScoringChar, triggerLiveScore, masterUnlockCoach,
   *Halloween*, downloadDatabaseBackup, restoreDatabaseBackup). I form statici di #tab-master non si ridisegnano:
   le parti che cambiano vanno nei contenitori #qsMasterSummary, #qsMasterPending, #qsMasterLive e #qsMasterEvent. */
(function () {
  const toList = QuizShowApp.toList;

  // Un tocco "arma" il bottone che accredita punti, il secondo entro questo tempo lo esegue
  const QS_ARM_MS = 5000;
  // Un secondo tocco più rapido di così è un rimbalzo (doppio tocco involontario): non accredita
  const QS_ARM_MIN_MS = 350;

  // id del suggerimento "Tocca di nuovo" di un bottone armato (uno per bottone)
  const armNoteId = key => `qsArmNote-${String(key).replace(/[^A-Za-z0-9_-]/g, '-')}`;

  const smoothScroll = () => !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Gruppi del live scoring, nell'ordine in cui il Default compone l'elenco degli eventi
  const LIVE_GROUPS = [
    { title: 'Del personaggio', cats: ['Specifico Docente', 'Secret Rule Collega'] },
    { title: 'Attività & Lezioni', cats: ['Attività & Lezioni'] },
    { title: 'Vita da Campus', cats: ['Vita da Campus'] }
  ];

  Object.assign(QuizShowApp.prototype, {

    // ---------- Regia ----------

    renderMasterDashboard() {
      if (!this.qsIsMaster()) return;
      this.qsRenderMasterSummary();
      this.qsRenderMasterPending();
      this.renderMasterHalloweenPanel();
      this.renderMasterLiveScoring();
      this.renderMasterUnlockControls();
    },

    qsRenderMasterSummary() {
      const root = document.getElementById('qsMasterSummary');
      if (!root) return;
      const users = this.getData('fanta_users') || INITIAL_USERS;
      const teams = this.getData('fanta_teams') || {};
      const pending = toList(this.getData('fanta_reports')).filter(r => r && r.stato === 'in_attesa').length;
      const confirmed = Object.values(teams).filter(t => t && t.confirmed).length;
      const notices = toList(this.getData('fanta_notices')).length;
      const tile = (n, label, hot) => `
        <div class="qs-mstat${hot ? ' is-hot' : ''}">
          <b class="qs-mstat-n">${n}</b>
          <span class="qs-mstat-label">${label}</span>
        </div>`;
      const jump = (id, icon, label) => `
        <button type="button" class="qs-chip qs-chip--pick qs-mjump" data-qs-key="mjump-${id}" onclick="app.qsMasterJump('${id}')">${this.qsIcon(icon)}<span>${label}</span></button>`;

      this.qsPaint(root, `
        <div class="qs-stage qs-mstage">
          <span class="qs-badge-sticker qs-badge-sticker--down qs-monair-sticker">${this.qsIcon('broadcast', 'fill')} In onda</span>
          <small class="qs-stage-kicker">Cabina di regia</small>
          <p class="qs-mstage-title">Qui comandi tu, ${this.escapeHtml(this.currentUser.username)}</p>
          <div class="qs-mstats">
            ${tile(pending, pending === 1 ? 'verdetto da dare' : 'verdetti da dare', pending > 0)}
            ${tile(`${confirmed}<small>/${users.length}</small>`, 'squadre in gara', false)}
            ${tile(notices, notices === 1 ? 'avviso in Home' : 'avvisi in Home', false)}
          </div>
        </div>
        <nav class="qs-mjumps" aria-label="Vai a una sezione del pannello">
          ${jump('qsMasterSecPending', 'gavel', 'Verdetti')}
          ${jump('qsMasterSecLive', 'lightning', 'Live')}
          ${jump('qsMasterSecTeams', 'lock-simple-open', 'Squadre')}
          ${jump('qsMasterSecNews', 'megaphone-simple', 'Annunci')}
          ${jump('qsMasterSecPoints', 'scales', 'Punti')}
          ${jump('qsMasterSecBackup', 'shield-check', 'Backup')}
          ${jump('qsMasterSecEvent', 'confetti', 'Evento')}
        </nav>`);
    },

    qsMasterJump(id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: smoothScroll() ? 'smooth' : 'auto', block: 'start' });
      // Il fuoco segue lo scorrimento: si prosegue da tastiera dal titolo della sezione
      const head = el.querySelector('.qs-mhead');
      if (head) head.focus({ preventScroll: true });
    },

    // ---------- 1. Segnalazioni in attesa (riquadro e barra voti della Bacheca, stessi id) ----------

    qsRenderMasterPending() {
      const root = document.getElementById('qsMasterPending');
      if (!root) return;
      const pending = toList(this.getData('fanta_reports')).filter(r => r && r.id !== undefined && r.id !== null && r.stato === 'in_attesa');
      if (!pending.length) {
        root.innerHTML = `
          <div class="qs-card qs-mempty">
            <span class="qs-row-icon qs-row-icon--yellow">${this.qsIcon('coffee', 'fill')}</span>
            <p><b>Nessuna segnalazione in attesa.</b><span>Studio tranquillo: goditi il caffè finché dura.</span></p>
          </div>`;
        return;
      }
      // I punti modificati e non ancora approvati sopravvivono ai ridisegni (come nel Default)
      this.renderPreservingInputs(root, `<ul class="qs-mpend-list" role="list">${pending.map(r => this.qsMasterPendingCard(r)).join('')}</ul>`);
    },

    qsMasterPendingCard(r) {
      const rid = this.jsId(r.id);
      const foto = this.safeImageUrl(r.foto);
      const desc = String(r.descrizione || '').trim();
      const nComments = this.normalizeComments(r.commenti).length;
      return `
        <li>
          <article class="qs-card qs-mpend">
            <div class="qs-mpend-top">
              ${foto ? `
                <button type="button" class="qs-mpend-photo" onclick="app.openReportPhoto('${rid}')" aria-label="Ingrandisci la foto">
                  <img src="${this.escapeHtml(foto)}" alt="" loading="lazy">
                </button>` : ''}
              <div class="qs-mpend-text">
                <h4 class="qs-mpend-title">${this.escapeHtml(r.titolo)}</h4>
                <p class="qs-vcard-meta">Segnalata da <b>${this.escapeHtml(r.autore || '?')}</b>${r.data ? ` · ${this.escapeHtml(this.qsFriendlyDate(r.data))}` : ''}${this.qsEditedTag(r)}</p>
              </div>
              <span class="qs-mpend-prop"><span class="qs-visually-hidden">Punti proposti: </span>${this.qsPoints(r.punti)}</span>
            </div>
            <div class="qs-vcard-chips">${this.qsReportChips(r)}</div>
            ${desc ? `<p class="qs-mpend-desc">${this.escapeHtml(desc)}</p>` : ''}
            ${this.qsVoteMeter(r)}
            <button type="button" class="qs-textlink qs-mpend-open" onclick="app.qsMasterOpenReport('${rid}')">${this.qsIcon('chat-circle-dots')}<span>Apri in Bacheca${nComments ? ` · ${nComments} ${nComments === 1 ? 'commento' : 'commenti'}` : ''}</span></button>
            ${this.qsMasterBox(r)}
          </article>
        </li>`;
    },

    qsMasterOpenReport(rid) {
      this.switchTab('social');
      if (this.currentTab === 'social') this.qsBachecaOpen(rid);
    },

    // ---------- 2. Live scoring ----------

    // Stesso elenco, nello stesso ordine, di renderMasterLiveScoring del Default: triggerLiveScore legge currentMatrixEvents per indice
    qsLiveEvents(ch) {
      const list = [];
      toList(ch.specificEvents).forEach(se => list.push({ titolo: se.nome, desc: se.desc, pt: se.pt, categoria: 'Specifico Docente' }));
      toList(ch.secretRules).forEach(sr => {
        if (sr.pt !== 0) list.push({ titolo: sr.desc.split('(')[0], desc: sr.desc, pt: sr.pt, categoria: 'Secret Rule Collega' });
      });
      EVENTI_CATALOGO.attivita.forEach(ae => list.push({ titolo: ae.nome, desc: ae.desc, pt: ae.pt, categoria: 'Attività & Lezioni' }));
      EVENTI_CATALOGO.campus.forEach(ce => list.push({ titolo: ce.nome, desc: ce.desc, pt: ce.pt, categoria: 'Vita da Campus' }));
      return list;
    },

    // Squadre confermate che schierano il personaggio (stessa regola di triggerLiveScore)
    qsLiveOwners(charId) {
      const teams = this.getData('fanta_teams') || {};
      return Object.keys(teams).filter(name => {
        const t = teams[name];
        return t && t.confirmed && ((t.docenti || []).includes(charId) || t.collega === charId);
      });
    },

    renderMasterLiveScoring() {
      const root = document.getElementById('qsMasterLive');
      if (!root || !this.qsIsMaster()) return;

      const all = [
        ...DOCENTI.map(d => ({ ...d, tipo: 'Docente' })),
        ...COLLEGHI.map(c => ({ ...c, tipo: 'Collega' }))
      ];
      const cur = all.find(c => c.id === this.scoringSelectedCharId) || all[0];
      if (!cur) { root.innerHTML = ''; return; }

      const events = this.qsLiveEvents(cur);
      this.currentMatrixEvents = events;
      const owners = this.qsLiveOwners(cur.id);
      const name = this.escapeHtml(cur.nome);
      const squads = n => n === 1 ? '1 squadra' : `${n} squadre`;

      const charBtn = c => {
        const on = c.id === cur.id;
        const id = this.jsId(c.id);
        return `
          <button type="button" class="qs-mchar${on ? ' is-on' : ''}" aria-pressed="${on}" data-qs-key="live-char-${id}" onclick="app.qsMasterPickChar('${id}')">
            ${this.qsSticker(c.avatar, 'sm')}<span class="qs-mchar-name">${this.escapeHtml(c.nome)}</span>
          </button>`;
      };
      const grid = (title, list) => `
        <h4 class="qs-msub">${title} <span>${list.length}</span></h4>
        <div class="qs-mchar-grid">${list.map(charBtn).join('')}</div>`;

      const evBtn = (ev, i) => {
        const key = `live|${this.jsId(cur.id)}|${i}`;
        const armed = this.qsMasterArmed(key);
        const pt = Number(ev.pt) || 0;
        const sign = QSLogic.formatPoints(pt);
        const hint = armed
          ? `${this.qsIcon('hand-tap', 'fill')}<span>Tocca di nuovo: ${sign} ${owners.length ? `a ${squads(owners.length)}` : 'a nessuna squadra'}</span>`
          : '';
        return `
          <button type="button" class="qs-mev${armed ? ' is-armed' : ''}${pt < 0 ? ' is-malus' : ''}" data-qs-key="live-ev-${i}" data-qs-arm="${key}" onclick="app.qsMasterArmTap(this)"${armed ? ` aria-describedby="${armNoteId(key)}"` : ''}>
            <span class="qs-mev-text"><b>${this.escapeHtml(String(ev.titolo || '').trim())}</b>${hint ? `<span class="qs-mev-hint" id="${armNoteId(key)}">${hint}</span>` : ''}</span>
            ${this.qsPoints(pt)}
          </button>`;
      };
      const groups = LIVE_GROUPS.map(g => {
        const items = events.map((ev, i) => ({ ev, i })).filter(x => g.cats.includes(x.ev.categoria));
        if (!items.length) return '';
        return `
          <h4 class="qs-msub">${g.title} <span>${items.length}</span></h4>
          <div class="qs-mev-list">${items.map(x => evBtn(x.ev, x.i)).join('')}</div>`;
      }).join('');

      const ownerList = owners.length
        ? `<ul class="qs-mowner-list" role="list">${owners.map(o => `
            <li class="qs-chip qs-mowner"><span class="qs-sticker qs-sticker--sm" aria-hidden="true">${this.qsAvatarFace(o)}</span><span>${this.escapeHtml(o)}</span></li>`).join('')}</ul>`
        : `<p class="qs-mowners-none">Nessuna squadra confermata schiera ${name}: un evento adesso non darebbe punti a nessuno.</p>`;

      this.qsPaint(root, `
        <div class="qs-mpicker">
          ${grid('Docenti', all.filter(c => c.tipo === 'Docente'))}
          ${grid('Colleghi', all.filter(c => c.tipo === 'Collega'))}
        </div>
        <div class="qs-monair" id="qsMasterOnAir">
          <span class="qs-monair-tag">In scena</span>
          ${this.qsSticker(cur.avatar, 'lg')}
          <div class="qs-monair-who">
            <b>${name}</b>
            <span>${cur.tipo} · ${Number(cur.costoCFA) || 0} CFA</span>
          </div>
          <span class="qs-chip${owners.length ? ' qs-chip--ok' : ''}">${this.qsIcon('users-three', 'fill')}${squads(owners.length)}</span>
        </div>
        ${groups}
        <section class="qs-mowners" aria-label="Chi schiera ${name}">
          <h4 class="qs-msub">Chi schiera ${name} <span>${owners.length}</span></h4>
          ${ownerList}
        </section>`);
    },

    qsMasterPickChar(charId) {
      this.selectScoringChar(charId);
      // Su telefono il palco "In scena" finisce sotto la griglia: lo si porta in vista
      const onAir = document.getElementById('qsMasterOnAir');
      if (onAir && onAir.getBoundingClientRect().top > window.innerHeight * 0.6) {
        onAir.scrollIntoView({ behavior: smoothScroll() ? 'smooth' : 'auto', block: 'start' });
      }
    },

    // ---------- Doppio tocco per i bottoni che accreditano punti ----------

    qsMasterArmed(key) {
      const a = this._qsArm;
      return !!a && a.key === key && Date.now() - a.at < QS_ARM_MS;
    },

    qsMasterArmTap(btn) {
      const key = btn && btn.dataset ? btn.dataset.qsArm : '';
      if (!key) return;
      if (this.qsMasterArmed(key)) {
        // Rimbalzo: il secondo tocco arriva troppo presto per essere voluto, il bottone resta armato
        if (Date.now() - this._qsArm.at < QS_ARM_MIN_MS) return;
        clearTimeout(this._qsArmTimer);
        this._qsArm = null;
        this.qsMasterAnnounce('');
        this.qsMasterRun(key);
        return;
      }
      clearTimeout(this._qsArmTimer);
      this._qsArm = { key, at: Date.now() };
      this.playSound('click');
      this.qsMasterRepaintArm(key);
      const note = document.getElementById(armNoteId(key));
      this.qsMasterAnnounce(note ? `${note.textContent.trim()}. Hai 5 secondi.` : '');
      this._qsArmTimer = setTimeout(() => {
        if (this._qsArm && this._qsArm.key === key) {
          this._qsArm = null;
          this.qsMasterRepaintArm(key);
          this.qsMasterAnnounce('Accredito annullato: il tempo è scaduto.');
        }
      }, QS_ARM_MS);
    },

    // Annuncio per i lettori di schermo (regione role="status" statica in #tab-master)
    qsMasterAnnounce(text) {
      const live = document.getElementById('qsMasterArmStatus');
      if (live) live.textContent = text;
    },

    qsMasterRepaintArm(key) {
      if (key.startsWith('live|')) this.renderMasterLiveScoring();
      else this.renderMasterHalloweenPanel();
    },

    qsMasterRun(key) {
      const [kind, a, b] = key.split('|');
      if (kind === 'live') this.triggerLiveScore(a, Number(b));
      else if (kind === 'hw') this.assignHalloweenPoints(a, b);
      else if (kind === 'hwm') this.assignHalloweenPointsMulti(a);
      else if (kind === 'thr') this.assignHalloweenThrillerTeamPoints();
      else if (kind === 'adv') this.assignAdventActionPoints(Number(a), b);
    },

    // ---------- 3. Sblocco squadra (stesse opzioni del Default, con conferma) ----------

    renderMasterUnlockControls() {
      const sel = document.getElementById('masterUnlockCoachSelect');
      if (!sel) return;
      const teams = this.getData('fanta_teams') || {};
      const confirmed = Object.keys(teams).filter(c => teams[c] && teams[c].confirmed);
      const prev = sel.value;
      sel.innerHTML = confirmed.length
        ? confirmed.map(c => `<option value="${this.escapeHtml(c)}">${this.escapeHtml(c)}</option>`).join('')
        : '<option value="">Nessuna squadra confermata</option>';
      if (prev && confirmed.includes(prev)) sel.value = prev;
      const btn = document.getElementById('qsMasterUnlockBtn');
      if (btn) btn.disabled = !confirmed.length;
    },

    qsMasterAskUnlock() {
      if (!this.qsIsMaster()) return;
      const sel = document.getElementById('masterUnlockCoachSelect');
      const coach = sel ? sel.value : '';
      if (!coach) return;
      this.showConfirmModal('Riaprire la squadra?',
        `La squadra di <b>${this.escapeHtml(coach)}</b> torna modificabile: potrà cambiare docenti e collega finché non la conferma di nuovo. I punti già fatti restano.`,
        () => {
          // Nel frattempo l'elenco può essersi ridisegnato (o la squadra riaperta da un altro dispositivo):
          // si riapre solo la squadra nominata nella conferma, e solo se è ancora confermata
          const teams = this.getData('fanta_teams') || {};
          const s = document.getElementById('masterUnlockCoachSelect');
          if (!s || !teams[coach] || !teams[coach].confirmed) {
            this.showToast(`La squadra di <b>${this.escapeHtml(coach)}</b> non è più confermata: niente da riaprire.`, 'info');
            return;
          }
          s.value = coach;
          if (s.value !== coach) return;
          this.masterUnlockCoach();
        });
    },

    // ---------- 7. Evento speciale (Halloween / Calendario dell'Avvento) ----------

    qsRenderMasterAdvent(root, event) {
      const days = toList(event.days);
      const cur = this.getAdventDayConfig(this.adventSelectedDay) || days[0];
      if (!cur) return;

      const unlocked = this.isAdventDayUnlocked(cur.day);
      const closed = this.isAdventDayClosed(cur.day);
      const nextLocked = days.find(d => !this.isAdventDayUnlocked(d.day));
      const answers = cur.quiz ? this.getAdventQuizAnswers(cur.day) : [];
      const unlockedCount = days.filter(d => this.isAdventDayUnlocked(d.day)).length;

      const toggle = (on, key, onclick, face, label) => `
        <button type="button" class="qs-mchar${on ? ' is-on' : ''}" aria-pressed="${on}" data-qs-key="${key}" onclick="${onclick}">
          ${face}<span class="qs-mchar-name">${label}</span>
        </button>`;

      const actionsHtml = toList(cur.actions).map(act => {
        const opts = this.getAdventTargetOptions(act);
        const picked = this.getAdventActionSelection(cur.day, act);
        const armKey = `adv|${cur.day}|${act.id}`;
        const armed = this.qsMasterArmed(armKey);
        const pt = Number(act.pt) || 0;
        const allIdsJson = JSON.stringify(opts.map(o => o.id)).replace(/"/g, '&quot;');

        return `
          <div class="qs-madv-act">
            <div class="qs-mtools-row">
              <h4 class="qs-msub">${this.escapeHtml(act.label)} <span>${QSLogic.formatPoints(pt)} pt</span></h4>
              <div class="qs-mtools">
                <button type="button" class="qs-chip qs-chip--pick" onclick="app.setAdventActionTargets(${cur.day}, '${this.escapeHtml(act.id)}', ${allIdsJson})">${this.qsIcon('checks')}<span>Tutti</span></button>
                <button type="button" class="qs-chip qs-chip--pick" onclick="app.setAdventActionTargets(${cur.day}, '${this.escapeHtml(act.id)}', [])">${this.qsIcon('x')}<span>Nessuno</span></button>
              </div>
            </div>
            <div class="qs-mchar-grid">
              ${opts.map(o => {
                const sub = act.target === 'coach' ? '' : ` (${o.owners.length})`;
                return toggle(
                  picked.includes(o.id),
                  `adv-t-${cur.day}-${act.id}-${this.jsId(o.id)}`,
                  `app.toggleAdventActionTarget(${cur.day}, '${this.escapeHtml(act.id)}', '${this.escapeHtml(o.id)}')`,
                  this.qsSticker(o.avatar, 'sm'),
                  this.escapeHtml(o.label + sub)
                );
              }).join('')}
            </div>
            <button type="button" class="qs-btn qs-btn--block${armed ? ' qs-btn--primary is-armed' : (pt >= 0 ? ' qs-btn--yes' : ' qs-btn--no')}" data-qs-key="adv-go-${cur.day}-${act.id}" data-qs-arm="${armKey}" onclick="app.qsMasterArmTap(this)"${armed ? ` aria-describedby="${armNoteId(armKey)}"` : ''}${picked.length ? '' : ' disabled'}>
              ${this.qsIcon(armed ? 'hand-tap' : (pt >= 0 ? 'gift' : 'warning'), 'fill')}
              <span>${armed ? `Tocca di nuovo: ${QSLogic.formatPoints(pt)} a ${picked.length}` : `Assegna ${QSLogic.formatPoints(pt)} pt a ${picked.length} selezionat${picked.length === 1 ? 'o' : 'i'}`}</span>
              ${armed ? `<span class="qs-visually-hidden" id="${armNoteId(armKey)}">Secondo tocco entro 5 secondi per accreditare ${QSLogic.formatPoints(pt)} punti.</span>` : ''}
            </button>
          </div>`;
      }).join('');

      this.qsPaint(root, `
        <div class="qs-card">
          <div class="qs-madv-top">
            <div class="qs-mevent-head">
              <span class="qs-row-icon qs-row-icon--yellow">${this.qsIcon('gift', 'fill')}</span>
              <b>${this.escapeHtml(QSLogic.stripLeadingEmoji(event.titolo))}</b>
              <span class="qs-chip qs-chip--yellow">${unlockedCount}/${days.length}</span>
            </div>
            <button type="button" class="qs-btn qs-btn--primary" data-qs-key="adv-next" onclick="app.masterUnlockNextAdventDay()"${nextLocked ? '' : ' disabled'}>
              ${this.qsIcon('lock-open', 'fill')}<span>${nextLocked ? `Sblocca #${nextLocked.day}` : 'Tutte sbloccate'}</span>
            </button>
          </div>

          <label class="qs-madv-check">
            <input type="checkbox" ${this.adventNoticeOnUnlock ? 'checked' : ''} onchange="app.toggleAdventNoticeOnUnlock(this.checked)">
            <span>Pubblica automaticamente l'Avviso in Home allo sblocco</span>
          </label>

          <div class="qs-madv-days" role="group" aria-label="Giorni dell'Avvento">
            ${days.map(d => {
              const u = this.isAdventDayUnlocked(d.day);
              const c = this.isAdventDayClosed(d.day);
              const sel = d.day === cur.day;
              return `
                <button type="button" class="qs-madv-daybtn${u ? ' is-unlocked' : ''}${c ? ' is-closed' : ''}${sel ? ' is-selected' : ''}" data-qs-key="adv-day-${d.day}" onclick="app.selectAdventDay(${d.day})">
                  <span>${d.day}</span>
                  <span>${c ? '✓' : u ? d.icon : '🔒'}</span>
                </button>`;
            }).join('')}
          </div>

          <div class="qs-madv-box">
            <div class="qs-madv-box-head">
              <div>
                <h4 class="qs-card-title">${this.escapeHtml(cur.icon)} Casella ${cur.day} · ${this.escapeHtml(cur.title)}</h4>
                <span class="qs-chip">${this.escapeHtml(cur.date)}</span>
              </div>
              <div class="qs-madv-box-actions">
                <button type="button" class="qs-btn ${unlocked ? 'qs-btn--ghost' : 'qs-btn--yes'}" data-qs-key="adv-toggle-${cur.day}" onclick="app.masterToggleAdventDay(${cur.day}, ${!unlocked})">
                  ${this.qsIcon(unlocked ? 'lock-simple' : 'lock-open', 'fill')}<span>${unlocked ? 'Richiudi' : 'Sblocca ora'}</span>
                </button>
                ${unlocked ? `
                  <button type="button" class="qs-btn ${closed ? 'qs-btn--ghost' : 'qs-btn--primary'}" data-qs-key="adv-close-${cur.day}" onclick="app.masterToggleAdventDayClosed(${cur.day}, ${!closed})">
                    ${this.qsIcon(closed ? 'arrow-counter-clockwise' : 'check-circle', 'fill')}<span>${closed ? 'Riapri' : 'Segna risolta'}</span>
                  </button>` : ''}
              </div>
            </div>
            <p class="qs-help">${this.escapeHtml(cur.desc)}</p>
          </div>

          ${cur.quiz ? `
            <div class="qs-madv-box">
              <h4 class="qs-card-title">${this.qsIcon('lightning', 'fill')}Risposte Quiz Lampo (${answers.length})</h4>
              <p class="qs-help">${this.escapeHtml(cur.quiz.prompt)}</p>
              ${answers.length ? `
                <ol class="qs-madv-answers">
                  ${answers.map((a, i) => `
                    <li class="qs-madv-ans">
                      <span><b>${i + 1}° · ${this.escapeHtml(a.username)}:</b> ${this.escapeHtml(a.text)}</span>
                      <span class="qs-chip qs-chip--yellow">${this.escapeHtml(a.timeLabel)}</span>
                    </li>`).join('')}
                </ol>` : '<p class="qs-help">Nessuna risposta ancora inviata.</p>'}
            </div>` : ''}

          ${actionsHtml}
        </div>`);
    },

    renderMasterHalloweenPanel() {
      const root = document.getElementById('qsMasterEvent');
      if (!root || !this.qsIsMaster()) return;
      const event = typeof CURRENT_EVENT !== 'undefined' ? CURRENT_EVENT : null;

      if (event && event.active && event.type === 'advent') {
        this.qsRenderMasterAdvent(root, event);
        return;
      }

      if (!event || !event.active) {
        root.innerHTML = `
          <div class="qs-card qs-mempty qs-mevent-off">
            <span class="qs-row-icon">${this.qsIcon('ghost', 'fill')}</span>
            <p><b>${this.escapeHtml(QSLogic.stripLeadingEmoji(event ? event.titolo : 'Nessun evento'))}</b><span>I comandi rapidi dell'evento tornano qui quando si apre il prossimo.</span></p>
            <span class="qs-chip">${this.qsIcon('lock-simple', 'fill')}Chiuso</span>
          </div>`;
        return;
      }

      const single = this.halloweenScoringMode !== 'multi';
      const picked = this.halloweenMultiSelectedColleghiIds || [];
      const coaches = this.halloweenThrillerSelectedCoaches || [];
      const cur = COLLEGHI.find(c => c.id === this.halloweenSelectedCollegaId) || COLLEGHI[0];
      const teams = this.getData('fanta_teams') || {};
      const owners = cur ? Object.keys(teams).filter(n => teams[n] && teams[n].confirmed && teams[n].collega === cur.id) : [];
      const users = (this.getData('fanta_users') || INITIAL_USERS).map(u => u.username);

      const toggle = (on, key, onclick, face, label) => `
        <button type="button" class="qs-mchar${on ? ' is-on' : ''}" aria-pressed="${on}" data-qs-key="${key}" onclick="${onclick}">
          ${face}<span class="qs-mchar-name">${label}</span>
        </button>`;
      const ruleBtn = (rule, arm, target) => {
        const armed = this.qsMasterArmed(arm);
        const pt = Number(rule.pt) || 0;
        return `
          <button type="button" class="qs-mev${armed ? ' is-armed' : ''}${pt < 0 ? ' is-malus' : ''}" data-qs-key="ev-${this.jsId(arm)}" data-qs-arm="${arm}" onclick="app.qsMasterArmTap(this)"${armed ? ` aria-describedby="${armNoteId(arm)}"` : ''}>
            ${this.qsSticker(rule.icon, 'sm')}
            <span class="qs-mev-text"><b>${this.escapeHtml(rule.nome)}</b>${armed ? `<span class="qs-mev-hint" id="${armNoteId(arm)}">${this.qsIcon('hand-tap', 'fill')}<span>Tocca di nuovo: ${QSLogic.formatPoints(pt)} ${target}</span></span>` : ''}</span>
            ${this.qsPoints(pt)}
          </button>`;
      };
      const rules = (armOf, target) => `
        <h4 class="qs-msub">Bonus <span>${toList(event.bonus).length}</span></h4>
        <div class="qs-mev-list">${toList(event.bonus).map(r => ruleBtn(r, armOf(r), target)).join('')}</div>
        <h4 class="qs-msub">Malus <span>${toList(event.malus).length}</span></h4>
        <div class="qs-mev-list">${toList(event.malus).map(r => ruleBtn(r, armOf(r), target)).join('')}</div>`;
      const allNone = (all, none) => `
        <div class="qs-mtools">
          <button type="button" class="qs-chip qs-chip--pick" onclick="${all}">${this.qsIcon('checks')}<span>Tutti</span></button>
          <button type="button" class="qs-chip qs-chip--pick" onclick="${none}">${this.qsIcon('x')}<span>Nessuno</span></button>
        </div>`;

      const body = single && cur ? `
        <h4 class="qs-msub">Collega <span>${COLLEGHI.length}</span></h4>
        <div class="qs-mchar-grid">${COLLEGHI.map(c => toggle(c.id === cur.id, `hw-char-${this.jsId(c.id)}`, `app.selectHalloweenCollega('${this.jsId(c.id)}')`, this.qsSticker(c.avatar, 'sm'), this.escapeHtml(c.nome))).join('')}</div>
        <div class="qs-monair">
          <span class="qs-monair-tag">In scena</span>
          ${this.qsSticker(cur.avatar, 'lg')}
          <div class="qs-monair-who"><b>${this.escapeHtml(cur.nome)}</b><span>${owners.length ? this.escapeHtml(owners.join(', ')) : 'Nessuna squadra lo schiera'}</span></div>
          <span class="qs-chip${owners.length ? ' qs-chip--ok' : ''}">${this.qsIcon('users-three', 'fill')}${owners.length}</span>
        </div>
        ${rules(r => `hw|${this.jsId(cur.id)}|${this.jsId(r.id)}`, `a ${this.escapeHtml(cur.nome)}`)}` : `
        <div class="qs-mtools-row">
          <h4 class="qs-msub">Colleghi scelti <span>${picked.length}</span></h4>
          ${allNone('app.selectAllHalloweenMulti()', 'app.deselectAllHalloweenMulti()')}
        </div>
        <div class="qs-mchar-grid">${COLLEGHI.map(c => toggle(picked.includes(c.id), `hw-multi-${this.jsId(c.id)}`, `app.toggleHalloweenMultiCollega('${this.jsId(c.id)}')`, this.qsSticker(c.avatar, 'sm'), this.escapeHtml(c.nome))).join('')}</div>
        ${rules(r => `hwm|${this.jsId(r.id)}`, `a ${picked.length} ${picked.length === 1 ? 'collega' : 'colleghi'}`)}`;

      const thrArmed = this.qsMasterArmed('thr');
      this.qsPaint(root, `
        <div class="qs-card">
          <div class="qs-mevent-head">
            <span class="qs-row-icon qs-row-icon--yellow">${this.qsIcon('confetti', 'fill')}</span>
            <b>${this.escapeHtml(QSLogic.stripLeadingEmoji(event.titolo))}</b>
            ${event.dateLabel ? `<span class="qs-chip qs-chip--yellow">${this.escapeHtml(event.dateLabel)}</span>` : ''}
          </div>
          <div class="qs-switcher" role="group" aria-label="Modalità di assegnazione">
            <button type="button" class="qs-switcher-btn${single ? ' is-on' : ''}" aria-pressed="${single}" data-qs-key="hw-mode-single" onclick="app.setHalloweenMode('single')"><span>Un collega</span></button>
            <button type="button" class="qs-switcher-btn${!single ? ' is-on' : ''}" aria-pressed="${!single}" data-qs-key="hw-mode-multi" onclick="app.setHalloweenMode('multi')"><span>Più colleghi</span><span class="qs-switcher-n">${picked.length}</span></button>
          </div>
          ${body}
          <div class="qs-mthriller">
            <div class="qs-mtools-row">
              <h4 class="qs-msub">Thriller di Michael Jackson: presenti <span>${coaches.length}</span></h4>
              ${allNone('app.selectAllHalloweenThrillerCoaches()', 'app.deselectAllHalloweenThrillerCoaches()')}
            </div>
            <p class="qs-help">Se la serata inizia con Thriller, +100 pt direttamente alle squadre di chi era presente.</p>
            <div class="qs-mchar-grid">${users.map(u => toggle(coaches.includes(u), `hw-thr-${this.jsId(u)}`, `app.toggleHalloweenThrillerCoach('${this.jsId(u)}')`, `<span class="qs-sticker qs-sticker--sm" aria-hidden="true">${this.qsAvatarFace(u)}</span>`, this.escapeHtml(u))).join('')}</div>
            <button type="button" class="qs-btn qs-btn--block${thrArmed ? ' qs-btn--primary is-armed' : ' qs-btn--yes'}" data-qs-key="hw-thr-go" data-qs-arm="thr" onclick="app.qsMasterArmTap(this)"${thrArmed ? ` aria-describedby="${armNoteId('thr')}"` : ''}${coaches.length ? '' : ' disabled'}>
              ${this.qsIcon(thrArmed ? 'hand-tap' : 'music-notes', 'fill')}<span>${thrArmed ? `Tocca di nuovo: +100 a ${coaches.length}` : `+100 pt a ${coaches.length} ${coaches.length === 1 ? 'squadra' : 'squadre'}`}</span>
              ${thrArmed ? `<span class="qs-visually-hidden" id="${armNoteId('thr')}">Secondo tocco entro 5 secondi per accreditare +100 punti a ${coaches.length} ${coaches.length === 1 ? 'squadra' : 'squadre'}.</span>` : ''}
            </button>
          </div>
        </div>`);
    }
  });
})();
