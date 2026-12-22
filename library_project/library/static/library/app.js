/* Reading Archive: VIEW layer (vanilla JS, no framework, no libraries).
   It only talks to the Django JSON API under /api/. All business rules live in the model layer. */
(() => {
'use strict';

/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = matchMedia('(pointer:fine)').matches;
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const EASE_IO = 'cubic-bezier(.76,0,.18,1)';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = t => t * t * (3 - 2 * t);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JP = { printed: '紙の本', ebook: '電子書籍', audio: '音声' };
const FORMAT_NAME = { printed: 'Printed book', ebook: 'E-book', audio: 'Audiobook' };
const BADGE = { printed: 'BOOK', ebook: 'EBOOK', audio: 'AUDIO' };
const fmtDate = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const ago = iso => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  return h < 24 ? h + ' h ago' : Math.round(h / 24) + ' d ago';
};

/* ================= state ================= */
const S = {
  user: null, books: [], n: 0, M: 0,
  currentList: [], current: {}, past: [], everBorrowed: new Set(), myRating: {},
  notes: [], unread: 0, activity: [], reviews: {},
  detailOpen: false, detailId: null, panel: null, busy: false,
};
let authMode = 'login';
let addFormat = 'printed';
let rateDraft = 0;

/* ================= API client ================= */
async function api(path, opt = {}) {
  let res;
  try {
    res = await fetch('/api/' + path, {
      method: opt.method || 'GET', credentials: 'same-origin',
      headers: opt.body ? { 'Content-Type': 'application/json' } : {},
      body: opt.body ? JSON.stringify(opt.body) : undefined,
    });
  } catch (e) {
    const err = new Error('Cannot reach the server. Check that it is running.');
    err.status = 0; throw err;
  }
  let data = null;
  if ((res.headers.get('content-type') || '').includes('json')) { try { data = await res.json(); } catch (e) { /* ignore */ } }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'Something went wrong. Try again.');
    err.status = res.status;
    if (res.status === 401 && S.user && !path.startsWith('auth/')) sessionEnded();
    throw err;
  }
  return data;
}

/* ================= grain ================= */
function setupGrain() {
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .45  0 0 0 0 .42  0 0 0 0 .38  0 0 0 .22 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>";
  $('#grain').style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  $('#grain').style.backgroundSize = '220px 220px';
}

/* ================= generative art (no images needed) ================= */
const CREAM = '#EAE0C8';
const PAL = [
  { bg: CREAM, fg: '#141414' },
  { bg: CREAM, fg: '#141414' },
  { bg: '#1F3FB0', fg: CREAM },
  { bg: '#1A1816', fg: CREAM },
  { bg: '#C8381C', fg: CREAM },
];
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a) { return function () { let t = a += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const styleCache = {};
function styleOf(b) {
  const key = b.title + '|' + b.author;
  if (styleCache[key]) return styleCache[key];
  const seed = hash(key), r = mulberry32(seed);
  const pal = PAL[Math.floor(r() * PAL.length)];
  const cols = ['#141414', '#1F3FB0', '#C8381C'];
  for (let i = cols.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cols[i], cols[j]] = [cols[j], cols[i]]; }
  return (styleCache[key] = { seed, pal, motif: Math.floor(r() * 7), c1: cols[0], c2: cols[1], c3: cols[2] });
}
function artGroup(uid, st, x, y, w, h) {
  const X = f => +(x + f * w).toFixed(1), Y = f => +(y + f * h).toFixed(1), m = Math.min(w, h);
  const { c1, c2, c3 } = st;
  let g = '';
  switch (st.motif) {
    case 0: // sun over striped water
      g += `<circle cx="${X(.5)}" cy="${Y(.4)}" r="${m * .3}" fill="${c2}"/>`;
      for (let i = 0; i < 5; i++) g += `<rect x="${x}" y="${Y(.62 + i * .075)}" width="${w}" height="${h * (.05 - i * .007)}" fill="${c1}"/>`;
      g += `<circle cx="${X(.74)}" cy="${Y(.22)}" r="${m * .07}" fill="${c3}"/>`;
      break;
    case 1: // rainbow arches
      [c1, CREAM, c2, CREAM, c3].forEach((c, i) => { g += `<circle cx="${X(.5)}" cy="${Y(1.02)}" r="${w * (.82 - i * .15)}" fill="${c}"/>`; });
      break;
    case 2: // mountains
      g += `<polygon points="${X(0)},${Y(1)} ${X(.28)},${Y(.34)} ${X(.62)},${Y(1)}" fill="${c1}"/>`;
      g += `<polygon points="${X(.3)},${Y(1)} ${X(.68)},${Y(.2)} ${X(1.05)},${Y(1)}" fill="${c2}"/>`;
      g += `<polygon points="${X(-.1)},${Y(1)} ${X(.15)},${Y(.62)} ${X(.4)},${Y(1)}" fill="${c3}"/>`;
      g += `<circle cx="${X(.2)}" cy="${Y(.18)}" r="${m * .08}" fill="${c3}"/>`;
      break;
    case 3: { // halftone moon
      const pid = uid + 'p';
      g += `<pattern id="${pid}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.9" fill="${c1}"/></pattern>`;
      g += `<rect x="${x}" y="${Y(.5)}" width="${w}" height="${h * .5}" fill="url(#${pid})"/>`;
      g += `<circle cx="${X(.5)}" cy="${Y(.42)}" r="${m * .32}" fill="${c2}"/>`;
      g += `<circle cx="${X(.62)}" cy="${Y(.36)}" r="${m * .26}" fill="${CREAM}"/>`;
      break;
    }
    case 4: // waves
      for (let i = 0; i < 6; i++) {
        const yy = Y(.14 + i * .15), q = w * .25;
        g += `<path d="M${x - 10} ${yy} q${q / 2} ${-h * .07} ${q} 0 t${q} 0 t${q} 0 t${q} 0 t${q} 0" fill="none" stroke="${[c1, c2, c3][i % 3]}" stroke-width="${h * .055}"/>`;
      }
      break;
    case 5: // diamond eye
      g += `<polygon points="${X(.5)},${Y(.08)} ${X(.92)},${Y(.5)} ${X(.5)},${Y(.92)} ${X(.08)},${Y(.5)}" fill="${c1}"/>`;
      g += `<circle cx="${X(.5)}" cy="${Y(.5)}" r="${m * .27}" fill="${c2}"/><circle cx="${X(.5)}" cy="${Y(.5)}" r="${m * .13}" fill="${CREAM}"/><circle cx="${X(.5)}" cy="${Y(.5)}" r="${m * .06}" fill="${c3}"/>`;
      break;
    default: { // bauhaus grid
      const r = mulberry32(st.seed ^ 0x9e3779b9), cw = w / 2, ch = h / 3, s = Math.min(cw, ch), cs = [c1, c2, c3, c1, c2, c3];
      for (let i = 0; i < 6; i++) {
        const cx0 = x + (i % 2) * cw, cy0 = y + Math.floor(i / 2) * ch, kind = Math.floor(r() * 4), col = cs[i];
        if (kind === 0) g += `<circle cx="${cx0 + cw / 2}" cy="${cy0 + ch / 2}" r="${s * .46}" fill="${col}"/>`;
        else if (kind === 1) g += `<path d="M${cx0} ${cy0} h${s} a${s} ${s} 0 0 1 ${-s} ${s} z" fill="${col}"/>`;
        else if (kind === 2) g += `<rect x="${cx0 + cw * .12}" y="${cy0 + ch * .12}" width="${cw * .76}" height="${ch * .76}" fill="${col}"/>`;
        else g += `<path d="M${cx0 + cw} ${cy0 + ch} h${-s} a${s} ${s} 0 0 1 ${s} ${-s} z" fill="${col}"/>`;
      }
    }
  }
  return `<clipPath id="${uid}c"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>` +
    `<g clip-path="url(#${uid}c)"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${CREAM}"/>${g}</g>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${st.pal.fg}" stroke-width="2"/>`;
}
function wrap(text, max) {
  const words = text.split(/\s+/).filter(Boolean), lines = []; let cur = '';
  for (const w of words) { if (!cur) cur = w; else if ((cur + ' ' + w).length <= max) cur += ' ' + w; else { lines.push(cur); cur = w; } }
  if (cur) lines.push(cur);
  if (lines.length > 5) { lines.length = 5; lines[4] = lines[4].slice(0, max - 1) + '…'; }
  return lines.length ? lines : [''];
}
let uidN = 0;
const nextUid = () => 'g' + (++uidN);

function spineSVG(b) {
  const uid = nextUid(), st = styleOf(b), p = st.pal;
  const title = b.title.toUpperCase();
  const fs = clamp(390 / (title.length * .62), 16, 50);
  const fit = title.length * .62 * fs > 390 ? ' textLength="390" lengthAdjust="spacingAndGlyphs"' : '';
  const sur = (b.author.trim().split(/\s+/).pop() || '').toUpperCase().slice(0, 12);
  const sfs = Math.min(19, 92 / (Math.max(1, sur.length) * .72));
  return `<svg viewBox="0 0 142 840" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">` +
    `<rect width="142" height="840" fill="${p.bg}"/>` + artGroup(uid, st, 14, 22, 114, 150) +
    `<path d="M14 192H128M14 768H128" stroke="${p.fg}" stroke-width="2"/>` +
    `<text class="s-serif" transform="translate(71 212) rotate(90)" dominant-baseline="central" font-size="${fs.toFixed(1)}" fill="${p.fg}" letter-spacing=".5"${fit}>${esc(title)}</text>` +
    `<text class="s-sans" transform="translate(71 662) rotate(90)" dominant-baseline="central" font-size="${sfs.toFixed(1)}" letter-spacing="3" fill="${p.fg}">${esc(sur)}</text>` +
    `<rect x="22" y="782" width="98" height="34" fill="none" stroke="${p.fg}" stroke-width="2"/>` +
    `<text class="s-sans" x="71" y="799" text-anchor="middle" dominant-baseline="central" font-size="16" letter-spacing="2" fill="${p.fg}">${BADGE[b.format] || 'BOOK'}</text></svg>`;
}
function coverInner(b) {
  const uid = nextUid(), st = styleOf(b), p = st.pal;
  const lines = wrap(b.title.toUpperCase(), 11);
  const maxLen = Math.max(...lines.map(l => l.length), 1);
  const fs = Math.min(92, 410 / (maxLen * .66)), lh = fs * .98;
  const ay = clamp(118 + lines.length * lh + 36, 300, 540), ah = 770 - ay;
  const author = ('BY ' + b.author.toUpperCase()).slice(0, 30);
  const badge = (b.format === 'ebook' ? 'E-BOOK' : b.format === 'audio' ? 'AUDIOBOOK' : 'PRINTED');
  const bw = 26 + badge.length * 12;
  return `<rect width="474" height="900" fill="${p.bg}"/>` +
    `<rect x="12" y="12" width="450" height="876" fill="none" stroke="${p.fg}" stroke-width="2" opacity=".85"/>` +
    `<text class="s-sans" x="237" y="58" text-anchor="middle" font-size="16" letter-spacing="3.5" fill="${p.fg}">${esc(author)}</text>` +
    lines.map((l, i) => `<text class="s-serif" x="237" y="${(118 + fs * .82 + i * lh).toFixed(1)}" text-anchor="middle" font-size="${fs.toFixed(1)}" fill="${p.fg}" letter-spacing="-.5">${esc(l)}</text>`).join('') +
    artGroup(uid, st, 34, ay, 406, ah) +
    `<rect x="34" y="806" width="${bw}" height="38" fill="none" stroke="${p.fg}" stroke-width="2"/>` +
    `<text class="s-sans" x="${34 + bw / 2}" y="825.5" text-anchor="middle" dominant-baseline="central" font-size="15" letter-spacing="2" fill="${p.fg}">${badge}</text>` +
    `<text class="s-sans" x="440" y="825.5" text-anchor="end" dominant-baseline="central" font-size="15" letter-spacing="2" fill="${p.fg}">${b.loan_days} DAYS</text>`;
}
const coverSVG = b => `<svg viewBox="0 0 474 900" xmlns="http://www.w3.org/2000/svg">${coverInner(b)}</svg>`;
const BLOTS = [[150, 330, 0], [340, 600, 120], [250, 120, 220], [90, 760, 300], [400, 250, 360], [260, 860, 420], [230, 470, 180]];
function posterSVG(b) {
  return `<svg viewBox="0 0 474 900" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cover of ${esc(b.title)}">` +
    `<defs><filter id="inkf" filterUnits="userSpaceOnUse" x="-300" y="-300" width="1074" height="1500"><feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="3" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="120" xChannelSelector="R" yChannelSelector="G"/></filter>` +
    `<mask id="inkm" maskUnits="userSpaceOnUse" x="0" y="0" width="474" height="900"><g filter="url(#inkf)" id="blots">${BLOTS.map(c => `<circle cx="${c[0]}" cy="${c[1]}" r="0" fill="#fff"/>`).join('')}</g></mask></defs>` +
    `<g mask="url(#inkm)">${coverInner(b)}</g></svg>`;
}
const starSVG = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z"/></svg>`;
const roStars = n => `<span class="stars ro" aria-label="${n} out of 5">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= n ? 'on' : ''}">${starSVG()}</span>`).join('')}</span>`;

/* ================= book status helpers ================= */
function stateOf(b) {
  if (b.my_status === 'borrowed') return 'mine';
  if (b.my_status === 'waiting') return b.available && b.my_position === 1 ? 'yours' : 'waiting';
  if (b.available) return b.waiting_count > 0 ? 'held' : 'free';
  return 'out';
}
function statusLine(b) {
  const k = stateOf(b), rate = b.average_rating ? ` — ${b.average_rating.toFixed(1)} / 5` : '';
  const loan = S.current[b.id];
  switch (k) {
    case 'mine': return `YOURS — DUE ${fmtDate(loan && loan.due_at).toUpperCase()}`;
    case 'yours': return `RESERVED FOR YOU — ${b.loan_days} DAY LOAN`;
    case 'waiting': return `WAITING — NUMBER ${b.my_position} IN LINE`;
    case 'held': return 'BACK ON THE SHELF — HELD FOR THE NEXT IN LINE';
    case 'free': return `AVAILABLE — ${b.loan_days} DAY LOAN${rate}`;
    default: return `ON LOAN — ${b.waiting_count} WAITING${rate}`;
  }
}
function statusText(b) {
  const loan = S.current[b.id];
  switch (stateOf(b)) {
    case 'mine': return `This copy is with you until ${fmtDate(loan && loan.due_at)}. Return it when you finish and the next reader in line is notified.`;
    case 'yours': return `It is back, and we kept it for you. Borrow it for ${b.loan_days} days.`;
    case 'waiting': return `You are number ${b.my_position} in line. We will tell you the moment it comes back.`;
    case 'held': return 'It is back on the shelf, but held for the first reader in line. You can join the line.';
    case 'free': return `On the shelf now. Borrow it for ${b.loan_days} days.`;
    default: return `Currently borrowed. ${b.waiting_count ? b.waiting_count + (b.waiting_count === 1 ? ' reader is' : ' readers are') + ' waiting.' : 'Nobody is waiting yet.'} Join the line and we will tell you when it is back.`;
  }
}
const tagClass = b => ({ mine: 'mine', yours: 'mine', waiting: 'wait', held: 'out', out: 'out', free: '' }[stateOf(b)]);

/* ================= shelf engine (curved arc) ================= */
const P = 1400;
let H = 400, ws = 0, d = 0, gap = 0, U = 0, XS = [0], W = innerWidth, cyPx = 0;
let tapes = [], lift = [], s = 0, T = 0, activeIdx = -1, hoverV = -1;
let tiltX = 0, tiltY = 0, mx = -1, my = -1, onCoverNow = false;
const drag = { on: false, moved: false, x0: 0, T0: 0 };
let suppressClick = false, pendingOpen = null, snapTimer = 0, dotX = .5;
const cstate = { btn: false, tape: -1, hide: false };
const cur = { x: -200, y: -200, cls: '' };

function measure() {
  W = innerWidth;
  H = $('#probe').getBoundingClientRect().height;
  ws = H * 142 / 840; d = H * 474 / 900; gap = H * .035;
  U = H * (innerWidth < 768 ? 1.05 : 1.3);
  XS = [0]; let acc = 0;
  const steps = Math.ceil(3 * U / 2) + 2;
  for (let i = 1; i <= steps; i++) { const um = (i - .5) * 2; acc += 2 / (1 + Math.pow(um / U, 1.6)); XS.push(acc); }
  const r = $('#shelf').getBoundingClientRect();
  cyPx = r.top + r.height / 2;
  const pl = $('#play');
  pl.style.left = (W / 2 - d / 2 - 6) + 'px';
  pl.style.top = (cyPx + .36 * H) + 'px';
}
const rel = (v, sv) => { const M = S.M; let r = ((v - sv) % M + M) % M; if (r >= M / 2) r -= M; return r; };
const Bf = r => Math.abs(r) < 1 ? (r + Math.sin(Math.PI * r) / Math.PI) / 2 : Math.sign(r) * .5;
const Ff = r => r * (ws + gap) + (d - ws + 1.4 * gap) * Bf(r);
const scl = u => 1 / (1 + Math.pow(Math.abs(u) / U, 1.6));
function xsc(u) {
  const a = Math.abs(u) / 2, i = Math.floor(a);
  if (i >= XS.length - 1) return Math.sign(u) * XS[XS.length - 1];
  return Math.sign(u) * (XS[i] + (XS[i + 1] - XS[i]) * (a - i));
}

function buildShelf(keepId) {
  const stage = $('#stage'); stage.innerHTML = ''; tapes = []; lift = [];
  S.n = S.books.length;
  const note = $('#emptynote');
  if (!S.n) {
    S.M = 0; activeIdx = -1; note.hidden = false;
    note.textContent = S.user && S.user.is_staff ? 'The shelf is empty. Add the first book from the menu.' : 'The shelf is empty. A librarian has to add the first book.';
    $$('.ln', $('#cap')).forEach(l => { l.innerHTML = ''; });
    buildRuler(); return;
  }
  note.hidden = true;
  const copies = Math.ceil(24 / S.n);
  S.M = S.n * copies;
  for (let v = 0; v < S.M; v++) {
    const b = S.books[v % S.n];
    const el = document.createElement('div');
    el.className = 'tape'; el.dataset.v = v;
    el.innerHTML = `<div class="face sp">${spineSVG(b)}<i class="tag"></i></div><div class="face cv">${coverSVG(b)}</div>`;
    stage.appendChild(el);
    tapes.push({ el, sp: el.firstChild, cv: el.lastChild, tag: el.querySelector('.tag'), v, vis: true });
    lift.push(0);
  }
  updateTags();
  const idx = keepId ? Math.max(0, S.books.findIndex(b => b.id === keepId)) : 0;
  s = T = idx; activeIdx = -1;
  buildRuler();
}
function updateTags() { tapes.forEach(t => { t.tag.className = 'tag ' + tagClass(S.books[t.v % S.n]); }); }

function swapLine(ln, text, dir, instant) {
  const olds = $$('span', ln);
  if (olds.length && olds[olds.length - 1].textContent === text) return;
  const sp = document.createElement('span'); sp.textContent = text;
  if (instant || RM || !olds.length) { ln.innerHTML = ''; ln.appendChild(sp); return; }
  olds.forEach(o => {
    const py = new DOMMatrix(getComputedStyle(o).transform).m42;
    o.getAnimations().forEach(a => a.cancel());
    const a = o.animate([{ transform: `translateY(${py}px)` }, { transform: `translateY(${-dir * 105}%)` }], { duration: 650, easing: EASE, fill: 'both' });
    a.onfinish = () => o.remove();
  });
  ln.appendChild(sp);
  sp.animate([{ transform: `translateY(${dir * 105}%)` }, { transform: 'translateY(0)' }], { duration: 650, easing: EASE, fill: 'both' });
}
function setCaption(b, dir, instant) {
  if (!b) return;
  const cap = $('#cap');
  swapLine($('.ct', cap), b.title, dir, instant);
  swapLine($('.cs', cap), `${b.author} / ${JP[b.format] || ''}`, dir, instant);
  swapLine($('.cy', cap), statusLine(b), dir, instant);
}
function buildRuler() {
  const n = S.n, r = $('#ruler'); r.innerHTML = '<i class="line"></i>';
  if (!n) return;
  const pos = i => n > 1 ? i / (n - 1) : .5;
  const add = (cls, p) => { const t = document.createElement('i'); t.className = 'tk ' + cls; t.style.left = (p * 100) + '%'; r.appendChild(t); };
  for (let i = 0; i < n; i++) {
    add('maj', pos(i));
    if (i < n - 1) for (let j = 1; j <= 4; j++) add('min', pos(i) + (pos(i + 1) - pos(i)) * j / 5);
    if (i === 0 || i === n - 1 || (i + 1) % 5 === 0) {
      const l = document.createElement('span');
      l.className = 'yl' + (n > 1 && i === 0 ? ' first' : n > 1 && i === n - 1 ? ' last' : '');
      l.style.left = (pos(i) * 100) + '%'; l.textContent = String(i + 1).padStart(2, '0'); r.appendChild(l);
    }
  }
  const dot = document.createElement('i'); dot.className = 'rdot'; dot.id = 'rdot'; r.appendChild(dot);
  const hit = document.createElement('div'); hit.className = 'hit'; hit.id = 'rhit'; r.appendChild(hit);
  dotX = pos(activeIdx < 0 ? 0 : activeIdx);
}

function frame(now) {
  const dt = Math.min(.05, (now - frame.last) / 1000); frame.last = now;
  if (S.M) shelfTick(dt);
  cursorTick(dt);
  requestAnimationFrame(frame);
}
frame.last = performance.now();

function shelfTick(dt) {
  const M = S.M, n = S.n;
  const dragging = drag.on && drag.moved;
  if (RM) s = T; else s += (T - s) * (1 - Math.exp(-(dragging ? 18 : 5.2) * dt));
  if (s > 3 * M) { s -= 2 * M; T -= 2 * M; } else if (s < -3 * M) { s += 2 * M; T += 2 * M; }
  const settled = Math.abs(T - s) < .3;
  const ai = ((Math.round(s) % n) + n) % n;
  if (ai !== activeIdx) { const first = activeIdx < 0; const dir = Math.sign(T - s) || 1; activeIdx = ai; setCaption(S.books[ai], dir, first); }
  if (pendingOpen != null && Math.abs(T - s) < .02 && S.books[activeIdx] && S.books[activeIdx].id === pendingOpen && !S.panel && !S.detailOpen) { pendingOpen = null; openDetail(); }
  const overlay = S.detailOpen || !!S.panel;
  onCoverNow = settled && !overlay && mx >= 0 && Math.abs(mx - W / 2) < .55 * d && Math.abs(my - cyPx) < .55 * H;
  let tyT = 0, txT = 0;
  if (mx >= 0) {
    if (onCoverNow) { tyT = (mx - W / 2) / (.55 * d) * 8; txT = -(my - cyPx) / (H / 2) * 5; }
    else tyT = (mx - W / 2) / W * 4;
  }
  const kt = RM ? 1 : 1 - Math.exp(-7 * dt);
  tiltY += (clamp(tyT, -9, 9) - tiltY) * kt; tiltX += (clamp(txT, -6, 6) - tiltX) * kt;
  const kl = RM ? 1 : 1 - Math.exp(-12 * dt);
  for (const t of tapes) {
    const r = rel(t.v, s), ar = Math.abs(r);
    const o = smooth(Math.max(0, 1 - ar));
    const u = Ff(r);
    if (Math.abs(u) > U * 1.95) { if (t.vis) { t.el.style.display = 'none'; t.vis = false; } continue; }
    if (!t.vis) { t.el.style.display = ''; t.vis = true; }
    const sc = scl(u), k = 1 / sc;
    lift[t.v] += (((t.v === hoverV && ar > .5 && !overlay) ? 1 : 0) - lift[t.v]) * kl;
    const z = P * (1 - k) + o * H * .1;
    const x = xsc(u) * k;
    const y = (H * .5 * (1 - sc) * .42 + o * H * .012 - lift[t.v] * H * .05) * k;
    const ry = Math.sign(u) * Math.min(1, Math.abs(u) / U) * 26 * (1 - o) - 90 * o + tiltY * o;
    const rx = tiltX * o;
    t.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;
    t.el.style.zIndex = Math.round(3000 + z);
    t.sp.style.setProperty('--shade', Math.min(.6, o * .55 + (1 - sc) * .32).toFixed(3));
    t.cv.style.setProperty('--shade', ((1 - o) * .82).toFixed(3));
  }
  // ruler dot
  const dotEl = $('#rdot');
  if (dotEl) {
    const ci = ((s % n) + n) % n, i0 = Math.floor(ci), f = ci - i0;
    const pos = i => n > 1 ? i / (n - 1) : .5;
    let tgt;
    if (n === 1) tgt = .5; else if (i0 >= n - 1) tgt = f < .5 ? 1 : 0; else tgt = pos(i0) + (pos(i0 + 1) - pos(i0)) * f;
    const thr = Math.max(.17, 1.2 / Math.max(1, n - 1));
    if (RM || Math.abs(tgt - dotX) > thr) dotX = tgt; else dotX += (tgt - dotX) * (1 - Math.exp(-14 * dt));
    dotEl.style.left = (dotX * 100) + '%';
  }
  // play ring
  const pk = overlay ? 0 : smooth(Math.max(0, 1 - Math.abs(T - s) * 3));
  const pl = $('#play');
  pl.style.transform = `translate(-50%,-50%) scale(${pk.toFixed(3)})`;
  pl.style.pointerEvents = pk > .6 ? 'auto' : 'none';
}
const activeTape = () => tapes[((Math.round(s) % S.M) + S.M) % S.M];

/* ----- cursor ----- */
function cursorTick(dt) {
  if (!FINE) return;
  if (mx < 0) return;
  if (cur.x < -100) { cur.x = mx; cur.y = my; }
  const k = 1 - Math.exp(-16 * dt);
  cur.x += (mx - cur.x) * k; cur.y += (my - cur.y) * k;
  const el = $('#cursor');
  el.style.transform = `translate3d(${cur.x.toFixed(1)}px,${cur.y.toFixed(1)}px,0)`;
  let c = '';
  if (cstate.hide) c = 'hide';
  else if (cstate.btn) c = 'btn';
  else if (onCoverNow) c = 'open';
  else if (cstate.tape >= 0 && S.M && Math.abs(rel(cstate.tape, s)) > .5 && !S.detailOpen && !S.panel) c = 'spine';
  if (c !== cur.cls) { el.className = 'cursor ' + c; cur.cls = c; }
}

/* ================= navigation inputs ================= */
function step(dir) { if (!S.M || S.detailOpen || S.panel) return; T = Math.round(T) + dir; }
function goToBook(id) {
  return (async () => {
    if (S.panel) await closePanel(true);
    if (S.detailOpen) await closeDetail();
    const idx = S.books.findIndex(b => b.id === id);
    if (idx < 0 || !S.M) return;
    const c = Math.round(T);
    let dlt = (((idx - c) % S.n) + S.n) % S.n;
    if (dlt > S.n / 2) dlt -= S.n;
    T = c + dlt; pendingOpen = id;
  })();
}
function bindShelf() {
  const shelf = $('#shelf');
  shelf.addEventListener('pointerdown', e => {
    if (!S.M || S.detailOpen || S.panel || e.button > 0) return;
    drag.on = true; drag.moved = false; drag.x0 = e.clientX; drag.T0 = T;
  });
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') { mx = e.clientX; my = e.clientY; }
    else { mx = e.clientX; my = e.clientY; }
    const t = e.target;
    cstate.btn = !!(t.closest && t.closest('button,a,.hit,[data-act],.stars'));
    cstate.hide = !!(t.closest && t.closest('input,textarea'));
    const tp = t.closest && t.closest('.tape');
    cstate.tape = tp ? +tp.dataset.v : -1; hoverV = cstate.tape;
    if (drag.on) {
      const dx = e.clientX - drag.x0;
      if (!drag.moved && Math.abs(dx) > 5) drag.moved = true;
      if (drag.moved) T = drag.T0 - dx / (ws + gap);
    }
  });
  addEventListener('pointerup', () => {
    if (!drag.on) return;
    if (drag.moved) { T = Math.round(T); suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); }
    drag.on = false; drag.moved = false;
  });
  addEventListener('pointerleave', () => { hoverV = -1; });
  $('#stage').addEventListener('click', e => {
    if (suppressClick || !S.M) return;
    const tp = e.target.closest('.tape'); if (!tp) return;
    const r = rel(+tp.dataset.v, s);
    if (Math.abs(r) < .5) { if (Math.abs(T - s) < .3) openDetail(); } else T = Math.round(T + r);
  });
  addEventListener('wheel', e => {
    if (!S.M || S.detailOpen || S.panel) return;
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    T += dx / (ws + gap) * .5;
    clearTimeout(snapTimer); snapTimer = setTimeout(() => { T = Math.round(T); }, 160);
  }, { passive: true });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (S.panel && !$('#panel').classList.contains('locked')) closePanel(); else if (S.detailOpen) closeDetail(); return; }
    if (/INPUT|TEXTAREA/.test((e.target.tagName || ''))) return;
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'Enter' && !S.detailOpen && !S.panel && S.M && !/^(BUTTON|A)$/.test(e.target.tagName || '')) openDetail();
  });
  $('#prev').addEventListener('click', () => step(-1));
  $('#next').addEventListener('click', () => step(1));
  $('#play').addEventListener('click', () => openDetail());
  addEventListener('resize', measure);
  $('#ruler').addEventListener('click', e => {
    if (!S.M || !e.target.closest('#rhit') || S.detailOpen || S.panel) return;
    const rc = $('#ruler').getBoundingClientRect();
    const f = clamp((e.clientX - rc.left) / rc.width, 0, 1);
    const idx = S.n > 1 ? Math.round(f * (S.n - 1)) : 0;
    const c = Math.round(T);
    let dlt = (((idx - c) % S.n) + S.n) % S.n;
    if (dlt > S.n / 2) dlt -= S.n;
    T = c + dlt;
  });
}

/* ================= detail sheet (grows out of the cover) ================= */
let inkRAF = 0;
function startInk() {
  const cs = $$('#blots circle');
  const t0 = performance.now() - (RM ? 5000 : 0);
  cancelAnimationFrame(inkRAF);
  const run = () => {
    const t = performance.now() - t0; let done = true;
    cs.forEach((c, i) => { const p = clamp((t - 520 - BLOTS[i][2]) / 1250, 0, 1); c.setAttribute('r', (720 * (1 - Math.pow(1 - p, 3))).toFixed(1)); if (p < 1) done = false; });
    if (!done) inkRAF = requestAnimationFrame(run);
  };
  run();
}
const rectInset = rc => `inset(${rc.top}px ${innerWidth - rc.right}px ${innerHeight - rc.bottom}px ${rc.left}px round 3px)`;
const book = id => S.books.find(b => b.id === id);

function fillDetail(b) {
  const long = b.title.length > 18;
  $('#dleft').innerHTML =
    `<div class="dl"><span class="lbl sub">${esc(b.author)}<span class="jp">${JP[b.format] || ''}</span></span></div>` +
    `<div class="dl"><h2 class="dt${long ? ' long' : ''}">${esc(b.title)}</h2></div>` +
    `<div class="dl"><p class="meta">${esc([FORMAT_NAME[b.format], (b.details || '').split(',').slice(1).join(',').trim(), b.loan_days + ' days'].filter(Boolean).join(' / '))}</p></div>` +
    `<div class="dl"><p class="syn" id="dstatus"></p></div>` +
    `<div class="dl"><p class="credit" id="dcredit"></p></div>` +
    `<div class="dl"><div class="acts" id="dact"></div></div>` +
    `<div class="dl"><div id="drate"></div></div>` +
    `<div class="dl"><div id="drev"></div></div>`;
  $('#dright').innerHTML = posterSVG(b);
  rateDraft = S.myRating[b.id] || 0;
  updateDetailDynamic();
}
function btnHTML(act, label, jp, solid) { return `<button class="btnx${solid ? ' solid' : ''}" type="button" data-act="${act}">${label}<span class="jp">${jp}</span></button>`; }
function updateDetailDynamic() {
  if (!S.detailOpen && !$('#dact')) return;
  const b = book(S.detailId); if (!b || !$('#dact')) return;
  $('#dstatus').textContent = statusText(b);
  $('#dcredit').textContent = b.ratings_count ? `Rated ${b.average_rating.toFixed(1)} out of 5 by ${b.ratings_count} ${b.ratings_count === 1 ? 'reader' : 'readers'}.` : 'No ratings yet.';
  const k = stateOf(b); let a = '';
  if (k === 'mine') a = btnHTML('return', 'Return the book', '返却', true);
  else if (k === 'free') a = btnHTML('borrow', 'Borrow', '貸出', true);
  else if (k === 'yours') a = btnHTML('borrow', 'Borrow', '貸出', true) + btnHTML('leave', 'Leave the line', '取消', false);
  else if (k === 'waiting') a = btnHTML('leave', 'Leave the waiting list', '取消', false);
  else a = btnHTML('join', 'Join the waiting list', '順番待ち', true);
  $('#dact').innerHTML = a;
  // rating
  const revs = S.reviews[b.id] || [];
  const mine = revs.find(r => S.user && r.username === S.user.username);
  if (!S.everBorrowed.has(b.id)) $('#drate').innerHTML = '<p class="note">Borrow this book to rate it.</p>';
  else {
    const keep = $('#rcom') ? $('#rcom').value : (mine ? mine.comment : '');
    $('#drate').innerHTML = `<div class="rate"><span class="lbl">Your rating</span><div class="stars" role="radiogroup" aria-label="Your rating">${[1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" aria-checked="${i === rateDraft}" aria-label="${i} out of 5" data-star="${i}" class="${i <= rateDraft ? 'on' : ''}">${starSVG()}</button>`).join('')}</div>` +
      `<div class="fld"><label for="rcom">Your note (optional)</label><input id="rcom" maxlength="500" value="${esc(keep)}" autocomplete="off"></div>` +
      `<div class="acts"><button class="btnx" type="button" data-act="rate">${S.myRating[b.id] ? 'Update rating' : 'Save rating'}<span class="jp">評価</span></button></div></div>`;
  }
  $('#drev').innerHTML = revs.length ? `<div class="revs">${revs.map(r => `<div class="rv"><div class="rh"><span>${esc(r.username)}</span>${roStars(r.score)}</div>${r.comment ? `<p>${esc(r.comment)}</p>` : ''}</div>`).join('')}</div>` : '';
}
async function openDetail() {
  if (S.detailOpen || !S.M || S.panel) return;
  const b = S.books[activeIdx]; if (!b) return;
  S.detailOpen = true; S.detailId = b.id; T = Math.round(T);
  fillDetail(b);
  const el = $('#detail');
  el.style.display = 'block';
  const from = rectInset(activeTape().cv.getBoundingClientRect()), to = 'inset(0px 0px 0px 0px round 0px)';
  el.style.clipPath = to;
  el.animate({ clipPath: [from, to] }, { duration: RM ? 1 : 1050, easing: EASE_IO });
  $$('#dleft .dl>*', el).forEach((n, i) => n.animate({ transform: ['translateY(110%)', 'translateY(0)'] }, { duration: RM ? 1 : 900, delay: RM ? 0 : 620 + i * 75, easing: EASE, fill: 'backwards' }));
  startInk();
  $('#dclose').focus({ preventScroll: true });
  try { const data = await api('books/' + b.id); S.reviews[b.id] = data.reviews || []; updateDetailDynamic(); } catch (e) { /* reviews are optional */ }
}
async function closeDetail() {
  if (!S.detailOpen) return;
  S.detailOpen = false;
  const el = $('#detail');
  const to = rectInset(activeTape().cv.getBoundingClientRect()), from = 'inset(0px 0px 0px 0px round 0px)';
  const a = el.animate({ clipPath: [from, to] }, { duration: RM ? 1 : 850, easing: EASE_IO, fill: 'forwards' });
  try { await a.finished; } catch (e) { /* cancelled */ }
  el.style.display = 'none'; a.cancel(); cancelAnimationFrame(inkRAF);
}
async function doAct(act) {
  const b = book(S.detailId); if (!b || S.busy) return;
  S.busy = true;
  try {
    if (act === 'borrow') { const loan = await api(`books/${b.id}/borrow`, { method: 'POST' }); toast(`You borrowed “${b.title}”. Due ${fmtDate(loan.due_at)}.`); }
    else if (act === 'return') { const loan = S.current[b.id]; await api(`loans/${loan.id}/return`, { method: 'POST' }); toast(`You returned “${b.title}”. Rate it if you finished.`); }
    else if (act === 'join') { await api(`books/${b.id}/waitlist`, { method: 'POST' }); toast('You joined the waiting list. We will tell you when it is back.'); }
    else if (act === 'leave') { await api(`books/${b.id}/waitlist`, { method: 'DELETE' }); toast('You left the waiting list.'); }
    else if (act === 'rate') {
      if (!rateDraft) { toast('Pick 1 to 5 stars first.', true); S.busy = false; return; }
      await api(`books/${b.id}/rate`, { method: 'POST', body: { score: rateDraft, comment: ($('#rcom') || {}).value || '' } });
      toast('Rating saved.');
    }
    await refreshAll();
    const data = await api('books/' + b.id); S.reviews[b.id] = data.reviews || [];
  } catch (e) { toast(e.message, true); }
  S.busy = false;
  updateDetailDynamic();
}

/* ================= panels ================= */
const NAV_JP = { readings: '読書履歴', notifications: '通知', activity: '活動', add: '追加', menu: 'メニュー', login: 'ログイン' };
function loginHTML() {
  const reg = authMode === 'register';
  return `<div class="tabs"><button type="button" data-tab="login" class="${reg ? '' : 'on'}">Sign in</button><button type="button" data-tab="register" class="${reg ? 'on' : ''}">Create an account</button></div>` +
    `<form class="form" id="authform" novalidate><div class="fld"><label for="au">Username</label><input id="au" name="username" autocomplete="username" required></div>` +
    `<div class="fld"><label for="ap">Password</label><input id="ap" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required></div>` +
    `<p class="err" id="aerr" role="alert"></p><div><button class="btnx solid" type="submit">${reg ? 'Create my account' : 'Sign in'}<span class="jp">${reg ? '登録' : 'ログイン'}</span></button></div></form>`;
}
function stars(n) { return n ? roStars(n) : ''; }
function readingsHTML() {
  const cur = S.currentList.length ? S.currentList.map(l => `<div class="row"><div><h4><button class="lk" type="button" data-go="${l.book.id}">${esc(l.book.title)}</button></h4><p>${esc(l.book.author)}. Borrowed ${fmtDate(l.borrowed_at)}, due ${fmtDate(l.due_at)}.</p></div><button class="btnx sm solid" type="button" data-ret="${l.id}">Return<span class="jp">返却</span></button></div>`).join('') : '<p class="empty">Nothing on loan. Pick a book from the shelf and borrow it.</p>';
  const past = S.past.length ? S.past.map(l => `<div class="row"><div><h4><button class="lk" type="button" data-go="${l.book.id}">${esc(l.book.title)}</button></h4><p>${esc(l.book.author)}. ${fmtDate(l.borrowed_at)} to ${fmtDate(l.returned_at)}.</p></div><div>${l.my_rating ? stars(l.my_rating) : `<button class="btnx sm" type="button" data-go="${l.book.id}">Rate it</button>`}</div></div>`).join('') : '<p class="empty">No finished readings yet. Return a book and it appears here.</p>';
  return `<div class="pa"><a class="btnx" href="/api/me/report" download>Download my report (PDF)<span class="jp">報告書</span></a></div><h3>Reading now</h3>${cur}<h3>Finished</h3>${past}`;
}
function notesHTML() {
  if (!S.notes.length) return '<p class="empty">Nothing yet. When a book you are waiting for comes back, it shows up here.</p>';
  return S.notes.map(n => `<div class="row${n.is_read ? '' : ' unread'}"><div><h4><button class="lk" type="button" data-go="${n.book_id}">${esc(n.message)}</button></h4><p>${ago(n.created_at)}</p></div>${n.is_read ? '' : `<button class="btnx sm" type="button" data-read="${n.id}">Mark as read</button>`}</div>`).join('');
}
function activityHTML() {
  if (!S.activity.length) return '<p class="empty">Nothing yet. Borrow a book to start your activity feed.</p>';
  return S.activity.map(a => `<div class="row"><div><h4>${esc(a.message)}</h4><p>${ago(a.created_at)}</p></div></div>`).join('');
}
function addHTML() {
  const L = { printed: ['pages', 'Number of pages'], ebook: ['file_size_mb', 'File size (MB)'], audio: ['duration_minutes', 'Duration (minutes)'] }[addFormat];
  return `<form class="form" id="addform" novalidate><div class="seg" role="radiogroup" aria-label="Format">${['printed', 'ebook', 'audio'].map(f => `<button type="button" data-fmt="${f}" role="radio" aria-checked="${f === addFormat}" class="${f === addFormat ? 'on' : ''}">${FORMAT_NAME[f]}</button>`).join('')}</div>` +
    `<div class="fld"><label for="at">Title</label><input id="at" autocomplete="off" required></div><div class="fld"><label for="aa">Author</label><input id="aa" autocomplete="off" required></div>` +
    `<div class="fld"><label for="ad">${L[1]}</label><input id="ad" type="number" min="0" inputmode="numeric" data-key="${L[0]}"></div>` +
    `<p class="err" id="aerr" role="alert"></p><div><button class="btnx solid" type="submit">Add to the catalog<span class="jp">追加</span></button></div></form>`;
}
function menuHTML() {
  return `<div class="menu-list"><button type="button" data-open="readings">My readings</button><button type="button" data-open="activity">Activity</button><button type="button" data-open="notifications">Notifications${S.unread ? ' (' + S.unread + ')' : ''}</button>${S.user && S.user.is_staff ? '<button type="button" data-open="add">Add a book</button>' : ''}<button type="button" data-logout="1">Log out</button></div>`;
}
function panelDef(kind) {
  switch (kind) {
    case 'login': return { title: 'Open the archive', lede: 'Sign in to borrow books, join waiting lists and keep track of what you read.', hint: 'Demo readers: alice, bob or carol. Librarian: librarian. Password for all: test1234', body: loginHTML(), locked: true };
    case 'readings': return { title: 'My readings', lede: `${S.currentList.length} on loan, ${S.past.length} finished.`, body: readingsHTML() };
    case 'notifications': return { title: 'Notifications', lede: S.unread ? `${S.unread} unread.` : 'You are up to date.', body: notesHTML() };
    case 'activity': return { title: 'Activity', lede: 'What you did in the archive, newest first.', body: activityHTML() };
    case 'add': return { title: 'Add a book', lede: 'The loan period is set by the format: 21 days for a printed book, 14 for an e-book, 10 for an audiobook.', body: addHTML() };
    default: return { title: 'Menu', lede: S.user ? `Signed in as ${S.user.username}.` : '', body: menuHTML() };
  }
}
function fillPanel(kind) {
  const def = panelDef(kind);
  $('#panel').classList.toggle('locked', !!def.locked);
  $('#pleft').innerHTML = `<div class="dl"><span class="lbl sub">${esc(NAV_JP[kind] || '')}</span></div><div class="dl"><h2 class="pt">${esc(def.title)}</h2></div>` +
    (def.lede ? `<div class="dl"><p class="syn">${esc(def.lede)}</p></div>` : '') + (def.hint ? `<div class="dl"><p class="hint">${esc(def.hint)}</p></div>` : '');
  $('#pright').innerHTML = def.body;
}
function animatePanel() {
  $$('#pleft .dl>*').forEach((n, i) => n.animate({ transform: ['translateY(110%)', 'translateY(0)'] }, { duration: RM ? 1 : 900, delay: RM ? 0 : 300 + i * 75, easing: EASE, fill: 'backwards' }));
  $$('#pright>*').forEach((n, i) => n.animate({ clipPath: ['inset(0 0 100% 0)', 'inset(0 0 0% 0)'] }, { duration: RM ? 1 : 800, delay: RM ? 0 : 380 + Math.min(i, 10) * 60, easing: EASE, fill: 'backwards' }));
}
async function openPanel(kind) {
  if (S.detailOpen) await closeDetail();
  try {
    if (kind === 'activity') S.activity = (await api('me/activity')).results;
    else if (kind === 'notifications') await loadNotes();
    else if (kind === 'readings') await loadMine();
  } catch (e) { if (kind !== 'login') { toast(e.message, true); return; } }
  const el = $('#panel'), was = !!S.panel;
  S.panel = kind; fillPanel(kind);
  if (!was) {
    el.style.display = 'block'; el.style.clipPath = 'inset(0 0 0 0)';
    el.animate({ clipPath: ['inset(0 0 100% 0)', 'inset(0 0 0 0)'] }, { duration: RM ? 1 : 900, easing: EASE_IO });
  }
  animatePanel();
  const first = $('#pright input'); if (first) first.focus({ preventScroll: true });
}
async function closePanel(instant) {
  if (!S.panel) return;
  const el = $('#panel');
  if (el.classList.contains('locked') && !instant) return;
  S.panel = null;
  if (instant || RM) { el.style.display = 'none'; return; }
  const a = el.animate({ clipPath: ['inset(0 0 0 0)', 'inset(0 0 100% 0)'] }, { duration: 750, easing: EASE_IO, fill: 'forwards' });
  try { await a.finished; } catch (e) { /* cancelled */ }
  if (!S.panel) el.style.display = 'none';
  a.cancel();
}
function rerenderPanelBody() { if (!S.panel) return; const def = panelDef(S.panel); $('#pright').innerHTML = def.body; }
function bindPanel() {
  $('#panel').addEventListener('click', async e => {
    const t = e.target.closest('button,a'); if (!t) return;
    if (t.id === 'pclose') return closePanel();
    if (t.dataset.go) return goToBook(+t.dataset.go);
    if (t.dataset.open) return openPanel(t.dataset.open);
    if (t.dataset.logout) return logout();
    if (t.dataset.tab) { authMode = t.dataset.tab; fillPanel('login'); $('#au').focus(); return; }
    if (t.dataset.fmt) { addFormat = t.dataset.fmt; const keep = [$('#at').value, $('#aa').value]; fillPanel('add'); $('#at').value = keep[0]; $('#aa').value = keep[1]; return; }
    if (t.dataset.ret) {
      try { await api(`loans/${t.dataset.ret}/return`, { method: 'POST' }); toast('Returned. Thank you.'); await refreshAll(); rerenderPanelBody(); } catch (err) { toast(err.message, true); }
      return;
    }
    if (t.dataset.read) {
      try { await api(`notifications/${t.dataset.read}/read`, { method: 'POST' }); await loadNotes(); refreshBadge(); rerenderPanelBody(); } catch (err) { toast(err.message, true); }
    }
  });
  $('#panel').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, err = $('#aerr'); err.textContent = '';
    if (f.id === 'authform') {
      const u = $('#au').value.trim(), p = $('#ap').value;
      if (!u || !p) { err.textContent = 'Enter your username and password.'; return; }
      try {
        S.user = await api(authMode === 'register' ? 'auth/register' : 'auth/login', { method: 'POST', body: { username: u, password: p } });
        await enter();
      } catch (x) { err.textContent = x.message; }
    } else if (f.id === 'addform') {
      const title = $('#at').value.trim(), author = $('#aa').value.trim(), dv = $('#ad');
      if (!title || !author) { err.textContent = 'Enter a title and an author.'; return; }
      const details = {}; if (dv.value) details[dv.dataset.key] = Number(dv.value);
      try {
        const nb = await api('books', { method: 'POST', body: { title, author, format: addFormat, details } });
        await refreshAll(); toast(`“${nb.title}” was added to the catalog.`);
        await closePanel(); goToBook(nb.id);
      } catch (x) { err.textContent = x.message; }
    }
  });
}

/* ================= data loading ================= */
async function loadBooks() {
  const prev = S.books.map(b => b.id).join(',');
  S.books = (await api('books')).results;
  return prev !== S.books.map(b => b.id).join(',');
}
async function loadMine() {
  const h = await api('me/history');
  S.currentList = h.current; S.past = h.past; S.current = {}; S.everBorrowed = new Set(); S.myRating = {};
  h.current.forEach(l => { S.current[l.book.id] = l; S.everBorrowed.add(l.book.id); });
  [...h.past].reverse().forEach(l => { S.everBorrowed.add(l.book.id); if (l.my_rating) S.myRating[l.book.id] = l.my_rating; });
  h.current.forEach(l => { if (l.my_rating) S.myRating[l.book.id] = l.my_rating; });
}
async function loadNotes() { const n = await api('me/notifications'); S.notes = n.results; S.unread = n.unread_count; refreshBadge(); }
function refreshBadge() { const c = $('#cnt'); c.textContent = S.unread; c.dataset.n = S.unread; }
async function refreshAll(initial) {
  const keep = S.books[activeIdx] ? S.books[activeIdx].id : null;
  await Promise.all([loadMine(), loadNotes()]);
  const changed = await loadBooks();
  if (initial || changed) buildShelf(initial ? null : keep);
  else { updateTags(); if (S.books[activeIdx]) setCaption(S.books[activeIdx], 1, false); }
  if (S.detailOpen) updateDetailDynamic();
  if (S.panel && S.panel !== 'login') rerenderPanelBody();
}

/* ================= session ================= */
let pollTimer = 0;
function applyUser() {
  const who = $('#who'), logoutBtn = $('#logout');
  who.hidden = !S.user; who.textContent = S.user ? S.user.username : '';
  logoutBtn.hidden = !S.user; $('#nav-add').hidden = !(S.user && S.user.is_staff);
}
async function enter() {
  applyUser();
  await refreshAll(true);
  $('#panel').classList.remove('locked');
  await closePanel();
  clearInterval(pollTimer);
  pollTimer = setInterval(poll, 15000);
}
async function poll() {
  if (!S.user || document.hidden || S.busy) return;
  const before = S.unread;
  try { await refreshAll(); if (S.unread > before && S.notes[0]) toast(S.notes.find(n => !n.is_read).message); } catch (e) { /* offline: try next time */ }
}
function sessionEnded() {
  S.user = null; clearInterval(pollTimer); applyUser(); S.books = []; buildShelf(); authMode = 'login';
  if (S.detailOpen) { S.detailOpen = false; $('#detail').style.display = 'none'; }
  S.panel = null; openPanel('login');
}
async function logout() {
  try { await api('auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
  S.user = null; S.notes = []; S.unread = 0; refreshBadge(); applyUser();
  S.books = []; clearInterval(pollTimer);
  if (S.detailOpen) await closeDetail();
  authMode = 'login'; S.panel = null; buildShelf(); await openPanel('login');
}

/* ================= toast ================= */
let toastTimer = 0;
function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 4200);
}

/* ================= boot ================= */
function bindChrome() {
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]');
    if (o && !e.target.closest('#panel')) { if (S.user) openPanel(o.dataset.open); return; }
    if (e.target.closest('#logout')) logout();
    else if (e.target.closest('#home')) { if (S.panel && !$('#panel').classList.contains('locked')) closePanel(); if (S.detailOpen) closeDetail(); }
    else if (e.target.closest('#dclose')) closeDetail();
    const star = e.target.closest('[data-star]');
    if (star) { rateDraft = +star.dataset.star; $$('#drate [data-star]').forEach(b => { const on = +b.dataset.star <= rateDraft; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(+b.dataset.star === rateDraft)); }); return; }
    const act = e.target.closest('#detail [data-act]'); if (act) doAct(act.dataset.act);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
}
async function boot() {
  setupGrain(); measure(); bindShelf(); bindPanel(); bindChrome();
  document.fonts && document.fonts.ready.then(measure);
  requestAnimationFrame(frame);
  try { S.user = await api('auth/me'); await enter(); }
  catch (e) { if (e.status === 401) openPanel('login'); else { openPanel('login'); toast(e.message, true); } }
}
boot();
})();
