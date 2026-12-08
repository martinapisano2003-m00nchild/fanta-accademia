// ============================================================
// FANTA-ACCADEMIA 2026 - APPLICATION CONTROLLER & LOGIC
// ============================================================

class FantaApp {
  constructor() {
    this.initStorage();
    this.currentUser = this.getActiveUser();
    this.currentTab = 'home';
    this.soundEnabled = localStorage.getItem('fanta_sound') !== 'false';
    this.audioCtx = null;
    
    // Temporary builder state
    this.selectedDocenti = [];
    this.selectedCollega = null;

    // Report photo upload state (Caricamento foto da galleria / fotocamera)
    this.reportUploadedPhoto = null;

    // PWA & Notifiche Push
    this.deferredPrompt = null;
    this._prevReportsSnapshot = null;
    this._prevNoticesSnapshot = null;
    this._prevTipsSnapshot = null;

    // Master live scoring state
    this.scoringSelectedCharId = 'door-e';

    // Master Halloween Event state (concluso)
    this.halloweenScoringMode = 'single';
    this.halloweenSelectedCollegaId = 'collega-marco';
    this.halloweenMultiSelectedColleghiIds = [];
    this.halloweenThrillerSelectedCoaches = [];

    // Master & UI Advent Calendar state
    this.adventSelectedDay = 1;
    this.adventNoticeOnUnlock = true;
    this.adventActionSelections = {};

    this.initAudio();
    this.initDOM();
    if (this.currentUser) {
      this.applyUserPalette(this.currentUser.username);
    }
    this.render();
    this.checkAndShowNewNotices();

    // Se l'utente non è autenticato e il gatekeeper è sbloccato, chiedi subito il login
    if (this.checkGatekeeper() && !this.currentUser) {
      this.openModal('loginModal');
    }
  }

  // Garantisce la presenza dell'avviso Halloween (solo se l'evento attivo è Halloween)
  ensureHalloweenNotice() {
    if (typeof CURRENT_EVENT !== 'undefined' && CURRENT_EVENT.id !== 'halloween-2026') return;
    if (this._halloweenNoticeChecked || !window.fantaDB) return;
    this._halloweenNoticeChecked = true;
    try {
      const notices = this.getData('fanta_notices') || [];
      if (notices.some(n => n.id === 'notice-halloween-2026')) return;
      const halloweenNotice = (typeof INITIAL_NOTICES !== 'undefined' ? INITIAL_NOTICES : []).find(n => n.id === 'notice-halloween-2026');
      if (!halloweenNotice) return;
      window.fantaDB.ref('fanta_notices').transaction(cur => {
        const list = this.toList(cur);
        if (list.some(n => n && n.id === halloweenNotice.id)) return; // già presente: nessuna modifica
        return [halloweenNotice, ...list];
      }).catch(e => console.warn("Could not ensure halloween notice", e));
    } catch (e) {
      console.warn("Could not ensure halloween notice", e);
    }
  }

  // --- AUDIO SYNTHESIS ---
  initAudio() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    } catch (e) {
      console.warn("AudioContext not supported", e);
    }
  }

  playSound(type) {
    if (!this.soundEnabled || !this.audioCtx) return;
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);

    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === 'coin') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(987.77, now);
      osc.frequency.setValueAtTime(1318.51, now + 0.08);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      osc.frequency.setValueAtTime(1046.50, now + 0.3);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.55);
    } else if (type === 'glitch') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.setValueAtTime(800, now + 0.04);
      osc.frequency.setValueAtTime(150, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  // --- STORAGE & SINCRONIZZAZIONE FIREBASE ---
  // Chiavi sincronizzate su Firebase (condivise tra tutti i dispositivi).
  // Chiavi solo locali: fanta_users, fanta_gatekeeper_unlocked, fanta_active_user, fanta_sound
  //
  // REGOLA FONDAMENTALE: nessuna scrittura parte mai da una copia locale dell'intero nodo.
  // Ogni modifica scrive SOLO il percorso interessato (es. fanta_reports/<id>/commenti/<idCommento>)
  // oppure usa una transaction Firebase (aggiunte a liste, punti in classifica). In questo modo un
  // dispositivo con dati vecchi o non ancora caricati non può più cancellare il lavoro degli altri.
  get FIREBASE_KEYS() {
    return ['fanta_teams', 'fanta_notices', 'fanta_reports', 'fanta_tips', 'fanta_profiles'];
  }

  initStorage() {
    this._cache = {};
    this._listenerActive = {};
    this._reportsMigrationChecked = false;
    this._halloweenNoticeChecked = false;

    // Credenziali utenti solo locali (mai su Firebase)
    try { localStorage.setItem('fanta_users', JSON.stringify(INITIAL_USERS)); } catch (e) {}

    // Pulizia vecchia cache che poteva saturare la memoria del telefono (foto in base64)
    try { localStorage.removeItem('_fb_cache_fanta_reports'); } catch (e) {}

    // Prima autenticazione, poi listener: se le regole del database richiedono auth,
    // un listener avviato prima del login veniva annullato per sempre (dati mai aggiornati).
    this.initFirebaseAuth();
  }

  initFirebaseAuth() {
    if (!window.fantaDB) return;
    if (!window.fantaAuth) {
      this.startFirebaseListeners();
      return;
    }
    // Paracadute: se l'autenticazione non risponde, avvia comunque i listener
    const fallback = setTimeout(() => this.startFirebaseListeners(), 6000);
    window.fantaAuth.onAuthStateChanged(user => {
      if (user) {
        clearTimeout(fallback);
        console.log('[Firebase Auth] Sessione attiva (UID anonimo):', user.uid);
        this.startFirebaseListeners();
      } else {
        window.fantaAuth.signInAnonymously().catch(err => {
          console.warn('[Firebase Auth] Accesso anonimo non riuscito:', err);
          clearTimeout(fallback);
          this.startFirebaseListeners();
        });
      }
    });
  }

  startFirebaseListeners() {
    if (!window.fantaDB) return;
    this.FIREBASE_KEYS.forEach(key => this.attachFirebaseListener(key));
    this.watchConnectionState();
    this.watchServerTime();
  }

  // Scarto tra l'orologio del telefono e quello di Firebase: serve a contare i 30 minuti
  // per modificare una segnalazione anche se l'ora del telefono è sbagliata
  watchServerTime() {
    if (this._serverTimeWatched || !window.fantaDB) return;
    this._serverTimeWatched = true;
    window.fantaDB.ref('.info/serverTimeOffset').on('value', snap => {
      const v = Number(snap && snap.val());
      this._serverTimeOffset = isFinite(v) ? v : 0;
    });
  }

  serverNow() {
    return Date.now() + (this._serverTimeOffset || 0);
  }

  attachFirebaseListener(key) {
    if (this._listenerActive[key]) return;
    this._listenerActive[key] = true;
    window.fantaDB.ref(key).on('value', snap => {
      try {
        this.onFirebaseValue(key, snap.val());
      } catch (e) {
        console.error('[Firebase] Errore elaborazione dati', key, e);
      }
    }, err => {
      // Listener annullato (es. permesso negato prima del login): riprova invece di restare fermi
      console.warn('[Firebase] Listener annullato', key, err);
      this._listenerActive[key] = false;
      setTimeout(() => this.attachFirebaseListener(key), 4000);
    });
  }

  watchConnectionState() {
    if (this._connectionWatched || !window.fantaDB) return;
    this._connectionWatched = true;
    let offlineTimer = null;
    let wasOffline = false;
    window.fantaDB.ref('.info/connected').on('value', snap => {
      if (snap.val() === true) {
        clearTimeout(offlineTimer);
        if (wasOffline) this.showToast("🟢 Connessione ripristinata: dati sincronizzati.", 'success');
        wasOffline = false;
      } else {
        clearTimeout(offlineTimer);
        offlineTimer = setTimeout(() => {
          wasOffline = true;
          this.showToast("📡 Sei offline: le modifiche verranno salvate appena torna la connessione.", 'danger');
        }, 5000);
      }
    });
  }

  onFirebaseValue(key, raw) {
    if (key === 'fanta_reports') this.migrateReportsIfNeeded(raw);

    let val;
    if (raw === null || raw === undefined) {
      val = null;
    } else if (key === 'fanta_reports') {
      val = this.normalizeReports(raw).list;
    } else if (key === 'fanta_notices' || key === 'fanta_tips') {
      val = this.toList(raw);
    } else if (key === 'fanta_teams') {
      val = {};
      Object.entries(raw || {}).forEach(([coach, team]) => { val[coach] = this.normalizeTeam(team); });
    } else {
      val = raw;
    }

    // Notifiche di sistema per nuovi eventi (solo dopo il primo caricamento)
    if (val) {
      try { this.handleFirebaseRealtimeNotification(key, val); } catch (e) { console.warn('[Notifiche]', e); }
    }

    if (val === null) {
      delete this._cache[key];
    } else {
      this._cache[key] = val;
    }
    this.persistCache(key, val);

    if (key === 'fanta_notices') this.ensureHalloweenNotice();

    if (this._appReady) this.render();
  }

  // Cache locale SOLO per mostrare subito qualcosa all'avvio; non è mai usata come base per scrivere.
  // Le segnalazioni non vengono salvate qui: con le foto superavano il limite di memoria del browser.
  persistCache(key, val) {
    if (key === 'fanta_reports') return;
    try {
      if (val === null) localStorage.removeItem('_fb_cache_' + key);
      else localStorage.setItem('_fb_cache_' + key, JSON.stringify(val));
    } catch (e) {
      try { localStorage.removeItem('_fb_cache_' + key); } catch (_) {}
    }
  }

  getData(key) {
    try {
      if (this.FIREBASE_KEYS.includes(key)) {
        if (this._cache && this._cache[key] !== undefined) return this._cache[key];
        const cached = localStorage.getItem('_fb_cache_' + key);
        if (cached) return JSON.parse(cached);
        // Valori di default SOLO per la visualizzazione mentre arrivano i dati reali
        const defaults = {
          fanta_teams: INITIAL_TEAMS,
          fanta_notices: INITIAL_NOTICES,
          fanta_reports: INITIAL_REPORTS,
          fanta_tips: MASTER_TIPS,
          fanta_profiles: {}
        };
        return defaults[key] || null;
      }
      return JSON.parse(localStorage.getItem(key));
    } catch (e) {
      return null;
    }
  }

  // Usato solo per chiavi locali e per il ripristino completo da backup (sovrascrittura voluta)
  saveData(key, val) {
    if (this.FIREBASE_KEYS.includes(key)) {
      let dbVal = val;
      if (key === 'fanta_reports') dbVal = this.reportsToDbObject(val);
      return this.dbWrite(this.dbRef(key) && this.dbRef(key).set(dbVal));
    }
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    return Promise.resolve(true);
  }

  // --- HELPER DI SCRITTURA SICURA ---
  dbRef(path) {
    return window.fantaDB ? window.fantaDB.ref(path) : null;
  }

  // Esegue una scrittura e avvisa l'utente se fallisce o se resta in coda (offline).
  // Risolve con il risultato (true per set/update, {committed, snapshot} per transaction) oppure false.
  dbWrite(promise, errorMsg = "❌ Salvataggio non riuscito! Controlla la connessione e riprova.") {
    if (!promise) {
      this.showToast("❌ Database non raggiungibile. Ricarica la pagina e riprova.", 'danger');
      return Promise.resolve(false);
    }
    let settled = false;
    const slowTimer = setTimeout(() => {
      if (!settled) this.showToast("⏳ Connessione lenta: il salvataggio è in coda. Non chiudere l'app finché non vedi la conferma.", 'info');
    }, 4000);
    return promise.then(res => {
      settled = true;
      clearTimeout(slowTimer);
      return res === undefined ? true : res;
    }).catch(err => {
      settled = true;
      clearTimeout(slowTimer);
      console.error('[Firebase] Scrittura fallita', err);
      this.showToast(`${errorMsg}${err && err.code ? ' (' + this.escapeHtml(err.code) + ')' : ''}`, 'danger');
      return false;
    });
  }

  // Aggiunge un elemento in testa a una lista (avvisi, soffiate) in modo atomico
  dbPrependToList(key, item) {
    const ref = this.dbRef(key);
    return this.dbWrite(ref && ref.transaction(cur => {
      const list = this.toList(cur).filter(x => x && x.id !== item.id);
      return [item, ...list];
    }));
  }

  // Aggiunge una voce allo storico punti di ogni allenatore indicato, in modo atomico
  creditPoints(coachNames, entry) {
    const unique = Array.from(new Set(coachNames));
    return Promise.all(unique.map(coach => {
      const ref = this.dbRef(`fanta_teams/${coach}`);
      return this.dbWrite(ref && ref.transaction(cur => {
        const team = this.normalizeTeam(cur);
        team.puntiStorico.push({ ...entry });
        return team;
      }));
    }));
  }

  // Copia profonda delle squadre su cui le funzioni del Master calcolano i nuovi punti
  cloneTeams() {
    return JSON.parse(JSON.stringify(this.getData('fanta_teams') || {}));
  }

  // Salva SOLO le nuove voci di punteggio aggiunte alla copia (diff rispetto ai dati attuali),
  // con una transaction per squadra: nessuna squadra viene mai riscritta da una copia vecchia.
  commitTeamPoints(mutatedTeams) {
    const original = this.getData('fanta_teams') || {};
    const writes = [];
    Object.entries(mutatedTeams || {}).forEach(([coach, team]) => {
      const before = this.toList(original[coach] && original[coach].puntiStorico).length;
      const added = this.toList(team && team.puntiStorico).slice(before);
      if (added.length === 0) return;
      const ref = this.dbRef(`fanta_teams/${coach}`);
      writes.push(this.dbWrite(ref && ref.transaction(cur => {
        const t = this.normalizeTeam(cur);
        added.forEach(entry => t.puntiStorico.push({ ...entry }));
        return t;
      })));
    });
    return Promise.all(writes);
  }

  // --- NORMALIZZAZIONE STRUTTURE DATI ---
  toList(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data.filter(Boolean);
    if (typeof data === 'object') return Object.values(data).filter(Boolean);
    return [];
  }

  normalizeTeam(t) {
    const team = {
      confirmed: false,
      docenti: [],
      collega: null,
      cfaSpesi: 0,
      puntiBase: 0,
      ...(t && typeof t === 'object' ? t : {})
    };
    team.docenti = this.toList(team.docenti);
    team.puntiStorico = this.toList(team.puntiStorico);
    if (typeof team.puntiBase !== 'number') team.puntiBase = 0;
    if (team.collega === undefined) team.collega = null;
    return team;
  }

  idTimestamp(id) {
    const m = String(id || '').match(/\d{10,}/);
    return m ? parseInt(m[0], 10) : 0;
  }

  normalizeComments(c) {
    const seen = new Set();
    const list = [];
    this.toList(c).forEach(x => {
      if (!x || typeof x !== 'object' || !x.testo) return;
      const key = x.id ? String(x.id) : `${x.autore}|${x.data}|${x.testo}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push(x);
    });
    return list
      .map((x, i) => ({ x, i }))
      .sort((a, b) => (this.idTimestamp(a.x.id) - this.idTimestamp(b.x.id)) || (a.i - b.i))
      .map(o => o.x);
  }

  mergeReport(base, over) {
    const out = { ...base };
    Object.entries(over || {}).forEach(([k, v]) => {
      if (k === 'commenti' || k === 'voters') return;
      if (v !== undefined && v !== null) out[k] = v;
    });
    out.commenti = this.normalizeComments([
      ...this.normalizeComments(base && base.commenti),
      ...this.normalizeComments(over && over.commenti)
    ]);
    out.voters = { ...((base && base.voters) || {}), ...((over && over.voters) || {}) };
    return out;
  }

  // Converte qualsiasi struttura storica di fanta_reports (array, oggetto, nodi "fantasma"
  // creati da commenti/voti scritti su una chiave diversa da quella del report) in una lista pulita.
  normalizeReports(raw) {
    const entries = Array.isArray(raw)
      ? raw.map((v, i) => [String(i), v])
      : Object.entries(raw || {});
    const byId = new Map();
    const orphans = {};
    const isFull = r => r && typeof r === 'object' && r.id !== undefined && r.id !== null && r.titolo !== undefined;

    // 1) Report completi (se lo stesso report è presente sotto due chiavi, prevale quella = id)
    entries.forEach(([k, r]) => {
      if (!isFull(r)) return;
      const id = String(r.id);
      const rep = { ...r, id };
      if (!byId.has(id)) byId.set(id, rep);
      else if (k === id) byId.set(id, this.mergeReport(byId.get(id), rep));
      else byId.set(id, this.mergeReport(rep, byId.get(id)));
    });

    // 2) Nodi parziali (solo commenti/voti/stato) da unire al report corrispondente
    entries.forEach(([k, r]) => {
      if (!r || typeof r !== 'object' || isFull(r)) return;
      if (byId.has(k)) byId.set(k, this.mergeReport(byId.get(k), r));
      else orphans[k] = r;
    });

    const list = Array.from(byId.values()).map(r => {
      const rep = { ...r, commenti: this.normalizeComments(r.commenti) };
      const voters = rep.voters && typeof rep.voters === 'object' ? rep.voters : {};
      rep.voters = voters;
      if (Object.keys(voters).length > 0) {
        const vals = Object.values(voters);
        rep.upvotes = vals.filter(v => v === 1).length;
        rep.downvotes = vals.filter(v => v === -1).length;
      }
      return rep;
    });
    list.sort((a, b) => (this.idTimestamp(b.id) - this.idTimestamp(a.id)) || String(b.id).localeCompare(String(a.id)));
    return { list, orphans };
  }

  safeKey(k) {
    return String(k).replace(/[.#$\[\]\/]/g, '_');
  }

  commentsToDbObject(list) {
    const obj = {};
    this.normalizeComments(list).forEach((c, i) => {
      const id = c.id ? String(c.id) : `c-legacy-${i}`;
      obj[this.safeKey(id)] = { ...c, id };
    });
    return obj;
  }

  reportsToDbObject(listOrRaw) {
    const { list, orphans } = this.normalizeReports(listOrRaw);
    const obj = { ...orphans };
    list.forEach(r => {
      obj[this.safeKey(r.id)] = { ...r, commenti: this.commentsToDbObject(r.commenti) };
    });
    return obj;
  }

  // Migrazione una tantum: porta tutte le segnalazioni sotto la chiave = id e i commenti
  // in una mappa (così due commenti simultanei non si sovrascrivono più).
  migrateReportsIfNeeded(raw) {
    if (this._reportsMigrationChecked || !raw || !window.fantaDB) return;
    this._reportsMigrationChecked = true;
    const { orphans } = this.normalizeReports(raw);
    const isFull = r => r && typeof r === 'object' && r.id !== undefined && r.id !== null && r.titolo !== undefined;
    const needs = Array.isArray(raw) || Object.entries(raw).some(([k, r]) => {
      if (isFull(r)) return String(r.id) !== k || Array.isArray(r.commenti);
      return !(k in orphans); // nodo parziale da unire al suo report
    });
    if (!needs) return;
    console.log('[Firebase] Migrazione struttura segnalazioni in corso...');
    window.fantaDB.ref('fanta_reports').transaction(cur => {
      if (!cur) return cur;
      return this.reportsToDbObject(cur);
    }).then(res => {
      if (res && res.committed) console.log('[Firebase] Migrazione segnalazioni completata');
    }).catch(e => console.warn('[Firebase] Migrazione segnalazioni non riuscita', e));
  }

  findReport(reportId) {
    const reports = this.getData('fanta_reports') || [];
    return reports.find(r => r.id === reportId || this.jsId(r.id) === reportId) || null;
  }

  // Id sicuro da inserire dentro attributi onclick
  jsId(id) {
    return String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
  }

  // URL immagine sicuro (foto caricate o link http/https)
  safeImageUrl(u) {
    if (!u || typeof u !== 'string') return '';
    const s = u.trim();
    if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) return s;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
    return '';
  }

  getActiveUser() {
    const saved = localStorage.getItem('fanta_active_user');
    const users = this.getData('fanta_users') || INITIAL_USERS;
    if (saved) {
      const found = users.find(u => u.username === saved);
      if (found) return found;
    }
    return null;
  }

  setActiveUser(username) {
    localStorage.setItem('fanta_active_user', username);
    this.currentUser = this.getActiveUser();
    this.loadUserBuilderState();
    this.applyUserPalette(username);
    this.render();
    this.showToast(`Accesso effettuato come ${this.currentUser.username} (${this.currentUser.role === 'master' ? '👑 Master' : 'Allenatore'})`, 'info');
    setTimeout(() => this.checkAndShowNewNotices(), 400);
  }

  logout() {
    localStorage.removeItem('fanta_active_user');
    this.currentUser = null;
    this.render();
    this.playSound('click');
    this.showToast("Disconnessione effettuata. Inserisci le credenziali per rientrare.", "info");
    this.openModal('loginModal');
  }

  isUserTeamConfirmed() {
    if (!this.currentUser) return false;
    const teams = this.getData('fanta_teams') || {};
    const myTeam = teams[this.currentUser.username];
    return !!(myTeam && myTeam.confirmed);
  }

  // --- GATEKEEPER PASS ---
  checkGatekeeper() {
    return localStorage.getItem('fanta_gatekeeper_unlocked') === 'true';
  }

  unlockGatekeeper(pwd) {
    if (pwd === GLOBAL_PASSWORD) {
      localStorage.setItem('fanta_gatekeeper_unlocked', 'true');
      const overlay = document.getElementById('gatekeeperOverlay');
      if (overlay) {
        overlay.classList.add('hidden');
      }
      this.playSound('success');
      this.showToast("🔓 Accesso Accademico autorizzato!", "success");

      if (!this.currentUser) {
        setTimeout(() => this.openModal('loginModal'), 400);
      }
      return true;
    }
    return false;
  }

  lockGatekeeper() {
    localStorage.removeItem('fanta_gatekeeper_unlocked');
    const overlay = document.getElementById('gatekeeperOverlay');
    if (overlay) {
      overlay.classList.remove('hidden');
    }
    this.showToast("🔒 Portale bloccato con successo.", "info");
  }

  // --- HTML ESCAPING ---
  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // --- NOTIFICHE PUSH FLOTTANTI & TRACKING LETTI ---
  getSeenNoticeIds() {
    const userKey = this.currentUser ? this.currentUser.username : 'guest';
    try {
      return JSON.parse(localStorage.getItem(`fanta_seen_notices_${userKey}`)) || [];
    } catch {
      return [];
    }
  }

  markAllNoticesAsSeen() {
    const userKey = this.currentUser ? this.currentUser.username : 'guest';
    const notices = this.getData('fanta_notices') || [];
    const allIds = notices.map(n => n.id);
    localStorage.setItem(`fanta_seen_notices_${userKey}`, JSON.stringify(allIds));
    const card = document.getElementById('pushNotifCard');
    if (card) {
      card.style.opacity = '0';
      card.style.transform = 'translateY(20px)';
      card.style.transition = 'all 0.3s ease';
      setTimeout(() => card.remove(), 300);
    }
  }

  checkAndShowNewNotices() {
    if (!this.currentUser) return;

    // Se l'utente si trova già nella scheda Home, sta già visualizzando gli avvisi direttamente:
    // contrassegniamo tutti gli avvisi come visti e non mostriamo il pop-up.
    if (this.currentTab === 'home') {
      this.markAllNoticesAsSeen();
      return;
    }

    const notices = this.getData('fanta_notices') || [];
    const seen = this.getSeenNoticeIds();
    const unread = notices.filter(n => !seen.includes(n.id));

    if (unread.length > 0) {
      this.showPushNotificationCard(unread[0], unread.length);
    } else {
      const old = document.getElementById('pushNotifCard');
      if (old) old.remove();
    }
  }

  showPushNotificationCard(notice, totalUnread = 1) {
    const old = document.getElementById('pushNotifCard');
    if (old) old.remove();

    const card = document.createElement('div');
    card.id = 'pushNotifCard';
    card.className = 'push-notif-card';
    card.onclick = (e) => {
      // Se clicca sul pulsante chiudi, segna come letto e chiude senza cambiare tab
      if (e.target.closest('.push-notif-close')) {
        this.markAllNoticesAsSeen();
        return;
      }
      this.switchTab('home');
      this.markAllNoticesAsSeen();
    };

    const countBadge = totalUnread > 1 ? `<span class="push-notif-counter">${totalUnread} nuovi</span>` : '';

    card.innerHTML = `
      <div class="push-notif-icon-col">📢</div>
      <div class="push-notif-content-col">
        <div class="push-notif-title-row">
          <strong>Ci sono nuovi avvisi nella Home</strong>
          ${countBadge}
        </div>
        <div class="push-notif-sub">Tocca qui per visualizzarli</div>
      </div>
      <button type="button" class="push-notif-close" title="Chiudi e segna come letto">✕</button>
    `;

    document.body.appendChild(card);
  }

  // --- INITIALIZE DOM & EVENTS ---
  initDOM() {
    const gateInput = document.getElementById('gatekeeperPassword');
    const gateBtn = document.getElementById('gatekeeperSubmit');
    const gateOverlay = document.getElementById('gatekeeperOverlay');

    if (this.checkGatekeeper() && gateOverlay) {
      gateOverlay.classList.add('hidden');
    }

    if (gateBtn && gateInput) {
      gateBtn.addEventListener('click', () => {
        const val = gateInput.value.trim();
        if (this.unlockGatekeeper(val)) {
          gateInput.value = '';
        } else {
          this.playSound('glitch');
          this.showToast("❌ Parola d'ordine errata! Riprova.", "danger");
          gateInput.focus();
        }
      });

      gateInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          gateBtn.click();
        }
      });
    }

    const toggleGatePwd = document.getElementById('toggleGatePwd');
    if (toggleGatePwd && gateInput) {
      toggleGatePwd.addEventListener('click', () => {
        gateInput.type = gateInput.type === 'password' ? 'text' : 'password';
        toggleGatePwd.innerText = gateInput.type === 'password' ? '👁️' : '🔒';
      });
    }

    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        this.switchTab(tab);
      });
    });

    const soundBtn = document.getElementById('soundToggleBtn');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        this.soundEnabled = !this.soundEnabled;
        localStorage.setItem('fanta_sound', this.soundEnabled ? 'true' : 'false');
        soundBtn.innerText = this.soundEnabled ? '🔊' : '🔇';
        this.showToast(`Audio ${this.soundEnabled ? 'Attivato' : 'Disattivato'}`, 'info');
      });
    }

    document.querySelectorAll('.modal-close-btn, [data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!this.currentUser && document.getElementById('loginModal')?.classList.contains('active')) {
          this.showToast("⚠️ Devi accedere con un profilo per continuare!", "danger");
          return;
        }
        this.closeAllModals();
      });
    });

    const userBadgeBtn = document.getElementById('userBadgeBtn');
    if (userBadgeBtn) {
      userBadgeBtn.addEventListener('click', () => {
        if (this.currentUser) {
          this.openProfileModal();
        } else {
          this.openModal('loginModal');
        }
      });
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        this.logout();
      });
    }

    this.setupLoginForm();
    this.setupReportForm();
    this.setupNoticeForm();
    this.setupTipForm();
    this.setupManualPointsForm();
    this.setupMasterDirectEventForm();

    // Chiusura menu drawer o modali con tasto Esc
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeDrawer();
        this.closeAllModals();
      }
    });

    // PWA & Notifiche
    this.initPwa();
    this.updateNotificationButtonState();

    this.loadUserBuilderState();
  }

  // --- DRAWER MENU A TENDINA A SCOMPARSA (LATO SINISTRO) ---
  toggleDrawer() {
    const drawer = document.getElementById('appDrawer');
    if (drawer && (drawer.classList.contains('open') || drawer.classList.contains('active'))) {
      this.closeDrawer();
    } else {
      this.openDrawer();
    }
  }

  openDrawer() {
    const drawer = document.getElementById('appDrawer');
    const overlay = document.getElementById('drawerOverlay');
    if (drawer) {
      drawer.classList.add('open');
      drawer.classList.add('active');
    }
    if (overlay) {
      overlay.classList.add('open');
      overlay.classList.add('active');
    }
    document.body.classList.add('drawer-open');
    this.updateNotificationButtonState();
  }

  closeDrawer() {
    const drawer = document.getElementById('appDrawer');
    const overlay = document.getElementById('drawerOverlay');
    if (drawer) {
      drawer.classList.remove('open');
      drawer.classList.remove('active');
    }
    if (overlay) {
      overlay.classList.remove('open');
      overlay.classList.remove('active');
    }
    document.body.classList.remove('drawer-open');
  }

  closeAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('active'));
  }

  openModal(modalId) {
    this.closeAllModals();
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
    }
  }

  switchTab(tabName) {
    if (!this.currentUser) {
      this.openModal('loginModal');
      return;
    }

    if (tabName === 'master' && this.currentUser.role !== 'master') {
      this.playSound('glitch');
      this.showToast("⛔ Accesso Negato! Il Pannello Master è riservato a Martina.", "danger");
      return;
    }

    const isMaster = this.currentUser.role === 'master';
    const isConfirmed = this.isUserTeamConfirmed();

    if (!isConfirmed && !isMaster) {
      if (tabName === 'classifica' || tabName === 'social') {
        this.playSound('glitch');
        this.showToast("🔒 Sezione Bloccata! Devi prima confermare la tua Squadra per accedere.", "danger");
        this.switchTab('squadra');
        return;
      }
      if (tabName === 'secret') {
        this.playSound('glitch');
        this.showToast("🔒 Le Secret Rules sono sbloccate solo dopo aver confermato la tua Squadra!", "danger");
        this.switchTab('squadra');
        return;
      }
      if (tabName === 'soffiate') {
        this.playSound('glitch');
        this.showToast("🔒 Sezione protetta dal Master!", "danger");
        this.switchTab('squadra');
        return;
      }
    }

    // Controllo specifico Soffiate Master: visibile SOLO a chi ha Martina in squadra (Masi, Mar) oppure Martina Master
    if (tabName === 'soffiate') {
      const teams = this.getData('fanta_teams') || {};
      const myTeam = this.currentUser ? teams[this.currentUser.username] : null;
      const hasMartina = myTeam && myTeam.confirmed && myTeam.collega === 'collega-martina';
      if (!hasMartina && !isMaster) {
        this.playSound('glitch');
        this.showToast("🔒 Le Soffiate del Master sono visibili solo a chi ha Martina in squadra!", "danger");
        this.switchTab('squadra');
        return;
      }
    }

    this.currentTab = tabName;
    this.playSound('click');
    this.closeDrawer();

    if (tabName === 'home') {
      this.markAllNoticesAsSeen();
    } else {
      setTimeout(() => this.checkAndShowNewNotices(), 300);
    }

    document.querySelectorAll('[data-tab]').forEach(el => {
      if (el.getAttribute('data-tab') === tabName) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    });

    document.querySelectorAll('.tab-section').forEach(sec => {
      if (sec.id === `tab-${tabName}`) {
        sec.classList.add('active');
      } else {
        sec.classList.remove('active');
      }
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.render();
  }

  showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `fanta-toast ${type}`;
    
    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    if (type === 'danger') icon = '⚠️';
    if (type === 'bonus') icon = '🌟';

    toast.innerHTML = `<span>${icon}</span><div>${message}</div>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // --- RENDER MAIN UI ---
  render() {
    this.renderHeader();
    this.renderHome();
    this.renderBuilder();
    this.renderCatalog();
    this.renderEvent();
    this.renderSecretRules();
    this.renderMasterTips();
    this.renderLeaderboard();
    this.renderSocialFeed();
    this.renderMasterDashboard();
    this._appReady = true; // segnala ai listener Firebase che l'app è pronta
  }

  renderHeader() {
    const nameEl = document.getElementById('headerUserName');
    const roleEl = document.getElementById('headerUserRole');
    const avatarEl = document.getElementById('headerUserAvatar');
    const logoutBtn = document.getElementById('logoutBtn');
    const drawerProfile = document.getElementById('drawerProfileItem');

    if (!this.currentUser) {
      if (nameEl) nameEl.innerText = "Accedi";
      if (avatarEl) avatarEl.innerHTML = "👤";
      if (roleEl) {
        roleEl.innerText = "Non Connesso";
        roleEl.className = "user-badge-role";
      }
      if (logoutBtn) logoutBtn.style.display = 'none';
      if (drawerProfile) drawerProfile.style.display = 'none';
      return;
    }

    if (logoutBtn) logoutBtn.style.display = 'flex';
    if (drawerProfile) drawerProfile.style.display = 'flex';
    if (nameEl) nameEl.innerText = this.currentUser.username;
    if (avatarEl) avatarEl.innerHTML = this.getUserAvatarHtml(this.currentUser.username, '28px', '1.2rem');
    if (roleEl) {
      if (this.currentUser.role === 'master') {
        roleEl.innerText = "👑 Master / Admin";
        roleEl.className = "user-badge-role role-master";
      } else {
        roleEl.innerText = "Allenatore";
        roleEl.className = "user-badge-role role-coach";
      }
    }

    const isMaster = this.currentUser.role === 'master';
    const masterNavItems = document.querySelectorAll('.nav-master-only');
    masterNavItems.forEach(el => {
      el.style.display = isMaster ? 'flex' : 'none';
    });

    // Visibilità Soffiate Master: SOLO chi ha Martina in squadra (Masi, Mar) oppure Master
    const teams = this.getData('fanta_teams') || {};
    const myTeam = this.currentUser ? teams[this.currentUser.username] : null;
    const hasMartina = myTeam && myTeam.confirmed && myTeam.collega === 'collega-martina';

    document.querySelectorAll('.nav-soffiate-only').forEach(el => {
      el.style.display = (hasMartina || isMaster) ? 'flex' : 'none';
    });

    const isConfirmed = this.isUserTeamConfirmed();
    const isUnlocked = isConfirmed || isMaster;

    document.querySelectorAll('[data-tab="classifica"], [data-tab="social"], [data-tab="secret"]').forEach(tab => {
      const targetLabel = tab.querySelector('.mobile-nav-label, .nav-label, .drawer-item-label') || tab;
      if (!isUnlocked) {
        tab.classList.add('locked-nav');
        if (!tab.querySelector('.nav-lock-icon')) {
          const lockSpan = document.createElement('span');
          lockSpan.className = 'nav-lock-icon';
          lockSpan.innerText = ' 🔒';
          targetLabel.appendChild(lockSpan);
        }
      } else {
        tab.classList.remove('locked-nav');
        tab.querySelectorAll('.nav-lock-icon').forEach(l => l.remove());
      }
    });
  }

  // --- SECTION: HOME ---
  renderHome() {
    const notices = this.getData('fanta_notices') || [];
    const masterContainer = document.getElementById('homeMasterNoticesList');
    const reportsContainer = document.getElementById('homeReportsNoticesList');
    const fallbackContainer = document.getElementById('homeNoticesList');

    // Separazione degli avvisi: quelli del Master in alto, gli esiti automatici/convalide in basso
    const masterNotices = notices.filter(n => n.tipo !== 'RISULTATO SEGNALAZIONE');
    const reportNotices = notices.filter(n => n.tipo === 'RISULTATO SEGNALAZIONE');

    const renderCardHtml = (n) => `
      <div class="notice-card annuncio ${n.id && n.id.includes('halloween') ? 'halloween-notice-card' : ''}">
        <div class="notice-top">
          <span class="notice-badge">${n.icona || '📢'} ${n.badge || n.tipo}</span>
          <span class="notice-date">${n.data}</span>
        </div>
        <h4 class="notice-title">${this.escapeHtml(n.titolo)}</h4>
        <p class="notice-body">${this.escapeHtml(n.testo)}</p>
        ${n.actionBtn ? `
          <button type="button" class="btn-notice-cta" onclick="app.switchTab('${n.actionBtn.tab}')">
            ${n.actionBtn.label}
          </button>
        ` : ''}
      </div>
    `;

    if (masterContainer) {
      if (masterNotices.length > 0) {
        masterContainer.innerHTML = masterNotices.map(renderCardHtml).join('');
      } else {
        masterContainer.innerHTML = '<p style="color:var(--text-muted);font-size:0.88rem;padding:12px;">Nessun avviso ufficiale al momento.</p>';
      }
    }

    if (reportsContainer) {
      if (reportNotices.length > 0) {
        reportsContainer.innerHTML = reportNotices.map(renderCardHtml).join('');
      } else {
        reportsContainer.innerHTML = '<p style="color:var(--text-muted);font-size:0.88rem;padding:12px;">Nessun esito o convalida registrata finora.</p>';
      }
    }

    if (fallbackContainer) {
      fallbackContainer.innerHTML = notices.map(renderCardHtml).join('');
    }

    const lockedHomeArea = document.getElementById('homeLockedCallout');
    const isConfirmed = this.isUserTeamConfirmed();
    const isMaster = this.currentUser && this.currentUser.role === 'master';

    if (lockedHomeArea) {
      if (!isConfirmed && !isMaster) {
        lockedHomeArea.style.display = 'block';
        lockedHomeArea.innerHTML = `
          <div class="locked-home-card">
            <div class="lock-icon-big">🔒</div>
            <h3>Classifica Live e Bacheca Social Bloccate</h3>
            <p>
              Per accedere alla <strong>Classifica Live</strong>, alla <strong>Bacheca Social</strong> e alle <strong>Secret Rules</strong>, devi prima comporre e confermare la tua Squadra ufficiale di 4 Docenti e 1 Collega (budget 100 CFA).
            </p>
            <button class="btn-confirm-squad" style="width: auto; margin: 0 auto; padding: 10px 24px;" onclick="app.switchTab('squadra')">
              ⚽ Vai a Comporre la Tua Squadra
            </button>
          </div>
        `;
      } else {
        lockedHomeArea.style.display = 'none';
      }
    }

    const teams = this.getData('fanta_teams') || {};
    const confirmedCount = Object.values(teams).filter(t => t.confirmed).length;
    const reports = this.getData('fanta_reports') || [];
    const approvedReports = reports.filter(r => r.stato === 'approvata').length;

    const statTeamsEl = document.getElementById('statConfirmedTeams');
    const statApprovedEl = document.getElementById('statApprovedEvents');
    const heroApprovedCountEl = document.getElementById('heroApprovedCountText');

    if (statTeamsEl) statTeamsEl.innerText = `${confirmedCount} / 11`;
    if (statApprovedEl) statApprovedEl.innerText = approvedReports;
    if (heroApprovedCountEl) {
      heroApprovedCountEl.innerText = `${approvedReports} Event${approvedReports === 1 ? 'o' : 'i'} Approvat${approvedReports === 1 ? 'o' : 'i'}`;
    }

    this.renderUserProfile('userProfilePanel');
  }

  toggleHeroBanner() {
    const banner = document.getElementById('heroBanner');
    const body = document.getElementById('heroBannerBody');
    const toggleBtn = document.getElementById('btnHeroToggle');
    if (!banner || !body) return;

    const isExpanded = banner.classList.contains('expanded');
    if (isExpanded) {
      banner.classList.remove('expanded');
      body.style.display = 'none';
      if (toggleBtn) {
        toggleBtn.innerHTML = '<span class="hero-toggle-label">Info & Regole</span> <span class="hero-toggle-arrow">▾</span>';
      }
    } else {
      banner.classList.add('expanded');
      body.style.display = 'block';
      if (toggleBtn) {
        toggleBtn.innerHTML = '<span class="hero-toggle-label">Comprimi</span> <span class="hero-toggle-arrow">▴</span>';
      }
    }
    this.playSound('click');
  }

  // --- SECTION: BUILDER & SQUADRA MERCATO ---
  loadUserBuilderState() {
    if (!this.currentUser) return;
    const teams = this.getData('fanta_teams') || {};
    const myTeam = teams[this.currentUser.username];
    if (myTeam && myTeam.confirmed) {
      this.selectedDocenti = [...(myTeam.docenti || [])];
      this.selectedCollega = myTeam.collega || null;
    } else {
      this.selectedDocenti = [];
      this.selectedCollega = null;
    }
  }

  calculateCFA() {
    let spent = 0;
    this.selectedDocenti.forEach(id => {
      const doc = DOCENTI.find(d => d.id === id);
      if (doc) spent += doc.costoCFA;
    });
    if (this.selectedCollega) {
      const col = COLLEGHI.find(c => c.id === this.selectedCollega);
      if (col) spent += col.costoCFA;
    }
    return {
      spent,
      remaining: 100 - spent,
      isValidBudget: spent <= 100
    };
  }

  renderBuilder() {
    if (!this.currentUser) return;

    const isConfirmed = this.isUserTeamConfirmed();
    const { spent, remaining, isValidBudget } = this.calculateCFA();

    const sealedBanner = document.getElementById('teamSealedBanner');
    if (sealedBanner) {
      sealedBanner.style.display = isConfirmed ? 'flex' : 'none';
    }

    const spentEl = document.getElementById('builderCfaSpent');
    const remEl = document.getElementById('builderCfaRemaining');
    if (spentEl) spentEl.innerText = spent;
    if (remEl) {
      remEl.innerText = remaining;
      remEl.style.color = remaining < 0 ? '#ef4444' : '#fbbf24';
    }

    const slotsWrap = document.getElementById('builderSlots');
    if (!slotsWrap) return;

    let html = '';
    for (let i = 0; i < 4; i++) {
      const docId = this.selectedDocenti[i];
      if (docId) {
        const doc = DOCENTI.find(d => d.id === docId);
        html += `
          <div class="slot-card filled">
            ${!isConfirmed ? `
              <button class="slot-remove-btn" onclick="app.removeDocente('${doc.id}')" title="Rimuovi">✕</button>
            ` : ''}
            <div class="slot-avatar">${doc.avatar}</div>
            <div class="slot-name">${doc.nome}</div>
            <div class="slot-cost">${doc.costoCFA} CFA</div>
            <div class="slot-type-label">Docente #${i + 1}</div>
          </div>
        `;
      } else {
        html += `
          <div class="slot-card">
            <div class="slot-avatar" style="opacity: 0.35;">👤</div>
            <div class="slot-name" style="color: var(--text-dark);">Docente Vuoto</div>
            <div class="slot-type-label">Slot Docente #${i + 1}</div>
          </div>
        `;
      }
    }

    if (this.selectedCollega) {
      const col = COLLEGHI.find(c => c.id === this.selectedCollega);
      html += `
        <div class="slot-card collega-slot filled">
          ${!isConfirmed ? `
            <button class="slot-remove-btn" onclick="app.removeCollega()" title="Rimuovi">✕</button>
          ` : ''}
          <div class="slot-avatar">${col.avatar}</div>
          <div class="slot-name">${col.nome}</div>
          <div class="slot-cost">${col.costoCFA} CFA</div>
          <div class="slot-type-label" style="color: #fbbf24;">Collega</div>
        </div>
      `;
    } else {
      html += `
        <div class="slot-card collega-slot">
          <div class="slot-avatar" style="opacity: 0.35;">🤝</div>
          <div class="slot-name" style="color: var(--text-dark);">Nessun Collega</div>
          <div class="slot-type-label" style="color: #fbbf24;">Slot Collega (1 Obbligatorio)</div>
        </div>
      `;
    }

    slotsWrap.innerHTML = html;

    const confirmBtn = document.getElementById('btnConfirmSquad');
    const isComplete = this.selectedDocenti.length === 4 && this.selectedCollega !== null;
    const canConfirm = isComplete && isValidBudget;

    if (confirmBtn) {
      if (isConfirmed) {
        confirmBtn.disabled = true;
        confirmBtn.style.background = 'rgba(16, 185, 129, 0.2)';
        confirmBtn.style.borderColor = 'rgba(16, 185, 129, 0.5)';
        confirmBtn.style.color = '#6ee7b7';
        confirmBtn.innerHTML = `🔒 Squadra Confermata e Bloccata Definitivamente (${spent} CFA)`;
      } else {
        confirmBtn.disabled = !canConfirm;
        confirmBtn.style.background = '';
        confirmBtn.style.borderColor = '';
        confirmBtn.style.color = '';
        if (!isComplete) {
          confirmBtn.innerHTML = `⚠️ Seleziona 4 Docenti e 1 Collega (${this.selectedDocenti.length}/4 Docenti, ${this.selectedCollega ? '1/1' : '0/1'} Collega)`;
        } else if (!isValidBudget) {
          confirmBtn.innerHTML = `⛔ Budget superato! Rimuovi ${Math.abs(remaining)} CFA per confermare`;
        } else {
          confirmBtn.innerHTML = `✨ Conferma e Blocca Definitivamente la Squadra (${spent} CFA)`;
        }
      }
    }

    this.renderDocentiMarket();
    this.renderColleghiMarket();
  }

  renderDocentiMarket() {
    const container = document.getElementById('docentiMarketList');
    if (!container) return;

    const isConfirmed = this.isUserTeamConfirmed();

    container.innerHTML = DOCENTI.map(doc => {
      const isSelected = this.selectedDocenti.includes(doc.id);
      return `
        <div class="character-card ${isSelected ? 'in-squad' : ''}">
          <div class="char-top">
            <div class="char-avatar-box">${doc.avatar}</div>
            <div class="char-badge-cost">
              <span class="cost-tag">${doc.costoCFA} CFA</span>
              <span class="tier-label">${doc.fascia}</span>
            </div>
          </div>
          <h4 class="char-name">${doc.nome}</h4>
          <p class="char-bio">${doc.bio}</p>
          <div class="char-actions">
            ${isConfirmed ? `
              <button class="btn-recruit" disabled style="opacity: 0.6;">
                ${isSelected ? '✓ In Squadra' : 'Non schierato'}
              </button>
            ` : isSelected ? `
              <button class="btn-recruit selected" onclick="app.removeDocente('${doc.id}')">
                ✓ In Squadra (Rimuovi)
              </button>
            ` : `
              <button class="btn-recruit" onclick="app.addDocente('${doc.id}')" ${this.selectedDocenti.length >= 4 ? 'disabled title="Hai già 4 docenti"' : ''}>
                + Schiera Docente
              </button>
            `}
          </div>
        </div>
      `;
    }).join('');
  }

  renderColleghiMarket() {
    const container = document.getElementById('colleghiMarketList');
    if (!container) return;

    const currentUserNameLower = (this.currentUser?.username || '').toLowerCase();
    const isConfirmed = this.isUserTeamConfirmed();

    container.innerHTML = COLLEGHI.map(col => {
      const isSelected = this.selectedCollega === col.id;
      const isSelf = col.nome.toLowerCase() === currentUserNameLower;

      return `
        <div class="character-card ${isSelected ? 'in-squad' : ''} ${isSelf ? 'self-excluded' : ''}">
          <div class="char-top">
            <div class="char-avatar-box">${col.avatar}</div>
            <div class="char-badge-cost">
              <span class="cost-tag">${col.costoCFA} CFA</span>
              <span class="tier-label">${col.fascia}</span>
            </div>
          </div>
          <h4 class="char-name">${col.nome} ${isSelf ? '<span style="font-size: 0.75rem; color: #ef4444;">(Sei tu!)</span>' : ''}</h4>

          <div class="char-actions">
            ${isSelf ? `
              <button class="btn-recruit" disabled style="color: #ef4444; border-color: rgba(239, 68, 68, 0.4);">
                🚫 Auto-Escluso (Regola)
              </button>
            ` : isConfirmed ? `
              <button class="btn-recruit" disabled style="opacity: 0.6;">
                ${isSelected ? '✓ In Squadra' : 'Non schierato'}
              </button>
            ` : isSelected ? `
              <button class="btn-recruit selected" onclick="app.removeCollega()">
                ✓ In Squadra (Rimuovi)
              </button>
            ` : `
              <button class="btn-recruit" onclick="app.setCollega('${col.id}')">
                + Schiera Collega
              </button>
            `}
          </div>
        </div>
      `;
    }).join('');
  }

  addDocente(id) {
    if (this.isUserTeamConfirmed()) return;
    if (this.selectedDocenti.length >= 4) {
      this.showToast("⚠️ Puoi avere al massimo 4 docenti!", "danger");
      return;
    }
    if (!this.selectedDocenti.includes(id)) {
      this.selectedDocenti.push(id);
      this.playSound('coin');
      this.renderBuilder();
    }
  }

  removeDocente(id) {
    if (this.isUserTeamConfirmed()) return;
    this.selectedDocenti = this.selectedDocenti.filter(d => d !== id);
    this.playSound('click');
    this.renderBuilder();
  }

  setCollega(id) {
    if (this.isUserTeamConfirmed()) return;
    const col = COLLEGHI.find(c => c.id === id);
    if (!col) return;

    if (col.nome.toLowerCase() === this.currentUser.username.toLowerCase()) {
      this.playSound('glitch');
      this.showToast("🚫 Regola di Auto-Esclusione: Non puoi selezionare te stesso come Collega!", "danger");
      return;
    }

    this.selectedCollega = id;
    this.playSound('coin');
    this.renderBuilder();
  }

  removeCollega() {
    if (this.isUserTeamConfirmed()) return;
    this.selectedCollega = null;
    this.playSound('click');
    this.renderBuilder();
  }

  confirmSquad() {
    if (this.isUserTeamConfirmed()) return;

    const { spent, isValidBudget } = this.calculateCFA();
    if (this.selectedDocenti.length !== 4 || !this.selectedCollega) {
      this.showToast("⚠️ Devi selezionare esattamente 4 Docenti e 1 Collega!", "danger");
      return;
    }
    if (!isValidBudget) {
      this.showToast("⛔ Budget superato! Hai speso più di 100 CFA.", "danger");
      return;
    }

    // Modal di conferma personalizzato (sostituisce confirm() che è bloccato su iOS/Safari)
    this.showConfirmModal(
      "🔒 Conferma Squadra",
      `Sei sicuro di voler confermare la tua squadra con <strong>${spent} CFA</strong>?<br><br>
      ⚠️ Una volta confermata sarà <strong>bloccata definitivamente</strong> e non potrai più modificarla!`,
      () => this._doConfirmSquad(spent)
    );
  }

  _doConfirmSquad(spent) {
    const username = this.currentUser.username;
    const selectedCollegaObj = COLLEGHI.find(c => c.id === this.selectedCollega);
    if (!selectedCollegaObj) {
      this.showToast("⚠️ Errore: collega non trovato. Riprova.", "danger");
      return;
    }

    const oggi = new Date().toLocaleDateString('it-IT');
    const bonusEntries = [];
    if (selectedCollegaObj.nome === "Kiril" || selectedCollegaObj.nome === "Nicole") {
      bonusEntries.push({ data: oggi, motivo: `🎖️ Bonus Coraggio: Schierato ${selectedCollegaObj.nome}`, pt: 20 });
    }
    if (selectedCollegaObj.nome === "Martina") {
      bonusEntries.push({ data: oggi, motivo: `👑 Mascotte Martina: +100 pt automatici e sblocco Soffiate dal Master`, pt: 100 });
    }

    const docenti = [...this.selectedDocenti];
    const collega = this.selectedCollega;
    const ref = this.dbRef(`fanta_teams/${username}`);
    const grantedBonuses = [];

    // Transaction sulla SOLA squadra dell'utente: preserva i punti già assegnati dal Master
    // e non tocca le squadre degli altri allenatori.
    this.dbWrite(ref && ref.transaction(cur => {
      grantedBonuses.length = 0;
      const team = this.normalizeTeam(cur);
      if (team.confirmed) return; // già confermata (es. da un altro dispositivo): nessuna modifica
      team.confirmed = true;
      team.docenti = docenti;
      team.collega = collega;
      team.cfaSpesi = spent;
      team.puntiBase = 0;
      // Il bonus automatico viene accreditato una sola volta anche in caso di sblocco e riconferma
      bonusEntries.forEach(entry => {
        if (!team.puntiStorico.some(p => p && p.motivo === entry.motivo)) {
          team.puntiStorico.push(entry);
          grantedBonuses.push(entry);
        }
      });
      return team;
    })).then(res => {
      if (!res) return;
      if (res.committed === false) {
        this.showToast("ℹ️ La tua squadra risulta già confermata.", "info");
        this.render();
        return;
      }
      grantedBonuses.forEach(entry => {
        if (entry.pt === 20) this.showToast(`🎖️ Sorpresa! Accredito Coraggio: +20 pt per aver schierato ${selectedCollegaObj.nome}!`, 'bonus');
        if (entry.pt === 100) this.showToast(`👑 Sorpresa! Benedizione Master: +100 pt e sblocco esclusivo delle Soffiate dal Master!`, 'bonus');
      });
      this.playSound('success');
      this.fireConfetti();
      this.showToast("🎉 Squadra confermata e sigillata con successo! Ora hai accesso a Classifica, Bacheca e Secret Rules!", "success");
      this.render();
    });
  }


  showConfirmModal(title, message, onConfirm) {
    // Rimuove eventuali modal precedenti
    const existing = document.getElementById('customConfirmModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'customConfirmModal';
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 99998;
      background: rgba(0,0,0,0.75); display: flex;
      align-items: center; justify-content: center; padding: 20px;
    `;
    modal.innerHTML = `
      <div style="
        background: linear-gradient(135deg, #1a1f35 0%, #0e1423 100%);
        border: 1px solid rgba(251,191,36,0.3);
        border-radius: 16px; padding: 28px 24px;
        max-width: 420px; width: 100%;
        box-shadow: 0 20px 60px rgba(0,0,0,0.6);
        text-align: center;
      ">
        <div style="font-size: 2rem; margin-bottom: 12px;">🔒</div>
        <h3 style="color: #fbbf24; margin: 0 0 14px; font-size: 1.1rem;">${title}</h3>
        <p style="color: #cbd5e1; font-size: 0.92rem; line-height: 1.6; margin: 0 0 24px;">${message}</p>
        <div style="display: flex; gap: 12px; justify-content: center;">
          <button id="confirmModalCancel" style="
            flex: 1; padding: 12px; border-radius: 8px;
            border: 1px solid rgba(255,255,255,0.15);
            background: rgba(255,255,255,0.05); color: #94a3b8;
            font-size: 0.9rem; cursor: pointer; font-weight: 600;
          ">❌ Annulla</button>
          <button id="confirmModalOk" style="
            flex: 1; padding: 12px; border-radius: 8px;
            border: 1px solid rgba(251,191,36,0.4);
            background: linear-gradient(135deg, #f59e0b, #d97706);
            color: #000; font-size: 0.9rem; cursor: pointer; font-weight: 700;
          ">✅ Conferma</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('confirmModalOk').onclick = () => {
      modal.remove();
      onConfirm();
    };
    document.getElementById('confirmModalCancel').onclick = () => modal.remove();
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  }


  fireConfetti() {
    const conf = document.createElement('div');
    conf.style.position = 'fixed';
    conf.style.inset = '0';
    conf.style.pointerEvents = 'none';
    conf.style.zIndex = '99999';
    conf.innerHTML = `
      <div style="position: absolute; top: 40%; left: 50%; transform: translate(-50%, -50%); font-size: 5rem; animation: pulseRotate 1s ease forwards;">
        🎊 ⚽ 🏆 🔒
      </div>
    `;
    document.body.appendChild(conf);
    setTimeout(() => conf.remove(), 1800);
  }

  // --- CALENDARIO DELL'AVVENTO 2026 (LOGICA CONDIVISA & FIREBASE) ---
  getAdventState() {
    const profiles = this.getData('fanta_profiles') || {};
    const adv = profiles.__advent__ || {};
    return {
      unlocked: adv.unlocked || {},
      closed: adv.closed || {},
      quizAnswers: adv.quizAnswers || {}
    };
  }

  getAdventDays() {
    return (typeof CURRENT_EVENT !== 'undefined' && CURRENT_EVENT && Array.isArray(CURRENT_EVENT.days))
      ? CURRENT_EVENT.days
      : [];
  }

  getAdventDayConfig(day) {
    return this.getAdventDays().find(d => d.day === Number(day)) || null;
  }

  isAdventDayUnlocked(day) {
    return !!this.getAdventState().unlocked[String(day)];
  }

  isAdventDayClosed(day) {
    return !!this.getAdventState().closed[String(day)];
  }

  getAdventQuizAnswers(day) {
    const raw = (this.getAdventState().quizAnswers || {})[String(day)] || {};
    return Object.values(raw)
      .filter(a => a && a.username)
      .map(a => (typeof a.at === 'number' ? { ...a, timeLabel: this.formatQuizTime(a.at) } : a))
      .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
  }

  // Ora di arrivo leggibile, con i decimi di secondo per distinguere risposte quasi simultanee
  formatQuizTime(ms) {
    const dt = new Date(ms);
    const pad2 = n => String(n).padStart(2, '0');
    return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())},${Math.floor(dt.getMilliseconds() / 100)}`;
  }

  getAdventDeployedCharIds() {
    const teams = this.getData('fanta_teams') || {};
    const docenti = new Set();
    const colleghi = new Set();
    let confirmedCount = 0;
    Object.values(teams).forEach(t => {
      if (!t || !t.confirmed) return;
      confirmedCount++;
      (Array.isArray(t.docenti) ? t.docenti : []).forEach(id => docenti.add(id));
      if (t.collega) colleghi.add(t.collega);
    });
    if (confirmedCount === 0) {
      DOCENTI.forEach(d => docenti.add(d.id));
      COLLEGHI.forEach(c => colleghi.add(c.id));
    }
    return { docenti, colleghi };
  }

  getAdventTargetOptions(action) {
    if (!action) return [];
    const teams = this.getData('fanta_teams') || {};
    const profiles = this.getData('fanta_profiles') || {};
    const allowed = Array.isArray(action.allowedIds) && action.allowedIds.length ? new Set(action.allowedIds) : null;

    if (action.target === 'coach') {
      const users = this.getData('fanta_users') || INITIAL_USERS;
      return users
        .filter(u => !allowed || allowed.has(u.username))
        .map(u => {
          const prof = profiles[u.username] || {};
          return {
            id: u.username,
            label: u.username,
            avatar: prof.avatarEmoji || u.avatar || '👤',
            owners: [u.username]
          };
        });
    }

    const deployed = this.getAdventDeployedCharIds();
    const isDoc = action.target === 'docente';
    const pool = isDoc ? DOCENTI : COLLEGHI;
    const deployedSet = isDoc ? deployed.docenti : deployed.colleghi;

    return pool
      .filter(c => deployedSet.has(c.id))
      .filter(c => !allowed || allowed.has(c.id))
      .map(c => {
        const owners = Object.keys(teams).filter(name => {
          const t = teams[name];
          if (!t || !t.confirmed) return false;
          return isDoc ? (Array.isArray(t.docenti) && t.docenti.includes(c.id)) : t.collega === c.id;
        });
        return {
          id: c.id,
          label: c.nome,
          avatar: c.avatar,
          owners
        };
      });
  }

  getAdventActionSelection(day, action) {
    const key = `${day}:${action.id}`;
    if (!Array.isArray(this.adventActionSelections[key])) {
      this.adventActionSelections[key] = Array.isArray(action.defaultSelectedIds)
        ? [...action.defaultSelectedIds]
        : [];
    }
    return this.adventActionSelections[key];
  }

  toggleAdventActionTarget(day, actionId, targetId) {
    const dayObj = this.getAdventDayConfig(day);
    const action = dayObj && (dayObj.actions || []).find(a => a.id === actionId);
    if (!action) return;
    const sel = this.getAdventActionSelection(day, action);
    const idx = sel.indexOf(targetId);
    if (idx >= 0) sel.splice(idx, 1);
    else sel.push(targetId);
    this.renderMasterHalloweenPanel();
  }

  setAdventActionTargets(day, actionId, targetIds) {
    const key = `${day}:${actionId}`;
    this.adventActionSelections[key] = [...targetIds];
    this.renderMasterHalloweenPanel();
  }

  selectAdventDay(day) {
    this.adventSelectedDay = Number(day);
    this.renderMasterHalloweenPanel();
  }

  toggleAdventNoticeOnUnlock(checked) {
    this.adventNoticeOnUnlock = !!checked;
  }

  masterToggleAdventDay(day, unlock, publishNotice = this.adventNoticeOnUnlock) {
    if (!this.currentUser || this.currentUser.role !== 'master') return;
    const d = Number(day);
    const dayObj = this.getAdventDayConfig(d);
    if (!dayObj) return;

    const ref = this.dbRef(`fanta_profiles/__advent__/unlocked/${d}`);
    const writePromise = this.dbWrite(ref && ref.set(unlock ? Date.now() : null));
    if (unlock) this.adventSelectedDay = d;

    if (unlock && publishNotice) {
      const notice = {
        id: `notice-advent-${d}-${Date.now()}`,
        tipo: 'ANNUNCIO MASTER',
        icona: '🎄',
        badge: `Casella ${d} / 24`,
        titolo: `🎄 Avvento · Casella ${d}: ${dayObj.title}`,
        data: new Date().toLocaleDateString('it-IT'),
        testo: `Il Master ha appena sbloccato la casella del ${dayObj.date}! Apri il Calendario dell'Avvento per scoprire la missione di oggi (${dayObj.desc})`,
        actionBtn: { label: `🎄 Apri Casella ${d}`, tab: 'evento' }
      };
      this.dbPrependToList('fanta_notices', notice);
    }

    this.playSound(unlock ? 'coin' : 'click');
    this.showToast(
      unlock ? `🎄 Casella ${d} ("${this.escapeHtml(dayObj.title)}") sbloccata!` : `🔒 Casella ${d} richiusa.`,
      unlock ? 'bonus' : 'info'
    );
    return writePromise;
  }

  masterUnlockNextAdventDay() {
    const next = this.getAdventDays().find(d => !this.isAdventDayUnlocked(d.day));
    if (!next) {
      this.showToast("🎄 Tutte le 24 caselle sono già sbloccate!", "info");
      return;
    }
    this.masterToggleAdventDay(next.day, true, this.adventNoticeOnUnlock);
  }

  masterToggleAdventDayClosed(day, closed) {
    if (!this.currentUser || this.currentUser.role !== 'master') return;
    const d = Number(day);
    const ref = this.dbRef(`fanta_profiles/__advent__/closed/${d}`);
    this.dbWrite(ref && ref.set(closed ? Date.now() : null));
    this.playSound('click');
    this.showToast(closed ? `✅ Casella ${d} segnata come risolta.` : `🔓 Casella ${d} riaperta per assegnazioni.`, 'info');
  }

  submitAdventQuizAnswer(day, rawText) {
    if (!this.currentUser) {
      this.openModal('loginModal');
      return Promise.resolve(false);
    }
    const d = Number(day);
    const dayObj = this.getAdventDayConfig(d);
    if (!dayObj || !dayObj.quiz || !this.isAdventDayUnlocked(d)) return Promise.resolve(false);

    if (this.isAdventDayClosed(d)) {
      this.showToast("🔒 Questo Quiz Lampo è già chiuso: le risposte non sono più accettate.", "info");
      return Promise.resolve(false);
    }

    const text = String(rawText || '').trim().slice(0, 300);
    if (!text) {
      this.showToast("⚠️ Scrivi una risposta prima di inviare!", "danger");
      return Promise.resolve(false);
    }

    const userKey = this.safeKey(this.currentUser.username);
    const ref = this.dbRef(`fanta_profiles/__advent__/quizAnswers/${d}/${userKey}`);
    // L'ora di arrivo la mette il SERVER Firebase, non il telefono: un orologio sbagliato
    // (o spostato apposta) non può più far passare qualcuno davanti agli altri.
    const serverTime = (window.firebase && firebase.database && firebase.database.ServerValue)
      ? firebase.database.ServerValue.TIMESTAMP
      : Date.now();

    // Transaction: vale solo la PRIMA risposta (un secondo invio non sovrascrive la prenotazione)
    return this.dbWrite(ref && ref.transaction(cur => {
      if (cur && cur.username) return; // già prenotato: nessuna modifica
      return { username: this.currentUser.username, text, at: serverTime };
    })).then(res => {
      if (!res) return false;
      const committed = res === true || !!res.committed;
      const saved = res && res.snapshot ? res.snapshot.val() : null;
      if (!committed) {
        this.showToast("ℹ️ Avevi già inviato una risposta: vale la prima prenotazione.", "info");
        return true;
      }
      const label = saved && typeof saved.at === 'number' ? this.formatQuizTime(saved.at) : '';
      this.playSound('coin');
      this.showToast(`⚡ Risposta prenotata${label ? ` alle ${label}` : ''}! Il Master controllerà l'ordine di arrivo.`, 'bonus');
      return true;
    });
  }

  assignAdventActionPoints(day, actionId, explicitTargetIds = null) {
    if (!this.currentUser || this.currentUser.role !== 'master') return;
    const d = Number(day);
    const dayObj = this.getAdventDayConfig(d);
    const action = dayObj && (dayObj.actions || []).find(a => a.id === actionId);
    if (!dayObj || !action) return;

    const targetIds = Array.isArray(explicitTargetIds)
      ? explicitTargetIds
      : this.getAdventActionSelection(d, action);

    if (!targetIds.length) {
      this.showToast("⚠️ Seleziona almeno un bersaglio prima di assegnare i punti!", "danger");
      return;
    }

    const pt = Number(action.pt) || 0;
    const teams = this.cloneTeams();
    const nowStr = new Date().toLocaleDateString('it-IT') + ' ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const subjectNames = [];
    const impactedCoaches = new Set();

    if (action.target === 'coach') {
      targetIds.forEach(coachName => {
        if (!teams[coachName]) teams[coachName] = { confirmed: false, puntiBase: 0, puntiStorico: [] };
        if (!teams[coachName].puntiStorico) teams[coachName].puntiStorico = [];
        teams[coachName].puntiStorico.push({
          data: nowStr,
          motivo: `🎄 [Avvento G${d}] ${dayObj.title}: ${action.label}`,
          pt
        });
        subjectNames.push(coachName);
        impactedCoaches.add(coachName);
      });
    } else {
      const isDoc = action.target === 'docente';
      const pool = isDoc ? DOCENTI : COLLEGHI;
      targetIds.forEach(charId => {
        const charObj = pool.find(c => c.id === charId);
        if (!charObj) return;
        subjectNames.push(charObj.nome);
        Object.entries(teams).forEach(([coachName, team]) => {
          if (!team || !team.confirmed) return;
          const matches = isDoc
            ? (Array.isArray(team.docenti) && team.docenti.includes(charId))
            : team.collega === charId;
          if (matches) {
            if (!team.puntiStorico) team.puntiStorico = [];
            team.puntiStorico.push({
              data: nowStr,
              motivo: `🎄 [Avvento G${d}] ${charObj.nome}: ${action.label}`,
              pt
            });
            impactedCoaches.add(coachName);
          }
        });
      });
    }

    if (!subjectNames.length) {
      this.showToast("⚠️ Nessun bersaglio valido selezionato.", "danger");
      return;
    }

    this.commitTeamPoints(teams);

    const impactedList = Array.from(impactedCoaches);
    const signPt = `${pt >= 0 ? '+' : ''}${pt}`;
    const notice = {
      id: `notice-advent-score-${d}-${Date.now()}`,
      tipo: 'RISULTATO SEGNALAZIONE',
      icona: dayObj.icon || '🎄',
      badge: `${signPt} pt Avvento`,
      titolo: `🎄 Avvento Casella ${d}: ${subjectNames.join(', ')} — ${action.label}`,
      data: new Date().toLocaleDateString('it-IT'),
      testo: `Casella ${d} ("${dayObj.title}"): ${signPt} pt per ${subjectNames.join(', ')}. Squadre aggiornate: ${impactedList.length ? impactedList.join(', ') : 'Nessuna'}.`
    };
    this.dbPrependToList('fanta_notices', notice);

    this.playSound(pt >= 0 ? 'success' : 'glitch');
    this.showToast(`🎄 Casella ${d}: ${signPt} pt assegnati (${impactedList.length ? impactedList.join(', ') : 'nessuna squadra'})!`, pt >= 0 ? 'bonus' : 'info');
    this.render();
  }

  // --- SECTION: EVENTO SPECIALE (HALLOWEEN / AVVENTO 2026) ---
  renderEvent() {
    const container = document.getElementById('eventSectionContent');
    if (!container) return;

    const event = typeof CURRENT_EVENT !== 'undefined' ? CURRENT_EVENT : null;
    if (event && event.active && event.type === 'advent') {
      this.renderAdventDefault(container, event);
      return;
    }
    if (!event || !event.active) {
      container.innerHTML = `
        <div class="card" style="text-align: center; padding: 48px 24px; border: 1px solid rgba(255,255,255,0.08); background: linear-gradient(135deg, rgba(20,16,38,0.9), rgba(12,9,25,0.95)); border-radius: 20px;">
          <div style="font-size: 3.5rem; margin-bottom: 14px;">🎪🔒</div>
          <h2 style="color: #fff; font-size: 1.55rem; font-weight: 800; margin-bottom: 8px;">Sezione Evento Momentaneamente Chiusa</h2>
          <div style="display: inline-block; padding: 4px 14px; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 20px; color: #fbbf24; font-size: 0.85rem; font-weight: 700; margin-bottom: 16px;">
            🎃 Evento Halloween 2026 Concluso
          </div>
          <p style="color: var(--text-muted); max-width: 520px; margin: 0 auto 22px; font-size: 0.95rem; line-height: 1.6;">
            L'evento speciale di Halloween del 30 e 31 Ottobre si è concluso con successo e tutti i bonus e malus sono stati conteggiati nella classifica generale.<br>
            Questa sezione si riaprirà in occasione del prossimo evento a sorpresa annunciato dal Master!
          </p>
          <button type="button" class="btn-confirm-squad" style="width: auto; margin: 0 auto; padding: 10px 24px;" onclick="app.switchTab('classifica')">
            🏆 Vai alla Classifica Live
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <!-- Event Hero Banner -->
      <div class="event-hero">
        <div class="event-hero-badge">${event.badge}</div>
        <h2 class="event-hero-title">
          <span>🎃</span>
          <span>${event.titolo}</span>
          <span style="font-size: 1.05rem; color: #fbbf24; font-weight: 700;">(${event.dateLabel})</span>
        </h2>
        <p class="event-hero-desc">
          ${event.intro}
        </p>
      </div>

      <!-- Regola Speciale per Squadra: Thriller -->
      <div class="event-special-team-card">
        <div style="display: flex; align-items: flex-start; gap: 14px; flex-wrap: wrap;">
          <span style="font-size: 2.8rem; line-height: 1;">${event.specialTeam.icon}</span>
          <div style="flex: 1; min-width: 240px;">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; flex-wrap: wrap;">
              <h3 style="font-size: 1.2rem; color: #fbbf24; font-weight: 800; display: flex; align-items: center; gap: 8px;">
                <span>🎵</span> Regola Speciale Squadra: ${event.specialTeam.nome}
              </h3>
              <span class="event-rule-badge-bonus" style="font-size: 0.92rem; background: rgba(245, 158, 11, 0.2); border-color: rgba(245, 158, 11, 0.6); color: #fbbf24;">
                +${event.specialTeam.pt} pt a ciascuna squadra presente
              </span>
            </div>
            <p style="color: #fde68a; font-size: 0.92rem; line-height: 1.5;">
              ${event.specialTeam.desc}
            </p>
          </div>
        </div>
      </div>

      <!-- Sezione Bonus Collega -->
      <div style="margin-bottom: 28px;">
        <h3 style="color: #34d399; font-size: 1.3rem; font-weight: 800; margin-bottom: 6px; display: flex; align-items: center; gap: 8px;">
          <span>🎖️</span> Bonus Collega (${event.bonus.length} Azioni)
        </h3>
        <p style="color: var(--text-muted); font-size: 0.86rem; margin-bottom: 16px;">
          I punti bonus conseguiti dal collega al Madween o durante la festa vengono accreditati a tutte le squadre che lo hanno schierato compagno di banco!
        </p>
        <div class="event-rules-grid">
          ${event.bonus.map(b => `
            <div class="event-rule-card bonus">
              <div class="event-rule-card-top">
                <span class="event-rule-name">
                  <span>${b.icon}</span>
                  <span>${b.nome}</span>
                </span>
                <span class="event-rule-badge-bonus">+${b.pt} pt</span>
              </div>
              <p class="event-rule-desc">${b.desc}</p>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Sezione Malus Collega -->
      <div style="margin-bottom: 28px;">
        <h3 style="color: #f87171; font-size: 1.3rem; font-weight: 800; margin-bottom: 6px; display: flex; align-items: center; gap: 8px;">
          <span>💀</span> Malus Collega (${event.malus.length} Penalità)
        </h3>
        <p style="color: var(--text-muted); font-size: 0.86rem; margin-bottom: 16px;">
          Se il collega incorre in una di queste situazioni, i punti di penalità verranno sottratti da tutte le squadre che lo hanno in formazione.
        </p>
        <div class="event-rules-grid">
          ${event.malus.map(m => `
            <div class="event-rule-card malus">
              <div class="event-rule-card-top">
                <span class="event-rule-name">
                  <span>${m.icon}</span>
                  <span>${m.nome}</span>
                </span>
                <span class="event-rule-badge-malus">${m.pt} pt</span>
              </div>
              <p class="event-rule-desc">${m.desc}</p>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  submitAdventQuizFromInput(day, inputId) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    this.submitAdventQuizAnswer(day, inp.value).then(ok => {
      if (ok) inp.value = '';
    });
  }

  renderAdventDefault(container, event) {
    const days = event.days || [];
    const order = Array.isArray(event.gridOrder) && event.gridOrder.length === days.length
      ? event.gridOrder
      : days.map(d => d.day);
    const unlockedCount = days.filter(d => this.isAdventDayUnlocked(d.day)).length;
    const myName = this.currentUser ? this.currentUser.username : '';

    const orderedCards = order.map(num => {
      const d = days.find(x => x.day === num);
      if (!d) return '';
      const unlocked = this.isAdventDayUnlocked(d.day);
      const closed = this.isAdventDayClosed(d.day);
      if (!unlocked) {
        return `
          <div class="card" style="text-align:center; padding:22px 14px; opacity:0.75; border:1.5px dashed rgba(255,255,255,0.18);">
            <div style="font-size:1.7rem; font-weight:900; color:#fbbf24;">${d.day}</div>
            <div style="font-size:1.4rem; margin:6px 0;">🔒</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">Casella sigillata</div>
          </div>
        `;
      }
      const answers = d.quiz ? this.getAdventQuizAnswers(d.day) : [];
      const myAnswer = myName ? answers.find(a => a.username === myName) : null;
      return `
        <div class="card" style="border:1.5px solid ${closed ? 'rgba(16,185,129,0.5)' : 'rgba(245,158,11,0.65)'}; padding:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
            <span style="font-weight:900; font-size:1.15rem; color:#fbbf24;">#${d.day} · ${this.escapeHtml(d.date)}</span>
            <span style="font-size:0.72rem; font-weight:800; padding:3px 9px; border-radius:999px; background:${closed ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}; color:${closed ? '#34d399' : '#fde68a'};">
              ${closed ? '✅ Risolta' : '🎄 Aperta'}
            </span>
          </div>
          <h3 style="color:#fff; font-size:1.05rem; margin-bottom:6px;">${d.icon} ${this.escapeHtml(d.title)}</h3>
          <p style="color:var(--text-muted); font-size:0.86rem; line-height:1.5; margin-bottom:10px;">${this.escapeHtml(d.desc)}</p>
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:${d.quiz ? '12px' : '0'};">
            ${(d.actions || []).map(a => `
              <span style="font-size:0.76rem; font-weight:800; padding:4px 9px; border-radius:8px; background:${a.pt >= 0 ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)'}; color:${a.pt >= 0 ? '#34d399' : '#f87171'};">
                ${a.pt >= 0 ? '+' : ''}${a.pt} pt · ${this.escapeHtml(a.label)}
              </span>
            `).join('')}
          </div>
          ${d.quiz ? `
            <div style="background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:12px;">
              <div style="font-size:0.82rem; font-weight:700; color:#fde68a; margin-bottom:6px;">⚡ ${this.escapeHtml(d.quiz.prompt)}</div>
              ${myAnswer ? `
                <div style="font-size:0.8rem; color:#34d399; font-weight:700;">✅ Risposta inviata alle ${this.escapeHtml(myAnswer.timeLabel || '…')}: "${this.escapeHtml(myAnswer.text)}"</div>
              ` : closed ? `
                <div style="font-size:0.8rem; color:var(--text-muted); font-weight:700;">🔒 Quiz chiuso: le risposte non sono più accettate.</div>
              ` : `
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                  <input type="text" id="defAdvQuiz_${d.day}" class="form-control" placeholder="${this.escapeHtml(d.quiz.placeholder || 'La tua risposta...')}" style="flex:1; min-width:160px;">
                  <button type="button" class="btn-confirm-squad" style="width:auto; padding:8px 14px;" onclick="app.submitAdventQuizFromInput(${d.day}, 'defAdvQuiz_${d.day}')">Invia</button>
                </div>
              `}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="event-hero">
        <div class="event-hero-badge">${this.escapeHtml(event.badge)} · ${unlockedCount}/24 Sbloccate</div>
        <h2 class="event-hero-title"><span>🎄</span><span>${this.escapeHtml(event.titolo)}</span><span style="font-size:1rem;color:#fbbf24;">(${this.escapeHtml(event.dateLabel)})</span></h2>
        <p class="event-hero-desc">${this.escapeHtml(event.intro)}</p>
      </div>
      <div class="grid-2">${orderedCards}</div>
    `;
  }

  // --- SECTION: SECRET RULES ---
  renderSecretRules() {
    const container = document.getElementById('secretRulesList');
    if (!container) return;

    const isConfirmed = this.isUserTeamConfirmed();
    const isMaster = this.currentUser && this.currentUser.role === 'master';
    const teams = this.getData('fanta_teams') || {};
    const myTeam = teams[this.currentUser?.username];
    const myCollegaId = myTeam?.collega;

    container.innerHTML = COLLEGHI.map(col => {
      const isDeployedInMyTeam = isConfirmed && (col.id === myCollegaId);
      const isUnlocked = isDeployedInMyTeam || isMaster;

      return `
        <div class="secret-card ${isUnlocked ? 'unlocked' : 'locked'}">
          <div class="secret-header">
            <div class="secret-collega-info">
              <span class="secret-collega-avatar">${col.avatar}</span>
              <div>
                <h3 class="secret-collega-name">${col.nome}</h3>
                <span style="font-size: 0.72rem; color: var(--text-dark);">${col.fascia} (${col.costoCFA} CFA)</span>
              </div>
            </div>
            <div>
              ${isUnlocked ? `
                <span class="secret-status-tag status-unlocked">
                  ${isDeployedInMyTeam ? '🔓 Sbloccata in Squadra' : '👑 Master Preview'}
                </span>
              ` : `
                <span class="secret-status-tag status-locked">
                  🔒 Top Secret
                </span>
              `}
            </div>
          </div>

          ${isUnlocked ? `
            <div class="unlocked-rules-list">
              ${col.secretRules.map(rule => `
                <div class="rule-item">
                  <span class="rule-pts ${rule.tipo}">
                    ${rule.pt > 0 ? '+' + rule.pt : rule.pt} pt
                  </span>
                  <div class="rule-desc">${rule.desc}</div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="cipher-box">
              <div class="cipher-redacted">
                ████████████████████████████████████████████████
              </div>
              <div class="cipher-hint">
                🔒 Regola criptata! Schiera <strong>${col.nome}</strong> e conferma definitivamente la tua squadra per decrittare questa regola segreta.
              </div>
            </div>
          `}
        </div>
      `;
    }).join('');
  }

  // --- SECTION: SOFFIATE DAL MASTER ---
  renderMasterTips() {
    const container = document.getElementById('masterTipsList');
    const lockedMsg = document.getElementById('masterTipsLockedMsg');
    if (!container || !lockedMsg) return;

    const isConfirmed = this.isUserTeamConfirmed();
    const teams = this.getData('fanta_teams') || {};
    const myTeam = teams[this.currentUser?.username];
    const hasMartina = isConfirmed && (myTeam?.collega === 'collega-martina');
    const isMaster = this.currentUser && this.currentUser.role === 'master';

    if (hasMartina || isMaster) {
      lockedMsg.style.display = 'none';
      container.style.display = 'block';

      const tips = this.getData('fanta_tips') || [];
      container.innerHTML = tips.map(tip => `
        <div class="card" style="margin-bottom: 16px; border-left: 4px solid #fbbf24; background: linear-gradient(135deg, rgba(30, 27, 75, 0.7), rgba(15, 23, 42, 0.85));">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <span style="font-size: 0.75rem; font-weight: 800; color: #fbbf24; text-transform: uppercase;">
              👑 CANALE RISERVATO MASTER
            </span>
            <span style="font-size: 0.75rem; color: var(--text-dark); font-family: 'JetBrains Mono', monospace;">
              ${tip.data}
            </span>
          </div>
          <h3 style="font-size: 1.1rem; color: #fff; margin-bottom: 6px;">${tip.titolo}</h3>
          <p style="color: var(--text-muted); font-size: 0.92rem; line-height: 1.5;">${tip.testo}</p>
        </div>
      `).join('');
    } else {
      lockedMsg.style.display = 'block';
      container.style.display = 'none';
    }
  }

  // --- SECTION: CATALOGO PERSONAGGI & CFA (CON LE DESCRIZIONI ORIGINALI ESATTE) ---
  renderCatalog() {
    // 1. Rendering Docenti suddivisi per le 5 fasce di costo esatte
    const docentiCatalogContainer = document.getElementById('catalogDocentiList');
    if (docentiCatalogContainer) {
      const tiers = [
        { name: "Molto Costosi (30 CFA)", color: "#ef4444", list: DOCENTI.filter(d => d.costoCFA === 30) },
        { name: "Costosi (22 CFA)", color: "#f59e0b", list: DOCENTI.filter(d => d.costoCFA === 22) },
        { name: "Medi (15 CFA)", color: "#3b82f6", list: DOCENTI.filter(d => d.costoCFA === 15) },
        { name: "Poco Costosi (10 CFA)", color: "#10b981", list: DOCENTI.filter(d => d.costoCFA === 10) },
        { name: "Occasione (5 CFA)", color: "#8b5cf6", list: DOCENTI.filter(d => d.costoCFA === 5) }
      ];

      docentiCatalogContainer.innerHTML = tiers.map(t => `
        <div style="margin-bottom: 24px;">
          <h4 style="color: ${t.color}; font-size: 1.15rem; font-weight: 800; margin-bottom: 12px; border-left: 4px solid ${t.color}; padding-left: 10px;">
            ${t.name}
          </h4>
          <div class="grid-4">
            ${t.list.map(doc => `
              <div class="character-card">
                <div class="char-top">
                  <div class="char-avatar-box">${doc.avatar}</div>
                  <div class="char-badge-cost">
                    <span class="cost-tag">${doc.costoCFA} CFA</span>
                    <span class="tier-label">${doc.fascia}</span>
                  </div>
                </div>
                <h4 class="char-name">${doc.nome}</h4>
                <p class="char-bio">${doc.bio}</p>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('');
    }

    // 2. Rendering Colleghi (senza spoiler dei bonus segreti)
    const colleghiCatalogContainer = document.getElementById('catalogColleghiList');
    if (colleghiCatalogContainer) {
      colleghiCatalogContainer.innerHTML = COLLEGHI.map(col => `
        <div class="character-card">
          <div class="char-top">
            <div class="char-avatar-box">${col.avatar}</div>
            <div class="char-badge-cost">
              <span class="cost-tag">${col.costoCFA} CFA</span>
              <span class="tier-label">${col.fascia}</span>
            </div>
          </div>
          <h4 class="char-name">${col.nome}</h4>
        </div>
      `).join('');
    }

    // 3. Regolamento Eventi
    const attContainer = document.getElementById('regolamentoAttivitaList');
    if (attContainer) {
      attContainer.innerHTML = EVENTI_CATALOGO.attivita.map(e => `
        <div class="rule-item" style="margin-bottom: 8px; justify-content: space-between;">
          <div>
            <strong>${e.nome}</strong>: <span style="color: var(--text-muted); font-size: 0.85rem;">${e.desc}</span>
          </div>
          <span class="rule-pts bonus" style="margin-left: 10px;">+${e.pt} pt</span>
        </div>
      `).join('');
    }

    const campusContainer = document.getElementById('regolamentoCampusList');
    if (campusContainer) {
      campusContainer.innerHTML = EVENTI_CATALOGO.campus.map(e => `
        <div class="rule-item" style="margin-bottom: 8px; justify-content: space-between;">
          <div>
            <strong>${e.nome}</strong>: <span style="color: var(--text-muted); font-size: 0.85rem;">${e.desc}</span>
          </div>
          <span class="rule-pts ${e.pt > 0 ? 'bonus' : 'malus'}" style="margin-left: 10px;">
            ${e.pt > 0 ? '+' + e.pt : e.pt} pt
          </span>
        </div>
      `).join('');
    }

    const docSpecificContainer = document.getElementById('regolamentoDocentiSpecifici');
    if (docSpecificContainer) {
      docSpecificContainer.innerHTML = DOCENTI.map(d => `
        <div class="card" style="margin-bottom: 12px; padding: 14px 18px;">
          <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
            <span style="font-size: 1.4rem;">${d.avatar}</span>
            <strong style="color: #fff; font-size: 1rem;">${d.nome}</strong>
            <span style="font-size: 0.72rem; color: #fbbf24; font-family: 'JetBrains Mono', monospace;">${d.costoCFA} CFA</span>
          </div>
          <div>
            ${d.specificEvents.map(se => `
              <div style="display: flex; align-items: center; justify-content: space-between; font-size: 0.85rem; margin-top: 4px; padding: 4px 0; border-top: 1px solid rgba(255,255,255,0.04);">
                <span style="color: var(--text-muted);">${se.desc}</span>
                <span class="rule-pts bonus" style="margin-left: 8px;">+${se.pt} pt</span>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('');
    }
  }

  // --- SECTION: LEADERBOARD (CLASSIFICA) ---
  renderLeaderboard() {
    const tbody = document.getElementById('leaderboardBody');
    const mobileList = document.getElementById('mobileLeaderboardList');
    if (!tbody && !mobileList) return;

    const users = this.getData('fanta_users') || INITIAL_USERS;
    const teams = this.getData('fanta_teams') || {};

    const ranks = users.map(u => {
      const team = teams[u.username] || {
        confirmed: false,
        docenti: [],
        collega: null,
        cfaSpesi: 0,
        puntiBase: 0,
        puntiStorico: []
      };

      const totalPoints = (team.puntiStorico || []).reduce((acc, h) => acc + (h.pt || 0), team.puntiBase || 0);

      return {
        username: u.username,
        avatar: u.avatar,
        role: u.role,
        team,
        totalPoints
      };
    });

    ranks.sort((a, b) => b.totalPoints - a.totalPoints);

    // 1. VISTA DESKTOP (Tabella Completa >= 768px)
    if (tbody) {
      tbody.innerHTML = ranks.map((item, idx) => {
        let rankBadgeClass = 'rank-other';
        if (idx === 0) rankBadgeClass = 'rank-1';
        else if (idx === 1) rankBadgeClass = 'rank-2';
        else if (idx === 2) rankBadgeClass = 'rank-3';

        const isCurrent = this.currentUser && (item.username === this.currentUser.username);

        let squadPills = '';
        if (item.team.confirmed) {
          const docPills = (item.team.docenti || []).map(docId => {
            const d = DOCENTI.find(x => x.id === docId);
            return d ? `<span class="char-tiny-pill">${d.avatar} ${d.nome}</span>` : '';
          }).join('');

          const colObj = COLLEGHI.find(x => x.id === item.team.collega);
          const colPill = colObj ? `<span class="char-tiny-pill collega-pill">${colObj.avatar} ${colObj.nome}</span>` : '';

          squadPills = `<div class="team-pill-list">${docPills} ${colPill}</div>`;
        } else {
          squadPills = `<span style="font-size: 0.8rem; color: var(--text-dark); font-style: italic;">Squadra non ancora confermata</span>`;
        }

        return `
          <tr style="${isCurrent ? 'background: rgba(139, 92, 246, 0.12);' : ''}">
            <td style="width: 50px;">
              <div class="rank-badge ${rankBadgeClass}">${idx + 1}</div>
            </td>
            <td>
              <div style="display: flex; align-items: center; gap: 8px;">
                ${this.getUserAvatarHtml(item.username, '28px', '1.3rem')}
                <div>
                  <strong style="color: #fff;">${item.username}</strong>
                  ${item.role === 'master' ? '<span class="user-badge-role role-master" style="margin-left: 6px;">MASTER</span>' : ''}
                  ${isCurrent ? '<span style="font-size: 0.7rem; color: #67e8f9; margin-left: 4px;">(TU)</span>' : ''}
                </div>
              </div>
            </td>
            <td>${squadPills}</td>
            <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.88rem; color: #fbbf24;">
              ${item.team.confirmed ? item.team.cfaSpesi + ' CFA' : '-'}
            </td>
            <td class="points-cell">${item.totalPoints} pt</td>
            <td>
              <button class="btn-recruit" style="padding: 4px 10px; font-size: 0.75rem;" onclick="app.inspectCoach('${item.username}')">
                Dettagli
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    // 2. VISTA MOBILE (Fisarmonica Compatta Senza Scroll Orizzontale < 768px)
    if (mobileList) {
      mobileList.innerHTML = ranks.map((item, idx) => {
        let rankBadgeClass = 'rank-other';
        if (idx === 0) rankBadgeClass = 'rank-1';
        else if (idx === 1) rankBadgeClass = 'rank-2';
        else if (idx === 2) rankBadgeClass = 'rank-3';

        const isCurrent = this.currentUser && (item.username === this.currentUser.username);

        let squadPills = '';
        if (item.team.confirmed) {
          const docPills = (item.team.docenti || []).map(docId => {
            const d = DOCENTI.find(x => x.id === docId);
            return d ? `<span class="char-tiny-pill" style="font-size:0.75rem;">${d.avatar} ${d.nome}</span>` : '';
          }).join('');

          const colObj = COLLEGHI.find(x => x.id === item.team.collega);
          const colPill = colObj ? `<span class="char-tiny-pill collega-pill" style="font-size:0.75rem;">${colObj.avatar} ${colObj.nome}</span>` : '';

          squadPills = `<div class="mobile-squad-pills">${docPills} ${colPill}</div>`;
        } else {
          squadPills = `<span style="font-size: 0.78rem; color: var(--text-dark); font-style: italic;">Squadra non ancora confermata</span>`;
        }

        return `
          <div class="mobile-rank-card ${isCurrent ? 'current-user-card' : ''}" id="mobileCard-${item.username}">
            <div class="mobile-rank-header" onclick="app.toggleMobileSquadra('${item.username}')">
              <div class="mobile-rank-left">
                <div class="mobile-rank-badge ${rankBadgeClass}">${idx + 1}</div>
                <div class="mobile-rank-coach-info">
                  ${this.getUserAvatarHtml(item.username, '28px', '1.2rem')}
                  <span class="mobile-rank-coach-name">${item.username}</span>
                  ${item.role === 'master' ? '<span class="user-badge-role role-master" style="font-size:0.65rem;padding:1px 5px;">👑</span>' : ''}
                  ${isCurrent ? '<span style="font-size:0.68rem;color:#67e8f9;font-weight:700;">(TU)</span>' : ''}
                </div>
              </div>

              <div class="mobile-rank-right">
                <div class="mobile-rank-points">${item.totalPoints} pt</div>
                <button type="button" class="btn-mobile-squad-toggle" id="btnMobileSquad-${item.username}" aria-label="Mostra squadra">
                  <span>Squadra</span>
                  <span class="squad-arrow">▾</span>
                </button>
              </div>
            </div>

            <!-- FISARMONICA SQUADRA (Nascosta di default, aperta al tocco) -->
            <div class="mobile-rank-drawer" id="mobileSquadraDrawer-${item.username}">
              <div class="mobile-rank-drawer-content">
                <div style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
                  Squadra Schierata (4 Docenti + 1 Collega):
                </div>
                ${squadPills}
                <div class="mobile-rank-actions-row">
                  <span style="font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; color: #fbbf24;">
                    💰 ${item.team.confirmed ? item.team.cfaSpesi + ' CFA' : '-'}
                  </span>
                  <button type="button" class="btn-recruit" style="padding: 4px 10px; font-size: 0.75rem;" onclick="event.stopPropagation(); app.inspectCoach('${item.username}')">
                    📜 Storico Punti
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  toggleMobileSquadra(username) {
    const drawer = document.getElementById(`mobileSquadraDrawer-${username}`);
    const btn = document.getElementById(`btnMobileSquad-${username}`);
    if (!drawer) return;
    const isOpen = drawer.classList.contains('open');
    if (isOpen) {
      drawer.classList.remove('open');
      if (btn) {
        btn.classList.remove('active');
        btn.innerHTML = '<span>Squadra</span> <span class="squad-arrow">▾</span>';
      }
    } else {
      drawer.classList.add('open');
      if (btn) {
        btn.classList.add('active');
        btn.innerHTML = '<span>Chiudi</span> <span class="squad-arrow">▴</span>';
      }
    }
    this.playSound('click');
  }

  inspectCoach(username) {
    const users = this.getData('fanta_users') || INITIAL_USERS;
    const teams = this.getData('fanta_teams') || {};
    const user = users.find(u => u.username === username);
    const team = teams[username];

    if (!user || !team) return;

    const modalBody = document.getElementById('coachDetailsModalBody');
    if (!modalBody) return;

    let docentiHtml = '';
    (team.docenti || []).forEach(docId => {
      const d = DOCENTI.find(x => x.id === docId);
      if (d) {
        docentiHtml += `
          <div style="background: rgba(10, 15, 28, 0.6); padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border-color); display: flex; align-items: center; gap: 8px;">
            <span>${d.avatar}</span>
            <strong>${d.nome}</strong>
            <span style="margin-left: auto; color: #fbbf24; font-family: 'JetBrains Mono'; font-size: 0.8rem;">${d.costoCFA} CFA</span>
          </div>
        `;
      }
    });

    const colObj = COLLEGHI.find(x => x.id === team.collega);

    let historyHtml = (team.puntiStorico || []).map(h => `
      <div style="display: flex; justify-content: space-between; font-size: 0.85rem; padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.05);">
        <div>
          <span style="color: var(--text-dark); font-family: 'JetBrains Mono'; font-size: 0.75rem;">[${h.data}]</span>
          <span style="color: #fff; margin-left: 6px;">${h.motivo}</span>
        </div>
        <strong style="color: ${h.pt >= 0 ? '#34d399' : '#ef4444'}; font-family: 'JetBrains Mono';">
          ${h.pt >= 0 ? '+' + h.pt : h.pt} pt
        </strong>
      </div>
    `).join('') || '<p style="color: var(--text-muted); font-size: 0.85rem;">Nessun evento ancora registrato.</p>';

    const totalPts = (team.puntiStorico || []).reduce((acc, h) => acc + (h.pt || 0), team.puntiBase || 0);

    modalBody.innerHTML = `
      <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 20px;">
        ${this.getUserAvatarHtml(user.username, '64px', '3rem')}
        <div>
          <h2 style="color: #fff; font-size: 1.4rem;">Squadra di ${user.username}</h2>
          <p style="color: var(--text-muted); font-size: 0.85rem;">${user.bio}</p>
        </div>
        <div style="margin-left: auto; text-align: right;">
          <div style="font-size: 0.75rem; text-transform: uppercase; color: var(--text-dark);">Punteggio</div>
          <div style="font-family: 'JetBrains Mono'; font-size: 1.6rem; font-weight: 800; color: #34d399;">${totalPts} pt</div>
        </div>
      </div>

      <h4 style="font-size: 0.95rem; text-transform: uppercase; color: var(--text-muted); margin-bottom: 10px;">Docenti Schierati</h4>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; margin-bottom: 18px;">
        ${docentiHtml || '<p style="color: var(--text-muted);">Nessun docente schierato</p>'}
      </div>

      <h4 style="font-size: 0.95rem; text-transform: uppercase; color: #fbbf24; margin-bottom: 10px;">Collega Schierato</h4>
      ${colObj ? `
        <div style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.4); padding: 10px 14px; border-radius: 8px; display: flex; align-items: center; gap: 10px; margin-bottom: 20px;">
          <span style="font-size: 1.5rem;">${colObj.avatar}</span>
          <div>
            <strong style="color: #fff;">${colObj.nome}</strong>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${colObj.bio}</div>
          </div>
          <span style="margin-left: auto; color: #fbbf24; font-family: 'JetBrains Mono'; font-weight: 800;">${colObj.costoCFA} CFA</span>
        </div>
      ` : '<p style="color: var(--text-muted); margin-bottom: 20px;">Nessun collega</p>'}

      <h4 style="font-size: 0.95rem; text-transform: uppercase; color: var(--text-muted); margin-bottom: 10px;">Storico Eventi & Punti</h4>
      <div style="max-height: 180px; overflow-y: auto; background: rgba(9, 13, 24, 0.6); padding: 12px; border-radius: 8px;">
        ${historyHtml}
      </div>
    `;

    this.openModal('coachDetailsModal');
  }

  // --- SECTION: SOCIAL FEED (SEGNALAZIONI) ---
  renderSocialFeed() {
    const container = document.getElementById('socialReportsList');
    if (!container) return;

    const reports = this.getData('fanta_reports') || [];

    if (reports.length === 0) {
      container.innerHTML = `
        <div class="card" style="text-align: center; padding: 40px 20px;">
          <div style="font-size: 2.5rem; margin-bottom: 10px;">📸</div>
          <h4 style="color: #fff; font-size: 1.15rem; margin-bottom: 6px;">Bacheca Social Pulita</h4>
          <p style="color: var(--text-muted); font-size: 0.9rem; max-width: 480px; margin: 0 auto 18px auto;">
            Non ci sono ancora segnalazioni inviate. Sii il primo a documentare una gaffe, un meme o un evento accademico!
          </p>
          <button class="btn-confirm-squad" style="width: auto; margin: 0 auto; padding: 10px 20px;" onclick="app.openModal('newReportModal')">
            + Invia la Prima Segnalazione
          </button>
        </div>
      `;
      return;
    }

    const html = reports.map(r => {
      const rid = this.jsId(r.id);
      const foto = this.safeImageUrl(r.foto);
      const myVote = (r.voters && this.currentUser && r.voters[this.currentUser.username]) || 0;
      let statusBadge = '';
      if (r.stato === 'approvata') {
        statusBadge = `<span class="secret-status-tag status-unlocked">✓ Approvata (+${r.punti}pt)</span>`;
      } else if (r.stato === 'rifiutata') {
        statusBadge = `<span class="secret-status-tag status-locked">✕ Rifiutata</span>`;
      } else {
        statusBadge = `<span class="secret-status-tag" style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4);">⏳ In attesa Master</span>`;
      }

      return `
        <div class="report-card">
          <div class="report-header">
            <div class="report-author-box">
              ${this.getUserAvatarHtml(r.autore, '32px', '1.4rem')}
              <div>
                <strong style="color: #fff; font-size: 0.95rem;">${this.escapeHtml(r.autore)}</strong>
                <div style="font-size: 0.75rem; color: var(--text-dark);">${this.escapeHtml(r.data)}</div>
              </div>
            </div>
            <div>${statusBadge}</div>
          </div>

          <h3 class="report-title">${this.escapeHtml(r.titolo)}</h3>
          <p class="report-desc">${this.escapeHtml(r.descrizione)}</p>

          <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px;">
            <span class="char-tiny-pill" style="background: rgba(6, 182, 212, 0.15); border-color: rgba(6, 182, 212, 0.4); color: #67e8f9;">
              🎯 Personaggi: ${this.escapeHtml(r.personaggiNomi || r.personaggioNome)}
            </span>
            <span class="char-tiny-pill" style="background: rgba(245, 158, 11, 0.15); border-color: rgba(245, 158, 11, 0.4); color: #fbbf24;">
              🏆 Categoria: ${this.escapeHtml(r.categoria)}
            </span>
            <span class="char-tiny-pill" style="background: rgba(16, 185, 129, 0.15); border-color: rgba(16, 185, 129, 0.4); color: #34d399;">
              ${Number(r.punti) >= 0 ? '+' + Number(r.punti) : Number(r.punti)} pt
            </span>
          </div>

          ${foto ? `
            <img src="${this.escapeHtml(foto)}" alt="Prova Segnalazione" class="report-media-preview" loading="lazy" title="Tocca per ingrandire a tutto schermo" onclick="app.openReportPhoto('${rid}')" onerror="this.style.display='none'" />
          ` : ''}

          ${(this.currentUser && this.currentUser.role === 'master') ? `
            <div class="social-master-actions" style="margin-top: 12px; margin-bottom: 12px; padding: 12px 14px; background: rgba(139, 92, 246, 0.08); border: 1.5px solid rgba(139, 92, 246, 0.35); border-radius: var(--radius-sm);">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; flex-wrap: wrap; gap: 8px;">
                <span style="color: #c084fc; font-weight: 800; font-size: 0.84rem; display: flex; align-items: center; gap: 6px;">
                  👑 Azioni Master Dirette
                  ${r.stato === 'approvata' ? '<span class="status-unlocked" style="font-size:0.7rem;padding:2px 6px;border-radius:4px;">✓ Approvata</span>' : ''}
                  ${r.stato === 'rifiutata' ? '<span class="status-locked" style="font-size:0.7rem;padding:2px 6px;border-radius:4px;">✕ Rifiutata</span>' : ''}
                </span>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <label style="color: var(--text-muted); font-size: 0.8rem; font-weight: 600;">Pt:</label>
                  <input type="number" id="masterPtEdit-${rid}" value="${Number(r.punti) || 0}" class="form-control" style="width: 75px; padding: 4px 8px; font-weight: 700; font-size: 0.88rem; height: 30px;">
                </div>
              </div>
              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                <button type="button" class="btn-master-approve" style="flex: 1; min-width: 140px; padding: 8px 12px; font-size: 0.84rem; justify-content: center;" onclick="app.approveReport('${rid}')">
                  ✓ ${r.stato === 'approvata' ? 'Riconvalida' : 'Approva Segnalazione'}
                </button>
                <button type="button" class="btn-master-reject" style="flex: 1; min-width: 140px; padding: 8px 12px; font-size: 0.84rem; justify-content: center;" onclick="app.rejectReport('${rid}')">
                  ✕ Non Convalidare
                </button>
              </div>
            </div>
          ` : ''}

          <div class="report-footer">
            <div class="vote-controls">
              <button class="btn-vote ${myVote === 1 ? 'active-up' : ''}" onclick="app.voteReport('${rid}', 1)">
                ▲ Upvote <strong>${r.upvotes || 0}</strong>
              </button>
              <button class="btn-vote ${myVote === -1 ? 'active-down' : ''}" onclick="app.voteReport('${rid}', -1)">
                ▼ Downvote <strong>${r.downvotes || 0}</strong>
              </button>
            </div>
            <div style="font-size: 0.8rem; color: var(--text-dark);">
              ID: #${rid}
            </div>
          </div>

          <!-- SEZIONE COMMENTI & PROPOSTE PUNTEGGI -->
          <div class="report-comments-section">
            <div class="comments-list" id="comments-${rid}">
              ${(r.commenti || []).map(c => `
                <div class="comment-item">
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                    <span class="comment-author">${this.getUserAvatarHtml(c.autore, '16px', '0.85rem')} ${this.escapeHtml(c.autore)}</span>
                    <span class="comment-date">${this.escapeHtml(c.data)}</span>
                  </div>
                  <div class="comment-text">${this.escapeHtml(c.testo)}</div>
                </div>
              `).join('')}
              ${(!r.commenti || r.commenti.length === 0) ? '<p class="no-comments">Nessun commento ancora. Sii il primo a commentare o proporre un punteggio diverso!</p>' : ''}
            </div>
            <div class="comment-input-row">
              <input type="text" class="comment-input" id="commentInput-${rid}" placeholder="Scrivi un commento o proponi un punteggio..." maxlength="200" onkeypress="if(event.key==='Enter') app.addComment('${rid}')">
              <button class="btn-comment-send" onclick="app.addComment('${rid}')" type="button">💬 Invia</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Il feed si aggiorna in tempo reale: conserva il testo che l'utente sta scrivendo
    this.renderPreservingInputs(container, html);
  }

  // Sostituisce l'HTML di un contenitore senza perdere testo digitato e focus degli input
  renderPreservingInputs(container, html) {
    const saved = {};
    container.querySelectorAll('input[id], textarea[id]').forEach(el => {
      if (el.value !== el.defaultValue) saved[el.id] = el.value;
    });
    const active = document.activeElement;
    const activeId = active && container.contains(active) ? active.id : null;
    const selStart = activeId && typeof active.selectionStart === 'number' ? active.selectionStart : null;

    container.innerHTML = html;

    const byId = id => container.querySelector(`[id="${(window.CSS && CSS.escape) ? CSS.escape(id) : id}"]`);
    Object.entries(saved).forEach(([id, value]) => {
      const el = byId(id);
      if (el) el.value = value;
    });
    if (activeId) {
      const el = byId(activeId);
      if (el) {
        el.focus({ preventScroll: true });
        if (selStart !== null) { try { el.setSelectionRange(selStart, selStart); } catch (e) {} }
      }
    }
  }

  openReportPhoto(reportId) {
    const rep = this.findReport(reportId);
    if (!rep) return;
    const foto = this.safeImageUrl(rep.foto);
    if (!foto) return;
    this.openImageLightbox(foto, rep.titolo, rep.autore);
  }

  openImageLightbox(src, title = '', author = '') {
    if (!src) return;
    const imgEl = document.getElementById('lightboxImage');
    const capEl = document.getElementById('lightboxCaption');
    if (imgEl) imgEl.src = src;
    if (capEl) capEl.innerHTML = `<strong>${this.escapeHtml(title)}</strong>${author ? ` • di ${this.escapeHtml(author)}` : ''}`;
    this.openModal('imageLightboxModal');
    this.playSound('click');
  }

  addComment(reportId) {
    if (!this.currentUser) {
      this.showToast("Accedi per inviare commenti!", "danger");
      return;
    }
    const input = document.getElementById(`commentInput-${reportId}`);
    if (!input) return;
    const testo = input.value.trim();
    if (!testo) return;

    const rep = this.findReport(reportId);
    if (!rep) {
      this.showToast("⚠️ Segnalazione non trovata. Ricarica la pagina e riprova.", "danger");
      return;
    }

    const now = new Date();
    const comment = {
      id: `c-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      autore: this.currentUser.username,
      testo,
      data: now.toLocaleDateString('it-IT') + ' ' + now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
    };

    // Ogni commento è un nodo a sé: due persone che commentano insieme non si sovrascrivono più
    const ref = this.dbRef(`fanta_reports/${this.safeKey(rep.id)}/commenti/${comment.id}`);
    input.value = '';
    this.dbWrite(ref && ref.set(comment), "❌ Commento NON inviato! Controlla la connessione e riprova.").then(ok => {
      if (ok) {
        this.playSound('coin');
        this.showToast("💬 Commento pubblicato!", "info");
      } else {
        // Restituisce il testo all'utente così non lo perde
        const again = document.getElementById(`commentInput-${reportId}`);
        if (again && !again.value) again.value = testo;
      }
    });
  }

  voteReport(reportId, voteVal) {
    if (!this.currentUser) return;
    const rep = this.findReport(reportId);
    if (!rep) return;

    const user = this.currentUser.username;
    const prevVote = (rep.voters && rep.voters[user]) || 0;
    const nextVote = prevVote === voteVal ? null : voteVal; // stesso voto = annulla

    // Si scrive solo il proprio voto; i totali vengono calcolati dai votanti
    const ref = this.dbRef(`fanta_reports/${this.safeKey(rep.id)}/voters/${user}`);
    this.dbWrite(ref && ref.set(nextVote));
    this.playSound('click');
  }

  // --- SECTION: MASTER DASHBOARD & 1-CLICK LIVE SCORING ENGINE ---
  renderMasterDashboard() {
    if (!this.currentUser || this.currentUser.role !== 'master') return;

    const reports = this.getData('fanta_reports') || [];
    const pendingReports = reports.filter(r => r.stato === 'in_attesa');
    const container = document.getElementById('masterPendingReportsList');

    if (container) {
      if (pendingReports.length === 0) {
        container.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">Nessuna segnalazione in attesa di approvazione.</p>`;
      } else {
        this.renderPreservingInputs(container, pendingReports.map(r => { const rid = this.jsId(r.id); const foto = this.safeImageUrl(r.foto); return `
          <div class="card" style="margin-bottom: 14px; border: 1.5px solid rgba(245, 158, 11, 0.4);">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 8px;">
              <div>
                <strong style="color: #fff; font-size: 1.05rem;">${this.escapeHtml(r.titolo)}</strong>
                <div style="font-size: 0.78rem; color: var(--text-muted);">
                  Inviata da <strong>${this.escapeHtml(r.autore)}</strong> il ${this.escapeHtml(r.data)} • Personaggio/i: <strong>${this.escapeHtml(r.personaggiNomi || r.personaggioNome)}</strong>
                </div>
              </div>
              <span class="cost-tag" style="color: #34d399; border-color: #34d399;">
                ${Number(r.punti) >= 0 ? '+' + Number(r.punti) : Number(r.punti)} pt
              </span>
            </div>
            <p style="color: var(--text-muted); font-size: 0.88rem; margin-bottom: 12px;">${this.escapeHtml(r.descrizione)}</p>
            ${foto ? `<img src="${this.escapeHtml(foto)}" loading="lazy" style="max-height: 180px; border-radius: 8px; margin-bottom: 12px;" />` : ''}

            <!-- Modifica Punti Master -->
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px; background: rgba(0,0,0,0.3); padding: 8px 12px; border-radius: 8px;">
              <label style="color: #fbbf24; font-size: 0.82rem; font-weight: 700; white-space: nowrap;">✏️ Modifica Punti Master:</label>
              <input type="number" id="masterPtEdit-${rid}" value="${Number(r.punti) || 0}" class="form-control" style="width: 100px; padding: 6px 10px; font-weight: 700;">
              <span style="font-size: 0.75rem; color: var(--text-muted);">(Sovrascrive i pt proposti prima di approvare)</span>
            </div>

            <div class="master-action-row">
              <button class="btn-master-approve" onclick="app.approveReport('${rid}')">
                ✓ Approva e Assegna Punti Automatici
              </button>
              <button class="btn-master-reject" onclick="app.rejectReport('${rid}')">
                ✕ Rifiuta Segnalazione
              </button>
            </div>
          </div>
        `; }).join(''));
      }
    }

    this.renderMasterHalloweenPanel();
    this.renderMasterLiveScoring();
    this.renderMasterUnlockControls();
  }

  // --- SECTION: PANNELLO MASTER SPECIALE EVENTO HALLOWEEN ---
  setHalloweenMode(mode) {
    this.halloweenScoringMode = mode;
    this.renderMasterHalloweenPanel();
  }

  selectHalloweenCollega(collegaId) {
    this.halloweenSelectedCollegaId = collegaId;
    this.renderMasterHalloweenPanel();
  }

  toggleHalloweenMultiCollega(collegaId) {
    const idx = this.halloweenMultiSelectedColleghiIds.indexOf(collegaId);
    if (idx >= 0) {
      this.halloweenMultiSelectedColleghiIds.splice(idx, 1);
    } else {
      this.halloweenMultiSelectedColleghiIds.push(collegaId);
    }
    this.renderMasterHalloweenPanel();
  }

  selectAllHalloweenMulti() {
    this.halloweenMultiSelectedColleghiIds = COLLEGHI.map(c => c.id);
    this.renderMasterHalloweenPanel();
  }

  deselectAllHalloweenMulti() {
    this.halloweenMultiSelectedColleghiIds = [];
    this.renderMasterHalloweenPanel();
  }

  toggleHalloweenThrillerCoach(username) {
    const idx = this.halloweenThrillerSelectedCoaches.indexOf(username);
    if (idx >= 0) {
      this.halloweenThrillerSelectedCoaches.splice(idx, 1);
    } else {
      this.halloweenThrillerSelectedCoaches.push(username);
    }
    this.renderMasterHalloweenPanel();
  }

  selectAllHalloweenThrillerCoaches() {
    const users = (this.getData('fanta_users') || INITIAL_USERS).map(u => u.username);
    this.halloweenThrillerSelectedCoaches = [...users];
    this.renderMasterHalloweenPanel();
  }

  deselectAllHalloweenThrillerCoaches() {
    this.halloweenThrillerSelectedCoaches = [];
    this.renderMasterHalloweenPanel();
  }

  assignHalloweenPoints(charId, ruleId) {
    if (!this.currentUser || this.currentUser.role !== 'master') return;
    const event = typeof CURRENT_EVENT !== 'undefined' ? CURRENT_EVENT : null;
    if (!event) return;

    const allRules = [...event.bonus, ...event.malus];
    const rule = allRules.find(r => r.id === ruleId);
    const charObj = COLLEGHI.find(c => c.id === charId);
    if (!rule || !charObj) return;

    const teams = this.cloneTeams();
    const impactedCoaches = [];

    Object.entries(teams).forEach(([coachName, team]) => {
      if (team.confirmed && team.collega === charId) {
        if (!team.puntiStorico) team.puntiStorico = [];
        team.puntiStorico.push({
          data: new Date().toLocaleDateString('it-IT') + ' ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
          motivo: `🎃 [Halloween] ${charObj.nome}: ${rule.nome}`,
          pt: rule.pt
        });
        impactedCoaches.push(coachName);
      }
    });

    this.commitTeamPoints(teams);

    // Notifica automatica negli esiti della home
    const notices = [];
    notices.unshift({
      id: 'notice-halloween-event-' + Date.now(),
      tipo: 'RISULTATO SEGNALAZIONE',
      icona: '🎃',
      badge: rule.pt >= 0 ? `+${rule.pt} pt Halloween` : `${rule.pt} pt Halloween`,
      titolo: `🎃 Evento Halloween: ${charObj.nome} — ${rule.nome}`,
      data: new Date().toLocaleDateString('it-IT'),
      testo: `Il Master ha convalidato "${rule.nome}" (${rule.desc}) per ${charObj.nome}. ${rule.pt >= 0 ? '+' : ''}${rule.pt} pt assegnati a tutte le squadre che lo schierano (${impactedCoaches.length > 0 ? impactedCoaches.join(', ') : 'Nessuna squadra'}).`
    });
    this.dbPrependToList('fanta_notices', notices[0]);

    this.playSound(rule.pt >= 0 ? 'success' : 'glitch');
    this.showToast(`🎃 Evento assegnato a ${charObj.nome} (${rule.pt >= 0 ? '+' : ''}${rule.pt} pt)! Squadre coinvolte: ${impactedCoaches.length > 0 ? impactedCoaches.join(', ') : 'Nessuna'}`, 'success');
    this.render();
  }

  assignHalloweenPointsMulti(ruleId) {
    if (!this.currentUser || this.currentUser.role !== 'master') return;
    if (!this.halloweenMultiSelectedColleghiIds.length) {
      this.showToast("⚠️ Seleziona almeno un collega con la spunta!", "danger");
      return;
    }
    const event = typeof CURRENT_EVENT !== 'undefined' ? CURRENT_EVENT : null;
    if (!event) return;

    const allRules = [...event.bonus, ...event.malus];
    const rule = allRules.find(r => r.id === ruleId);
    if (!rule) return;

    const teams = this.cloneTeams();
    const impactedCoachesSet = new Set();
    const colleagueNames = [];

    this.halloweenMultiSelectedColleghiIds.forEach(charId => {
      const charObj = COLLEGHI.find(c => c.id === charId);
      if (!charObj) return;
      colleagueNames.push(charObj.nome);

      Object.entries(teams).forEach(([coachName, team]) => {
        if (team.confirmed && team.collega === charId) {
          if (!team.puntiStorico) team.puntiStorico = [];
          team.puntiStorico.push({
            data: new Date().toLocaleDateString('it-IT') + ' ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
            motivo: `🎃 [Halloween] ${charObj.nome}: ${rule.nome}`,
            pt: rule.pt
          });
          impactedCoachesSet.add(coachName);
        }
      });
    });

    this.commitTeamPoints(teams);

    const impactedCoaches = Array.from(impactedCoachesSet);
    const notices = [];
    notices.unshift({
      id: 'notice-halloween-multi-' + Date.now(),
      tipo: 'RISULTATO SEGNALAZIONE',
      icona: '🎃',
      badge: rule.pt >= 0 ? `+${rule.pt} pt Halloween` : `${rule.pt} pt Halloween`,
      titolo: `🎃 Evento Halloween Multiplo: ${colleagueNames.join(', ')} — ${rule.nome}`,
      data: new Date().toLocaleDateString('it-IT'),
      testo: `Il Master ha convalidato "${rule.nome}" per: ${colleagueNames.join(', ')}. ${rule.pt >= 0 ? '+' : ''}${rule.pt} pt assegnati a tutte le squadre che li schierano (${impactedCoaches.length > 0 ? impactedCoaches.join(', ') : 'Nessuna squadra'}).`
    });
    this.dbPrependToList('fanta_notices', notices[0]);

    this.playSound(rule.pt >= 0 ? 'success' : 'glitch');
    this.showToast(`🎃 Bonus/Malus '${rule.nome}' assegnato a ${colleagueNames.length} colleghi!`, 'success');
    this.render();
  }

  assignHalloweenThrillerTeamPoints() {
    if (!this.currentUser || this.currentUser.role !== 'master') return;
    if (!this.halloweenThrillerSelectedCoaches.length) {
      this.showToast("⚠️ Seleziona almeno un allenatore presente al Madween!", "danger");
      return;
    }

    const teams = this.cloneTeams();
    const selectedCoaches = [...this.halloweenThrillerSelectedCoaches];

    selectedCoaches.forEach(coachName => {
      if (!teams[coachName]) {
        teams[coachName] = { confirmed: false, puntiBase: 0, puntiStorico: [] };
      }
      if (!teams[coachName].puntiStorico) teams[coachName].puntiStorico = [];
      teams[coachName].puntiStorico.push({
        data: new Date().toLocaleDateString('it-IT') + ' ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
        motivo: `🎃 [Halloween] Inizio Serata con Thriller di Michael Jackson (Squadra Presente)`,
        pt: 100
      });
    });

    this.commitTeamPoints(teams);

    const notices = [];
    notices.unshift({
      id: 'notice-halloween-thriller-' + Date.now(),
      tipo: 'RISULTATO SEGNALAZIONE',
      icona: '🧟',
      badge: '+100 pt Squadra',
      titolo: `🧟 Speciale Thriller Michael Jackson: +100 pt alle squadre presenti!`,
      data: new Date().toLocaleDateString('it-IT'),
      testo: `La serata al Madween è iniziata con Thriller di Michael Jackson! Il Master ha accreditato +100 pt direttamente nelle squadre dei presenti: ${selectedCoaches.join(', ')}.`
    });
    this.dbPrependToList('fanta_notices', notices[0]);

    this.playSound('success');
    this.showToast(`🧟 Thriller Michael Jackson convalidato! +100 pt accreditati alle squadre di: ${selectedCoaches.join(', ')}`, 'bonus');
    this.render();
  }

  renderMasterAdventDefault(container, event) {
    const days = event.days || [];
    const curDay = this.getAdventDayConfig(this.adventSelectedDay) || days[0];
    if (!curDay) return;
    const unlocked = this.isAdventDayUnlocked(curDay.day);
    const closed = this.isAdventDayClosed(curDay.day);
    const answers = curDay.quiz ? this.getAdventQuizAnswers(curDay.day) : [];

    container.innerHTML = `
      <div class="master-halloween-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <div>
            <h3 style="color:#fbbf24;font-size:1.3rem;font-weight:800;">🎄 Gestione Calendario dell'Avvento</h3>
            <p style="color:#fde68a;font-size:0.86rem;">Sblocca le caselle 1–24, controlla le risposte ai Quiz Lampo e assegna i punti.</p>
          </div>
          <button type="button" class="btn-confirm-squad" style="width:auto;padding:8px 16px;" onclick="app.masterUnlockNextAdventDay()">🔓 Sblocca prossima casella</button>
        </div>

        <label style="display:inline-flex;align-items:center;gap:8px;font-size:0.84rem;color:#fff;margin-bottom:12px;cursor:pointer;">
          <input type="checkbox" ${this.adventNoticeOnUnlock ? 'checked' : ''} onchange="app.toggleAdventNoticeOnUnlock(this.checked)">
          <span>Pubblica automaticamente l'Avviso in Home allo sblocco</span>
        </label>

        <div class="matrix-char-picker" style="margin-bottom:16px;">
          ${days.map(d => {
            const u = this.isAdventDayUnlocked(d.day);
            const c = this.isAdventDayClosed(d.day);
            const sel = d.day === curDay.day;
            return `<button type="button" class="char-chip ${sel ? 'active' : ''}" onclick="app.selectAdventDay(${d.day})" style="${u ? 'border-color:#34d399;' : ''}"><span>${c ? '✅' : u ? '🎄' : '🔒'}</span><span>${d.day}</span></button>`;
          }).join('')}
        </div>

        <div style="background:rgba(0,0,0,0.35);border:1px solid rgba(255,255,255,0.12);padding:14px;border-radius:12px;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
            <strong style="color:#fff;font-size:1.05rem;">${curDay.icon} Casella ${curDay.day} · ${this.escapeHtml(curDay.title)} (${this.escapeHtml(curDay.date)})</strong>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn-recruit" onclick="app.masterToggleAdventDay(${curDay.day}, ${!unlocked})">${unlocked ? '🔒 Richiudi' : '🔓 Sblocca ora'}</button>
              ${unlocked ? `<button type="button" class="btn-recruit" onclick="app.masterToggleAdventDayClosed(${curDay.day}, ${!closed})">${closed ? '↺ Riapri casella' : '✅ Segna risolta'}</button>` : ''}
            </div>
          </div>
          <p style="color:var(--text-muted);font-size:0.85rem;">${this.escapeHtml(curDay.desc)}</p>
        </div>

        ${curDay.quiz ? `
          <div style="background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.35);padding:12px;border-radius:10px;margin-bottom:14px;">
            <strong style="color:#fbbf24;font-size:0.86rem;display:block;margin-bottom:6px;">⚡ Risposte Quiz Lampo (${answers.length})</strong>
            ${answers.length ? answers.map((a, i) => `
              <div style="font-size:0.82rem;color:#fff;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
                <b>${i + 1}° · ${this.escapeHtml(a.username)}</b> <span style="color:#fbbf24;">(${this.escapeHtml(a.timeLabel)})</span>: ${this.escapeHtml(a.text)}
              </div>
            `).join('') : '<div style="font-size:0.8rem;color:var(--text-muted);">Nessuna risposta ancora arrivata.</div>'}
          </div>
        ` : ''}

        ${(curDay.actions || []).map(act => {
          const opts = this.getAdventTargetOptions(act);
          const picked = this.getAdventActionSelection(curDay.day, act);
          return `
            <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:12px;margin-top:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                <strong style="color:${act.pt >= 0 ? '#34d399' : '#f87171'};">${act.pt >= 0 ? '+' : ''}${act.pt} pt · ${this.escapeHtml(act.label)}</strong>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn-recruit" style="padding:3px 9px;font-size:0.75rem;" onclick="app.setAdventActionTargets(${curDay.day}, '${act.id}', ${JSON.stringify(opts.map(o => o.id)).replace(/"/g, '&quot;')})">Tutti</button>
                  <button type="button" class="btn-recruit" style="padding:3px 9px;font-size:0.75rem;" onclick="app.setAdventActionTargets(${curDay.day}, '${act.id}', [])">Nessuno</button>
                </div>
              </div>
              <div class="colleghi-multi-grid" style="margin-bottom:10px;">
                ${opts.map(o => {
                  const on = picked.includes(o.id);
                  return `<label class="collega-multi-label ${on ? 'selected' : ''}" onclick="app.toggleAdventActionTarget(${curDay.day}, '${act.id}', '${this.escapeHtml(o.id)}')">
                    <input type="checkbox" ${on ? 'checked' : ''} style="pointer-events:none;">
                    <span>${o.avatar}</span>
                    <strong style="font-size:0.85rem;">${this.escapeHtml(o.label)}</strong>
                  </label>`;
                }).join('')}
              </div>
              <button type="button" class="btn-confirm-squad" style="padding:9px;" onclick="app.assignAdventActionPoints(${curDay.day}, '${act.id}')">
                Assegna ${act.pt >= 0 ? '+' : ''}${act.pt} pt ai ${picked.length} selezionati
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  renderMasterHalloweenPanel() {
    const container = document.getElementById('masterHalloweenSection');
    if (!container) return;

    const event = typeof CURRENT_EVENT !== 'undefined' ? CURRENT_EVENT : null;
    if (!event || !event.active) {
      container.innerHTML = '';
      return;
    }
    if (event.type === 'advent') {
      this.renderMasterAdventDefault(container, event);
      return;
    }

    const teams = this.getData('fanta_teams') || {};
    const allCoaches = (this.getData('fanta_users') || INITIAL_USERS).map(u => u.username);

    // Per il collega singolo attualmente selezionato
    const currentChar = COLLEGHI.find(c => c.id === this.halloweenSelectedCollegaId) || COLLEGHI[0];
    const owners = [];
    Object.entries(teams).forEach(([cName, team]) => {
      if (team.confirmed && team.collega === currentChar.id) {
        owners.push(cName);
      }
    });

    container.innerHTML = `
      <div class="master-halloween-card">
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 14px;">
          <div>
            <h3 style="color: #fb923c; font-size: 1.3rem; font-weight: 800; display: flex; align-items: center; gap: 8px;">
              <span>🎃</span> Gestione Rapida Evento Halloween
            </h3>
            <p style="color: #fdba74; font-size: 0.86rem;">
              Assegna i bonus/malus del regolamento speciale direttamente agli 11 Colleghi.
            </p>
          </div>
          <span style="background: rgba(249, 115, 22, 0.25); border: 1px solid rgba(249, 115, 22, 0.6); color: #fed7aa; padding: 4px 12px; border-radius: 20px; font-weight: 800; font-size: 0.78rem;">
            🎃 30 & 31 OTTOBRE
          </span>
        </div>

        <!-- Selettore modalità -->
        <div class="master-mode-selector">
          <button type="button" class="master-mode-btn ${this.halloweenScoringMode === 'single' ? 'active' : ''}" onclick="app.setHalloweenMode('single')">
            ⚡ Assegnazione Singola (1 Collega)
          </button>
          <button type="button" class="master-mode-btn ${this.halloweenScoringMode === 'multi' ? 'active' : ''}" onclick="app.setHalloweenMode('multi')">
            👥 Assegnazione Multipla (${this.halloweenMultiSelectedColleghiIds.length} Selezionati)
          </button>
        </div>

        ${this.halloweenScoringMode === 'single' ? `
          <!-- MODALITÀ SINGOLA -->
          <div style="margin-bottom: 12px;">
            <label style="font-size: 0.8rem; text-transform: uppercase; color: var(--text-dark); font-weight: 700;">1. Scegli il Collega:</label>
            <div class="matrix-char-picker" style="margin-top: 6px;">
              ${COLLEGHI.map(c => `
                <button type="button" class="char-chip ${c.id === currentChar.id ? 'active' : ''}" onclick="app.selectHalloweenCollega('${c.id}')">
                  <span>${c.avatar}</span>
                  <span>${c.nome}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div style="background: rgba(0, 0, 0, 0.35); border: 1px solid rgba(255, 255, 255, 0.1); padding: 12px 16px; border-radius: 10px; margin-bottom: 18px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 10px;">
              <span style="font-size: 2rem;">${currentChar.avatar}</span>
              <div>
                <strong style="color: #fff; font-size: 1.1rem;">${currentChar.nome}</strong>
                <div style="font-size: 0.76rem; color: #fbbf24;">Collega Compagno di Banco</div>
              </div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 0.75rem; color: var(--text-dark); text-transform: uppercase;">Schierato in squadra da (${owners.length}):</div>
              <strong style="color: ${owners.length > 0 ? '#34d399' : '#f87171'}; font-size: 0.95rem;">
                ${owners.length > 0 ? owners.join(', ') : 'Nessuna squadra'}
              </strong>
            </div>
          </div>

          <!-- Pulsanti Rapidi Bonus -->
          <div style="margin-bottom: 16px;">
            <label style="font-size: 0.8rem; text-transform: uppercase; color: #34d399; font-weight: 800; display: block; margin-bottom: 8px;">
              2. Clicca un Bonus da assegnare a ${currentChar.nome}:
            </label>
            <div class="halloween-action-grid">
              ${event.bonus.map(b => `
                <button type="button" class="btn-halloween-action bonus-btn" onclick="app.assignHalloweenPoints('${currentChar.id}', '${b.id}')">
                  <span>${b.icon} ${b.nome}</span>
                  <span style="color: #34d399; font-weight: 800;">+${b.pt} pt</span>
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Pulsanti Rapidi Malus -->
          <div style="margin-bottom: 22px;">
            <label style="font-size: 0.8rem; text-transform: uppercase; color: #f87171; font-weight: 800; display: block; margin-bottom: 8px;">
              Oppure clicca un Malus:
            </label>
            <div class="halloween-action-grid">
              ${event.malus.map(m => `
                <button type="button" class="btn-halloween-action malus-btn" onclick="app.assignHalloweenPoints('${currentChar.id}', '${m.id}')">
                  <span>${m.icon} ${m.nome}</span>
                  <span style="color: #f87171; font-weight: 800;">${m.pt} pt</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : `
          <!-- MODALITÀ MULTIPLA -->
          <div style="margin-bottom: 18px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; flex-wrap: wrap; gap: 8px;">
              <label style="font-size: 0.8rem; text-transform: uppercase; color: var(--text-dark); font-weight: 700;">
                1. Spunta i Colleghi che hanno compiuto l'azione:
              </label>
              <div style="display: flex; gap: 8px;">
                <button type="button" class="btn-recruit" style="padding: 4px 10px; font-size: 0.76rem;" onclick="app.selectAllHalloweenMulti()">✓ Tutti</button>
                <button type="button" class="btn-recruit" style="padding: 4px 10px; font-size: 0.76rem; border-color: rgba(239,68,68,0.4); color: #fca5a5;" onclick="app.deselectAllHalloweenMulti()">✕ Nessuno</button>
              </div>
            </div>
            <div class="colleghi-multi-grid">
              ${COLLEGHI.map(c => {
                const isChecked = this.halloweenMultiSelectedColleghiIds.includes(c.id);
                return `
                  <label class="collega-multi-label ${isChecked ? 'selected' : ''}" onclick="app.toggleHalloweenMultiCollega('${c.id}')">
                    <input type="checkbox" ${isChecked ? 'checked' : ''} style="pointer-events: none;">
                    <span>${c.avatar}</span>
                    <strong style="font-size: 0.88rem;">${c.nome}</strong>
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <!-- Pulsanti Rapidi Multipli Bonus -->
          <div style="margin-bottom: 16px;">
            <label style="font-size: 0.8rem; text-transform: uppercase; color: #34d399; font-weight: 800; display: block; margin-bottom: 8px;">
              2. Assegna questo Bonus a TUTTI i colleghi selezionati (${this.halloweenMultiSelectedColleghiIds.length}):
            </label>
            <div class="halloween-action-grid">
              ${event.bonus.map(b => `
                <button type="button" class="btn-halloween-action bonus-btn" onclick="app.assignHalloweenPointsMulti('${b.id}')">
                  <span>${b.icon} ${b.nome}</span>
                  <span style="color: #34d399; font-weight: 800;">+${b.pt} pt</span>
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Pulsanti Rapidi Multipli Malus -->
          <div style="margin-bottom: 22px;">
            <label style="font-size: 0.8rem; text-transform: uppercase; color: #f87171; font-weight: 800; display: block; margin-bottom: 8px;">
              Oppure assegna questo Malus a tutti i selezionati:
            </label>
            <div class="halloween-action-grid">
              ${event.malus.map(m => `
                <button type="button" class="btn-halloween-action malus-btn" onclick="app.assignHalloweenPointsMulti('${m.id}')">
                  <span>${m.icon} ${m.nome}</span>
                  <span style="color: #f87171; font-weight: 800;">${m.pt} pt</span>
                </button>
              `).join('')}
            </div>
          </div>
        `}

        <!-- CARD SPECIALE THRILLER MICHAEL JACKSON -->
        <div style="border-top: 1px dashed rgba(249, 115, 22, 0.4); padding-top: 18px; margin-top: 10px;">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
            <h4 style="color: #fbbf24; font-size: 1.05rem; font-weight: 800; display: flex; align-items: center; gap: 8px;">
              <span>🧟</span> Accredito Squadra: Thriller di Michael Jackson (+100 pt)
            </h4>
            <div style="display: flex; gap: 8px;">
              <button type="button" class="btn-recruit" style="padding: 4px 10px; font-size: 0.76rem;" onclick="app.selectAllHalloweenThrillerCoaches()">✓ Seleziona Tutti i Presenti</button>
              <button type="button" class="btn-recruit" style="padding: 4px 10px; font-size: 0.76rem; border-color: rgba(239,68,68,0.4); color: #fca5a5;" onclick="app.deselectAllHalloweenThrillerCoaches()">✕ Nessuno</button>
            </div>
          </div>
          <p style="color: #cbd5e1; font-size: 0.85rem; margin-bottom: 12px;">
            Seleziona gli allenatori che erano presenti al Madween per accreditare i +100 pt direttamente nella classifica delle loro squadre:
          </p>
          <div class="colleghi-multi-grid" style="margin-bottom: 14px;">
            ${allCoaches.map(cName => {
              const isChecked = this.halloweenThrillerSelectedCoaches.includes(cName);
              const uObj = (this.getData('fanta_users') || INITIAL_USERS).find(u => u.username === cName);
              return `
                <label class="collega-multi-label ${isChecked ? 'selected' : ''}" onclick="app.toggleHalloweenThrillerCoach('${cName}')">
                  <input type="checkbox" ${isChecked ? 'checked' : ''} style="pointer-events: none;">
                  <span>${uObj?.avatar || '👤'}</span>
                  <strong style="font-size: 0.88rem;">${cName}</strong>
                </label>
              `;
            }).join('')}
          </div>
          <button type="button" class="btn-thriller-special" onclick="app.assignHalloweenThrillerTeamPoints()">
            🎵 Assegna +100 pt Thriller alle ${this.halloweenThrillerSelectedCoaches.length} Squadre Selezionate
          </button>
        </div>
      </div>
    `;
  }

  renderMasterLiveScoring() {
    const chipsContainer = document.getElementById('masterScoringCharChips');
    const eventsContainer = document.getElementById('masterScoringEventsGrid');
    const selectedCharInfo = document.getElementById('masterScoringSelectedInfo');
    if (!chipsContainer || !eventsContainer) return;

    const allCharacters = [
      ...DOCENTI.map(d => ({ ...d, tipo: 'Docente' })),
      ...COLLEGHI.map(c => ({ ...c, tipo: 'Collega' }))
    ];

    chipsContainer.innerHTML = allCharacters.map(char => `
      <button type="button" class="char-chip ${char.id === this.scoringSelectedCharId ? 'active' : ''}" onclick="app.selectScoringChar('${char.id}')">
        <span>${char.avatar}</span>
        <span>${char.nome}</span>
      </button>
    `).join('');

    const currentChar = allCharacters.find(c => c.id === this.scoringSelectedCharId) || allCharacters[0];
    if (!currentChar) return;

    const teams = this.getData('fanta_teams') || {};
    const owners = [];
    Object.entries(teams).forEach(([coachName, team]) => {
      if (team.confirmed) {
        if ((team.docenti || []).includes(currentChar.id) || team.collega === currentChar.id) {
          owners.push(coachName);
        }
      }
    });

    if (selectedCharInfo) {
      selectedCharInfo.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; background: rgba(10, 16, 30, 0.8); padding: 12px 16px; border-radius: 8px; border: 1px solid var(--border-color); margin-bottom: 14px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 2rem;">${currentChar.avatar}</span>
            <div>
              <strong style="color: #fff; font-size: 1.1rem;">${currentChar.nome}</strong>
              <div style="font-size: 0.78rem; color: #fbbf24;">${currentChar.tipo} (${currentChar.costoCFA} CFA)</div>
            </div>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 0.75rem; text-transform: uppercase; color: var(--text-dark);">Schierato da (${owners.length} Squadre):</div>
            <strong style="color: ${owners.length > 0 ? '#34d399' : '#f87171'}; font-size: 0.95rem;">
              ${owners.length > 0 ? owners.join(', ') : 'Nessuna squadra confermata'}
            </strong>
          </div>
        </div>
      `;
    }

    let eventsList = [];

    if (currentChar.specificEvents) {
      currentChar.specificEvents.forEach(se => {
        eventsList.push({
          titolo: se.nome,
          desc: se.desc,
          pt: se.pt,
          categoria: 'Specifico Docente'
        });
      });
    }

    if (currentChar.secretRules) {
      currentChar.secretRules.forEach(sr => {
        if (sr.pt !== 0) {
          eventsList.push({
            titolo: sr.desc.split('(')[0],
            desc: sr.desc,
            pt: sr.pt,
            categoria: 'Secret Rule Collega'
          });
        }
      });
    }

    EVENTI_CATALOGO.attivita.forEach(ae => {
      eventsList.push({
        titolo: ae.nome,
        desc: ae.desc,
        pt: ae.pt,
        categoria: 'Attività & Lezioni'
      });
    });

    EVENTI_CATALOGO.campus.forEach(ce => {
      eventsList.push({
        titolo: ce.nome,
        desc: ce.desc,
        pt: ce.pt,
        categoria: 'Vita da Campus'
      });
    });

    eventsContainer.innerHTML = eventsList.map((ev, i) => `
      <button type="button" class="matrix-event-btn" onclick="app.triggerLiveScore('${currentChar.id}', ${i})">
        <div>
          <strong style="display: block; font-size: 0.92rem;">${ev.titolo}</strong>
          <span style="font-size: 0.75rem; color: var(--text-muted); display: block;">${ev.categoria}</span>
        </div>
        <span class="rule-pts ${ev.pt >= 0 ? 'bonus' : 'malus'}" style="font-size: 0.85rem;">
          ${ev.pt >= 0 ? '+' + ev.pt : ev.pt} pt
        </span>
      </button>
    `).join('');

    this.currentMatrixEvents = eventsList;
  }

  selectScoringChar(charId) {
    this.scoringSelectedCharId = charId;
    this.playSound('click');
    this.renderMasterLiveScoring();
  }

  triggerLiveScore(charId, eventIndex) {
    if (!this.currentUser || this.currentUser.role !== 'master') return;

    const event = this.currentMatrixEvents[eventIndex];
    if (!event) return;

    const allCharacters = [...DOCENTI, ...COLLEGHI];
    const charObj = allCharacters.find(c => c.id === charId);
    if (!charObj) return;

    const teams = this.cloneTeams();
    const impactedCoaches = [];

    Object.entries(teams).forEach(([coachName, team]) => {
      if (!team.confirmed) return;

      const hasInDocenti = (team.docenti || []).includes(charId);
      const hasInCollega = (team.collega === charId);

      if (hasInDocenti || hasInCollega) {
        if (!team.puntiStorico) team.puntiStorico = [];
        team.puntiStorico.push({
          data: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
          motivo: `⚡ ${charObj.nome}: ${event.titolo}`,
          pt: event.pt
        });
        impactedCoaches.push(coachName);
      }
    });

    this.commitTeamPoints(teams);
    this.playSound(event.pt >= 0 ? 'coin' : 'glitch');

    if (impactedCoaches.length > 0) {
      this.showToast(`⚡ ${charObj.nome} (${event.pt >= 0 ? '+' : ''}${event.pt} pt) accreditato a: ${impactedCoaches.join(', ')}!`, 'bonus');
    } else {
      this.showToast(`⚡ Evento ${charObj.nome} registrato (${event.pt >= 0 ? '+' : ''}${event.pt} pt), ma nessuna squadra confermata possiede questo personaggio.`, 'info');
    }

    this.render();
  }

  renderMasterUnlockControls() {
    const selUnlock = document.getElementById('masterUnlockCoachSelect');
    if (!selUnlock) return;

    const teams = this.getData('fanta_teams') || {};
    const confirmedCoaches = Object.keys(teams).filter(c => teams[c].confirmed);

    if (confirmedCoaches.length === 0) {
      selUnlock.innerHTML = '<option value="">Nessuna squadra confermata</option>';
    } else {
      selUnlock.innerHTML = confirmedCoaches.map(c => `
        <option value="${c}">${c}</option>
      `).join('');
    }
  }

  masterUnlockCoach() {
    if (!this.currentUser || this.currentUser.role !== 'master') return;
    const selUnlock = document.getElementById('masterUnlockCoachSelect');
    const coachName = selUnlock.value;
    if (!coachName) return;

    const teams = this.getData('fanta_teams') || {};
    if (teams[coachName]) {
      const ref = this.dbRef(`fanta_teams/${coachName}/confirmed`);
      this.dbWrite(ref && ref.set(false)).then(ok => {
        if (!ok) return;
        this.playSound('click');
        this.showToast(`🔓 Squadra di ${coachName} sbloccata! L'allenatore può ora effettuare le modifiche richieste.`, 'info');
        this.render();
      });
    }
  }

  approveReport(reportId) {
    if (!this.currentUser || this.currentUser.role !== 'master') return;

    const found = this.findReport(reportId);
    if (!found) return;
    const rep = { ...found };

    // Una nuova approvazione accredita di nuovo i punti: chiedi conferma per evitare doppi accrediti
    if (found.stato === 'approvata' && !confirm(`⚠️ Questa segnalazione è già stata approvata.\nRiconvalidandola i punti verranno accreditati UNA SECONDA VOLTA alle squadre.\n\nVuoi continuare?`)) {
      return;
    }

    // Lettura eventuale punteggio modificato dal Master (da Bacheca Social o Pannello Master)
    // (lo stesso campo esiste sia in Bacheca che nel Pannello: vale quello effettivamente modificato)
    const editInputs = Array.from(document.querySelectorAll(`[id="masterPtEdit-${this.jsId(rep.id)}"]`));
    const edited = editInputs.find(inp => inp.value !== '' && inp.value !== inp.defaultValue) || editInputs.find(inp => inp.value !== '');
    if (edited) {
      const parsed = parseInt(edited.value, 10);
      if (!isNaN(parsed)) rep.punti = parsed;
    }

    rep.stato = 'approvata';
    const repRef = this.dbRef(`fanta_reports/${this.safeKey(rep.id)}`);
    this.dbWrite(repRef && repRef.update({ stato: 'approvata', punti: rep.punti }));

    // Supporto sia singolo personaggio che multi-personaggi
    const targetCharIds = Array.isArray(rep.personaggiIds) && rep.personaggiIds.length > 0
      ? rep.personaggiIds
      : [rep.personaggioId].filter(Boolean);

    const teams = this.cloneTeams();
    const impactedCoaches = [];

    Object.entries(teams).forEach(([coachName, team]) => {
      if (!team.confirmed) return;

      const hasChar = targetCharIds.some(charId => 
        (team.docenti || []).includes(charId) || team.collega === charId
      );

      if (hasChar) {
        if (!team.puntiStorico) team.puntiStorico = [];
        team.puntiStorico.push({
          data: new Date().toLocaleDateString('it-IT'),
          motivo: `${rep.personaggiNomi || rep.personaggioNome}: ${rep.titolo} (Approvata dal Master)`,
          pt: rep.punti
        });
        impactedCoaches.push(coachName);
      }
    });

    this.commitTeamPoints(teams);

    // Auto-pubblicazione avviso ufficiale in Home
    const notices = [];
    notices.unshift({
      id: 'notice-approved-' + Date.now(),
      tipo: 'RISULTATO SEGNALAZIONE',
      icona: '✅',
      badge: 'Approvata',
      titolo: `✅ Segnalazione Approvata: ${rep.personaggiNomi || rep.personaggioNome}`,
      data: new Date().toLocaleDateString('it-IT'),
      testo: `Il Master ha approvato: "${rep.titolo}" (${rep.punti >= 0 ? '+' : ''}${rep.punti} pt). Punti accreditati alle squadre con: ${rep.personaggiNomi || rep.personaggioNome}.`
    });
    this.dbPrependToList('fanta_notices', notices[0]);

    this.playSound('success');
    this.showToast(`✅ Segnalazione approvata! Punti accreditati a: ${impactedCoaches.length > 0 ? impactedCoaches.join(', ') : 'Nessuna squadra ha questo personaggio'}`, 'success');

    this.render();
  }

  rejectReport(reportId) {
    if (!this.currentUser || this.currentUser.role !== 'master') return;

    const found = this.findReport(reportId);
    if (!found) return;
    const rep = { ...found, stato: 'rifiutata' };

    const repRef = this.dbRef(`fanta_reports/${this.safeKey(rep.id)}`);
    this.dbWrite(repRef && repRef.update({ stato: 'rifiutata' }));

    // Auto-pubblicazione avviso ufficiale in Home
    const notices = [];
    notices.unshift({
      id: 'notice-rejected-' + Date.now(),
      tipo: 'RISULTATO SEGNALAZIONE',
      icona: '❌',
      badge: 'Non Convalidata',
      titolo: `❌ Segnalazione Non Convalidata: ${rep.personaggiNomi || rep.personaggioNome}`,
      data: new Date().toLocaleDateString('it-IT'),
      testo: `Il Master ha esaminato e non convalidato: "${rep.titolo}". Nessun punto assegnato.`
    });
    this.dbPrependToList('fanta_notices', notices[0]);

    this.playSound('click');
    this.showToast(`Segnalazione #${reportId} rifiutata.`, 'info');
    this.render();
  }

  // --- FORM HANDLERS (SOLO CREDENZIALI NOME UTENTE E PASSWORD) ---
  setupLoginForm() {
    const manualForm = document.getElementById('formManualLogin');
    if (manualForm) {
      manualForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const u = document.getElementById('loginUsername').value.trim();
        const p = document.getElementById('loginPassword').value.trim();
        const users = this.getData('fanta_users') || INITIAL_USERS;

        const found = users.find(x => x.username.toLowerCase() === u.toLowerCase() && x.password === p);

        if (found) {
          this.setActiveUser(found.username);
          this.closeAllModals();
          manualForm.reset();
        } else {
          this.playSound('glitch');
          this.showToast("❌ Credenziali non valide! Verifica nome utente e password.", "danger");
        }
      });
    }
  }

  // --- MULTI-CHARACTER PICKER (SEGNALAZIONI) ---
  renderReportCharPicker() {
    const container = document.getElementById('reportCharPickerMulti');
    const hiddenInput = document.getElementById('reportSelectedCharsHidden');
    if (!container) return;

    if (!Array.isArray(this._selectedReportCharIds)) {
      this._selectedReportCharIds = [];
    }

    const allChars = [
      ...DOCENTI.map(d => ({ ...d, tipo: 'Docente' })),
      ...COLLEGHI.map(c => ({ ...c, tipo: 'Collega' }))
    ];

    container.innerHTML = allChars.map(c => {
      const isSelected = this._selectedReportCharIds.includes(c.id);
      return `
        <button type="button" class="char-chip-pill ${isSelected ? 'active' : ''}" onclick="app.toggleReportChar('${c.id}')">
          <span>${c.avatar}</span>
          <span>${c.nome}</span>
          <span class="chip-check">✓</span>
        </button>
      `;
    }).join('');

    if (hiddenInput) {
      hiddenInput.value = this._selectedReportCharIds.join(',');
    }
  }

  toggleReportChar(charId) {
    if (!Array.isArray(this._selectedReportCharIds)) {
      this._selectedReportCharIds = [];
    }
    const idx = this._selectedReportCharIds.indexOf(charId);
    if (idx >= 0) {
      this._selectedReportCharIds.splice(idx, 1);
    } else {
      this._selectedReportCharIds.push(charId);
    }
    this.renderReportCharPicker();
  }

  setupReportForm() {
    const btnOpen = document.getElementById('btnOpenNewReportModal');
    if (btnOpen) {
      btnOpen.addEventListener('click', () => {
        if (!this.isUserTeamConfirmed() && this.currentUser.role !== 'master') {
          this.showToast("🔒 Devi prima confermare la tua Squadra per inviare segnalazioni!", "danger");
          return;
        }
        this._selectedReportCharIds = [];
        this.removeReportPhotoUpload();
        this.renderReportCharPicker();
        this.openModal('newReportModal');
      });
    }

    const selEvent = document.getElementById('reportEventoSelect');
    if (selEvent) {
      let evHtml = '<option value="" data-pts="0">-- Seleziona Evento da Regolamento (oppure scrivi sotto) --</option>';
      optHtmlGroup: {
        evHtml += '<optgroup label="Attività & Lezioni">';
        EVENTI_CATALOGO.attivita.forEach(e => {
          evHtml += `<option value="${e.nome}" data-pts="${e.pt}">[+${e.pt}pt] ${e.nome}</option>`;
        });
        evHtml += '</optgroup><optgroup label="Vita da Campus">';
        EVENTI_CATALOGO.campus.forEach(e => {
          evHtml += `<option value="${e.nome}" data-pts="${e.pt}">[${e.pt > 0 ? '+' : ''}${e.pt}pt] ${e.nome}</option>`;
        });
        evHtml += '</optgroup>';
      }
      selEvent.innerHTML = evHtml;

      selEvent.addEventListener('change', () => {
        const selectedOpt = selEvent.options[selEvent.selectedIndex];
        const pts = selectedOpt.getAttribute('data-pts');
        const ptsInput = document.getElementById('reportPuntiInput');
        if (ptsInput && pts && pts !== '0') ptsInput.value = pts;
      });
    }

    const form = document.getElementById('formNewReport');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const titolo = document.getElementById('reportTitoloInput').value.trim();
        const desc = document.getElementById('reportDescInput').value.trim();
        const catSelect = document.getElementById('reportEventoSelect');
        const catVal = catSelect.value || document.getElementById('reportCustomCatInput').value.trim() || 'Evento Straordinario';
        const punti = parseInt(document.getElementById('reportPuntiInput').value, 10) || 20;
        const fotoUrlInput = document.getElementById('reportFotoUrlInput');
        const fotoUrl = fotoUrlInput ? fotoUrlInput.value.trim() : '';
        if (this._submittingReport) return; // evita doppi invii
        if (fotoUrl && !this.reportUploadedPhoto && !this.safeImageUrl(fotoUrl)) {
          this.showToast("⚠️ Il link della foto non è valido (deve iniziare con https://).", "danger");
          return;
        }
        const fotoFinal = this.reportUploadedPhoto || fotoUrl || null;

        if (!this._selectedReportCharIds || this._selectedReportCharIds.length === 0) {
          this.showToast("⚠️ Seleziona almeno un personaggio coinvolto!", "danger");
          return;
        }

        if (!titolo || !desc) {
          this.showToast("⚠️ Compila tutti i campi obbligatori!", "danger");
          return;
        }

        const allChars = [...DOCENTI, ...COLLEGHI];
        const selectedObjs = this._selectedReportCharIds.map(id => allChars.find(c => c.id === id)).filter(Boolean);
        const joinedNames = selectedObjs.map(c => c.nome).join(', ');
        const firstId = this._selectedReportCharIds[0];

        const newRep = {
          id: 'rep-' + Date.now(),
          titolo,
          descrizione: desc,
          personaggioId: firstId,
          personaggioNome: joinedNames,
          personaggiIds: [...this._selectedReportCharIds],
          personaggiNomi: joinedNames,
          categoria: catVal,
          punti,
          autore: this.currentUser.username,
          data: new Date().toLocaleDateString('it-IT') + ' ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
          foto: fotoFinal,
          stato: 'in_attesa',
          // Ora "del server": da qui partono i 30 minuti per modificarla
          creataAt: (window.firebase && firebase.database && firebase.database.ServerValue)
            ? firebase.database.ServerValue.TIMESTAMP
            : this.serverNow(),
          upvotes: 1,
          downvotes: 0,
          voters: { [this.currentUser.username]: 1 }
        };

        // Scrittura atomica del solo nuovo report: la conferma arriva solo quando Firebase lo ha salvato
        const submitBtn = form.querySelector('[type="submit"]');
        const submitHtml = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = '⏳ Invio in corso...'; }
        this._submittingReport = true;
        const ref = this.dbRef(`fanta_reports/${newRep.id}`);
        this.dbWrite(ref && ref.set(newRep), "❌ Segnalazione NON inviata! Controlla la connessione e riprova (i dati inseriti sono ancora nel modulo).").then(ok => {
          this._submittingReport = false;
          if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = submitHtml; }
          if (!ok) return;
          this.playSound('success');
          this.closeAllModals();
          form.reset();
          this.removeReportPhotoUpload();
          this._selectedReportCharIds = [];
          this.showToast("🚀 Segnalazione inviata con successo! In attesa di approvazione Master.", "success");
          this.switchTab('social');
        });
      });
    }
  }

  // --- CARICAMENTO FOTO DA GALLERIA O FOTOCAMERA ---
  // Le foto stanno dentro il database e ogni apertura dell'app le scarica tutte:
  // si rimpiccioliscono (lato lungo 720px, JPEG 0.7) per pesare circa la metà di prima.
  compressPhotoFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) { reject(new Error('not-image')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read-failed'));
      reader.onload = (loadEvent) => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode-failed'));
        img.onload = () => {
          const maxDim = 720;
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.7));
        };
        img.src = loadEvent.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  handleReportPhotoUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    this.compressPhotoFile(file).then(dataUrl => {
      this.reportUploadedPhoto = dataUrl;
      const previewContainer = document.getElementById('reportPhotoPreviewContainer');
      const previewImg = document.getElementById('reportPhotoPreviewImg');
      if (previewImg && previewContainer) {
        previewImg.src = dataUrl;
        previewContainer.style.display = 'block';
      }
      this.playSound('click');
      this.showToast("📸 Foto caricata con successo!", "success");
    }).catch(() => {
      this.showToast("⚠️ Seleziona un file immagine valido!", "danger");
    });
  }

  removeReportPhotoUpload() {
    this.reportUploadedPhoto = null;
    const fileInput = document.getElementById('reportPhotoFileInput');
    if (fileInput) fileInput.value = '';
    const previewContainer = document.getElementById('reportPhotoPreviewContainer');
    const previewImg = document.getElementById('reportPhotoPreviewImg');
    if (previewContainer) previewContainer.style.display = 'none';
    if (previewImg) previewImg.src = '';
  }

  // ============================================================
  // MODIFICA DELLA SEGNALAZIONE (ENTRO 30 MINUTI) E FOTO AGGIUNTE DOPO
  // ============================================================
  // Regole:
  // - testo e punti li cambia solo l'autore, entro 30 minuti e finché è "in attesa";
  //   la modifica azzera i voti degli altri (resta solo quello dell'autore);
  // - una foto si può AGGIUNGERE sempre (autore o Master) se la segnalazione non ne ha:
  //   i voti restano; SOSTITUIRLA o TOGLIERLA solo dentro la finestra dei 30 minuti
  //   (e allora i voti si azzerano, perché cambia la prova che gli altri hanno giudicato).
  // Ogni salvataggio è una transazione: se nel frattempo il Master ha deciso,
  // o il tempo è finito, la modifica non passa.

  reportCreatedAt(rep) {
    return Number(rep && rep.creataAt) || this.idTimestamp(rep && rep.id);
  }

  reportEditDeadline(rep) {
    const t = this.reportCreatedAt(rep);
    return t ? t + FantaApp.REPORT_EDIT_MS : 0;
  }

  canEditReport(rep, graceMs = 0) {
    if (!rep || !this.currentUser || rep.autore !== this.currentUser.username) return false;
    if (rep.stato !== 'in_attesa') return false;
    const end = this.reportEditDeadline(rep);
    return !!end && this.serverNow() <= end + graceMs;
  }

  canAddReportPhoto(rep) {
    if (!rep || !this.currentUser || this.safeImageUrl(rep.foto)) return false;
    return rep.autore === this.currentUser.username || this.currentUser.role === 'master';
  }

  // "14:32" (ora locale del telefono, ma calcolata dall'ora del server)
  reportEditDeadlineLabel(rep) {
    const end = this.reportEditDeadline(rep) - (this._serverTimeOffset || 0);
    const d = new Date(end);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  // Voti dati da altri (il voto automatico dell'autore non conta)
  countOthersVotes(rep) {
    const voters = (rep && rep.voters) || {};
    return Object.entries(voters).filter(([u, v]) => u !== rep.autore && (v === 1 || v === -1)).length;
  }

  // Voti azzerati: resta solo quello dell'autore
  resetReportVotes(next, cur) {
    const own = cur.voters && cur.voters[cur.autore];
    next.voters = (own === 1 || own === -1) ? { [cur.autore]: own } : null;
    next.upvotes = own === 1 ? 1 : 0;
    next.downvotes = own === -1 ? 1 : 0;
  }

  openEditReport(reportId) {
    const rep = this.findReport(reportId);
    if (!rep) return;
    if (!this.canEditReport(rep)) {
      this.playSound('glitch');
      this.showToast(rep.stato !== 'in_attesa'
        ? "🔒 Il Master ha già deciso: la segnalazione non si può più modificare."
        : "⏰ Sono passati 30 minuti: la segnalazione non si può più modificare.", "danger");
      this.render();
      return;
    }
    this._editReportId = rep.id;
    this._editReportPhoto = undefined; // undefined = foto invariata, null = tolta, stringa = nuova
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('editReportTitoloInput', rep.titolo || '');
    setVal('editReportDescInput', rep.descrizione || '');
    setVal('editReportPuntiInput', Number(rep.punti) || 0);
    const fileInput = document.getElementById('editReportPhotoFileInput');
    if (fileInput) fileInput.value = '';
    this.paintEditReportPhoto(this.safeImageUrl(rep.foto));
    const deadline = document.getElementById('editReportDeadline');
    if (deadline) deadline.textContent = this.reportEditDeadlineLabel(rep);
    const votes = this.countOthersVotes(rep);
    const warn = document.getElementById('editReportVotesWarning');
    if (warn) {
      warn.textContent = votes
        ? `Se cambi testo, punti o una foto già messa, ${votes === 1 ? "l'unico voto già dato verrà azzerato" : `i ${votes} voti già dati verranno azzerati`} e tutti potranno votare di nuovo.`
        : 'Nessuno ha ancora votato: puoi modificare senza perdere voti.';
    }
    this.openModal('editReportModal');
  }

  paintEditReportPhoto(src) {
    const box = document.getElementById('editReportPhotoPreviewContainer');
    const img = document.getElementById('editReportPhotoPreviewImg');
    const addLabel = document.getElementById('editReportPhotoBtnLabel');
    if (img) img.src = src || '';
    if (box) box.style.display = src ? 'block' : 'none';
    if (addLabel) addLabel.textContent = src ? 'Cambia foto' : 'Aggiungi foto';
  }

  handleEditReportPhoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    this.compressPhotoFile(file).then(dataUrl => {
      this._editReportPhoto = dataUrl;
      this.paintEditReportPhoto(dataUrl);
      this.playSound('click');
    }).catch(() => this.showToast("⚠️ Seleziona un file immagine valido!", "danger"));
  }

  removeEditReportPhoto() {
    this._editReportPhoto = null;
    const fileInput = document.getElementById('editReportPhotoFileInput');
    if (fileInput) fileInput.value = '';
    this.paintEditReportPhoto('');
  }

  saveReportEdit() {
    if (this._savingReportEdit) return;
    const rep = this.findReport(this._editReportId);
    const me = this.currentUser && this.currentUser.username;
    if (!rep || !me) return;
    const titolo = (document.getElementById('editReportTitoloInput').value || '').trim();
    const desc = (document.getElementById('editReportDescInput').value || '').trim();
    const punti = parseInt(document.getElementById('editReportPuntiInput').value, 10);
    if (!titolo || !desc) {
      this.showToast("⚠️ Titolo e racconto non possono restare vuoti!", "danger");
      return;
    }
    if (isNaN(punti)) {
      this.showToast("⚠️ Scrivi i punti proposti (un numero, anche negativo).", "danger");
      return;
    }
    const newPhoto = this._editReportPhoto;
    const stamp = this.serverNow();
    let outcome = 'nulla';
    let clearedVotes = 0;

    const btn = document.getElementById('editReportSaveBtn');
    const btnHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ Salvataggio...'; }
    this._savingReportEdit = true;

    const ref = this.dbRef(`fanta_reports/${this.safeKey(rep.id)}`);
    this.dbWrite(ref && ref.transaction(cur => {
      if (!cur) return cur; // dati non ancora in memoria: Firebase riprova con quelli veri
      if (cur.autore !== me) { outcome = 'autore'; return; }
      if (cur.stato !== 'in_attesa') { outcome = 'deciso'; return; }
      // 2 minuti di margine per chi ha aperto la modifica poco prima della scadenza
      if (!this.canEditReport(cur, FantaApp.REPORT_EDIT_GRACE_MS)) { outcome = 'tempo'; return; }
      const curPhoto = this.safeImageUrl(cur.foto) ? cur.foto : null;
      const textChanged = cur.titolo !== titolo || (cur.descrizione || '') !== desc || Number(cur.punti) !== punti;
      const photoChanged = newPhoto !== undefined && (newPhoto || null) !== curPhoto;
      if (!textChanged && !photoChanged) { outcome = 'nulla'; return; }
      outcome = 'ok';
      clearedVotes = 0;
      const next = { ...cur };
      if (photoChanged) {
        next.foto = newPhoto || null;
        next.fotoAggiuntaAt = newPhoto ? stamp : null;
      }
      // Aggiungere la prima foto non tocca i voti; cambiare testo, punti o una foto già vista sì
      if (textChanged || (photoChanged && curPhoto)) {
        clearedVotes = this.countOthersVotes(cur);
        next.titolo = titolo;
        next.descrizione = desc;
        next.punti = punti;
        this.resetReportVotes(next, cur);
        next.modificataAt = stamp;
        next.modifiche = (Number(cur.modifiche) || 0) + 1;
      }
      return next;
    }), "❌ Modifica NON salvata! Controlla la connessione e riprova (il testo è ancora nel modulo).").then(res => {
      this._savingReportEdit = false;
      if (btn) { btn.disabled = false; btn.innerHTML = btnHtml; }
      if (!res) return;
      if (res.committed && outcome === 'ok') {
        this.playSound('success');
        this.closeAllModals();
        this._editReportId = null;
        this._editReportPhoto = undefined;
        this.showToast(clearedVotes
          ? `✏️ Segnalazione modificata! ${clearedVotes === 1 ? 'Il voto già dato è stato azzerato' : `I ${clearedVotes} voti già dati sono stati azzerati`}: si vota di nuovo.`
          : "✏️ Segnalazione modificata!", "success");
        this.render();
        return;
      }
      const msg = {
        nulla: ["Non hai cambiato niente.", "info"],
        deciso: ["🔒 Il Master ha appena deciso: la modifica non è stata salvata.", "danger"],
        tempo: ["⏰ Tempo scaduto: sono passati più di 30 minuti, la modifica non è stata salvata.", "danger"],
        autore: ["⛔ Puoi modificare solo le tue segnalazioni.", "danger"]
      }[outcome] || ["❌ Modifica NON salvata. Riprova.", "danger"];
      if (outcome !== 'nulla') this.playSound('glitch');
      this.showToast(msg[0], msg[1]);
      if (outcome === 'nulla') this.closeAllModals();
      else if (outcome !== 'autore') { this.closeAllModals(); this.render(); }
    });
  }

  // "Aggiungi foto" su una segnalazione che non ne ha (autore o Master, in ogni momento)
  addReportPhoto(reportId, e) {
    const input = e && e.target;
    const file = input && input.files && input.files[0];
    if (!file) return;
    const rep = this.findReport(reportId);
    const me = this.currentUser && this.currentUser.username;
    const isMaster = this.currentUser && this.currentUser.role === 'master';
    if (input) input.value = '';
    if (!rep || !me || !this.canAddReportPhoto(rep)) return;
    if (this._addingPhotoFor) return;
    this._addingPhotoFor = rep.id;
    this.showToast("⏳ Sto caricando la foto...", "info");
    this.compressPhotoFile(file).then(dataUrl => {
      const stamp = this.serverNow();
      let outcome = 'ok';
      const ref = this.dbRef(`fanta_reports/${this.safeKey(rep.id)}`);
      return this.dbWrite(ref && ref.transaction(cur => {
        if (!cur) return cur;
        if (!(cur.autore === me || isMaster)) { outcome = 'autore'; return; }
        if (this.safeImageUrl(cur.foto)) { outcome = 'presente'; return; }
        outcome = 'ok';
        return { ...cur, foto: dataUrl, fotoAggiuntaAt: stamp };
      }), "❌ Foto NON caricata! Controlla la connessione e riprova.").then(res => {
        if (!res) return;
        if (res.committed && outcome === 'ok') {
          this.playSound('success');
          this.showToast("📸 Foto aggiunta alla segnalazione!", "success");
        } else if (outcome === 'presente') {
          this.showToast("📸 Nel frattempo è già stata aggiunta una foto.", "info");
        } else {
          this.showToast("⛔ Puoi aggiungere foto solo alle tue segnalazioni.", "danger");
        }
        this.render();
      });
    }).catch(() => {
      this.showToast("⚠️ Seleziona un file immagine valido!", "danger");
    }).then(() => { this._addingPhotoFor = null; });
  }

  // ============================================================
  // PWA & SISTEMA NOTIFICHE TELEFONO / BROWSER (100% GRATUITO)
  // ============================================================
  initPwa() {
    if ('serviceWorker' in navigator) {
      const register = () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
          console.log('[PWA] Service Worker registrato con successo:', reg.scope);
          reg.update().catch(() => {});
        }).catch(err => {
          console.warn('[PWA] Registrazione Service Worker non riuscita:', err);
        });
      };
      if (document.readyState === 'complete') register();
      else window.addEventListener('load', register);

      // Click su una notifica con l'app già aperta: il Service Worker chiede di aprire la sezione giusta
      navigator.serviceWorker.addEventListener('message', (event) => {
        const data = event.data || {};
        if (data.type === 'open-tab' && data.tab) this.openTabFromLink(data.tab);
      });
    }

    // Apertura da notifica/link con #sezione (es. quizshow.html#social)
    window.addEventListener('hashchange', () => this.openTabFromLink(location.hash.replace('#', '')));
    if (location.hash) setTimeout(() => this.openTabFromLink(location.hash.replace('#', '')), 600);

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      const pwaBtn = document.getElementById('drawerPwaInstallBtn');
      if (pwaBtn) pwaBtn.style.display = 'inline-flex';
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      const pwaBtn = document.getElementById('drawerPwaInstallBtn');
      if (pwaBtn) pwaBtn.style.display = 'none';
      this.showToast("📲 Fanta-Accademia installata nella schermata Home!", "success");
    });
  }

  promptPwaInstall() {
    if (this.deferredPrompt) {
      this.deferredPrompt.prompt();
      this.deferredPrompt.userChoice.then((choiceResult) => {
        if (choiceResult.outcome === 'accepted') {
          this.showToast("📲 Fanta-Accademia aggiunta alla schermata Home!", "success");
        }
        this.deferredPrompt = null;
      });
    } else {
      this.openModal('pwaInstallModal');
    }
  }

  openTabFromLink(tab) {
    const valid = ['home', 'squadra', 'regolamento', 'secret', 'personaggi', 'soffiate', 'master', 'classifica', 'social', 'evento'];
    if (!tab || !valid.includes(tab) || !this.currentUser) return;
    if (this.currentTab !== tab) this.switchTab(tab);
  }

  updateNotificationButtonState() {
    const btn = document.getElementById('drawerNotifBtn');
    const icon = document.getElementById('drawerNotifIcon');
    const label = document.getElementById('drawerNotifLabel');
    if (!btn || !label) return;

    btn.style.opacity = '1';

    if (!('Notification' in window)) {
      const isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
      if (icon) icon.innerText = '📲';
      label.innerText = isIos ? 'Installa per Notifiche' : 'Guida Notifiche Telefono';
      btn.style.borderColor = 'rgba(245, 158, 11, 0.45)';
      btn.style.color = '#fbbf24';
      return;
    }

    if (Notification.permission === 'granted') {
      if (icon) icon.innerText = '🔔';
      label.innerText = 'Notifiche Attive';
      btn.style.borderColor = 'rgba(16, 185, 129, 0.45)';
      btn.style.color = '#34d399';
    } else if (Notification.permission === 'denied') {
      if (icon) icon.innerText = '🔕';
      label.innerText = 'Notifiche Bloccate (Guida)';
      btn.style.borderColor = 'rgba(239, 68, 68, 0.45)';
      btn.style.color = '#f87171';
    } else {
      if (icon) icon.innerText = '🔔';
      label.innerText = 'Attiva Notifiche Telefono';
      btn.style.borderColor = 'rgba(139, 92, 246, 0.35)';
      btn.style.color = 'var(--text-light)';
    }
  }

  async toggleNotifications() {
    if (!('Notification' in window)) {
      this.openModal('pwaInstallModal');
      return;
    }

    if (Notification.permission === 'granted') {
      this.showToast("🔔 Le notifiche sono già attive sul tuo dispositivo!", "info");
      this.sendSystemNotification("🔔 Fanta-Accademia 2026", "Le notifiche sono già configurate e attive!", "./quizshow.html", "test-notif");
      return;
    }

    if (Notification.permission === 'denied') {
      this.openModal('pwaInstallModal');
      this.showToast("🔕 Le notifiche sono bloccate nel browser. Consulta la guida per sbloccarle.", "danger");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      this.updateNotificationButtonState();
      if (permission === 'granted') {
        this.playSound('success');
        this.showToast("✅ Notifiche attivate con successo!", "success");
        this.sendSystemNotification(
          "🔔 Fanta-Accademia 2026",
          "Riceverai notifiche sul telefono per nuove segnalazioni, commenti ed esiti del Master!",
          "./quizshow.html",
          "welcome-notif"
        );
      } else {
        this.showToast("⚠️ Permesso notifiche non concesso. Apri la guida per info.", "info");
        this.openModal('pwaInstallModal');
      }
    } catch (e) {
      console.warn("Errore richiesta permesso notifiche", e);
      this.openModal('pwaInstallModal');
    }
  }

  sendSystemNotification(title, body, url = './quizshow.html', tag = 'fanta') {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const options = {
      body,
      tag: tag || 'fanta-notif-' + Date.now(),
      renotify: true,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      data: { url }
    };

    const fallback = () => {
      try { new Notification(title, options); } catch (e) { console.warn('[Notifiche] Impossibile mostrare la notifica', e); }
    };

    // Su smartphone (Android Chrome, iPhone con app installata) la notifica DEVE passare dal Service Worker.
    // Prima si usava serviceWorker.ready, che senza sw.js restava in attesa per sempre: nessuna notifica partiva.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(reg => {
        if (reg) return reg.showNotification(title, options);
        fallback();
      }).catch(err => {
        console.warn('[Push Notification SW error]', err);
        fallback();
      });
    } else {
      fallback();
    }
  }

  handleFirebaseRealtimeNotification(key, val) {
    if (!val) return;
    const esc = (t) => this.escapeHtml(t);
    const me = this.currentUser ? this.currentUser.username : null;
    const isMaster = !!(this.currentUser && this.currentUser.role === 'master');

    if (key === 'fanta_reports') {
      const currentList = this.toList(val);
      if (!this._prevReportsSnapshot) {
        this._prevReportsSnapshot = currentList;
        return;
      }
      const prevById = new Map(this._prevReportsSnapshot.map(r => [r.id, r]));

      currentList.forEach(rep => {
        if (!rep || !rep.id) return;
        const old = prevById.get(rep.id);

        // 1. Nuove segnalazioni pubblicate da altri
        if (!old) {
          if (rep.autore !== me) {
            this.sendSystemNotification(
              "📸 Nuova Segnalazione!",
              `${rep.autore} ha pubblicato: "${rep.titolo}" (${rep.personaggiNomi || rep.personaggioNome || 'Personaggio'})`,
              "./quizshow.html#social",
              "rep-" + rep.id
            );
            this.showToast(`📸 Nuova segnalazione pubblicata da <b>${esc(rep.autore)}</b>: ${esc(rep.titolo)}`, 'info');
            this.playSound('coin');
          }
          return;
        }

        // 2. Segnalazione approvata dal Master (nessuna notifica per i rifiuti, come richiesto dal Master)
        if (old.stato !== rep.stato && rep.stato === 'approvata' && !isMaster) {
          this.sendSystemNotification(
            "🎉 Segnalazione Approvata!",
            `Il Master ha approvato: "${rep.titolo}" (${Number(rep.punti) >= 0 ? '+' : ''}${rep.punti}pt)`,
            "./quizshow.html#social",
            "rep-status-" + rep.id
          );
          this.showToast(`🎉 Segnalazione convalidata dal Master: <b>${esc(rep.titolo)}</b> (${Number(rep.punti) >= 0 ? '+' : ''}${esc(rep.punti)}pt)`, 'success');
          this.playSound('success');
        }

        // 3. Nuovi commenti (confronto per id, non per numero: nessun commento perso o duplicato)
        const oldIds = new Set(this.normalizeComments(old.commenti).map(c => c.id || `${c.autore}|${c.data}|${c.testo}`));
        this.normalizeComments(rep.commenti).forEach(comm => {
          const cid = comm.id || `${comm.autore}|${comm.data}|${comm.testo}`;
          if (oldIds.has(cid) || comm.autore === me) return;
          this.sendSystemNotification(
            "💬 Nuovo Commento!",
            `${comm.autore} su "${rep.titolo}": "${comm.testo}"`,
            "./quizshow.html#social",
            "comment-" + cid
          );
          this.showToast(`💬 Nuovo commento di <b>${esc(comm.autore)}</b> su "${esc(rep.titolo)}"`, 'info');
          this.playSound('click');
        });
      });

      this._prevReportsSnapshot = currentList;
    }

    if (key === 'fanta_notices') {
      const currentList = this.toList(val);
      if (!this._prevNoticesSnapshot) {
        this._prevNoticesSnapshot = currentList;
        return;
      }
      const prevIds = new Set(this._prevNoticesSnapshot.map(n => n && n.id));
      currentList.forEach(notice => {
        if (!notice || !notice.id || prevIds.has(notice.id)) return;
        // Avvisi diretti del Master (gli esiti automatici sono già notificati sopra); il Master non notifica se stesso
        if (notice.tipo !== 'RISULTATO SEGNALAZIONE' && !isMaster) {
          this.sendSystemNotification(
            "📢 Avviso del Master!",
            `${notice.titolo}: ${notice.testo}`,
            "./quizshow.html#home",
            "notice-" + notice.id
          );
          this.showToast(`📢 Nuovo avviso in Home: <b>${esc(notice.titolo)}</b>`, 'info');
          this.playSound('coin');
        }
      });
      this._prevNoticesSnapshot = currentList;
      if (this._appReady) setTimeout(() => this.checkAndShowNewNotices(), 300);
    }

    if (key === 'fanta_tips') {
      const currentList = this.toList(val);
      if (!this._prevTipsSnapshot) {
        this._prevTipsSnapshot = currentList;
        return;
      }
      const prevIds = new Set(this._prevTipsSnapshot.map(t => t && t.id));
      currentList.forEach(tip => {
        if (!tip || !tip.id || prevIds.has(tip.id)) return;
        // Notifica SOLO a chi ha Martina in squadra (il Master non notifica se stesso)
        const teams = this.getData('fanta_teams') || {};
        const myTeam = me ? teams[me] : null;
        const hasMartina = myTeam && myTeam.confirmed && myTeam.collega === 'collega-martina';
        if (hasMartina && !isMaster) {
          this.sendSystemNotification(
            "👑 Nuova Soffiata del Master!",
            `Nuovo suggerimento segreto per chi ha Martina in squadra: "${tip.titolo}"`,
            "./quizshow.html#soffiate",
            "tip-" + tip.id
          );
          this.showToast(`👑 Nuova Soffiata del Master: <b>${esc(tip.titolo)}</b>`, 'bonus');
          this.playSound('success');
        }
      });
      this._prevTipsSnapshot = currentList;
    }
  }

  // --- STRUMENTI DI SICUREZZA & BACKUP DATABASE (PANNELLO MASTER) ---
  downloadDatabaseBackup() {
    if (!this.currentUser || this.currentUser.role !== 'master') {
      this.showToast("Accesso riservato al Master!", "danger");
      return;
    }
    const backupData = {
      timestamp: new Date().toISOString(),
      dateFormatted: new Date().toLocaleString('it-IT'),
      exportedBy: this.currentUser.username,
      fanta_teams: this.getData('fanta_teams'),
      fanta_reports: this.getData('fanta_reports'),
      fanta_notices: this.getData('fanta_notices'),
      fanta_tips: this.getData('fanta_tips'),
      fanta_profiles: this.getData('fanta_profiles')
    };

    const jsonStr = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_fanta_accademia_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.playSound('success');
    this.showToast("📥 Backup completo scaricato con successo sul tuo dispositivo!", "success");
  }

  restoreDatabaseBackup(inputEl) {
    if (!this.currentUser || this.currentUser.role !== 'master') {
      this.showToast("Accesso riservato al Master!", "danger");
      return;
    }
    const file = inputEl.files && inputEl.files[0];
    if (!file) return;

    if (!confirm("⚠️ SEI SICURA DI VOLER RIPRISTINARE I DATI DA QUESTO FILE?\nTutti i dati attuali di squadre, punti e post verranno sovrascritti con quelli del backup selezionato.")) {
      inputEl.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        const keys = ['fanta_teams', 'fanta_reports', 'fanta_notices', 'fanta_tips', 'fanta_profiles'];
        keys.forEach(k => {
          if (data[k] !== undefined) {
            this.saveData(k, data[k]);
          }
        });
        this.playSound('success');
        this.showToast("✅ Dati ripristinati con successo dal backup!", "success");
        this.render();
      } catch (err) {
        console.error("Errore ripristino backup", err);
        this.showToast("❌ Errore nel file di backup JSON! Verifica che sia un file valido.", "danger");
      }
      inputEl.value = '';
    };
    reader.readAsText(file);
  }

  // --- MASTER DIRECT EVENT HANDLER ---
  setupMasterDirectEventForm() {
    const selChar = document.getElementById('directEventCharSelect');
    if (selChar) {
      let optHtml = '<option value="">-- Seleziona Personaggio Coinvolto --</option>';
      optHtml += '<optgroup label="Docenti">';
      DOCENTI.forEach(d => {
        optHtml += `<option value="${d.id}">${d.avatar} ${d.nome} (${d.costoCFA} CFA)</option>`;
      });
      optHtml += '</optgroup><optgroup label="Colleghi">';
      COLLEGHI.forEach(c => {
        optHtml += `<option value="${c.id}">${c.avatar} ${c.nome} (${c.costoCFA} CFA)</option>`;
      });
      optHtml += '</optgroup>';
      selChar.innerHTML = optHtml;
    }

    const form = document.getElementById('formMasterDirectEvent');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!this.currentUser || this.currentUser.role !== 'master') return;

        const charId = document.getElementById('directEventCharSelect').value;
        const titolo = document.getElementById('directEventTitleInput').value.trim();
        const punti = parseInt(document.getElementById('directEventPointsInput').value, 10);
        const desc = document.getElementById('directEventDescInput').value.trim();

        if (!charId || !titolo || isNaN(punti) || !desc) {
          this.showToast("⚠️ Compila tutti i campi obbligatori!", "danger");
          return;
        }

        const allChars = [...DOCENTI, ...COLLEGHI];
        const charObj = allChars.find(c => c.id === charId);
        if (!charObj) return;

        const teams = this.cloneTeams();
        const impactedCoaches = [];

        Object.entries(teams).forEach(([coachName, team]) => {
          if (!team.confirmed) return;
          const hasInDocenti = (team.docenti || []).includes(charId);
          const hasInCollega = (team.collega === charId);

          if (hasInDocenti || hasInCollega) {
            if (!team.puntiStorico) team.puntiStorico = [];
            team.puntiStorico.push({
              data: new Date().toLocaleDateString('it-IT'),
              motivo: `⚡ [Master] ${charObj.nome}: ${titolo}`,
              pt: punti
            });
            impactedCoaches.push(coachName);
          }
        });

        this.commitTeamPoints(teams);

        // Pubblica automaticamente avviso in Home (senza passare dalla bacheca)
        const notices = [];
        notices.unshift({
          id: 'notice-direct-' + Date.now(),
          tipo: punti >= 0 ? 'IMPREVISTO SETTIMANALE' : 'MALUS UFFICIALE',
          icona: punti >= 0 ? '⚡' : '💥',
          badge: punti >= 0 ? `+${punti} pt` : `${punti} pt`,
          titolo: `⚡ ${titolo} (${charObj.nome})`,
          data: new Date().toLocaleDateString('it-IT'),
          testo: `${desc} — ${punti >= 0 ? '+' : ''}${punti} pt accreditati a tutte le squadre che schierano ${charObj.nome}.`
        });
        this.dbPrependToList('fanta_notices', notices[0]);

        this.playSound(punti >= 0 ? 'success' : 'glitch');
        form.reset();
        this.showToast(`⚡ Evento Master pubblicato! Punti (${punti >= 0 ? '+' : ''}${punti} pt) assegnati a: ${impactedCoaches.length > 0 ? impactedCoaches.join(', ') : 'Nessuna squadra'} e pubblicato in Home!`, 'success');
        this.render();
      });
    }
  }

  setupNoticeForm() {
    const form = document.getElementById('formNewNotice');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!this.currentUser || this.currentUser.role !== 'master') return;

        const tipo = document.getElementById('noticeTipoSelect').value;
        const titolo = document.getElementById('noticeTitoloInput').value.trim();
        const testo = document.getElementById('noticeTestoInput').value.trim();

        let icona = '📢';
        if (tipo.includes('IMPREVISTO')) icona = '⚡';
        if (tipo.includes('LORE')) icona = '👁️';

        const notices = [];
        notices.unshift({
          id: 'notice-' + Date.now(),
          tipo,
          icona,
          badge: 'Nuovo',
          titolo,
          data: new Date().toLocaleDateString('it-IT'),
          testo
        });

        this.dbPrependToList('fanta_notices', notices[0]);
        this.playSound('success');
        this.showToast("📢 Avviso pubblicato in Home!", "success");
        form.reset();
        this.renderHome();
      });
    }
  }

  setupTipForm() {
    const form = document.getElementById('formNewTip');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!this.currentUser || this.currentUser.role !== 'master') return;

        const titolo = document.getElementById('tipTitoloInput').value.trim();
        const testo = document.getElementById('tipTestoInput').value.trim();

        const tips = [];
        tips.unshift({
          id: Date.now(),
          titolo,
          data: new Date().toLocaleDateString('it-IT'),
          testo
        });

        this.dbPrependToList('fanta_tips', tips[0]);
        this.playSound('success');
        this.showToast("👑 Soffiata Master aggiunta!", "success");
        form.reset();
        this.renderMasterTips();
      });
    }
  }

  setupManualPointsForm() {
    const selCoach = document.getElementById('manualCoachSelect');
    if (selCoach) {
      selCoach.innerHTML = INITIAL_USERS.map(u => `
        <option value="${u.username}">${u.avatar} ${u.username}</option>
      `).join('');
    }

    const form = document.getElementById('formManualPoints');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!this.currentUser || this.currentUser.role !== 'master') return;

        const coach = document.getElementById('manualCoachSelect').value;
        const pts = parseInt(document.getElementById('manualPointsInput').value, 10);
        const motivo = document.getElementById('manualMotivoInput').value.trim();

        const teams = this.cloneTeams();
        if (!teams[coach]) {
          teams[coach] = { confirmed: false, puntiBase: 0, puntiStorico: [] };
        }
        if (!teams[coach].puntiStorico) teams[coach].puntiStorico = [];

        teams[coach].puntiStorico.push({
          data: new Date().toLocaleDateString('it-IT'),
          motivo: `👑 Assegnazione Master: ${motivo}`,
          pt: pts
        });

        this.commitTeamPoints(teams);
        this.playSound('success');
        this.showToast(`Punti assegnati a ${coach} (${pts >= 0 ? '+' : ''}${pts} pt)`, 'success');
        form.reset();
        this.render();
      });
    }
  }

  // --- USER PROFILE & GRAPHIC CUSTOMIZATION ---
  getUserProfile(username) {
    const profiles = this.getData('fanta_profiles') || {};
    return profiles[username] || {};
  }

  saveUserProfile(partial) {
    if (!this.currentUser) return;
    // Aggiorna solo il profilo dell'utente (prima veniva riscritto il nodo di TUTTI i profili)
    const ref = this.dbRef(`fanta_profiles/${this.currentUser.username}`);
    return this.dbWrite(ref && ref.update(partial));
  }

  getUserAvatarHtml(username, size = '28px', fontSize = '1.3rem') {
    const prof = this.getUserProfile(username);
    const users = this.getData('fanta_users') || INITIAL_USERS;
    const u = users.find(x => x.username === username);
    const defaultAvatar = u?.avatar || '👤';

    if (this.safeImageUrl(prof.avatarPhoto)) {
      return `<img src="${this.escapeHtml(this.safeImageUrl(prof.avatarPhoto))}" alt="${this.escapeHtml(username)}" style="width:${size};height:${size};border-radius:50%;object-fit:cover;vertical-align:middle;display:inline-block;border:1.5px solid var(--primary);box-shadow:0 0 6px var(--primary-glow);" />`;
    }

    const emoji = prof.avatarEmoji || defaultAvatar;
    return `<span style="font-size:${fontSize};vertical-align:middle;display:inline-flex;align-items:center;justify-content:center;line-height:1;">${this.escapeHtml(emoji)}</span>`;
  }

  applyUserPalette(username) {
    if (window.FantaTheme) window.FantaTheme.syncFromProfile(this.getUserProfile(username));
    const prof = this.getUserProfile(username);
    const paletteId = prof.paletteId || 'default';
    const palettes = typeof COLOR_PALETTES !== 'undefined' ? COLOR_PALETTES : [];
    const p = palettes.find(x => x.id === paletteId || (paletteId === 'viola' && x.id === 'default')) || palettes[0];
    if (!p || !p.vars) return;

    const root = document.documentElement;
    Object.entries(p.vars).forEach(([k, v]) => {
      root.style.setProperty(k, v);
    });
  }

  setUserPalette(paletteId) {
    this.saveUserProfile({ paletteId });
    this.applyUserPalette(this.currentUser.username);
    this.renderUserProfile('userProfilePanel');
    const modalBody = document.getElementById('profileModalBody');
    if (modalBody && document.getElementById('profileModal')?.classList.contains('active')) {
      this.renderUserProfile('profileModalBody');
    }
    const palettes = typeof COLOR_PALETTES !== 'undefined' ? COLOR_PALETTES : [];
    const p = palettes.find(x => x.id === paletteId || (paletteId === 'viola' && x.id === 'default'));
    this.showToast(`🎨 Tema "${p?.nome || paletteId}" applicato con successo!`, 'success');
  }

  setProfileEmoji(emoji) {
    this.saveUserProfile({ avatarEmoji: emoji, avatarPhoto: null });
    this.renderHeader();
    this.renderUserProfile('userProfilePanel');
    const modalBody = document.getElementById('profileModalBody');
    if (modalBody && document.getElementById('profileModal')?.classList.contains('active')) {
      this.renderUserProfile('profileModalBody');
    }
    this.renderLeaderboard();
    this.showToast(`😀 Avatar aggiornato con emoji ${emoji}!`, 'success');
  }

  handleProfilePhotoUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      this.showToast("⚠️ File troppo grande (max 5MB)", "danger");
      return;
    }

    const reader = new FileReader();
    reader.onload = (evt) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 140;
        let w = img.width;
        let h = img.height;
        if (w > h) {
          if (w > maxDim) { h = Math.round((h * maxDim) / w); w = maxDim; }
        } else {
          if (h > maxDim) { h = Math.round((w * maxDim) / h); h = maxDim; }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

        this.saveUserProfile({ avatarPhoto: dataUrl, avatarEmoji: null });
        this.renderHeader();
        this.renderUserProfile('userProfilePanel');
        const modalBody = document.getElementById('profileModalBody');
        if (modalBody && document.getElementById('profileModal')?.classList.contains('active')) {
          this.renderUserProfile('profileModalBody');
        }
        this.renderLeaderboard();
        this.showToast("📷 Foto profilo salvata e sincronizzata con successo!", "success");
      };
      img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
  }

  removeProfilePhoto() {
    this.saveUserProfile({ avatarPhoto: null });
    this.renderHeader();
    this.renderUserProfile('userProfilePanel');
    const modalBody = document.getElementById('profileModalBody');
    if (modalBody && document.getElementById('profileModal')?.classList.contains('active')) {
      this.renderUserProfile('profileModalBody');
    }
    this.renderLeaderboard();
    this.showToast("Foto profilo rimossa. Ripristinato avatar standard.", "info");
  }

  openProfileModal() {
    if (!this.currentUser) return;
    this.renderUserProfile('profileModalBody');
    this.openModal('profileModal');
  }

  renderUserProfile(containerId = 'userProfilePanel') {
    const container = document.getElementById(containerId);
    if (!container) return;
    if (!this.currentUser) {
      container.innerHTML = '';
      return;
    }

    const prof = this.getUserProfile(this.currentUser.username);
    const currentPaletteId = prof.paletteId || 'default';
    const normalizedPaletteId = currentPaletteId === 'viola' ? 'default' : currentPaletteId;
    const palettes = typeof COLOR_PALETTES !== 'undefined' ? COLOR_PALETTES : [];
    const quickEmojis = ['👑', '🎨', '🎭', '🦊', '🐱', '☕', '🍷', '⚽', '🚀', '💎', '🌸', '⚡', '🕶️', '🎀', '📚'];

    const avatarPreviewHtml = this.safeImageUrl(prof.avatarPhoto)
      ? `<img src="${this.escapeHtml(this.safeImageUrl(prof.avatarPhoto))}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`
      : `<span style="font-size:2.8rem;">${prof.avatarEmoji || this.currentUser.avatar || '👤'}</span>`;

    container.innerHTML = `
      <div class="profile-panel-card">
        <h3 style="color:#fff;font-size:1.2rem;margin-bottom:6px;display:flex;align-items:center;gap:8px;">
          <span>👤</span> Profilo & Personalizzazione Grafica
        </h3>
        <p style="color:var(--text-muted);font-size:0.86rem;margin-bottom:18px;">
          Personalizza il tuo avatar (carica una foto o scegli un'emoji) e seleziona il colore della tua interfaccia.
        </p>

        <!-- Avatar Row -->
        <div class="profile-avatar-row">
          <div class="profile-avatar-display">
            ${avatarPreviewHtml}
          </div>
          <div style="flex:1;min-width:200px;">
            <div style="font-weight:700;color:#fff;font-size:1rem;margin-bottom:4px;">
              ${this.escapeHtml(this.currentUser.username)}
              <span class="user-badge-role ${this.currentUser.role === 'master' ? 'role-master' : 'role-coach'}" style="margin-left:6px;">
                ${this.currentUser.role === 'master' ? '👑 Master' : 'Allenatore'}
              </span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;">
              <label class="btn-upload-file">
                📷 Carica Foto Profilo
                <input type="file" accept="image/*" style="display:none;" onchange="app.handleProfilePhotoUpload(event)">
              </label>
              ${prof.avatarPhoto ? `
                <button type="button" class="btn-recruit" style="padding:7px 12px;font-size:0.8rem;border-color:rgba(239,68,68,0.5);color:#fca5a5;" onclick="app.removeProfilePhoto()">
                  ✕ Rimuovi Foto
                </button>
              ` : ''}
            </div>

            <!-- Quick Emojis -->
            <div style="margin-top:12px;">
              <span style="font-size:0.75rem;color:var(--text-dark);text-transform:uppercase;font-weight:700;">Oppure scegli un'emoji rapida:</span>
              <div class="emoji-quick-grid">
                ${quickEmojis.map(em => `
                  <button type="button" class="emoji-quick-btn" onclick="app.setProfileEmoji('${em}')" title="${em}">
                    ${em}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- Palette Theme Row -->
        <div style="border-top:1px solid rgba(255,255,255,0.08);padding-top:16px;margin-top:10px;">
          <label class="form-label" style="font-weight:700;color:#fff;">🎨 Tavolozza Colori Tema Personale</label>
          <div class="palette-grid">
            ${palettes.map(p => {
              const isActive = p.id === normalizedPaletteId;
              const primaryColor = p.vars['--primary'] || '#8b5cf6';
              return `
                <button type="button" class="palette-card-btn ${isActive ? 'active' : ''}" onclick="app.setUserPalette('${p.id}')" style="border-color:${isActive ? primaryColor : 'rgba(255,255,255,0.1)'}">
                  <span class="palette-color-preview" style="background:${primaryColor};"></span>
                  <div style="display:flex;align-items:center;gap:4px;font-size:0.88rem;font-weight:700;">
                    <span>${p.emoji}</span>
                    <span>${this.escapeHtml(p.nome)}</span>
                  </div>
                  ${isActive ? '<span style="font-size:0.7rem;color:#34d399;font-weight:800;">● ATTIVO</span>' : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }
}

// Finestra per modificare una propria segnalazione, e margine per chi ha aperto la modifica all'ultimo
FantaApp.REPORT_EDIT_MS = 30 * 60 * 1000;
FantaApp.REPORT_EDIT_GRACE_MS = 2 * 60 * 1000;

// Global instance initiation
let app = null;
window.addEventListener('DOMContentLoaded', () => {
  app = new (window.FantaAppClass || FantaApp)();
  window.app = app;
});
