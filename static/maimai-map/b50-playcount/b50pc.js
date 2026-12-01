/*!
 * B50 + Play Count  v1.0.0
 * Bookmarklet for maimai DX NET International (https://maimaidx-eng.com/maimai-mobile/)
 *
 * What it does
 *   1. Reads your "Rating target songs" page (the 35 + 15 charts DX NET counts toward your rating).
 *   2. Opens each chart's song page to read its PLAY COUNT, FC / FS status and jacket.
 *   3. Looks up chart constants (internal levels) from a public song list.
 *   4. Draws one image of your Best 50 with the play count on every chart.
 *
 * Privacy
 *   Runs only in your own browser tab, on maimaidx-eng.com, using the login you already have.
 *   It never asks for or reads your password, and it sends your data nowhere.
 *   The only request that leaves maimaidx-eng.com is a plain GET for the public chart-constant
 *   list (sent without cookies or referrer).
 */
(async () => {
  'use strict';

  const VER = '1.0.0';
  const HOST = 'maimaidx-eng.com';
  const BASE = 'https://maimaidx-eng.com/maimai-mobile/';
  const ROOT_ID = 'b50pc-root';
  const CACHE_KEY = 'b50pc-consts-v1';
  const CACHE_MS = 12 * 3600 * 1000;
  const SOURCES = [
    ['maistats song DB', 'https://maimai-charts.muhwan.dev/data.json'],
    ['dxrating dxdata', 'https://cdn.jsdelivr.net/gh/gekichumai/dxrating@main/packages/dxdata/dxdata.json'],
  ];
  const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic UI",Meiryo,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
  const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // Rating factors (x1000) by achievement (x10000). Exact-value rows come first.
  const SPECIAL = {1004999: 222, 999999: 214, 989999: 206, 969999: 176, 799999: 128};
  const FACTORS = [
    [1005000, 224], [1000000, 216], [995000, 211], [990000, 208], [980000, 203], [970000, 200],
    [940000, 168], [900000, 152], [800000, 136], [750000, 120], [700000, 112], [600000, 96],
    [500000, 80], [0, 16],
  ];
  // [short label, chip color, chip ink]
  const DIFF = {
    basic: ['BAS', '#3fbf5a', '#ffffff'],
    advanced: ['ADV', '#f0a92b', '#ffffff'],
    expert: ['EXP', '#f0506e', '#ffffff'],
    master: ['MAS', '#a259e6', '#ffffff'],
    remaster: ['Re:M', '#e7d2ff', '#3a2460'],
  };
  // Play count steps: one blue ramp; brighter = played more. [min plays, fill, ink, legend label]
  const PC_STEPS = [
    [41, '#9dc8f7', '#0b1a33', '41+'],
    [21, '#6aabf1', '#0b1a33', '21–40'],
    [11, '#338ced', '#ffffff', '11–20'],
    [6, '#2370cd', '#ffffff', '6–10'],
    [3, '#1757ac', '#ffffff', '3–5'],
    [0, '#0e3d7e', '#dbe8ff', '1–2'],
  ];
  // DX rating colors; 0 = rainbow gradient
  const TIERS = [
    [15000, 'Rainbow', 0], [14500, 'Platinum', '#f3ead0'], [14000, 'Gold', '#f2c94c'],
    [13000, 'Silver', '#cfd8e6'], [12000, 'Bronze', '#d99b63'], [10000, 'Purple', '#b88cff'],
    [7000, 'Red', '#ff7a7a'], [4000, 'Yellow', '#ffd166'], [2000, 'Green', '#5fdc8b'],
    [1000, 'Blue', '#6fb2ff'], [0, 'White', '#eef2f8'],
  ];
  const TROPHY = {
    Normal: ['#e3e8ef', '#1f2633'], Bronze: ['#d99b63', '#2b1a0b'], Silver: ['#cfd8e6', '#1c2230'],
    Gold: ['#f2c94c', '#2b2208'], Rainbow: [0, '#1b1b22'],
  };

  // ---------------------------------------------------------------- overlay UI
  const prev = document.getElementById(ROOT_ID);
  if (prev) prev.b50pcClose ? prev.b50pcClose() : prev.remove();

  const host = document.createElement('div');
  host.id = ROOT_ID;
  host.style.cssText = 'all:initial;position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;display:block';
  const sr = host.attachShadow({mode: 'open'});
  sr.innerHTML = `<style>
:host{all:initial}
*{box-sizing:border-box}
.wrap{position:fixed;top:0;left:0;right:0;bottom:0;overflow:auto;-webkit-overflow-scrolling:touch;background:#0b0e14;color:#e6eaf2;font:14px/1.45 ${FONT};-webkit-text-size-adjust:100%}
.bar{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 16px;padding-top:max(10px,env(safe-area-inset-top));background:#12161f;border-bottom:1px solid #252b38}
.ttl{font-weight:700;font-size:15px;margin-right:auto;white-space:nowrap}
.seg{display:inline-flex;border:1px solid #343c4d;border-radius:9px;overflow:hidden}
.seg button{border:0;border-radius:0}
.seg button+button{border-left:1px solid #343c4d}
button,.btn{font:600 13px/1 ${FONT};color:#e6eaf2;background:#1f2533;border:1px solid #343c4d;border-radius:9px;padding:9px 12px;cursor:pointer;text-decoration:none;display:inline-block;-webkit-tap-highlight-color:transparent}
button[aria-pressed=true]{background:#2370cd;color:#fff}
button:disabled{opacity:.45;cursor:default}
button[hidden]{display:none}
.prog{height:3px;background:#1f2533}
.prog i{display:block;height:100%;width:0;background:#338ced;transition:width .25s}
.status{padding:12px 16px;color:#a9b3c6}
.status.err{color:#ffb4a8}
.status.ok{color:#9fe0b4}
.status .btn{margin-top:10px}
.out{padding:0 12px 28px}
.out img{display:block;width:100%;max-width:1860px;height:auto;margin:0 auto;border-radius:10px}
.hint{max-width:1860px;margin:8px auto 0;color:#7f8aa0;font-size:12px;text-align:center}
</style><div class="wrap" role="dialog" aria-label="B50 with play counts">
<div class="bar"><span class="ttl">B50 + Play Count</span>
<span class="seg"><button data-sort="rating" aria-pressed="true" disabled>Rating order</button><button data-sort="pc" aria-pressed="false" disabled>Play count order</button></span>
<button data-act="save" disabled>Save PNG</button><button data-act="share" hidden>Share</button><button data-act="close" aria-label="Close">✕</button></div>
<div class="prog"><i></i></div><div class="status" role="status"></div><div class="out"></div></div>`;
  document.body.appendChild(host);

  const $ = (s) => sr.querySelector(s);
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  let objUrl = '';
  let cancelled = false;
  const onKey = (ev) => { if (ev.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  function close() {
    cancelled = true; // stops any page requests still queued
    document.removeEventListener('keydown', onKey);
    if (objUrl) URL.revokeObjectURL(objUrl);
    host.remove();
    document.documentElement.style.overflow = prevOverflow;
  }
  host.b50pcClose = close;

  function status(msg, frac, kind) {
    const el = $('.status');
    el.className = 'status' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    if (frac != null) $('.prog i').style.width = Math.round(frac * 100) + '%';
  }
  function fail(msg, linkText, href) {
    status(msg, null, 'err');
    $('.prog').style.display = 'none';
    sr.querySelectorAll('.seg,[data-act="save"],[data-act="share"]').forEach((el) => { el.hidden = true; el.style.display = 'none'; });
    if (href) {
      const a = document.createElement('a');
      a.className = 'btn';
      a.href = href;
      a.textContent = linkText;
      $('.status').append(document.createElement('br'), a);
    }
  }
  const userErr = (msg) => Object.assign(new Error(msg), {user: true});

  // ---------------------------------------------------------------- helpers
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (s) => (s || '').replace(/[\s　]+/g, ' ').trim();
  const norm = (s) => (s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const abs = (u) => (u ? new URL(u, BASE).href : '');
  const iconName = (s) => ((s || '').match(/music_icon_([a-z0-9_]+?)\.png/) || [])[1] || '';
  const iconUrl = (n) => BASE + 'img/music_icon_' + n + '.png';
  const U_DX = BASE + 'img/music_dx.png';
  const U_STD = BASE + 'img/music_standard.png';
  const jacketHash = (u) => ((u || '').match(/([0-9a-f]{16})\.png/) || [])[1] || '';
  const achOf = (t) => {
    const m = (t || '').match(/(\d{1,3})\.(\d{1,4})\s*%/);
    return m ? +m[1] * 10000 + +(m[2] + '000').slice(0, 4) : null;
  };
  const achStr = (a) => (a == null ? '—' : Math.floor(a / 10000) + '.' + String(a % 10000).padStart(4, '0') + '%');
  const rate = (ds, ach) => {
    const a = Math.min(ach, 1005000);
    const f = SPECIAL[a] || FACTORS.find((x) => a >= x[0])[1];
    return Math.floor((ds * a * f) / 1e8); // ds x10, ach x10000, factor x1000
  };
  const lvRange = (lv) => {
    const m = /^(\d+)(\+?)$/.exec(lv || '');
    if (!m) return null;
    const b = +m[1] * 10;
    return [m[2] ? b + 6 : b, m[2] ? b + 9 : b + 5, +m[1] >= 7];
  };

  async function pool(items, n, fn) {
    let i = 0;
    let stop = null;
    await Promise.all(Array.from({length: Math.min(n, items.length)}, async () => {
      while (i < items.length && !stop) {
        const it = items[i++];
        try { await fn(it); } catch (e) { stop = stop || e; }
      }
    }));
    if (stop) throw stop;
  }

  // Requests to DX NET share one schedule: at most one every 250-400 ms, like a person tapping quickly.
  let nextSlot = 0;
  async function slot() {
    const now = Date.now();
    const at = Math.max(now, nextSlot);
    nextSlot = at + 250 + Math.random() * 150;
    if (at > now) await sleep(at - now);
  }

  async function getDoc(path) {
    let last;
    for (let t = 0; t < 3; t++) {
      if (t) await sleep(1000 * t);
      await slot();
      if (cancelled) throw Object.assign(new Error('cancelled'), {cancel: true});
      let res;
      try {
        res = await fetch(BASE + path, {credentials: 'include', cache: 'no-store'});
      } catch (e) { last = e; continue; }
      const html = await res.text();
      if (/^\/maimai-mobile\/error\//.test(new URL(res.url).pathname) ||
          /title_error\.png|ERROR\s*CODE|Please login again|connection time has been expired/i.test(html)) {
        const code = (html.replace(/<[^>]+>/g, ' ').match(/ERROR\s*CODE\s*[:：]?\s*(\d+)/i) || [])[1];
        throw userErr('DX NET answered with its error page' + (code ? ' (error code ' + code + ')' : '') +
          '. You are probably logged out, or DX NET is in its maintenance window. Log in at maimaidx-eng.com, then run the bookmark again.');
      }
      if (!res.ok) { last = new Error('HTTP ' + res.status); last.status = res.status; continue; }
      return new DOMParser().parseFromString(html, 'text/html');
    }
    if (last && last.status === 503) throw userErr('DX NET is unavailable right now (HTTP 503), which usually means maintenance. Try again later.');
    throw last;
  }

  const loadImg = (u) => new Promise((r) => {
    const im = new Image();
    const timer = setTimeout(() => r(null), 12000);
    im.onload = () => { clearTimeout(timer); r(im); };
    im.onerror = () => { clearTimeout(timer); r(null); };
    im.src = u;
  });

  // ---------------------------------------------------------------- DX NET parsing
  function parseEntry(el) {
    const src = (s) => el.querySelector(s)?.getAttribute('src') || '';
    const kind = src('img.music_kind_icon');
    return {
      title: clean(el.querySelector('.music_name_block')?.textContent),
      diff: (src('img[src*="/img/diff_"]').match(/diff_([a-z]+)/) || [])[1] || '',
      type: /music_dx/.test(kind) ? 'dx' : /music_standard/.test(kind) ? 'std' : '',
      lv: clean(el.querySelector('.music_lv_block')?.textContent),
      ach: achOf(el.querySelector('.music_score_block')?.textContent),
      rankName: iconName(src('.ratingtarget_scorerank_img')),
      idx: el.querySelector('input[name="idx"]')?.value || '',
    };
  }

  function parseRating(doc) {
    const q = (s) => doc.querySelector(s);
    const player = {
      name: clean(q('.name_block')?.textContent),
      rating: parseInt(clean(q('.rating_block')?.textContent), 10) || 0,
      icon: abs(q('img[src*="/img/Icon/"]')?.getAttribute('src')),
      trophy: clean(q('.trophy_inner_block')?.textContent),
      trophyCls: ((q('.trophy_block')?.className || '').match(/trophy_(Normal|Bronze|Silver|Gold|Rainbow)/) || [])[1] || 'Normal',
    };
    const old = [];
    const neu = [];
    let cur = null;
    let sections = 0;
    doc.querySelectorAll('.screw_block, div[class*="_score_back"]').forEach((el) => {
      if (el.classList.contains('screw_block')) {
        const t = el.textContent;
        if (!/rating|対象/i.test(t)) { cur = null; return; }
        sections++;
        cur = /selection|候補/i.test(t) ? null : /new|新/i.test(t) ? neu : old;
        return;
      }
      if (!cur) return;
      const e = parseEntry(el);
      if (e.diff && e.ach != null) cur.push(e);
    });
    return {player, old, neu, sections};
  }

  function parseDetail(doc, diff) {
    const bb = doc.querySelector('.basic_block') || doc;
    const out = {
      jacket: abs(doc.querySelector('img[src*="/img/Music/"]')?.getAttribute('src')),
      artist: clean(bb.querySelector('div.f_12.break')?.textContent),
      fc: '', fs: '', pc: null, last: '',
    };
    const blk = doc.getElementById(diff) || doc.querySelector('.music_' + diff + '_score_back');
    if (!blk) return out;
    blk.querySelectorAll('img[src*="music_icon_"]').forEach((im) => {
      const n = iconName(im.getAttribute('src'));
      if (/^(fc|fcp|ap|app)$/.test(n)) out.fc = n;
      else if (/^(sync|fs|fsp|fdx|fdxp)$/.test(n)) out.fs = n;
    });
    blk.querySelectorAll('tr').forEach((tr) => {
      const td = tr.querySelectorAll('td');
      if (td.length < 2) return;
      const k = td[0].textContent.toLowerCase().replace(/[\s:：]/g, '');
      const v = clean(td[1].textContent);
      if (/playcount|プレイ回数/.test(k)) {
        const n = parseInt(v.replace(/\D/g, ''), 10);
        out.pc = isNaN(n) ? null : n;
      } else if (/lastplayed|最終プレイ/.test(k)) out.last = v;
    });
    return out;
  }

  // ---------------------------------------------------------------- chart constants
  function compact(j) {
    const full = {};
    for (const s of j.songs || []) {
      for (const sh of s.sheets || []) {
        const ds = sh.internalLevel != null
          ? parseFloat(sh.internalLevel) // maistats
          : (sh.regionOverrides && sh.regionOverrides.intl && sh.regionOverrides.intl.internalLevelValue) || sh.internalLevelValue; // dxdata
        if (!(ds > 0) || !/^(dx|std)$/.test(sh.type)) continue;
        const k = s.title + '\t' + sh.type + '\t' + sh.difficulty;
        (full[k] = full[k] || []).push([Math.round(ds * 10), jacketHash(s.jacketUrl), s.artist || '']);
      }
    }
    const m = {};
    for (const k in full) m[k] = full[k].length === 1 ? full[k][0][0] : full[k];
    return m;
  }

  async function loadConsts() {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.m && Date.now() - c.t < CACHE_MS) return c;
    } catch (e) { /* storage blocked or corrupt */ }
    for (const [name, url] of SOURCES) {
      try {
        const res = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer'});
        if (!res.ok) continue;
        const j = await res.json();
        const m = compact(j);
        if (Object.keys(m).length < 1000) continue;
        const c = {t: Date.now(), src: name, date: String(j.generatedAt || j.updateTime || '').slice(0, 10), m};
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) { /* quota or blocked */ }
        return c;
      } catch (e) { /* try next source */ }
    }
    return {t: 0, src: '', date: '', m: {}};
  }

  let normIdx = null;
  function lookup(C, e) {
    let v = C.m[e.title + '\t' + e.type + '\t' + e.diff];
    if (v === undefined) {
      if (!normIdx) {
        normIdx = {};
        for (const k in C.m) {
          const p = k.split('\t');
          normIdx[norm(p[0]) + '\t' + p[1] + '\t' + p[2]] = C.m[k];
        }
      }
      v = normIdx[norm(e.title) + '\t' + e.type + '\t' + e.diff];
    }
    if (Array.isArray(v)) {
      const h = jacketHash(e.jacket);
      v = (v.find((x) => h && x[1] === h) || v.find((x) => norm(x[2]) === norm(e.artist)) || v[0])[0];
    }
    return v == null ? null : v;
  }

  // ---------------------------------------------------------------- drawing
  const F = (w, px) => w + ' ' + px + 'px ' + FONT;
  const COLS = 5, TW = 348, TH = 136, GAP = 12, M = 36;

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function fit(c, s, w) {
    if (c.measureText(s).width <= w) return s;
    const ch = Array.from(s);
    let lo = 0, hi = ch.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (c.measureText(ch.slice(0, mid).join('') + '…').width <= w) lo = mid; else hi = mid - 1;
    }
    return ch.slice(0, lo).join('') + '…';
  }
  function txt(c, s, x, y, font, color, align, maxW) {
    c.font = font;
    c.fillStyle = color;
    c.textAlign = align || 'left';
    c.textBaseline = 'alphabetic';
    if (maxW) s = fit(c, s, maxW);
    c.fillText(s, x, y);
    return c.measureText(s).width;
  }
  function rainbow(c, x, w) {
    const g = c.createLinearGradient(x, 0, x + w, 0);
    const cols = ['#ff6b8b', '#ffb35c', '#ffe45c', '#6be08a', '#5cc8ff', '#a98bff'];
    cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col));
    return g;
  }
  const pcStep = (pc) => (pc == null ? [0, '#394154', '#c9d1e0'] : PC_STEPS.find((s) => pc >= s[0]));

  function render(D, mode, IMG) {
    const W = M * 2 + COLS * TW + (COLS - 1) * GAP;
    const HEAD = 176, SEC = 44;
    const gridH = (n) => { const r = Math.ceil(n / COLS); return r ? r * TH + (r - 1) * GAP : 0; };
    const ySec1 = M + HEAD + 26;
    const yGrid1 = ySec1 + SEC + 8;
    const ySec2 = yGrid1 + gridH(D.old.length) + 30;
    const yGrid2 = ySec2 + SEC + 8;
    const yFoot = yGrid2 + gridH(D.neu.length) + 34;
    const H = yFoot + (D.nEst ? 24 : 0) + M - 8;

    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#161b26');
    bg.addColorStop(1, '#0c0f15');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    header(c, D, IMG, M, M, W - 2 * M, HEAD);
    const order = mode === 'pc'
      ? (a, b) => (b.pc == null ? -1 : b.pc) - (a.pc == null ? -1 : a.pc) || a.no - b.no
      : (a, b) => a.no - b.no;
    section(c, 'BEST 35', 'older versions', D.old, M, ySec1, W - 2 * M, true, mode);
    grid(c, D.old.slice().sort(order), IMG, M, yGrid1);
    section(c, 'BEST 15', 'current version', D.neu, M, ySec2, W - 2 * M, false, mode);
    grid(c, D.neu.slice().sort(order), IMG, M, yGrid2);

    let fy = yFoot;
    if (D.nEst) {
      txt(c, '? = chart constant not found in the song list, or it disagrees with the level shown on DX NET; the lowest constant for that level was used.', W / 2, fy, F('normal', 14), '#c9a35a', 'center');
      fy += 24;
    }
    txt(c, 'B50 + Play Count v' + VER + ' (frankfcc.com/maimai-map)  ·  scores and play counts read from DX NET in your browser  ·  chart constants: ' +
      (D.src || 'unavailable') + (D.srcDate ? ' (' + D.srcDate + ')' : ''), W / 2, fy, F('normal', 14), '#6d778c', 'center');
    return cv;
  }

  function header(c, D, IMG, x, y, w, h) {
    rr(c, x, y, w, h, 16);
    c.fillStyle = '#171c27';
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = '#272f3f';
    c.stroke();
    const P = D.player;

    // player
    const isz = 136, ix = x + 20, iy = y + 20;
    c.save();
    rr(c, ix, iy, isz, isz, 14);
    c.clip();
    const ic = IMG[P.icon];
    if (ic) c.drawImage(ic, ix, iy, isz, isz);
    else { c.fillStyle = '#2a3142'; c.fillRect(ix, iy, isz, isz); }
    c.restore();
    const nx = ix + isz + 24;
    txt(c, P.name || 'Player', nx, y + 62, F('bold', 36), '#ffffff', 'left', 440);
    if (P.trophy) {
      const tr = TROPHY[P.trophyCls] || TROPHY.Normal;
      c.font = F('600', 16);
      const tw = Math.min(c.measureText(P.trophy).width, 410) + 28;
      rr(c, nx, y + 80, tw, 32, 16);
      c.fillStyle = tr[0] || rainbow(c, nx, tw);
      c.fill();
      txt(c, P.trophy, nx + 14, y + 102, F('600', 16), tr[1], 'left', 410);
    }
    txt(c, 'maimai DX International  ·  ' + D.date, nx, y + 146, F('normal', 15), '#8892a6', 'left', 450);

    // rating
    const rx = x + 640;
    const rating = P.rating || D.total;
    txt(c, 'DX RATING', rx, y + 40, F('bold', 14), '#8892a6');
    const ti = TIERS.findIndex((t) => rating >= t[0]);
    c.font = F('bold', 58);
    const rs = String(rating);
    const rw = c.measureText(rs).width;
    c.fillStyle = TIERS[ti][2] || rainbow(c, rx, rw);
    c.textAlign = 'left';
    c.fillText(rs, rx, y + 98);
    if (ti > 0) txt(c, (TIERS[ti - 1][0] - rating) + ' to ' + TIERS[ti - 1][1], rx + rw + 14, y + 96, F('600', 16), '#a9b3c6');
    txt(c, 'B35 ' + D.sumOld + '  +  B15 ' + D.sumNew + '  =  ' + D.total, rx, y + 130, F('600', 17), '#d7deea');
    if (P.rating) {
      if (P.rating === D.total) txt(c, '✓ Same as the rating DX NET shows', rx, y + 156, F('600', 15), '#6fe39a');
      else {
        const d = D.total - P.rating;
        txt(c, '⚠ DX NET shows ' + P.rating + ' (computed ' + (d > 0 ? '+' : '') + d + ')' +
          (D.nEst ? '  ·  ' + D.nEst + ' estimated constant' + (D.nEst > 1 ? 's' : '') : ''), rx, y + 156, F('600', 15), '#f5c451', 'left', 480);
      }
    }

    // play counts
    const px = x + 1190, pw = x + w - 24 - px;
    const n = D.old.length + D.neu.length;
    txt(c, 'PLAY COUNT  ·  THESE ' + n + ' CHARTS', px, y + 40, F('bold', 14), '#8892a6', 'left', pw);
    const tw2 = txt(c, String(D.pcTotal), px, y + 96, F('bold', 50), '#ffffff');
    txt(c, ' plays', px + tw2 + 4, y + 96, F('600', 20), '#a9b3c6');
    txt(c, 'avg ' + D.pcAvg + ' per chart  ·  median ' + D.pcMed + (D.pcMissing ? '  ·  ' + D.pcMissing + ' unknown' : ''), px, y + 128, F('600', 16), '#d7deea', 'left', pw);
    if (D.top) {
      const t = D.top;
      txt(c, 'Most played: ' + t.title + ' ' + (DIFF[t.diff] || DIFF.master)[0] + ' (' + t.pc + ')', px, y + 156, F('600', 16), '#d7deea', 'left', pw);
    }
  }

  function section(c, title, sub, list, x, y, w, legend, mode) {
    const sum = list.reduce((s, e) => s + e.rt, 0);
    const n = list.length;
    const pcs = list.reduce((s, e) => s + (e.pc || 0), 0);
    const tw = txt(c, title, x + 4, y + 32, F('bold', 26), '#ffffff');
    const sw = txt(c, sub, x + 4 + tw + 12, y + 32, F('600', 16), '#8892a6');
    const stats = n
      ? sum + ' total  ·  ' + (sum / n).toFixed(1) + ' avg  ·  ' + Math.min(...list.map((e) => e.rt)) + ' lowest  ·  ' + pcs + ' plays' + (mode === 'pc' ? '  ·  sorted by play count' : '')
      : 'no charts yet';
    txt(c, stats, x + 4 + tw + 12 + sw + 22, y + 32, F('600', 17), '#c4ccda');
    if (legend) drawLegend(c, x + w, y + 32);
  }

  function drawLegend(c, xr, yb) {
    const steps = PC_STEPS.slice().reverse();
    c.font = F('bold', 14);
    const ws = steps.map((s) => c.measureText(s[3]).width + 20);
    c.font = F('600', 15);
    const lab = 'Play count (PC)';
    const lw = c.measureText(lab).width;
    let cx = xr - (ws.reduce((a, b) => a + b, 0) + 6 * (ws.length - 1)) - lw - 12;
    txt(c, lab, cx, yb, F('600', 15), '#8892a6');
    cx += lw + 12;
    steps.forEach((s, i) => {
      rr(c, cx, yb - 18, ws[i], 25, 12.5);
      c.fillStyle = s[1];
      c.fill();
      txt(c, s[3], cx + ws[i] / 2, yb, F('bold', 14), s[2], 'center');
      cx += ws[i] + 6;
    });
  }

  function grid(c, list, IMG, x0, y0) {
    list.forEach((e, i) => tile(c, e, IMG, x0 + (i % COLS) * (TW + GAP), y0 + Math.floor(i / COLS) * (TH + GAP)));
  }

  function tile(c, e, IMG, x, y) {
    const d = DIFF[e.diff] || DIFF.master;
    rr(c, x, y, TW, TH, 14);
    c.fillStyle = '#1b2130';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = d[1];
    c.stroke();

    // jacket
    const js = 116, jx = x + 10, jy = y + 10;
    c.save();
    rr(c, jx, jy, js, js, 9);
    c.clip();
    const jk = IMG[e.jacket];
    if (jk) c.drawImage(jk, jx, jy, js, js);
    else {
      c.fillStyle = '#2b3345';
      c.fillRect(jx, jy, js, js);
      txt(c, Array.from(e.title || '?')[0], jx + js / 2, jy + js / 2 + 14, F('bold', 40), '#5b6782', 'center');
    }
    c.restore();
    const no = '#' + e.no;
    c.font = F('bold', 13);
    const nw = c.measureText(no).width + 12;
    rr(c, jx + 5, jy + 5, nw, 21, 7);
    c.fillStyle = 'rgba(8,10,16,.82)';
    c.fill();
    txt(c, no, jx + 11, jy + 20, F('bold', 13), '#ffffff');
    const ti = IMG[e.type === 'dx' ? U_DX : e.type === 'std' ? U_STD : ''];
    if (ti) c.drawImage(ti, jx + 4, jy + js - 21, 60, 17);

    // text column
    const rx = x + 138, rw = TW - 138 - 12;
    txt(c, e.title || '(no title)', rx, y + 29, F('bold', 17), '#f2f5fa', 'left', rw);
    const chip = d[0] + ' ' + (e.ds == null ? '?' : (e.ds / 10).toFixed(1) + (e.est ? '?' : ''));
    c.font = F('bold', 14);
    const cw = c.measureText(chip).width + 16;
    rr(c, rx, y + 38, cw, 24, 7);
    c.fillStyle = d[1];
    c.fill();
    txt(c, chip, rx + 8, y + 55, F('bold', 14), d[2]);
    txt(c, '→ ' + e.rt, rx + cw + 9, y + 57, F('bold', 20), '#ffffff');
    const aw = txt(c, achStr(e.ach), rx, y + 92, F('bold', 24), '#ffffff');
    const ri = IMG[iconUrl(e.rankName)];
    if (ri && e.rankName) c.drawImage(ri, rx + aw + 6, y + 71, 55, 25);

    let ix = rx;
    for (const n of [e.fc, e.fs]) {
      const im = n && IMG[iconUrl(n)];
      if (im) { c.drawImage(im, ix, y + 98, 26, 29); ix += 30; }
    }
    const st = pcStep(e.pc);
    const s = 'PC ' + (e.pc == null ? '?' : e.pc);
    c.font = F('bold', 15);
    const pw = c.measureText(s).width + 20;
    rr(c, x + TW - 12 - pw, y + 100, pw, 26, 13);
    c.fillStyle = st[1];
    c.fill();
    txt(c, s, x + TW - 12 - pw / 2, y + 118.5, F('bold', 15), st[2], 'center');
  }

  // ---------------------------------------------------------------- main
  if (location.hostname !== HOST) {
    fail('This bookmark works on maimai DX NET International. Open DX NET, log in, then tap the bookmark again.', 'Open maimai DX NET', BASE + 'home/');
    return;
  }

  let D = null;
  let IMG = {};
  let mode = 'rating';
  let blob = null;

  async function show() {
    if (cancelled) return;
    const cv = render(D, mode, IMG);
    blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    if (!blob) throw userErr('Your browser could not create the image.');
    if (objUrl) URL.revokeObjectURL(objUrl);
    objUrl = URL.createObjectURL(blob);
    const out = $('.out');
    out.textContent = '';
    const im = new Image();
    im.alt = 'Best 50 with play counts';
    im.src = objUrl;
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = IS_IOS
      ? 'Tip: long-press the image and choose “Save to Photos”, or tap Share.'
      : 'Tip: use Save PNG, or right-click the image to save or copy it.';
    out.append(im, hint);
  }

  const fileName = () => {
    const t = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return 'b50-playcount-' + t.getFullYear() + p(t.getMonth() + 1) + p(t.getDate()) + '.png';
  };

  sr.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (act === 'close') { close(); return; }
    try {
      if (b.dataset.sort) {
        mode = b.dataset.sort;
        sr.querySelectorAll('[data-sort]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        await show();
      } else if (act === 'save' && objUrl) {
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = fileName();
        sr.appendChild(a);
        a.click();
        a.remove();
      } else if (act === 'share' && blob) {
        await navigator.share({files: [new File([blob], fileName(), {type: 'image/png'})]});
      }
    } catch (e) {
      if (e && e.name !== 'AbortError') console.warn('[b50pc]', e);
    }
  });

  try {
    status('Reading your rating songs…', 0.03);
    let rdoc;
    try {
      rdoc = await getDoc('home/ratingTargetMusic/');
    } catch (e) {
      if (e.user) throw e;
      throw userErr('Could not open your Rating page on DX NET. Make sure you are logged in (the DX NET home page should show your name), then run the bookmark again.');
    }
    const R = parseRating(rdoc);
    if (!R.sections) throw userErr('Could not find the rating song list on DX NET. Make sure you are logged in, then run the bookmark again.');
    const all = R.old.map((e) => ({...e, sec: 'old'})).concat(R.neu.map((e) => ({...e, sec: 'new'})));
    if (!all.length) throw userErr('Your DX NET Rating page has no songs yet. Play a few songs, then try again.');

    const constsP = loadConsts();
    let done = 0;
    let nFail = 0;
    await pool(all, 3, async (e) => {
      try {
        if (!e.idx) throw new Error('missing idx');
        Object.assign(e, parseDetail(await getDoc('record/musicDetail/?idx=' + encodeURIComponent(e.idx)), e.diff));
      } catch (err) {
        if (err.user || err.cancel) throw err;
        nFail++;
      }
      done++;
      status('Reading song pages ' + done + '/' + all.length + '…', 0.05 + (0.8 * done) / all.length);
    });

    status('Loading chart constants…', 0.87);
    const C = await constsP;
    let nEst = 0;
    for (const e of all) {
      let ds = C.src ? lookup(C, e) : null;
      const rg = lvRange(e.lv);
      e.est = false;
      if (ds == null || (rg && rg[2] && (ds < rg[0] || ds > rg[1]))) {
        ds = rg ? rg[0] : null;
        e.est = true;
        nEst++;
      }
      e.ds = ds;
      e.rt = ds != null && e.ach != null ? rate(ds, e.ach) + (/^ap/.test(e.fc || '') ? 1 : 0) : 0;
    }
    const byRt = (a, b) => b.rt - a.rt || b.ach - a.ach;
    const old = all.filter((e) => e.sec === 'old').sort(byRt);
    const neu = all.filter((e) => e.sec === 'new').sort(byRt);
    old.forEach((e, i) => { e.no = i + 1; });
    neu.forEach((e, i) => { e.no = i + 1; });
    const sumOld = old.reduce((s, e) => s + e.rt, 0);
    const sumNew = neu.reduce((s, e) => s + e.rt, 0);
    const pcs = all.filter((e) => e.pc != null).map((e) => e.pc).sort((a, b) => a - b);
    const pcTotal = pcs.reduce((s, p) => s + p, 0);
    const mid = pcs.length >> 1;
    const now = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    D = {
      player: R.player, old, neu, sumOld, sumNew, total: sumOld + sumNew, nEst,
      src: C.src, srcDate: C.date,
      date: now.getFullYear() + '-' + p2(now.getMonth() + 1) + '-' + p2(now.getDate()) + ' ' + p2(now.getHours()) + ':' + p2(now.getMinutes()),
      pcTotal,
      pcAvg: pcs.length ? (pcTotal / pcs.length).toFixed(1) : '0',
      pcMed: pcs.length ? (pcs.length % 2 ? pcs[mid] : (pcs[mid - 1] + pcs[mid]) / 2) : 0,
      pcMissing: all.length - pcs.length,
      top: all.filter((e) => e.pc != null).sort((a, b) => b.pc - a.pc || b.rt - a.rt)[0],
    };

    const urls = new Set([U_DX, U_STD]);
    if (R.player.icon) urls.add(R.player.icon);
    for (const e of all) {
      if (e.jacket) urls.add(e.jacket);
      for (const n of [e.rankName, e.fc, e.fs]) if (n) urls.add(iconUrl(n));
    }
    let loaded = 0;
    await Promise.all([...urls].map((u) => loadImg(u).then((im) => {
      IMG[u] = im;
      loaded++;
      status('Loading images ' + loaded + '/' + urls.size + '…', 0.88 + (0.08 * loaded) / urls.size);
    })));

    status('Drawing…', 0.97);
    await show();
    sr.querySelectorAll('button[disabled]').forEach((b) => { b.disabled = false; });
    try {
      if (navigator.canShare && navigator.canShare({files: [new File([blob], 'b50.png', {type: 'image/png'})]})) $('[data-act="share"]').hidden = false;
    } catch (e) { /* sharing unsupported */ }
    $('.prog').style.display = 'none';
    const warn = [];
    if (nFail) warn.push(nFail + ' song page' + (nFail > 1 ? 's' : '') + ' could not be read (shown as PC ?)');
    if (!C.src) warn.push('chart constants could not be loaded, so every constant is estimated from its level');
    else if (nEst) warn.push(nEst + ' chart constant' + (nEst > 1 ? 's were' : ' was') + ' estimated (marked ?)');
    if (R.player.rating && R.player.rating !== D.total) warn.push('computed rating differs from DX NET by ' + (D.total - R.player.rating));
    status('Done: ' + all.length + ' charts, play counts for ' + pcs.length + '.' + (warn.length ? ' Note: ' + warn.join('; ') + '.' : ''), 1, warn.length ? '' : 'ok');
  } catch (err) {
    if (cancelled) return;
    console.error('[b50pc]', err);
    fail(err && err.user ? err.message : 'Something went wrong (' + ((err && err.message) || err) + '). Wait a minute and try again.');
  }
})();
