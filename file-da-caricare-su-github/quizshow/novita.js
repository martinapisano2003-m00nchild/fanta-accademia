/* Quiz Show: avviso "NUOVA PUNTATA!" con le novità dell'ultimo aggiornamento.
   - Appare quando un allenatore rientra nel Fanta (una volta per apertura dell'app).
   - La X, il tasto Esc e "Ho capito, si gioca!" lo chiudono.
   - Con "Non mostrare più" spuntato non torna più: la scelta va nel profilo su Firebase
     (fanta_profiles/<nome>/novitaViste/<id>), così non ricompare neanche su un altro telefono.
   - Senza spunta torna al rientro successivo, al massimo NOVITA.maxShows volte per dispositivo.
   Per un nuovo avviso in futuro: cambiare id, data, testi e righe qui sotto. */
(function () {
  const NOVITA = {
    id: '2026-12-15',
    until: '2027-01-10',            // dopo questa data l'avviso non appare più a nessuno
    maxShows: 3,
    kicker: "Aggiornamento di fine dicembre",
    intro: "Il gioco e i punti restano uguali, e tanti piccoli errori sono sistemati. Ecco cosa trovi di nuovo:",
    items: [
      ['Home nuova', "In alto la tua posizione; le novità dall'ultima visita scorrono da sole."],
      ['Segnala in tre passi', "Cosa è successo, chi c'era, la prova. Il tasto Avanti è sempre in basso."],
      ['Reazioni e "Io c\'ero"', "Sotto ogni segnalazione: tocca 😂 🔥 😱 👏 o \"Io c'ero\" se eri presente. Non sono commenti e non mandano notifiche; ritocca per toglierle."],
      ['Bacheca più ordinata', 'Voti senza scorrere, commenti come in una chat e le segnalazioni già decise si sfogliano trascinando di lato.'],
      ['Salita sul podio', "Se entri tra i primi tre, in Classifica vedi la tua scalata fino al podio. Si spegne dalle Impostazioni."],
      ['Evento', "Calendario dell'Avvento con le caselle da scartare e, in Home, il conto alla rovescia per Capodanno."],
      ['Impostazioni e accesso', 'Menu più chiaro con posto e punti, tema Notturno che riposa gli occhi. Se sbagli la password te lo dice sotto i campi.']
    ]
  };

  // Icone disegnate qui: si vedono anche se il servizio esterno delle icone non risponde
  const SVG_X = '<svg class="qs-novita-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const SVG_CHECK = '<svg class="qs-novita-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  const SVG_PLAY = '<svg class="qs-novita-play" viewBox="0 0 14 16" aria-hidden="true"><path d="M1 1.5v13a1 1 0 0 0 1.5.9l10.4-6.5a1 1 0 0 0 0-1.8L2.5.6A1 1 0 0 0 1 1.5z"/></svg>';
  const LETTERS = 'ABCDEFGHIJ';

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const keyOff = user => `qs_novita_off_${NOVITA.id}_${user}`;
  const keyCount = user => `qs_novita_count_${NOVITA.id}_${user}`;

  const proto = QuizShowApp.prototype;
  const baseOnFirebaseValue = proto.onFirebaseValue;
  const baseSetActiveUser = proto.setActiveUser;

  Object.assign(proto, {

    // I profili arrivano da Firebase: ora si sa se l'avviso era già stato chiuso per sempre
    onFirebaseValue(key, raw) {
      baseOnFirebaseValue.call(this, key, raw);
      if (key === 'fanta_profiles') {
        this._qsNovitaProfilesReady = true;
        this.qsNovitaCheck();
      }
    },

    // Login dal modulo: stesso controllo, appena chiuso il login
    setActiveUser(username) {
      baseSetActiveUser.call(this, username);
      setTimeout(() => this.qsNovitaCheck(), 600);
    },

    qsNovitaShouldShow(user) {
      if (!user || !this._qsNovitaProfilesReady) return false;
      if (Date.now() > new Date(`${NOVITA.until}T23:59:59`).getTime()) return false;
      if (this._qsNovitaShownFor === user) return false; // una volta per apertura dell'app
      if (store.get(keyOff(user)) === '1') return false;
      const prof = this.getUserProfile(user) || {};
      if (prof.novitaViste && prof.novitaViste[NOVITA.id]) return false;
      return (parseInt(store.get(keyCount(user)), 10) || 0) < NOVITA.maxShows;
    },

    qsNovitaCheck() {
      // Durante la sigla d'apertura si aspetta: l'avviso arriva appena il sipario se ne va
      const op = window.FantaApertura;
      if (op && !op.done) {
        if (!this._qsNovitaWaitsOpening) {
          this._qsNovitaWaitsOpening = true;
          op.whenDone(() => { this._qsNovitaWaitsOpening = false; this.qsNovitaCheck(); });
        }
        return;
      }
      const user = this.currentUser && this.currentUser.username;
      if (!this.qsNovitaShouldShow(user) || document.getElementById('qsNovita')) return;
      this._qsNovitaShownFor = user;
      store.set(keyCount(user), String((parseInt(store.get(keyCount(user)), 10) || 0) + 1));
      this.qsNovitaOpen();
    },

    qsNovitaOpen() {
      this._qsNovitaFocusBack = document.activeElement;
      const rows = NOVITA.items.map(([title, text], i) => `
        <li class="qs-novita-row" style="--qs-i:${i}">
          <span class="qs-novita-letter" aria-hidden="true">${LETTERS[i]}</span>
          <div><b>${this.escapeHtml(title)}</b><span>${this.escapeHtml(text)}</span></div>
        </li>`).join('');

      const el = document.createElement('div');
      el.id = 'qsNovita';
      el.className = 'qs-novita';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-labelledby', 'qsNovitaTitle');
      el.innerHTML = `
        <div class="qs-novita-panel">
          <button type="button" class="qs-novita-x" aria-label="Chiudi l'avviso" data-novita-close>${SVG_X}</button>
          <section class="qs-stage qs-novita-stage">
            <span class="qs-badge-sticker">Novità!</span>
            <small class="qs-stage-kicker">${this.escapeHtml(NOVITA.kicker)}</small>
            <h2 class="qs-novita-big" id="qsNovitaTitle">NUOVA PUNTATA!</h2>
            <p class="qs-novita-intro">${this.escapeHtml(NOVITA.intro)}</p>
          </section>
          <div class="qs-novita-board">
            <p class="qs-novita-board-h">LE NOVITÀ</p>
            <ol class="qs-novita-list" role="list">${rows}</ol>
          </div>
          <div class="qs-novita-foot">
            <label class="qs-novita-check">
              <input type="checkbox" id="qsNovitaNever">
              <span class="qs-novita-box">${SVG_CHECK}</span>
              <span>Non mostrare più</span>
            </label>
            <button type="button" class="qs-btn qs-btn--primary qs-btn--block" data-novita-close>${SVG_PLAY}<span>Ho capito, si gioca!</span></button>
          </div>
        </div>`;

      el.addEventListener('click', e => {
        if (e.target.closest('[data-novita-close]')) this.qsNovitaClose();
      });
      this._qsNovitaKey = e => {
        if (e.key === 'Escape') { e.preventDefault(); this.qsNovitaClose(); }
        else if (e.key === 'Tab') this.qsNovitaTrapFocus(e, el);
      };
      document.addEventListener('keydown', this._qsNovitaKey);
      document.body.appendChild(el);
      document.documentElement.classList.add('qs-novita-open');
      // I messaggi a comparsa già aperti (es. "Accesso effettuato") coprirebbero la X: si chiudono subito
      document.querySelectorAll('.qs-toast').forEach(t => { t.classList.add('is-leaving'); setTimeout(() => t.remove(), 260); });
      const main = el.querySelector('.qs-btn--primary');
      if (main) main.focus({ preventScroll: true });
    },

    // Il tasto Tab resta dentro l'avviso finché è aperto
    qsNovitaTrapFocus(e, el) {
      const items = Array.from(el.querySelectorAll('button, input'));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    },

    qsNovitaClose() {
      const el = document.getElementById('qsNovita');
      if (!el) return;
      const never = el.querySelector('#qsNovitaNever');
      const user = this.currentUser && this.currentUser.username;
      if (never && never.checked && user) {
        store.set(keyOff(user), '1');
        // Nel profilo, così vale su tutti i dispositivi (se la scrittura fallisce resta comunque il ricordo locale)
        this.saveUserProfile({ [`novitaViste/${NOVITA.id}`]: true });
      }
      document.removeEventListener('keydown', this._qsNovitaKey);
      document.documentElement.classList.remove('qs-novita-open');
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 180);
      this.playSound('click');
      const back = this._qsNovitaFocusBack;
      if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
    }
  });
})();
