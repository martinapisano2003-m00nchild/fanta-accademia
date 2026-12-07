/* Quiz Show: Squadra (montepremi, cinque posti, mercato a figurine), Classifica (podio e concorrenti)
   e dettaglio allenatore. Solo disegno: regole, scritture e conferma sono quelle ereditate da FantaApp
   (calculateCFA, addDocente, removeDocente, setCollega, removeCollega, confirmSquad). */
(function () {

  // Numero con i punti delle migliaia (es. 1.240, −20)
  const qsNum = QuizShowApp.num;

  // Raggruppa i personaggi (già in ordine di prezzo in data.js) per fascia consecutiva
  function byTier(list) {
    const groups = [];
    list.forEach(c => {
      const last = groups[groups.length - 1];
      if (last && last.fascia === c.fascia) last.items.push(c);
      else groups.push({ fascia: c.fascia, items: [c] });
    });
    return groups;
  }

  const findDoc = id => DOCENTI.find(d => d.id === id) || null;
  const findCol = id => COLLEGHI.find(c => c.id === id) || null;

  Object.assign(QuizShowApp.prototype, {

    // ---------- Infrastruttura ----------

    // Contenitore della schermata sotto il titolo statico della sezione
    qsScreenRoot(secId, cls) {
      const sec = document.getElementById(secId);
      if (!sec) return null;
      let root = sec.querySelector(`.${cls}`);
      if (!root) {
        root = document.createElement('div');
        root.className = cls;
        sec.appendChild(root);
      }
      return root;
    },

    // Fuoco da conservare tra un ridisegno e l'altro, così chi usa la tastiera non lo perde:
    // il bottone con lo stesso data-qs-key oppure, se è sparito (es. la × di un posto), lo stesso posto
    qsFocusMark(root) {
      const a = document.activeElement;
      if (!a || a === document.body || !root.contains(a) || !a.dataset) return null;
      return { key: a.dataset.qsKey || null, slot: a.dataset.qsSlot || null };
    },

    qsFocusRestore(root, mark) {
      if (!mark) return;
      let el = mark.key ? root.querySelector(`[data-qs-key="${CSS.escape(mark.key)}"]`) : null;
      if (!el && mark.slot !== null) el = root.querySelector(`.qs-post-main[data-qs-slot="${CSS.escape(mark.slot)}"]`);
      if (el) el.focus({ preventScroll: true });
    },

    qsPaint(root, html) {
      const mark = this.qsFocusMark(root);
      root.innerHTML = html;
      this.qsFocusRestore(root, mark);
    },

    // ---------- Squadra ----------

    renderBuilder() {
      const root = this.qsScreenRoot('tab-squadra', 'qs-builder');
      if (!root) return;
      if (!this.currentUser) {
        root.innerHTML = this.qsBachecaGate('sign-in', 'Chi sei, concorrente?', 'Entra con il tuo nome per comporre la squadra.',
          `<button type="button" class="qs-btn qs-btn--primary" onclick="app.openModal('loginModal')">${this.qsIcon('sign-in')}<span>Accedi</span></button>`);
        return;
      }
      // Il fuoco si ripristina dopo entrambi i mercati: le figurine nascono dentro renderDocentiMarket/renderColleghiMarket
      const mark = this.qsFocusMark(root);
      if (this.isUserTeamConfirmed()) {
        root.innerHTML = this.qsSealedSquad();
      } else {
        root.innerHTML = this.qsDraftSquad();
        this.renderDocentiMarket();
        this.renderColleghiMarket();
      }
      this.qsFocusRestore(root, mark);
      this._qsPopId = null;
    },

    qsDraftSquad() {
      const { spent, remaining } = this.calculateCFA();
      const budget = spent + remaining;
      const docs = this.selectedDocenti.map(findDoc).filter(Boolean);
      const col = this.selectedCollega ? findCol(this.selectedCollega) : null;
      const over = remaining < 0;
      const complete = this.selectedDocenti.length === 4 && this.selectedCollega !== null;

      // Montepremi: la barra mostra quanto si è mangiato ogni acquisto
      const scale = Math.max(budget, spent) || 1;
      const seg = (c, isCol) => {
        const w = (c.costoCFA / scale) * 100;
        if (!w) return '';
        const pop = this._qsPopId === c.id ? ' qs-mp-seg--new' : '';
        return `<span class="qs-mp-seg${isCol ? ' qs-mp-seg--col' : ''}${pop}" style="width:${w.toFixed(3)}%">${c.costoCFA >= 10 ? this.escapeHtml(c.avatar) : ''}</span>`;
      };
      const stage = `
        <section class="qs-stage qs-mp${over ? ' qs-mp--over' : ''}" aria-label="Montepremi">
          <span class="qs-badge-sticker qs-badge-sticker--yellow">${this.qsIcon('storefront', 'fill')} Mercato aperto</span>
          <small class="qs-stage-kicker">Montepremi</small>
          <div class="qs-stage-big qs-mp-big">${qsNum(remaining)}<span class="qs-mp-unit">CFA</span></div>
          <p class="qs-mp-sub">${over ? `Budget sforato di ${-remaining} CFA` : `in cassa · spesi ${spent} su ${budget}`}</p>
          <div class="qs-mp-bar" role="img" aria-label="Spesi ${spent} CFA su ${budget}">
            ${docs.map(d => seg(d, false)).join('')}${col ? seg(col, true) : ''}
          </div>
        </section>`;

      // I cinque posti: 4 docenti + 1 collega
      const filled = (c, isCol, slot) => {
        const nome = this.escapeHtml(c.nome);
        const remove = isCol ? 'app.removeCollega()' : 'app.removeDocente(this.dataset.id)';
        return `
          <li class="qs-post is-filled${isCol ? ' qs-post--col' : ''}${this._qsPopId === c.id ? ' qs-pop' : ''}">
            <button type="button" class="qs-post-main" data-id="${this.escapeHtml(c.id)}" data-qs-slot="${slot}" data-qs-key="post-${this.escapeHtml(c.id)}" onclick="app.openCharacterCard(this.dataset.id)" aria-label="Scheda di ${nome}${isCol ? ' (collega)' : ''}">${this.escapeHtml(c.avatar)}</button>
            <span class="qs-post-name">${nome}</span>
            <span class="qs-post-cost">${c.costoCFA} CFA</span>
            <button type="button" class="qs-post-x" data-id="${this.escapeHtml(c.id)}" data-qs-key="x-${this.escapeHtml(c.id)}" data-qs-slot="${slot}" onclick="${remove}" aria-label="Togli ${nome} dalla squadra">${this.qsIcon('x')}</button>
          </li>`;
      };
      const empty = (label, kind, aria, slot) => `
        <li class="qs-post${kind === 'colleghi' ? ' qs-post--col' : ''}">
          <button type="button" class="qs-post-main qs-post-empty" data-qs-slot="${slot}" data-qs-key="slot-${slot}" onclick="app.qsScrollToMarket('${kind}')" aria-label="${aria}">${this.qsIcon('plus')}</button>
          <span class="qs-post-name">${label}</span>
          <span class="qs-post-cost">libero</span>
        </li>`;
      const posts = [];
      for (let i = 0; i < 4; i++) {
        posts.push(docs[i] ? filled(docs[i], false, i) : empty(`Docente ${i + 1}`, 'docenti', `Posto docente ${i + 1} libero: scegli dal mercato`, i));
      }
      posts.push(col ? filled(col, true, 4) : empty('Collega', 'colleghi', 'Posto collega libero: scegli dal mercato', 4));

      const postsCard = `
        <section class="qs-card qs-posts" aria-labelledby="qsPostsTitle">
          <div class="qs-posts-head">
            <h3 id="qsPostsTitle">I cinque posti</h3>
            <span class="qs-chip">${docs.length}/4 docenti · ${col ? 1 : 0}/1 collega</span>
          </div>
          <ol class="qs-posts-list" role="list">${posts.join('')}</ol>
        </section>`;

      // Cosa manca, detto in chiaro sopra il bottone di conferma
      const missDoc = 4 - this.selectedDocenti.length;
      let status;
      if (over) status = `Budget sforato di ${-remaining} CFA`;
      else if (missDoc > 0 && !col) status = `${missDoc === 1 ? 'Manca 1 docente' : `Mancano ${missDoc} docenti`} e il collega`;
      else if (missDoc > 0) status = missDoc === 1 ? 'Manca 1 docente' : `Mancano ${missDoc} docenti`;
      else if (!col) status = 'Manca il collega';
      else status = 'Tutto pronto: si va in onda';
      const ready = complete && !over;

      const market = (kind, title, n, max) => `
        <section class="qs-market" id="qsMarket-${kind}" aria-labelledby="qsMarketTitle-${kind}">
          <div class="qs-home-h">
            <h3 id="qsMarketTitle-${kind}">${title}</h3>
            <span class="qs-chip${n >= max ? ' qs-chip--yellow' : ''}">${n}/${max} in squadra</span>
          </div>
          <div id="qsMarketList-${kind}"></div>
        </section>`;

      const dock = `
        <div class="qs-dock${ready ? ' is-ready' : ''}${ready && this._qsPopId ? ' qs-dock--pop' : ''}">
          <div class="qs-dock-status">
            <b>${qsNum(remaining)} CFA</b>
            <span>${status}</span>
          </div>
          <button type="button" class="qs-btn qs-btn--primary qs-dock-btn" data-qs-key="confirm" onclick="app.confirmSquad()"${ready ? '' : ' disabled'}>${this.qsIcon('lock-simple', 'fill')}<span>Conferma e blocca</span></button>
        </div>`;

      return `<div class="qs-squadra">${stage}${postsCard}
        ${market('docenti', 'Mercato docenti', docs.length, 4)}
        ${market('colleghi', 'Mercato colleghi', col ? 1 : 0, 1)}
        ${dock}</div>`;
    },

    qsScrollToMarket(kind) {
      const el = document.getElementById(`qsMarket-${kind}`);
      if (!el) return;
      const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      const first = el.querySelector('.qs-mk-main');
      if (first) first.focus({ preventScroll: true });
    },

    // Una figurina del mercato: tocco per prendere o lasciare, "i" per la scheda
    qsMarketCard(c, opts) {
      const nome = this.escapeHtml(c.nome);
      const id = this.escapeHtml(c.id);
      const cls = ['qs-mk-card'];
      if (opts.col) cls.push('qs-mk-card--col');
      if (opts.picked) cls.push('is-picked');
      if (opts.blocked) cls.push('is-blocked');
      if (opts.self) cls.push('is-self');
      const state = opts.picked
        ? `<span class="qs-mk-state qs-mk-state--in">${this.qsIcon('check', 'bold')}In squadra</span>`
        : opts.state ? `<span class="qs-mk-state">${opts.state}</span>` : '';
      return `
        <li class="${cls.join(' ')}">
          <button type="button" class="qs-mk-main${opts.picked && this._qsPopId === c.id ? ' qs-pop' : ''}" data-id="${id}" data-qs-key="mk-${id}" onclick="${opts.action}(this.dataset.id)" aria-pressed="${opts.picked ? 'true' : 'false'}">
            ${this.qsSticker(c.avatar)}
            <span class="qs-mk-name">${nome}</span>
            <span class="qs-mk-foot"><span class="qs-mk-cost">${c.costoCFA} CFA</span>${state}</span>
          </button>
          <button type="button" class="qs-mk-info" data-id="${id}" onclick="app.openCharacterCard(this.dataset.id)" aria-label="Scheda di ${nome}">${this.qsIcon('info')}</button>
        </li>`;
    },

    qsMarketGroups(list, cardOf) {
      return byTier(list).map(g => {
        const costs = [...new Set(g.items.map(c => c.costoCFA))];
        const price = costs.length === 1 ? `${costs[0]} CFA` : `${Math.min(...costs)}–${Math.max(...costs)} CFA`;
        return `
          <div class="qs-mk-group">
            <h4 class="qs-mk-tier"><span>${this.escapeHtml(g.fascia)}</span><span class="qs-mk-tier-cost">${price}</span></h4>
            <ul class="qs-mk-grid" role="list">${g.items.map(cardOf).join('')}</ul>
          </div>`;
      }).join('');
    },

    renderDocentiMarket() {
      const box = document.getElementById('qsMarketList-docenti');
      if (!box) return;
      const { remaining } = this.calculateCFA();
      const full = this.selectedDocenti.length >= 4;
      box.innerHTML = this.qsMarketGroups(DOCENTI, d => {
        const picked = this.selectedDocenti.includes(d.id);
        let state = '';
        if (!picked && full) state = 'Squadra piena';
        else if (!picked && d.costoCFA > remaining) state = 'Troppo caro';
        return this.qsMarketCard(d, { picked, blocked: !!state, state, action: 'app.qsPickDocente' });
      });
    },

    renderColleghiMarket() {
      const box = document.getElementById('qsMarketList-colleghi');
      if (!box) return;
      const { remaining } = this.calculateCFA();
      const current = this.selectedCollega ? findCol(this.selectedCollega) : null;
      const freed = remaining + (current ? current.costoCFA : 0);
      const me = (this.currentUser && this.currentUser.username || '').toLowerCase();
      box.innerHTML = this.qsMarketGroups(COLLEGHI, c => {
        const picked = this.selectedCollega === c.id;
        const self = c.nome.toLowerCase() === me;
        let state = '';
        if (self) state = 'Sei tu';
        else if (!picked && c.costoCFA > freed) state = 'Troppo caro';
        return this.qsMarketCard(c, { col: true, picked, self, blocked: !!state, state, action: 'app.qsPickCollega' });
      });
    },

    // Prendi o lascia un docente. Oltre il budget si ferma qui con un avviso; il resto lo decidono i metodi ereditati.
    qsPickDocente(id) {
      if (this.isUserTeamConfirmed()) return;
      if (this.selectedDocenti.includes(id)) {
        this.removeDocente(id);
        return;
      }
      const d = findDoc(id);
      if (!d) return;
      if (this.selectedDocenti.length < 4) {
        const { remaining } = this.calculateCFA();
        if (d.costoCFA > remaining) {
          this.qsBudgetToast(d, remaining);
          return;
        }
      }
      this._qsPopId = id;
      this.addDocente(id); // con 4 docenti già presi è lui a dire "al massimo 4"
      this._qsPopId = null;
    },

    qsPickCollega(id) {
      if (this.isUserTeamConfirmed()) return;
      if (this.selectedCollega === id) {
        this.removeCollega();
        return;
      }
      const c = findCol(id);
      if (!c) return;
      const me = (this.currentUser && this.currentUser.username || '').toLowerCase();
      if (c.nome.toLowerCase() !== me) {
        const { remaining } = this.calculateCFA();
        const current = this.selectedCollega ? findCol(this.selectedCollega) : null;
        const freed = remaining + (current ? current.costoCFA : 0);
        if (c.costoCFA > freed) {
          this.qsBudgetToast(c, freed);
          return;
        }
      }
      this._qsPopId = id;
      this.setCollega(id); // te stesso come collega: lo blocca lui con l'avviso della regola
      this._qsPopId = null;
    },

    qsBudgetToast(c, left) {
      this.playSound('glitch');
      this.showToast(`Budget sforato! <b>${this.escapeHtml(c.nome)}</b> costa ${c.costoCFA} CFA e in cassa ne restano ${Math.max(0, left)}.`, 'danger');
    },

    // Squadra confermata: sola lettura, come nel Default
    qsSealedSquad() {
      const user = this.currentUser;
      const team = this.normalizeTeam((this.getData('fanta_teams') || {})[user.username]);
      const docs = team.docenti.map(findDoc).filter(Boolean);
      const col = team.collega ? findCol(team.collega) : null;
      const all = [...docs.map(c => ({ c, col: false })), ...(col ? [{ c: col, col: true }] : [])];
      const spent = Number(team.cfaSpesi) || all.reduce((acc, x) => acc + x.c.costoCFA, 0);
      const me = this.getStandings().find(r => r.username === user.username);

      const stickers = all.map(x => `
        <li${x.col ? ' class="qs-sealed-col"' : ''}>
          ${this.qsSticker(x.c.avatar)}
          <span>${this.escapeHtml(x.c.nome)}</span>
        </li>`).join('');

      const rows = all.map(x => `
        <li><button type="button" class="qs-list-row" data-id="${this.escapeHtml(x.c.id)}" onclick="app.openCharacterCard(this.dataset.id)">
          ${this.qsSticker(x.c.avatar)}
          <span class="qs-row-label">${this.escapeHtml(x.c.nome)}<small>${x.col ? 'Collega' : 'Docente'} · ${this.escapeHtml(x.c.fascia)}</small></span>
          <span class="qs-chip${x.col ? ' qs-chip--yellow' : ''}">${x.c.costoCFA} CFA</span>
        </button></li>`).join('');

      return `
        <div class="qs-squadra">
          <section class="qs-stage qs-sealed" aria-label="Squadra sigillata">
            <span class="qs-badge-sticker">${this.qsIcon('lock-simple', 'fill')} Sigillata</span>
            <small class="qs-stage-kicker">La tua squadra</small>
            <ul class="qs-sealed-row" role="list">${stickers}</ul>
            <div class="qs-sealed-stats">
              <div><b>${spent}</b><span>CFA spesi</span></div>
              <div><b>${me ? qsNum(me.points) : 0}</b><span>punti</span></div>
              <div><b>${me ? `${me.rank}°` : '–'}</b><span>posto</span></div>
            </div>
          </section>
          <p class="qs-sealed-note">${this.qsIcon('lock-simple', 'fill')}<span>Bloccata fino a fine stagione: solo il Master può riaprirla.</span></p>
          <ul class="qs-sealed-list" role="list">${rows}</ul>
          <button type="button" class="qs-btn qs-btn--primary qs-btn--block qs-sealed-go" onclick="app.switchTab('classifica')">${this.qsIcon('trophy')}<span>Vai alla classifica</span></button>
        </div>`;
    },

    // ---------- Classifica ----------

    renderLeaderboard() {
      const root = this.qsScreenRoot('tab-classifica', 'qs-board');
      if (!root) return;
      const user = this.currentUser;
      if (!user) {
        root.innerHTML = this.qsBachecaGate('sign-in', 'Chi sei, concorrente?', 'Entra con il tuo nome per vedere la classifica.',
          `<button type="button" class="qs-btn qs-btn--primary" onclick="app.openModal('loginModal')">${this.qsIcon('sign-in')}<span>Accedi</span></button>`);
        return;
      }
      const isMaster = user.role === 'master';
      if (!isMaster && !this.isUserTeamConfirmed()) {
        root.innerHTML = this.qsBachecaGate('lock-simple', 'Classifica chiusa', 'Prima conferma la squadra: poi si accendono le luci sul podio.',
          `<button type="button" class="qs-btn qs-btn--primary" onclick="app.switchTab('squadra')">${this.qsIcon('soccer-ball')}<span>Conferma la squadra</span></button>`);
        return;
      }

      const rows = this.getStandings();
      const me = isMaster ? null : rows.find(r => r.username === user.username) || null;
      this.qsPaint(root, this.qsPodium(rows, me) + this.qsBoardList(rows, me));
    },

    qsPodium(rows, me) {
      const top = rows.slice(0, 3);
      if (!top.length) return '';
      let badge = '';
      if (me && me.rank <= 3) badge = `<span class="qs-badge-sticker qs-wiggle">Sei sul podio!</span>`;
      else if (me) badge = `<span class="qs-badge-sticker qs-badge-sticker--yellow">Tu sei ${me.rank}°</span>`;

      const pod = r => {
        const mine = me && r.username === me.username;
        const name = this.escapeHtml(r.username);
        return `
          <li class="qs-pod qs-pod--${r.rank}${mine ? ' is-me' : ''}">
            <button type="button" class="qs-pod-btn" data-coach="${name}" data-qs-key="pod-${name}" onclick="app.inspectCoach(this.dataset.coach)" aria-label="${r.rank}° posto: ${name}${mine ? ' (tu)' : ''}, ${qsNum(r.points)} punti. Apri il dettaglio">
              ${r.rank === 1 ? `<span class="qs-pod-crown" aria-hidden="true">${this.qsIcon('crown-simple', 'fill')}</span>` : ''}
              <span class="qs-sticker qs-pod-face" aria-hidden="true">${this.qsAvatarFace(r.username)}</span>
              <span class="qs-pod-name" aria-hidden="true">${name}</span>
              <span class="qs-pod-pts" aria-hidden="true">${qsNum(r.points)}<small> pt</small></span>
              <span class="qs-pod-block" aria-hidden="true">${r.rank}</span>
            </button>
          </li>`;
      };
      return `
        <section class="qs-stage qs-podium-stage" aria-label="Il podio">
          ${badge}
          <small class="qs-stage-kicker">Il podio</small>
          <ol class="qs-podium" role="list">${top.map(pod).join('')}</ol>
        </section>`;
    },

    qsBoardList(rows, me) {
      const squadStrip = r => {
        const t = r.team && r.confirmed ? this.normalizeTeam(r.team) : null;
        if (!t) return `<span class="qs-board-squad qs-board-squad--none">${r.role === 'master' ? 'Conduce lo show' : 'Squadra da confermare'}</span>`;
        const docs = t.docenti.map(findDoc).filter(Boolean).map(d => this.escapeHtml(d.avatar)).join('');
        const col = t.collega ? findCol(t.collega) : null;
        return `<span class="qs-board-squad" aria-hidden="true">${docs}${col ? `<i class="qs-board-plus">+</i>${this.escapeHtml(col.avatar)}` : ''}</span>`;
      };
      const row = r => {
        const mine = me && r.username === me.username;
        const name = this.escapeHtml(r.username);
        return `
          <li><button type="button" class="qs-board-row${mine ? ' is-me' : ''}" data-coach="${name}" data-qs-key="row-${name}" onclick="app.inspectCoach(this.dataset.coach)"${mine ? ' aria-current="true"' : ''}>
            <span class="qs-board-rank${r.rank <= 3 ? ` qs-board-rank--${r.rank}` : ''}"><span class="qs-visually-hidden">Posizione </span>${r.rank}</span>
            <span class="qs-sticker qs-sticker--sm" aria-hidden="true">${this.qsAvatarFace(r.username)}</span>
            <span class="qs-board-who">
              <span class="qs-board-name"><span>${name}</span>${mine ? '<small>(tu)</small>' : ''}${r.role === 'master' ? `<span class="qs-chip qs-chip--yellow">${this.qsIcon('crown', 'fill')}Master</span>` : ''}</span>
              ${squadStrip(r)}
            </span>
            ${this.qsPoints(r.points)}
            <i class="ph-bold ph-caret-right qs-board-go" aria-hidden="true"></i>
          </button></li>`;
      };
      return `
        <section class="qs-board-all" aria-labelledby="qsBoardTitle">
          <div class="qs-home-h"><h3 id="qsBoardTitle">Tutti i concorrenti</h3><span class="qs-chip">${rows.length}</span></div>
          <ol class="qs-board-list" role="list">${rows.map(row).join('')}</ol>
        </section>`;
    },

    // ---------- Dettaglio allenatore ----------

    inspectCoach(username) {
      const users = this.getData('fanta_users') || INITIAL_USERS;
      const user = users.find(u => u.username === username);
      const body = document.getElementById('coachDetailsModalBody');
      if (!user || !body) return;

      const raw = (this.getData('fanta_teams') || {})[username];
      const team = raw ? this.normalizeTeam(raw) : null;
      const confirmed = !!(team && team.confirmed);
      const standing = this.getStandings().find(r => r.username === username);
      const total = standing ? standing.points : 0;
      const mine = this.currentUser && this.currentUser.username === username;

      const docs = confirmed ? team.docenti.map(findDoc).filter(Boolean) : [];
      const col = confirmed && team.collega ? findCol(team.collega) : null;
      const cell = (c, isCol) => `
        <li><div class="qs-squad-pl${isCol ? ' qs-squad-pl--col' : ''}">
          ${this.qsSticker(c.avatar)}
          <span class="qs-squad-name">${this.escapeHtml(c.nome)}</span>
        </div></li>`;
      const squad = docs.length || col
        ? `<ul class="qs-squad" role="list" aria-label="Squadra di ${this.escapeHtml(user.username)}">
            ${docs.map(c => cell(c, false)).join('')}${col ? cell(col, true) : ''}
          </ul>`
        : `<p class="qs-home-empty">${user.role === 'master' ? 'Il Master conduce lo show: niente squadra in gara.' : 'Squadra non ancora confermata.'}</p>`;
      const spent = confirmed ? (Number(team.cfaSpesi) || 0) : 0;

      // Storico: i più recenti in alto (le voci vengono aggiunte in coda)
      const hist = team ? team.puntiStorico.filter(h => h && typeof h === 'object').slice().reverse() : [];
      const history = hist.length
        ? `<ul class="qs-char-events" role="list">${hist.map(h => `
            <li class="qs-char-event">
              <div><b>${this.escapeHtml(QSLogic.stripLeadingEmoji(h.motivo || 'Punti'))}</b>${h.data ? `<span>${this.escapeHtml(h.data)}</span>` : ''}</div>
              ${this.qsPoints(h.pt)}
            </li>`).join('')}</ul>`
        : `<p class="qs-home-empty">Nessun punto ancora: lo show è appena cominciato.</p>`;

      const chips = [];
      if (standing) chips.push(`<span class="qs-chip qs-chip--yellow">${standing.rank}° posto</span>`);
      if (user.role === 'master') chips.push(`<span class="qs-chip">${this.qsIcon('crown', 'fill')}Master</span>`);
      if (mine) chips.push(`<span class="qs-chip">Sei tu</span>`);

      body.innerHTML = `
        <div class="qs-coach">
          <div class="qs-coach-head">
            <span class="qs-sticker qs-sticker--xl" aria-hidden="true">${this.qsAvatarFace(user.username)}</span>
            <div class="qs-coach-who">
              <h2 class="qs-modal-title">${this.escapeHtml(user.username)}</h2>
              <div class="qs-char-chips">${chips.join('')}</div>
            </div>
          </div>
          ${user.bio ? `<p class="qs-coach-bio">${this.escapeHtml(user.bio)}</p>` : ''}
          <section class="qs-stage qs-coach-stage" aria-label="Totale">
            <small class="qs-stage-kicker">Totale</small>
            <div class="qs-stage-big">${qsNum(total)}</div>
            <div class="qs-coach-stage-sub">punti</div>
          </section>
          <h3 class="qs-char-h qs-coach-h"><span>Squadra</span>${confirmed ? `<span class="qs-chip">${spent} CFA</span>` : ''}</h3>
          ${squad}
          <h3 class="qs-char-h">Storico punti</h3>
          ${history}
        </div>`;
      this.openModal('coachDetailsModal');
      const close = document.querySelector('#coachDetailsModal .qs-modal-close');
      if (close) close.focus({ preventScroll: true });
    }
  });
})();
