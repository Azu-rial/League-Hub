// Transfer Market: renders /api/transactions. Pure functions first (testable), DOM wiring at the bottom.
(function (root) {
  var TYPES = {
    signed:       { label: 'HERE WE GO',  cls: 'signed',   group: 'signed',   verb: 'joins' },
    released:     { label: 'RELEASED',    cls: 'released', group: 'released', verb: 'released by' },
    demand:       { label: 'DEMAND',      cls: 'demand',   group: 'demand',   verb: 'demands to leave' },
    manager:      { label: 'NEW MANAGER', cls: 'club',     group: 'club',     verb: 'appointed Manager of' },
    promoted:     { label: 'PROMOTED',    cls: 'club',     group: 'club',     verb: 'promoted to Assistant Manager at' },
    disbanded:    { label: 'DISBANDED',   cls: 'demand',   group: 'club',     verb: 'has been disbanded' },
    'owner-left': { label: 'OWNER LEFT',  cls: 'released', group: 'club',     verb: 'Manager left the server' }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function initials(n) {
    var parts = String(n || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
    var s = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] || '?').slice(0, 2);
    return s.toUpperCase();
  }
  // signings that follow a demand/release of the same player (within 12h) get a "from" club
  function annotate(list) {
    var sorted = list.slice().sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
    var last = {};
    sorted.forEach(function (t) {
      var k = t.playerId || String(t.player).toLowerCase();
      if (t.type === 'signed' && !t.reverted) {
        var l = last[k];
        if (l && new Date(t.ts) - new Date(l.ts) <= 12 * 3600e3 && l.team !== t.team) t.from = l.team;
        last[k] = null;
      } else if (t.type === 'demand' || t.type === 'released') last[k] = { team: t.team, ts: t.ts };
    });
    return list;
  }
  function summary(list) {
    var c = { signed: 0, released: 0, demand: 0, club: 0 }, clubs = {}, dem = {};
    list.forEach(function (t) {
      var ty = TYPES[t.type]; if (!ty || t.reverted) return;
      c[ty.group]++;
      if (t.type === 'signed') clubs[t.team] = (clubs[t.team] || 0) + 1;
      if (t.type === 'demand') dem[t.player] = (dem[t.player] || 0) + 1;
    });
    var top = function (o) { var b = null; Object.keys(o).forEach(function (k) { if (!b || o[k] > o[b]) b = k; }); return b ? { name: b, n: o[b] } : null; };
    return { counts: c, busiest: top(clubs), mostDemanded: top(dem) };
  }
  function filterList(list, st) {
    var q = String(st.q || '').trim().toLowerCase();
    return list.filter(function (t) {
      var ty = TYPES[t.type]; if (!ty) return false;
      if (st.type && st.type !== 'all' && ty.group !== st.type) return false;
      if (st.team && t.teamId !== st.team && t.from !== st.teamName) return false;
      if (q && (String(t.player) + ' ' + t.team + ' ' + (t.roblox || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function dayKey(ts) { var d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dayLabel(ts, now) {
    var d = new Date(ts), n = now ? new Date(now) : new Date();
    var diff = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function timeLabel(ts) { return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); }
  function chip(name, teamsByName) {
    var t = teamsByName[name]; if (!name) return '';
    var logo = t && t.logoUrl ? '<img src="' + esc(t.logoUrl) + '" alt="" loading="lazy">' : '<i style="background:' + esc((t && t.color) || '#8b5cf6') + '"></i>';
    return '<span class="club">' + logo + esc(name) + '</span>';
  }
  function cardHTML(t, teamsByName) {
    var ty = TYPES[t.type]; if (!ty) return '';
    var team = teamsByName[t.team] || {}, color = team.color || '#8b5cf6';
    var label = t.reverted ? 'REVERTED' : ty.label, cls = t.reverted ? 'reverted' : ty.cls;
    var line;
    if (t.type === 'disbanded') line = chip(t.team, teamsByName) + ' <span class="verb">' + esc(ty.verb) + '</span>';
    else if (t.type === 'owner-left') line = '<span class="verb">' + esc(ty.verb) + ' of</span> ' + chip(t.team, teamsByName);
    else if (t.type === 'signed' && t.from) line = chip(t.from, teamsByName) + '<span class="arrow">&rarr;</span>' + chip(t.team, teamsByName);
    else line = '<span class="verb">' + esc(ty.verb) + '</span> ' + chip(t.team, teamsByName);
    var name = t.type === 'disbanded' ? t.team : t.player;
    return '<article class="tx ' + cls + '" style="--team:' + esc(color) + '">' +
      '<div class="ava">' + esc(initials(name)) + '</div>' +
      '<div class="main"><div class="top"><span class="badge ' + cls + '">' + label + '</span><time>' + esc(timeLabel(t.ts)) + '</time></div>' +
      '<h3>' + esc(name) + (t.roblox ? ' <small>@' + esc(t.roblox) + '</small>' : '') + '</h3>' +
      '<p class="line">' + line + '</p>' +
      (t.note ? '<p class="note">' + esc(t.note) + '</p>' : '') + '</div>' +
      (t.cap ? '<div class="cap" title="Roster after this move"><b>' + esc(t.cap) + '</b>/23</div>' : '') + '</article>';
  }
  function feedHTML(list, teamsByName, now) {
    if (!list.length) return '<div class="empty">No moves match your filters.</div>';
    var sorted = list.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); }), out = [], cur = null;
    sorted.forEach(function (t) {
      var k = dayKey(t.ts);
      if (k !== cur) { cur = k; out.push('<h2 class="day">' + esc(dayLabel(t.ts, now)) + '</h2>'); }
      out.push(cardHTML(t, teamsByName));
    });
    return out.join('');
  }
  var api = { TYPES: TYPES, esc: esc, initials: initials, annotate: annotate, summary: summary, filterList: filterList, dayLabel: dayLabel, cardHTML: cardHTML, feedHTML: feedHTML };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TransferMarket = api;

  // ---- page wiring
  if (typeof document === 'undefined' || !document.getElementById('feed')) return;
  var $ = function (id) { return document.getElementById(id); };
  var state = { type: 'all', team: '', teamName: '', q: '' }, data = null, teamsByName = {};
  function tile(n, label, sub) { return '<div class="tile"><b>' + esc(n) + '</b><span>' + esc(label) + '</span>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</div>'; }
  function paint() {
    var list = filterList(data.transactions, state);
    $('feed').innerHTML = feedHTML(list, teamsByName);
    $('count').textContent = list.length + ' move' + (list.length === 1 ? '' : 's');
  }
  function boot(d) {
    data = d; annotate(data.transactions);
    data.teams.forEach(function (t) { teamsByName[t.name] = t; });
    var s = summary(data.transactions);
    $('tiles').innerHTML = tile(s.counts.signed, 'Signings') + tile(s.counts.released, 'Releases') + tile(s.counts.demand, 'Demands') +
      tile(s.busiest ? s.busiest.name : '-', 'Busiest club', s.busiest ? s.busiest.n + ' signings' : '') +
      tile(s.mostDemanded ? s.mostDemanded.name : '-', 'Most demands', s.mostDemanded ? s.mostDemanded.n + ' demands' : '');
    $('team').innerHTML = '<option value="">All clubs</option>' + data.teams.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('');
    paint();
  }
  document.querySelectorAll('[data-type]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.type = b.getAttribute('data-type');
      document.querySelectorAll('[data-type]').forEach(function (x) { x.classList.toggle('on', x === b); });
      paint();
    });
  });
  $('team').addEventListener('change', function (e) { state.team = e.target.value; state.teamName = (data.teams.filter(function (t) { return t.id === state.team; })[0] || {}).name || ''; paint(); });
  $('q').addEventListener('input', function (e) { state.q = e.target.value; paint(); });
  fetch('/api/transactions').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(boot)
    .catch(function () { $('feed').innerHTML = '<div class="empty">Could not load the transfer market right now. Please refresh in a moment.</div>'; });
})(typeof window !== 'undefined' ? window : globalThis);
