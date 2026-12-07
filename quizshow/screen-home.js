/* Quiz Show: Home (presentatore, palco, voti da dare, cos'è successo, squadra, mini classifica, avvisi)
   e scheda del personaggio. Solo disegno: dati e azioni sono quelli ereditati da FantaApp. */
(function () {
  const QS_TABS = ['home', 'classifica', 'social', 'squadra', 'evento', 'personaggi', 'regolamento', 'secret', 'soffiate', 'master'];
  // Durata dell'ingresso a cascata: entro questa finestra un ridisegno continua l'animazione invece di rifarla
  const QS_INTRO_MS = 1600;
  // Assenza minima perché il ritorno nell'app conti come nuova visita
  const QS_NEW_VISIT_MS = 60 * 1000;

  const toList = QuizShowApp.toList;

  // Numero con i punti delle migliaia (es. 1.240, −20)
  const qsNum = QuizShowApp.num;

  Object.assign(QuizShowApp.prototype, {

    // ---------- Ultima visita ----------

    getVisitBaseline() {
      const user = this.currentUser;
      if (!user) return null;
      if (this._qsBaselineUser !== user.username) {
        let base = null;
        try {
          const raw = JSON.parse(localStorage.getItem(`qs_visit_${user.username}`));
          if (raw && Number.isFinite(raw.points) && Number.isFinite(raw.rank)) base = { points: raw.points, rank: raw.rank };
        } catch (e) { base = null; }
        this._qsBaseline = base;
        this._qsBaselineUser = user.username;
      }
      return this._qsBaseline;
    },

    saveVisitSnapshot() {
      const user = this.currentUser;
      // Solo con i dati veri della squadra già arrivati, mai con i valori di partenza
      if (!user || user.role === 'master' || !this._cache || this._cache.fanta_teams === undefined) return;
      if (!this.isUserTeamConfirmed()) return;
      const me = this.getStandings().find(r => r.username === user.username);
      if (!me) return;
      try {
        localStorage.setItem(`qs_visit_${user.username}`, JSON.stringify({ points: me.points, rank: me.rank }));
      } catch (e) {}
    },

    qsHookVisit() {
      if (this._qsVisitHooked) return;
      this._qsVisitHooked = true;
      window.addEventListener('pagehide', () => this.saveVisitSnapshot());
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          this._qsHiddenAt = Date.now();
          this.saveVisitSnapshot();
        } else if (document.visibilityState === 'visible') {
          // Un'occhiata a un'altra app (meno di QS_NEW_VISIT_MS) non è una nuova visita: la Home resta com'è
          if (this._qsHiddenAt && Date.now() - this._qsHiddenAt < QS_NEW_VISIT_MS) return;
          // Tornare nell'app dopo un po' è una nuova visita: nuova base e nuovo ingresso della Home
          this._qsBaselineUser = undefined;
          this._qsHomeAnimated = false;
          this.renderHome();
        }
      });
    },

    // ---------- Conteggi ----------

    // L'unica definizione di "da votare": in attesa, non scritte da te, senza il tuo voto
    countPendingVotesFor(username) {
      return this.qsPendingToVote(username).length;
    },

    qsPendingToVote(username) {
      return toList(this.getData('fanta_reports')).filter(r => {
        if (!r || r.stato !== 'in_attesa' || r.autore === username) return false;
        const v = r.voters && r.voters[username];
        return v !== 1 && v !== -1;
      });
    },

    qsPendingReportsCount() {
      return toList(this.getData('fanta_reports')).filter(r => r && r.stato === 'in_attesa').length;
    },

    qsFindCharacter(id) {
      return DOCENTI.find(c => c.id === id) || COLLEGHI.find(c => c.id === id) || null;
    },

    // ---------- Home ----------

    renderHome() {
      const sec = document.getElementById('tab-home');
      if (!sec) return;
      this.qsHookVisit();

      const user = this.currentUser;
      if (!user) {
        sec.innerHTML = this.qsHomeGuest();
        return;
      }

      // Ingresso a cascata solo al primo disegno visibile della Home in una visita
      const gate = document.getElementById('gatekeeperOverlay');
      const login = document.getElementById('loginModal');
      const visible = sec.classList.contains('active') && !(gate && !gate.classList.contains('hidden'))
        && !(login && login.classList.contains('active'));
      if (visible && !this._qsHomeAnimated) {
        this._qsHomeAnimated = true;
        this._qsIntroAt = Date.now();
      }
      const elapsed = this._qsIntroAt ? Date.now() - this._qsIntroAt : Infinity;
      const intro = elapsed < QS_INTRO_MS;

      const isMaster = user.role === 'master';
      const confirmed = this.isUserTeamConfirmed();
      const standings = this.getStandings();
      const me = standings.find(r => r.username === user.username) || null;
      const toVote = isMaster ? [] : this.qsPendingToVote(user.username);
      const pendingAll = this.qsPendingReportsCount();

      // Presentatore
      const delta = me ? QSLogic.visitDelta(this.getVisitBaseline(), { points: me.points, rank: me.rank }) : { pointsDelta: 0, rankDelta: 0 };
      const situation = QSLogic.hostSituation({
        isMaster,
        confirmed,
        rank: me ? me.rank : 0,
        total: standings.length,
        pointsDelta: delta.pointsDelta,
        rankDelta: delta.rankDelta,
        pendingVotes: toVote.length
      });
      const deltaVar = (situation === 'salito' || situation === 'sceso') ? Math.abs(delta.rankDelta) : qsNum(Math.abs(delta.pointsDelta));
      const line = QSLogic.fillLine(QSLogic.pickHostLine(window.QS_HOST_LINES, situation, user.username + this.qsTodayKey()), {
        nome: user.username,
        posizione: me ? me.rank : '',
        punti: me ? qsNum(me.points) : '0',
        delta: deltaVar,
        voti: isMaster ? pendingAll : toVote.length
      });

      let i = 0;
      const step = (extra = '') => ` data-qs-in style="--i:${i++}${extra}"`;

      const blocks = [];
      blocks.push(`<h2 class="qs-visually-hidden">Home</h2>`);
      blocks.push(this.qsHomeHost(line, situation, step()));

      if (isMaster) {
        blocks.push(this.qsHomeMasterStage(pendingAll, step()));
      } else if (!confirmed) {
        blocks.push(this.qsHomeDraftStage(step()));
      } else {
        blocks.push(this.qsHomeStage(me, standings, delta, step()));
        if (toVote.length) blocks.push(this.qsHomeVoteCta(toVote, step()));
      }

      if (isMaster || confirmed) {
        blocks.push(this.qsHomeFeed(step));
        if (!isMaster) blocks.push(this.qsHomeSquad(me && me.team, step()));
        blocks.push(this.qsHomeMiniBoard(standings, isMaster ? null : user.username, step()));
      }
      blocks.push(this.qsHomeNotices(step));

      sec.innerHTML = `<div class="qs-home${intro ? ' qs-home--intro' : ''}"${intro ? ` style="--qs-t:${elapsed}ms"` : ''}>${blocks.join('')}</div>`;
    },

    qsHomeGuest() {
      return `<h2 class="qs-visually-hidden">Home</h2>
        <div class="qs-home">
          <section class="qs-stage qs-home-stage qs-home-stage--text">
            <small class="qs-stage-kicker">Stagione 2026</small>
            <p class="qs-home-stage-title">Chi sei, concorrente?</p>
            <p class="qs-home-stage-sub">Entra con il tuo nome per vedere posizione, punti e squadra.</p>
            <button type="button" class="qs-btn qs-btn--primary" onclick="app.openModal('loginModal')">${this.qsIcon('sign-in')}<span>Accedi</span></button>
          </section>
        </div>`;
    },

    qsHomeHost(line, situation, attrs) {
      const users = this.getData('fanta_users') || INITIAL_USERS;
      const master = users.find(u => u.role === 'master');
      const face = master ? this.qsAvatarFace(master.username) : this.qsIcon('crown', 'fill');
      const name = master ? master.username : 'Il Master';
      return `
        <div class="qs-host" data-situation="${this.escapeHtml(situation)}"${attrs}>
          <span class="qs-host-face" aria-hidden="true">${face}</span>
          <p class="qs-bubble qs-host-bubble"><span class="qs-visually-hidden">${this.escapeHtml(name)} dice: </span>${this.escapeHtml(line)}</p>
        </div>`;
    },

    qsHomeStage(me, standings, delta, attrs) {
      if (!me) return '';
      const d = delta.pointsDelta;
      const badge = d
        ? `<span class="qs-badge-sticker qs-wiggle${d < 0 ? ' qs-badge-sticker--down' : ''}">${QSLogic.formatPoints(d)} dall'ultima visita</span>`
        : '';

      const parts = [];
      if (delta.rankDelta > 0) parts.push(`<span class="qs-move qs-move--up">▲ sali di ${delta.rankDelta}</span>`);
      else if (delta.rankDelta < 0) parts.push(`<span class="qs-move qs-move--down">▼ scendi di ${Math.abs(delta.rankDelta)}</span>`);
      if (me.rank > 1) {
        const above = standings[me.rank - 2];
        const gap = above ? above.points - me.points : 0;
        parts.push(`<span class="qs-gap">${gap > 0 ? `ti mancano ${qsNum(gap)} pt per il ${me.rank - 1}°` : `a pari punti con il ${me.rank - 1}°`}</span>`);
      }

      return `
        <section class="qs-stage qs-home-stage" aria-label="La tua posizione"${attrs}>
          ${badge}
          <small class="qs-stage-kicker">La tua posizione</small>
          <div class="qs-stage-big qs-home-rank">${me.rank}<span class="qs-home-rank-deg">°</span></div>
          <div class="qs-home-pts">${qsNum(me.points)} punti</div>
          ${parts.length ? `<div class="qs-home-move">${parts.join('')}</div>` : ''}
        </section>`;
    },

    qsHomeDraftStage(attrs) {
      const docenti = (this.selectedDocenti || []).length;
      const collega = this.selectedCollega ? 1 : 0;
      const spent = typeof this.calculateCFA === 'function' ? this.calculateCFA().spent : 0;
      return `
        <section class="qs-stage qs-home-stage qs-home-stage--text"${attrs}>
          <span class="qs-badge-sticker qs-badge-sticker--yellow">Fuori onda</span>
          <small class="qs-stage-kicker">Dietro le quinte</small>
          <p class="qs-home-stage-title">Squadra da confermare</p>
          <p class="qs-home-stage-sub">4 docenti e 1 collega con 100 CFA. Poi si accendono classifica, Bacheca e Secret Rules.</p>
          <div class="qs-home-draft">
            <span class="qs-chip">Docenti ${docenti}/4</span>
            <span class="qs-chip">Collega ${collega}/1</span>
            <span class="qs-chip">CFA ${spent}/100</span>
          </div>
          <button type="button" class="qs-btn qs-btn--primary qs-btn--block" onclick="app.switchTab('squadra')">${this.qsIcon('soccer-ball')}<span>Componi la squadra</span></button>
        </section>`;
    },

    qsHomeMasterStage(pending, attrs) {
      const label = pending === 1 ? 'segnalazione aspetta il tuo verdetto' : 'segnalazioni aspettano il tuo verdetto';
      return `
        <section class="qs-stage qs-home-stage" aria-label="Pannello del Master"${attrs}>
          <span class="qs-badge-sticker qs-badge-sticker--yellow">${this.qsIcon('crown', 'fill')} Regia</span>
          <small class="qs-stage-kicker">Pannello del Master</small>
          <div class="qs-stage-big qs-home-rank">${pending}</div>
          <div class="qs-home-pts qs-home-pts--label">${label}</div>
          <div class="qs-home-master-actions">
            <button type="button" class="qs-btn qs-btn--primary" onclick="app.switchTab('master')">${this.qsIcon('gavel')}<span>Apri la regia</span></button>
            <button type="button" class="qs-btn qs-btn--ghost" onclick="app.switchTab('social')">${this.qsIcon('chats-circle')}<span>Bacheca</span></button>
          </div>
        </section>`;
    },

    qsHomeVoteCta(toVote, attrs) {
      const n = toVote.length;
      const authors = [...new Set(toVote.map(r => r.autore).filter(Boolean))];
      let who = '';
      if (authors.length === 1) who = `${authors[0]} aspetta il tuo giudizio`;
      else if (authors.length === 2) who = `${authors[0]} e ${authors[1]} aspettano il tuo giudizio`;
      else if (authors.length > 2) who = `${authors[0]}, ${authors[1]} e altri ${authors.length - 2} aspettano il tuo giudizio`;
      return `
        <button type="button" class="qs-vote-cta" onclick="app.switchTab('social')"${attrs}>
          <span class="qs-vote-cta-n">${n}</span>
          <span class="qs-vote-cta-text">
            <strong>${n === 1 ? 'segnalazione da votare' : 'segnalazioni da votare'}</strong>
            ${who ? `<span>${this.escapeHtml(who)}</span>` : ''}
          </span>
          <span class="qs-vote-cta-go">${this.qsIcon('arrow-right')}</span>
        </button>`;
    },

    qsHomeHead(title, linkLabel, linkTab, linkAria) {
      return `
        <div class="qs-home-h">
          <h3>${title}</h3>
          ${linkLabel ? `<button type="button" class="qs-home-link" onclick="app.switchTab('${linkTab}')" aria-label="${linkAria}">${linkLabel}</button>` : ''}
        </div>`;
    },

    // Ultimi 5 fatti decisi: segnalazioni approvate o rifiutate e risultati del Master che non le ripetono
    qsHomeFeedItems() {
      const reports = toList(this.getData('fanta_reports')).filter(r => r && (r.stato === 'approvata' || r.stato === 'rifiutata'));
      const titles = reports.map(r => String(r.titolo || '').trim()).filter(t => t.length >= 4);
      const notices = toList(this.getData('fanta_notices')).filter(n => n && n.tipo === 'RISULTATO SEGNALAZIONE')
        .filter(n => {
          const text = `${n.titolo || ''} ${n.testo || ''}`;
          return !titles.some(t => text.includes(t));
        });
      const when = x => {
        const ts = this.idTimestamp(x.id);
        return ts > 1e11 ? ts : this.qsParseItDate(x.data);
      };
      const items = [
        ...reports.map(r => ({ kind: 'report', item: r, t: when(r) })),
        ...notices.map(n => ({ kind: 'notice', item: n, t: when(n) }))
      ];
      items.sort((a, b) => b.t - a.t);
      return items.slice(0, 5);
    },

    qsHomeFeed(step) {
      const items = this.qsHomeFeedItems();
      const tilts = ['-1deg', '0.8deg', '-0.6deg', '1deg', '-0.8deg'];
      const head = `<div${step()}>${this.qsHomeHead("Cos'è successo", 'tutto', 'social', 'Tutte le segnalazioni in Bacheca')}</div>`;
      if (!items.length) {
        return head + `<p class="qs-home-empty"${step()}>Ancora nessun verdetto. Il primo «approvata» del Master finirà qui.</p>`;
      }
      return head + `<ul class="qs-feed" role="list">${items.map((x, k) => {
        const attrs = step(`;--r:${tilts[k]}`);
        return x.kind === 'report' ? this.qsHomeFeedReport(x.item, attrs) : this.qsHomeFeedNotice(x.item, attrs);
      }).join('')}</ul>`;
    },

    qsHomeFeedReport(r, attrs) {
      const ids = toList(r.personaggiIds).length ? toList(r.personaggiIds) : [r.personaggioId];
      const ch = ids.map(id => this.qsFindCharacter(id)).find(Boolean);
      const icon = ch ? this.qsSticker(ch.avatar, 'sm') : `<span class="qs-row-icon">${this.qsIcon('note-pencil')}</span>`;
      const ok = r.stato === 'approvata';
      const pts = ok
        ? this.qsPoints(r.punti)
        : `<span class="qs-points qs-zero qs-points--void"><s>${QSLogic.formatPoints(Number(r.punti) || 0)}</s><span class="qs-visually-hidden"> nessun punto</span></span>`;
      return `
        <li class="qs-feed-item${ok ? '' : ' qs-feed-item--no'}"${attrs}>
          ${icon}
          <div class="qs-feed-text">
            <b>${this.escapeHtml(r.titolo)}</b>
            <span><em class="qs-feed-state">${ok ? 'Approvata' : 'Rifiutata'}</em> · segnalata da ${this.escapeHtml(r.autore || '?')}</span>
          </div>
          ${pts}
        </li>`;
    },

    qsHomeFeedNotice(n, attrs) {
      const m = String(n.badge || '').replace('−', '-').match(/([+-]?\d+)\s*pt/i);
      const pts = m ? this.qsPoints(parseInt(m[1], 10)) : (n.badge ? `<span class="qs-chip">${this.escapeHtml(QSLogic.stripLeadingEmoji(n.badge))}</span>` : '');
      return `
        <li class="qs-feed-item"${attrs}>
          <span class="qs-row-icon qs-row-icon--cobalt">${this.qsIcon('megaphone-simple', 'fill')}</span>
          <div class="qs-feed-text">
            <b>${this.escapeHtml(QSLogic.stripLeadingEmoji(n.titolo || ''))}</b>
            <span>Dal Master${n.data ? ` · ${this.escapeHtml(n.data)}` : ''}</span>
          </div>
          ${pts}
        </li>`;
    },

    qsHomeSquad(team, attrs) {
      const docenti = toList(team && team.docenti).map(id => DOCENTI.find(d => d.id === id)).filter(Boolean);
      const collega = team && team.collega ? COLLEGHI.find(c => c.id === team.collega) : null;
      const cell = (c, isCol) => `
        <li><button type="button" class="qs-squad-pl${isCol ? ' qs-squad-pl--col' : ''}" data-id="${this.escapeHtml(c.id)}" onclick="app.openCharacterCard(this.dataset.id)" aria-label="Scheda di ${this.escapeHtml(c.nome)}${isCol ? ' (collega)' : ''}">
          ${this.qsSticker(c.avatar)}
          <span class="qs-squad-name">${this.escapeHtml(c.nome)}</span>
        </button></li>`;
      return `
        <section class="qs-home-block" aria-label="La tua squadra"${attrs}>
          ${this.qsHomeHead('La tua squadra', 'dettagli', 'squadra', 'Dettagli della squadra')}
          <ul class="qs-squad" role="list">
            ${docenti.map(c => cell(c, false)).join('')}
            ${collega ? cell(collega, true) : ''}
          </ul>
        </section>`;
    },

    qsHomeMiniBoard(standings, myName, attrs) {
      const top = standings.slice(0, 4);
      const me = myName ? standings.find(r => r.username === myName) : null;
      const row = (r, gap) => {
        const mine = me && r.username === me.username;
        return `
          <li class="qs-mini-row${mine ? ' is-me' : ''}${gap ? ' qs-mini-row--gap' : ''}"${mine ? ' aria-current="true"' : ''}>
            <span class="qs-mini-rank">${r.rank}</span>
            <span class="qs-sticker qs-sticker--sm" aria-hidden="true">${this.qsAvatarFace(r.username)}</span>
            <span class="qs-mini-name">${this.escapeHtml(r.username)}${mine ? ' <small>(tu)</small>' : ''}</span>
            <span class="qs-mini-pts">${qsNum(r.points)}</span>
          </li>`;
      };
      const rows = top.map(r => row(r, false));
      if (me && me.rank > 4) rows.push(row(me, true));
      return `
        <section class="qs-home-block" aria-label="Classifica"${attrs}>
          ${this.qsHomeHead('Classifica', 'completa', 'classifica', 'Classifica completa')}
          <ol class="qs-mini" role="list">${rows.join('')}</ol>
        </section>`;
    },

    qsHomeNotices(step) {
      const notices = toList(this.getData('fanta_notices')).filter(n => n && n.tipo !== 'RISULTATO SEGNALAZIONE');
      const head = `<div${step()}>${this.qsHomeHead('Avvisi del Master')}</div>`;
      if (!notices.length) return head + `<p class="qs-home-empty"${step()}>Nessun avviso ufficiale al momento.</p>`;
      return head + notices.map((n, k) => {
        const tab = n.actionBtn && QS_TABS.includes(n.actionBtn.tab) ? n.actionBtn.tab : null;
        const tipo = QSLogic.stripLeadingEmoji(n.tipo || n.badge || 'Avviso');
        return `
          <article class="qs-card qs-notice"${step(`;--r:${k % 2 ? '0.6deg' : '-0.6deg'}`)}>
            <div class="qs-notice-top">
              <span class="qs-chip qs-chip--yellow">${this.qsIcon('megaphone-simple', 'fill')}${this.escapeHtml(tipo)}</span>
              ${n.data ? `<span class="qs-notice-date">${this.escapeHtml(n.data)}</span>` : ''}
            </div>
            <h4 class="qs-notice-title">${this.escapeHtml(QSLogic.stripLeadingEmoji(n.titolo || ''))}</h4>
            ${n.testo ? `<p class="qs-notice-text">${this.escapeHtml(n.testo)}</p>` : ''}
            ${tab ? `<button type="button" class="qs-btn qs-btn--primary qs-notice-cta" onclick="app.switchTab('${tab}')"><span>${this.escapeHtml(QSLogic.stripLeadingEmoji(n.actionBtn.label || 'Vai'))}</span>${this.qsIcon('arrow-right')}</button>` : ''}
          </article>`;
      }).join('');
    },

    // ---------- Scheda del personaggio (anche dal Catalogo) ----------

    openCharacterCard(charId) {
      const body = document.getElementById('characterModalBody');
      const c = this.qsFindCharacter(charId);
      if (!body || !c) return;
      const isDoc = DOCENTI.includes(c);
      const events = toList(c.specificEvents);
      body.innerHTML = `
        <div class="qs-char">
          <div class="qs-char-head">
            <span class="qs-sticker qs-sticker--xl${isDoc ? '' : ' qs-char-col'}" aria-hidden="true">${this.escapeHtml(c.avatar)}</span>
            <h2 class="qs-modal-title" id="qsCharTitle">${this.escapeHtml(c.nome)}</h2>
          </div>
          <div class="qs-char-chips">
            <span class="qs-chip">${isDoc ? 'Docente' : 'Collega'}</span>
            <span class="qs-chip">${this.escapeHtml(c.fascia)}</span>
            <span class="qs-chip qs-chip--yellow">${Number(c.costoCFA) || 0} CFA</span>
          </div>
          ${c.bio ? `<p class="qs-char-bio">${this.escapeHtml(c.bio)}</p>` : ''}
          ${events.length ? `
            <h3 class="qs-char-h">Eventi speciali</h3>
            <ul class="qs-char-events" role="list">
              ${events.map(e => `
                <li class="qs-char-event">
                  <div><b>${this.escapeHtml(e.nome)}</b>${e.desc ? `<span>${this.escapeHtml(e.desc)}</span>` : ''}</div>
                  ${this.qsPoints(e.pt)}
                </li>`).join('')}
            </ul>` : `<p class="qs-help qs-char-note">${isDoc ? 'Nessun evento speciale: vale il regolamento generale.' : 'I bonus dei colleghi sono segreti: si scoprono nelle Secret Rules.'}</p>`}
        </div>`;
      this.openModal('characterModal');
      const close = document.querySelector('#characterModal .qs-modal-close');
      if (close) close.focus({ preventScroll: true });
    }
  });
})();
