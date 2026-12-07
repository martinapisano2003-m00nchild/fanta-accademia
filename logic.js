/* Quiz Show: logica pura (nessun accesso al DOM). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QSLogic = api;
})(typeof window !== 'undefined' ? window : this, function () {
  const SITUATIONS_FALLBACK = 'niente_di_nuovo';

  function toArray(v) {
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object') return Object.values(v);
    return [];
  }

  function teamPoints(team) {
    return toArray(team && team.puntiStorico).reduce((acc, h) => acc + ((h && h.pt) || 0), (team && team.puntiBase) || 0);
  }

  function computeStandings(users, teams) {
    teams = teams || {};
    const rows = toArray(users).map(u => {
      const team = teams[u.username];
      return {
        username: u.username,
        role: u.role,
        avatar: u.avatar,
        points: teamPoints(team),
        confirmed: !!(team && team.confirmed),
        team
      };
    });
    rows.sort((a, b) => b.points - a.points);
    rows.forEach((r, i) => { r.rank = i + 1; });
    return rows;
  }

  function voteTally(voters) {
    let yes = 0, no = 0;
    Object.values(voters || {}).forEach(v => {
      if (v === 1) yes++;
      else if (v === -1) no++;
    });
    return { yes, no };
  }

  function voteThreshold(userCount) {
    return Math.floor(userCount / 2) + 1;
  }

  function voteStatus(voters, userCount) {
    const { yes, no } = voteTally(voters);
    const threshold = voteThreshold(userCount);
    return { yes, no, threshold, missing: Math.max(0, threshold - yes), reached: yes >= threshold };
  }

  function visitDelta(baseline, current) {
    if (!baseline) return { pointsDelta: 0, rankDelta: 0 };
    return {
      pointsDelta: current.points - baseline.points,
      rankDelta: baseline.rank - current.rank
    };
  }

  function hostSituation(s) {
    if (s.isMaster) return 'master';
    if (!s.confirmed) return 'squadra_da_confermare';
    if (s.rankDelta > 0) return 'salito';
    if (s.rankDelta < 0) return 'sceso';
    if (s.pointsDelta > 0) return 'punti_guadagnati';
    if (s.pointsDelta < 0) return 'punti_persi';
    if (s.pendingVotes > 0) return 'voti_in_attesa';
    if (s.rank === 1) return 'primo';
    if (s.total > 1 && s.rank === s.total) return 'ultimo';
    return SITUATIONS_FALLBACK;
  }

  // FNV-1a 32 bit
  function hashString(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function pickHostLine(linesBySituation, situation, seed) {
    const map = linesBySituation || {};
    let list = map[situation];
    if (!Array.isArray(list) || !list.length) list = map[SITUATIONS_FALLBACK];
    if (!Array.isArray(list) || !list.length) return '';
    return list[hashString(seed) % list.length];
  }

  function fillLine(template, vars) {
    vars = vars || {};
    return String(template).replace(/\{(nome|posizione|punti|delta|voti)\}/g, (m, k) =>
      Object.prototype.hasOwnProperty.call(vars, k) && vars[k] != null ? String(vars[k]) : m);
  }

  function stripLeadingEmoji(text) {
    return String(text).replace(/^[\p{Extended_Pictographic}️‍\s]+/u, '');
  }

  function formatPoints(n) {
    if (!n) return '0';
    const grouped = String(Math.abs(Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n > 0 ? '+' : '−') + grouped;
  }

  // Quanto va trascinata la scheda per contare come voto (px): il 30% della larghezza, tra 80 e 140
  function swipeDistance(width) {
    return Math.max(80, Math.min(140, (Number(width) || 0) * 0.3));
  }

  // Esito di un trascinamento: 1 = sì (destra), -1 = no (sinistra), 0 = la scheda torna al suo posto.
  // dx in px, velocity in px/ms (con segno) misurata alla fine del gesto: uno scatto veloce conta anche se corto.
  function swipeOutcome(dx, velocity, width) {
    dx = Number(dx) || 0;
    velocity = Number(velocity) || 0;
    const far = Math.abs(dx) >= swipeDistance(width);
    const flick = Math.abs(dx) >= 40 && Math.abs(velocity) >= 0.5 && (velocity > 0) === (dx > 0);
    return far || flick ? (dx > 0 ? 1 : -1) : 0;
  }

  return {
    swipeDistance, swipeOutcome,
    computeStandings, voteTally, voteThreshold, voteStatus, visitDelta,
    hostSituation, pickHostLine, fillLine, stripLeadingEmoji, formatPoints
  };
});
