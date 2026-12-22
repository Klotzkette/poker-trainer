'use strict';
/* =====================================================================
   PAGE: state, table, coach, training, dialogs
   ===================================================================== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
function setHTML(el, html) { if (el.__h !== html) { el.innerHTML = html; el.__h = html; } }
const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const STANDALONE = document.documentElement.hasAttribute('data-site');   // the website copy marks itself (it has no "ask the coach" box)

const BLINDS = [[5, 10], [10, 20], [25, 50], [50, 100], [100, 200], [500, 1000]];
const SPEEDS = [1.7, 1, 0.5];
const REF_TABS = ['rules', 'rank', 'combos', 'gloss'];
const CAT_COLS = ['name', 'str', 'p0', 'p1', 'p2', 'p3', 'outs'];
const SET = { variant: 'holdem', n: 6, blind: 1, buyinBB: 100, speed: 1, coach: 'show', name: 'Tom', open: false, hint: true, banter: 0, banterOn: 1, talkTips: 0,
  level: 1, warn: true, theme: 'auto', refTab: 'rules', catSort: 'name', catDir: 1, catKind: 'all', seen: 0, musicVol: 60, musicStyle: 'mix', become: true, deal: true };
const STATS = { right: 0, total: 0, streak: 0, best: 0 };
const UI = { betTo: 0, turnKey: '', discard: [], fast: false, hold: false, shownBoard: 0, shownHand: 0, drillType: 'all', draft: null,
  peekHand: -1, warn: null, rewound: false, dealing: false, refTab: 'rules', refGame: 'holdem', glossTerm: '', catOpen: '', catSuit: null, jokerNext: '', cheatSay: '' };
const TALK = { who: -1, shown: -1, last: 0, hideT: 0, used: {}, lastLine: '', key: '', sec: 0, nextAt: Infinity, count: 0, folds: 0, hello: false, overHand: -1 };
const HIST = { past: [], future: [] };      // earlier and later states of the game, for stepping back and forward
let LANG = 'de', tr = TX.de;
let G = null, paused = false, timer = 0, pending = null;
let QUIZ = null, DRILL = null, EQ = {}, ODDS = {}, QDONE = {};
let sampleFn = null, aiBusy = false, aiCtl = null, aiTurns = [];

/* ---------- formatting ---------- */
let _fmt = null, _fmtLang = '';
function eur(c) {
  if (_fmtLang !== LANG) { _fmt = new Intl.NumberFormat(tr.locale, { style: 'currency', currency: 'EUR' }); _fmtLang = LANG; }
  return _fmt.format(c / 100);
}
function seur(c) { return (c > 0 ? '+' : c < 0 ? '\u2212' : '') + eur(Math.abs(c)); }
function num(x, d) { return x.toLocaleString(tr.locale, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
function pct(x, d) { return num(x * 100, d === undefined ? 1 : d) + tr.pctSign; }
function fpct(x) { return (x * 100).toLocaleString(tr.locale, { minimumSignificantDigits: 2, maximumSignificantDigits: 3 }) + tr.pctSign; }   // large and tiny shares alike
/* The rule of thumb written out, for n outs and 1, 2 or 3 cards to come: "9 × 2", and for two cards with many outs what is taken off
   (headCut): "15 × 4 − 7". v: what it comes to in percent. ok: false where the rule for two cards is no use any more (too many cards). */
function ruleCalc(n, cards, deck) {
  const per = deck === 36 ? 3 : 2, cut = cards === 2 ? headCut(n, deck) : 0;
  return { v: n * per * cards - cut, cut, per, lhs: `${n} × ${per * cards}${cut ? ` − ${cut}` : ''}`, ok: cards !== 2 || n <= HEAD_MAX[deck === 36 ? 36 : 52] };
}
/* what a rule comes to, as it is said: whole numbers as they are (35 %), small ones with the decimals they need (3,6 %, 0,08 %) */
function rulePct(v) { return num(v, v % 1 === 0 ? 0 : v < 0.95 ? 2 : 1) + tr.pctSign; }
function nb(x) { return `<span class="nw">${x}</span>`; }            // a sum stays on one line
/* a chance in words: "1 von 5". fqAbout says "etwa" before it, as every such fraction is rounded. */
function fq(p) { if (!(p > 0)) return tr.fqZero; const f = freqOf(p); return f.a === 0 ? tr.fqNever : f.a >= f.b ? (p >= 0.99995 ? tr.fqSure : tr.fqAlways) : tr.fq(num(f.a), num(f.b)); }
function fqAbout(p) { const f = freqOf(p); return f.a === 0 || f.a >= f.b ? fq(p) : tr.fqAbout(fq(p)); }
function card(c, cls) {
  const r = c >> 2, s = c & 3, ch = RANK_CH[r], court = r >= 9 && r <= 11, pip = `<svg aria-hidden="true"><use href="#su${s}"/></svg>`;
  return `<span class="card${s === 1 || s === 2 ? ' red' : ''}${court ? ' court' : r === 12 ? ' ace' : ''}${cls ? ' ' + cls : ''}" role="img" aria-label="${tr.rank1[r]} ${tr.suit[s]}">`
    + `<span class="ix">${ch}${pip}</span><span class="mid">${court ? `<b>${ch}</b>` : ''}${pip}</span><span class="ix flip">${ch}${pip}</span></span>`;
}
function initial(name) { return esc((Array.from(String(name).trim())[0] || '?').toUpperCase()); }
function chipCls(a) { const r = a / G.bb; return r < 2 ? 'c1' : r < 8 ? 'c2' : r < 30 ? 'c3' : 'c4'; }
function potChips(a) {
  const r = a / G.bb, n = r < 6 ? 1 : r < 20 ? 2 : r < 60 ? 3 : 4; let s = '<span class="chips" aria-hidden="true">';
  for (let i = 1; i <= n; i++) s += `<i class="chip c${i}"></i>`;
  return s + '</span>';
}
function back(cls) { return `<span class="card back${cls ? ' ' + cls : ''}" aria-hidden="true"></span>`; }
function ct(c) {
  const r = c >> 2, s = c & 3;
  return `<span class="ct${s === 1 || s === 2 ? ' red' : ''}" role="img" aria-label="${tr.rank1[r]} ${tr.suit[s]}">${RANK_CH[r]}<svg aria-hidden="true"><use href="#su${s}"/></svg></span>`;
}
function cts(cs) { return cs.map(ct).join(''); }
/* A score in words. `v` names the game the score comes from (short deck swaps two ranks); without it, the game being played. */
function describe(score, v) {
  const c = catId(v || (G ? G.variant : 'holdem'), score), a = (score >> 16) & 15, b = (score >> 12) & 15;
  switch (c) {
    case 8: return a === 12 ? tr.cat[9] : tr.d8(tr.rank1[a]);
    case 7: return tr.d7(tr.rankN[a]);
    case 6: return tr.d6(tr.rankN[a], tr.rankN[b]);
    case 5: return tr.d5(tr.rank1[a]);
    case 4: return tr.d4(tr.rank1[a]);
    case 3: return tr.d3(tr.rankN[a]);
    case 2: return tr.d2(tr.rankN[a], tr.rankN[b]);
    case 1: return tr.d1(tr.rankN[a]);
    default: return tr.d0(tr.rank1[a]);
  }
}
function catOf(score, v) { const c = catId(v || (G ? G.variant : 'holdem'), score); return c === 8 && ((score >> 16) & 15) === 12 ? 9 : c; }
function nm(i) { return esc(G.players[i].name); }
/* a small question mark that opens the glossary at one term */
function qm(term) { const g = tr.gloss.find(x => x.k === term), lab = tr.qmAria + (g ? ' ' + g.t : ''); return `<button type="button" class="qm" data-term="${term}" aria-label="${esc(lab)}" title="${esc(lab)}">?</button>`; }
/* a key term, marked by hand where the search for terms would not find it (see markTerms) */
function tm(ref, text) { return `<dfn class="term" role="button" tabindex="0" data-k="${ref}">${text}</dfn>`; }
/* two own cards in words: what the shorthand such as A6o stands for */
function tagWords(c1, c2) {
  let a = c1 >> 2, b = c2 >> 2; if (a < b) { const t = a; a = b; b = t; }
  return a === b ? tr.tagPair(tr.rankN[a]) : (c1 & 3) === (c2 & 3) ? tr.tagSuited(tr.rank1[a], tr.rank1[b]) : tr.tagOff(tr.rank1[a], tr.rank1[b]);
}
/* a card that is still missing: only a rank (any suit), only a suit (any rank), both, or any card at all */
function ghost(x) {
  const lab = x.r >= 0 && x.s >= 0 ? `${tr.rank1[x.r]} ${tr.suit[x.s]}` : x.r >= 0 ? tr.bcAnyRank(tr.rank1[x.r]) : x.s >= 0 ? tr.bcAnySuit(tr.suit[x.s]) : tr.bcAny;
  return `<span class="card sm ghost${x.s === 1 || x.s === 2 ? ' red' : ''}" role="img" aria-label="${tr.bcNeed}: ${lab}" title="${tr.bcNeed}: ${lab}"><span class="ix">${x.r >= 0 ? RANK_CH[x.r] : ''}${x.s >= 0 ? `<svg aria-hidden="true"><use href="#su${x.s}"/></svg>` : x.r < 0 ? '?' : ''}</span></span>`;
}

/* ---------- remembered settings ---------- */
function save() { try { localStorage.setItem('pokertrainer1', JSON.stringify({ set: SET, lang: LANG, stats: STATS })); } catch (e) { /* storage may be blocked */ } }
function load() {
  try {
    const d = JSON.parse(localStorage.getItem('pokertrainer1') || 'null');
    if (d) { Object.assign(SET, d.set || {}); Object.assign(STATS, d.stats || {}); if (d.lang === 'en' || d.lang === 'de') LANG = d.lang; }
  } catch (e) { /* start with defaults */ }
  cleanSet();
}
function cleanSet() {
  if (!VARIANT_KEYS.includes(SET.variant)) SET.variant = 'holdem';
  SET.n = Math.max(4, Math.min(8, SET.n | 0 || 6));
  SET.blind = Math.max(0, Math.min(BLINDS.length - 1, SET.blind | 0));
  if (![50, 100, 200].includes(SET.buyinBB)) SET.buyinBB = 100;
  SET.speed = Math.max(0, Math.min(2, SET.speed | 0));
  if (!['off', 'show', 'quiz'].includes(SET.coach)) SET.coach = 'show';
  SET.name = String(SET.name || 'Tom').slice(0, 14);
  SET.banter = Math.max(0, Math.min(2, SET.banter | 0)); SET.banterOn = SET.banterOn === 2 ? 2 : 1; SET.talkTips = Math.max(0, SET.talkTips | 0);
  SET.musicVol = Math.max(0, Math.min(100, SET.musicVol === undefined ? 60 : SET.musicVol | 0));
  if (!MUSIC.STYLE_KEYS.includes(SET.musicStyle) && !MUSIC.GROUP_KEYS.includes(SET.musicStyle) && SET.musicStyle !== 'auto') SET.musicStyle = 'mix';      // the standard: everything mixed, with the band
  SET.become = SET.become !== false; SET.deal = SET.deal !== false;
  SET.level = Math.max(0, Math.min(2, SET.level === undefined ? 1 : SET.level | 0));
  SET.warn = SET.warn !== false;
  if (!['auto', 'light', 'dark'].includes(SET.theme)) SET.theme = 'auto';
  if (!REF_TABS.includes(SET.refTab)) SET.refTab = 'rules';
  if (!CAT_COLS.includes(SET.catSort)) SET.catSort = 'name';
  SET.catDir = SET.catDir === -1 ? -1 : 1;
  if (!['all', 'made', 'draw', 'start'].includes(SET.catKind)) SET.catKind = 'all';
  for (const k of ['right', 'total', 'streak', 'best']) STATS[k] = Math.max(0, STATS[k] | 0);
}
/* Light or dark. The page keeps its own choice in an attribute of its own (data-app-theme); data-theme belongs to the viewer on claude.ai,
   which sets it from outside, and is only read here. 'auto' takes what the viewer says and otherwise what the device says. */
const DARK_MQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false };
function autoDark() { const h = document.documentElement.getAttribute('data-theme'); return h === 'dark' || (h !== 'light' && !!DARK_MQ.matches); }
function isDark() { return SET.theme === 'dark' || (SET.theme === 'auto' && autoDark()); }
function applyTheme() {
  const r = document.documentElement;
  if (SET.theme === 'auto') r.removeAttribute('data-app-theme'); else r.setAttribute('data-app-theme', SET.theme);
}
function toggleLook() {                     // the button and the D key: the other look; back at what the device would show anyway, the choice is "automatic" again
  const dark = !isDark();
  SET.theme = dark === autoDark() ? 'auto' : dark ? 'dark' : 'light';
  save(); applyTheme(); renderFx();
}

/* ---------- running the game ---------- */
function cfg() { const b = BLINDS[SET.blind]; return { variant: SET.variant, n: SET.n, sb: b[0], bb: b[1], buyin: b[1] * SET.buyinBB, heroName: SET.name, level: SET.level }; }
function stopTimer() { clearTimeout(timer); timer = 0; pending = null; dealEnd(true); }
/* plus: a wait on top that does not go faster or slower with the speed of the opponents (the time the deal takes) */
function schedule(fn, ms, plus) {
  clearTimeout(timer); pending = fn;
  if (paused) return;
  timer = setTimeout(() => { pending = null; timer = 0; fn(); }, ms * SPEEDS[SET.speed] + (plus || 0));
}
function setPaused(v) {
  if (paused === v) return;
  paused = v;
  if (v) { clearTimeout(timer); timer = 0; } else if (pending) schedule(pending, 350);
}
function newGame(keep, intro) {                                   // intro: you started this game yourself, so it opens with the short "here we go" card
  stopTimer(); hideTalk();                                          // before the seats change
  G = createGame(cfg());
  if (keep && keep.stacks && keep.stacks.length === G.players.length) {
    G.players.forEach((p, i) => { p.stack = Math.max(0, keep.stacks[i] | 0); p.buyins = Math.max(1, (keep.buyins && keep.buyins[i]) | 0); });
    G.button = (keep.button | 0) % G.players.length; G.handNo = keep.handNo | 0;
  }
  HIST.past.length = 0; HIST.future.length = 0;
  QUIZ = null; QDONE = {}; TALK.folds = 0; TALK.key = '';
  UI.peekHand = -1; UI.warn = null; UI.rewound = false; UI.jokerNext = ''; UI.shownHand = 0;
  buildSeats();
  nextHand(intro);
}
function nextHand(intro) {
  stopTimer(); UI.hold = false; UI.rewound = false; UI.warn = null; paused = anyDlgOpen();
  if (G.players[0].stack < G.unit) {
    render(); $('bustText').textContent = tr.bustText(eur(G.buyin));
    const q = SET.banter ? pickLine('bust') : null, qe = $('bustQuip');
    qe.hidden = !q; if (q) qe.textContent = G.players[q.i].name + ': ' + tr.quote(q.text);
    openDlg('dlgBust'); return;
  }
  if (G.phase === 'over') remember();                               // so that stepping back also reaches the hand before
  if (Object.keys(QDONE).length > 60) QDONE = {};
  G.log.length = 0; EQ = {}; ODDS = {}; QUIZ = null; aiTurns = [];
  G.level = SET.level;
  startHand(G);                                                     // shuffles the whole deck afresh (see fairShuffle)
  $('coach').scrollTop = 0;
  UI.discard = []; UI.fast = false; UI.turnKey = ''; UI.shownBoard = 0;
  const wait = dealPlan(!!intro);                                   // 0: no deal to watch (switched off, or nobody is looking)
  loop(wait);
  if (UI.dealing) dealShow();
}
function peek() {
  if (!G || G.phase === 'idle') return 'idle';
  if (G.phase === 'over') return 'over';
  if (G.phase === 'draw' || G.phase === 'toss') return G.players[G.drawIdx].hero ? 'hero' : 'botdraw';
  if (G.toAct === -1) return 'street';
  return G.players[G.toAct].hero ? 'hero' : 'bot';
}
function isAuto(k) { return k === 'bot' || k === 'street' || k === 'botdraw'; }
function autoStep() {
  const k = peek(); if (!isAuto(k)) return false;
  dealEnd(true);
  remember();
  if (k === 'botdraw') {
    const i = G.drawIdx;
    if (G.phase === 'toss') doToss(G, i, botToss(G, i)); else doDraw(G, i, drawPlan(G.players[i].cards).discard);
  } else if (k === 'street') nextStreet(G);
  else { const i = G.toAct; act(G, i, botAct(G, i)); afterAction(G); }
  G.tick++;
  return true;
}
function loop(wait) {                                               // wait: the deal is being shown first and takes this long
  render();
  const k = peek();
  if (k === 'over') handOverTalk();
  if (!isAuto(k)) return;
  schedule(() => { UI.rewound = false; autoStep(); loop(); }, wait ? AFTER_DEAL : UI.fast ? 260 : k === 'street' ? 900 : 850, wait);
}
function anyDlgOpen() { return TIP.open || !!document.querySelector('dialog[open]'); }      // a short explanation that is open holds the game like a dialog
function heroAct(type, force) {
  if (peek() !== 'hero' || G.phase !== 'betting' || anyDlgOpen() || UI.dealing) return;
  const L = legal(G, 0);
  if (type === 'call' && L.toCall === 0) type = 'check';
  if ((type === 'check' && L.toCall > 0) || (type === 'fold' && L.canCheck) || (type === 'raise' && !L.canRaise)) return;
  if (!force && !(UI.warn && UI.warn.type === type)) {              // asking twice for the same move means: do it anyway
    const w = blunder(type, L);
    if (w) { UI.warn = { type, text: w }; renderActions(); return; }
  }
  UI.warn = null; UI.rewound = false;
  remember();
  act(G, 0, type === 'raise' ? { type, to: UI.betTo } : { type });
  if (type === 'fold') UI.fast = true;
  afterAction(G); G.tick++;
  heroSaid(type);
  loop();
}
function heroDraw() {                                               // swap cards (Five Card Draw) or throw cards away (Crazy Pineapple, Irish)
  if (peek() !== 'hero' || (G.phase !== 'draw' && G.phase !== 'toss') || anyDlgOpen() || UI.dealing) return;
  const d = UI.discard.slice();
  if (G.phase === 'toss') { if (d.length !== rulesOf(G.variant).toss) return; remember(); doToss(G, 0, d); }
  else { remember(); doDraw(G, 0, d); }
  UI.discard = []; UI.rewound = false; G.tick++;
  loop();
}
function skipHand() {
  stopTimer(); UI.hold = false; UI.rewound = false; paused = anyDlgOpen();
  for (let g = 0; g < 3000 && autoStep(); g++) { /* play the computer players out */ }
  loop();
}
function toggleHold() {
  UI.hold = !UI.hold; if (!UI.hold) UI.rewound = false;
  setPaused(UI.hold || anyDlgOpen());
  if (!UI.hold && !pending) loop(); else renderActions();
}
function heroOpp() { return liveCount(G) - (G.players[0].folded ? 0 : 1); }
function stageKey() {
  if (G.phase === 'over') return 'over';
  if (!rulesOf(G.variant).board) return G.phase === 'draw' ? 'draw' : G.street === 0 ? 'd1' : 'd2';
  if (G.phase === 'toss') return 'toss';
  return ['pre', 'flop', 'turn', 'river'][G.street];
}

/* ---------- here we go: a short card at the start of a game, and the deal at the start of every hand ----------
   Only for the eye. startHand() has dealt the hand before any of this, and nothing here touches the game. A card that has not
   landed yet is drawn but not shown (class wait), so everything has its final place from the first moment. What would give
   the cards away (the odds, the coach) stays hidden meanwhile. A click on the table or on your corner, or a key, ends it. */
const DEAL = { got: [], t: [], fx: [], intro: false, motion: true, up: -1, size: '' };
const winSize = () => window.innerWidth + 'x' + window.innerHeight;
const NOMOTION = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const GO_MS = 2300, AFTER_DEAL = 420;
function dealList() {                                               // one card each, beginning left of the button, as often as the game has own cards
  const n = G.players.length, per = Math.max(...G.players.map(p => p.cards.length)), list = [];
  for (let k = 0; k < per; k++) for (let j = 1; j <= n; j++) { const i = (G.button + j) % n; if (k < G.players[i].cards.length) list.push([i, k]); }
  return list;
}
function dealTimes() {
  const pace = Math.sqrt(SPEEDS[SET.speed]), count = dealList().length, gap = Math.max(22, Math.min(80, 800 / count)) * pace, fly = 300 * pace;   // about a second and a third, however many cards
  return { pre: 200, gap, fly, total: 200 + (count - 1) * gap + fly + 60 };
}
function dealPlan(intro) {                                          // decides whether there is a deal to watch; returns how long it will take
  dealEnd(true);
  if (!SET.deal || !G || G.phase !== 'betting' || !G.players[0].cards.length || document.hidden || anyDlgOpen()) return 0;
  const motion = !NOMOTION.matches && typeof Element.prototype.animate === 'function';
  if (!intro && !motion) return 0;
  UI.dealing = true; DEAL.intro = intro; DEAL.motion = motion; DEAL.up = -1; DEAL.size = winSize();
  DEAL.got = G.players.map(() => 0);
  $('app').classList.add('dealing');
  return (intro ? GO_MS : 0) + (motion ? dealTimes().total : 0);
}
function goText() {
  $('goSub').textContent = `${tr.vname[G.variant]} · ${tr.playersN(G.players.length)} · Blinds ${eur(G.sb)} / ${eur(G.bb)}`;
  $('goLine').textContent = tr.goLine(rulesOf(G.variant).hole);
}
function dealShow() {                                               // called once the new hand is drawn
  if (!DEAL.intro) { dealFly(); return; }
  goText(); $('go').style.setProperty('--go-ms', GO_MS + 'ms'); $('go').hidden = false;
  DEAL.t.push(setTimeout(dealGo, GO_MS));
}
function dealGo() {                                                 // the card has had its time, or its button was pressed: now the cards
  if (!UI.dealing || !DEAL.intro) return;
  DEAL.intro = false; for (const t of DEAL.t) clearTimeout(t); DEAL.t.length = 0;
  $('go').hidden = true;
  if (!DEAL.motion) { dealSkip(); return; }
  renderActions(); dealFly();
  if (pending && !paused) schedule(pending, AFTER_DEAL, dealTimes().total);
}
function dealFly() {
  const T = dealTimes(), tb = $('table').getBoundingClientRect(), mid = (document.querySelector('#center .board, #center .nb') || $('center')).getBoundingClientRect(), deck = $('deck');
  deck.style.left = (mid.left + mid.width / 2 - tb.left).toFixed(1) + 'px'; deck.style.top = (mid.top + mid.height / 2 - tb.top).toFixed(1) + 'px';
  deck.hidden = false;
  dealList().forEach(([i, k], n) => DEAL.t.push(setTimeout(() => flyCard(i, k, T.fly), T.pre + n * T.gap)));
  DEAL.t.push(setTimeout(() => dealEnd(), T.total));
}
function flyCard(i, k, ms) {
  if (!UI.dealing) return;
  const land = () => { if (!UI.dealing) return; DEAL.got[i] = Math.max(DEAL.got[i], k + 1); DEAL.up = i === 0 ? k : -1; if (i === 0) renderDock(); else renderSeats(); };
  const to = document.querySelectorAll(i === 0 ? '#dockMain .hand .card' : '#seat' + i + ' .hc .card')[k], from = document.querySelector('#deck .card');
  if (!to || !from) { land(); return; }
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), o = $('fly').getBoundingClientRect(), w = to.offsetWidth, h = to.offsetHeight;
  const bx = b.left + b.width / 2, by = b.top + b.height / 2, rot = getComputedStyle(to).rotate, el = document.createElement('span');
  el.className = 'card back flyc' + (i === 0 ? '' : ' sm'); el.style.setProperty('--w', w + 'px');
  el.style.left = (bx - w / 2 - o.left).toFixed(1) + 'px'; el.style.top = (by - h / 2 - o.top).toFixed(1) + 'px';
  $('fly').appendChild(el);
  const fx = el.animate([{ transform: `translate(${(a.left + a.width / 2 - bx).toFixed(1)}px, ${(a.top + a.height / 2 - by).toFixed(1)}px) rotate(0deg) scale(${(a.width / w).toFixed(3)})` },
    { transform: `translate(0px, 0px) rotate(${rot && rot !== 'none' ? rot : '0deg'}) scale(1)` }], { duration: ms, easing: 'cubic-bezier(.22, .7, .25, 1)', fill: 'both' });
  DEAL.fx.push(fx);
  fx.onfinish = () => { el.remove(); land(); };
}
function dealEnd(quiet) {                                           // everything lies where it belongs; quiet: the caller draws the page itself
  if (!UI.dealing) return;
  UI.dealing = false; DEAL.intro = false; DEAL.up = -1;
  for (const t of DEAL.t) clearTimeout(t); DEAL.t.length = 0;
  for (const f of DEAL.fx) { f.onfinish = null; try { f.cancel(); } catch (e) { /* gone already */ } } DEAL.fx.length = 0;
  $('fly').textContent = ''; $('go').hidden = true; $('deck').hidden = true;
  $('app').classList.remove('dealing');
  if (!quiet && G) render();
}
function dealSkip() {                                               // you have seen enough: the game goes on at once
  if (!UI.dealing) return false;
  dealEnd();
  if (pending && !paused) schedule(pending, 300);
  return true;
}

/* ---------- back, forward, once more ----------
   Before every move the whole game is put aside, random numbers included. Going back puts such a copy in place again:
   the cards come in the same order, and the computer players decide the same way for as long as you do. */
function copyGame(g) { return typeof structuredClone === 'function' ? structuredClone(g) : JSON.parse(JSON.stringify(g)); }
function remember() { HIST.past.push(copyGame(G)); if (HIST.past.length > 320) HIST.past.shift(); HIST.future.length = 0; }
function canBack() { return HIST.past.length > 0; }
function canFwd() { return HIST.future.length > 0 || isAuto(peek()); }
function canReplay() { return HIST.past.length > 0 && HIST.past[HIST.past.length - 1].handNo === G.handNo; }
function landed(rewound) {
  stopTimer(); hideTalk();
  G.level = SET.level;
  UI.discard = []; UI.turnKey = ''; UI.warn = null; UI.rewound = rewound;
  UI.fast = G.players[0].folded && G.phase !== 'over';
  UI.hold = isAuto(peek());                                         // nothing runs on by itself after a step
  paused = UI.hold || anyDlgOpen();
  QUIZ = null; TALK.key = '';
  loop();
}
function stepBack() {
  if (!canBack()) return false;
  HIST.future.push(G); G = HIST.past.pop();
  landed(true); return true;
}
function stepForward() {
  if (HIST.future.length) { HIST.past.push(G); G = HIST.future.pop(); landed(HIST.future.length > 0); return true; }
  if (!isAuto(peek())) return false;
  stopTimer(); autoStep();
  landed(false); return true;
}
function replayHand() {
  if (!canReplay()) return false;
  while (HIST.past.length && HIST.past[HIST.past.length - 1].handNo === G.handNo) { HIST.future.push(G); G = HIST.past.pop(); }
  landed(true); return true;
}

/* ---------- table layout ---------- */
function buildSeats() {
  const n = G.players.length; let h = '';
  for (let i = 1; i < n; i++) h += `<div class="seat" id="seat${i}" style="--avc:var(--av${i})"></div>`;
  for (let i = 0; i < n; i++) h += `<div class="bet" id="bet${i}" hidden></div>`;
  $('seats').innerHTML = h;
  LOWDUE = true; layoutTable();                                    // whether the window is too low is asked once the new game is drawn
}
/* Your corner of the table. The plate with the odds stands beside your cards where there is room for it (with shorter labels
   when it is tight), otherwise it lies under them. Decided by the room alone, not by what the plate says at the moment, so
   nothing jumps from street to street. Returns whether the arrangement changed. */
/* Room right of your cards, in px: from PLATE_SIDE on the plate stands beside them, complete (rule of thumb, exact, the chance in words), with short labels
   and set a little closer; from PLATE_EASE on at its normal spacing; from PLATE_WIDE on with full labels and the average. Below PLATE_SIDE it lies under the
   cards, where it has all the room. In the panel of a phone or a low window the column with the words needs PANEL_FQ (PANEL_FQ_SIDE beside the cards). */
const PLATE_SIDE = 280, PLATE_EASE = 304, PLATE_WIDE = 354, PANEL_FQ = 290, PANEL_FQ_SIDE = 318;
function fitDock() {
  const d = $('dock'), di = $('dockInfo'), was = d.classList.contains('stack');
  d.classList.remove('stack', 'tight', 'dense', 'roomy', 'mid', 'nofq');
  if (d.classList.contains('mini')) {                              // in the panel with the buttons the cards arrange themselves
    const hand = d.querySelector('.hand'), side = window.matchMedia && window.matchMedia('(min-width: 641px)').matches;      // a low window: the odds stand beside the cards and your name
    d.classList.toggle('nofq', !!hand && (side ? d.clientWidth - hand.offsetWidth - 190 < PANEL_FQ_SIDE : d.clientWidth < PANEL_FQ));      // beside the cards your name and hand keep their room
    return was;
  }
  const hand = d.querySelector('.hand'), me = d.querySelector('.me');
  if (!hand) return was;
  const dr = d.getBoundingClientRect(), room = dr.right - hand.getBoundingClientRect().right - 14;   // right of the cards
  let stack = room < PLATE_SIDE || (!!me && me.getBoundingClientRect().left < dr.left - 1);
  if (!stack) {
    const wide = () => di.firstChild && di.scrollWidth > di.clientWidth + 1;
    d.classList.toggle('tight', d.clientWidth < 790 || room < PLATE_WIDE);
    d.classList.toggle('dense', room < PLATE_EASE);
    if (wide()) { d.classList.add('tight'); if (wide()) { d.classList.add('dense'); if (wide()) { d.classList.add('nofq'); stack = wide(); } } }      // the safety net, should a text ever be longer than planned: closer, then without the words, then under the cards
  }
  if (stack) {
    const roomy = d.clientWidth >= 664;
    d.classList.remove('dense', 'nofq'); d.classList.add('stack'); d.classList.toggle('roomy', roomy); d.classList.toggle('tight', !roomy);      // a narrow corner: short labels under the cards as well
    if (di.firstChild && di.scrollWidth > di.clientWidth + 1) d.classList.add('nofq');
    d.classList.toggle('mid', !!me && (d.clientWidth - hand.offsetWidth - 28) / 2 >= me.offsetWidth + 2);
  }
  return stack !== was;
}
/* How tall the table may be. What stands above it and what has to fit under it (the part of your corner that hangs below the
   table, and the bar with the buttons when it is your turn) go to the style sheet, which narrows the table in a low window.
   Neither depends on the size of the table, so this cannot chase its own tail. Both start from an estimate for the width of
   the window and only ever grow to what was really seen there, so the table does not breathe from move to move. */
/* how tall the bar with the buttons gets when it is your turn, for a play column of width P (measured; pot limit and fixed limit add a line) */
function barRoom(P, limit) { return (P >= 745 ? 130 : 150) + (limit === 'pot' ? (P >= 745 ? 28 : 48) : limit === 'fixed' ? 14 : 0); }
const FIT = {}, WHY_ROOM = 41;                                      // the line under your cards that says why: two lines and the gap above
function fitTable() {
  const el = $('table'), play = el.parentElement, d = $('dock'), a = $('actions'), tr0 = el.getBoundingClientRect();
  const P = play.clientWidth, hw = parseFloat(getComputedStyle(d).getPropertyValue('--hw')) || 78, stack = d.classList.contains('stack'), phone = d.classList.contains('mini');
  const lim = rulesOf(G ? G.variant : SET.variant).limit, pot = lim === 'pot', bar0 = barRoom(P, lim);
  const key = Math.round(P / 24) + (phone ? (el.classList.contains('portrait') ? 'p' : 'l') : stack ? 's' : 'b') + hw + (pot ? 'P' : '');
  const f = FIT[key] || (FIT[key] = phone ? { hang: 0, bar: el.classList.contains('portrait') ? (pot ? 374 : 334) : 107 + bar0 }
    : { hang: Math.round((stack ? hw * 0.62 + 8 + 80 : Math.max(hw * 0.62, 140 - hw * 0.78) + 6) + (SET.coach === 'off' ? 0 : WHY_ROOM)), bar: bar0 });
  const mine = a.classList.contains('myturn') && !a.classList.contains('warned');
  if (phone) { const h = $('hold').offsetHeight; if (mine && h > f.bar) f.bar = h; }       // the whole panel with cards and buttons
  else {
    const hang = Math.ceil(d.getBoundingClientRect().bottom - tr0.bottom);
    if (d.querySelector('.hand') && hang > f.hang) f.hang = hang;
    if (mine && a.offsetHeight > f.bar) f.bar = a.offsetHeight;
  }
  const fit = Math.round(tr0.top + window.scrollY) + '/' + (f.hang + 12 + f.bar + 24);
  if (play.dataset.fit === fit) return;
  play.dataset.fit = fit;
  play.style.setProperty('--above', fit.split('/')[0] + 'px'); play.style.setProperty('--below', fit.split('/')[1] + 'px');
}
/* Is the window too low for big cards at the edge of the table, the odds beside or under them and the bar with the buttons
   below? Then the cards go into the panel with the buttons, as on a phone. Worked out from the size of the window and the game
   alone (how many cards you hold, how tall its bar with the buttons can get), so it never changes in the middle of a hand. */
function lowWindow() {
  const el = $('table'), P = el.parentElement.clientWidth, V = rulesOf(G ? G.variant : SET.variant), n = V.hole;
  const hw = n >= 5 ? 70 : 78, free = P - (n * hw + (n - 1) * 7) - 28, room = n >= 4 ? free * 0.725 : free / 2;
  const hang = (room < PLATE_SIDE ? hw * 0.62 + 8 + 80 : Math.max(hw * 0.62, 140 - hw * 0.78) + 6) + (SET.coach === 'off' ? 0 : WHY_ROOM + (P < 700 ? 17 : 0));      // where it is narrow, a long why line may need a third row
  const bar = barRoom(P, V.limit) + 2;
  const above = el.getBoundingClientRect().top + window.scrollY;
  return window.innerHeight - above - (hang + 12 + bar + 24) < tableMin() / 1.72 + 4;       // not even the smallest table would fit
}
function tableMin() { const n = G ? G.players.length : SET.n; return n <= 5 ? 380 : n === 6 ? 400 : n === 7 ? 440 : 470; }       // more seats need a bigger table
/* decide: the window or the game is new, so it is asked again whether the window is too low for big cards. A table that merely
   changed its size does not ask again: a scrollbar that comes and goes must not make the arrangement flap. */
let LOW = false, LOWDUE = true;
function layoutTable(decide) {
  const el = $('table'), portrait = window.matchMedia ? window.matchMedia('(max-width: 640px)').matches : (el.parentElement.clientWidth || 900) < 609;   // the phone layout: the same border as in the style sheet
  el.classList.toggle('portrait', portrait);
  if (decide === true) LOW = lowWindow();
  const panel = portrait || LOW;                                   // on a phone and in a low window your cards sit in the panel with the buttons, small
  $('hold').classList.toggle('panel', panel); $('dock').classList.toggle('mini', panel);
  fitDock(); fitTable();
  const w = el.clientWidth || 900;
  el.style.setProperty('--cw', (portrait ? Math.round(w * 0.104) : Math.max(40, Math.min(70, Math.round(w * 0.07)))) + 'px');
  el.style.setProperty('--sw', (portrait ? Math.max(17, Math.round(w * 0.056)) : Math.max(22, Math.min(34, Math.round(w * 0.034)))) + 'px');
  const co = $('coach'), wide = window.matchMedia && window.matchMedia('(min-width: 1080px)').matches;
  co.style.maxHeight = wide ? Math.max(320, window.innerHeight - (co.parentElement.getBoundingClientRect().top + window.scrollY) - 14) + 'px' : '';
  if (!G) return;
  const n = G.players.length, rx = portrait ? 39.5 : 45.5, ry = portrait ? 44 : 42;
  el.style.setProperty('--tmin', tableMin() + 'px');
  for (let i = 0; i < n; i++) {
    const th = (90 + i * 360 / n) * Math.PI / 180, x = 50 + rx * Math.cos(th), y = 50 + ry * Math.sin(th);
    if (i > 0) { const s = $('seat' + i), rt = x > 50.5; s.style.left = x.toFixed(2) + '%'; s.style.top = y.toFixed(2) + '%'; s.dataset.rt = rt ? '1' : ''; s.classList.toggle('rt', rt); }
    const b = $('bet' + i), f = 0.6;
    if (portrait && i > 0) { b.style.left = x.toFixed(2) + '%'; b.style.top = 'calc(' + y.toFixed(2) + '% + 47px)'; }
    else { b.style.left = (50 + rx * f * Math.cos(th)).toFixed(2) + '%'; b.style.top = (50 + ry * (portrait ? 0.66 : f) * Math.sin(th)).toFixed(2) + '%'; }
  }
  placeTalk();
}

/* ---------- drawing the page ---------- */
function render() {
  if (!G) return;
  renderTop(); renderSteps(); renderSeats(); renderCenter(); renderDock(); renderActions(); renderLog(); renderCoach(); renderStrip();
  if (LOWDUE) { LOWDUE = false; layoutTable(true); }               // a new game: everything above the table has its height now
  else fitTable();                                                 // the bar with the buttons may have grown
}
function renderTop() {
  const h = G.players[0];
  setHTML($('pill'), `<b>${tr.vname[G.variant]}</b><span class="wide"> ${tr.vlimit[G.variant]}</span><span class="w6"> · ${tr.playersN(G.players.length)}</span><span class="w7"> · <span class="wide">Blinds </span>${eur(G.sb)} / ${eur(G.bb)}</span>`);
  const bal = h.stack + h.total - h.buyins * G.buyin;
  setHTML($('sess'), `${tr.handNo(G.handNo)} · <span class="wide">${tr.balance} </span><b class="${bal > 0 ? 'up' : bal < 0 ? 'down' : ''}">${seur(bal)}</b>`);
}
function renderSteps() {
  const V = rulesOf(G.variant), names = V.board ? tr.steps.board : tr.steps.draw, sub = tr.stepSub[G.variant];
  const over = G.phase === 'over', sd = over && G.result && G.result.showdown;
  let cur = !V.board ? (G.phase === 'draw' ? 2 : G.street === 0 ? 1 : 3) : G.street + 1;
  if (sd) cur = names.length - 1;
  if (UI.dealing) cur = 0;                                          // the blinds are in, the cards are on their way
  setHTML($('steps'), names.map((n, i) => {
    const cls = i < cur || (over && !sd && i === cur) ? 'done' : i === cur ? 'now' : '';
    return `<li class="${cls}"${cls === 'now' ? ' aria-current="step"' : ''}><span class="sn">${i + 1}</span><span class="sl">${n}</span><span class="ss">${sub[i]}</span></li>`;
  }).join(''));
}
function posBadge(i) {
  const k = posKey(G, i);
  if (k === 'btn') return `<span class="pos d" title="${tr.dealerTitle}">D</span>`;
  return k === 'sb' || k === 'bb' ? `<span class="pos" title="${tr.posName[k]}">${k.toUpperCase()}</span>` : '';
}
function sayBadge(p, over) {
  if (over) return p.won > 0 ? `<span class="say win">+${eur(p.won)}</span>` : '';
  if (!p.last || p.last === 'sb' || p.last === 'bb') return '';
  return `<span class="say ${p.last}">${p.last === 'draw' ? tr.sayDraw(p.lastAmt) : p.last === 'toss' ? tr.sayToss(p.lastAmt) : tr.say[p.last]}</span>`;
}
function winnersNow() { return G.phase === 'over' && G.result ? [...new Set(G.result.pots.flatMap(p => p.winners))] : []; }
function turnSeat() { return G.phase === 'betting' ? G.toAct : G.phase === 'draw' || G.phase === 'toss' ? G.drawIdx : -1; }
function renderSeats() {
  const n = G.players.length, over = G.phase === 'over', sd = over && G.result && G.result.showdown, win = winnersNow(), turn = UI.dealing ? -1 : turnSeat();
  const peeking = UI.peekHand === G.handNo, wt = (i, k) => (UI.dealing && k >= DEAL.got[i] ? ' wait' : '');
  for (let i = 1; i < n; i++) {
    const p = G.players[i], el = $('seat' + i), open = (p.show || SET.open || peeking) && !p.folded && p.cards.length > 0;
    let cards = '';
    if (open) cards = p.cards.map((c, k) => card(c, 'sm' + wt(i, k) + (sd && win.includes(i) ? (p.best.includes(c) ? ' win' : ' dim') : ''))).join('');
    else if (p.cards.length && !p.folded) cards = p.cards.map((c, k) => back('sm' + wt(i, k))).join('');
    const look = over && !UI.dealing && !p.folded && p.cards.length > 0;      // the hand is over and this player stayed to the end: the cards open the look back (never before)
    const cls = 'seat' + (el.dataset.rt ? ' rt' : '') + (turn === i ? ' turn' : '') + (p.folded ? ' folded' : '') + (win.includes(i) ? ' winner' : '') + (open ? ' open' : '')
      + (p.bet > 0 && !over ? ' hasbet' : '') + (TALK.shown === i ? ' speaks' : '') + (look ? ' can' : '');
    if (el.className !== cls) el.className = cls;
    const hc = look ? `<button type="button" class="hc n${p.cards.length}" data-recap="${i}" title="${esc(tr.rcSeat(p.name))}">${cards}<span class="lk" aria-hidden="true">${ic('zoom')}</span><span class="vh">${esc(tr.rcSeat(p.name))}</span></button>` : `<div class="hc n${p.cards.length}">${cards}</div>`;      // read out: the cards, then what the button does
    setHTML(el, `${hc}<div class="av" aria-hidden="true"><b>${initial(p.name)}</b></div><div class="plate"><span class="nm">${esc(p.name)}</span><span class="st">${eur(p.stack)}</span>${posBadge(i)}${sayBadge(p, over)}</div>`);
  }
  for (let i = 0; i < n; i++) {
    const p = G.players[i], b = $('bet' + i);
    if (p.bet > 0 && !over) {
      const cls = 'bet' + (p.last === 'raise' || p.last === 'bet' || p.last === 'allin' ? ' up' : '');
      if (b.className !== cls) b.className = cls;
      b.hidden = false; setHTML(b, `<i class="chip ${chipCls(p.bet)}"></i>${eur(p.bet)}`);
    } else b.hidden = true;
  }
}
function bannerText() {
  const r = G.result, ws = winnersNow();
  if (!r.showdown) return tr.wins(nm(ws[0]), eur(r.pots[0].amt));
  if (ws.length === 1) return `${tr.wins(nm(ws[0]), eur(G.players[ws[0]].won))} · ${describe(G.players[ws[0]].score)}`;
  return ws.map(i => tr.wins(nm(i), eur(G.players[i].won))).join(' · ');
}
function renderCenter() {
  const over = G.phase === 'over', sd = over && G.result && G.result.showdown, V = rulesOf(G.variant);
  const winCards = new Set(); if (sd) for (const i of winnersNow()) for (const c of G.players[i].best) winCards.add(c);
  const potAmt = over ? G.result.pots.reduce((s, p) => s + p.amt, 0) : potTotal(G);
  let h = `<div class="pot">${potChips(potAmt)}<span>${tr.pot}</span><b>${eur(potAmt)}</b></div>`;
  if (!V.board) h += `<p class="nb">${G.phase === 'draw' ? tr.drawPhase : tr.noBoard}</p>`;
  else {
    h += '<div class="board">' + [[0, 1, 2], [3], [4]].map((g, gi) => `<div class="grp"><div class="cards">` + g.map(k => (k < G.board.length
      ? card(G.board[k], (k >= UI.shownBoard ? 'deal' : '') + (sd ? (winCards.has(G.board[k]) ? ' win' : ' dim') : ''))
      : '<span class="slot"></span>')).join('') + `</div><span class="lab">${tr.boardLab[gi]}</span></div>`).join('') + '</div>';
    if (G.phase === 'toss') h += `<p class="nb">${tr.tossPhase}</p>`;
  }
  if (over) h += `<p class="banner">${bannerText()}</p>`;
  setHTML($('center'), h);
  UI.shownBoard = G.board.length;
}
function heroIn() { const h = G.players[0]; return h.cards.length > 0 && !h.folded; }
function heroLabel() {
  const h = G.players[0], V = rulesOf(G.variant);
  if (!heroIn() || SET.coach === 'off' || quizOpen()) return '';
  if (!V.board) return describe(evalCards(h.cards));
  if (G.board.length >= 3) return describe(handScore(G.variant, h.cards, G.board));
  return h.cards.length === 2 ? `<b>${holeTag(h.cards[0], h.cards[1])}</b><span>${tagWords(h.cards[0], h.cards[1])}</span>` : '';
}
/* The two own cards the numbers are worked out with. Where cards still have to be thrown away (Crazy Pineapple, Irish),
   these are the best two, and the others count as gone. */
function heroTwo() {
  const h = G.players[0], V = rulesOf(G.variant);
  if (!V.board || V.use === 'two' || h.cards.length <= 2) return { hole: h.cards.slice(), dead: (h.gone || []).slice(), picked: false };      // dead: what you threw away already
  const plan = G.board.length >= 3 ? tossNow(h, heroOpp()) : null, keep = plan ? plan.keep : preScore(h.cards).keep;
  return { hole: [h.cards[keep[0]], h.cards[keep[1]]], dead: h.cards.filter((c, k) => k !== keep[0] && k !== keep[1]), picked: true };
}
/* Five Card Draw: is your swap still ahead? The game stays in its first round until every player has drawn, so what counts is
   whether you have drawn yourself (standing pat is a draw of no cards). After it nothing more comes for you. */
function drawAhead() { return G.street === 0 && G.players[0].drew < 0; }
/* The numbers beside your cards: the rule of thumb you can do in your head, the exact figure next to it, and the same in words.
   oddsData gathers them: rows of [label, rule of thumb, exact, hint, chance, rule as a share]; outs: how many cards the rule counts with.
   `any`: also when the coach is switched off (the sheet "what is possible?" is asked for on purpose). */
function oddsData(any) {
  const h = G.players[0], V = rulesOf(G.variant), nOpp = heroOpp(), rows = [], B = x => `<b>${x}</b>`;
  const D = { on: false, head: '', rows, note: '', eq: null, why: null, nOpp, outs: 0, an: null, fo: null, two: null, od: null, sel: null, mineSel: false };
  if ((!any && SET.coach === 'off') || quizOpen() || G.phase === 'over' || !heroIn()) return D;
  D.on = true;
  const f1 = V.deck === 36 ? 3 : 2, P1 = num(f1) + tr.pctSign;                                  // what one out is worth for one card, roughly
  if (!V.board) {
    if (drawAhead()) {
      const plan = drawPlan(h.cards), mine = G.phase === 'draw' && G.drawIdx === 0 && !(any && !UI.discard.length);      // the sheet: nothing picked yet, so it shows the coach's plan
      const sel = (mine ? UI.discard.slice() : plan.discard.slice()).sort((a, b) => a - b), key = h.cards.join('.') + '|' + sel.join('.');
      if (!(key in ODDS)) ODDS[key] = drawOdds(h.cards, sel);
      const od = ODDS[key]; D.od = od; D.sel = sel; D.mineSel = mine;
      if (sel.length) {
        const one = sel.length === 1 && od.outs > 0;
        rows.push([tr.odDraw(sel.length), one ? `${od.outs} × 2 = ${B(num(od.outs * 2) + tr.pctSign)}` : '', B(pct(od.improve)), '', od.improve, one ? od.outs * 2 / 100 : null]);
        if (one) D.outs = od.outs;
        const U = 52 - h.cards.length, kinds = [];
        for (let c = 8; c > od.cur; c--) if (od.byCat[c] > 0) kinds.push([od.byCat[c], tr.catShort[c]]);
        kinds.sort((a, b) => b[0] - a[0]);
        if (sel.length > 1) D.why = { a: tr.whyDrawN(sel.length, U, od.exact), b: tr.whyNoRule };
        else if (od.outs > 0) D.why = { a: tr.whyDraw1(od.outs, U, kinds.slice(0, 2).map(x => x[1]).join(', ')), b: tr.whyDrawRule(od.outs, U, P1) };
      }
    }
    D.eq = eqNow(h, nOpp);
  } else if (G.board.length < 3) {
    if (V.use !== 'two') {
      const two = heroTwo(), fo = flopOuts(two.hole, two.dead, V.deck); D.two = two; D.fo = fo;
      if (two.picked) D.head = `${tr.odBest2}: ${cts(two.hole)}`;
      if (fo.outs > 0) {
        const pf = hitProb(fo.outs, fo.unseen, 3), rf = ruleOfThumb(fo.outs, 3, V.deck);
        rows.push([tr.odFlop(fo.pair), `${fo.outs} × ${f1 * 3} = ${B(num(rf) + tr.pctSign)}`, B(pct(pf)), tr.odFlopTip(fo.outs, fo.pair), pf, rf / 100]);
        D.outs = fo.outs;
        const left = r => (fo.pair ? 2 : 3) - two.dead.filter(c => (c >> 2) === r).length;      // how many of that rank you cannot see
        const rs = [...new Set(two.hole.map(c => c >> 2))].sort((a, b) => b - a).filter(r => left(r) > 0);
        const cards = tr.whyList(rs.map(r => tr.whyRank(left(r), tr.rank1[r], tr.rankN[r])));
        D.foCards = cards; D.foRule = rf; D.foExact = pf;
        D.why = { a: fo.pair ? tr.whyPrePair(cards, fo.outs) : tr.whyPre(cards, fo.outs), b: tr.whyPreRule(P1, f1 * 3, fo.unseen) };
      }
    }
    D.eq = eqNow(h, nOpp);
  } else {
    const n = heroNumbers(false), an = n.an; D.eq = n.eq; D.an = an; D.two = n.two;
    if (!an) D.note = tr.calc;
    else if (an.toCome <= 0) D.note = tr.odDone;
    else if (an.total === 0) D.note = an.cat >= 4 ? tr.odMade : tr.odNoOuts;
    else {
      const o = an.total, u = an.unseen; D.outs = o;
      D.why = { a: tr.whyOuts(an.groups.map((g, i) => tr.whyGroup(whyCards(g.cards), g.cards.length, tr.whyMake[g.cat], i > 0)).join(', '), o), b: tr.whyRule(u, P1, an.toCome === 2 ? f1 * 2 : 0, o) };
      const lab = (long, short) => `<span class="l-long">${long}</span><span class="l-short">${short}</span>`;
      const p1 = hitProb(o, u, 1), c1 = ruleCalc(o, 1, an.deck);
      const sum = c => `${nb(c.lhs)} ${nb('= ' + B(rulePct(c.v)))}`;      // in two parts: on the narrowest sheet the sum may break before its result
      rows.push([lab(tr.odNext, tr.boardLab[an.toCome === 2 ? 1 : 2]), sum(c1), B(pct(p1)), '', p1, c1.v / 100]);
      if (an.toCome === 2) { const p2 = hitProb(o, u, 2), c2 = ruleCalc(o, 2, an.deck); rows.push([lab(tr.odRiver, tr.odRiverShort), c2.ok ? sum(c2) : '', B(pct(p2)), '', p2, c2.ok ? c2.v / 100 : null]); }
    }
  }
  return D;
}
/* the rows as a table: what the rule of thumb counts with (so many outs), the rule, the exact figure, and the same in words */
function oddsTable(D, cls, bars) {
  if (!D.rows.length) return '';
  const bar = r => (bars ? `<tr class="po-br" aria-hidden="true"><td colspan="4"><i class="po-bar"><i style="width:${Math.max(0.6, r[4] * 100).toFixed(1)}%"></i></i></td></tr>` : '');
  return `<table class="${cls}"><thead><tr>${D.outs ? `<th scope="col" class="o-o">${D.outs} ${tm('g:outs', tr.odOutsN(D.outs).replace(/^\d+\s*/, ''))}</th>` : '<td></td>'}<th scope="col">${tm('g:rule24', tr.odRule === tr.odRuleShort ? tr.odRule : `<span class="l-long">${tr.odRule}</span><span class="l-short">${tr.odRuleShort}</span>`)}</th><th scope="col">${tm('g:exact', tr.odExact)}</th><th scope="col" class="o-f">${tm('g:freq', `<span class="l-long">${tr.odFreq}</span><span class="l-short">${tr.odFreqShort}</span>`)}</th></tr></thead><tbody>`
    + D.rows.map(r => `<tr data-math="top" title="${esc((r[3] ? r[3] + ' ' : '') + tr.mxRowTip)}"><th scope="row">${r[0]}</th><td data-l="${tr.odRule}">${r[1] || '–'}</td><td data-l="${tr.odExact}">${r[2]}</td><td class="o-f" data-l="${tr.odFreq}">${fq(r[4])}</td></tr>${bar(r)}`).join('') + '</tbody></table>';
}
function oddsBox() {
  const D = oddsData(false);
  if (!D.on) return { head: '', body: '', win: '', why: null, math: false };
  const nOpp = D.nOpp, eq = D.eq, t = oddsTable(D, 'o-t'); let why = D.why;
  const win = nOpp < 1 ? '' : eq == null ? '…' : pct(eq, 0), fair = pct(1 / (nOpp + 1), 0);
  const wl = win ? `<p class="o-w" title="${tr.cEq(nOpp)}. ${tr.odWinNote(nOpp, fair)}"><span>${tr.odWin}</span> <b>${win}</b>${eq == null || !(eq > 0.00001 && eq < 0.993) ? '' : ` <i class="o-wf">${fqAbout(eq)}</i>`} <small>${tr.odWinAvg(fair, nOpp + 1)}</small></p>` : '';
  if (!why && win) why = { a: tr.whySim(nOpp), b: '' };            // no rule of thumb to explain: then at least where the chance to win comes from
  return { head: D.head, body: t || D.note || wl ? `<div class="odds">${t}${D.note ? `<p class="o-n">${D.note}</p>` : ''}${wl}</div>` : '', win, why, math: D.rows.length > 0 };
}
/* the cards of one kind of out in words: "9 Herz", "4 Fünfen und 4 Zehnen", or simply "8 Karten" */
function whyCards(cards) {
  const n = cards.length, s0 = cards[0] & 3;
  if (n >= 5 && cards.every(c => (c & 3) === s0)) return tr.whySuit(n, tr.suit[s0]);
  const by = {}; for (const c of cards) by[c >> 2] = (by[c >> 2] || 0) + 1;
  const rs = Object.keys(by).map(Number).sort((a, b) => b - a);
  return rs.length > 3 ? tr.whyCards(n) : tr.whyList(rs.map(r => tr.whyRank(by[r], tr.rank1[r], tr.rankN[r])));
}
function renderInfo() {
  const V = rulesOf(G.variant), lab = heroLabel(), od = oddsBox();
  const top = lab || od.head || od.win ? `<div class="d-top"><div class="hlabel${V.board && G.board.length < 3 ? ' tag' : ''}">${lab}${od.win ? `<span class="o-wm">${lab ? ' · ' : ''}${tr.odWinShort} ${od.win}</span>` : ''}</div>${od.head ? `<p class="o-h">${od.head}</p>` : ''}</div>` : '';
  setHTML($('dockInfo'), top + od.body);
  const yl = od.math ? `<button type="button" class="ybtn" data-math="top" title="${tr.mxOpenTip}">${tr.whyLab}</button>` : `<b>${tr.whyLab}</b>`;      // where there is a sum, the question is the way to its answer, step by step
  if (od.math) $('dockWhy').dataset.math = 'top'; else delete $('dockWhy').dataset.math;      // the whole sentence is a way in, not only its first word (a marked term in it keeps its own short explanation)
  setHTML($('dockWhy'), od.why ? `${yl} <span class="y-a">${od.why.a}</span>${od.why.b ? ` <span class="y-b">${od.why.b}</span>` : ''}` : SET.coach === 'off' ? '' : '\u200b');      // nothing to say just now: the line keeps its room
  fitDock(); fitTable();
}
function renderDock() {
  const h = G.players[0], over = G.phase === 'over', sd = over && G.result && G.result.showdown;
  const picking = (G.phase === 'draw' || G.phase === 'toss') && G.drawIdx === 0;
  const turn = !UI.dealing && (picking || (G.phase === 'betting' && G.toAct === 0));
  const fresh = UI.shownHand !== G.handNo, won = over && h.won > 0;
  const cards = h.cards.map((c, k) => {
    const sel = picking && UI.discard.includes(k);
    const cls = (UI.dealing ? (k >= DEAL.got[0] ? 'wait' : k === DEAL.up ? 'up' : '') : fresh ? 'deal' : '') + (h.folded ? ' dim' : sd && won ? (h.best.includes(c) ? ' win' : ' dim') : '');
    const inner = card(c, cls);
    return picking ? `<button type="button" class="pick${sel ? ' on' : ''}" data-k="${k}" aria-pressed="${sel}">${inner}${sel ? `<span class="outmark">${tr.swapMark}</span>` : ''}</button>` : inner;
  }).join('');
  const poss = h.cards.length ? `<button type="button" class="hposs${picking ? ' corner' : ''}" data-act="poss" title="${tr.poBtnTip}" aria-label="${tr.poBtn}">${ic('zoom')}<span class="l">${tr.poBtn}</span><span class="s">${tr.poShort}</span></button>` : '';      // while cards are being picked they are buttons themselves: then this is the way in
  setHTML($('dockMain'), `<div class="me${turn ? ' turn' : ''}${h.folded ? ' folded' : ''}"><span class="av" aria-hidden="true"><b>${initial(h.name)}</b></span><span class="who"><span class="nm">${esc(h.name)}</span><span class="st">${eur(h.stack)}</span></span>${posBadge(0)}${sayBadge(h, over)}</div><div class="hand n${h.cards.length}${picking || !h.cards.length ? '' : ' can'}"${picking || !h.cards.length ? '' : ` title="${tr.poCardsTip}"`}>${cards}${poss}</div>`);
  renderInfo();
  UI.shownHand = G.handNo;
}
function potSized(L, pot, f) {
  const to = G.currentBet === 0 ? pot * f : G.currentBet + (pot + L.toCall) * f;
  return Math.max(L.minTo, Math.min(L.maxTo, Math.round(to / G.unit) * G.unit));
}
function defaultBet(L, pot) {
  const to = G.currentBet === 0 ? pot * 0.6 : (G.street === 0 && G.raises === 0 ? G.bb * 3 : G.currentBet + (pot + L.toCall) * 0.75);
  return Math.max(L.minTo, Math.min(L.maxTo, Math.round(to / G.unit) * G.unit));
}
function raiseLabel(L) { const a = eur(UI.betTo); return UI.betTo >= L.allInTo ? tr.btnAllin(a) : G.currentBet === 0 ? tr.btnBet(a) : tr.btnRaise(a); }
function raiseSub(L) { return tr.saySub[UI.betTo >= L.allInTo ? 'allin' : G.currentBet === 0 ? 'bet' : 'raise']; }
function bl(main, sub) { return `<span class="bl"><span class="bt">${main}</span><small>${sub}</small></span>`; }
function comingText() {                                             // what happens next when nobody has to decide
  const V = rulesOf(G.variant);
  if (!V.board) return (G.street === 0 ? tr.lgStreet.draw : tr.steps.draw[4]) + ' …';
  if (G.street >= 3) return tr.steps.board[5] + ' …';
  if (V.toss && G.street === 1 && !G.tossed) return tr.lgStreet.toss + ' …';
  return tr.dealing;
}
function timeHTML() {
  const b = canBack(), f = canFwd(), r = canReplay();
  return `<div class="time" role="group" aria-label="${tr.tmGroup}">`
    + `<button type="button" class="tbtn lbl" data-act="back" title="${tr.tmBackT}" aria-label="${tr.tmBackT}"${b ? '' : ' disabled'}>${ic('back')}<span>${tr.tmBack}</span></button>`
    + `<button type="button" class="tbtn" data-act="fwd" title="${tr.tmFwdT}" aria-label="${tr.tmFwdT}"${f ? '' : ' disabled'}>${ic('fwd')}</button>`
    + `<button type="button" class="tbtn" data-act="replay" title="${tr.tmReplayT}" aria-label="${tr.tmReplayT}"${r ? '' : ' disabled'}>${ic('replay')}</button></div>`;
}
function renderActions() {
  const box = $('actions'), k = peek(), h = G.players[0], V = rulesOf(G.variant);
  const ae = document.activeElement, fa = ae && box.contains(ae) ? ae.dataset.act || '' : '';
  let st, main = '', note = '';
  if (UI.dealing) {
    st = `<b>${DEAL.intro ? tr.goTitle + '.' : tr.dealMsg}</b>`;
    main = `<button type="button" class="btn" data-act="dealskip">${tr.dealSkip}<kbd>␣</kbd></button>`;
  } else if (k === 'over') {
    st = `<b>${bannerText()}</b><span>${tr.yourNet(seur(h.stack - h.start))}</span>`;
    main = `<button type="button" class="btn act primary" data-act="next">${tr.next}<kbd>␣</kbd></button>`
      + (recapCan() ? `<button type="button" class="btn act" data-act="recap" title="${tr.rcBtnTip}">${ic('zoom')}${tr.rcBtn}</button>` : '');
  } else if (k === 'hero' && G.phase !== 'betting') {
    const toss = G.phase === 'toss', need = toss ? V.toss : 0;
    st = `<b>${tr.yourTurn}</b><span>${toss ? tr.tossHint(need) : tr.drawHint}</span>`;
    main = (SET.coach === 'show' ? `<button type="button" class="btn" data-act="suggest">${tr.drawSuggest}</button>` : '')
      + `<button type="button" class="btn act primary" data-act="draw"${toss && UI.discard.length !== need ? ' disabled' : ''}>${toss ? tr.tossBtn(need) : tr.drawBtn(UI.discard.length)}</button>`;
    if (UI.rewound) note = tr.rewoundHero;
  } else if (k === 'hero') {
    const L = legal(G, 0), pot = potTotal(G), key = [G.handNo, G.street, G.currentBet, h.bet, G.tick].join('|');
    if (UI.turnKey !== key) { UI.turnKey = key; UI.betTo = defaultBet(L, pot); UI.warn = null; }
    UI.betTo = Math.max(L.minTo, Math.min(L.maxTo, UI.betTo));
    if (UI.warn) {
      const lab = UI.warn.type === 'fold' ? tr.say.fold : tr.btnCall(eur(L.toCall));
      st = `<b class="warnh">${tr.warnHead}</b><span>${UI.warn.text}</span>`;
      main = `<button type="button" class="btn act primary" data-act="warnback">${tr.warnBack}</button>`
        + `<button type="button" class="btn act${UI.warn.type === 'fold' ? ' fold' : ''}" data-act="warngo">${tr.warnGo(lab)}</button>`;
    } else {
      st = `<b>${tr.yourTurn}</b><span>${L.toCall > 0 ? tr.toCallLine(eur(L.toCall), eur(pot)) : tr.freeLine(eur(pot))}</span>`;
      main = '<div class="act-main">';
      if (L.toCall > 0) main += `<button type="button" class="btn act fold" data-act="fold">${bl(tr.say.fold, tr.saySub.fold)}<kbd>F</kbd></button><button type="button" class="btn act primary" data-act="call">${bl(tr.btnCall(eur(L.toCall)), tr.saySub.call)}<kbd>C</kbd></button>`;
      else main += `<button type="button" class="btn act primary" data-act="check">${bl(tr.say.check, tr.saySub.check)}<kbd>C</kbd></button>`;
      main += '</div>';
      if (L.canRaise && L.minTo < L.maxTo) {
        const pre = [['min', L.minTo], ['half', potSized(L, pot, 0.5)], ['two3', potSized(L, pot, 2 / 3)], ['pot', potSized(L, pot, 1)]];
        if (G.limit === 'no') pre.push(['allin', L.maxTo]);
        main += `<div class="raise-wrap"><div class="raise-box"><div class="rb-top"><label for="betRange">${G.currentBet === 0 ? tr.betLbl : tr.raiseLbl}</label><output id="betOut" for="betRange">${eur(UI.betTo)}</output></div>`
          + `<input type="range" id="betRange" aria-label="${G.currentBet === 0 ? tr.betLbl : tr.raiseLbl}" min="${L.minTo}" max="${L.maxTo}" step="${G.unit}" value="${UI.betTo}">`
          + `<div class="presets">${pre.map(([kk, v]) => `<button type="button" class="chipbtn" data-bet="${v}" title="${tr.presetTip[kk]}">${tr.presets[kk]}</button>`).join('')}</div></div>`
          + `<button type="button" class="btn act brass" data-act="raise" id="raiseBtn">${bl(raiseLabel(L), raiseSub(L))}<kbd>R</kbd></button></div>`;
        if (G.limit === 'pot') note = tr.potLimitNote(eur(L.maxTo));
      } else if (L.canRaise) {                                      // one size only: fixed limit, or all the chips are just enough for the smallest raise
        main += `<button type="button" class="btn act brass" data-act="raise" id="raiseBtn">${bl(raiseLabel(L), raiseSub(L))}<kbd>R</kbd></button>`;
        if (G.limit === 'fixed') note = tr.fixedNote(eur(G.bb * (G.street >= 2 ? 2 : 1)));
      } else if (L.capped) note = tr.cappedNote;
      else if (L.locked) note = tr.lockedNote;
      else if (L.toCall > 0) note = tr.noRaiseNote;
      if (UI.rewound) note = (note ? note + ' ' : '') + tr.rewoundHero;
    }
  } else {
    const who = turnSeat(), what = who >= 0 ? tr.waiting(nm(who)) : comingText();
    st = UI.hold ? `<b>${UI.rewound ? tr.rewound : tr.heldMsg}</b><span>${what}</span>` : `<b>${what}</b>${h.folded ? `<span>${tr.youFolded}</span>` : ''}`;
    main = (k === 'idle' ? '' : `<button type="button" class="btn${UI.hold ? ' primary' : ''}" data-act="hold">${UI.hold ? tr.resumeBtn : tr.holdBtn}</button>`)
      + (h.folded ? `<button type="button" class="btn" data-act="skip">${tr.skip}</button>` : '');
    if (UI.hold) note = tr.rewoundHint;
  }
  setHTML(box, `<div class="a-top"><p class="status">${st}</p>${timeHTML()}</div>` + (main ? `<div class="a-main">${main}</div>` : '') + (note ? `<p class="note">${note}</p>` : ''));
  box.classList.toggle('myturn', k === 'hero' && !UI.dealing); box.classList.toggle('warned', k === 'hero' && !!UI.warn && !UI.dealing);
  if (fa && !box.contains(document.activeElement)) {                // the button that had the focus was redrawn: give it back
    const nb = box.querySelector(`[data-act="${UI.warn && k === 'hero' ? 'warnback' : fa}"]`);
    if (nb && !nb.disabled) nb.focus();
  }
}
function syncBet(fromSlider) {
  const o = $('betOut'), r = $('betRange'), b = $('raiseBtn');
  if (o) o.textContent = eur(UI.betTo);
  if (r && !fromSlider) r.value = UI.betTo;
  if (b) { const L = legal(G, 0); b.querySelector('.bt').textContent = raiseLabel(L); b.querySelector('small').textContent = raiseSub(L); }
}
function logLine(ev) {
  switch (ev.t) {
    case 'blind': return tr.lgBlind(nm(ev.i), tr.say[ev.kind], eur(ev.amt));
    case 'act': return tr.lgAct[ev.a](nm(ev.i), eur(ev.amt)) + (ev.allin ? tr.lgAllin : '');
    case 'street': return { head: tr.lgStreet[ev.s], cards: ev.cards };
    case 'draw': return tr.lgDraw(nm(ev.i), ev.n);
    case 'toss': return tr.lgToss(nm(ev.i), ev.n);
    case 'refund': return tr.lgRefund(nm(ev.i), eur(ev.amt));
    case 'win': return tr.lgWin(nm(ev.i), eur(ev.amt), ev.score >= 0 ? describe(ev.score) : '');
    case 'rebuy': return tr.lgRebuy(nm(ev.i));
    case 'talk': return { talk: tr.lgTalk(nm(ev.i), esc(ev.text)) };
    case 'hand': return { dealt: tr.lgHand(ev.n, rulesOf(G.variant).deck) };
  }
  return null;
}
function renderLog() {
  let s = '';
  for (const ev of G.log) {
    const l = logLine(ev); if (!l) continue;
    s += typeof l === 'string' ? `<li>${l}</li>` : l.talk ? `<li class="said">${l.talk}</li>` : l.dealt ? `<li class="st dealt">${l.dealt}</li>` : `<li class="st"><b>${l.head}</b> ${cts(l.cards)}</li>`;
  }
  const box = $('log'); setHTML(box, s); box.scrollTop = box.scrollHeight;
}
function renderStrip() {
  const el = $('strip'), h = G.players[0], V = rulesOf(G.variant); let t = '';
  if (SET.coach !== 'off' && G.phase !== 'over' && heroIn()) {
    if (quizOpen()) t = QUIZ && QUIZ.key === quizKey() ? `<b>${QUIZ.hello}</b>` : '';
    else if (!V.board) t = `<b>${describe(evalCards(h.cards))}</b>`;
    else if (G.board.length >= 3) t = `<b>${describe(handScore(G.variant, h.cards, G.board))}</b> · ${tr.tStripMore}`;
    else { const si = startInfo(G.variant, h.cards); t = `<b>${si.tag || tr.cStart}</b> · ${tr.clsLong[si.cls]}`; }
  }
  el.hidden = !t;
  setHTML(el, t ? `<span>${t}</span><span class="sgo">${tr.tStripGo} ↓</span>` : '');      // (not "go": that is the start card)
}

/* ---------- coach ---------- */
function sec(title, inner, term, what) { return `<section class="c-sec"><h3>${title}${term && !termHits(title).some(x => x.ref === 'g:' + term) ? qm(term) : ''}</h3>${what ? `<p class="c-what">${what}</p>` : ''}${inner}</section>`; }
function eqGet(key, fn) {
  if (EQ[key] === undefined) {
    const box = EQ; EQ[key] = null;
    setTimeout(() => { if (EQ !== box || EQ[key] !== null) return; EQ[key] = fn(); if (G) { renderCoach(); renderInfo(); if ($('dlgPoss').open) renderPoss(); } }, 25);
  }
  return EQ[key];
}
/* Chance to win against random hands. Without `sync` the sum runs in a moment's time and null comes back meanwhile. */
function eqNow(h, nOpp, sync) {
  if (nOpp < 1) return null;
  const V = rulesOf(G.variant), variant = G.variant, hole = h.cards.slice(), board = G.board.slice(), gone = (h.gone || []).slice();
  const it = V.use === 'two' ? (hole.length >= 5 ? 320 : 700) : hole.length > 2 ? 1500 : 4000;
  const key = [G.handNo, nOpp, hole.join('.'), board.length, gone.join('.')].join('|'), fn = () => simEquity(variant, hole, board, nOpp, it, undefined, gone);
  if (sync) { if (EQ[key] == null) EQ[key] = fn(); return EQ[key]; }
  return eqGet(key, fn);
}
/* Crazy Pineapple and Irish, before the cards go: which two to keep. */
function tossNow(h, nOpp, sync) {
  const variant = G.variant, hole = h.cards.slice(), board = G.board.slice();
  const key = ['toss', G.handNo, nOpp, hole.join('.')].join('|'), fn = () => tossPlan(variant, hole, board, nOpp, hole.length > 3 ? 900 : 1400);
  if (sync) { if (EQ[key] == null) EQ[key] = fn(); return EQ[key]; }
  return eqGet(key, fn);
}
function tossPending() { const h = G.players[0], V = rulesOf(G.variant); return !!V.toss && G.board.length >= 3 && h.cards.length > 2; }
/* The numbers behind the coach's view: outs and chance to win. */
function heroNumbers(sync) {
  const h = G.players[0], nOpp = heroOpp(), V = rulesOf(G.variant);
  let an = null, eq = null, two = { hole: h.cards.slice(), dead: (h.gone || []).slice(), picked: false };
  if (tossPending()) {
    const plan = tossNow(h, nOpp, sync);
    if (plan) { two = { hole: plan.options[0].cards, dead: plan.discard.map(k => h.cards[k]), picked: true }; an = analyzeOuts(G.variant, two.hole, G.board, two.dead); eq = plan.options[0].eq; }
  } else {
    if (V.board && G.board.length >= 3) an = analyzeOuts(G.variant, h.cards, G.board, two.dead);      // after the discard: the cards you threw away cannot come
    eq = eqNow(h, nOpp, sync);
  }
  return { h, nOpp, an, eq, two };
}
function eqHTML(eq, nOpp, nowLabel, an) {
  if (nOpp < 1) return '';
  const title = nowLabel ? tr.cEqNow(nOpp) : tr.cEq(nOpp);
  if (eq == null) return sec(title, `<p class="c-note">${tr.calc}</p>`, 'equity', tr.what.eq);
  return sec(title, eqBlock(eq, nOpp, an), 'equity', tr.what.eq);
}
/* the chance to win as a number, as a bar with the mark of the average, and in words. Under it what you have in your head at the table:
   the average as a sum (100 ÷ players), and, with outs (`an`: { total, unseen, toCome, deck }), your chance to hit by the rule of thumb. */
function eqBlock(eq, nOpp, an) {
  const fair = 1 / (nOpp + 1), rel = eq >= fair * 1.15 ? 1 : eq <= fair * 0.85 ? -1 : 0, fa = freqOf(eq);
  let hit = '';
  if (an && an.toCome > 0 && an.total > 0) { const c = ruleCalc(an.total, an.toCome, an.deck); if (c.ok) hit = ' ' + tr.eqHeadHit(nb(`${c.lhs} = ${rulePct(c.v)}`), pct(hitProb(an.total, an.unseen, an.toCome)), an.toCome === 2); }
  return `<div class="eq"><b class="big">${pct(eq, 0)}</b><div class="eq-r"><div class="meter"><i style="width:${(eq * 100).toFixed(1)}%"></i><b style="left:${(fair * 100).toFixed(1)}%"></b></div><p class="c-note">${fa.a === 0 ? tr.eqNever : fa.a >= fa.b ? tr.eqAlways : tr.eqFreq(`<b>${fqAbout(eq)}</b>`)}</p></div></div>`
    + `<p class="mc-p"><b class="mc-t">${tm('g:head', tr.mcLab)}</b> ${tr.eqHeadAvg(nOpp + 1, pct(fair, 0), pct(eq, 0), rel, num(eq / fair, 1))}${hit}</p><p class="c-small">${tr.eqHeadSim}</p>`;
}
/* The price of a call, reckoned in your head: the pot holds r times your call, so you need 1 in r + 1. With cards still to come (`an`)
   also how many outs that asks for: the price in percent divided by what one out is worth. */
function priceHead(pot, call, an) {
  const r = pot / call, rs = num(r, Math.abs(r - Math.round(r)) < 0.05 ? 0 : 1), x = call / (pot + call) * 100, need = x >= 1 ? Math.round(x) : Math.round(x * 10) / 10;      // a price below one percent keeps a decimal
  let outs = '';
  // both cards: only up to the price that the plain rule reaches without taking anything off (8 outs: 32 %, or 7 outs with the short deck: 42 %)
  if (an && an.toCome > 0 && an.total > 0) {
    const per = an.deck === 36 ? 3 : 2, n1 = x => num(x, x % 1 ? 1 : 0), both = an.toCome === 2 && need <= (an.deck === 36 ? 42 : 32);
    outs = ' ' + tr.poHeadOuts(nb(`${n1(need)} ÷ ${per} ≈ ${n1(need / per)}`), both ? nb(`${n1(need)} ÷ ${per * 2} ≈ ${n1(need / (per * 2))}`) : '');
  }
  return `<p class="mc-p"><b class="mc-t">${tm('g:head', tr.mcLab)}</b> ${tr.poHead(rs, nb(`${eur(pot)} ÷ ${eur(call)}`), nb(`1 ÷ (${rs} + 1) ≈ ${rulePct(need)}`))}${outs}</p>`;
}
function poSec(an, eq) {
  if (peek() !== 'hero' || G.phase !== 'betting') return '';
  const L = legal(G, 0); if (L.toCall <= 0) return '';
  const pot = potTotal(G), need = L.toCall / (pot + L.toCall); let v = '';
  if (an && an.toCome > 0 && an.total > 0) { const have = hitProb(an.total, an.unseen, 1); v += `<p class="verdict${have >= need ? ' ok' : ''}">${tr.poOuts(pct(have), pct(need), have >= need)}</p>`; }
  if (eq != null) { const st = eq >= need + 0.12 ? 1 : eq >= need ? 0 : -1; v += `<p class="verdict${st > 0 ? ' ok' : st === 0 ? ' mid' : ''}">${tr.poEq(pct(eq, 0), pct(need), st)}</p>`; }
  return sec(tr.cPotOdds, `<p class="c-note">${tr.poLine(eur(L.toCall), eur(pot), eur(pot + L.toCall))}</p><p class="need">${tr.poNeed} <b class="num">${pct(need)}</b><small>${eur(L.toCall)} ÷ ${eur(pot + L.toCall)}</small></p>${priceHead(pot, L.toCall, an)}${v}`, 'potodds', tr.what.potodds);
}
/* What the coach would do right now: { move, why }. null while the numbers are still being worked out. */
function advice(h, an, eq, nOpp) {
  const L = legal(G, 0), pot = potTotal(G), fair = 1 / (nOpp + 1), up = G.currentBet === 0 ? 'bet' : 'raise', stay = L.toCall > 0 ? 'call' : 'check';
  let move, why;
  if (G.street === 0) {
    const si = startInfo(G.variant, h.cards), pc = posClass(G, 0), raised = G.raises > 0, cheap = G.currentBet <= G.bb * 3.5, dr = !rulesOf(G.variant).board;
    if (si.cls === 'strong') { move = L.canRaise ? up : stay; why = dr ? tr.tipDrawStrong : tr.tipPreStrong; }
    else if (L.toCall === 0) { move = 'check'; why = tr.tipFree; }
    else if (si.cls === 'play') {
      if (dr) { move = cheap ? 'call' : 'fold'; why = cheap ? tr.tipDrawPlay : tr.tipPreRaised; }
      else if (!raised) { move = pc === 'early' ? 'fold' : 'call'; why = pc === 'early' ? tr.tipPreEarly : tr.tipPreLate; }
      else { const ok = cheap && pc !== 'early'; move = ok ? 'call' : 'fold'; why = ok ? tr.tipPreRaisedCheap : tr.tipPreRaised; }
    } else { move = 'fold'; why = dr ? tr.tipDrawWeak : tr.tipPreWeak; }
  } else {
    if (eq == null) return null;
    const need = L.toCall > 0 ? L.toCall / (pot + L.toCall) : 0;
    const hit1 = an && an.toCome > 0 ? hitProb(an.total, an.unseen, 1) : 0;
    if (L.toCall === 0) {
      if (eq >= Math.max(0.5, fair * 1.6) && L.canRaise) { move = up; why = tr.tipValue; }
      else if (an && an.toCome > 0 && an.strong >= 8) { move = 'check'; why = tr.tipDrawFree; }
      else { move = 'check'; why = tr.tipCheck; }
    } else if (eq >= 0.75 && eq >= fair * 2 && L.canRaise) { move = up; why = tr.tipRaiseStrong; }
    else if (eq >= need + 0.12) { move = 'call'; why = tr.tipCallEq(pct(eq, 0), pct(need)); }
    else if (an && an.strong > 0 && hit1 >= need) { move = 'call'; why = tr.tipCallDraw(pct(hit1), pct(need)); }
    else { move = 'fold'; why = eq >= need ? tr.tipFoldThin(pct(eq, 0), pct(need)) : tr.tipFold(pct(need)); }
  }
  return { move, why };
}
function tipSec(h, an, eq, nOpp) {
  if (peek() !== 'hero' || G.phase !== 'betting') return '';
  const a = advice(h, an, eq, nOpp); if (!a) return '';
  return `<section class="tip"><h3>${tr.cTip}</h3><p><b class="mv">${tr.sayLong[a.move]}</b>${a.why}</p><p class="c-small">${tr.tipDisclaimer}</p></section>`;
}
/* A warning when the move is a clear mistake by the coach's own numbers; '' otherwise. Only while the coach is showing them. */
function blunder(type, L) {
  if (!SET.warn || SET.coach === 'off' || quizOpen() || (type !== 'fold' && type !== 'call')) return '';
  const h = G.players[0];
  if (G.street === 0) {
    const cls = startInfo(G.variant, h.cards).cls;
    if (type === 'fold') return cls === 'strong' ? tr.warnFoldStart : '';
    return cls === 'weak' && G.raises > 0 && L.toCall >= G.bb ? tr.warnCallWeak : '';
  }
  const n = heroNumbers(true); if (n.eq == null) return '';
  const need = L.toCall / (potTotal(G) + L.toCall), fair = 1 / (n.nOpp + 1), drawing = !!(n.an && n.an.toCome > 0 && n.an.total > 0);
  const hit1 = drawing ? hitProb(n.an.total, n.an.unseen, 1) : 0;
  if (type === 'fold') {
    if (n.eq >= 0.75 && n.eq >= fair * 2) return tr.warnFoldStrong(pct(n.eq, 0));
    return n.eq >= need + 0.2 ? tr.warnFoldPrice(pct(n.eq, 0), pct(need)) : '';
  }
  return n.eq < need - 0.05 && !(n.an && n.an.strong > 0 && hit1 >= need) ? tr.warnCallThin(pct(n.eq, 0), pct(need), drawing) : '';
}
/* The joker: the coach makes this move for you. */
function coachPlay() {
  if (peek() !== 'hero') return;
  const h = G.players[0];
  if (G.phase === 'toss') { UI.discard = tossNow(h, heroOpp(), true).discard.slice(); heroDraw(); return; }
  if (G.phase === 'draw') { UI.discard = drawPlan(h.cards).discard.slice(); heroDraw(); return; }
  const L = legal(G, 0), n = G.street === 0 ? { an: null, eq: null, nOpp: heroOpp() } : heroNumbers(true), a = advice(h, n.an, n.eq, n.nOpp);
  let type = a ? a.move : L.toCall > 0 ? 'fold' : 'check';
  if (type === 'bet' || type === 'raise') {
    if (L.canRaise) { UI.betTo = defaultBet(L, potTotal(G)); type = 'raise'; } else type = L.toCall > 0 ? 'call' : 'check';
  }
  heroAct(type, true);
}
function coachPre(h, nOpp) {
  const V = rulesOf(G.variant), si = startInfo(G.variant, h.cards), why = [], two = h.cards.length === 2;
  if (two) {
    const a = h.cards[0] >> 2, b = h.cards[1] >> 2, gap = Math.abs(a - b);
    if (a === b) why.push(tr.startWhy.pair);
    else {
      if (a >= 8 && b >= 8) why.push(tr.startWhy.high); else if (a <= 7 && b <= 7) why.push(tr.startWhy.low);
      why.push((h.cards[0] & 3) === (h.cards[1] & 3) ? tr.startWhy.suited : tr.startWhy.off);
      if (gap <= 2) why.push(tr.startWhy.conn); else if (gap >= 4) why.push(tr.startWhy.gap);
    }
  }
  const s = sec(tr.cStart, `<p class="c-hand">${cts(h.cards)}${si.tag ? `<span class="tagn">${si.tag}</span>` : ''}</p>`
    + (two ? `<p class="c-small">${tagWords(h.cards[0], h.cards[1])}. ${tr.tagNote(si.tag)}${qm('notation')}</p>` : '')
    + `<p class="cls ${si.cls}">${tr.clsLong[si.cls]}</p>`
    + (why.length ? `<ul class="why">${why.map(w => `<li>${w}</li>`).join('')}</ul>` : '')
    + (V.use === 'two' ? `<p class="c-small">${tr.omahaRule}</p>` : two ? `<p class="c-small">${tr.chenWhat} ${tr.chenNote(si.score)}</p><p class="c-small">${chenLine(h.cards[0], h.cards[1])}</p>` : `<p class="c-small">${tr.tossPre(h.cards.length)}</p>`)
    + (V.deck === 36 ? `<p class="c-small">${tr.shortNote}</p>` : '')
    + `<p class="c-note">${tr.posLine(tr.posName[posKey(G, 0)], tr.posHint[posClass(G, 0)])}${qm('position')}</p><p class="c-small">${tr.posWhat[posKey(G, 0)]}</p>`, 'holecards', tr.what.start);
  const eq = eqNow(h, nOpp);
  return s + becomeSec() + eqHTML(eq, nOpp) + poSec(null, eq) + tipSec(h, null, eq, nOpp);
}
/* the Chen score of two cards as a sum, part by part */
function chenLine(c1, c2) {
  const cp = chenParts(c1, c2), n1 = x => num(x, x % 1 ? 1 : 0);
  const parts = cp.parts.map(([k, p, x]) => (k === 'high' ? tr.chen.high(tr.rank1[x], n1(p)) : k === 'pair' ? tr.chen.pair(n1(p)) : k === 'suited' ? tr.chen.suited : k === 'gap' ? tr.chen.gap(x, n1(-p)) : tr.chen.close));
  return `${tr.chenSum} ${parts.join(' · ')}${cp.raw !== cp.sum ? ' · ' + tr.chen.up : ''} = <b>${cp.sum}</b>`;
}
/* What can these cards still become? Every kind of hand that is still possible, drawn with the cards that are there
   and the cards that are missing, and how often you end up with exactly that. */
function becomeData() {
  const V = rulesOf(G.variant); if (!V.board || G.board.length >= 5 || !heroIn()) return null;
  const two = heroTwo(), variant = G.variant, board = G.board.slice(), omaha = V.use === 'two';
  const key = ['bc', G.handNo, two.hole.join('.'), board.length, two.dead.join('.')].join('|'), fn = () => becomeInfo(variant, two.hole, board, two.dead, omaha ? 2500 : 40000);
  if (omaha) return { info: eqGet(key, fn), two };                  // Omaha takes a moment: worked out after the page is drawn
  if (EQ[key] == null) EQ[key] = fn();
  return { info: EQ[key], two };
}
/* the parts of one row of that list: the chance as a number, what is missing in words, and the picture */
function bcPct(info, p) { return info.exact ? (p >= 0.00995 ? pct(p, 1) : p >= 0.00005 ? pct(p, 2) : '&lt; ' + pct(0.0001, 2)) : p < 0.001 ? '&lt; ' + pct(0.001, 1) : '≈ ' + pct(p, p < 0.0995 ? 1 : 0); }
/* the same chance in words; where the number is only a bound ("< 0,1 %"), the words are one too */
function bcFq(info, p) { return !(p > 0) ? (info.exact ? '' : tr.fqRarer(tr.fq(1, num(1000)))) : info.exact ? (p < 0.00005 ? tr.fqRarer(tr.fq(1, num(10000))) : fqAbout(p)) : p < 0.001 ? tr.fqRarer(tr.fq(1, num(1000))) : fqAbout(p); }
function bcState(info, r) { return r.now ? tr.bcNow : r.miss > 0 ? tr.bcMiss(r.miss) + (r.fit ? ', ' + tr.bcFit(r.fit) : r.miss === 2 && info.toCome === 2 ? ', ' + tr.bcBoth : '') : ''; }
function bcPic(r, mine) {
  return !r.pic ? '' : (r.eg ? `<span class="or">${tr.bcEg}</span>` : '') + r.pic.map(x => (x.c !== undefined ? card(x.c, 'sm' + (mine.has(x.c) ? ' mine' : '')) : ghost(x))).join('')
    + (r.alts.length ? `<span class="or">${tr.bcOr}</span>` + r.alts.map(ghost).join('') : '');
}
function becomeSec() {
  const d = becomeData(); if (!d) return '';
  const open = SET.become, V = rulesOf(G.variant);
  const head = `<h3><span>${tr.bcTitle}${qm('draw')}</span><button type="button" class="link" data-act="bctoggle" aria-expanded="${open}">${open ? tr.bcHide : tr.bcShow}</button></h3>`;
  if (!open) return `<section class="c-sec become">${head}</section>`;
  if (!d.info) return `<section class="c-sec become">${head}<p class="c-note">${tr.calc}</p></section>`;
  const info = d.info, mine = new Set(G.players[0].cards);
  const row = r => `<li class="kc${r.royal ? 9 : r.kind}${r.now ? ' now' : ''}"><div class="bc-h"><b>${r.royal ? tr.cat[9] : tr.cat[r.kind]}</b><span>${bcState(info, r)}</span><em>${bcPct(info, r.p)}</em></div>`
    + `<div class="bc-p">${bcPic(r, mine)}${bcFq(info, r.p) ? `<span class="bc-f">${bcFq(info, r.p)}</span>` : ''}</div>${mcLine(info, r, V.deck)}<i class="bc-bar" style="width:${Math.max(1.5, r.p * 100).toFixed(1)}%"></i></li>`;
  return `<section class="c-sec become">${head}<p class="c-what">${tr.bcIntro} <button type="button" class="link bc-more" data-act="poss" title="${tr.poBtnTip}">${tr.poBig}</button></p>`
    + `<p class="bc-leg"><span><i class="m"></i>${tr.bcLegend.mine}</span><span><i></i>${tr.bcLegend.board}</span><span><i class="g"></i>${tr.bcLegend.need}</span></p>`
    + (d.two.picked ? `<p class="c-small">${tr.bestTwo(cts(d.two.hole))}</p>` : '')
    + `<ol class="bc">${info.rows.map(row).join('')}</ol>`
    + (info.gone.length ? `<p class="c-small">${tr.bcGone(info.gone.map(k => tr.cat[k]).join(', '))}</p>` : '')
    + `<p class="c-small">${V.use === 'two' && G.board.length < 3 ? tr.bcOmaha + ' ' : ''}${info.exact ? tr.bcExact : tr.bcEst(num(info.n))}</p></section>`;
}

/* ---------- "what is possible?" ----------
   Opened by a click on your cards. One sheet for what your corner of the table and the coach show in pieces: what you hold, everything
   it can still become (drawn with the cards that are there and the ones that are missing), the cards of the whole deck that help,
   the chance as a rule of thumb, exactly and in words, and the chance to win. Asked for on purpose, so it also answers when the
   coach is switched off; only an open question of the quiz keeps its answer to itself. */
function possCan() { return !!G && G.players[0].cards.length > 0 && !UI.dealing; }
function openPoss() { if (!possCan()) return; renderPoss(); openDlg('dlgPoss'); $('possBody').scrollTop = 0; }
function renderPoss() { if (G) $('possBody').innerHTML = possHTML(); }
/* the whole deck, suit by suit: your cards, the cards on the table, and the cards that help, ringed and numbered by what they make */
function deckGrid(o) {
  const at = new Map(); o.groups.forEach((g, i) => g.cards.forEach(c => { if (!at.has(c)) at.set(c, i); }));
  let cells = '';
  for (let su = 0; su < 4; su++) for (let r = 12; r >= (o.short ? 4 : 0); r--) {
    const c = r * 4 + su, gi = at.get(c), g = gi === undefined ? null : o.groups[gi];
    const cls = o.mine.has(c) ? 'mine' : o.board.has(c) ? 'on' : o.dead.has(c) ? 'gone' : g ? `out kc${g.cat}${g.side ? ' side' : ''}` : 'no';
    cells += `<span class="card sm${su === 1 || su === 2 ? ' red' : ''} dkp-${cls}"><span class="ix">${RANK_CH[r]}<svg aria-hidden="true"><use href="#su${su}"/></svg></span>${cls.startsWith('out') ? `<i>${gi + 1}</i>` : ''}</span>`;
  }
  return `<div class="dkp${o.short ? ' short' : ''}" role="img" aria-label="${esc(o.aria)}">${cells}</div>`;
}
/* ---------- the bouquet ----------
   Every kind of hand that is still possible is a tile in its own colour (the same colour rings its cards in the picture of the deck).
   The hand is drawn as a fan of cards: your own ringed in gold, the cards on the table as they lie there, the ones still missing as
   dashed outlines. Under a hand that is one card away stand the cards that make it. */
function bqFan(r, mine) {
  const n = r.pic.length, step = n >= 5 ? 7 : n === 4 ? 8 : 9, mid = (n - 1) / 2;
  return `<div class="bq-fan">` + r.pic.map((x, i) => `<span class="bq-c" style="--a:${((i - mid) * step).toFixed(1)}deg;--y:${((i - mid) * (i - mid) * 1.6).toFixed(1)}px">${x.c !== undefined ? card(x.c, 'sm' + (mine.has(x.c) ? ' mine' : '')) : ghost(x)}</span>`).join('') + `</div>`;
}
function bqTile(info, r, mine, deck, draw) {
  const k = r.royal ? 9 : r.kind, f = bcFq(info, r.p);
  const st = r.now ? tr.bcNow : r.miss > 0 ? tr.bcMiss(r.miss) + (r.miss === 2 && info.toCome === 2 ? ', ' + tr.bcBoth : '') : '';
  return `<li class="bq kc${k}${r.now ? ' now' : ''}"><div class="bq-h"><b>${tr.cat[k]}</b><em>${bcPct(info, r.p)}</em><span class="bq-st">${st}</span>${f ? `<span class="bq-f">${f}</span>` : ''}</div>`
    + (r.pic ? `<div class="bq-pic">${r.eg ? `<span class="bq-eg">${tr.bcEg}</span>` : ''}${bqFan(r, mine)}</div>` : '')
    + (r.alts.length ? `<p class="bq-alt"><span>${tr.bcOr}</span>${r.alts.map(ghost).join('')}</p>` : '')
    + (r.cards && r.cards.length ? `<p class="bq-fit"><span>${tr.bqFits(r.cards.length)}</span>${cts(r.cards)}</p>` : '')
    + mcTile(info, r, deck, draw)
    + `<i class="bq-bar"><i style="width:${Math.max(1.5, r.p * 100).toFixed(1)}%"></i></i></li>`;
}
/* ---------- the sum for your head ----------
   Beside every chance stands how you would reckon it at the table: the rule of thumb written out with the numbers that go into it, the exact
   figure, and where the two differ, why. headMath (engine) gives the numbers for one hand of the bouquet. Three kinds of sum:
   one card is missing (outs × 2 for every card still to come), both cards have to fit (one chance of the other), and the hand you hold
   (100 minus the chance that it becomes more). */
function mcRows(info, r, deck, draw) {
  const m = headMath(info, r, deck); if (!m) return null;
  const rows = [], notes = [], own = () => bcPct(info, r.p);
  if (m.type === 'both') {
    const n2 = (Math.abs(m.n2r - m.n2) > 0.02 ? tr.mcAbout + ' ' : '') + num(m.n2r, m.n2r % 1 ? 1 : 0), est = `${tr.mcOf(rulePct(m.r1), rulePct(m.r2))} ≈ <b>${rulePct(m.rule)}</b>`;
    rows.push([tr.mcFirst(m.n1, m.u), `${m.n1} × ${m.per} = <b>${rulePct(m.r1)}</b>`, ''], [tr.mcThen(n2, m.u - 1), `${num(m.n2r, m.n2r % 1 ? 1 : 0)} × ${m.per} = <b>${rulePct(m.r2)}</b>`, ''], [tr.mcStep.both, est, own()]);
    return { m, head: tr.mcBoth, rows, notes, short: est, exact: own() };
  }
  const two = !!m.river, c1 = ruleCalc(m.n, 1, deck), c2 = two ? ruleCalc(m.n, 2, deck) : null, stay = m.type === 'stay';
  // the hand you hold: what becomes more and what stays add up to 100, also as they are printed
  const d = r.p >= 0.00995 ? 1 : 2, more = x => (stay ? num(100 - +(r.p * 100).toFixed(d), d) + tr.pctSign : pct(x));
  if (stay && m.n === 0) {
    // No single card makes more of the hand. With two cards to come that is not the end of it: two cards that fit together still can
    // (three of a suit become a flush). Then the tile says so, with the exact chance, and points to the hands before it for the sum.
    if (!two || m.river.exact < 5e-7) return { m, head: tr.mcStay(0, m.u, false), rows, notes: [tr.mcStaysSure], short: '', exact: '' };
    return { m, head: tr.mcStay(0, m.u, true), rows, notes: [tr.mcOnlyBoth(more(0)), tr.mcStays(more(0).replace(tr.pctSign, ''), own())], short: tr.mcOnlyBothShort, plain: true, exact: more(0) };
  }
  const f1 = `${c1.lhs} = <b>${rulePct(c1.v)}</b>`, f2 = c2 ? (c2.ok ? `${c2.lhs} = <b>${rulePct(c2.v)}</b>` : `<i>${tr.mcTooMany}</i>`) : '';
  rows.push([draw ? tr.mcStep.draw : tr.boardLab[two ? 1 : 2], f1, two ? pct(m.next.exact) : more(m.next.exact)]);
  if (two) rows.push([tr.odRiverShort, f2, more(m.river.exact)]);
  let why = '';
  if (stay) {
    if (two && c2.ok && m.river.exact * 100 - c2.v >= 3) notes.push(tr.mcStayMore); else if (two && c2.ok && c2.v - m.river.exact * 100 >= 3) notes.push(tr.mcHigh);
    notes.push(tr.mcStays(more(0).replace(tr.pctSign, ''), own()));
  } else if (two) {
    if (m.end < m.river.exact - 0.015) { notes.push(tr.mcEndLess(own())); why = tr.mcLess; } else if (m.end > m.river.exact + 0.015) { notes.push(tr.mcEndMore(own())); why = tr.mcPlus; }
  }
  const last = two && c2.ok ? c2 : c1, lab = two && !c2.ok ? tr.boardLab[1] : '';      // where the rule for both cards is no use, the short line gives the next card alone and says so
  return { m, head: stay ? tr.mcStay(m.n, m.u) : tr.mcHit(m.n, m.u), rows, notes, short: `${lab ? lab + (stay ? ', ' : ': ') : ''}${stay ? tr.mcMore + ' ' : ''}${last.lhs} ≈ <b>${rulePct(last.v)}</b>`, exact: two && c2.ok ? more(m.river.exact) : two ? pct(m.next.exact) : more(m.next.exact), why };
}
/* under a hand of the bouquet: a small table, label · rule · exact */
function mcTile(info, r, deck, draw) {
  const x = mcRows(info, r, deck, draw); if (!x) return '';
  return `<div class="mc${x.m.type === 'both' ? ' both' : ''}"><b class="mc-t">${tm('g:head', tr.mcLab)} · ${x.head}</b>`
    + x.rows.map(w => `<p class="mc-r"><span class="mc-l">${w[0]}</span><span class="mc-f">${w[1]}</span>${w[2] ? `<span class="mc-x">${tr.mcExact} ${w[2]}</span>` : ''}</p>`).join('')
    + x.notes.map(n => `<p class="mc-n">${n}</p>`).join('') + `</div>`;
}
/* in the coach's list: the same sum on one line */
function mcLine(info, r, deck) {
  const x = mcRows(info, r, deck, false); if (!x) return '';
  return `<p class="bc-m"><b class="mc-t">${tr.mcLab}</b> ${x.short ? (x.plain ? x.short : nb(x.short)) : x.notes[0]}${x.exact ? ` <span>(${nb(tr.mcExact + ' ' + x.exact)}${x.why ? '; ' + x.why : ''})</span>` : ''}</p>`;
}
/* above the bouquet: the numbers every sum under it is made of, with their values right now */
function mcKey(info, V, D) {
  const h = G.players[0], deck = V.deck, per = deck === 36 ? 3 : 2, tc = info.toCome, li = [];
  if (!V.board) {
    if (tc < 1) return '';
    if (tc === 1) li.push(tr.mcKeyCount(tm('g:outs', tr.mcOutsWord)), tr.mcKeyDraw1, tr.mcKeyExact(info.unseen, tr.mcSeen(52, h.cards.length, 0, 0), 2)); else li.push(tr.mcKeyDrawN(tc));
  } else if (G.board.length < 3) {
    li.push(tr.mcKeyPre);
    if (D && D.fo && D.fo.outs > 0 && D.foCards) li.push(tr.mcKeyPreFlop(D.fo.pair, D.fo.outs, D.foCards, per, rulePct(D.foRule), pct(D.foExact)));
    li.push(tr.mcKeyPreAfter);
  } else li.push(tr.mcKeyCount(tm('g:outs', tr.mcOutsWord)), tr.mcKeyPer(per, tc) + (tc === 2 ? ' ' + tr.mcKeyCut(deck) : ''), tr.mcKeyExact(info.unseen, tr.mcSeen(deck, h.cards.length, G.board.length, (h.gone || []).length), per));
  return `<div class="mk"><h4>${tr.mcKeyTitle}${qm('head')}</h4><ul>${li.map(x => `<li>${x}</li>`).join('')}</ul></div>`;
}
/* where a finished hand stands in the ranking: all kinds from the top, yours marked and drawn */
function possLadder(variant, score, five) {
  const short = rulesOf(variant).deck === 36, cur = catId(variant, score), royal = cur === 8 && ((score >> 16) & 15) === 12, mine = new Set(G.players[0].cards);
  const order = short ? [8, 7, 5, 6, 4, 3, 2, 1, 0] : [8, 7, 6, 5, 4, 3, 2, 1, 0]; let li = royal ? '' : `<li class="kc9"><b>${tr.cat[9]}</b></li>`;
  for (const k of order) {
    const now = k === cur;
    li += `<li class="kc${now && royal ? 9 : k}${now ? ' now' : ''}"><b>${now && royal ? tr.cat[9] : tr.cat[k]}</b>${now ? `<span>${tr.poHere}</span><div class="bc-p">${five.map(c => card(c, 'sm' + (mine.has(c) ? ' mine' : ''))).join('')}</div>` : ''}</li>`;
  }
  return `<ol class="po-lad">${li}</ol>`;
}
function possHTML() {
  const h = G.players[0], V = rulesOf(G.variant), over = G.phase === 'over', live = heroIn() && !over, quiz = quizOpen(), bl = G.board.length;
  const S = (title, inner, term, cls) => `<section class="po-sec${cls ? ' ' + cls : ''}"><h3>${title}${term ? qm(term) : ''}</h3>${inner}</section>`;
  const D = live && !quiz ? oddsData(true) : null, mine = new Set(h.cards);
  /* the cards on show, and what they are right now */
  let rows, name = '', sub = '', come, final = null;                // final: { score, five } once nothing more can come
  if (V.board) {
    const two = D && D.two ? D.two : heroTwo(), dead = new Set(two.picked ? two.dead : []), hole = two.picked ? two.hole : h.cards;
    const best = bl >= 3 && (!live || bl === 5) ? bestFive(G.variant, hole, G.board) : null;
    const mark = c => (best ? (best.cards.includes(c) ? 'win' : 'dim') : dead.has(c) ? 'dim' : '');
    rows = sceneRow(tr.drYour, h.cards, mark) + `<div><span class="lab">${tr.poMid}</span><div class="cards">${G.board.map(c => card(c, mark(c))).join('')}${live ? '<span class="po-slot"></span>'.repeat(5 - bl) : ''}</div></div>`;
    if (best) final = { score: best.score, five: best.cards.slice().sort((a, b) => b - a) };
    if (!quiz) {
      if (bl >= 3) name = describe(handScore(G.variant, hole, G.board));
      else { const si = startInfo(G.variant, h.cards); name = h.cards.length === 2 ? tagWords(h.cards[0], h.cards[1]) : tr.cStart; sub = `<p class="cls ${si.cls}">${tr.clsLong[si.cls]}</p>`; }
      if (two.picked && live) sub += `<p class="c-small">${tr.bestTwo(cts(two.hole))}</p>`;
      else if (two.dead.length && live) sub += `<p class="c-small">${tr.poTossed(cts(two.dead), two.dead.length)}</p>`;
    }
    come = live ? tr.poCome(5 - bl) : over && heroIn() ? tr.poOver : tr.poOut;
  } else {
    const before = live && drawAhead(), sel = before && D ? D.sel : [];
    rows = sel.length ? (sel.length < h.cards.length ? sceneRow(tr.poKeep, h.cards.filter((c, k) => !sel.includes(k))) : '') + sceneRow(tr.poDrop, sel.map(k => h.cards[k]), () => 'dim') : sceneRow(tr.drYour, h.cards);      // all five marked: nothing is kept, so there is no such row
    const sc = evalCards(h.cards); if (!quiz) name = describe(sc);
    if (!before) final = { score: sc, five: h.cards.slice().sort((a, b) => b - a) };
    come = before ? (D ? tr.poComeDraw(sel.length) + ' ' + (D.mineSel ? tr.poDrawMine : tr.poDrawPlan) : '') : live ? tr.poDrawn : over && heroIn() ? tr.poOver : tr.poOut;
  }
  let s = `<div class="po-top"><div class="scene mini">${rows}</div><div class="po-now"><span class="po-k">${tr.vname[G.variant]} · ${tr.stageName[stageKey()]}</span>`
    + `${name ? `<p class="c-hand">${name}</p>` : ''}${sub}${come ? `<p class="c-note">${come}</p>` : ''}</div></div>`;
  if (quiz) return s + `<p class="c-off">${tr.poQuiz}</p>`;
  /* what it can become: every kind of hand that is still possible, as a bouquet across the sheet; or, once nothing more comes, where the hand stands */
  let bouquet = '', left = '', right = '';
  if (D && D.on && !final) {
    let info = null, wait = false;
    if (V.board) { const d = becomeData(); info = d && d.info; wait = !!d && !d.info; } else info = drawBecome(h.cards, D.sel, D.od);
    if (wait) bouquet = S(tr.poBecome, `<p class="c-note">${tr.calc}</p>`, '', 'po-bq');
    else if (info) bouquet = S(tr.poBecome, `<p class="c-what">${tr.poBecomeIntro}</p>`
      + `<p class="bc-leg"><span><i class="m"></i>${tr.bcLegend.mine}</span>${V.board ? `<span><i></i>${tr.bcLegend.board}</span>` : ''}<span><i class="g"></i>${tr.bcLegend.need}</span></p>`
      + mcKey(info, V, D)
      + `<ol class="bq-grid${info.rows.some(r => r.one !== undefined) ? ' calc' : ''}">${info.rows.map(r => bqTile(info, r, mine, V.deck, !V.board)).join('')}</ol>`
      + (info.gone.length ? `<p class="c-small">${tr.bcGone(info.gone.map(k => tr.cat[k]).join(', '))}</p>` : '')
      + `<p class="c-small">${V.use === 'two' && bl < 3 ? tr.bcOmaha + ' ' : ''}${info.exact ? tr.bcExact : V.board ? tr.bcEst(num(info.n)) : tr.sampled}</p>`, '', 'po-bq');
    /* the cards that help next, in the picture of the whole deck: ringed in the colour of the hand they make */
    let groups = null, title = tr.poHelp, unseen = 0, gmine = mine, gdead = new Set(), done = false;      // done: the cards are thrown away already
    const royal = !!info && info.rows.some(r => r.royal), kc = c => (c === 8 && royal ? 9 : c), kn = c => (c === 8 && royal ? tr.cat[9] : tr.catShort[c]);      // where the tile says "Royal Flush", the picture of the deck says so too, in the same colour
    if (V.board && bl >= 3 && D.an && D.an.toCome > 0) {
      groups = D.an.groups.map(g => ({ cards: g.cards, name: kn(g.cat), cat: kc(g.cat) })).concat(D.an.side.map(g => ({ cards: g.cards, name: tr.catShort[g.cat], cat: g.cat, side: true })));
      unseen = D.an.unseen; if (D.two) { if (D.two.picked) gmine = new Set(D.two.hole); else done = true; gdead = new Set(D.two.dead); }
    } else if (V.board && bl < 3 && D.fo && D.fo.outs > 0) {
      groups = [{ cards: flopOutCards(D.two.hole, D.two.dead), name: D.fo.pair ? tr.poLg.setUp : tr.poLg.pairUp, cat: D.fo.pair ? 3 : 1 }]; title = tr.poHelpPre(D.fo.pair); unseen = D.fo.unseen;
      if (D.two.picked) { gmine = new Set(D.two.hole); gdead = new Set(D.two.dead); }
    } else if (!V.board && D.sel && D.sel.length === 1) {
      const db = drawBecome(h.cards, D.sel, D.od);
      groups = db.help.map(g => ({ cards: g.cards, name: kn(g.cat), cat: kc(g.cat) })); title = tr.poHelpDraw; unseen = db.unseen;
      gdead = new Set(db.drop); gmine = new Set(db.keep);
    }
    if (groups) {
      const total = groups.reduce((n, g) => n + (g.side ? 0 : g.cards.length), 0);
      if (total > 0) {
        const lg = groups.map((g, i) => `<li><i class="dkp-key kc${g.cat}${g.side ? ' side' : ''}">${i + 1}</i>${tr.poLg.out(g.cards.length, g.name)}${g.side ? ` <small>(${tr.poLg.side})</small>` : ''}</li>`).join('')
          + `<li><i class="dkp-key mine"></i>${tr.poLg.mine}</li>` + (bl ? `<li><i class="dkp-key on"></i>${tr.poLg.board}</li>` : '') + (gdead.size ? `<li><i class="dkp-key gone"></i>${done ? tr.poLg.deadDone : tr.poLg.dead}</li>` : '') + `<li>${tr.poLg.rest}</li>`;
        left += S(title, `<p class="c-what">${tr.poHelpIntro}</p>` + deckGrid({ short: V.deck === 36, mine: gmine, board: new Set(G.board), dead: gdead, groups, aria: tr.poGridAria(total, unseen) })
          + `<ul class="dkp-lg">${lg}</ul><p class="po-sum">${tr.poHelpSum(total, unseen)}</p>`, 'outs');
      } else left += S(title, `<p class="c-note">${D.an && D.an.cat >= 4 ? tr.noOutsMade : tr.noOuts}</p>`, 'outs');
    }
    if (D.rows.length) right += S(tr.poNum, oddsTable(D, 'po-t', true) + mathLink() + (D.why ? `<p class="c-note">${D.why.a}</p>${D.why.b ? `<p class="c-small">${D.why.b}</p>` : ''}` : '')
      + (D.an && D.an.toCome === 2 && bouquet ? `<p class="c-small">${tr.poNumNote}</p>` : ''), 'rule24');
    else if (D.note && D.note !== tr.odDone) right += S(tr.poNum, `<p class="c-note">${D.note}</p>`);
  }
  if (final && (!V.board || bl >= 3)) left = S(tr.poLadder, `<p class="c-what">${tr.poLadderIntro}</p>` + possLadder(G.variant, final.score, final.five), '');
  const hitAn = !D ? null : D.an ? D.an : D.od && D.sel && D.sel.length === 1 && D.od.outs > 0 ? { total: D.od.outs, unseen: 52 - h.cards.length, toCome: 1, deck: 52 } : null;      // what you can reckon yourself: the outs, with shared cards or with one new card
  if (D && D.on && D.nOpp >= 1) right += S(tr.poWin, D.eq == null ? `<p class="c-note">${tr.calc}</p>` : eqBlock(D.eq, D.nOpp, hitAn), 'equity');
  s += bouquet;
  if (left || right) s += left && right ? `<div class="po-cols"><div class="po-col">${left}</div><div class="po-col">${right}</div></div>` : `<div class="po-col one">${left}${right}</div>`;
  return s + (D && D.on ? `<p class="c-small po-foot">${tr.poFoot}${qm('freq')}</p>` : '');
}
/* ---------- the sum, worked out ----------
   A tap on the numbers beside your cards, on their headings or on "Warum?" opens this sheet: the same sum once more, with the cards and
   the numbers of this very hand. At the top the sum as it is written on paper, factor under factor (so many outs, so much per out and
   card, so many cards still to come). Under it one step for every factor: the outs drawn as cards, the cards you cannot see as a picture
   of the deck, the cards still to come as places on the table; then the rule of thumb and the exact figure with its counter-check.
   mathModel gathers the numbers (null where there is no sum to explain), mathHTML writes the sheet.
     kind 'pre'    before the flop, with two own cards: will the flop pair one of them (or make three of a kind out of a pair)?
          'post'   on the flop or the turn, with outs. sums: the next card alone, and with two cards to come both together
          'draw'   Five Card Draw with one new card and outs; 'draw0': one new card, nothing helps; 'drawN': several new cards, no rule
     sums: [{ key, n, c, p }]   key: flop | turn | river | both | draw. n: cards to come. c: the rule of thumb (ruleCalc). p: the exact chance */
function mathModel() {
  if (!G) return null;
  const D = oddsData(true); if (!D.on || !D.rows.length) return null;
  const h = G.players[0], V = rulesOf(G.variant), deck = V.deck, per = deck === 36 ? 3 : 2, bl = G.board.length;
  const M = { kind: '', deck, per, use: V.use, outs: 0, unseen: 0, own: h.cards.length, board: bl, gone: (h.gone || []).length, toCome: 0, groups: [], side: [], sums: [], hole: h.cards.slice(), dead: (h.gone || []).slice(), picked: false, pair: false };
  if (!V.board) {
    const sel = D.sel || [], od = D.od; if (!od || !sel.length) return null;
    M.unseen = 52 - h.cards.length; M.gone = 0; M.dead = []; M.toCome = sel.length;
    M.keep = h.cards.filter((c, k) => !sel.includes(k)); M.drop = sel.map(k => h.cards[k]);
    if (sel.length > 1) { M.kind = 'drawN'; M.p = od.improve; M.exact = od.exact; M.ways = od.n; return M; }
    if (!(od.outs > 0)) { M.kind = 'draw0'; M.p = 0; return M; }
    M.kind = 'draw'; M.outs = od.outs;
    M.groups = drawBecome(h.cards, sel, od).help.map(g => ({ cat: g.cat, side: false, cards: g.cards.slice().sort(byRankSuit) }));
    M.sums.push({ key: 'draw', n: 1, c: ruleCalc(od.outs, 1, 52), p: od.improve });
    return M;
  }
  if (bl < 3) {
    const fo = D.fo, two = D.two; if (!fo || !two || !(fo.outs > 0)) return null;
    M.kind = 'pre'; M.outs = fo.outs; M.unseen = fo.unseen; M.pair = fo.pair; M.toCome = 3; M.hole = two.hole.slice(); M.dead = two.dead.slice(); M.picked = two.picked;
    const cards = flopOutCards(two.hole, two.dead), ranks = [...new Set(cards.map(c => c >> 2))].sort((a, b) => b - a);
    M.groups = ranks.map(r => { const cs = cards.filter(c => (c >> 2) === r).sort(byRankSuit); return { cat: fo.pair ? 3 : 1, side: false, cards: cs, words: tr.whyRank(cs.length, tr.rank1[r], tr.rankN[r]) }; });
    M.sums.push({ key: 'flop', n: 3, c: ruleCalc(fo.outs, 3, deck), p: hitProb(fo.outs, fo.unseen, 3) });
    return M;
  }
  const an = D.an; if (!an || an.toCome <= 0 || !(an.total > 0)) return null;
  M.kind = 'post'; M.outs = an.total; M.unseen = an.unseen; M.toCome = an.toCome;
  if (D.two) { M.hole = D.two.hole.slice(); M.dead = D.two.dead.slice(); M.picked = D.two.picked; }
  const grp = (g, side) => ({ cat: g.cat, side, ranks: g.ranks, cards: g.cards.slice().sort(byRankSuit) });
  M.groups = an.groups.map(g => grp(g, false)); M.side = an.side.map(g => grp(g, true));
  M.sums.push({ key: an.toCome === 2 ? 'turn' : 'river', n: 1, c: ruleCalc(an.total, 1, deck), p: hitProb(an.total, an.unseen, 1) });
  if (an.toCome === 2) M.sums.push({ key: 'both', n: 2, c: ruleCalc(an.total, 2, deck), p: hitProb(an.total, an.unseen, 2) });
  return M;
}
/* a fraction, one number above the other; read out and copied as "44/50" */
function frac(a, b) { return `<span class="mx-f"><i>${a}</i><span class="mx-fs">/</span><i>${b}</i></span>`; }
/* how the rule of thumb compares with the exact figure: it fits (less than three quarters of a point apart), runs high (counts twice;
   'high2': by five points and more), runs low (an out is worth a little more than the round number), or comes near after the deduction */
function mathHow(c, p) {
  const d = c.v - p * 100;
  return !c.ok ? '' : Math.abs(d) < 0.75 ? 'fit' : c.cut ? 'near' : d >= 5 ? 'high2' : d > 0 ? 'high' : 'low';
}
function mathLink() { return `<p class="mx-go"><button type="button" class="link" data-math="top" title="${tr.mxOpenTip}">${tr.mxOpen}</button></p>`; }
function mathHTML(M) {
  const h = G.players[0], o = M.outs, u = M.unseen, per = M.per, P1 = num(per) + tr.pctSign, draw = M.kind === 'draw' || M.kind === 'draw0' || M.kind === 'drawN';
  const sumTitle = sm => (sm.key === 'flop' ? tr.odFlop(M.pair) : tr.mxSumT[sm.key]);
  const chips = `<section class="mx-more"><h3>${tr.mxGloss}</h3><div class="terms">${['outs', 'rule24', 'exact', 'head', 'freq', 'potodds'].map(k => `<button type="button" class="chipbtn" data-term="${k}">${tr.gloss.find(x => x.k === k).t}</button>`).join('')}</div></section>`;
  const words = (p, key) => { const f = freqOf(p); return `<p class="mx-w"${key ? ` data-mx="${key}"` : ''}>${tr.mxWords(fqAbout(p), f.a, f.b)}</p>`; };
  /* the three sums to remember, the one (or two) of this hand marked */
  const memo = () => {
    const here = `<span class="mx-here">${tr.mxMemoHere}</span>`, row = (lab, n, f, on, note) => `<tr${on ? ' class="here"' : ''}><th scope="row">${lab}${on ? ' ' + here : ''}</th><td>${n}</td><td>Outs × ${f}${note ? ` <small>${note}</small>` : ''}</td></tr>`;
    const rows = draw ? row(tr.mxMemoRow.draw, 1, 2, true)
      : row(tr.mxMemoRow.pre, 3, per * 3, M.kind === 'pre') + row(tr.mxMemoRow.both, 2, per * 2, M.kind === 'post' && M.toCome === 2, tr.mxMemoCut(M.deck)) + row(tr.mxMemoRow.one, 1, per, M.kind === 'post');
    return `<section class="mx-more" data-mx="memo"><h3>${tr.mxMemo}</h3><table class="mx-memo"><thead><tr>${tr.mxMemoHead.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`
      + `<p class="c-small">${tr.mxMemoWhy(draw ? 2 : per, draw ? 52 : M.deck)}${draw ? '' : ' ' + tr.rule4Note(per * 2, per)}</p></section>`;
  };
  if (M.kind === 'drawN' || M.kind === 'draw0') {                    // no sum for the head: say so, give the counted figure, and the one case in which a sum exists
    const keep = M.keep.length ? cts(M.keep) : '', drop = cts(M.drop);
    return `<p class="mx-ask">${M.kind === 'drawN' ? tr.mxAsk.drawN(keep, drop, M.toCome) : tr.mxAsk.draw(keep, drop)}</p>`
      + `<div class="mx-plain">${M.kind === 'drawN' ? `<p>${tr.mxDrawN(M.toCome, pct(M.p), num(M.ways), M.exact)}</p>${words(M.p, 'words')}<p class="c-small">${tr.mxDrawNTip}</p>` : `<p>${tr.mxDraw0(u)}</p>`}</div>` + memo() + chips;
  }
  const ask = M.kind === 'pre' ? tr.mxAsk.pre(cts(M.hole), M.pair, M.picked) : M.kind === 'post' ? tr.mxAsk.post(cts(M.hole), cts(G.board), M.toCome, M.picked) : tr.mxAsk.draw(cts(M.keep), cts(M.drop));
  let s = `<p class="mx-ask">${ask}</p>`;
  /* the sum as on paper: one receipt for every row of the plate */
  const outsWords = M.kind === 'pre' ? tr.whyList(M.groups.map(g => g.words)) : M.groups.map(g => whyCards(g.cards)).join(', '), outsNote = outsWords.length <= 38 ? outsWords : tr.mxRc.outsNote;
  const line = (n, lab, note, cls) => `<tr${cls ? ` class="${cls}"` : ''}><td class="mx-n">${n}</td><th scope="row">${lab} <small>${note}</small></th></tr>`, op = x => `<i>${x}</i> `;
  const receipt = sm => {
    const c = sm.c;
    let r = line(o, tr.mxRc.outs(o), outsNote) + line(op('×') + P1, tr.mxRc.per, tr.mxRc.perNote(u)) + line(op('×') + sm.n, tr.mxRc.come(sm.n), tr.mxRc.comeNote[sm.key]);
    if (c.ok && c.cut) r += line(op('−') + c.cut, tr.mxRc.cut, tr.mxRc.cutNote(M.deck, o));
    r += c.ok ? line(op('=') + rulePct(c.v), tr.mxRc.rule, tr.mxRc.ruleNote(c.lhs), 'mx-eq') : line('–', tr.mxRc.rule, tr.mcTooMany, 'mx-eq');
    return `<section class="mx-rc"><h3>${sumTitle(sm)}</h3><table class="mx-t">${r}${line(pct(sm.p), tr.mxRc.exact, fqAbout(sm.p), 'mx-ex')}</table></section>`;
  };
  s += `<div class="mx-rcs" data-mx="rule">${M.sums.map(receipt).join('')}</div>`;
  s += `<p class="mx-short">${tr.mxShort[M.kind === 'pre' ? 'pre' : M.kind === 'draw' ? 'draw' : M.toCome === 2 ? 'post2' : 'post1'](per, P1)}</p>`;
  const step = (no, key, title, ans, inner) => `<li class="mx-s" data-mx="${key}"><div class="mx-sh"><span class="mx-no">${no}</span><h3>${title}</h3><b class="mx-a">${ans}</b></div>${inner}</li>`;
  /* 1: the outs, drawn, kind by kind */
  const make = M.kind === 'draw' ? tr.mxMake : tr.whyMake;
  const gtext = g => (M.kind === 'pre' ? `<b>${g.words}</b>` : `<b>${tr.whyGroup(whyCards(g.cards), g.cards.length, make[g.cat], false)}</b>`
    + (M.kind !== 'post' ? '' : g.cat === 4 ? ` <small>${g.ranks >= 2 ? tr.oesd : tr.gutshot}</small>` : g.cat === 1 ? ` <small>${tr.overcards}</small>` : ''));
  const glist = M.groups.map((g, i) => `<li class="kc${g.cat}"><i class="dkp-key kc${g.cat}">${i + 1}</i><span class="mx-gc">${g.cards.map(c => card(c, 'sm')).join('')}</span> <span class="mx-gt">${gtext(g)}</span></li>`).join('');
  let s1 = `<p>${M.kind === 'pre' ? tr.mxS1Text.pre(M.pair) : tr.mxS1Text[M.kind]}</p><ul class="mx-g">${glist}</ul>`;
  if (M.groups.length > 1) s1 += `<p class="mx-sum">${tr.mxSum(M.groups.map(g => g.cards.length).join(' + '), o)}</p>`;
  if (M.kind === 'pre') s1 += `<p class="c-small">${tr.mxS1Four}</p>`;
  if (M.side.length) s1 += `<p class="c-small">${tr.mxSide(cts(M.side.reduce((a, g) => a.concat(g.cards), [])))} ${tr.sideNote}</p>`;
  if (M.use === 'two') s1 += `<p class="c-small">${tr.omahaRule}</p>`;
  /* 2: what one of them is worth: one of the cards you cannot see. With the picture of the whole deck */
  const x1 = 100 / u, even = Math.abs(x1 - per) < 1e-9, X = num(x1, even ? 0 : 2) + tr.pctSign;
  const mine = new Set(draw ? M.keep : M.picked ? M.hole : h.cards), dead = new Set(draw ? M.drop : M.dead), groups = M.groups.concat(M.side);
  const lg = groups.map((g, i) => `<li><i class="dkp-key kc${g.cat}${g.side ? ' side' : ''}">${i + 1}</i>${M.kind === 'pre' ? g.words : tr.poLg.out(g.cards.length, tr.catShort[g.cat])}${g.side ? ` <small>(${tr.poLg.side})</small>` : ''}</li>`).join('')
    + `<li><i class="dkp-key mine"></i>${tr.poLg.mine}</li>` + (M.board ? `<li><i class="dkp-key on"></i>${tr.poLg.board}</li>` : '') + (dead.size ? `<li><i class="dkp-key gone"></i>${draw || M.picked ? tr.poLg.dead : tr.poLg.deadDone}</li>` : '') + `<li>${tr.poLg.rest}</li>`;
  const s2 = `<p>${tr.mxS2Count(tr.mcSeen(M.deck, M.own, M.board, M.gone), u)} ${tr.mxS2One(u, X, P1, even)}</p>`
    + deckGrid({ short: M.deck === 36, mine, board: new Set(G.board), dead, groups, aria: tr.poGridAria(o, u) }) + `<ul class="dkp-lg">${lg}</ul><p class="po-sum">${tr.poHelpSum(o, u)}</p>`
    + (draw ? '' : `<p class="c-small">${tr.mxS2Opp}</p>`);
  /* 3: how many cards are still to come, shown as places */
  const slot = (k, later) => `<span class="mx-slot${later ? ' later' : ''}">${tr.mxSlot[k]}</span>`;
  const places = M.kind === 'pre' ? slot('flop') + slot('flop') + slot('flop') + slot('turn', true) + slot('river', true)
    : M.kind === 'post' ? G.board.map(c => card(c, 'sm')).join('') + (M.toCome === 2 ? slot('turn') : '') + slot('river') : M.keep.map(c => card(c, 'sm')).join('') + slot('draw');
  const nCome = M.kind === 'pre' ? 3 : M.kind === 'post' ? M.toCome : 1;
  const s3 = `<p>${tr.mxS3Text[M.kind === 'pre' ? 'pre' : M.kind === 'draw' ? 'draw' : M.toCome === 2 ? 'post2' : 'post1']}</p><div class="mx-come">${places}</div>`;
  /* 4: the rule of thumb, written out and as you say it in your head */
  const good = M.sums.filter(sm => sm.c.ok);
  let s4 = M.sums.map(sm => `<p class="mx-l"><span class="mx-ll">${sumTitle(sm)}</span> ` + (sm.c.ok ? `<span class="nw">${tr.mxS4Line(o, P1, sm.n, rulePct(o * per * sm.n))}</span>${sm.c.cut ? ` <span class="nw">${tr.mxS4Cut(sm.c.cut, rulePct(sm.c.v))}</span>` : ''}` : `<span>${tr.mxS4TooMany(o)}</span>`) + '</p>').join('');
  const cutSum = good.find(sm => sm.c.cut);
  if (cutSum) s4 += `<p class="c-small">${tr.rule4Cut(per * 2, M.deck, o, cutSum.c.cut)}</p>`;
  s4 += `<p>${tr.mxS4Head[M.kind === 'pre' ? 'pre' : good.length === 2 ? 'post2' : 'one'](per, good.map(sm => nb(`${sm.c.lhs} = ${rulePct(sm.c.v)}`)).join(` ${tr.mxAnd} `))}</p>`;
  /* 5: the exact figure. One card: a division. Several: by the opposite, how often none of the outs comes */
  const exact = (sm, i) => {
    const hit = pct(sm.p), c = sm.c;
    let t;
    if (sm.n === 1) t = tr.mxS5One(o, u, hit);
    else {
      const chain = Array.from({ length: sm.n }, (_, k) => frac(u - o - k, u - k)).join(' × '), missN = num(100 - +(sm.p * 100).toFixed(1), 1);      // what is printed adds up to 100
      t = tr.mxS5Many(sm.n, o, u, `<span class="nw">${chain}</span>`, missN, missN + tr.pctSign, hit);
    }
    return `<div class="mx-x">${M.sums.length > 1 ? `<h4>${sumTitle(sm)}</h4> ` : ''}<p>${t}</p> <p>${c.ok ? tr.mxS5Cmp(rulePct(c.v), hit, mathHow(c, sm.p), num(x1, 2) + tr.pctSign, P1) : tr.mxS5None(hit)}</p> ${words(sm.p, i === 0 ? 'words' : '')}</div>`;
  };
  const s5 = M.sums.map(exact).join('') + `<p>${tr.mxS5Table}</p><p class="c-small">${tr.mxNotWin}</p>`;
  s += `<h3 class="mx-h">${tr.mxSteps}</h3><ol class="mx-steps">`
    + step(1, 'outs', tr.mxS1, tr.odOutsN(o), s1) + step(2, 'per', tr.mxS2, even ? X : tr.mxS2Ans(P1), s2) + step(3, 'come', tr.mxS3, nCome, s3)
    + step(4, 'head', tr.mxS4, good.map(sm => rulePct(sm.c.v)).join(' · ') || '–', s4) + step(5, 'exact', tr.mxS5, M.sums.map(sm => pct(sm.p)).join(' · '), s5) + '</ol>';
  return s + memo() + chips;
}
/* Which part of the sheet a heading of the odds table asks for. Only there: the same words in running text keep their short explanation. */
const MATH_AT = { 'g:outs': 'outs', 'g:rule24': 'rule', 'g:exact': 'exact', 'g:freq': 'words' };
function mathAt(t) { return t.matches('dfn.term') && MATH_AT[t.dataset.k] && t.closest('.o-t thead, .po-t thead') && mathModel() ? MATH_AT[t.dataset.k] : ''; }
function openMath(at) {
  const M = mathModel(); if (!M || UI.dealing) return;
  tipClose();
  const body = $('mathBody'); body.innerHTML = mathHTML(M);
  openDlg('dlgMath'); body.scrollTop = 0;
  const el = at && at !== 'top' && at !== 'rule' ? body.querySelector(`[data-mx="${at}"]`) : null;
  if (el) { el.classList.add('mx-hit'); const sec = el.closest('.mx-s, .mx-plain') || el; body.scrollTop = Math.max(0, sec.getBoundingClientRect().top - body.getBoundingClientRect().top - 6); }      // the part that was asked for stands at the top, marked
}
function formula(o, u, two) { return two ? `1 − ${u - o}/${u} × ${u - o - 1}/${u - 1}` : `${o} ÷ ${u}`; }
function tossSec(h, plan) {
  if (!plan) return sec(tr.cToss, `<p class="c-note">${tr.calc}</p>`);
  const rows = plan.options.map((o, k) => `<tr${k === 0 ? ' class="best"' : ''}><td class="cs">${cts(o.cards)}${k === 0 ? `<span class="mark">${tr.tossBestMark}</span>` : ''}<small>${describe(o.score)}</small></td><td class="n">${pct(o.eq, 0)}</td></tr>`).join('');
  return sec(tr.cToss, `<table class="toss"><tr><th>${tr.tossKeep}</th><th>${tr.tossChance}</th></tr>${rows}</table><p class="c-small">${tr.tossNote}</p>`);
}
function coachPost(h, nOpp) {
  const V = rulesOf(G.variant), pre = tossPending(), plan = pre ? tossNow(h, nOpp) : null;
  if (pre && !plan) return sec(tr.cHand, `<p class="c-hand">${describe(handScore(G.variant, h.cards, G.board))}</p>`) + tossSec(h, null);
  const hole = pre ? plan.options[0].cards : h.cards, an = analyzeOuts(G.variant, hole, G.board, pre ? plan.discard.map(k => h.cards[k]) : h.gone), f1 = an.deck === 36 ? 3 : 2, f2 = f1 * 2;
  let s = sec(tr.cHand, `<p class="c-hand">${describe(an.score)}</p>` + (V.use === 'two' ? `<p class="c-small">${tr.omahaRule}</p>` : '')
    + (pre ? `<p class="c-small">${tr.bestTwo(cts(hole))}</p>` : '') + (an.deck === 36 ? `<p class="c-small">${tr.shortNote}</p>` : ''));
  if (pre) s += tossSec(h, plan);
  s += becomeSec();
  if (an.toCome <= 0) s += sec(tr.cOuts, `<p class="c-note">${tr.riverDone}</p>`, 'outs');
  else if (an.total === 0) s += sec(tr.cOuts, `<p class="c-note">${an.cat >= 4 ? tr.noOutsMade : tr.noOuts}</p>`, 'outs', tr.what.outs);
  else {
    let rows = an.groups.map(g => `<tr><td>${tr.catShort[g.cat]}${g.cat === 4 ? `<small>${g.ranks >= 2 ? tr.oesd : tr.gutshot}</small>` : g.cat === 1 ? `<small>${tr.overcards}</small>` : ''}</td><td class="n">${g.cards.length}</td><td class="cs">${cts(g.cards)}</td></tr>`).join('');
    if (an.groups.length > 1) rows += `<tr class="sum"><td>${tr.together}</td><td class="n">${an.total}</td><td></td></tr>`;
    for (const g of an.side) rows += `<tr class="side"><td>${tr.catShort[g.cat]}<small>${tr.sideLab}</small></td><td class="n">${g.cards.length}</td><td class="cs">${cts(g.cards)}</td></tr>`;
    s += sec(tr.cOuts, `<table class="outs">${rows}</table><p class="c-small">${an.side.length ? tr.sideNote + ' ' : ''}${tr.outsNote(an.unseen, an.deck)}</p>`, 'outs', tr.what.outs);
    const o = an.total, u = an.unseen, two = an.toCome === 2, c1 = ruleCalc(o, 1, an.deck), c2 = ruleCalc(o, 2, an.deck), e2 = hitProb(o, u, 2);
    let t = `<table class="odds"><tr><th></th><th>${tr.thRule}</th><th>${tr.thExact}</th></tr>`
      + `<tr><td>${two ? tr.nextTurn : tr.nextRiver}</td><td>${c1.lhs} = <b class="num">${rulePct(c1.v)}</b></td><td><b class="num">${pct(hitProb(o, u, 1))}</b><small>${formula(o, u, false)}</small></td></tr>`;
    if (two) t += `<tr><td>${tr.byRiver}</td><td>${c2.ok ? `${c2.lhs} = <b class="num">${rulePct(c2.v)}</b>` : `<small>${tr.mcTooMany}</small>`}</td><td><b class="num">${pct(e2)}</b><small>${formula(o, u, true)}</small></td></tr>`;
    s += sec(tr.cHit, t + '</table>' + `<p class="c-note c-fq">${tr.hitFreq(`<b>${fqAbout(hitProb(o, u, 1))}</b>`, two ? `<b>${fqAbout(e2)}</b>` : '')}${qm('freq')}</p>`
      + (two ? `<p class="c-small">${c2.cut ? tr.rule4Cut(f2, an.deck, o, c2.cut) + ' ' : ''}${tr.rule4Note(f2, f1)}</p>` : '') + mathLink(), 'rule24', tr.what.hit(f1));
  }
  const eq = pre ? plan.options[0].eq : eqNow(h, nOpp);
  return s + eqHTML(eq, nOpp, false, an) + poSec(an, eq) + tipSec(h, an, eq, nOpp);
}
function coachDraw(h, nOpp) {
  let s = sec(tr.cHand, `<p class="c-hand">${describe(evalCards(h.cards))}</p>`);
  if (drawAhead()) {
    const plan = drawPlan(h.cards), mine = G.phase === 'draw' && G.drawIdx === 0;
    const sel = (mine ? UI.discard.slice() : plan.discard.slice()).sort((a, b) => a - b), key = h.cards.join('.') + '|' + sel.join('.');
    if (!(key in ODDS)) ODDS[key] = drawOdds(h.cards, sel);
    const od = ODDS[key], db = sel.length === 1 ? drawBecome(h.cards, sel, od) : null, sums = new Map(); let rows = '';
    if (db) for (const r of db.rows) { const m = headMath(db, r, 52); if (m) sums.set(r.kind, m); }
    const two = (lhs, v) => `${nb(lhs)} ${nb('≈ ' + rulePct(v))}`;      // in two parts: in a narrow coach the sum may break before its result
    const head = c => { const m = sums.get(c); return !db ? '' : `<td class="mc-c">${!m ? '' : m.type === 'stay' ? two(`100 − ${m.n} × 2`, Math.max(0, 100 - m.n * 2)) : two(`${m.n} × 2`, m.n * 2)}</td>`; };
    if (db) rows += `<tr class="hd"><th></th><th>${tr.thExact}</th><th>${tr.mcLab}</th></tr>`;
    for (let c = 8; c >= 0; c--) if (od.byCat[c] > 0.00005) rows += `<tr><td>${tr.catShort[c]}</td><td>${pct(od.byCat[c], od.byCat[c] < 0.01 ? 2 : 1)}</td>${head(c)}</tr>`;
    rows += `<tr class="sum"><td>${tr.improve}</td><td>${pct(od.improve)}</td>${db ? `<td class="mc-c">${od.outs > 0 ? two(`${od.outs} × 2`, od.outs * 2) : ''}</td>` : ''}</tr>`;
    s += sec(tr.cPlan, `<p>${tr.planKinds[plan.kind]}</p>` + (plan.discard.length ? `<p class="c-note">${cts(plan.discard.map(k => h.cards[k]))} ${tr.swapMark}</p>` : ''));
    s += sec(tr.cDrawOdds(sel.length), `<table class="dist">${rows}</table>`
      + (sel.length === 1 && od.outs > 0 ? `<p class="c-note">${tr.drawRule(od.outs, num(od.outs * 2) + tr.pctSign, pct(od.outs / 47))}</p>` : '')
      + (sel.length > 1 ? `<p class="c-small">${tr.drawNoRule(sel.length)}</p>` : '')
      + (od.exact ? '' : `<p class="c-small">${tr.sampled}</p>`) + (sel.length ? mathLink() : ''));
  }
  const eq = eqNow(h, nOpp), ahead = drawAhead(), plan = ahead ? drawPlan(h.cards) : null, sel1 = !ahead ? [] : G.phase === 'draw' && G.drawIdx === 0 ? UI.discard : plan.discard;
  const od1 = sel1.length === 1 ? ODDS[h.cards.join('.') + '|' + sel1.slice().sort((a, b) => a - b).join('.')] : null;      // one new card: the outs are what you can reckon yourself
  return s + eqHTML(eq, nOpp, ahead, od1 && od1.outs > 0 ? { total: od1.outs, unseen: 47, toCome: 1, deck: 52 } : null) + poSec(null, eq) + tipSec(h, null, eq, nOpp);
}
function coachOver() {
  const r = G.result, h = G.players[0];
  const cn = sc => (catOf(sc) === 9 ? tr.cat[9] : tr.catShort[catOf(sc)]);
  let s = `<p class="c-res">${bannerText()}</p>`;
  if (r.showdown) {
    s += `<ol class="sd n${G.players[r.order[0]].cards.length}">` + r.order.map(i => {
      const p = G.players[i];
      return `<li class="${p.won > 0 ? 'w' : ''}"><span class="who">${nm(i)}</span><span>${cts(p.cards)}</span><span>${describe(p.score)}</span>${p.won > 0 ? `<span class="amt">+${eur(p.won)}</span>` : ''}${i > 0 ? `<button type="button" class="link rc-go" data-recap="${i}">${tr.rcBtn}</button>` : ''}</li>`;
    }).join('') + '</ol>';
    const top = G.players[r.order[0]];
    if (!h.folded && top !== h && h.score < top.score) s += `<p class="c-note">${(top.score >> 20) !== (h.score >> 20) ? tr.beats(cn(top.score), cn(h.score)) : tr.sameCat}</p>`;
    if (r.pots.length > 1) s += `<p class="c-small">${tr.sidePots}</p>`;
    if (recapOpps().length) s += `<p class="c-small rc-hint">${tr.rcHint}</p>`;
  } else {
    const w = recapOpps()[0];                                       // an opponent took the pot unseen: in the trainer you may look all the same
    s += `<p class="c-note">${tr.uncontested}${w ? ` ${tr.rcHintHid(nm(w))} <button type="button" class="link rc-go" data-recap="${w}">${tr.rcBtn}</button>` : ''}</p>`;
  }
  return sec(tr.cResult, s + `<p class="net">${tr.yourNet(seur(h.stack - h.start))}</p>`);
}
function renderCoach() {
  if (!G) return;
  const h = G.players[0], over = G.phase === 'over', nOpp = heroOpp(), V = rulesOf(G.variant);
  setHTML($('coachHead'), `<span class="c-kicker">${tr.coach}</span><span class="c-stage">${tr.stageName[stageKey()]}${!over && !h.folded && nOpp > 0 ? ' · ' + tr.oppN(nOpp) : ''}</span>`);
  let quiz = '', qv = '', body;
  if (over) body = (SET.coach === 'off' ? `<p class="c-off">${tr.coachOffMsg}</p>` : '') + coachOver();
  else if (SET.coach === 'off') body = `<p class="c-off">${tr.coachOffMsg}</p>`;
  else if (!heroIn()) body = `<p class="c-off">${tr.watchMsg}</p>`;
  else {
    if (SET.coach === 'quiz') { ensureQuiz(); quiz = quizHTML(QUIZ, 'q'); qv = QUIZ.key + '#' + QUIZ.ver + '#' + LANG; }
    if (quizOpen()) body = `<p class="c-off">${tr.qWaiting}</p>`;
    else body = !V.board ? coachDraw(h, nOpp) : G.board.length < 3 ? coachPre(h, nOpp) : coachPost(h, nOpp);
  }
  const qe = $('coachQuiz');
  if (qe.__v !== qv) { qe.innerHTML = quiz; qe.__v = qv; }
  setHTML($('coachBody'), body);
  setHTML($('coachStats'), STATS.total ? `<span>${tr.statLine(STATS.right, STATS.total, STATS.streak)}</span><button type="button" class="link" data-act="statreset">${tr.statReset}</button>` : '');
}

/* ---------- looking back: the hand of a player who stayed to the end ----------
   Only once the hand is over. A tap on such a player's cards (or the button beside "next hand") opens a sheet: what they held, how their chance to win
   stood at every stage, reckoned as beside your own cards (against random cards for everyone still in: nobody could know more), what they did and, for a
   computer player, which line of its reasoning decided (the engine writes that down with every move, see botAct). You are in the list too if you stayed.
   RECAP keeps the story of the hand on the table and the chances worked out so far; another hand, or the same one played another way, starts afresh. */
const RECAP = { key: '', who: -1, story: null, of: {}, eq: {}, job: 0 };
/* which reasons go with which move: a move can end up as another one than was meant (no raise allowed, nothing to call), and then the reason is left out */
const RC_OK = { check: ['free', 'strongCheck', 'okCheck', 'weakCheck'], call: ['limp', 'callRaise', 'odds', 'loose', 'cheap', 'solid'], bet: ['value', 'thin', 'cbet', 'semi', 'bluff', 'probe'],
  raise: ['open', 'openLight', 'steal', 're', 'reAll', 'value', 'thin', 'cbet', 'semi', 'bluff', 'probe', 'raiseValue', 'raiseDraw', 'raiseBluff'] };
function recapEnd() { return G && G.phase === 'over' ? G.players.filter(p => !p.folded && p.cards.length > 0).map(p => p.id) : []; }      // who stayed to the end, you included
function recapOpps() { return recapEnd().filter(i => i > 0); }
function recapCan() { return !!G && !UI.dealing && recapOpps().length > 0; }
/* What was worked out is kept for as long as the hand is the same: the same cards, the same money and the same course, entry for entry of the log.
   (Going back and playing on differently can end with the same cards, the same money and the same number of moves.) */
function recapSync() {
  const key = [G.handNo, G.tick, G.board.join('.'), G.players.map(p => [p.cards.join('.'), p.folded ? 'f' : '', p.invested, p.won].join(':')).join('/'), JSON.stringify(G.log)].join('|');
  if (RECAP.key !== key) { clearTimeout(RECAP.job); RECAP.key = key; RECAP.story = handStory(G); RECAP.of = {}; RECAP.eq = {}; }
}
function recapOf(i) { return RECAP.of[i] || (RECAP.of[i] = RECAP.story.of(i)); }
function recapEq(i, k) { const key = i + '|' + k; if (!(key in RECAP.eq)) RECAP.eq[key] = storyChance(G, RECAP.story, i, k); return RECAP.eq[key]; }
/* the hand player i held at stage k, as a score: -2 not in any more, -1 before the flop (nothing to compare yet) */
function recapScore(i, k) {
  const st = RECAP.story.stages[k], me = recapOf(i)[k], V = rulesOf(G.variant);
  return !me.in ? -2 : !V.board ? evalCards(me.cards) : st.board.length >= 3 ? handScore(G.variant, me.cards, st.board) : -1;
}
/* one cell of the table: the chance, a bar under it, and a dot for the best hand of the moment among the players of the table */
function recapCell(i, k) {
  if (!recapOf(i)[k].in) return '–';
  const c = RECAP.eq[i + '|' + k];
  if (c === undefined) return `<span class="rc-w" title="${tr.rcCalc}">…</span>`;
  if (!c) return '–';
  const best = Math.max(...RECAP.story.end.map(x => recapScore(x, k))), lead = RECAP.story.end.length > 1 && best >= 0 && recapScore(i, k) === best;
  return `<b>${pct(c.eq, 0)}</b>${lead ? `<i class="rc-dot" role="img" aria-label="${tr.rcAhead}" title="${tr.rcAhead}"></i>` : ''}<i class="rc-bar" aria-hidden="true"><i style="width:${Math.max(2, c.eq * 100).toFixed(1)}%"></i></i>`;
}
/* what the player held at stage k, in words: the starting hand and its rating; later the hand of the moment, and the outs with their rule of thumb */
function recapHand(i, k) {
  const st = RECAP.story.stages[k], me = recapOf(i)[k], V = rulesOf(G.variant), cs = me.cards;
  if (V.board && st.board.length < 3) {
    const si = startInfo(G.variant, cs), cls = tr.rcCls[si.cls];
    if (V.use === 'two') return { html: tr.rcStartO(cls), an: null, cls: si.cls };
    if (cs.length === 2) return { html: tr.rcStart(holeTag(cs[0], cs[1]), (cs[0] >> 2) === (cs[1] >> 2) ? tr.rcPair(tr.rankN[cs[0] >> 2]) : tagWords(cs[0], cs[1]), cls), an: null, cls: si.cls };
    const keep = preScore(cs).keep; return { html: tr.rcStartN(cs.length, cts([cs[keep[0]], cs[keep[1]]]), si.tag, cls), an: null, cls: si.cls };
  }
  let html = tr.rcNow(describe(V.board ? handScore(G.variant, cs, st.board) : evalCards(cs)));
  const an = V.board && st.board.length < 5 && (cs.length === 2 || V.use === 'two') ? analyzeOuts(G.variant, cs, st.board, me.dead) : null;      // before cards are thrown away the outs of three or four own cards would count twice
  if (an && an.total > 0) {
    const c = ruleCalc(an.total, an.toCome, an.deck), kinds = an.groups.map(g => tr.catShort[g.cat] + (an.groups.length > 1 ? ' ' + g.cards.length : '')).join(', ');
    html += ' ' + tr.rcOuts(an.total, kinds, c.ok ? nb(`${c.lhs} = ${rulePct(c.v)}`) : '', an.toCome === 2);
  }
  return { html, an, cls: st.key === 'd1' ? startInfo(G.variant, cs).cls : '' };      // cls: how the page rates the cards the hand began with (the first round of bets goes by that)
}
/* one thing the player did at a stage: [what, why]. The reason is there for the computer players only, and only where it fits the move that was made. */
function recapMove(i, m, k, an, cls) {
  if (m.k === 'blind') return [`${tr.say[m.kind]} ${eur(m.amt)}`, tr.rcWhy.blind];
  if (m.k === 'toss') return [tr.rcToss(m.n, cts(m.out)), i > 0 ? tr.rcWhy.toss(cts(G.players[i].cards)) : ''];
  if (m.k === 'draw') return [tr.rcSwap(m.n, cts(m.out), cts(m.got)), i > 0 ? tr.planKinds[drawPlan(recapOf(i)[k].cards).kind] : ''];
  const S = RECAP.story, st = S.stages[k], last = !rulesOf(G.variant).board ? st.key === 'd2' : st.board.length >= 5;
  const lab = (m.a === 'check' || m.a === 'fold' ? tr.rcAct[m.a] : tr.rcAct[m.a](eur(m.amt))) + (m.allin ? tr.lgAllin : '');
  const w = m.why; if (i === 0 || !w || !(RC_OK[m.a] || []).includes(w.k)) return [lab, ''];
  let key = w.k;
  if (key === 'reAll' && !m.allin) key = 're';
  /* the first round of bets: the words follow the rating of the starting hand that stands right above them (a player's own bar for raising or calling lies higher or lower by its style) */
  const first = { open: 'open', openLight: 'open', limp: 'limp', callRaise: 'call', re: 're', reAll: 'reAll' }[key];
  if (first) key = first + (cls === 'strong' ? 'Strong' : cls === 'play' || first === 're' || first === 'reAll' ? 'Play' : 'Weak');
  if ((key === 'bluff' || key === 'probe') && an && an.toCome > 0 && an.strong >= 8) key = 'semi';      // a bet without a made hand but with a real draw is a semi-bluff, whatever it was meant as
  if (key === 'thin' && last) key = 'thinEnd';                    // no card to come: nobody is left to charge for one
  const fewer = w.eq !== undefined && m.vs < st.in.length - 1 ? tr.rcWhy.fewer(m.vs) : '';      // judged against fewer opponents than the figure of the stage counts with
  if (key === 'odds' || key === 'loose') return [lab, tr.rcWhy[key](eur(m.owe), eur(m.pot + m.owe), pct(m.owe / (m.pot + m.owe), 0), nm(i)) + fewer];
  return [lab, tr.rcWhy[key] + fewer];
}
function recapHTML(i) {
  const S = RECAP.story, V = rulesOf(G.variant), p = G.players[i], r = G.result, sd = r.showdown, mine = recapOf(i);
  const who = S.end.filter(x => x > 0).concat(S.end.includes(0) ? [0] : []);      // the opponents first, you last
  const name = x => nm(x) + (x === 0 ? ` <small>(${tr.rcYou})</small>` : ''), net = p.won - p.invested;
  let s = '';
  if (who.length > 1) s += `<div class="rc-who" role="group" aria-label="${tr.rcWho}"><span class="rc-k">${tr.rcWho}</span>${who.map(x => `<button type="button" class="chipbtn${x === i ? ' on' : ''}" data-rc="${x}" aria-pressed="${x === i}">${name(x)}</button>`).join('')}</div>`;
  /* who, with what, and how it ended */
  s += `<section class="rc-top"><div class="rc-hand n${p.cards.length}">${p.cards.map(c => card(c, sd && p.best && !p.best.includes(c) ? 'dim' : '')).join('')}</div><div class="rc-sum">`
    + `<h3 class="rc-name">${name(i)}</h3><p class="rc-lead">${sd ? tr.rcEndWith(describe(p.score)) : tr.rcHid(nm(i), eur(p.won))}</p>`
    + `<p class="rc-net">${tr.rcNet(`<b class="${net > 0 ? 'up' : net < 0 ? 'down' : ''}">${seur(net)}</b>`)}</p>`
    + (i > 0 ? `<p class="c-small">${tr.rcStyle(tr.botType[p.style.type], tr.suLevels[p.lv !== undefined ? p.lv : G.level])}</p>` : '') + '</div></section>';
  if (!sd) s += `<p class="mx-short">${tr.rcHidNote}</p>`;
  /* the chances of everyone who stayed, stage by stage */
  const endCell = x => { const q = G.players[x], split = r.pots.some(pt => pt.winners.includes(x) && pt.winners.length > 1); return `<td class="rc-e${q.won > 0 ? ' w' : ''}">${tr.rcEnd[q.won > 0 ? (split ? 'split' : 'win') : 'lose']}</td>`; };
  s += `<section class="rc-odds"><h3 class="mx-h">${tr.rcOdds}</h3><div class="rc-scroll"><table class="rc-t"><thead><tr><td></td>${S.stages.map(st => `<th scope="col">${tr.rcCol[st.key]}</th>`).join('')}<th scope="col">${tr.rcCol.end}</th></tr></thead><tbody>`
    + who.map(x => `<tr${x === i ? ' class="here"' : ''}><th scope="row"><button type="button" class="link" data-rc="${x}" aria-pressed="${x === i}">${name(x)}</button></th>${S.stages.map((st, k) => `<td data-eq="${x}|${k}">${recapCell(x, k)}</td>`).join('')}${endCell(x)}</tr>`).join('')
    + `</tbody><tfoot><tr><th scope="row">${tr.rcIn}</th>${S.stages.map(st => `<td>${st.in.length}</td>`).join('')}<td>${S.end.length}</td></tr></tfoot></table></div>`
    + `<p class="c-small">${tr.rcOddsNote}${who.length > 1 ? ` <i class="rc-dot" aria-hidden="true"></i> ${tr.rcAhead}.` : ''}</p></section>`;
  /* this player's way through the hand */
  const step = (no, title, ans, inner) => `<li class="mx-s rc-s"><div class="mx-sh"><span class="mx-no">${no}</span><h3>${title}</h3>${ans ? `<b class="mx-a">${ans}</b>` : ''}</div>${inner}</li>`;
  let steps = '', no = 0, spent = 0;                                 // spent: what the player has put in so far; once that is everything, no decision is left
  mine.forEach((me, k) => {
    if (!me.in) return;
    const st = S.stages[k], c = recapEq(i, k), hand = recapHand(i, k), fair = c ? 1 / (c.nOpp + 1) : 0;
    let t = `<div class="rc-cards"><span class="rc-own" role="group" aria-label="${esc(tr.rcOwn(p.name))}">${me.cards.map(x => card(x, 'sm')).join('')}</span>`
      + (st.board.length ? `<span class="rc-brd" role="group" aria-label="${tr.rcBoard}">${st.board.map(x => card(x, 'sm' + (st.fresh.includes(x) ? ' fresh' : ''))).join('')}</span>` : '') + '</div>';
    t += `<p class="rc-h">${hand.html}</p>`;
    const sc = recapScore(i, k), top = S.end.length > 1 && sc >= 0 ? S.end.map(x => [recapScore(x, k), x]).sort((a, b) => b[0] - a[0])[0] : null;      // who of those who stayed held the best hand at that moment; named inside brackets, the hand drops its own: "Tom (High Card, Ass)"
    if (top) t += `<p class="rc-lead2"><i class="rc-dot${top[0] === sc ? '' : ' off'}" aria-hidden="true"></i>${top[0] === sc ? tr.rcLeadMe : tr.rcLeadOther(nm(top[1]), describe(top[0]).replace(/ \(([^()]*)\)$/, ', $1'))}</p>`;
    if (c) t += `<p class="rc-ch">${st.key === 'd1' ? tr.rcChanceNow(pct(c.eq, 0), c.nOpp) : tr.rcChance(pct(c.eq, 0), c.nOpp, pct(fair, 0))}</p><div class="meter" aria-hidden="true"><i style="width:${(c.eq * 100).toFixed(1)}%"></i><b style="left:${(fair * 100).toFixed(1)}%"></b></div>`;
    const moves = me.moves.map(m => recapMove(i, m, k, hand.an, hand.cls));
    t += moves.length ? `<ul class="rc-moves" aria-label="${tr.rcPlayed}">${moves.map(([lab, why]) => `<li><b>${lab}</b>${why ? `<span class="rc-y">${why}</span>` : ''}</li>`).join('')}</ul>` : `<p class="c-small">${spent >= p.start ? tr.rcNoMove : tr.rcNoMove2}</p>`;
    for (const m of me.moves) spent += m.k === 'blind' ? m.amt : m.k === 'act' ? m.put : 0;
    steps += step(++no, tr.rcStage[st.key], c ? pct(c.eq, 0) : '', t);
  });
  let fin;
  if (!sd) fin = `<p>${tr.rcHid(nm(i), eur(p.won))}</p>`;
  else {
    /* Whoever wins money with a hand that is not the best one has won a side pot: the best hand was all-in for less and did not play for it.
       Then the sentence says so, instead of calling the hand the best or as good as the best. */
    const split = r.pots.some(pt => pt.winners.includes(i) && pt.winners.length > 1), best = G.players[r.order[0]], side = p.score < best.score;
    fin = `<p>${p.won <= 0 ? tr.rcEndLose(nm(i), describe(p.score), nm(best.id), describe(best.score))
      : side ? (split ? tr.rcEndSideSplit : tr.rcEndSide)(nm(i), describe(p.score), nm(best.id), describe(best.score), eur(p.won))
      : (split ? tr.rcEndSplit : tr.rcEndWin)(nm(i), describe(p.score), eur(p.won))}</p>`
      + (V.board ? `<div class="rc-cards rc-five" role="group" aria-label="${tr.rcFive}"><span class="rc-k">${tr.rcFive}</span><span class="rc-brd">${p.best.slice().sort(byRankSuit).map(x => card(x, 'sm' + (p.cards.includes(x) ? ' mine' : ''))).join('')}</span></div>` : '');      // (in Five Card Draw the hand is the five cards)
  }
  steps += step(++no, sd ? tr.rcShow : tr.rcOver, `<span class="${net > 0 ? 'up' : net < 0 ? 'down' : ''}">${seur(net)}</span>`, fin);
  s += `<h3 class="mx-h">${tr.rcSteps(nm(i))}</h3><ol class="mx-steps rc-steps">${steps}</ol>`;
  s += i > 0 ? `<section class="mx-more"><h3>${tr.rcTipT}</h3><p class="rc-tip">${tr.rcTip[p.style.type](nm(i))}</p><p class="c-small">${tr.rcEst}</p></section>` : `<section class="mx-more"><p class="c-small">${tr.rcYours}</p></section>`;
  return s + `<section class="mx-more"><h3>${tr.rcGloss}</h3><div class="terms">${['equity', 'potodds', 'valuebet', 'bluff', 'semibluff', 'cbet', 'position'].map(k => `<button type="button" class="chipbtn" data-term="${k}">${tr.gloss.find(x => x.k === k).t}</button>`).join('')}</div></section>`;
}
function renderRecap() {
  RECAP.story.stages.forEach((st, k) => recapEq(RECAP.who, k));      // the story on show: its numbers at once. The other rows of the table follow in a moment
  $('recapBody').innerHTML = recapHTML(RECAP.who);
  recapFill();
}
/* the chances of the other rows, one at a time, so that the sheet is there at once */
function recapFill() {
  clearTimeout(RECAP.job);
  const S = RECAP.story, key = RECAP.key; let next = null;
  for (const x of S.end) { for (let k = 0; k < S.stages.length; k++) if (!((x + '|' + k) in RECAP.eq)) { next = [x, k]; break; } if (next) break; }
  if (!next) return;
  RECAP.job = setTimeout(() => {
    if (RECAP.key !== key || !$('dlgRecap').open) return;
    recapEq(next[0], next[1]);
    const td = $('recapBody').querySelector(`td[data-eq="${next[0]}|${next[1]}"]`); if (td) td.innerHTML = recapCell(next[0], next[1]);
    recapFill();
  }, 12);
}
/* i: whose cards were tapped. Without it (the button): the opponent with the best hand. */
function openRecap(i) {
  if (!recapCan()) return;
  const opps = recapOpps();
  if (!opps.includes(i)) i = (G.result.order || []).find(x => opps.includes(x)); if (i === undefined) i = opps[0];
  tipClose(); recapSync();
  RECAP.who = i; renderRecap();
  openDlg('dlgRecap'); $('recapBody').scrollTop = 0;
}

/* ---------- questions (quiz in the game, and drills) ---------- */
function groupsText(an) { return an.groups.map(g => `${tr.catShort[g.cat]} (${g.cards.length})`).join(' + '); }
function outsQ(an) {
  const sideN = an.side.reduce((s, g) => s + g.cards.length, 0);
  return { input: 'int', text: tr.qOuts, hint: tr.qOutsHint(an.groups.map(g => tr.catShort[g.cat]).join(', ')),
    ok: v => v === an.total || (sideN > 0 && v === an.total + sideN) || (an.strong > 0 && v === an.strong),
    sol: tr.qOutsSol(an.total, groupsText(an)) + ' ' + cts(an.groups.flatMap(g => g.cards))
      + (sideN ? tr.qOutsSide(an.total + sideN, an.side.map(g => `${tr.catShort[g.cat]} (${g.cards.length})`).join(' + ')) : '') };
}
function probQ(an) {
  const two = an.toCome >= 2, o = an.total, f = (two ? 2 : 1) * (an.deck === 36 ? 3 : 2), rule = ruleOfThumb(o, an.toCome, an.deck), c = ruleCalc(o, two ? 2 : 1, an.deck), ex = hitProb(o, an.unseen, an.toCome);
  const lo = Math.min(rule, c.v, ex * 100) - 3, hi = Math.max(rule, c.v, ex * 100) + 3;      // right: near the exact figure, near the rule of thumb, or near the plain rule without what is taken off for many outs
  return { input: 'pct', text: two ? tr.qProb2 : tr.qProb1, hint: two ? tr.qProbHint2(f, an.deck) : tr.qProbHint1(f), ok: v => v >= lo && v <= hi,
    sol: tr.qProbSol(`${c.lhs} = ${rulePct(c.v)}`, pct(ex), formula(o, an.unseen, two)) };
}
function handQ(score, v) {
  const c = catId(v, score);
  return { input: 'choice', text: tr.qHand, hint: tr.qHandHint, choices: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(x => [x, tr.catShort[x]]), ok: x => +x === c, sol: describe(score, v) + '.' };
}
function startQ(si) {
  return { input: 'choice', text: tr.qStart, hint: tr.qStartHint, choices: ['strong', 'play', 'weak'].map(x => [x, tr.cls[x]]), ok: v => v === si.cls,
    sol: tr.clsLong[si.cls] + '.' + (si.tag && si.raw === si.score ? ' ' + tr.chenNote(si.score) : '') };   // the Chen score as it stands only with two cards
}
function quizKey() { const h = G.players[0]; return rulesOf(G.variant).board ? [G.handNo, G.street, h.cards.length].join('|') : G.handNo + '|' + h.cards.join('.'); }
/* Is a question waiting for an answer? Then nothing on the page may give the answer away. */
function quizOpen() {
  if (SET.coach !== 'quiz' || !G || G.phase === 'over' || !heroIn()) return false;
  return !(QUIZ && QUIZ.key === quizKey() && QUIZ.done);
}
function ensureQuiz() {
  const key = quizKey(); if (QUIZ && QUIZ.key === key) return;
  if (QDONE[key]) { QUIZ = QDONE[key]; return; }                    // answered before, then stepped back: no need to ask again
  const h = G.players[0], name = esc(h.name), V = rulesOf(G.variant); let items, hello;
  if (!V.board) { items = [handQ(evalCards(h.cards), G.variant)]; hello = tr.qHelloHand(name); }
  else if (G.board.length < 3) { items = [startQ(startInfo(G.variant, h.cards))]; hello = tr.qHelloStart(name); }
  else {
    const an = tossPending() ? null : analyzeOuts(G.variant, h.cards, G.board, h.gone);
    if (an && an.total > 0 && an.toCome > 0) { items = [outsQ(an), probQ(an)]; hello = tr.qHelloProb(name); }
    else { items = [handQ(handScore(G.variant, h.cards, G.board), G.variant)]; hello = tr.qHelloHand(name); }
  }
  QUIZ = { key, items, hello, done: false, hint: false, ver: 0 };
}
function quizHTML(Q, idp) {
  let s = `<div class="quiz${Q.done ? ' done' : ''}">` + (Q.hello ? `<p class="q-hello">${Q.hello}</p>` : '');
  Q.items.forEach((q, k) => {
    s += `<div class="q-item${!Q.done ? '' : q.res === true ? ' ok' : q.res === false ? ' no' : ''}">`;
    if (q.input === 'choice') {
      s += `<p class="q-text">${q.text}</p><div class="choices" role="group">` + q.choices.map(([v, lab]) => `<button type="button" class="chipbtn${String(q.val) === String(v) ? ' on' : ''}" data-q="${k}" data-v="${v}"${Q.done ? ' disabled' : ''}>${lab}</button>`).join('') + '</div>';
    } else {
      s += `<label class="q-text" for="${idp}${k}">${q.text}</label><span class="q-in"><input id="${idp}${k}" data-q="${k}" type="text" inputmode="decimal" autocomplete="off" value="${esc(q.val == null ? '' : q.val)}"${Q.done ? ' disabled' : ''}>${q.input === 'pct' ? '<span>%</span>' : ''}</span>`;
    }
    if (Q.done) s += `<p class="q-sol"><b>${q.res === true ? tr.qRight : q.res === false ? tr.qWrong : tr.qSolved}</b> ${q.sol}</p>`;
    else if (Q.hint) s += `<p class="q-hint">${q.hint}</p>`;
    s += '</div>';
  });
  if (!Q.done) s += `<div class="q-actions"><button type="button" class="btn primary" data-act="qcheck">${tr.qCheck}</button><button type="button" class="btn" data-act="qhint">${tr.qHintBtn}</button><button type="button" class="btn ghost" data-act="qshow">${tr.qShow}</button></div>`;
  return s + '</div>';
}
function grade(Q, scored) {
  if (!Q || Q.done) return;
  for (const q of Q.items) {
    if (!scored) { q.res = null; continue; }
    const raw = q.val == null ? '' : String(q.val).trim();
    const v = q.input === 'choice' ? raw : parseFloat(raw.replace(',', '.'));
    q.res = raw !== '' && !(q.input !== 'choice' && isNaN(v)) && !!q.ok(v);
    STATS.total++;
    if (q.res) { STATS.right++; STATS.streak++; if (STATS.streak > STATS.best) STATS.best = STATS.streak; } else STATS.streak = 0;
  }
  Q.done = true; Q.ver++; if (Q.key) QDONE[Q.key] = Q; save();
}
function wireQuiz(root, getQ, redraw) {
  root.addEventListener('input', e => { const Q = getQ(), k = e.target.dataset.q; if (Q && !Q.done && k !== undefined && e.target.tagName === 'INPUT') Q.items[k].val = e.target.value; });
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.dataset.q !== undefined) { e.preventDefault(); grade(getQ(), true); redraw(); } });
  root.addEventListener('click', e => {
    const Q = getQ(); if (!Q) return;
    const c = e.target.closest('[data-q][data-v]');
    if (c) { if (!Q.done) { Q.items[c.dataset.q].val = c.dataset.v; Q.ver++; redraw(); } return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'qcheck') { grade(Q, true); redraw(); }
    else if (b.dataset.act === 'qshow') { grade(Q, false); redraw(); }
    else if (b.dataset.act === 'qhint') { Q.hint = !Q.hint; Q.ver++; redraw(); }
  });
}
function sceneRow(lab, cs, mark) { return cs.length ? `<div><span class="lab">${lab}</span><div class="cards">${cs.map(c => card(c, mark ? mark(c) : '')).join('')}</div></div>` : ''; }
function sceneHTML(hole, board, best) {
  const m = best ? c => (best.includes(c) ? 'win' : 'dim') : null;
  return `<div class="scene mini">${sceneRow(tr.drYour, hole, m)}${sceneRow(tr.drBoard, board, m)}</div>`;
}
function newDrill() {                                               // drills follow the rules of Texas Hold'em, whatever is being played
  let type = UI.drillType; if (type === 'all') type = ['outs', 'outs', 'name', 'wins', 'pot', 'order'][(Math.random() * 6) | 0];
  const D = { type, scene: '', sceneDone: '', items: [], hello: '', done: false, hint: false, ver: 0 }, HE = 'holdem';
  if (type === 'outs') {
    const nb = Math.random() < 0.6 ? 3 : 4;
    const sc = genOutsScenario(DRAW_KINDS[(Math.random() * DRAW_KINDS.length) | 0], nb) || genOutsScenario('flush', nb);
    D.scene = sceneHTML(sc.hole, sc.board) + `<p class="c-note">${nb === 3 ? tr.drFlopNote : tr.drTurnNote}</p>`;
    D.items = [outsQ(sc.an), probQ(sc.an)];
  } else if (type === 'name') {
    const sc = genHandName(), q = handQ(sc.score, HE);
    q.text = tr.drNameQ; q.sol = tr.drNameSol(describe(sc.score, HE));
    D.scene = sceneHTML(sc.hole, sc.board); D.sceneDone = sceneHTML(sc.hole, sc.board, sc.best); D.items = [q];
  } else if (type === 'wins') {
    const sc = genWhoWins();
    D.scene = `<div class="scene mini">${sceneRow(tr.drA, sc.a)}${sceneRow(tr.drB, sc.b)}${sceneRow(tr.drBoard, sc.board)}</div>`;
    D.items = [{ input: 'choice', text: tr.drWinsQ, hint: tr.qHandHint, choices: [['a', 'A'], ['b', 'B'], ['split', tr.drSplit]], ok: v => v === sc.winner,
      sol: `A: ${describe(sc.fa.score, HE)}. B: ${describe(sc.fb.score, HE)}. ${sc.winner === 'a' ? tr.drWinA : sc.winner === 'b' ? tr.drWinB : tr.drWinS}` }];
  } else if (type === 'pot') {
    const sc = genPotOdds(BLINDS[SET.blind][0]), g = tr.gloss.find(x => x.k === 'potodds');
    D.scene = sceneHTML(sc.hole, sc.board) + `<p class="c-note">${tr.drTurnNote}</p>`;
    D.items = [{ input: 'choice', text: tr.drPotQ(eur(sc.pot), eur(sc.bet)), hint: g.d, choices: [['call', tr.say.call], ['fold', tr.say.fold]], ok: v => (v === 'call') === sc.call,
      sol: tr.drPotSol(sc.an.total, `${sc.an.total} × 2 = ${rulePct(sc.an.total * 2)}`, pct(sc.have), eur(sc.bet), eur(sc.pot + 2 * sc.bet), pct(sc.need), num((sc.pot + sc.bet) / sc.bet, (sc.pot + sc.bet) % sc.bet ? 1 : 0), sc.call) }];
  } else {
    const a = (Math.random() * 9) | 0; let b = (Math.random() * 8) | 0; if (b >= a) b++;
    D.items = [{ input: 'choice', text: tr.drOrderQ, hint: tr.hdIntro, choices: [[a, tr.cat[a]], [b, tr.cat[b]]], ok: v => +v === Math.max(a, b), sol: tr.beats(tr.cat[Math.max(a, b)], tr.cat[Math.min(a, b)]) }];
  }
  DRILL = D; renderDrill();
}
function renderDrill() {
  const D = DRILL; if (!D) return;
  $('drillBody').innerHTML = `<p class="c-note">${tr.drIntro}</p><div class="seg wrap" role="group">`
    + ['all', 'outs', 'name', 'wins', 'pot', 'order'].map(t => `<button type="button" data-dtype="${t}" aria-pressed="${UI.drillType === t}">${tr.drTypes[t]}</button>`).join('') + '</div>'
    + (D.done && D.sceneDone ? D.sceneDone : D.scene) + quizHTML(D, 'd')
    + (D.done ? `<div class="q-actions"><button type="button" class="btn primary" data-act="dnext">${tr.drNext}</button></div>` : '')
    + `<p class="score">${tr.drScore(STATS.right, STATS.total, STATS.streak, STATS.best)}</p>`;
  const nx = $('drillBody').querySelector('[data-act="dnext"]'); if (nx) nx.focus();
}

/* ---------- dialogs ---------- */
function openDlg(id) {
  const d = $(id); if (d.open) return;
  dealEnd();
  setPaused(true);
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
function closeDlg(id) { const d = $(id); if (!d.open) return; if (d.close) d.close(); else { d.removeAttribute('open'); if (!anyDlgOpen() && !UI.hold) setPaused(false); } }
const TERMS = {
  pre: ['blinds', 'button', 'position', 'call', 'raise', 'fold', 'limp'], flop: ['flop', 'outs', 'rule24', 'potodds', 'check', 'bet', 'flushdraw', 'oesd'],
  turn: ['turn', 'outs', 'rule24', 'exact', 'potodds', 'allin'], river: ['river', 'showdown', 'kicker', 'bluff', 'nuts'], over: ['showdown', 'kicker', 'split', 'sidepot', 'button'],
  toss: ['toss', 'flop', 'outs', 'potodds'], d1: ['blinds', 'draw', 'call', 'raise', 'fold'], draw: ['draw', 'standpat', 'outs'], d2: ['showdown', 'bluff', 'kicker']
};
const VTERM = { limit: 'fixedlimit', short: 'shortdeck', pineapple: 'toss', irish: 'toss', omaha: 'limit', omaha5: 'limit' };
function explainHTML() {
  const h = G.players[0], k = peek(), st = stageKey(), pot = potTotal(G), V = rulesOf(G.variant);
  const blk = (t, inner) => `<section class="ex"><h3>${t}</h3>${inner}</section>`;
  let s = blk(tr.exWhere, `<p><b>${tr.vname[G.variant]} · ${tr.stageName[st]}.</b> ${tr.stageText[st]}</p>`);
  const who = turnSeat();
  s += blk(tr.exWho, `<p><b>${who === 0 ? tr.exTurnYou : who > 0 ? tr.exTurnOther(nm(who)) : tr.exTurnNone}</b> ${tr.exOrder}</p>`);
  if (G.phase !== 'over') {
    let m = tr.exPot(eur(pot)) + ' ' + (G.phase === 'betting' && G.currentBet > 0 ? tr.exCur(eur(G.currentBet), eur(h.bet)) : tr.exCurNone);
    if (k === 'hero' && G.phase === 'betting') { const L = legal(G, 0); if (L.toCall > 0) m += ' ' + tr.exToCall(eur(L.toCall)); }
    s += blk(tr.exMoney, `<p>${m}</p>`);
  }
  if (k === 'hero' && G.phase === 'betting') {
    const L = legal(G, 0), fixed = G.limit === 'fixed' ? tr.fixedNote(eur(G.bb * (G.street >= 2 ? 2 : 1))) : ''; let o = '<dl class="opts">';
    if (L.toCall > 0) o += `<dt>${tr.say.fold}</dt><dd>${tr.exOptFold}</dd><dt>${tr.btnCall(eur(L.toCall))}</dt><dd>${tr.exOptCall(eur(L.toCall))}</dd>`;
    else o += `<dt>${tr.say.check}</dt><dd>${tr.exOptCheck}</dd>`;
    if (L.canRaise) o += G.currentBet === 0 ? `<dt>${tr.say.bet}</dt><dd>${fixed || tr.exOptBet(eur(L.minTo), eur(L.maxTo))}</dd>` : `<dt>${tr.say.raise}</dt><dd>${fixed || tr.exOptRaise(eur(L.minTo), eur(L.maxTo))}</dd>`;
    else if (L.capped) o += `<dt>${tr.say.raise}</dt><dd>${tr.cappedNote}</dd>`;
    s += blk(tr.exOptions, o + '</dl>');
  } else if (k === 'hero') s += blk(tr.exOptions, `<p>${G.phase === 'toss' ? tr.exOptToss(V.toss) : tr.exOptDraw}</p>`);
  else if (G.phase !== 'over' && !h.folded) s += blk(tr.exOptions, `<p>${tr.exOptLater}</p>`);
  let hd;
  if (!heroIn()) hd = tr.exHandOut;
  else if (quizOpen()) hd = tr.exHandHidden;
  else if (V.board && G.board.length < 3) hd = tr.exHandPre(cts(h.cards), tr.clsLong[startInfo(G.variant, h.cards).cls]);
  else {
    hd = tr.exHandLine(cts(h.cards), describe(handScore(G.variant, h.cards, G.board)));
    if (V.board && G.phase !== 'over' && (h.cards.length === 2 || V.use === 'two')) {
      const an = analyzeOuts(G.variant, h.cards, G.board, h.gone);
      if (an.total > 0 && an.toCome > 0) {
        const c = ruleCalc(an.total, an.toCome, an.deck);
        hd += ' ' + tr.exOutsLine(an.total, `${c.lhs} = ${rulePct(c.v)}`, pct(hitProb(an.total, an.unseen, an.toCome)), an.toCome === 2);
      }
    }
  }
  s += blk(tr.exHand, `<p>${hd}</p>` + (mathModel() ? mathLink() : ''));
  s += blk(tr.exSeats, `<p>${tr.exSeatsLine(nm(G.button), nm(G.sbPos), eur(G.sb), nm(G.bbPos), eur(G.bb))} ${tr.posLine(tr.posName[posKey(G, 0)], tr.posHint[posClass(G, 0)])}</p>`);
  s += blk(tr.exStyles, `<ul class="styles">${G.players.slice(1).map(p => `<li><b>${esc(p.name)}</b> ${tr.botType[p.style.type]}.${SET.banter ? ` <i>${tr.botTalk[p.style.voice]}</i>` : ''}</li>`).join('')}</ul><p class="c-small">${tr.suLevel}: ${tr.suLevels[SET.level]}.</p>`);
  const terms = (TERMS[st] || []).slice(); if (VTERM[G.variant] && !terms.includes(VTERM[G.variant])) terms.unshift(VTERM[G.variant]);
  s += blk(tr.exTerms, `<div class="terms">${terms.map(kk => `<button type="button" class="chipbtn" data-term="${kk}">${tr.gloss.find(x => x.k === kk).t}</button>`).join('')}<button type="button" class="chipbtn" data-ref="rules">${tr.refTabs.rules}: ${tr.vname[G.variant]}</button></div>`);
  return s;
}
function openExplain() { if (!G) return; $('explainBody').innerHTML = explainHTML(); $('askOut').hidden = true; $('askNote').textContent = ''; openDlg('dlgExplain'); }

/* ---------- looking things up: rules, ranking, hands and odds, glossary ---------- */
const HAND_EX = ['As Jd 9h 6c 3s', 'Ts Th Ad 8c 3s', 'Js Jd 4h 4c As', '8s 8h 8d Kc 3s', '9c 8d 7s 6h 5c', 'Ad Jd 8d 6d 2d', 'Ks Kh Kd 4c 4s', 'Qs Qh Qd Qc 7s', '9h 8h 7h 6h 5h', 'As Ks Qs Js Ts'];
const HAND_EXS = ['As Jd 9h 8c 6s', 'Ts Th Ad 8c 6s', 'Js Jd 7h 7c As', '8s 8h 8d Kc 6s', 'Tc 9d 8s 7h 6c', 'Ad Jd 9d 8d 6d', 'Ks Kh Kd 7c 7s', 'Qs Qh Qd Qc 7s', 'Th 9h 8h 7h 6h', 'As Ks Qs Js Ts'];   // short deck: nothing below a six
const HAND_KEY = [1, 2, 4, 3, 5, 5, 5, 4, 5, 5];
function openRef(tab, arg, game) {                                  // game: show this game's rules and ranking. Otherwise the game being played; while the dialog is open, the game chosen in it stays
  UI.refTab = REF_TABS.includes(tab) ? tab : SET.refTab;
  UI.refGame = game || ($('dlgRef').open ? UI.refGame : G ? G.variant : 'holdem'); UI.glossTerm = arg || ''; UI.catOpen = '';
  renderRef(); openDlg('dlgRef');
  const hit = UI.glossTerm && $('g-' + UI.glossTerm); if (hit) hit.scrollIntoView({ block: 'center' });
}
function openHands() { openRef('rank'); }
function openGloss(term) { openRef('gloss', term); }
function renderRef(keep) {
  const tabs = $('refTabs'), b = $('refBody'), y = b.scrollTop, cur = UI.refTab;
  tabs.innerHTML = REF_TABS.map(t => `<button type="button" role="tab" id="tab-${t}" data-tab="${t}" aria-selected="${t === cur}" aria-controls="refBody" tabindex="${t === cur ? 0 : -1}">${tr.refTabs[t]}</button>`).join('');
  b.setAttribute('role', 'tabpanel'); b.setAttribute('aria-labelledby', 'tab-' + cur);
  b.className = 'dlg-body ref-' + cur;
  b.innerHTML = cur === 'rules' ? rulesHTML() : cur === 'rank' ? rankHTML() : cur === 'combos' ? combosHTML() : glossHTML();
  b.scrollTop = keep ? y : 0;
}
function gameSelect(label) {
  return `<div class="f inline"><label for="refGame">${label}</label><select id="refGame">`
    + VARIANT_KEYS.map(v => `<option value="${v}"${v === UI.refGame ? ' selected' : ''}>${tr.vname[v]}${G && v === G.variant ? ' · ' + tr.rulesNow : ''}</option>`).join('') + '</select></div>';
}
function rulesHTML() {
  const v = UI.refGame, R = tr.rulesV[v], base = R.like ? tr.rulesV[R.like] : R, lead = x => x.replace(/^([^:.]{2,12}): /, '<b>$1:</b> ');
  const steps = R.five ? base.s.map(x => x.replace(/4 (verdeckte|cards face down)/, '5 $1')) : base.s;
  let s = gameSelect(tr.rulesPick) + `<p class="lead">${tr.vdesc[v]}</p>`
    + `<section class="rsec"><h3>${tr.rulesHand}</h3><ol class="rsteps">${steps.map(x => `<li>${lead(x)}</li>`).join('')}</ol></section>`
    + `<section class="rsec"><h3>${tr.rulesSpecial}</h3><ul class="notes">${R.n.map(x => `<li>${x}</li>`).join('')}</ul></section>`;
  for (const part of tr.rules) s += `<section class="rsec"><h3>${part.h}</h3>${part.p ? part.p.map(x => `<p>${x}</p>`).join('') : `<ul class="notes">${part.l.map(x => `<li>${lead(x)}</li>`).join('')}</ul>`}</section>`;
  return s;
}
function curCat() {                                                 // the kind of hand you hold right now; -1 when that must not be given away
  if (!G || SET.coach === 'off' || quizOpen() || G.phase === 'over' || !heroIn()) return -1;
  const h = G.players[0], V = rulesOf(G.variant);
  if (V.board && G.board.length < 3) return -1;
  return catOf(handScore(G.variant, h.cards, G.board), G.variant);
}
function rankHTML() {
  const v = UI.refGame, V = rulesOf(v), short = V.deck === 36, five = !V.board;
  const arr = five ? HAND_N5 : short ? HAND_N7S : HAND_N7, tot = arr.reduce((a, b) => a + b, 0), ex = short ? HAND_EXS : HAND_EX;
  const order = short ? [9, 8, 7, 5, 6, 4, 3, 2, 1, 0] : [9, 8, 7, 6, 5, 4, 3, 2, 1, 0], cur = G && v === G.variant ? curCat() : -1;
  let s = gameSelect(tr.suVariant) + `<p class="c-note">${tr.hdIntro}</p><ol class="hands">`;
  order.forEach((c, k) => {
    s += `<li class="${c === cur ? 'cur' : ''}"><span class="hn">${k + 1}</span><div class="hx">${parseCards(ex[c]).map((x, i) => card(x, 'sm' + (i < HAND_KEY[c] ? '' : ' dim'))).join('')}</div>`
      + `<div class="ht"><b>${tr.cat[c]}</b>${tr.catAlt[c] ? ` <small>${tr.catAlt[c]}</small>` : ''}<p>${tr.hdDesc[c]}</p></div><span class="hf">${fpct(arr[c] / tot)}</span>${c === cur ? `<span class="now">${tr.hdNow}</span>` : ''}</li>`;
  });
  const notes = short ? [tr.hdShortAce].concat(tr.hdNotes.slice(1)) : tr.hdNotes;
  return s + `</ol><p class="c-small">${five ? tr.hdFreq5 : short ? tr.hdFreq7s : tr.hdFreq7} ${tr.hdFreqNote}</p><ul class="notes">${notes.map(n => `<li>${n}</li>`).join('')}</ul>`;
}
function comboRows() {
  let rows = COMBOS.map(c => ({ id: c[0], kind: c[1], str: c[2], outs: c[3], ends: c[4], hole: c[5], board: c[6], mask: c[7], p: c[8], name: tr.cb[c[0]].n }));
  if (SET.catKind !== 'all') rows = rows.filter(r => r.kind === SET.catKind);
  const k = SET.catSort, d = SET.catDir, byName = (a, b) => a.name.localeCompare(b.name, tr.locale);
  const val = r => (k === 'str' ? r.str : k === 'outs' ? (r.outs || null) : r.p[+k[1]]);
  rows.sort((a, b) => {
    if (k === 'name') return d * byName(a, b);
    const x = val(a), y = val(b);
    if (x == null || y == null) return x == null && y == null ? byName(a, b) : x == null ? 1 : -1;   // what does not exist at that point goes last
    return d * (y - x) || byName(a, b);
  });
  return rows;
}
function pips(n) { let s = `<span class="pips" role="img" aria-label="${tr.cbStr(n)}">`; for (let i = 1; i <= 5; i++) s += `<i${i <= n ? ' class="on"' : ''}></i>`; return s + '</span>'; }
const SUITED_IDS = ['flush', 'sflush', 'royal', 'flushdraw', 'backdoor', 'combo', 'suited', 'suitedconn'];   // examples that live in one suit
function comboDetail(r) {
  const T = tr.cb[r.id], on = new Set(); let hole = parseCards(r.hole), board = r.board ? parseCards(r.board) : [], suits = '';
  if (SUITED_IDS.includes(r.id)) {                                  // any suit will do: swap the example's suit for the one chosen
    const cnt = [0, 0, 0, 0]; hole.concat(board).forEach((c, i) => { if (r.mask[i] === '1') cnt[c & 3]++; });
    const from = cnt.indexOf(Math.max(...cnt)), to = UI.catSuit == null ? from : UI.catSuit;
    const sw = c => ((c & 3) === from ? (c & ~3) | to : (c & 3) === to ? (c & ~3) | from : c);
    hole = hole.map(sw); board = board.map(sw);
    suits = `<div class="suits" role="group" aria-label="${tr.cbSuitPick}">` + [0, 1, 2, 3].map(x => `<button type="button" data-suit="${x}" class="${x === 1 || x === 2 ? 'red' : ''}" aria-pressed="${x === to}" aria-label="${tr.suit[x]}" title="${tr.suit[x]}"><svg aria-hidden="true"><use href="#su${x}"/></svg></button>`).join('') + `<span>${tr.cbSuitNote}</span></div>`;
  }
  hole.concat(board).forEach((c, i) => { if (r.mask[i] === '1') on.add(c); });
  const m = c => (on.has(c) ? '' : 'dim');
  let s = `<div class="cat-detail"><div class="cat-ex"><div class="scene mini">${sceneRow(tr.drYour, hole, m)}${sceneRow(tr.drBoard, board, m)}</div>${suits}</div><div class="cat-text">`
    + `<p><b>${tr.cbWhat}</b> ${T.w}</p><p><b>${tr.cbWorth}</b> ${T.r}</p><p class="strline">${pips(r.str)}<span>${tr.cbStr(r.str)}</span>${r.ends ? `<span class="ends">${tr.cbEnds[r.ends]}</span>` : ''}</p>`;
  if (r.outs > 0) {
    const o = r.outs;
    const c1 = ruleCalc(o, 1, 52), c2 = ruleCalc(o, 2, 52);
    s += `<p><b>${tr.cbHit}</b> ${tr.cbHitLine(o, `${c1.lhs} = ${rulePct(c1.v)}`, pct(hitProb(o, 47, 1)), `${c2.lhs} = ${rulePct(c2.v)}`, pct(hitProb(o, 47, 2)))}</p>`;
  }
  s += `<dl class="often"><dt>${tr.cbOften}</dt>` + r.p.map((x, i) => `<dd><span>${tr.cbCols['p' + i]} <small>${tr.cbColTip['p' + i]}</small></span>${x == null ? `<i>${tr.cbNever}</i>` : `<b>${fpct(x)}${x < 0.02 ? `<small>${tr.cbOneIn(num(Math.round(1 / x)))}</small>` : ''}</b>`}</dd>`).join('') + '</dl>';
  return s + '</div></div>';
}
function combosHTML() {
  const rows = comboRows(), k = SET.catSort, d = SET.catDir;
  const th = (col, cls) => {
    const on = col === k, sort = !on ? 'none' : (col === 'name') === (d === 1) ? 'ascending' : 'descending', tip = tr.cbColTip[col];
    return `<th scope="col" class="${cls}${on ? ' on' : ''}" aria-sort="${sort}"><button type="button" data-sort="${col}"${tip ? ` title="${tip}"` : ''}>${tr.cbCols[col]}<i class="arr" aria-hidden="true"></i></button></th>`;
  };
  let s = `<p class="c-note">${tr.cbIntro}</p><div class="cat-tools"><div class="seg wrap" role="group" aria-label="${tr.cbShow}">`
    + ['all', 'made', 'draw', 'start'].map(x => `<button type="button" data-kind="${x}" aria-pressed="${SET.catKind === x}">${tr.cbKinds[x]}</button>`).join('') + '</div>'
    + `<div class="f inline"><label for="catSort">${tr.cbSort}</label><select id="catSort">`
    + CAT_COLS.map(c => `<option value="${c}"${c === k ? ' selected' : ''}>${c === 'name' ? tr.cbAZ : tr.cbCols[c] + (tr.cbColTip[c] ? ' · ' + tr.cbColTip[c] : '')}</option>`).join('') + '</select></div></div>'
    + `<div class="cat-wrap"><table class="cat"><thead><tr>${th('name', 'c-name')}${th('str', 'c-str')}${th('p0', 'n')}${th('p1', 'n')}${th('p2', 'n')}${th('p3', 'n')}${th('outs', 'n')}</tr></thead><tbody>`;
  for (const r of rows) {
    const open = UI.catOpen === r.id, cell = (x, col) => `<td class="n${x == null ? ' none' : ''}${col === k ? ' on' : ''}" data-l="${tr.cbCols[col]}">${x == null ? '–' : col === 'outs' ? x : fpct(x)}</td>`;
    s += `<tr class="row${open ? ' open' : ''}"><th scope="row" class="c-name"><button type="button" class="cat-name" data-row="${r.id}" aria-expanded="${open}"><span class="kind k-${r.kind}">${tr.cbKind[r.kind]}</span><span>${r.name}</span></button></th>`
      + `<td class="c-str${k === 'str' ? ' on' : ''}">${pips(r.str)}</td>${cell(r.p[0], 'p0')}${cell(r.p[1], 'p1')}${cell(r.p[2], 'p2')}${cell(r.p[3], 'p3')}${cell(r.outs || null, 'outs')}</tr>`;
    if (open) s += `<tr class="detail"><td colspan="7">${comboDetail(r)}</td></tr>`;
  }
  return s + `</tbody></table></div><p class="c-small">${tr.cbFoot}</p>`;
}
function glossList(q) {
  const term = UI.glossTerm, list = tr.gloss.filter(g => !q || g.t.toLowerCase().includes(q) || g.d.toLowerCase().includes(q));
  return list.length ? list.map(g => `<div id="g-${g.k}"${g.k === term ? ' class="hit"' : ''}><dt>${g.t}</dt><dd>${g.d}</dd></div>`).join('') : `<div><dd>${tr.noHits}</dd></div>`;
}
function glossHTML() { return `<input type="search" id="glossSearch" class="gsearch" placeholder="${tr.tSearch}" aria-label="${tr.tSearch}" autocomplete="off"><dl class="gl" id="glossBody">${glossList('')}</dl>`; }

/* ---------- the joker: stepping in when you are stuck ---------- */
const JK_ICON = { coach: 'bulb', peek: 'eye', next: 'cards', back: 'back', replay: 'replay' };
function jokerState() {
  const V = rulesOf(G.variant), live = G.phase !== 'over' && G.phase !== 'idle';
  return {
    coach: peek() === 'hero',
    peek: live && !SET.open && UI.peekHand !== G.handNo && G.players.some((p, i) => i > 0 && !p.folded && !p.show && p.cards.length > 0),
    next: live && V.board && G.board.length < 5,
    back: canBack(), replay: canReplay()
  };
}
function nextKey() { return G.handNo + '|' + G.board.length; }
function upcomingHTML() {                                           // the board cards still to come lie on top of the deck, last one first
  const n = 5 - G.board.length, cs = G.deck.slice(-n).reverse(), parts = [];
  let k = 0;
  if (G.board.length === 0) { parts.push([tr.boardLab[0], cs.slice(0, 3)]); k = 3; }
  if (G.board.length <= 3) parts.push([tr.boardLab[1], cs.slice(k, k + 1)]), k++;
  parts.push([tr.boardLab[2], cs.slice(k, k + 1)]);
  return `<div class="jk-next"><p class="c-note">${tr.jkNextIs}</p><div class="scene mini">${parts.map(p => sceneRow(p[0], p[1])).join('')}</div></div>`;
}
function renderJoker() {
  const st = jokerState(); let s = `<p class="c-note">${tr.jkIntro}</p><div class="jk">`;
  for (const k of ['back', 'replay', 'coach', 'peek', 'next']) {
    const on = st[k], shown = k === 'next' && UI.jokerNext === nextKey() && on;
    s += `<button type="button" class="jk-opt" data-jk="${k}"${on && !shown ? '' : ' disabled'}>${ic(JK_ICON[k])}<span><b>${tr.jk[k][0]}</b><small>${on ? tr.jk[k][1] : tr.jkOff[k]}</small></span></button>`;
    if (shown) s += upcomingHTML();
  }
  $('jokerBody').innerHTML = s + '</div>';
}
function openJoker() { if (!G) return; renderJoker(); openDlg('dlgJoker'); }
function useJoker(k) {
  if (!jokerState()[k]) return;
  UI.cheatSay = k === 'back' || k === 'replay' ? 'undo' : 'cheat';   // the table has something to say about that, once the dialog is closed
  if (k === 'next') { UI.jokerNext = nextKey(); renderJoker(); return; }
  closeDlg('dlgJoker');
  if (k === 'coach') coachPlay();
  else if (k === 'peek') { UI.peekHand = G.handNo; render(); }
  else if (k === 'back') stepBack();
  else replayHand();
}

/* ---------- music and remarks: both stay off until switched on ---------- */
function musicLine() {
  if (UI.noSound) return tr.muNone;
  const i = MUSIC.info(); return !MUSIC.on ? tr.muOff : i ? tr.muNow(tr.muStyle[i.name], tr.muKey(tr.muKeys[i.key], i.minor), i.bpm, i.solo && i.name !== 'saloon') : '';
}
function renderFx() {
  const m = $('btnMusic'), t = $('btnTalk'), l = $('btnLook'), mo = MUSIC.on, to = SET.banter > 0, dk = isDark();
  m.setAttribute('aria-pressed', mo); m.title = mo ? tr.tMusicOff : tr.tMusicOn; m.setAttribute('aria-label', m.title);
  t.setAttribute('aria-pressed', to); t.title = to ? tr.tTalkOff : tr.tTalkOn; t.setAttribute('aria-label', t.title);
  l.setAttribute('aria-pressed', dk); l.title = dk ? tr.tLookOff : tr.tLookOn; l.setAttribute('aria-label', l.title);
  const line = $('muNow'), seg = $('setMusic'), sk = $('muSkip'), bs = $('setBanter'), ls = $('setLook');
  if (ls) ls.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.look === SET.theme));
  if (line) line.textContent = musicLine();
  if (seg) seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.music === '1') === mo));
  if (sk) sk.disabled = !mo;
  if (bs) bs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.banter === SET.banter));
}
function toggleMusic(want) {
  if (want === undefined) want = !MUSIC.on;
  if (want !== MUSIC.on) {
    if (want) { MUSIC.setVolume(SET.musicVol / 100); MUSIC.setStyle(SET.musicStyle); UI.noSound = !MUSIC.start(); } else MUSIC.stop();
  }
  renderFx();
}
function toggleTalk() {
  if (SET.banter) { SET.banterOn = SET.banter; SET.banter = 0; hideTalk(); }
  else { SET.banter = SET.banterOn || 1; TALK.last = 0; TALK.key = ''; setTimeout(() => { if (SET.banter && !anyDlgOpen()) say('hello', true); }, 450); }
  save(); renderFx();
}
/* ---------- restart: the same game from the beginning ---------- */
function openRestart() { if (!G) return; openDlg('dlgRestart'); $('rsGo').focus(); }
function restart() { closeDlg('dlgRestart'); closeDlg('dlgBust'); newGame(null, true); }

/* ---------- settings ---------- */
function openSetup() { UI.draft = { name: SET.name, variant: SET.variant, n: SET.n, blind: SET.blind, buyinBB: SET.buyinBB }; renderSetup(); openDlg('dlgSetup'); }
function buyOpts(bi, sel) { return [50, 100, 200].map(n => `<option value="${n}"${n === sel ? ' selected' : ''}>${eur(BLINDS[bi][1] * n)} (${tr.suBB(n)})</option>`).join(''); }
function readDraft() {
  const d = UI.draft, f = $('setupForm'); if (!d || !f) return;
  const v = f.querySelector('input[name="variant"]:checked');
  d.name = $('setName').value; if (v) d.variant = v.value; d.blind = +$('setBlinds').value; d.buyinBB = +$('setBuyin').value;
}
function renderSetup() {
  const d = UI.draft;
  const seg = (id, key, items, cur) => `<div class="seg" id="${id}" role="group">${items.map(([v, lab]) => `<button type="button" data-${key}="${v}" aria-pressed="${v === cur}">${lab}</button>`).join('')}</div>`;
  $('setupBody').innerHTML = `<form id="setupForm" class="setup">
    <p class="c-kicker">${tr.suNow}</p>
    <div class="row2"><fieldset class="f"><legend>${tr.suLang}</legend>${seg('setLang', 'lang', [['de', 'Deutsch'], ['en', 'English']], LANG)}</fieldset>
    <fieldset class="f"><legend>${tr.suLevel}</legend>${seg('setLevel', 'level', tr.suLevels.map((x, i) => [i, x]), SET.level)}</fieldset></div>
    <p class="c-small">${tr.suLevelNote}</p>
    <div class="row2"><fieldset class="f"><legend>${tr.suBanter}</legend>${seg('setBanter', 'banter', tr.suBanters.map((x, i) => [i, x]), SET.banter)}</fieldset>
    <div class="f"><label for="setSpeed">${tr.suSpeed}</label><select id="setSpeed">${tr.suSpeeds.map((x, i) => `<option value="${i}"${i === SET.speed ? ' selected' : ''}>${x}</option>`).join('')}</select></div></div>
    <p class="c-small">${tr.suBanterNote}</p>
    <div class="row2"><fieldset class="f"><legend>${tr.suMusic}</legend>${seg('setMusic', 'music', tr.suOnOff.map((x, i) => [i, x]), MUSIC.on ? 1 : 0)}</fieldset>
    <div class="f"><label for="setVol">${tr.suVol}</label><input type="range" id="setVol" min="0" max="100" step="5" value="${SET.musicVol}"></div></div>
    <div class="row2"><div class="f"><label for="setStyle">${tr.suStyle}</label><select id="setStyle">${['mix', 'auto'].concat(MUSIC.GROUP_KEYS, MUSIC.STYLE_KEYS).map(k => `<option value="${k}"${k === SET.musicStyle ? ' selected' : ''}>${tr.suStyles[k]}</option>`).join('')}</select></div>
    <div class="f end"><button type="button" class="btn" id="muSkip"${MUSIC.on ? '' : ' disabled'}>${tr.suSkip}</button></div></div>
    <p class="c-note" id="muNow" aria-live="polite">${musicLine()}</p>
    <p class="c-small">${tr.suMusicNote}</p>
    <fieldset class="f"><legend>${tr.suTheme}</legend>${seg('setLook', 'look', ['auto', 'light', 'dark'].map((x, i) => [x, tr.suThemes[i]]), SET.theme)}</fieldset>
    <p class="c-small">${tr.suThemeNote(STANDALONE)}</p>
    <label class="chk"><input type="checkbox" id="setDeal"${SET.deal ? ' checked' : ''}><span>${tr.suDeal}</span></label>
    <label class="chk"><input type="checkbox" id="setWarn"${SET.warn ? ' checked' : ''}><span>${tr.suWarn}</span></label>
    <label class="chk"><input type="checkbox" id="setOpen"${SET.open ? ' checked' : ''}><span>${tr.suOpen}</span></label>
    <h3 class="su-h">${tr.suGame}</h3>
    <div class="f"><label for="setName">${tr.suName}</label><input id="setName" type="text" maxlength="14" autocomplete="off" value="${esc(d.name)}"></div>
    <fieldset class="f"><legend>${tr.suVariant}</legend><div class="vgrid">${VARIANT_KEYS.map(v => `<label class="vopt"><input type="radio" name="variant" value="${v}"${d.variant === v ? ' checked' : ''}><span><b>${tr.vname[v]}</b> <small>${tr.vlimit[v]}</small><em>${tr.vdesc[v]}</em></span></label>`).join('')}</div></fieldset>
    <fieldset class="f"><legend>${tr.suPlayers}</legend>${seg('setN', 'n', [4, 5, 6, 7, 8].map(n => [n, n]), d.n)}</fieldset>
    <div class="row2"><div class="f"><label for="setBlinds">${tr.suBlinds}</label><select id="setBlinds">${BLINDS.map((x, i) => `<option value="${i}"${i === d.blind ? ' selected' : ''}>${eur(x[0])} / ${eur(x[1])}</option>`).join('')}</select></div>
    <div class="f"><label for="setBuyin">${tr.suBuyin}</label><select id="setBuyin">${buyOpts(d.blind, d.buyinBB)}</select></div></div>
    <p class="c-note">${tr.suNote}</p>
    <div class="q-actions"><button type="submit" class="btn act primary">${tr.suStart}</button></div></form>`;
}
function wireSetup() {
  const sb = $('setupBody');
  sb.addEventListener('click', e => {
    if (e.target.closest('#muSkip')) { MUSIC.skip(); renderFx(); return; }
    const b = e.target.closest('[data-lang],[data-banter],[data-n],[data-level],[data-look],[data-music]'); if (!b) return;
    if (b.dataset.music !== undefined) { toggleMusic(b.dataset.music === '1'); return; }
    if (b.dataset.lang) {                                           // language: at once, and keep what is typed in so far
      if (b.dataset.lang === LANG) return;
      readDraft(); setLang(b.dataset.lang); renderSetup();
      const f = sb.querySelector(`[data-lang="${LANG}"]`); if (f) f.focus();
      return;
    }
    if (b.dataset.banter !== undefined) { SET.banter = +b.dataset.banter; if (SET.banter) SET.banterOn = SET.banter; cleanSet(); save(); if (!SET.banter) hideTalk(); renderFx(); }
    else if (b.dataset.level !== undefined) { SET.level = +b.dataset.level; cleanSet(); save(); if (G) G.level = SET.level; }
    else if (b.dataset.look) { SET.theme = b.dataset.look; cleanSet(); save(); applyTheme(); renderFx(); }
    else UI.draft.n = +b.dataset.n;
    b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  });
  sb.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'setBlinds') $('setBuyin').innerHTML = buyOpts(+t.value, +$('setBuyin').value);
    else if (t.id === 'setSpeed') { SET.speed = +t.value; cleanSet(); save(); }
    else if (t.id === 'setOpen') { SET.open = t.checked; save(); render(); }
    else if (t.id === 'setWarn') { SET.warn = t.checked; save(); }
    else if (t.id === 'setDeal') { SET.deal = t.checked; save(); }
    else if (t.id === 'setStyle') { SET.musicStyle = t.value; cleanSet(); save(); MUSIC.setStyle(SET.musicStyle); if (MUSIC.on) MUSIC.skip(); renderFx(); }
    else if (t.id === 'setVol') save();
  });
  sb.addEventListener('input', e => { if (e.target.id === 'setVol') { SET.musicVol = +e.target.value; MUSIC.setVolume(SET.musicVol / 100); } });
  sb.addEventListener('submit', e => {
    e.preventDefault(); readDraft();
    const d = UI.draft;
    SET.name = d.name.trim() || 'Tom'; SET.variant = d.variant; SET.n = d.n; SET.blind = d.blind; SET.buyinBB = d.buyinBB;
    cleanSet(); save(); closeDlg('dlgSetup'); newGame(null, true);
  });
}

/* ---------- table talk: the others comment, above all when you take your time ---------- */
const TALK_P = {   // chance of a remark, by setting: off, sometimes, often
  fold: [0, .14, .34], check: [0, .1, .28], call: [0, .14, .34], raise: [0, .2, .42], allin: [0, .7, .95], foldRun: [0, .65, .9],
  win: [0, .34, .62], lose: [0, .34, .62], rebuy: [0, .7, .9], undo: [0, .4, .7], cheat: [0, .6, .9]
};
function pickLine(kind) {
  const pool = G && tr.banter[kind]; if (!pool) return null;
  const seat = {}; for (let i = 1; i < G.players.length; i++) seat[G.players[i].style.voice] = i;
  const ok = pool.filter(l => seat[l[0]] !== undefined); if (!ok.length) return null;
  const used = TALK.used[kind + LANG] || (TALK.used[kind + LANG] = []);
  let c = ok.filter(l => !used.includes(l[1]));                     // every line once before any comes round again
  if (!c.length) { used.length = 0; c = ok.filter(l => l[1] !== TALK.lastLine); if (!c.length) c = ok; }
  const other = c.filter(l => seat[l[0]] !== TALK.who); if (other.length) c = other;
  const l = c[(Math.random() * c.length) | 0];
  used.push(l[1]); TALK.lastLine = l[1];
  return { i: seat[l[0]], text: l[1].split('{n}').join(G.players[0].name) };
}
function say(kind, force) {
  const lv = SET.banter, now = Date.now(); if (!lv || !G) return false;
  if (!force && now - TALK.last < (lv === 2 ? 5000 : 10000)) return false;
  const l = pickLine(kind); if (!l) return false;
  TALK.last = now; TALK.who = l.i;
  G.log.push({ t: 'talk', i: l.i, text: l.text });
  showTalk(l.i, l.text); renderLog();
  return true;
}
function maybeSay(kind) { return Math.random() < TALK_P[kind][SET.banter] && say(kind); }
function showTalk(i, text) {
  const el = $('talk'); clearTimeout(TALK.hideT);
  el.textContent = text;
  let extra = 0;
  if (SET.talkTips < 2) { const t = document.createElement('small'); t.textContent = tr.talkTip; el.appendChild(t); SET.talkTips++; save(); extra = 2200; }
  TALK.shown = i; el.hidden = false; renderSeats(); placeTalk();
  el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  TALK.hideT = setTimeout(hideTalk, Math.min(10000, 2800 + text.length * 55 + extra));
}
function hideTalk() {
  clearTimeout(TALK.hideT);
  const el = $('talk'); if (el.hidden && TALK.shown < 0) return;
  el.hidden = true; TALK.shown = -1; if (G) renderSeats();
}
function placeTalk() {   // try the bubble above and below the speaker, wide and narrow, shifted left and right: keep what hides least
  const el = $('talk'); if (el.hidden || !G) return;
  const seat = $('seat' + TALK.shown); if (!seat) { hideTalk(); return; }
  const T = $('table').getBoundingClientRect(), P = $('table').parentElement.getBoundingClientRect(), S = seat.getBoundingClientRect(), gap = 10, cx = S.left + S.width / 2 - T.left;
  const rects = [], add = (q, wt) => document.querySelectorAll(q).forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.height) rects.push([r, wt]); });
  add('#center .board .card', 5); add('#dock .hand .card', 5); add('#center .banner', 2); add('#center .pot', 1); add('#dock .me', 1.5); add('#center .slot', .3);
  add('.toolbar', 8); add('.top', 8); add('#actions', 1.5); add('#actions button, #actions input', 8); add('#strip', 2); add('#steps', .35); add('.bet', 1);
  for (let i = 1; i < G.players.length; i++) if (i !== TALK.shown) rects.push([$('seat' + i).getBoundingClientRect(), 1.5]);
  const lowHalf = S.top + S.height / 2 > T.top + T.height / 2, minL = P.left - T.left + 2;
  let best = null;
  for (const mw of ['', '212px']) {
    el.style.maxWidth = mw;
    const w = el.offsetWidth, h = el.offsetHeight, maxL = P.right - T.left - w - 2, fit = x => Math.max(minL, Math.min(maxL, x));
    for (const [k, left] of [cx - w / 2, cx - w + 30, cx - 30].map(fit).entries()) for (const up of [true, false]) {
      const top = up ? S.top - T.top - h - gap : S.bottom - T.top + gap, l = T.left + left, t = T.top + top;
      let c = (mw ? 400 : 0) + (k ? 150 : 0) + (up === lowHalf ? 0 : 1);   // rather wide, rather centred, rather on the side facing the middle
      for (const [R, wt] of rects) { const ox = Math.min(l + w, R.right) - Math.max(l, R.left), oy = Math.min(t + h, R.bottom) - Math.max(t, R.top); if (ox > 0 && oy > 0) c += ox * oy * wt; }
      if (!best || c < best.c) best = { c, mw, up, left, top, w };
    }
    if (w <= 216) break;
  }
  el.style.maxWidth = best.mw;
  el.classList.toggle('up', best.up); el.classList.toggle('down', !best.up);
  el.style.left = best.left.toFixed(1) + 'px'; el.style.top = best.top.toFixed(1) + 'px';
  el.style.setProperty('--tx', Math.max(18, Math.min(best.w - 18, cx - best.left)).toFixed(1) + 'px');
}
function heroSaid(type) {   // a remark on what you just did, now and then
  if (!SET.banter) return;
  if (type === 'fold') { TALK.folds++; if (!([3, 5, 8, 12].includes(TALK.folds) && maybeSay('foldRun'))) maybeSay('fold'); return; }
  TALK.folds = 0;
  maybeSay(G.players[0].allIn ? 'allin' : type === 'raise' ? 'raise' : type);
}
function handOverTalk() {
  if (!SET.banter || TALK.overHand === G.handNo) return;
  TALK.overHand = G.handNo;
  const h = G.players[0], net = h.stack - h.start;
  const kind = h.won > 0 && net > 0 ? 'win' : G.result && G.result.showdown && !h.folded && net < 0 ? 'lose' : '';
  if (!kind) return;
  if (Math.abs(net) >= 20 * G.bb) { if (Math.random() < (SET.banter === 2 ? .95 : .7)) say(kind); } else maybeSay(kind);
}
function talkKey() {
  const k = peek(), h = G.players[0];
  if (k === 'hero') return 'h|' + [G.handNo, G.phase, G.street, G.currentBet, h.bet, h.cards.join('.')].join('|');
  return k === 'over' ? 'o|' + G.handNo : '';
}
function talkDelay(who, first) {   // seconds until the table loses patience
  const often = SET.banter === 2, r = Math.random();
  if (who === 'o') return first ? (often ? 22 + r * 8 : 38 + r * 14) : 34 + r * 10;
  const quiz = quizOpen() ? 1.6 : 1;                                // you were asked to do sums: a little more patience
  return (first ? (often ? 9 + r * 5 : 20 + r * 12) : (often ? 15 + r * 8 : 30 + r * 15)) * quiz;
}
function talkTick() {   // runs once a second; time only counts while the game is really waiting for you
  if (!G || !SET.banter || paused || UI.dealing || anyDlgOpen() || document.hidden) return;
  const key = talkKey();
  if (key !== TALK.key) { TALK.key = key; TALK.sec = 0; TALK.count = 0; TALK.nextAt = key ? talkDelay(key[0], true) : Infinity; return; }
  if (!key || ++TALK.sec < TALK.nextAt) return;
  const over = key[0] === 'o', max = over ? SET.banter : SET.banter === 2 ? 5 : 3;
  if (TALK.count >= max) { TALK.nextAt = Infinity; return; }
  if (say(over ? 'next' : 'slow', true)) TALK.count++;
  TALK.nextAt = TALK.sec + talkDelay(key[0], false);
}
function talkGrace(sec) { if (TALK.nextAt !== Infinity) TALK.nextAt = Math.max(TALK.nextAt, TALK.sec + sec); }

/* ---------- ask Claude (only where the viewer offers it; the opponents never use it) ---------- */
function situationText() {
  const h = G.players[0], de = LANG === 'de', L = [], V = rulesOf(G.variant), plain = a => a.map(c => RANK_CH[c >> 2] + '♠♥♦♣'[c & 3]).join(' ');
  L.push((de ? 'Spiel: ' : 'Game: ') + tr.vname[G.variant] + ' ' + tr.vlimit[G.variant] + ', ' + tr.playersN(G.players.length) + ', Blinds ' + eur(G.sb) + ' / ' + eur(G.bb));
  L.push((de ? 'Regeln dieses Spiels: ' : 'Rules of this game: ') + tr.vdesc[G.variant]);
  L.push((de ? 'Phase: ' : 'Stage: ') + tr.stageName[stageKey()]);
  L.push((de ? 'Karten des Schülers: ' : "Student's cards: ") + (h.cards.length ? plain(h.cards) : '-') + (h.folded ? (de ? ' (hat gefoldet)' : ' (has folded)') : ''));
  if (V.board) L.push('Board: ' + (G.board.length ? plain(G.board) : (de ? 'noch keine Karten' : 'no cards yet')));
  L.push('Pot: ' + eur(potTotal(G)) + (de ? ', Stack des Schülers: ' : ", student's stack: ") + eur(h.stack) + (de ? ', Platz: ' : ', seat: ') + tr.posName[posKey(G, 0)] + (de ? ', aktive Gegner: ' : ', active opponents: ') + heroOpp());
  if (peek() === 'hero' && G.phase === 'betting') {
    const lg = legal(G, 0), po = pct(lg.toCall / (potTotal(G) + lg.toCall));
    L.push(lg.toCall > 0 ? (de ? `Der Schüler ist dran. Mitgehen kostet ${eur(lg.toCall)}, Pot Odds ${po}.` : `It is the student's turn. Calling costs ${eur(lg.toCall)}, pot odds ${po}.`)
      : (de ? 'Der Schüler ist dran und kann kostenlos checken.' : "It is the student's turn and checking is free."));
  } else if (peek() === 'hero') L.push(G.phase === 'toss' ? tr.exOptToss(V.toss) : tr.exOptDraw);
  if (heroIn()) {
    if (!V.board) L.push((de ? 'Aktuelle Hand: ' : 'Current hand: ') + describe(evalCards(h.cards)));
    else if (G.board.length >= 3) {
      L.push((de ? 'Aktuelle Hand: ' : 'Current hand: ') + describe(handScore(G.variant, h.cards, G.board)));
      const an = h.cards.length === 2 || V.use === 'two' ? analyzeOuts(G.variant, h.cards, G.board, h.gone) : null;
      if (an && an.total > 0 && an.toCome > 0) L.push(`Outs: ${an.total} (${groupsText(an)}). ` + tr.thRule + `: ${ruleOfThumb(an.total, an.toCome, an.deck)} %. ` + tr.thExact + `: ${pct(hitProb(an.total, an.unseen, an.toCome))} ` + (an.toCome === 2 ? (de ? 'bis zum River.' : 'by the river.') : (de ? 'mit der letzten Karte.' : 'on the last card.')));
    } else L.push((de ? 'Einstufung der Starthand: ' : 'Starting hand rating: ') + tr.cls[startInfo(G.variant, h.cards).cls]);
  }
  return L.join('\n');
}
async function askCoach() {
  const inp = $('askInput'), out = $('askOut'), note = $('askNote'), q = inp.value.trim();
  if (!q || !sampleFn || aiBusy) return;
  aiBusy = true; aiCtl = new AbortController();
  out.hidden = false; out.textContent = tr.aiThinking; note.textContent = ''; $('askSend').disabled = true; $('askStop').hidden = false;
  const turns = [{ role: 'user', content: tr.aiRules + '\n\n' + tr.aiSit + ':\n' + situationText() }].concat(aiTurns, [{ role: 'user', content: tr.aiQ + ': ' + q }]);
  try {
    const res = await sampleFn(turns, { modelTier: 'quick', cache: false, signal: aiCtl.signal, onText: u => { out.textContent = u.text; } });
    out.textContent = res.text;
    if (res.truncated) note.textContent = tr.aiErr.cut;
    aiTurns.push({ role: 'user', content: tr.aiQ + ': ' + q }, { role: 'assistant', content: res.text });
    if (aiTurns.length > 6) aiTurns.splice(0, 2);
    inp.value = '';
  } catch (e) {
    const code = e && e.code;
    if (e && e.text) out.textContent = e.text; else out.hidden = true;
    if (code === 'cancelled') { /* stopped by the viewer */ }
    else if (code === 'rate_limited') note.textContent = tr.aiErr.limit;
    else if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) { note.textContent = tr.aiErr.off; sampleFn = null; inp.disabled = true; }
    else note.textContent = tr.aiErr.other;
  } finally {
    aiBusy = false; aiCtl = null; $('askSend').disabled = !sampleFn; $('askStop').hidden = true;
  }
}

/* ---------- key terms: underlined in red wherever they stand; a click shows a short explanation ----------
   The words and their forms are in the word list (terms), per language. Whatever is written into the page is searched for
   them afterwards, so no text has to mark its terms itself. In one paragraph a term is marked once, the first time. */
const TERM_ZONES = '#steps, #center, #dock, #actions, #log, #coach, #explainBody, #refBody, #jokerBody, #drillBody, #possBody, #mathBody, #recapBody, .foot';
const TERM_SKIP = 'button, a, input, select, option, textarea, label, summary, kbd, dfn, script, style, .gtip, .card, .ct, .me, .said, .hands .ht > b, .gl dt, .mc, .mc-p, .bc-m, .mc-c, .mk, .mx-rc, .mx-sh, .mx-g, .mx-sum, .mx-come, .mx-l, .mx-x h4, .mx-memo, .mx-h, .rc-who, .rc-t, .rc-name, .rc-k';      // .said: what the opponents say is talk, not teaching
let TERM_RX = null, TERM_MAP = null, TERM_LANG = '';
function termIndex() {
  if (TERM_RX && TERM_LANG === LANG) return;
  TERM_LANG = LANG; TERM_MAP = new Map();
  for (const row of tr.terms) for (let i = 1; i < row.length; i++) {
    const x = row[i], o = typeof x === 'string' ? (x[0] === '=' ? { f: x.slice(1), cs: true } : { f: x }) : Object.assign({}, x), key = o.f.toLowerCase();
    o.ref = row[0];
    if (!TERM_MAP.has(key)) TERM_MAP.set(key, []);
    TERM_MAP.get(key).push(o);
  }
  const alt = [...TERM_MAP.keys()].sort((a, b) => b.length - a.length).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');   // the longest first: "Pot Odds" before "Pot"
  try { TERM_RX = new RegExp('(^|[^\\p{L}\\p{N}])(' + alt + ')(?![\\p{L}\\p{N}])', 'giu'); } catch (e) { TERM_RX = /(?!)/g; }      // a browser too old for this pattern marks nothing
}
function termHits(text) {                                           // [{ start, end, ref }] for every term in a piece of text
  termIndex();
  const out = []; let m; TERM_RX.lastIndex = 0;
  while ((m = TERM_RX.exec(text))) {
    const word = m[2], start = m.index + m[1].length, end = start + word.length;
    const before = text.slice(Math.max(0, start - 14), start).toLowerCase(), after = text.slice(end, end + 14).toLowerCase();
    const hit = (TERM_MAP.get(word.toLowerCase()) || []).find(o => !(o.cs && o.f !== word) && !(o.after && !o.after.some(x => before.endsWith(x)))
      && !(o.notAfter && o.notAfter.some(x => before.endsWith(x))) && !(o.notBefore && o.notBefore.some(x => after.startsWith(x))));
    if (hit) out.push({ start, end, ref: hit.ref });
    TERM_RX.lastIndex = end;                                        // the sign after a word may stand before the next one
  }
  return out;
}
function markNode(n) {
  const text = n.nodeValue, hits = termHits(text); if (!hits.length) return;
  const par = n.parentElement, block = par.closest('#log') || par.closest('p, li, td, th, dd, dt, h2, h3, div, section') || par;
  const entry = par.closest('.gl > div'), own = entry ? 'g:' + entry.id.slice(2) : '';      // in the glossary an entry does not point to itself
  const frag = document.createDocumentFragment(), seen = new Set(); let at = 0;
  for (const h of hits) {
    if (h.ref === own || seen.has(h.ref) || block.querySelector(`dfn.term[data-k="${h.ref}"]`)) continue;
    seen.add(h.ref);
    if (h.start > at) frag.appendChild(document.createTextNode(text.slice(at, h.start)));
    const d = document.createElement('dfn'); d.className = 'term'; d.dataset.k = h.ref; d.tabIndex = 0; d.setAttribute('role', 'button'); d.textContent = text.slice(h.start, h.end);
    frag.appendChild(d); at = h.end;
  }
  if (!seen.size) return;
  if (at < text.length) frag.appendChild(document.createTextNode(text.slice(at)));
  par.replaceChild(frag, n);
}
function markTerms(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (w.nextNode()) { const n = w.currentNode, p = n.parentElement; if (n.nodeValue.length > 2 && p && !p.closest(TERM_SKIP) && p.closest(TERM_ZONES)) nodes.push(n); }
  for (const n of nodes) markNode(n);
}
function watchTerms() {
  markTerms(document.body);
  if (!window.MutationObserver) return;
  const ob = new MutationObserver(recs => {
    const roots = new Set();
    for (const r of recs) {
      if (r.type === 'characterData') { if (r.target.parentElement) roots.add(r.target.parentElement); continue; }
      for (const n of r.addedNodes) { if (n.nodeType === 1) roots.add(n); else if (n.nodeType === 3 && n.parentElement) roots.add(n.parentElement); }
    }
    for (const el of roots) if (el.isConnected && (el.closest(TERM_ZONES) || el.querySelector(TERM_ZONES))) markTerms(el);
    ob.takeRecords();                                               // what was just marked is not news
  });
  ob.observe(document.body, { childList: true, subtree: true, characterData: true });
}
/* the short explanation: a small card at the term. It holds the game while it is open, like a dialog. */
const TIP = { open: false, el: null, from: null, go: null };
function shortDef(d) {                                              // a long entry of the glossary: its first sentences; the rest is one click away
  if (d.length <= 250) return d;
  let out = '';
  for (const s of d.match(/[^.!?]+[.!?]+(\s|$)/g) || [d]) { if (out && (out + s).length > 235) break; out += s; }
  return out.trim();
}
/* The game an explanation speaks about, by the place of the word: in the rules and in the ranking the game on show there (it need not be
   the one being played), in "Hände & Chancen" and in the drills Texas Hold'em, because both are worked out for it, everywhere else the game being played. */
function tipGame(from) {
  if (from && from.closest) {
    if (from.closest('#drillBody')) return 'holdem';
    if (from.closest('#refBody')) { if (UI.refTab === 'rules' || UI.refTab === 'rank') return UI.refGame; if (UI.refTab === 'combos') return 'holdem'; }
  }
  return G ? G.variant : 'holdem';
}
function termInfo(ref, game) {
  const kind = ref[0], id = ref.slice(2);
  if (kind === 'g') { const g = tr.gloss.find(x => x.k === id); return g ? { t: g.t, d: shortDef(g.d), more: tr.tipMoreG, go: () => openGloss(id) } : null; }
  if (kind === 'c') {
    const c = tr.cb[id]; if (!c) return null;
    return { t: c.n, d: c.w, more: tr.tipMoreC, go: () => { openRef('combos'); SET.catKind = 'all'; UI.catOpen = id; renderRef(); const r = $('refBody').querySelector(`[data-row="${id}"]`); if (r) r.scrollIntoView({ block: 'center' }); } };
  }
  const v = game || (G ? G.variant : 'holdem'), c = +id, short = rulesOf(v).deck === 36, order = short ? [0, 1, 2, 3, 4, 6, 5, 7, 8, 9] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], at = order.indexOf(c);
  const swap = c === 5 || c === 6 ? ' ' + (short ? tr.tipShortOnly : tr.tipShortElse) : '';      // flush and full house change places in short deck: the card says so, whichever order it shows
  return { t: tr.cat[c], d: tr.hdDesc[c], ex: parseCards((short ? HAND_EXS : HAND_EX)[c]).map((x, i) => card(x, 'sm' + (i < HAND_KEY[c] ? '' : ' dim'))).join(''),
    b: tr.tipBeats(at > 0 ? tr.cat[order[at - 1]] : '', at < 9 ? tr.cat[order[at + 1]] : '', at === 1, at === 8) + swap, more: tr.tipMoreH, go: () => openRef('rank', '', v) };
}
function tipEl() {
  if (TIP.el) return TIP.el;
  const el = TIP.el = document.createElement('div');
  el.className = 'gtip'; el.id = 'gtip'; el.hidden = true; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'gtipT');
  el.innerHTML = '<div class="gtip-h"><b id="gtipT"></b><button type="button" class="gtip-x" data-tip="x">×</button></div><div class="gtip-ex"></div><p class="gtip-d"></p><p class="gtip-b"></p><button type="button" class="link gtip-more" data-tip="more"></button>';
  el.addEventListener('click', e => { const b = e.target.closest('[data-tip]'); if (!b) return; const go = TIP.go; tipClose(b.dataset.tip === 'x'); if (b.dataset.tip === 'more' && go) go(); });
  return el;
}
function tipOpen(from, ref, byKey) {
  const info = termInfo(ref, tipGame(from)); if (!info) return;
  tipClose();
  const el = tipEl(), host = from.closest('dialog') || document.body;
  if (el.parentElement !== host) host.appendChild(el);
  el.querySelector('#gtipT').textContent = info.t; el.querySelector('.gtip-x').setAttribute('aria-label', tr.tClose);
  el.querySelector('.gtip-ex').innerHTML = info.ex || ''; el.querySelector('.gtip-d').textContent = info.d; el.querySelector('.gtip-b').textContent = info.b || '';
  el.querySelector('.gtip-more').textContent = info.more;
  TIP.open = true; TIP.from = from; TIP.go = info.go; el.hidden = false; from.classList.add('on');
  const r = from.getClientRects()[0] || from.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight;
  let top = r.bottom + 8; if (top + h > vh - 8) top = r.top - h - 8; if (top < 8) top = Math.max(8, vh - h - 8);
  el.style.left = Math.round(Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2))) + 'px'; el.style.top = Math.round(top) + 'px';
  setPaused(true);
  if (byKey) try { el.focus({ preventScroll: true }); } catch (e) { /* stays where it is */ }
}
function tipClose(back) {                                           // back: give the focus back to the term (closed from the keyboard)
  if (!TIP.open) return false;
  const f = TIP.from;
  TIP.open = false; TIP.from = null; TIP.go = null; TIP.el.hidden = true;
  if (f) { f.classList.remove('on'); if (back && f.isConnected) try { f.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
  if (!anyDlgOpen() && !UI.hold) setPaused(false);
  return true;
}
function wireTerms() {
  document.addEventListener('click', e => {
    const t = e.target.closest('dfn.term, .qm');
    if (t) { e.preventDefault(); const at = mathAt(t); if (at) openMath(at); else if (TIP.open && TIP.from === t) tipClose(); else tipOpen(t, t.dataset.k || 'g:' + t.dataset.term); return; }      // a heading of the odds table: its sum, worked out
    const m = e.target.closest('[data-math]'); if (m) { e.preventDefault(); openMath(m.dataset.math); return; }      // the numbers beside your cards, "Warum?", the links under the numbers
    const b = e.target.closest('[data-term]'); if (b) { e.preventDefault(); openGloss(b.dataset.term); }      // the chips in the pause dialog go to the glossary
  });
  document.addEventListener('keydown', e => {
    if (TIP.open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tipClose(true); return; }
    const t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('dfn.term')) { e.preventDefault(); e.stopPropagation(); const at = mathAt(t); if (at) openMath(at); else if (TIP.open && TIP.from === t) tipClose(true); else tipOpen(t, t.dataset.k, true); }
  }, true);
  document.addEventListener('pointerdown', e => { if (TIP.open && !e.target.closest('.gtip') && !(TIP.from && TIP.from.contains(e.target))) tipClose(); }, true);
  document.addEventListener('scroll', e => { if (TIP.open && !(e.target.closest && e.target.closest('.gtip, #log'))) tipClose(); }, true);
  window.addEventListener('resize', () => tipClose());
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('cancel', e => { if (TIP.open) { e.preventDefault(); tipClose(true); } }));
}

/* ---------- language ---------- */
function applyStatic() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = tr[el.dataset.t]; });
  document.querySelectorAll('[data-t-aria]').forEach(el => { el.setAttribute('aria-label', tr[el.dataset.tAria]); });
  document.querySelectorAll('[data-t-ph]').forEach(el => { el.setAttribute('placeholder', tr[el.dataset.tPh]); });
  $('coachSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.coach === SET.coach));
  document.querySelectorAll('#langSeg [data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === LANG));
  $('hint').hidden = !SET.hint;
  renderFx();
}
function setLang(l) { if (l !== 'de' && l !== 'en') return; tipClose(); LANG = l; tr = TX[l]; QUIZ = null; QDONE = {}; hideTalk(); applyStatic(); save(); if (UI.dealing && G) goText(); render(); }

/* ---------- wiring ---------- */
function wire() {
  $('actions').addEventListener('click', e => {
    const b = e.target.closest('[data-act],[data-bet]'); if (!b || b.disabled) return;
    if (b.dataset.bet) { UI.betTo = +b.dataset.bet; syncBet(false); return; }
    const a = b.dataset.act;
    if (a === 'dealskip') dealSkip();
    else if (a === 'next') nextHand(); else if (a === 'recap') openRecap(); else if (a === 'skip') skipHand(); else if (a === 'draw') heroDraw();
    else if (a === 'hold') toggleHold();
    else if (a === 'back') { if (stepBack()) maybeSay('undo'); }
    else if (a === 'fwd') stepForward();
    else if (a === 'replay') { if (replayHand()) maybeSay('undo'); }
    else if (a === 'warnback') { UI.warn = null; renderActions(); }
    else if (a === 'warngo') { if (UI.warn) heroAct(UI.warn.type, true); }
    else if (a === 'suggest') {
      const h = G.players[0];
      UI.discard = (G.phase === 'toss' ? tossNow(h, heroOpp(), true).discard : drawPlan(h.cards).discard).slice();
      renderDock(); renderActions(); renderCoach();
    } else heroAct(a);
  });
  $('actions').addEventListener('input', e => { if (e.target.id === 'betRange') { UI.betTo = +e.target.value; syncBet(true); talkGrace(6); } });
  $('dock').addEventListener('click', e => {
    if (UI.dealing) return;
    const b = e.target.closest('.pick');
    if (!b) { if (e.target.closest('.hposs, .hand.can')) openPoss(); return; }      // your cards: what is possible with them?
    const k = +b.dataset.k, i = UI.discard.indexOf(k);
    if (i >= 0) UI.discard.splice(i, 1); else UI.discard.push(k);
    if (G.phase === 'toss') while (UI.discard.length > rulesOf(G.variant).toss) UI.discard.shift();   // one more than allowed: the first choice goes
    talkGrace(6); renderDock(); renderActions(); renderCoach();
    const again = $('dock').querySelector(`.pick[data-k="${k}"]`); if (again) again.focus();
  });
  wireSetup();
  wireQuiz($('coachQuiz'), () => QUIZ, () => { renderCoach(); renderDock(); renderStrip(); });
  wireQuiz($('drillBody'), () => DRILL, renderDrill);
  $('drillBody').addEventListener('click', e => {
    const t = e.target.closest('[data-dtype]'); if (t) { UI.drillType = t.dataset.dtype; newDrill(); return; }
    if (e.target.closest('[data-act="dnext"]')) newDrill();
  });
  $('coach').addEventListener('click', e => {
    if (e.target.closest('[data-act="statreset"]')) { STATS.right = STATS.total = STATS.streak = STATS.best = 0; save(); renderCoach(); }
    else if (e.target.closest('[data-act="bctoggle"]')) { SET.become = !SET.become; save(); renderCoach(); const b = $('coachBody').querySelector('[data-act="bctoggle"]'); if (b) b.focus(); }
    else if (e.target.closest('[data-act="poss"]')) openPoss();
    else { const b = e.target.closest('[data-recap]'); if (b) openRecap(+b.dataset.recap); }
  });
  $('seats').addEventListener('click', e => { const st = e.target.closest('.seat.can'); if (st) openRecap(+st.id.slice(4)); });      // the cards of a player who stayed to the end, once the hand is over
  $('recapBody').addEventListener('click', e => {
    const b = e.target.closest('[data-rc]'); if (!b || +b.dataset.rc === RECAP.who) return;
    const inTable = !!b.closest('.rc-t'); RECAP.who = +b.dataset.rc; renderRecap();
    const f = $('recapBody').querySelector(`${inTable ? '.rc-t' : '.rc-who'} [data-rc="${RECAP.who}"]`); if (f) f.focus({ preventScroll: true });
  });
  $('go').addEventListener('click', dealGo);
  $('table').addEventListener('click', e => { if (UI.dealing && !e.target.closest('#go')) dealSkip(); });
  $('hold').addEventListener('click', e => { if (UI.dealing && !e.target.closest('button')) dealSkip(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) dealSkip(); });
  $('btnMusic').addEventListener('click', () => toggleMusic());
  $('btnTalk').addEventListener('click', toggleTalk);
  $('btnLook').addEventListener('click', toggleLook);
  // the device or the viewer changes between light and dark while the page is open: the button shows what is on
  if (DARK_MQ.addEventListener) DARK_MQ.addEventListener('change', renderFx);
  if (window.MutationObserver) new MutationObserver(renderFx).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('focus', renderFx); document.addEventListener('visibilitychange', () => { if (!document.hidden) renderFx(); });      // and once more on coming back to the page, in case the news was missed
  $('btnRestart').addEventListener('click', openRestart);
  $('rsGo').addEventListener('click', restart);
  MUSIC.onchange = () => renderFx();
  $('coachSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-coach]'); if (!b) return;
    SET.coach = b.dataset.coach; QUIZ = null; UI.warn = null; save(); applyStatic(); render();
  });
  $('btnExplain').addEventListener('click', openExplain);
  $('btnRef').addEventListener('click', () => openRef());
  $('btnJoker').addEventListener('click', openJoker);
  $('btnDrill').addEventListener('click', () => { if (!DRILL || DRILL.done) newDrill(); else renderDrill(); openDlg('dlgDrill'); });
  $('btnNew').addEventListener('click', openSetup);
  $('pill').addEventListener('click', openSetup);
  $('langSeg').addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b && b.dataset.lang !== LANG) setLang(b.dataset.lang); });
  $('talk').addEventListener('click', hideTalk);
  $('coachQuiz').addEventListener('input', () => talkGrace(8));
  $('hintOk').addEventListener('click', () => { SET.hint = false; save(); $('hint').hidden = true; });
  $('strip').addEventListener('click', () => $('coach').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  $('explainBody').addEventListener('click', e => { const b = e.target.closest('[data-ref]'); if (b) openRef(b.dataset.ref); });
  wireTerms();
  /* the reference dialog */
  $('refTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]'); if (!b || b.dataset.tab === UI.refTab) return;
    UI.refTab = SET.refTab = b.dataset.tab; UI.glossTerm = ''; save(); renderRef(); $('tab-' + UI.refTab).focus();
  });
  $('refTabs').addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    e.preventDefault();
    UI.refTab = SET.refTab = REF_TABS[(REF_TABS.indexOf(UI.refTab) + d + REF_TABS.length) % REF_TABS.length]; UI.glossTerm = ''; save(); renderRef(); $('tab-' + UI.refTab).focus();
  });
  $('refBody').addEventListener('click', e => {
    const b = e.target.closest('[data-kind],[data-sort],[data-row],[data-suit]'); if (!b) return;
    let sel;
    if (b.dataset.suit) { UI.catSuit = +b.dataset.suit; sel = `[data-suit="${UI.catSuit}"]`; }
    else if (b.dataset.kind) { SET.catKind = b.dataset.kind; sel = `[data-kind="${SET.catKind}"]`; }
    else if (b.dataset.sort) {
      if (SET.catSort === b.dataset.sort) SET.catDir = -SET.catDir; else { SET.catSort = b.dataset.sort; SET.catDir = 1; }
      sel = `[data-sort="${SET.catSort}"]`;
    } else { UI.catOpen = UI.catOpen === b.dataset.row ? '' : b.dataset.row; sel = `[data-row="${b.dataset.row}"]`; }
    save(); renderRef(true);
    const f = $('refBody').querySelector(sel); if (f) f.focus();
  });
  $('refBody').addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'refGame') { UI.refGame = t.value; renderRef(); $('refGame').focus(); }
    else if (t.id === 'catSort') { SET.catSort = t.value; SET.catDir = 1; cleanSet(); save(); renderRef(true); $('catSort').focus(); }
  });
  $('refBody').addEventListener('input', e => { if (e.target.id === 'glossSearch') { UI.glossTerm = ''; $('glossBody').innerHTML = glossList(e.target.value.trim().toLowerCase()); } });
  $('jokerBody').addEventListener('click', e => { const b = e.target.closest('[data-jk]'); if (b && !b.disabled) useJoker(b.dataset.jk); });
  $('askSend').addEventListener('click', askCoach);
  $('askStop').addEventListener('click', () => { if (aiCtl) aiCtl.abort(); });
  $('askInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askCoach(); } });
  $('bustRebuy').addEventListener('click', () => {
    const h = G.players[0]; h.stack += G.buyin; h.buyins++; closeDlg('dlgBust'); nextHand();
    if (Math.random() < TALK_P.rebuy[SET.banter]) setTimeout(() => say('rebuy', true), 700);
  });
  $('bustNew').addEventListener('click', restart);
  $('dlgBust').addEventListener('cancel', e => e.preventDefault());
  document.querySelectorAll('dialog').forEach(d => {
    d.addEventListener('close', () => {
      tipClose();
      if (d.id === 'dlgExplain' && aiCtl) aiCtl.abort();
      if (d.id === 'dlgJoker' && UI.cheatSay) { const kind = UI.cheatSay; UI.cheatSay = ''; setTimeout(() => { if (!anyDlgOpen()) maybeSay(kind); }, 450); }
      if (!anyDlgOpen() && !UI.hold) setPaused(false);
    });
    d.addEventListener('click', e => { if ((e.target === d && d.id !== 'dlgBust') || e.target.closest('[data-close]')) closeDlg(d.id); });
  });
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || anyDlgOpen() || !G) return;
    const t = e.target, tag = t && t.tagName, range = tag === 'INPUT' && t.type === 'range';
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !range)) return;
    const k = e.key.toLowerCase();
    if (UI.dealing && k !== 'p' && k !== 'm' && k !== 'd') {        // any key of the game ends the deal; it does not play a move as well
      if (k === 'tab' || k === 'shift' || ((k === ' ' || k === 'enter') && tag === 'BUTTON')) return;
      e.preventDefault();
      if (DEAL.intro && (k === ' ' || k === 'enter')) dealGo(); else dealSkip();
      return;
    }
    if (k === 'arrowleft' || k === 'arrowright') {                  // back and forward; a slider keeps its arrow keys
      if (range) return;
      e.preventDefault();
      if (k === 'arrowleft') { if (stepBack()) maybeSay('undo'); } else stepForward();
    } else if (k === 'z') { if (stepBack()) maybeSay('undo'); }
    else if (k === 'y') stepForward();
    else if (k === 'escape') { if (UI.warn) { UI.warn = null; renderActions(); } }
    else if (k === 'f') heroAct('fold'); else if (k === 'c') heroAct('call'); else if (k === 'r') heroAct('raise'); else if (k === 'p') openExplain(); else if (k === 'm') toggleMusic(); else if (k === 'd') toggleLook();
    else if ((k === ' ' || k === 'enter' || k === 'n') && peek() === 'over') { if (k !== 'n' && (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY')) return; e.preventDefault(); nextHand(); }
  });
  if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(layoutTable)).observe($('table'));   // a frame later: the layout may change the table itself
  window.addEventListener('resize', () => {
    if (UI.dealing && DEAL.size === winSize()) return;              // a phone's browser reports its window size once more while the page loads, although nothing has changed since the cards were laid out: no reason to end the start card and the deal
    dealSkip(); layoutTable(true);
  });
}
function snapshot() {
  return { set: SET, lang: LANG, stats: STATS, game: G ? { stacks: G.players.map(p => p.stack + p.total), buyins: G.players.map(p => p.buyins), button: G.button, handNo: Math.max(0, G.handNo - 1) } : null };
}
function boot(data) {
  load();
  if (data && data.set) { Object.assign(SET, data.set); if (data.lang === 'de' || data.lang === 'en') LANG = data.lang; if (data.stats) Object.assign(STATS, data.stats); cleanSet(); }
  if (SET.seen !== 11) {                                          // new since the last visit: the short note once more
    if (![4, 5, 6, 7, 8, 9, 10].includes(SET.seen)) SET.banter = 0;      // coming from before version 4, the remarks start switched off
    if (SET.seen !== 10 && SET.musicStyle === 'auto') SET.musicStyle = 'mix';      // since 4.7 the standard programme of the music is the band. What was stored before that is the old standard, so it moves along once; whoever chose the piano on its own since then keeps it
    SET.seen = 11; SET.hint = true; save();
  }
  tr = TX[LANG];
  applyTheme(); wire(); applyStatic();
  newGame(data && data.game, true);
  watchTerms();
  setInterval(talkTick, 1000);
  const hello = () => { if (TALK.hello) return; if (UI.dealing || anyDlgOpen()) { setTimeout(hello, 900); return; } TALK.hello = true; say('hello', true); };
  setTimeout(hello, 1600);
  (async () => {
    try { const s = window.claude && window.claude.use ? await window.claude.use('sample') : null; if (s) { sampleFn = s; document.documentElement.classList.add('has-ai'); } } catch (e) { /* no coach questions in this view */ }
  })();
}
const hot = window.claude && window.claude.hot;
try { if (hot && hot.snapshot) hot.snapshot(snapshot); } catch (e) { /* optional */ }
if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
