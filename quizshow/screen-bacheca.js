/* Quiz Show: Bacheca. Vista "voto" (una segnalazione alla volta, "È SUCCESSO DAVVERO?"),
   vista "tutte" (elenco), scheda singola, commenti e riquadro del Master.
   Solo disegno: voti, commenti, approvazioni e rifiuti sono le azioni ereditate da FantaApp. */
(function () {
  // Finestra in cui un ridisegno continua l'animazione d'ingresso della scheda invece di rifarla
  const QS_CARD_ANIM_MS = 650;
  // Dopo un voto la segnalazione esce subito dal mazzo, anche prima che Firebase confermi
  const QS_JUST_VOTED_MS = 5000;
  const QS_COMMENTS_SHOWN = 5;
  const QS_DESC_CLAMP = 180;
  const QS_TITLE_CLAMP = 90;
  const QS_SHORT_MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

  const toList = QuizShowApp.toList;
  const pad = QuizShowApp.pad2;
  const pct = n => `${Math.max(0, Math.min(100, n)).toFixed(1)}%`;

  Object.assign(QuizShowApp.prototype, {

    // ---------- Stato della vista ----------

    qsBachecaReset() {
      this._qsBachecaView = null; // null = scelta automatica: "voto" se c'è qualcosa da votare
      this._qsBachecaOpen = null; // jsId della segnalazione aperta come scheda singola
      this._qsVoteId = null;
      this._qsVoteIndex = 0;
      this._qsCommentsOpen = new Set();
      this._qsDescOpen = new Set();
      this._qsJustVoted = new Map();
      this.qsBachecaAnimate('enter', null);
    },

    qsBachecaAnimate(kind, forRid) {
      this._qsAnim = { kind, forRid, at: Date.now() };
    },

    qsBachecaView(view) {
      this._qsBachecaView = view === 'tutte' ? 'tutte' : 'voto';
      this._qsBachecaOpen = null;
      this.qsBachecaAnimate('enter', null);
      this.playSound('click');
      this.renderSocialFeed();
      this.qsBachecaScrollTop();
    },

    qsBachecaOpen(rid) {
      this._qsBachecaOpen = this.jsId(rid);
      this.qsBachecaAnimate('enter', this._qsBachecaOpen);
      this.playSound('click');
      this.renderSocialFeed();
      this.qsBachecaScrollTop();
    },

    qsBachecaBack() {
      this._qsBachecaOpen = null;
      this._qsBachecaView = 'tutte';
      this.renderSocialFeed();
      this.qsBachecaScrollTop();
    },

    // "Salta →" (+1) e "← Indietro" (−1) nel mazzo da votare, in giro
    qsVoteStep(delta) {
      const deck = this.qsVoteDeck();
      if (deck.length < 2) return;
      const i = (this._qsVoteIndex + delta + deck.length) % deck.length;
      this._qsVoteIndex = i;
      this._qsVoteId = String(deck[i].id);
      this.qsBachecaAnimate(delta > 0 ? 'next' : 'prev', this.jsId(deck[i].id));
      this.playSound('click');
      this.renderSocialFeed();
      this.qsBachecaScrollTop();
    },

    qsToggleComments(rid) {
      const id = this.jsId(rid);
      if (this._qsCommentsOpen.has(id)) this._qsCommentsOpen.delete(id);
      else this._qsCommentsOpen.add(id);
      this.renderSocialFeed();
    },

    qsToggleDesc(rid) {
      const id = this.jsId(rid);
      if (this._qsDescOpen.has(id)) this._qsDescOpen.delete(id);
      else this._qsDescOpen.add(id);
      this.renderSocialFeed();
    },

    qsBachecaScrollTop() {
      const sec = document.getElementById('tab-social');
      if (!sec) return;
      const top = sec.getBoundingClientRect().top + window.scrollY - 8;
      if (window.scrollY > top) window.scrollTo({ top, behavior: 'auto' });
    },

    // Il mazzo "da votare" è quello della Home (qsPendingToVote), meno i voti appena dati e non ancora tornati da Firebase
    qsVoteDeck() {
      const user = this.currentUser;
      if (!user) return [];
      const just = this._qsJustVoted || new Map();
      const now = Date.now();
      const reports = toList(this.getData('fanta_reports'));
      just.forEach((t, id) => {
        const r = reports.find(x => x && String(x.id) === id);
        const v = r && r.voters ? r.voters[user.username] : undefined;
        if (now - t > QS_JUST_VOTED_MS || !r || r.stato !== 'in_attesa' || v === 1 || v === -1) just.delete(id);
      });
      return this.qsPendingToVote(user.username).filter(r => !just.has(String(r.id)));
    },

    // ---------- Voto ----------

    qsVote(rid, val, dragTransform) {
      const user = this.currentUser;
      const rep = this.findReport(rid);
      if (!user || !rep || rep.stato !== 'in_attesa') return;
      const prev = (rep.voters && rep.voters[user.username]) || 0;
      const isNew = prev !== val; // stesso voto = annullamento (lo decide voteReport)

      let next = null;
      if (isNew) {
        if (this._qsBachecaOpen) {
          // Scheda singola: si passa alla prossima segnalazione in attesa dell'elenco,
          // meglio se ancora da votare (non tua e senza il tuo voto); altrimenti la prossima in attesa
          const pending = toList(this.getData('fanta_reports')).filter(r => r && r.stato === 'in_attesa');
          const i = pending.findIndex(r => String(r.id) === String(rep.id));
          const others = [];
          for (let k = 1; k < pending.length; k++) {
            const cand = pending[(i + k) % pending.length];
            if (String(cand.id) !== String(rep.id)) others.push(cand);
          }
          const toVote = c => {
            const v = c.voters && c.voters[user.username];
            return c.autore !== user.username && v !== 1 && v !== -1;
          };
          next = others.find(toVote) || others[0] || null;
        } else {
          this._qsJustVoted.set(String(rep.id), Date.now());
          this._qsBachecaView = 'voto';
          this._qsVoteId = null; // l'indice resta: al suo posto scivola la prossima non ancora vista
          next = this.qsVoteDeck()[0] || null;
          if (!next) setTimeout(() => this.fireConfetti(), 250);
        }
      }

      // Si cambia scheda solo con un voto nuovo, e nella scheda singola solo se c'è un'altra in attesa
      const advance = isNew && (!this._qsBachecaOpen || !!next);
      if (advance) this.qsFlyOut(val, dragTransform);
      this.voteReport(rep.id, val);

      if (advance) {
        if (this._qsBachecaOpen) this._qsBachecaOpen = this.jsId(next.id);
        this.qsBachecaAnimate('in', null);
      }
      this.renderSocialFeed();
      if (advance) {
        this.qsBachecaScrollTop();
        // Il mazzo si riallinea anche se la conferma di Firebase non arriva
        if (!this._qsBachecaOpen) setTimeout(() => this.renderSocialFeed(), QS_JUST_VOTED_MS + 50);
      }
    },

    // La scheda votata vola via (a sinistra per il sì, a destra per il no, come i bottoni) con il timbro del voto
    qsFlyOut(val, dragTransform) {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const card = document.querySelector('#tab-social [data-qs-vcard]');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) return;
      const ghost = card.cloneNode(true);
      ghost.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
      ghost.removeAttribute('data-qs-vcard');
      ghost.classList.remove('qs-vcard--in', 'qs-vcard--next', 'qs-vcard--prev', 'qs-vcard--swipe', 'is-dragging');
      ghost.classList.add('qs-vcard-ghost', val === 1 ? 'qs-vcard-ghost--yes' : 'qs-vcard-ghost--no');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.inert = true; // i bottoni copiati non devono prendere il fuoco mentre la scheda vola via
      ghost.style.cssText = `top:${rect.top}px;left:${rect.left}px;width:${rect.width}px;height:${rect.height}px`;
      if (dragTransform) {
        // Voto dato trascinando: la scheda parte da dove il dito l'ha lasciata e porta già il suo timbro
        ghost.style.transform = dragTransform;
        ghost.style.setProperty('--qs-swp', String(-val)); // il timbro segue il lato trascinato
        ghost.classList.add('qs-vcard-ghost--swipe');
      } else {
        ghost.querySelectorAll('.qs-swipe-stamp').forEach(el => el.remove());
        ghost.insertAdjacentHTML('beforeend', `<span class="qs-vcard-ghost-stamp">${val === 1 ? 'VERO!' : 'FAKE!'}</span>`);
      }
      document.body.appendChild(ghost);
      setTimeout(() => ghost.remove(), 700);
    },

    // ---------- Voto con lo swipe ----------

    // Il suggerimento sparisce dopo il primo voto dato trascinando
    qsSwipeSeen(set) {
      try {
        if (set) localStorage.setItem('qsSwipeSeen', '1');
        return localStorage.getItem('qsSwipeSeen') === '1';
      } catch (e) { return false; }
    },

    qsSwipeHint() {
      if (this.qsSwipeSeen()) return '';
      return `<p class="qs-swipe-hint" aria-hidden="true"><span>${this.qsIcon('arrow-left')}SÌ</span><b>trascina la scheda</b><span>NO${this.qsIcon('arrow-right')}</span></p>`;
    },

    // Come i bottoni: trascinare la scheda a sinistra = "SÌ, VERO!", a destra = "NO, FAKE": stessa azione dei bottoni (qsVote).
    // Un solo ascoltatore sul contenitore, che sopravvive ai ridisegni.
    qsBindSwipe(root) {
      if (root._qsSwipeBound) return;
      root._qsSwipeBound = true;
      let g = null; // gesto in corso: { card, id, pid, x0, y0, t0, dx, trail, drag }

      const setPose = (card, dx) => {
        const dist = QSLogic.swipeDistance(card.offsetWidth);
        const tilt = Math.max(-14, Math.min(14, dx / 16));
        card.style.transform = `translateX(${dx}px) rotate(${tilt}deg)`;
        card.style.setProperty('--qs-swp', Math.max(-1, Math.min(1, dx / dist)).toFixed(3));
      };
      const finish = () => {
        this._qsDragging = false;
        g = null;
        if (this._qsRenderPending) { this._qsRenderPending = false; this.renderSocialFeed(); }
      };
      const settle = card => {
        card.classList.remove('is-dragging');
        card.style.transform = '';
        card.style.setProperty('--qs-swp', '0');
      };

      root.addEventListener('pointerdown', e => {
        if (g || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const card = e.target.closest && e.target.closest('[data-qs-swipe]');
        if (!card || e.target.closest('input, textarea, select, a')) return;
        g = { card, id: card.dataset.qsSwipe, pid: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, trail: [{ t: e.timeStamp, x: e.clientX }], drag: false };
      });

      root.addEventListener('pointermove', e => {
        if (!g || e.pointerId !== g.pid) return;
        const dx = e.clientX - g.x0;
        const dy = e.clientY - g.y0;
        if (!g.drag) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          // Prevale il verticale: è uno scorrimento di pagina, non un voto
          if (Math.abs(dy) > Math.abs(dx) * 0.8) { g = null; return; }
          g.drag = true;
          this._qsDragging = true;
          try { g.card.setPointerCapture(e.pointerId); } catch (err) { /* il gesto funziona anche senza */ }
          g.card.style.animation = 'none'; // l'ingresso della scheda terrebbe fermo il transform
          g.card.classList.add('is-dragging');
        }
        g.dx = dx;
        g.trail.push({ t: e.timeStamp, x: e.clientX });
        while (g.trail.length > 2 && e.timeStamp - g.trail[0].t > 100) g.trail.shift();
        setPose(g.card, dx);
      });

      const end = (e, cancelled) => {
        if (!g || e.pointerId !== g.pid) return;
        const { card, id, dx, trail, drag } = g;
        if (!drag) { g = null; return; }
        const first = trail[0];
        const last = trail[trail.length - 1];
        const velocity = last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
        const dir = cancelled ? 0 : QSLogic.swipeOutcome(dx, velocity, card.offsetWidth); // 1 = trascinata a destra
        const val = -dir; // come sui bottoni: a sinistra "SÌ, VERO!", a destra "NO, FAKE"
        this._qsSwipeClick = true; // il rilascio non deve contare come tocco sulla foto o su "Leggi tutto"
        setTimeout(() => { this._qsSwipeClick = false; }, 0);
        if (!dir) { settle(card); finish(); return; }

        card.style.setProperty('--qs-swp', String(dir));
        const pose = card.style.transform;
        card.style.transform = ''; // il fantasma prende la posizione di partenza da qui
        this.qsSwipeSeen(true);
        finish();
        this.qsVote(id, val, pose);
      };
      root.addEventListener('pointerup', e => end(e, false));
      root.addEventListener('pointercancel', e => end(e, true));

      // Il rilascio di un trascinamento non apre la foto né espande il testo; niente trascinamento nativo dell'immagine
      root.addEventListener('click', e => {
        if (!this._qsSwipeClick) return;
        e.preventDefault();
        e.stopPropagation();
      }, true);
      root.addEventListener('dragstart', e => {
        if (e.target.closest && e.target.closest('[data-qs-swipe]')) e.preventDefault();
      });
    },

    // ---------- Disegno ----------

    renderSocialFeed() {
      const sec = document.getElementById('tab-social');
      if (!sec) return;
      // Un aggiornamento da Firebase non deve strappare la scheda dal dito: si ridisegna al rilascio
      if (this._qsDragging) { this._qsRenderPending = true; return; }
      let root = sec.querySelector('.qs-bacheca');
      if (!root) {
        root = document.createElement('div');
        root.className = 'qs-bacheca';
        sec.appendChild(root);
      }
      this.qsBindSwipe(root);

      const user = this.currentUser;
      // Ogni nuovo ingresso nella Bacheca (o un altro giocatore) riparte dalla scelta automatica
      const active = sec.classList.contains('active');
      const who = user ? user.username : '';
      if ((active && !this._qsSocialActive) || this._qsBachecaUser !== who || !this._qsJustVoted) this.qsBachecaReset();
      this._qsSocialActive = active;
      this._qsBachecaUser = who;

      if (!user) {
        root.innerHTML = this.qsBachecaGate('sign-in', 'Chi sei, concorrente?', 'Entra con il tuo nome per votare e commentare le segnalazioni.',
          `<button type="button" class="qs-btn qs-btn--primary" onclick="app.openModal('loginModal')">${this.qsIcon('sign-in')}<span>Accedi</span></button>`);
        return;
      }
      const isMaster = user.role === 'master';
      if (!isMaster && !this.isUserTeamConfirmed()) {
        root.innerHTML = this.qsBachecaGate('lock-simple', 'Bacheca chiusa', 'Prima conferma la squadra: poi potrai votare, commentare e segnalare.',
          `<button type="button" class="qs-btn qs-btn--primary" onclick="app.switchTab('squadra')">${this.qsIcon('soccer-ball')}<span>Conferma la squadra</span></button>`);
        return;
      }

      const all = toList(this.getData('fanta_reports')).filter(r => r && r.id !== undefined && r.id !== null);
      if (!all.length) {
        root.innerHTML = this.qsBachecaGate('megaphone-simple', 'Studio deserto', 'Ancora nessuna segnalazione. Qualcuno avrà pur visto qualcosa: tocca a te aprire la puntata.',
          `<button type="button" class="qs-btn qs-btn--no" onclick="document.getElementById('btnOpenNewReportModal').click()">${this.qsIcon('plus')}<span>Segnala per primo</span></button>`, true);
        return;
      }

      const deck = this.qsVoteDeck();
      let open = this._qsBachecaOpen ? all.find(r => this.jsId(r.id) === this._qsBachecaOpen) : null;
      if (!open) this._qsBachecaOpen = null;
      const view = open ? 'tutte' : (this._qsBachecaView || (deck.length ? 'voto' : 'tutte'));

      let body;
      if (open) body = this.qsBachecaDetail(open);
      else if (view === 'voto') body = this.qsBachecaVote(deck);
      else body = this.qsBachecaList(all, deck);

      this.qsKeepCommentDrafts(root, () => {
        this.renderPreservingInputs(root, (open ? '' : this.qsBachecaSwitch(view, deck.length, all.length)) + body);
      });
    },

    // Bozze dei commenti per segnalazione: passando alla scheda successiva e tornando indietro il testo non si perde
    qsKeepCommentDrafts(root, paint) {
      if (!this._qsDrafts) this._qsDrafts = new Map();
      const inputs = () => root.querySelectorAll('input[id^="commentInput-"]');
      inputs().forEach(el => this._qsDrafts.set(el.id, el.value));
      paint();
      inputs().forEach(el => {
        const draft = this._qsDrafts.get(el.id);
        if (!el.value && draft) el.value = draft;
      });
    },

    qsBachecaGate(icon, title, text, action, empty = false) {
      return `
        <div class="qs-card qs-bgate${empty ? ' qs-bgate--empty' : ''}">
          <span class="qs-bgate-icon">${this.qsIcon(icon, 'fill')}</span>
          <h3 class="qs-bgate-title">${title}</h3>
          <p class="qs-bgate-text">${text}</p>
          ${action}
        </div>`;
    },

    qsBachecaSwitch(view, nVote, nAll) {
      const tab = (key, label, n) => `
        <button type="button" class="qs-switcher-btn${view === key ? ' is-on' : ''}" aria-pressed="${view === key}" onclick="app.qsBachecaView('${key}')">
          <span>${label}</span><span class="qs-switcher-n">${n}</span>
        </button>`;
      return `<div class="qs-switcher" role="group" aria-label="Vista della Bacheca">${tab('voto', 'Da votare', nVote)}${tab('tutte', 'Tutte', nAll)}</div>`;
    },

    // Classe e ritardo dell'animazione della scheda: solo nel ridisegno subito dopo l'azione
    qsCardAnim(rid) {
      const a = this._qsAnim;
      if (!a || (a.forRid && a.forRid !== rid)) return { cls: '', style: '' };
      const elapsed = Date.now() - a.at;
      if (elapsed > QS_CARD_ANIM_MS) return { cls: '', style: '' };
      const cls = a.kind === 'prev' ? ' qs-vcard--prev' : a.kind === 'next' ? ' qs-vcard--next' : ' qs-vcard--in';
      return { cls, style: ` style="--qs-t:${elapsed}ms"` };
    },

    // ---------- Vista voto ----------

    qsBachecaVote(deck) {
      if (!deck.length) {
        const anim = this.qsCardAnim(null);
        return `
          <section class="qs-stage qs-bdone${anim.cls}" aria-label="Voti completati"${anim.style}>
            <span class="qs-badge-sticker qs-badge-sticker--yellow">${this.qsIcon('check-fat', 'fill')} Fatto</span>
            <small class="qs-stage-kicker">Fine del round</small>
            <p class="qs-bdone-title">Hai votato tutto!</p>
            <p class="qs-bdone-sub">Ora la palla passa al Master. Intanto puoi rileggere le segnalazioni e dire la tua nei commenti.</p>
            <button type="button" class="qs-btn qs-btn--primary" onclick="app.qsBachecaView('tutte')">${this.qsIcon('list-bullets')}<span>Vedi tutte</span></button>
          </section>`;
      }

      // Indice coerente con il mazzo: segue la segnalazione aperta; se è sparita, al suo posto c'è la prossima non vista
      let i = this._qsVoteId ? deck.findIndex(r => String(r.id) === this._qsVoteId) : -1;
      if (i < 0) i = Math.max(0, Math.min(this._qsVoteIndex || 0, deck.length - 1));
      this._qsVoteIndex = i;
      this._qsVoteId = String(deck[i].id);
      const r = deck[i];
      const n = deck.length;

      return `
        <div class="qs-vote">
          <div class="qs-vote-q">
            <span class="qs-vote-count">${i + 1} di ${n}</span>
            <h3 class="qs-vote-question"><span>È SUCCESSO DAVVERO?</span></h3>
          </div>
          ${this.qsReportCard(r, true)}
          ${this.qsVoteButtons(r)}
          ${this.qsSwipeHint()}
          <p class="qs-judge">${this.qsIcon('crown', 'fill')}<span>Il Master dà il verdetto finale</span></p>
          ${n > 1 ? `
            <div class="qs-vote-nav">
              <button type="button" class="qs-vote-nav-btn" onclick="app.qsVoteStep(-1)">${this.qsIcon('arrow-left')}<span>Indietro</span></button>
              <button type="button" class="qs-vote-nav-btn" onclick="app.qsVoteStep(1)"><span>Salta</span>${this.qsIcon('arrow-right')}</button>
            </div>` : ''}
          ${this.qsMasterBox(r)}
          ${this.qsComments(r)}
        </div>`;
    },

    // ---------- Scheda singola (dall'elenco) ----------

    qsBachecaDetail(r) {
      const pending = r.stato === 'in_attesa';
      return `
        <div class="qs-vote qs-vote--detail">
          <button type="button" class="qs-back" onclick="app.qsBachecaBack()">${this.qsIcon('arrow-left')}<span>Tutte le segnalazioni</span></button>
          ${pending ? `<div class="qs-vote-q"><h3 class="qs-vote-question"><span>È SUCCESSO DAVVERO?</span></h3></div>` : ''}
          ${this.qsReportCard(r)}
          ${this.qsOwnerBox(r)}
          ${pending ? this.qsVoteButtons(r) : ''}
          <p class="qs-judge">${this.qsIcon('crown', 'fill')}<span>${pending ? 'Il Master dà il verdetto finale' : (r.stato === 'approvata' ? 'Verdetto del Master: approvata' : 'Verdetto del Master: rifiutata')}</span></p>
          ${this.qsMasterBox(r)}
          ${this.qsComments(r)}
        </div>`;
    },

    // ---------- La scheda della segnalazione ----------

    qsReportCard(r, swipe = false) {
      const rid = this.jsId(r.id);
      const anim = this.qsCardAnim(rid);
      const foto = this.safeImageUrl(r.foto);
      const pts = Number(r.punti) || 0;
      const state = r.stato === 'approvata' ? 'ok' : r.stato === 'rifiutata' ? 'no' : 'wait';

      const propCls = state === 'no' ? 'qs-zero qs-vcard-prop--void' : pts > 0 ? 'qs-up' : pts < 0 ? 'qs-down' : 'qs-zero';
      const propText = state === 'no'
        ? `<s>${QSLogic.formatPoints(pts)}</s><span class="qs-visually-hidden"> nessun punto</span>`
        : `${QSLogic.formatPoints(pts)}${state === 'wait' ? '?' : ''}`;
      const propLabel = state === 'wait' ? 'Punti proposti' : state === 'ok' ? 'Punti assegnati' : 'Punti proposti, non assegnati';

      const tag = state === 'wait'
        ? `<span class="qs-vcard-tag">${this.qsIcon('hourglass-medium', 'fill')}In attesa del Master</span>`
        : `<span class="qs-vcard-stamp qs-vcard-stamp--${state}">${state === 'ok' ? 'Approvata' : 'Rifiutata'}</span>`;

      const media = foto
        ? `<button type="button" class="qs-vcard-photo" onclick="app.openReportPhoto('${rid}')" aria-label="Ingrandisci la foto">
             <img src="${this.escapeHtml(foto)}" alt="" loading="lazy" onerror="this.closest('.qs-vcard-media').classList.add('is-broken')">
           </button>`
        : '';

      return `
        <article class="qs-vcard qs-vcard--${state}${swipe ? ' qs-vcard--swipe' : ''}${anim.cls}" data-qs-vcard${swipe ? ` data-qs-swipe="${rid}"` : ''}${anim.style}>
          <div class="qs-vcard-media${foto ? ' has-photo' : ''}">
            ${media}
            <span class="qs-vcard-cat" aria-hidden="true">${this.qsIcon(this.qsCategoryIcon(r.categoria), 'fill')}</span>
            ${tag}
            <span class="qs-vcard-prop ${propCls}"><span class="qs-visually-hidden">${propLabel}: </span>${propText}</span>
          </div>
          <div class="qs-vcard-body">
            <h4 class="qs-vcard-title${this.qsTextClamped(r, rid).title ? ' is-clamped' : ''}">${this.escapeHtml(r.titolo)}</h4>
            <p class="qs-vcard-meta">Segnalata da <b>${this.escapeHtml(r.autore || '?')}</b>${r.data ? ` · ${this.escapeHtml(this.qsFriendlyDate(r.data))}` : ''}${this.qsEditedTag(r)}</p>
            <div class="qs-vcard-chips">${this.qsReportChips(r)}</div>
            ${this.qsReportDesc(r, rid)}
            ${this.qsVoteMeter(r)}
          </div>
          ${swipe ? `<span class="qs-swipe-stamp qs-swipe-stamp--yes" aria-hidden="true">VERO!</span><span class="qs-swipe-stamp qs-swipe-stamp--no" aria-hidden="true">FAKE!</span>` : ''}
        </article>`;
    },

    qsReportChips(r) {
      const ids = toList(r.personaggiIds).length ? toList(r.personaggiIds) : [r.personaggioId];
      const chars = ids.map(id => this.qsFindCharacter(id)).filter(Boolean);
      const people = chars.length
        ? chars.map(c => `<span class="qs-chip qs-vcard-char">${this.qsSticker(c.avatar, 'sm')}<span>${this.escapeHtml(c.nome)}</span></span>`).join('')
        : (r.personaggiNomi || r.personaggioNome ? `<span class="qs-chip"><span>${this.escapeHtml(r.personaggiNomi || r.personaggioNome)}</span></span>` : '');
      const cat = r.categoria
        ? `<span class="qs-chip qs-vcard-catchip">${this.qsIcon(this.qsCategoryIcon(r.categoria))}<span>${this.escapeHtml(r.categoria)}</span></span>`
        : '';
      return people + cat;
    },

    // Titoli e descrizioni lunghi si accorciano finché non si tocca "Leggi tutto"
    qsTextClamped(r, rid) {
      const open = this._qsDescOpen.has(rid);
      const title = String(r.titolo || '').length > QS_TITLE_CLAMP;
      const desc = String(r.descrizione || '').trim().length > QS_DESC_CLAMP;
      return { title: title && !open, desc: desc && !open, toggle: title || desc, open };
    },

    qsReportDesc(r, rid) {
      const text = String(r.descrizione || '').trim();
      const c = this.qsTextClamped(r, rid);
      return `
        ${text ? `<p class="qs-vcard-desc${c.desc ? ' is-clamped' : ''}">${this.escapeHtml(text)}</p>` : ''}
        ${c.toggle ? `<button type="button" class="qs-textlink" aria-expanded="${c.open}" onclick="app.qsToggleDesc('${rid}')">${c.open ? 'Mostra meno' : 'Leggi tutto'}</button>` : ''}`;
    },

    // Barra sì/no su tutti i giocatori, con la tacca alla soglia (metà + 1)
    qsVoteMeter(r) {
      const userCount = (this.getData('fanta_users') || INITIAL_USERS).length || 1;
      const st = QSLogic.voteStatus(r.voters, userCount);
      const closed = r.stato !== 'in_attesa';
      const note = closed
        ? `${this.qsIcon('lock-simple', 'fill')}<span>votazione chiusa</span>`
        : st.reached
          ? `${this.qsIcon('check-circle', 'fill')}<span>soglia raggiunta</span>`
          : `<span>servono ${st.missing} sì</span>`;
      const label = `${st.yes} sì e ${st.no} no su ${userCount} giocatori. ${closed ? 'Votazione chiusa' : `Soglia ${st.threshold} sì: ${st.reached ? 'raggiunta' : `ne servono ancora ${st.missing}`}`}.`;
      return `
        <div class="qs-meter" role="img" aria-label="${label}">
          <div class="qs-meter-head" aria-hidden="true">
            <span><b>${st.yes}</b> dicono sì</span>
            <span><b>${st.no}</b> dicono no</span>
          </div>
          <div class="qs-meter-bar" aria-hidden="true" style="--yes:${pct(st.yes / userCount * 100)};--no:${pct(st.no / userCount * 100)};--tick:${pct(st.threshold / userCount * 100)}">
            <span class="qs-meter-track"><span class="qs-meter-yes"></span><span class="qs-meter-no"></span></span>
            <span class="qs-meter-tick"><span class="qs-meter-flag">${st.threshold}</span></span>
          </div>
          <p class="qs-meter-note${st.reached && !closed ? ' is-reached' : ''}" aria-hidden="true">${note}</p>
        </div>`;
    },

    qsVoteButtons(r) {
      const rid = this.jsId(r.id);
      const me = this.currentUser ? this.currentUser.username : '';
      const mine = (me && r.voters && r.voters[me]) || 0;
      const btn =(val, cls, label) => {
        const on = mine === val;
        return `
          <button type="button" class="qs-btn qs-vote-btn qs-btn--${cls}${on ? ' is-mine' : mine ? ' is-other' : ''}" aria-pressed="${on}" onclick="app.qsVote('${rid}', ${val})">
            ${on ? `<span class="qs-vote-mine">${this.qsIcon('check-fat', 'fill')}il tuo voto</span>` : ''}
            <span>${label}</span>
          </button>`;
      };
      return `
        <div class="qs-vote-btns">
          ${btn(1, 'yes', 'SÌ, VERO!')}
          ${btn(-1, 'no', 'NO, FAKE')}
        </div>
        ${mine ? `<p class="qs-vote-hint">Hai votato ${mine === 1 ? 'sì' : 'no'}. Tocca di nuovo lo stesso bottone per annullare.</p>` : ''}`;
    },

    // ---------- Riquadro dell'autore: modifica entro 30 minuti, foto in ogni momento ----------

    qsEditedTag(r) {
      if (!r || !r.modificataAt) return '';
      const n = Number(r.modifiche) || 1;
      return ` <span class="qs-edited" title="Modificata dall'autore${n > 1 ? ` ${n} volte` : ''}: i voti precedenti sono stati azzerati">${this.qsIcon('pencil-simple', 'fill')}Modificata</span>`;
    },

    qsOwnerBox(r) {
      const canEdit = this.canEditReport(r);
      const canPhoto = this.canAddReportPhoto(r);
      if (!canEdit && !canPhoto) return '';
      const rid = this.jsId(r.id);
      const mine = this.currentUser && r.autore === this.currentUser.username;
      const edit = canEdit
        ? `<button type="button" class="qs-btn qs-btn--ghost" onclick="app.openEditReport('${rid}')">${this.qsIcon('pencil-simple', 'fill')}<span>Modifica</span></button>`
        : '';
      // Senza foto il pulsante "Aggiungi foto" c'è sempre (anche dopo il verdetto); dentro i 30 minuti la foto si gestisce anche da "Modifica"
      const photo = canPhoto
        ? `<label class="qs-btn qs-btn--ghost qs-file-btn">${this.qsIcon('camera', 'fill')}<span>Aggiungi foto</span><input type="file" accept="image/*" class="qs-visually-hidden" onchange="app.addReportPhoto('${rid}', event)"></label>`
        : '';
      const note = canEdit
        ? `Puoi modificarla fino alle <b>${this.reportEditDeadlineLabel(r)}</b>. Cambiando testo, punti o una foto già messa, i voti già dati si azzerano${canPhoto ? '; aggiungere la prima foto invece non li tocca' : ''}.`
        : (mine ? 'Puoi aggiungere una foto in ogni momento: i voti restano.' : `Puoi aggiungere una foto alla segnalazione di ${this.escapeHtml(r.autore || '?')}: i voti restano.`);
      return `
        <section class="qs-owner" aria-label="${mine ? 'La tua segnalazione' : 'Foto della segnalazione'}">
          <div class="qs-owner-actions">${edit}${photo}</div>
          <p class="qs-owner-note">${note}</p>
        </section>`;
    },

    // ---------- Riquadro del Master ----------

    qsMasterBox(r) {
      if (!this.currentUser || this.currentUser.role !== 'master') return '';
      const rid = this.jsId(r.id);
      const state = r.stato === 'approvata'
        ? `<span class="qs-chip qs-chip--ok">${this.qsIcon('check', 'bold')}Approvata</span>`
        : r.stato === 'rifiutata'
          ? `<span class="qs-chip qs-chip--no">${this.qsIcon('x', 'bold')}Rifiutata</span>`
          : `<span class="qs-chip qs-chip--yellow">${this.qsIcon('hourglass-medium', 'fill')}In attesa</span>`;
      const who = r.personaggiNomi || r.personaggioNome || '';
      return `
        <section class="qs-mbox" aria-label="Regia del Master">
          <div class="qs-mbox-head">
            <span class="qs-row-icon qs-row-icon--cobalt">${this.qsIcon('crown', 'fill')}</span>
            <b>Regia del Master</b>
            ${state}
          </div>
          <div class="qs-mbox-pts">
            <label class="qs-label" for="masterPtEdit-${rid}">Punti da accreditare</label>
            <input type="number" id="masterPtEdit-${rid}" class="qs-input" inputmode="numeric" value="${Number(r.punti) || 0}">
          </div>
          <div class="qs-mbox-actions">
            <button type="button" class="qs-btn qs-btn--yes" onclick="app.approveReport('${rid}')">${this.qsIcon('check-fat', 'fill')}<span>${r.stato === 'approvata' ? 'Riconvalida' : 'Approva'}</span></button>
            <button type="button" class="qs-btn qs-btn--no" onclick="app.rejectReport('${rid}')">${this.qsIcon('x', 'bold')}<span>Rifiuta</span></button>
          </div>
          ${who ? `<p class="qs-mbox-note">Approvando, i punti vanno a tutte le squadre confermate con ${this.escapeHtml(who)}.</p>` : ''}
        </section>`;
    },

    // ---------- Commenti ----------

    qsComments(r) {
      const rid = this.jsId(r.id);
      const list = this.normalizeComments(r.commenti);
      const all = this._qsCommentsOpen.has(rid);
      const shown = all ? list : list.slice(-QS_COMMENTS_SHOWN);
      const me = this.currentUser ? this.currentUser.username : '';
      const toggle = list.length > QS_COMMENTS_SHOWN
        ? `<button type="button" class="qs-textlink qs-comments-more" aria-expanded="${all}" onclick="app.qsToggleComments('${rid}')">${all ? 'mostra solo gli ultimi 5' : `mostra tutti (${list.length})`}</button>`
        : '';
      const items = shown.map(c => `
        <li class="qs-comment${c.autore === me ? ' is-mine' : ''}">
          <span class="qs-sticker qs-sticker--sm qs-comment-face" aria-hidden="true">${this.getUserAvatarHtml(c.autore, '100%', '15px')}</span>
          <div class="qs-comment-body">
            <div class="qs-comment-head"><b>${this.escapeHtml(c.autore || '?')}</b>${c.data ? `<span>${this.escapeHtml(this.qsFriendlyDate(c.data))}</span>` : ''}</div>
            <p class="qs-comment-text">${this.escapeHtml(c.testo)}</p>
          </div>
        </li>`).join('');
      return `
        <section class="qs-comments" aria-labelledby="qsCommentsTitle-${rid}">
          <h4 class="qs-comments-title" id="qsCommentsTitle-${rid}">${this.qsIcon('chat-circle-dots', 'fill')}Commenti <span class="qs-comments-n">${list.length}</span></h4>
          ${toggle}
          ${list.length ? `<ul class="qs-comment-list" role="list">${items}</ul>` : `<p class="qs-comments-empty">Ancora silenzio in sala. Rompi il ghiaccio, o proponi un punteggio diverso.</p>`}
          <form class="qs-comment-form" onsubmit="event.preventDefault(); app.addComment('${rid}')">
            <label class="qs-visually-hidden" for="commentInput-${rid}">Scrivi un commento</label>
            <input type="text" id="commentInput-${rid}" class="qs-input" placeholder="Di' la tua…" maxlength="200" autocomplete="off" enterkeyhint="send">
            <button type="submit" class="qs-icon-btn qs-comment-send" aria-label="Invia il commento">${this.qsIcon('paper-plane-tilt', 'fill')}</button>
          </form>
        </section>`;
    },

    // ---------- Vista "tutte" ----------

    qsBachecaList(all, deck) {
      const toVote = new Set(deck.map(r => String(r.id)));
      const pending = all.filter(r => r.stato === 'in_attesa');
      const decided = all.filter(r => r.stato !== 'in_attesa');
      const group = (title, list) => list.length ? `
        <h3 class="qs-blist-h">${title} <span>${list.length}</span></h3>
        <ul class="qs-blist" role="list">${list.map(r => this.qsReportRow(r, toVote.has(String(r.id)))).join('')}</ul>` : '';
      return `<div class="qs-bacheca-list">${group('In attesa del Master', pending)}${group('Già decise', decided)}</div>`;
    },

    qsReportRow(r, toVote) {
      const rid = this.jsId(r.id);
      const foto = this.safeImageUrl(r.foto);
      const pts = Number(r.punti) || 0;
      const { yes, no } = QSLogic.voteTally(r.voters);
      const me = this.currentUser ? this.currentUser.username : '';
      const mine = (me && r.voters && r.voters[me]) || 0;
      let chip;
      if (r.stato === 'approvata') chip = `<span class="qs-chip qs-chip--ok">Approvata</span>`;
      else if (r.stato === 'rifiutata') chip = `<span class="qs-chip qs-chip--no">Rifiutata</span>`;
      else if (toVote) chip = `<span class="qs-chip qs-chip--yellow">Da votare</span>`;
      else chip = `<span class="qs-chip">${mine === 1 ? 'Hai detto sì' : mine === -1 ? 'Hai detto no' : 'In attesa'}</span>`;
      const points = r.stato === 'rifiutata'
        ? `<span class="qs-points qs-zero qs-points--void"><s>${QSLogic.formatPoints(pts)}</s><span class="qs-visually-hidden"> nessun punto</span></span>`
        : this.qsPoints(pts);
      const thumb = foto
        ? `<span class="qs-brow-thumb"><img src="${this.escapeHtml(foto)}" alt="" loading="lazy"></span>`
        : `<span class="qs-brow-thumb qs-brow-thumb--dots">${this.qsIcon(this.qsCategoryIcon(r.categoria), 'fill')}</span>`;
      return `
        <li>
          <button type="button" class="qs-brow qs-brow--${r.stato === 'approvata' ? 'ok' : r.stato === 'rifiutata' ? 'no' : 'wait'}" onclick="app.qsBachecaOpen('${rid}')">
            ${thumb}
            <span class="qs-brow-text">
              <b>${this.escapeHtml(r.titolo)}</b>
              <span class="qs-brow-meta">${this.escapeHtml(r.autore || '?')}${r.data ? ` · ${this.escapeHtml(this.qsFriendlyDate(r.data))}` : ''}</span>
              <span class="qs-brow-tags">${chip}${r.modificataAt ? `<span class="qs-chip qs-chip--edited">Modificata</span>` : ''}<span class="qs-brow-votes">${yes} sì · ${no} no</span></span>
            </span>
            ${points}
          </button>
        </li>`;
    },

    // ---------- Form "Segnala": personaggi come adesivi ----------
    // Stesso contenitore, stesso campo nascosto e stessa toggleReportChar del Default

    renderReportCharPicker() {
      const container = document.getElementById('reportCharPickerMulti');
      const hiddenInput = document.getElementById('reportSelectedCharsHidden');
      if (!container) return;
      if (!Array.isArray(this._selectedReportCharIds)) this._selectedReportCharIds = [];

      container.innerHTML = [...DOCENTI, ...COLLEGHI].map(c => {
        const on = this._selectedReportCharIds.includes(c.id);
        return `<button type="button" class="qs-chip qs-chip--pick${on ? ' is-on' : ''}" aria-pressed="${on}" onclick="app.toggleReportChar('${this.jsId(c.id)}')">`
          + `${this.qsSticker(c.avatar, 'sm')}<span>${this.escapeHtml(c.nome)}</span></button>`;
      }).join('');

      if (hiddenInput) hiddenInput.value = this._selectedReportCharIds.join(',');
    },

    // ---------- Aiuti ----------

    qsCategoryIcon(cat) {
      const c = String(cat || '');
      const has = (list, name) => toList(list).some(e => e && e.nome === name);
      const cat0 = typeof EVENTI_CATALOGO !== 'undefined' ? EVENTI_CATALOGO : {};
      if (has(cat0.attivita, c) || /attivit|lezion/i.test(c)) return 'book-open-text';
      if (has(cat0.campus, c) || /campus/i.test(c)) return 'buildings';
      if (/docente/i.test(c) || DOCENTI.some(d => has(d.specificEvents, c))) return 'chalkboard-teacher';
      if (/secret/i.test(c)) return 'detective';
      if (/straordinari/i.test(c)) return 'lightning';
      return 'sparkle';
    },

    // "oggi, 08:45" · "ieri, 10:00" · "11 nov, 10:00" · altrimenti il testo originale
    qsFriendlyDate(s) {
      const t = this.qsParseItDate(s);
      if (!t) return String(s || '');
      const d = new Date(t);
      const key = this.qsTodayKey(d);
      const now = new Date();
      const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      const hm = /\d{1,2}:\d{2}/.test(String(s)) ? `, ${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
      if (key === this.qsTodayKey(now)) return `oggi${hm}`;
      if (key === this.qsTodayKey(yesterday)) return `ieri${hm}`;
      const year = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : '';
      return `${d.getDate()} ${QS_SHORT_MONTHS[d.getMonth()]}${year}${hm}`;
    }
  });
})();
