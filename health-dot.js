/* Alpha Intel — data health dot (v2).
   sync_log khud padhta hai (dataset, pushed_at, note), har 60 sec me.

   Green  = sab taaza (36 ghante) aur health row 'OK'
   Yellow = data 36 ghante se purana, ya koi dataset baaki se 30 ghante peeche
   Red    = health row 'FAIL: ...' (kaun sa step fail hua wo click par dikhega),
            ya data 72 ghante se purana, ya koi dataset 72 ghante peeche
   Grey   = sync_log me abhi koi row nahi
   Click karo to detail dikhega. Sirf admin ko dikhta hai (neeche badal sakte ho). */
(function () {
  var ADMIN_ONLY = true;          /* false karo to sab members ko dikhega */
  var YELLOW_H = 36, RED_H = 72, LAG_YELLOW_H = 30, LAG_RED_H = 72;
  var REFRESH_MS = 60000;

  var css = document.createElement('style');
  css.textContent =
    '.hd-dot{position:relative;display:inline-flex;align-items:center;justify-content:center;' +
      'width:22px;height:22px;cursor:pointer;flex:none}' +
    '.hd-dot i{width:10px;height:10px;border-radius:50%;background:#8b8b8b;display:block}' +
    '.hd-dot.g i{background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.22)}' +
    '.hd-dot.y i{background:#eab308;box-shadow:0 0 0 3px rgba(234,179,8,.25)}' +
    '.hd-dot.r i{background:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.25)}' +
    '.hd-pop{position:absolute;top:28px;right:0;z-index:9999;min-width:240px;max-width:310px;' +
      'padding:10px 12px;border-radius:10px;background:#15171c;color:#e8e8e8;' +
      'border:1px solid rgba(255,255,255,.12);box-shadow:0 8px 28px rgba(0,0,0,.35);' +
      'font:12px/1.5 system-ui,sans-serif;text-align:left;display:none}' +
    '.hd-dot.open .hd-pop{display:block}' +
    '.hd-pop b{display:block;margin-bottom:6px;font-size:12.5px}' +
    '.hd-pop div{display:flex;justify-content:space-between;gap:14px;padding:1px 0}' +
    '.hd-pop em{font-style:normal;opacity:.65}' +
    '.hd-pop .hd-bad em{color:#fca5a5;opacity:1}' +
    '.hd-pop p{margin:8px 0 0;padding:6px 8px;border-radius:6px;background:rgba(239,68,68,.14);' +
      'color:#fecaca;word-break:break-word}';
  document.head.appendChild(css);

  var el = null, ROWS = [], BUSY = false;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function ago(ms) {
    var m = Math.round(ms / 60000);
    if (m < 2) return 'just now';
    if (m < 60) return m + ' min ago';
    if (m < 2880) return Math.round(m / 60) + ' hrs ago';
    return Math.round(m / 1440) + ' days ago';
  }
  function isUS() { return typeof FEED_MARKET !== 'undefined' && FEED_MARKET === 'US'; }
  function isAdmin() { return typeof ACCOUNT_ADMIN !== 'undefined' && ACCOUNT_ADMIN === true; }

  function ensure() {
    if (el && document.body.contains(el)) return el;
    var host = document.querySelector('.nav-actions');
    if (!host) return null;
    el = document.createElement('span');
    el.className = 'hd-dot';
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', 'Data health');
    el.innerHTML = '<i></i><span class="hd-pop"></span>';
    el.addEventListener('click', function (e) { e.stopPropagation(); el.classList.toggle('open'); });
    document.addEventListener('click', function () { el.classList.remove('open'); });
    host.insertBefore(el, host.firstChild);
    return el;
  }

  function marketRows() {
    var us = ROWS.filter(function (r) { return /_us$/.test(r.dataset); });
    if (isUS()) return us;
    return ROWS.filter(function (r) { return !/_us$/.test(r.dataset); });
  }

  function paint() {
    if (ADMIN_ONLY && !isAdmin()) { if (el) el.style.display = 'none'; return; }
    var d = ensure(); if (!d) return;
    d.style.display = '';
    var open = d.classList.contains('open') ? ' open' : '';
    var pop = d.querySelector('.hd-pop');

    var rows = marketRows().filter(function (r) {
      return r && r.pushed_at && !isNaN(new Date(r.pushed_at).getTime());
    });
    if (!rows.length) {
      d.className = 'hd-dot' + open;
      pop.innerHTML = '<b>Data health</b><div><span>sync_log me abhi koi row nahi</span></div>';
      return;
    }

    var now = Date.now(), H = 3600000;
    var times = rows.map(function (r) { return new Date(r.pushed_at).getTime(); });
    var newest = Math.max.apply(null, times);
    var level = 0, failNote = null;
    var age = now - newest;
    if (age > RED_H * H) level = 2; else if (age > YELLOW_H * H) level = 1;

    var lines = [];
    rows.sort(function (a, b) { return String(a.dataset).localeCompare(String(b.dataset)); })
      .forEach(function (r) {
        var t = new Date(r.pushed_at).getTime(), bad = false;
        var isHealth = /^health(_us)?$/.test(r.dataset);
        if (isHealth) {
          if (r.note && /^FAIL/.test(r.note)) { level = 2; bad = true; failNote = r.note.replace(/^FAIL:\s*/, ''); }
        } else {
          var lag = newest - t;
          if (lag > LAG_RED_H * H) { level = 2; bad = true; }
          else if (lag > LAG_YELLOW_H * H) { level = Math.max(level, 1); bad = true; }
        }
        lines.push('<div' + (bad ? ' class="hd-bad"' : '') + '><span>' + esc(r.dataset) +
                   '</span><em>' + ago(now - t) + '</em></div>');
      });

    var title = level === 0 ? 'Sab theek — data taaza hai'
              : failNote    ? 'Dhyan do — pichhle run me step fail hua'
              : level === 1 ? 'Data thoda purana / koi dataset peeche'
              :               'Dhyan do — data purana ya koi dataset ruka hua';
    d.className = 'hd-dot ' + ['g', 'y', 'r'][level] + open;
    pop.innerHTML = '<b>' + title + '</b>' + lines.join('') +
                    (failNote ? '<p>' + esc(failNote) + '</p>' : '');
  }

  function load() {
    if (BUSY) return;
    if (ADMIN_ONLY && !isAdmin()) { paint(); return; }
    if (typeof db === 'undefined') { paint(); return; }
    BUSY = true;
    db.from('sync_log').select('dataset, pushed_at, note').then(function (res) {
      BUSY = false;
      if (res && res.data) ROWS = res.data;
      paint();
    }, function () { BUSY = false; });
  }

  function cycle() { load(); paint(); }
  cycle();
  setInterval(cycle, 20000);                 /* market switch / login jaldi pakde */
  setInterval(function () { BUSY = false; load(); }, REFRESH_MS);
  window.addEventListener('load', cycle);
})();
