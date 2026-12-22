'use strict';
/* =====================================================================
   ENGINE: cards, hand evaluation, odds, game flow, computer players.
   Nothing in this part touches the page.
   A card is a number 0..51: rank = card >> 2 (0 = Two ... 12 = Ace),
   suit = card & 3 (0 spades, 1 hearts, 2 diamonds, 3 clubs).
   All money is in euro cents.
   ===================================================================== */
const RANK_CH = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/* ---------- the games ----------
   hole: own cards. use: 'any' = best five of everything you may use, 'two' = exactly two own cards plus three from the board.
   toss: own cards thrown away after the betting on the flop. deck: 52 cards, or 36 without the twos to fives.
   limit: 'no' (any amount), 'pot' (at most the pot), 'fixed' (set bet sizes, four bets a round). */
const VARIANTS = {
  holdem:    { hole: 2, use: 'any', limit: 'no',    deck: 52, board: true },
  limit:     { hole: 2, use: 'any', limit: 'fixed', deck: 52, board: true },
  short:     { hole: 2, use: 'any', limit: 'no',    deck: 36, board: true },
  pineapple: { hole: 3, use: 'any', limit: 'no',    deck: 52, board: true, toss: 1 },
  irish:     { hole: 4, use: 'any', limit: 'pot',   deck: 52, board: true, toss: 2 },
  omaha:     { hole: 4, use: 'two', limit: 'pot',   deck: 52, board: true },
  omaha5:    { hole: 5, use: 'two', limit: 'pot',   deck: 52, board: true },
  draw:      { hole: 5, use: 'any', limit: 'no',    deck: 52, board: false }
};
const VARIANT_KEYS = Object.keys(VARIANTS);
function rulesOf(variant) { return VARIANTS[variant] || VARIANTS.holdem; }

function freshDeck(size) { const d = []; for (let c = size === 36 ? 16 : 0; c < 52; c++) d.push(c); return d; }
function shuffle(a, rng) {
  const R = rng || Math.random;
  for (let i = a.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
/* The game carries its own random numbers (G.rs). Put a saved game back and it plays out the same way again:
   same cards, same decisions of the computer players, as long as you decide the same. */
function rnd(G) {
  let t = (G.rs = (G.rs + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
let RNG = Math.random;                      // what the computer players draw from; set to the game's own while one of them thinks
/* The real game shuffles with the browser's source of secure random numbers (crypto.getRandomValues); where there is
   none, with Math.random. randBelow() throws away the few numbers that would favour the low results, so that every
   order of the deck is exactly as likely as any other. A game started with a seed (tests) keeps its own numbers instead. */
let _rb = null, _ri = 0;
function rand32() {
  const cr = typeof crypto !== 'undefined' && crypto && crypto.getRandomValues ? crypto : null;
  if (!cr) return (Math.random() * 4294967296) >>> 0;
  if (!_rb || _ri >= _rb.length) { _rb = new Uint32Array(64); cr.getRandomValues(_rb); _ri = 0; }
  return _rb[_ri++];
}
function randBelow(n) {
  const lim = 4294967296 - (4294967296 % n); let x;
  do { x = rand32(); } while (x >= lim);
  return x % n;
}
function fairShuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randBelow(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function parseCards(str) {
  return str.trim().split(/\s+/).map(tok => {
    const s = 'shdc'.indexOf(tok.slice(-1).toLowerCase());
    let r = tok.slice(0, -1).toUpperCase(); if (r === 'T') r = '10';
    return RANK_CH.indexOf(r) * 4 + s;
  });
}

/* ---------- hand evaluation ----------
   evalCards(cards) takes 1 to 7 cards and returns one number:
   category << 20 | tie-break ranks. A higher number is a better hand.
   Categories: 0 high card, 1 pair, 2 two pair, 3 three of a kind,
   4 straight, 5 flush, 6 full house, 7 four of a kind, 8 straight flush.
   With `short` (36 cards) the ace also sits below the six (A-6-7-8-9), and a flush beats a full house:
   the two swap their numbers, so that a higher number is still the better hand. catId() gives the name back. */
const _rc = new Uint8Array(13);
function bitCount(x) { let n = 0; while (x) { x &= x - 1; n++; } return n; }
function straightHigh(m, short) {
  for (let hi = 12; hi >= 4; hi--) if (((m >> (hi - 4)) & 31) === 31) return hi;
  if (short) return (m & 0x10F0) === 0x10F0 ? 7 : -1;   // A-6-7-8-9 counts as nine high
  return (m & 0x100F) === 0x100F ? 3 : -1;              // A-2-3-4-5 counts as five high
}
function topRanks(m, n) {
  let out = 0, k = 0;
  for (let r = 12; r >= 0 && k < n; r--) if (m & (1 << r)) { out = (out << 4) | r; k++; }
  return out << (4 * (n - k));
}
function evalCards(cs, short) {
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, all = 0;
  _rc.fill(0);
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i], r = c >> 2, b = 1 << r, s = c & 3;
    _rc[r]++; all |= b;
    if (s === 0) s0 |= b; else if (s === 1) s1 |= b; else if (s === 2) s2 |= b; else s3 |= b;
  }
  let fm = 0;
  if (cs.length >= 5) {
    if (bitCount(s0) >= 5) fm = s0; else if (bitCount(s1) >= 5) fm = s1;
    else if (bitCount(s2) >= 5) fm = s2; else if (bitCount(s3) >= 5) fm = s3;
  }
  if (fm) { const sf = straightHigh(fm, short); if (sf >= 0) return (8 << 20) | (sf << 16); }
  let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const n = _rc[r];
    if (n === 4) quad = r;
    else if (n === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }
  if (quad >= 0) return (7 << 20) | (quad << 16) | (topRanks(all & ~(1 << quad), 1) << 12);
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return ((short ? 5 : 6) << 20) | (t1 << 16) | ((t2 > p1 ? t2 : p1) << 12);
  if (fm) return ((short ? 6 : 5) << 20) | topRanks(fm, 5);
  const sh = straightHigh(all, short);
  if (sh >= 0) return (4 << 20) | (sh << 16);
  if (t1 >= 0) return (3 << 20) | (t1 << 16) | (topRanks(all & ~(1 << t1), 2) << 8);
  if (p1 >= 0 && p2 >= 0) return (2 << 20) | (p1 << 16) | (p2 << 12) | (topRanks(all & ~(1 << p1) & ~(1 << p2), 1) << 8);
  if (p1 >= 0) return (1 << 20) | (p1 << 16) | (topRanks(all & ~(1 << p1), 3) << 4);
  return topRanks(all, 5);
}
// The kind of hand behind a score, 0 high card ... 8 straight flush, whatever the game.
function catId(variant, score) { const c = score >> 20; return rulesOf(variant).deck === 36 ? (c === 5 ? 6 : c === 6 ? 5 : c) : c; }

/* ---------- best hand of a player ----------
   'any': best five of own cards and board. With more than two own cards in a game where the rest is thrown away
   (Crazy Pineapple, Irish) only the best two count. 'two' (Omaha): exactly two own cards plus exactly three board cards. */
const PAIRS = {};
for (let h = 2; h <= 5; h++) { PAIRS[h] = []; for (let x = 0; x < h; x++) for (let y = x + 1; y < h; y++) PAIRS[h].push([x, y]); }
const TRIPLES = {
  3: [[0, 1, 2]],
  4: [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]],
  5: [[0, 1, 2], [0, 1, 3], [0, 1, 4], [0, 2, 3], [0, 2, 4], [0, 3, 4], [1, 2, 3], [1, 2, 4], [1, 3, 4], [2, 3, 4]]
};
const _five = [0, 0, 0, 0, 0], _any = [];
function handScore(variant, hole, board) {
  const V = rulesOf(variant), short = V.deck === 36, hl = hole.length, bl = board.length;
  if (V.board && bl >= 3 && (V.use === 'two' || hl > 2)) {
    const pairs = PAIRS[hl]; let best = -1;
    if (V.use === 'two') {
      const combos = TRIPLES[bl];
      for (let a = 0; a < pairs.length; a++) {
        const h = pairs[a]; _five[0] = hole[h[0]]; _five[1] = hole[h[1]];
        for (let b = 0; b < combos.length; b++) {
          const t = combos[b]; _five[2] = board[t[0]]; _five[3] = board[t[1]]; _five[4] = board[t[2]];
          const s = evalCards(_five, short); if (s > best) best = s;
        }
      }
    } else {
      for (let a = 0; a < pairs.length; a++) {
        const h = pairs[a]; _any.length = 0; _any.push(hole[h[0]], hole[h[1]]);
        for (let i = 0; i < bl; i++) _any.push(board[i]);
        const s = evalCards(_any, short); if (s > best) best = s;
      }
    }
    return best;
  }
  _any.length = 0;
  for (let i = 0; i < hl; i++) _any.push(hole[i]);
  for (let i = 0; i < bl; i++) _any.push(board[i]);
  return evalCards(_any, short);
}
function bestFive(variant, hole, board) {
  const V = rulesOf(variant), short = V.deck === 36;
  if (V.board && board.length >= 3 && V.use === 'two') {
    const combos = TRIPLES[board.length]; let best = -1, bc = null;
    for (const h of PAIRS[hole.length]) for (const t of combos) {
      const c = [hole[h[0]], hole[h[1]], board[t[0]], board[t[1]], board[t[2]]], s = evalCards(c, short);
      if (s > best) { best = s; bc = c; }
    }
    return { score: best, cards: bc };
  }
  if (V.board && board.length >= 3 && hole.length > 2) {          // not yet thrown away: the best two own cards
    let best = null;
    for (const h of PAIRS[hole.length]) { const r = bestFive(variant, [hole[h[0]], hole[h[1]]], board); if (!best || r.score > best.score) best = r; }
    return best;
  }
  const all = hole.concat(board), n = all.length;
  if (n <= 5) return { score: evalCards(all, short), cards: all.slice() };
  let best = -1, bc = null;
  for (let x = 0; x < n; x++) for (let y = (n === 6 ? x : x + 1); y < n; y++) {
    const c = all.filter((_, i) => i !== x && i !== y);
    if (c.length !== 5) continue;
    const s = evalCards(c, short); if (s > best) { best = s; bc = c; }
  }
  return { score: best, cards: bc };
}

/* ---------- odds ---------- */
// Exact chance to hit at least one of `outs` cards among the next `cards` cards from `unseen` unknown cards.
function hitProb(outs, unseen, cards) {
  if (outs <= 0 || cards <= 0) return 0;
  if (cards === 1) return outs / unseen;
  if (cards === 2) return 1 - ((unseen - outs) * (unseen - outs - 1)) / (unseen * (unseen - 1));
  let miss = 1;
  for (let i = 0; i < cards; i++) miss *= Math.max(0, unseen - outs - i) / (unseen - i);
  return 1 - miss;
}
// Rule of 2 and 4: outs x 2 for every card still to come, so x 2 for one card, x 4 for two, x 6 for the three of the flop.
// Result in percent. With the short deck of 36 cards every out weighs more: outs x 3 a card.
function ruleOfThumb(outs, cards, deck) { return outs * Math.max(1, cards | 0) * (deck === 36 ? 3 : 2); }
/* A chance said as "a of b": 0.19 is about 1 of 5, 0.35 about 1 of 3, 0.43 about 2 of 5, 0.85 about 5 of 6.
   For telling, not for reckoning: the simple fraction that is nearest (measured on the odds, so that 2 % and 4 % are told apart
   as carefully as 40 % and 60 %). Returns { a, b }; a = 0: practically never, a = b: practically always (or certain). */
const FREQ_N = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
const FREQ_MID = [[2, 5], [3, 10], [3, 5], [2, 3], [7, 10], [3, 4], [4, 5], [5, 6], [9, 10], [14, 15], [19, 20], [29, 30], [49, 50], [99, 100]];
function freqOf(p) {
  if (!(p > 0.000007)) return { a: 0, b: 1 };
  if (p >= 0.993) return { a: 1, b: 1 };
  const lg = x => Math.log(x / (1 - x)), want = lg(p);
  let best = null, err = Infinity;
  const tryIt = (a, b) => { const e = Math.abs(lg(a / b) - want); if (e < err - 1e-9) { err = e; best = { a, b }; } };
  for (const n of FREQ_N) tryIt(1, n);
  for (const f of FREQ_MID) tryIt(f[0], f[1]);
  return best;
}
/* Before the flop, with two own cards: the cards you cannot see that would pair one of them, or make three of a kind
   out of a pair in hand. `dead` are further cards you know are gone (thrown away, or own cards that will not count). */
function flopOuts(hole, dead, deckSize) {
  const pair = (hole[0] >> 2) === (hole[1] >> 2); let outs = pair ? 2 : 6;
  if (dead) for (const c of dead) if ((c >> 2) === (hole[0] >> 2) || (c >> 2) === (hole[1] >> 2)) outs--;
  return { pair, outs: Math.max(0, outs), unseen: deckSize - 2 - (dead ? dead.length : 0) };
}
/* the same outs as cards, for drawing them: every card of the rank of one of your two that you cannot see */
function flopOutCards(hole, dead) {
  const gone = new Set(hole.concat(dead || [])), out = [];
  for (let c = 51; c >= 0; c--) if (!gone.has(c) && ((c >> 2) === (hole[0] >> 2) || (c >> 2) === (hole[1] >> 2))) out.push(c);
  return out;
}

/* Which unseen cards improve the hand on the next card?
   A card counts as an out when it lifts the player's hand category by more than it lifts the board alone
   (a board pair helps everybody, so it is no out). A new pair only counts as top pair (overcard), and only
   when there is no better draw: next to a flush or straight draw it is listed under `side`, not counted.
   `dead`: further cards you know are gone (own cards that will be thrown away): they cannot come, and you do not divide by them. */
function analyzeOuts(variant, hole, board, dead) {
  const V = rulesOf(variant), short = V.deck === 36;
  const known = new Uint8Array(52); let nk = 0;
  for (const c of hole) { known[c] = 1; nk++; }
  for (const c of board) { known[c] = 1; nk++; }
  if (dead) for (const c of dead) if (!known[c]) { known[c] = 1; nk++; }
  const score = handScore(variant, hole, board), cat = score >> 20;      // cat: the place in the ranking (see evalCards)
  const toCome = V.board ? 5 - board.length : 0;
  const res = { score, cat: catId(variant, score), toCome, unseen: V.deck - nk, deck: V.deck, groups: [], side: [], total: 0, strong: 0 };
  if (!V.board || board.length < 3 || toCome <= 0) return res;
  const base = cat - (evalCards(board, short) >> 20);
  let maxBoard = 0; for (const c of board) if ((c >> 2) > maxBoard) maxBoard = c >> 2;
  const by = {};
  const nb = board.slice(); nb.push(0);
  for (let c = short ? 16 : 0; c < 52; c++) {
    if (known[c]) continue;
    nb[nb.length - 1] = c;
    const ns = handScore(variant, hole, nb), nc = ns >> 20;
    if (nc <= cat) continue;
    if (nc - (evalCards(nb, short) >> 20) <= base) continue;
    if (nc === 1 && ((ns >> 16) & 15) <= maxBoard) continue;
    (by[nc] = by[nc] || []).push(c);
  }
  for (let k = 8; k >= 1; k--) if (by[k]) {
    const g = { cat: catId(variant, k << 20), cards: by[k], ranks: new Set(by[k].map(c => c >> 2)).size };
    if (k === 1 && res.groups.length) { res.side.push(g); continue; }
    res.groups.push(g);
    res.total += g.cards.length;
    if (k >= 4) res.strong += g.cards.length;
  }
  return res;
}

/* ---------- what can these cards still become? ----------
   finalKinds: how often the hand ends as each kind (0 high card ... 8 straight flush) once all five shared cards are out.
   Exact with one or two cards to come (every possibility is counted); before the flop an estimate from `iters` random boards.
   `dead`: cards known to be gone. `track`, if given, collects for every kind the best finishing cards found (Omaha examples).
   `firsts`, if given (nine lists of 52 marks) and two cards are to come: marks for every kind the cards that are part of a pair of cards ending in it. */
function finalKinds(variant, hole, board, dead, iters, rng, track, firsts) {
  const V = rulesOf(variant), short = V.deck === 36, bl = board.length, toCome = Math.max(0, 5 - bl), by = new Array(9).fill(0);
  let royal = 0; const isRoyal = (k, sc) => k === 8 && ((sc >> 16) & 15) === 12;      // a straight flush up to the ace
  const used = new Uint8Array(52);
  for (const c of hole) used[c] = 1; for (const c of board) used[c] = 1; if (dead) for (const c of dead) used[c] = 1;
  const deck = []; for (let c = short ? 16 : 0; c < 52; c++) if (!used[c]) deck.push(c);
  const U = deck.length, full = board.slice(); while (full.length < 5) full.push(0);
  let n = 0;
  const count = (a, b) => {
    const sc = handScore(variant, hole, full), k = catId(variant, sc); by[k]++; n++; if (isRoyal(k, sc)) royal++;
    if (track && (!track[k] || sc > track[k].score)) track[k] = { score: sc, add: b === undefined ? [a] : [a, b] };
    if (firsts && b !== undefined) { firsts[k][a] = 1; firsts[k][b] = 1; }
  };
  if (toCome === 0) { const sc = handScore(variant, hole, board), k = catId(variant, sc); by[k]++; n = 1; if (isRoyal(k, sc)) royal++; }
  else if (toCome === 1) for (let i = 0; i < U; i++) { full[4] = deck[i]; count(deck[i]); }
  else if (toCome === 2) for (let i = 0; i < U; i++) for (let j = i + 1; j < U; j++) { full[3] = deck[i]; full[4] = deck[j]; count(deck[i], deck[j]); }
  else {
    const R = rng || Math.random, N = iters || 20000;
    for (let it = 0; it < N; it++) {
      for (let i = 0; i < toCome; i++) { const j = i + ((R() * (U - i)) | 0); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; full[bl + i] = deck[i]; }
      const sc = handScore(variant, hole, full), k = catId(variant, sc); by[k]++; n++; if (isRoyal(k, sc)) royal++;
    }
  }
  return { by: by.map(x => x / n), cnt: by, royal: royal / n, n, exact: toCome <= 2, toCome, unseen: U };
}
function straightWindows(short) {            // every run of five ranks, best first: [highest rank, the five ranks from low to high]
  const w = [];
  for (let hi = 12; hi >= (short ? 8 : 4); hi--) w.push([hi, [hi - 4, hi - 3, hi - 2, hi - 1, hi]]);
  w.push(short ? [7, [12, 4, 5, 6, 7]] : [3, [12, 0, 1, 2, 3]]);
  return w;
}
/* One way to a hand of this kind, drawn as a row of cards: { c } is a card that is already there, { r, s } one that is
   still missing (r = -1: any rank, s = -1: any suit). `alts`: other single cards that would do just as well.
   `miss`: how many cards are missing. null when more are missing than are still to come, or when no way is left.
   `dead`: cards that cannot come any more (your own cards that are thrown away or swapped): no picture asks for one of them.
   For games in which the best five of all cards count (not Omaha). */
function wayTo(kind, hole, board, short, toCome, dead) {
  const mine = new Uint8Array(52); for (const c of hole) mine[c] = 1;
  const gone = new Uint8Array(52), goneR = new Array(13).fill(0), goneS = [0, 0, 0, 0];
  if (dead) for (const c of dead) if (!gone[c]) { gone[c] = 1; goneR[c >> 2]++; goneS[c & 3]++; }
  const pref = (a, b) => (mine[b] - mine[a]) || (b - a);                   // own cards first, then the higher one
  const byRank = [], bySuit = [[], [], [], []];
  for (let r = 0; r < 13; r++) byRank.push([]);
  for (const c of hole.concat(board).sort(pref)) { byRank[c >> 2].push(c); bySuit[c & 3].push(c); }
  const cnt = r => (r === undefined ? 0 : byRank[r].length), ownIn = r => (cnt(r) && mine[byRank[r][0]] ? 1 : 0);
  const left = r => (short && r < 4 ? 0 : 4 - cnt(r) - goneR[r]);          // how many cards of this rank can still come
  const leftS = su => (short ? 9 : 13) - bySuit[su].length - goneS[su];    // and how many of this suit
  const ranks = []; for (let r = 12; r >= 0; r--) if (cnt(r)) ranks.push(r);
  ranks.sort((a, b) => (cnt(b) - cnt(a)) || (ownIn(b) - ownIn(a)) || (b - a));
  const singles = ranks.filter(r => cnt(r) === 1).sort((a, b) => (ownIn(b) - ownIn(a)) || (b - a));
  const open = singles.filter(r => left(r) > 0);                           // single cards that can still be paired
  const r1 = ranks[0], C = c => ({ c }), any = r => ({ r, s: -1 }), free = () => ({ r: -1, s: -1 });
  const ok = (miss, pic, alts, eg) => (miss <= toCome ? { miss, pic, alts: alts || [], eg: !!eg && miss > 0 } : null);
  const same = (r, n, max) => { const have = Math.min(max, cnt(r)), pic = byRank[r].slice(0, have).map(C); for (let i = have; i < max; i++) pic.push(any(r)); return pic; };
  if (r1 === undefined) return null;
  switch (kind) {
    case 0: return ok(0, hole.slice().sort((a, b) => b - a).map(C));
    case 1: {
      if (cnt(r1) >= 2) return ok(0, byRank[r1].slice(0, 2).map(C));
      const s = open.slice(0, 2);
      if (!s.length) return ok(2, [free(), free()], [], true);              // none of your cards can be paired any more: two new cards of one rank
      return ok(1, s.map(r => C(byRank[r][0])).concat([any(s[0])]), s.slice(1).map(any), open.length > 2);
    }
    case 2: {
      const pairs = ranks.filter(r => cnt(r) >= 2);
      if (pairs.length >= 2) return ok(0, byRank[pairs[0]].slice(0, 2).concat(byRank[pairs[1]].slice(0, 2)).map(C));
      if (pairs.length === 1) {
        const pic = byRank[pairs[0]].slice(0, 2).map(C), s = open.slice(0, 2);
        if (!s.length) return ok(2, pic.concat([free(), free()]));
        return ok(1, pic.concat(s.map(r => C(byRank[r][0])), [any(s[0])]), s.slice(1).map(any), open.length > 2);
      }
      if (open.length < 2) return null;
      return ok(2, [C(byRank[open[0]][0]), any(open[0]), C(byRank[open[1]][0]), any(open[1])], [], true);
    }
    case 3: {                                                               // the first rank that can still become three of a kind
      const r = ranks.find(x => left(x) >= 3 - Math.min(3, cnt(x)));
      return r === undefined ? null : ok(Math.max(0, 3 - cnt(r)), same(r, 0, 3), [], cnt(r) < 2 && ranks.length > 1);
    }
    case 7: {
      const r = ranks.find(x => left(x) >= 4 - cnt(x));
      return r === undefined ? null : ok(Math.max(0, 4 - cnt(r)), same(r, 0, 4), [], ranks.filter(x => cnt(x) === cnt(r)).length > 1);
    }
    case 6: {                                                               // a rank for the three and a rank for the pair, both still to be had, with the fewest cards missing
      const canT = x => left(x) >= 3 - Math.min(3, cnt(x)), canP = x => left(x) >= 2 - Math.min(2, cnt(x));
      let best = null;
      for (const a of ranks) { if (!canT(a)) continue; for (const b of ranks) { if (b === a || !canP(b)) continue; const miss = 3 - Math.min(3, cnt(a)) + 2 - Math.min(2, cnt(b)); if (!best || miss < best.miss) best = { a, b, miss }; } }
      if (!best) { const a = ranks.find(canT); return a === undefined ? null : ok(3 - Math.min(3, cnt(a)) + 2, same(a, 0, 3).concat([free(), free()])); }
      const n1 = Math.min(3, cnt(best.a));
      const alts = best.miss !== 1 ? [] : n1 === 2 ? (canT(best.b) ? [any(best.b)] : []) : open.filter(r => r !== best.b).slice(0, 1).map(any);
      return ok(best.miss, same(best.a, 0, 3).concat(same(best.b, 0, 2)), alts, best.miss > 1 || (n1 === 3 && open.length > 2));
    }
    case 5: {                                                               // the suit you hold most of, if enough of it can still come
      const suits = [0, 1, 2, 3].filter(su => bySuit[su].length).sort((x, y) => (bySuit[y].length - bySuit[x].length) || pref(bySuit[x][0], bySuit[y][0]));
      const bs = suits.find(su => leftS(su) >= 5 - Math.min(5, bySuit[su].length)); if (bs === undefined) return null;
      const have = Math.min(5, bySuit[bs].length), pic = bySuit[bs].slice(0, have).map(C);
      for (let i = have; i < 5; i++) pic.push({ r: -1, s: bs });
      return ok(5 - have, pic, [], bySuit.filter(x => x.length === bySuit[bs].length).length > 1);
    }
    case 4: case 8: {
      const cand = [];
      for (const s of (kind === 8 ? [0, 1, 2, 3] : [-1])) for (const [hi, w] of straightWindows(short)) {
        const got = w.map(r => { const cs = s < 0 ? byRank[r] : byRank[r].filter(c => (c & 3) === s); return cs.length ? cs[0] : -1; });
        if (w.some((r, i) => got[i] < 0 && (s < 0 ? left(r) < 1 : gone[r * 4 + s]))) continue;        // a card it needs is gone
        const n = got.filter(c => c >= 0).length, own = got.filter(c => c >= 0 && mine[c]).length;
        if (n) cand.push({ key: n * 1000 + own * 100 + hi, hi, w, got, s, n });       // most cards first, then most of your own, then the higher run
      }
      if (!cand.length) return null;
      cand.sort((a, b) => b.key - a.key);
      const best = cand[0], gap = x => x.w[x.got.indexOf(-1)];
      const pic = best.w.map((r, i) => (best.got[i] >= 0 ? C(best.got[i]) : { r, s: best.s })), alts = [];
      if (best.n === 4) for (const x of cand) if (x !== best && x.n === 4 && (x.s !== best.s || gap(x) !== gap(best)) && !alts.some(g => g.r === gap(x) && g.s === x.s)) alts.push({ r: gap(x), s: x.s });
      const res = ok(5 - best.n, pic, alts, best.n < 4 && cand.some(x => x !== best && x.n === best.n));
      if (res && kind === 8 && best.hi === 12) res.royal = true;
      return res;
    }
  }
  return null;
}
/* Omaha before the flop, where the numbers come from a small number of random boards and nothing is drawn: can four of a kind or a
   straight flush come at all? (The other kinds are frequent enough to be hit whenever they can come.) Exactly two of your cards and
   three from the table count. Four of a kind: you hold one or two cards of a rank and all its others are still out (with three of a rank
   in your hand the fourth alone cannot do it). A straight flush: a run of five in one suit of which you hold exactly two, because the
   other three must come from the table and cannot if one of them is in your hand. */
function omahaCan(kind, hole, dead) {
  const mine = new Uint8Array(52), off = new Uint8Array(52); for (const c of hole) mine[c] = 1; if (dead) for (const c of dead) off[c] = 1;
  if (kind === 7) { for (let r = 0; r < 13; r++) { let n = 0, d = 0; for (let s = 0; s < 4; s++) { n += mine[r * 4 + s]; d += off[r * 4 + s]; } if (n >= 1 && n <= 2 && d === 0) return true; } return false; }
  if (kind === 8) { for (let s = 0; s < 4; s++) for (const w of straightWindows(false)) { let n = 0, d = 0; for (const r of w[1]) { n += mine[r * 4 + s]; d += off[r * 4 + s]; } if (n === 2 && d === 0) return true; } return false; }
  return false;
}
const byRankSuit = (a, b) => ((b >> 2) - (a >> 2)) || ((a & 3) - (b & 3));      // the highest rank first; within a rank spades, hearts, diamonds, clubs
/* All of it together, strongest kind first: { toCome, exact, n, cur, rows, gone, unseen, up }.
   A row: { kind, p (how often you end with exactly this), now (you hold it already), miss, pic, alts, fit (how many single cards
   make it on the next card), cards (those cards, highest rank first), eg (the picture is one example), royal (the only straight flush
   that can still come is the royal flush) }.
   From the flop on a row also carries what the sum in your head needs (see headMath): one (how many single cards give exactly this kind on
   the next card, whatever `miss` says; for the hand you hold: how many leave it as it is), and with two cards to come pairs (how many
   pairs of cards end in exactly this kind) and first (how many different cards are part of such a pair).
   gone: kinds above the present one that can no longer come. up: how many single cards make more of the hand on the next card. */
function becomeInfo(variant, hole, board, dead, iters, rng) {
  const V = rulesOf(variant), short = V.deck === 36, two = V.use === 'two', toCome = Math.max(0, 5 - board.length);
  const track = two && board.length >= 3 ? [] : null;
  const firsts = toCome === 2 ? Array.from({ length: 9 }, () => new Uint8Array(52)) : null;
  const fk = finalKinds(variant, hole, board, dead, iters, rng, track, firsts);
  // Omaha before the flop: no hand of five exists yet. What you are sure of is a pair if two of your cards match (those two count, whatever comes), else nothing
  const cur = two && board.length < 3 ? (hole.some((c, i) => hole.some((d, j) => j > i && (c >> 2) === (d >> 2))) ? 1 : 0) : catId(variant, handScore(variant, hole, board));
  const fit = new Array(9).fill(0), eg1 = [], fits = [];
  if (toCome >= 1 && board.length >= 3) {
    const used = new Uint8Array(52);
    for (const c of hole) used[c] = 1; for (const c of board) used[c] = 1; if (dead) for (const c of dead) used[c] = 1;
    const nb = board.slice(); nb.push(0);
    for (let c = short ? 16 : 0; c < 52; c++) {
      if (used[c]) continue;
      nb[nb.length - 1] = c;
      const sc = handScore(variant, hole, nb), k = catId(variant, sc);
      fit[k]++; (fits[k] = fits[k] || []).push(c); if (!eg1[k] || sc > eg1[k].score) eg1[k] = { score: sc, add: [c] };
    }
  }
  const rows = [], gone = [], K = new Uint8Array(52);
  for (const c of hole) K[c] = 1; for (const c of board) K[c] = 1;
  const bestOf = pic => evalCards(pic.map(x => (x.c !== undefined ? x.c : x.r * 4 + x.s)), short);       // the five cards of an Omaha example
  const sw = k => (short ? (k === 5 ? 6 : k === 6 ? 5 : k) : k);            // short deck: a flush stands above a full house
  for (let st = 8; st >= 0; st--) {
    const kind = sw(st), p = fk.by[kind], now = kind === cur;
    if (st < sw(cur)) continue;
    let way = null, eg = false;
    if (!two) way = wayTo(kind, hole, board, short, toCome, dead);
    else if (board.length >= 3) {                                          // Omaha: one example found by trying the cards out
      const ex = now ? { add: [] } : (eg1[kind] || (track && track[kind] && toCome === 2 ? track[kind] : null));
      if (ex && (now || p > 0)) {
        const five = bestFive(variant, hole, board.concat(ex.add)).cards.slice().sort((a, b) => b - a);
        way = { miss: ex.add.length, pic: five.map(c => (K[c] ? { c } : { r: c >> 2, s: c & 3 })), alts: [] }; eg = ex.add.length > 0;
      }
    }
    // Counted exactly, nothing means gone. An estimate (before the flop) that never hit a kind proves nothing: with five cards still to come every
    // kind from the present one up can come, if need be from the table alone; in Omaha, where exactly two of your cards count, omahaCan says whether it can
    if (p <= 0 && !now) { if (fk.exact || (two && !omahaCan(kind, hole, dead))) { if (fk.exact) gone.push(kind); continue; } }
    // "Royal Flush" heads the row only where it is counted exactly and every straight flush that can still come is the royal one. Otherwise
    // (also before the flop, where the number is an estimate over all straight flushes) the row is a straight flush; a royal picture is then one example
    const top = kind === 8 && !!way && (two ? ((bestOf(way.pic) >> 16) & 15) === 12 : !!way.royal);
    const royal = top && fk.exact && fk.royal > 0 && fk.royal >= p - 1e-12;
    const row = { kind, p, now, miss: way ? way.miss : -1, pic: way ? way.pic : null, alts: way ? way.alts : [], fit: 0, cards: [], eg: eg || !!(way && way.eg) || (top && !royal && way.miss > 0 && !way.alts.length), royal };
    if (way && way.miss === 1) { row.fit = fit[kind]; row.cards = (fits[kind] || []).slice().sort(byRankSuit); }
    if (now && way) row.miss = 0;
    if (toCome >= 1 && board.length >= 3) {
      row.one = fit[kind];
      if (firsts) { row.pairs = fk.cnt[kind]; row.first = firsts[kind].reduce((a, x) => a + x, 0); }
    }
    rows.push(row);
  }
  return { toCome, exact: fk.exact, n: fk.n, cur, rows, gone, unseen: fk.unseen, up: toCome >= 1 && board.length >= 3 ? fk.unseen - fit[cur] : 0 };
}
/* Five Card Draw: what the cards you keep can become once the new ones have come. The same rows as becomeInfo gives, strongest first,
   with the numbers of drawOdds (`od`, if it is at hand already). `help`: with one new card, the single cards that lift the hand above
   what you hold now, by the kind they make ([{ cat, cards }], strongest first). */
function drawBecome(cards, discardIdx, od) {
  const keep = cards.filter((c, k) => !discardIdx.includes(k)), k = discardIdx.length, drop = discardIdx.map(i => cards[i]);
  od = od || drawOdds(cards, discardIdx);
  const fit = new Array(9).fill(0), by = {}, fits = [];
  if (k === 1) {
    const used = new Uint8Array(52); for (const c of cards) used[c] = 1;
    const h = keep.concat([0]);
    for (let c = 51; c >= 0; c--) {
      if (used[c]) continue;
      h[h.length - 1] = c; const kind = evalCards(h) >> 20;
      fit[kind]++; (fits[kind] = fits[kind] || []).push(c); if (kind > od.cur) (by[kind] = by[kind] || []).push(c);
    }
  }
  const rows = []; let cur = -1;
  for (let kind = 8; kind >= 0; kind--) {
    const p = od.byCat[kind], way = keep.length ? wayTo(kind, keep, [], false, k, drop) : null;      // the cards you swap cannot come back: no picture asks for one
    // Counted exactly, nothing means it cannot come. Estimated from random draws (four or five new cards), a kind that no draw hit stays in the
    // list as long as it can come; its share is then below what the estimate can show. Five new cards: every kind can come. Four: a straight, a flush,
    // a full house and a straight flush need the card you keep (wayTo knows whether a way is left); the others can come from the new cards alone
    if (!(p > 0) && (od.exact || (keep.length > 0 && !way && kind !== 7 && kind > 3))) continue;
    const now = p > 0 && cur < 0 && !!way && way.miss === 0;
    if (now) cur = kind;
    const row = { kind, p, now, miss: way ? way.miss : -1, pic: way ? way.pic : null, alts: way ? way.alts : [], fit: way && way.miss === 1 ? fit[kind] : 0, cards: way && way.miss === 1 ? (fits[kind] || []).slice().sort(byRankSuit) : [],
      eg: !!way && way.miss > 0 && (way.eg || k >= 2), royal: kind === 8 && !!(way && way.royal) && od.exact && od.royal > 0 && od.royal >= p - 1e-12 };      // as in becomeInfo
    if (k === 1) row.one = fit[kind];                                       // one new card: the same sum in your head as with one shared card to come
    rows.push(row);
  }
  const help = []; for (let kind = 8; kind >= 1; kind--) if (by[kind]) help.push({ cat: kind, cards: by[kind] });
  const U = 52 - cards.length;
  return { toCome: k, exact: od.exact, n: od.n, cur: Math.max(0, cur), rows, gone: [], unseen: U, up: k === 1 && cur >= 0 ? U - fit[cur] : 0, keep, drop, help };
}
/* The sum for your head, for one row of becomeInfo or drawBecome: what you would reckon at the table, and the exact figure it stands for.
   `deck`: 52 or 36 cards. An out is worth about 2 % for every card still to come (3 % with the short deck), because it is one of the
   `u` cards you cannot see. null where no such rule exists: before the flop, and with several new cards in Five Card Draw.
     { type: 'hit', n, per, u, next, river, end }     n single cards make this hand. next: the next card alone, { rule, exact }: the rule in percent
                                                      (n x per) and the exact share. river: both cards together, { rule, cut, est, ok, exact }, null
                                                      with one card to come. rule = n x per x 2; that runs high with many outs, so `cut` is taken off
                                                      (52 cards: from 9 outs what lies above 8; 36 cards: from 8 outs twice what lies above 7) and
                                                      est = rule - cut is the estimate. ok: false where even that is no use (more than 24 cards, or 18
                                                      with the short deck). exact: the chance that at least one of the n cards comes.
                                                      end: how often it ends as exactly this hand (the row's own number).
     { type: 'stay', ... }                            the hand you hold: the same sum for the n cards that make more of it. river.exact: how often
                                                      it ends as more, ways that need both cards included.
     { type: 'both', n1, n2, n2r, r1, r2, rule, exact }   both cards have to fit: n1 cards for the first step, after it on average n2 (n2r: rounded
                                                      for the sum, to a half where it is small; r1 = n1 x per, r2 = n2r x per, rule = r1 % of r2 %).
                                                      exact: the row's own number. */
const HEAD_MAX = { 52: 24, 36: 18 };
function headCut(n, deck) { return deck === 36 ? (n >= 8 ? 2 * (n - 7) : 0) : n >= 9 ? n - 8 : 0; }
function headMath(info, row, deck) {
  const u = info.unseen, per = deck === 36 ? 3 : 2, tc = info.toCome;
  if (!row || row.one === undefined || !(u > 1) || tc < 1 || tc > 2) return null;
  const sum = (type, n, endMore) => {
    const m = { type, n, per, u, next: { rule: n * per, exact: n / u }, river: null, end: row.p };
    if (tc === 2) {
      const rule = n * per * 2, cut = headCut(n, deck);
      m.river = { rule, cut, est: rule - cut, ok: n <= HEAD_MAX[deck === 36 ? 36 : 52], exact: endMore === undefined ? hitProb(n, u, 2) : endMore };
    }
    return m;
  };
  if (row.now) return sum('stay', info.up, tc === 2 ? 1 - row.p : undefined);
  if (row.one > 0) return sum('hit', row.one);
  if (tc === 2 && row.pairs > 0 && row.first > 0) {
    const n1 = row.first, n2 = 2 * row.pairs / n1, n2r = n2 < 2.75 ? Math.max(1, Math.round(n2 * 2) / 2) : Math.round(n2), r1 = n1 * per, r2 = n2r * per;
    return { type: 'both', n1, n2, n2r, r1, r2, per, u, rule: r1 * r2 / 100, exact: row.p };
  }
  return null;
}

/* Monte Carlo: how often does this hand win at showdown against nOpp random hands? (ties count as a share)
   The others hold as many cards as you do. `rng` lets the computer players draw from the game's own numbers.
   `dead`: cards you know are gone (your own, thrown away or swapped): nobody is dealt them. */
function simEquity(variant, hole, board, nOpp, iters, rng, dead) {
  const V = rulesOf(variant), hs = hole.length, R = rng || Math.random;
  const used = new Uint8Array(52);
  for (const c of hole) used[c] = 1; for (const c of board) used[c] = 1; if (dead) for (const c of dead) used[c] = 1;
  const deck = []; for (let c = V.deck === 36 ? 16 : 0; c < 52; c++) if (!used[c]) deck.push(c);
  const U = deck.length, bl = board.length, toCome = V.board ? 5 - bl : 0;
  while (toCome + nOpp * hs > U) nOpp--;
  if (nOpp <= 0) return 1;
  const need = toCome + nOpp * hs;
  const full = board.slice(); for (let i = 0; i < toCome; i++) full.push(0);
  const oh = new Array(hs);
  let win = 0;
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < need; i++) { const j = i + ((R() * (U - i)) | 0); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    let k = 0;
    for (let b = bl; b < bl + toCome; b++) full[b] = deck[k++];
    const mine = handScore(variant, hole, full);
    let lost = false, ties = 0;
    for (let o = 0; o < nOpp; o++) {
      for (let h = 0; h < hs; h++) oh[h] = deck[k++];
      const os = handScore(variant, oh, full);
      if (os > mine) { lost = true; break; }
      if (os === mine) ties++;
    }
    if (!lost) win += 1 / (ties + 1);
  }
  return win / iters;
}

/* ---------- starting hands ---------- */
// Chen formula: a quick point score for two hole cards.
function chen(c1, c2) {
  let a = c1 >> 2, b = c2 >> 2; if (a < b) { const t = a; a = b; b = t; }
  const pts = r => (r === 12 ? 10 : r === 11 ? 8 : r === 10 ? 7 : r === 9 ? 6 : (r + 2) / 2);
  let s = pts(a);
  if (a === b) return Math.ceil(Math.max(5, s * 2));
  if ((c1 & 3) === (c2 & 3)) s += 2;
  const gap = a - b - 1;
  s -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (gap <= 1 && a < 10) s += 1;
  return Math.ceil(s);
}
// The same sum in its parts, for showing how the number comes about: [what, points, detail].
function chenParts(c1, c2) {
  let a = c1 >> 2, b = c2 >> 2; if (a < b) { const t = a; a = b; b = t; }
  const pts = r => (r === 12 ? 10 : r === 11 ? 8 : r === 10 ? 7 : r === 9 ? 6 : (r + 2) / 2), parts = [['high', pts(a), a]];
  if (a === b) { const d = Math.max(5, pts(a) * 2); parts.push(['pair', d - pts(a), a]); return { parts, sum: Math.ceil(d), raw: d }; }
  let s = pts(a);
  if ((c1 & 3) === (c2 & 3)) { parts.push(['suited', 2, 0]); s += 2; }
  const gap = a - b - 1, pen = gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (pen) { parts.push(['gap', -pen, gap]); s -= pen; }
  if (gap <= 1 && a < 10) { parts.push(['close', 1, gap]); s += 1; }
  return { parts, sum: Math.ceil(s), raw: s };
}
function holeTag(c1, c2) {
  let a = c1 >> 2, b = c2 >> 2; if (a < b) { const t = a; a = b; b = t; }
  const ch = r => (r === 8 ? 'T' : RANK_CH[r]);
  return a === b ? ch(a) + ch(b) : ch(a) + ch(b) + ((c1 & 3) === (c2 & 3) ? 's' : 'o');
}
// Rough strength of four or five Omaha hole cards: pairs, suits, connected ranks, high cards.
function omahaPre(cards) {
  const n = cards.length, rs = cards.map(c => c >> 2), cnt = {}, sc = [0, 0, 0, 0], sTop = [-1, -1, -1, -1];
  let s = 0;
  cards.forEach(c => { cnt[c >> 2] = (cnt[c >> 2] || 0) + 1; sc[c & 3]++; if ((c >> 2) > sTop[c & 3]) sTop[c & 3] = c >> 2; });
  for (const r in cnt) { const k = cnt[r]; if (k === 2) s += 4 + r * 0.4; else if (k >= 3) s -= 2; }
  for (let i = 0; i < 4; i++) { if (sc[i] === 2) s += 2 + (sTop[i] === 12 ? 1.5 : sTop[i] / 12); else if (sc[i] === 3) s += 1.5; else if (sc[i] >= 4) s += 0.5; }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const g = Math.abs(rs[i] - rs[j]);
    if (g === 1) s += 1.2; else if (g === 2) s += 0.8; else if (g === 3) s += 0.4;
  }
  for (const r of rs) if (r >= 8) s += (r - 7) * 0.5;
  return s;
}
const OM_STRONG = 14, OM_PLAY = 10;      // four cards: about the top 12 % and the top 32 % of random hands
const OM5_STRONG = 19.2, OM5_PLAY = 14.6; // five cards: the same shares
function omahaMarks(n) { return n >= 5 ? [OM5_STRONG, OM5_PLAY] : [OM_STRONG, OM_PLAY]; }
// Two, three or four own cards in a game where the best two count in the end: the best pair of cards, plus a little for choice.
// With three or four cards everybody finds something, so the bar moves up (1 and 3 points) to keep the same share of hands playable.
function preScore(cards) {
  let best = -1, bp = PAIRS[2][0], extra = 0, pair = false;
  for (const h of PAIRS[cards.length]) {
    const s = chen(cards[h[0]], cards[h[1]]);
    if ((cards[h[0]] >> 2) === (cards[h[1]] >> 2)) pair = true;
    if (s > best) { if (best >= 8) extra++; best = s; bp = h; } else if (s >= 8) extra++;
  }
  const off = cards.length === 3 ? 1 : cards.length >= 4 ? 3 : 0;
  return { score: best + Math.min(1.5, extra * 0.5) - off, raw: best, tag: holeTag(cards[bp[0]], cards[bp[1]]), pair, keep: bp };
}

/* ---------- Five Card Draw helpers ---------- */
// What to throw away. Returns positions in `cards` plus the reason.
function drawPlan(cards) {
  const s = evalCards(cards), cat = s >> 20, idx = [0, 1, 2, 3, 4];
  if (cat >= 4) return { discard: [], kind: 'pat' };
  const cnt = {}; for (const c of cards) cnt[c >> 2] = (cnt[c >> 2] || 0) + 1;
  if (cat === 3) return { discard: idx.filter(k => cnt[cards[k] >> 2] !== 3), kind: 'trips' };
  if (cat === 2) return { discard: idx.filter(k => cnt[cards[k] >> 2] !== 2), kind: 'twopair' };
  if (cat === 1) return { discard: idx.filter(k => cnt[cards[k] >> 2] !== 2), kind: 'pair' };
  const sc = [0, 0, 0, 0]; for (const c of cards) sc[c & 3]++;
  const fs = sc.indexOf(4);
  if (fs >= 0) return { discard: idx.filter(k => (cards[k] & 3) !== fs), kind: 'flush' };
  const rs = cards.map(c => c >> 2);
  for (let lo = 8; lo >= 0; lo--) {                      // four in a row, open at both ends (2-3-4-5 is open: ace or six)
    const run = [lo, lo + 1, lo + 2, lo + 3];
    if (run.every(r => rs.includes(r))) return { discard: idx.filter(k => !run.includes(rs[k])), kind: 'straight' };
  }
  const order = idx.slice().sort((x, y) => rs[y] - rs[x]);
  let keep = order.filter(k => rs[k] >= 9).slice(0, 2);
  if (!keep.length) keep = [order[0]];
  return { discard: idx.filter(k => !keep.includes(k)), kind: 'high' };
}
function drawStrength(cards) {
  const s = evalCards(cards), cat = s >> 20, r = (s >> 16) & 15;
  if (cat >= 4) return 9 + (cat - 4) * 0.3;
  if (cat === 3) return 8;
  if (cat === 2) return 6.5 + r / 24;
  if (cat === 1) return r >= 9 ? 5 + (r - 9) * 0.3 : 2.5 + r * 0.2;
  const k = drawPlan(cards).kind;
  if (k === 'flush' || k === 'straight') return 3.2;
  return r >= 12 ? 1.2 : 0.5;
}
// Final hand after throwing away the cards at `discardIdx` and drawing as many new ones.
function drawOdds(cards, discardIdx) {
  const keep = cards.filter((c, k) => !discardIdx.includes(k)), k = discardIdx.length;
  const cur = evalCards(cards) >> 20, by = new Array(9).fill(0);
  const royalOf = sc => ((sc >> 20) === 8 && ((sc >> 16) & 15) === 12 ? 1 : 0); let royal = 0;
  if (k === 0) { by[cur] = 1; return { n: 1, exact: true, byCat: by, royal: royalOf(evalCards(cards)), improve: 0, cur, outs: 0 }; }
  const used = new Uint8Array(52); for (const c of cards) used[c] = 1;
  const deck = []; for (let c = 0; c < 52; c++) if (!used[c]) deck.push(c);
  const U = deck.length, h = keep.slice(); for (let i = 0; i < k; i++) h.push(0);
  const base = keep.length; let n = 0;
  if (k <= 3) {
    const rec = (start, depth) => {
      if (depth === k) { const sc = evalCards(h); by[sc >> 20]++; royal += royalOf(sc); n++; return; }
      for (let i = start; i < U; i++) { h[base + depth] = deck[i]; rec(i + 1, depth + 1); }
    };
    rec(0, 0);
  } else {
    for (n = 0; n < 40000; n++) {
      for (let i = 0; i < k; i++) { const j = i + ((Math.random() * (U - i)) | 0); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; h[base + i] = deck[i]; }
      const sc = evalCards(h); by[sc >> 20]++; royal += royalOf(sc);
    }
  }
  let imp = 0; for (let c = cur + 1; c < 9; c++) imp += by[c];
  return { n, exact: k <= 3, byCat: by.map(x => x / n), royal: royal / n, improve: imp / n, cur, outs: k === 1 ? imp : 0 };
}

function startInfo(variant, cards) {
  const V = rulesOf(variant);
  if (!V.board) { const s = drawStrength(cards); return { score: s, tag: '', cls: s >= 5 ? 'strong' : s >= 2.5 ? 'play' : 'weak' }; }
  if (V.use === 'two') { const s = omahaPre(cards), m = omahaMarks(cards.length); return { score: s, tag: '', cls: s >= m[0] ? 'strong' : s >= m[1] ? 'play' : 'weak' }; }
  const ps = preScore(cards);
  return { score: ps.score, raw: ps.raw, tag: ps.tag, cls: ps.score >= 10 ? 'strong' : (ps.score >= 7 || (ps.pair && cards.length === 2)) ? 'play' : 'weak' };
}
/* Which own cards to keep when the rest must go (Crazy Pineapple: three cards, Irish: four).
   Every pair of cards is played out against random hands; the best one stays. */
function tossPlan(variant, hole, board, nOpp, iters, rng) {
  const opts = [];
  for (const h of PAIRS[hole.length]) {
    const cards = [hole[h[0]], hole[h[1]]], out = hole.filter((c, k) => k !== h[0] && k !== h[1]);      // the cards that go with this choice cannot come back
    opts.push({ keep: h, cards, eq: simEquity(variant, cards, board, Math.max(1, nOpp), iters, rng, out), score: handScore(variant, cards, board) });
  }
  opts.sort((x, y) => (y.eq - x.eq) || (y.score - x.score));
  const keep = opts[0].keep, discard = [];
  for (let k = 0; k < hole.length; k++) if (k !== keep[0] && k !== keep[1]) discard.push(k);
  return { keep, discard, options: opts };
}

/* =====================================================================
   GAME FLOW
   ===================================================================== */
/* voice: how this player talks at the table (the lines live with the other words).
   P acid politeness, O observations, C chivvying, D mock definitions, S sweet then not, R house rules, N nervous. */
const BOTS = [
  { name: 'Anna',  type: 'tag',     tight: 0.75, aggr: 0.75, bluff: 0.25, station: 0.0, voice: 'P' },
  { name: 'Ben',   type: 'station', tight: 0.25, aggr: 0.20, bluff: 0.10, station: 0.9, voice: 'O' },
  { name: 'Fatma', type: 'lag',     tight: 0.30, aggr: 0.85, bluff: 0.70, station: 0.2, voice: 'C' },
  { name: 'David', type: 'rock',    tight: 0.90, aggr: 0.30, bluff: 0.05, station: 0.0, voice: 'D' },
  { name: 'Clara', type: 'solid',   tight: 0.50, aggr: 0.55, bluff: 0.30, station: 0.2, voice: 'S' },
  { name: 'Emre',  type: 'tag',     tight: 0.65, aggr: 0.70, bluff: 0.35, station: 0.1, voice: 'R' },
  { name: 'Greta', type: 'station', tight: 0.35, aggr: 0.35, bluff: 0.15, station: 0.6, voice: 'N' }
];
function mkPlayer(id, name, hero, stack, style) {
  return { id, name, hero, stack, style, buyins: 1, extra: 0, cards: [], folded: false, allIn: false, bet: 0, total: 0, acted: false,
    last: '', lastAmt: 0, drew: -1, show: false, score: -1, best: null, won: 0, start: stack, invested: 0, gone: [], dealt: [] };     // gone: own cards thrown away or swapped in this hand; dealt: the cards the hand began with
}
/* cfg: variant, n, sb, bb, buyin, heroName, and optionally level (0 easy, 1 medium, 2 hard) and seed. */
function createGame(cfg) {
  const V = rulesOf(cfg.variant);
  const players = [mkPlayer(0, cfg.heroName, true, cfg.buyin, cfg.heroStyle || null)];
  for (let i = 1; i < cfg.n; i++) players.push(mkPlayer(i, BOTS[i - 1].name, false, cfg.buyin, BOTS[i - 1]));
  const G = { variant: VARIANTS[cfg.variant] ? cfg.variant : 'holdem', limit: V.limit, sb: cfg.sb, bb: cfg.bb, unit: cfg.sb, buyin: cfg.buyin,
    level: cfg.level === undefined ? 1 : cfg.level, rs: (cfg.seed === undefined ? rand32() : cfg.seed) | 0, fair: cfg.seed === undefined,
    players, button: 0, handNo: 0, phase: 'idle', board: [], deck: [], street: 0, toAct: -1, tick: 0,
    currentBet: 0, minRaise: cfg.bb, raises: 0, log: [], result: null, drawIdx: -1, drawQueue: [], tossed: false, pfr: -1, sbPos: -1, bbPos: -1 };
  G.button = (rnd(G) * cfg.n) | 0;
  return G;
}
function potTotal(G) { let s = 0; for (const p of G.players) s += p.total; return s; }
function liveCount(G) { let c = 0; for (const p of G.players) if (!p.folded) c++; return c; }
function commit(p, amt) { amt = Math.min(amt, p.stack); p.stack -= amt; p.bet += amt; p.total += amt; if (p.stack === 0) p.allIn = true; return amt; }
function seatOffset(G, i) { const n = G.players.length; return (i - G.button + n) % n; }
function posKey(G, i) {
  const n = G.players.length, d = seatOffset(G, i);
  if (n === 2) return d === 0 ? 'sb' : 'bb';
  if (d === 0) return 'btn'; if (d === 1) return 'sb'; if (d === 2) return 'bb'; if (d === 3) return 'utg';
  return d === n - 1 ? 'co' : 'mp';
}
function posClass(G, i) {
  const k = posKey(G, i);
  if (k === 'btn' || k === 'co') return 'late';
  if (k === 'sb' || k === 'bb') return 'blind';
  if (k === 'utg') return 'early';
  return (G.players.length >= 7 && seatOffset(G, i) === 4) ? 'early' : 'middle';
}

function startHand(G) {
  const P = G.players, n = P.length;
  for (const p of P) if (!p.hero && p.stack < G.bb) { p.stack = G.buyin; p.buyins++; G.log.push({ t: 'rebuy', i: p.id }); }
  const V = rulesOf(G.variant);
  G.handNo++; G.board = []; G.result = null; G.street = 0; G.raises = 0; G.drawIdx = -1; G.drawQueue = []; G.tossed = false; G.pfr = -1; G.tick = 0;
  for (const p of P) {
    p.cards = []; p.folded = false; p.allIn = false; p.bet = 0; p.total = 0; p.acted = false; p.last = ''; p.lastAmt = 0;
    p.drew = -1; p.show = false; p.score = -1; p.best = null; p.won = 0; p.start = p.stack; p.invested = 0; p.gone = []; p.dealt = [];
  }
  G.button = (G.button + 1) % n;
  if (G.fair) { G.rs = rand32() | 0; G.deck = fairShuffle(freshDeck(V.deck)); }   // a new hand owes nothing to the one before
  else G.deck = shuffle(freshDeck(V.deck), () => rnd(G));
  G.sbPos = n === 2 ? G.button : (G.button + 1) % n;
  G.bbPos = (G.sbPos + 1) % n;
  G.log.push({ t: 'hand', n: G.handNo });
  for (const [pos, amt, kind] of [[G.sbPos, G.sb, 'sb'], [G.bbPos, G.bb, 'bb']]) {
    const p = P[pos], paid = commit(p, amt); p.last = kind; p.lastAmt = paid;
    G.log.push({ t: 'blind', i: pos, kind, amt: paid });
  }
  G.currentBet = G.bb; G.minRaise = G.bb;
  const hc = V.hole;
  for (let r = 0; r < hc; r++) for (let k = 1; k <= n; k++) P[(G.button + k) % n].cards.push(G.deck.pop());
  for (const p of P) { p.cards.sort((a, b) => b - a); p.dealt = p.cards.slice(); }      // dealt: for looking back at the hand once it is over
  for (const p of P) if (p.stack === 0 && p.total === 0) { p.folded = true; p.last = 'fold'; }   // no chips, no hand
  G.phase = 'betting';
  G.toAct = bettingDone(G) ? -1 : nextToAct(G, G.bbPos);
}

function needsAct(G, p) { return !p.folded && !p.allIn && (p.bet < G.currentBet || !p.acted); }
function nextToAct(G, from) {
  const n = G.players.length;
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (needsAct(G, G.players[i])) return i; }
  return -1;
}
function bettingDone(G) {
  let live = 0, actors = 0, pending = 0, lone = null;
  for (const p of G.players) {
    if (p.folded) continue;
    live++;
    if (!p.allIn) { actors++; lone = p; if (p.bet < G.currentBet || !p.acted) pending++; }
  }
  if (live <= 1 || actors === 0) return true;
  if (actors === 1 && lone.bet >= G.currentBet) return true;      // nobody left to bet against
  return pending === 0;
}
// What player i may do right now.
function legal(G, i) {
  const p = G.players[i];
  const diff = Math.max(0, G.currentBet - p.bet), toCall = Math.min(diff, p.stack);
  let others = 0; for (const q of G.players) if (q !== p && !q.folded && !q.allIn) others++;
  const allInTo = p.bet + p.stack;
  const locked = p.acted && p.bet < G.currentBet;                 // only a short all-in came back around: no re-raise
  const canRaise = p.stack > diff && others > 0 && !locked;
  let minTo = G.currentBet === 0 ? G.bb : G.currentBet + G.minRaise;
  let maxTo = allInTo, capped = false;
  if (G.limit === 'pot') maxTo = Math.min(allInTo, G.currentBet + potTotal(G) + diff);
  if (G.limit === 'fixed') {                                       // set sizes: one big blind early, two later; four bets a round
    const size = G.bb * (G.street >= 2 ? 2 : 1), made = G.raises + (G.street === 0 ? 1 : 0);
    minTo = maxTo = Math.min(allInTo, G.currentBet + size);
    capped = made >= 4;
  }
  minTo = Math.min(minTo, maxTo);
  return { toCall, canCheck: diff === 0, canRaise: canRaise && !capped, minTo, maxTo, allInTo, locked, capped: capped && canRaise };
}
function act(G, i, a) {
  const p = G.players[i], L = legal(G, i);
  let type = a.type;
  if (type === 'raise' && (!L.canRaise || !(a.to > G.currentBet))) type = L.toCall > 0 ? 'call' : 'check';
  if (type === 'check' && L.toCall > 0) type = 'fold';
  if (type === 'fold' && L.canCheck) type = 'check';
  if (type === 'call' && L.toCall === 0) type = 'check';
  const ev = { t: 'act', i, a: type, amt: 0, allin: false, pot: potTotal(G), owe: L.toCall, put: 0 };      // pot, owe: before the move; put: what the move put in
  if (type === 'fold') { p.folded = true; p.last = 'fold'; }
  else if (type === 'check') { p.last = 'check'; }
  else if (type === 'call') { ev.amt = ev.put = commit(p, L.toCall); p.last = p.allIn ? 'allin' : 'call'; ev.allin = p.allIn; }
  else {
    let to = Math.round(a.to / G.unit) * G.unit;
    to = Math.max(L.minTo, Math.min(L.maxTo, to));
    const prev = G.currentBet, inc = to - prev;
    ev.put = commit(p, to - p.bet);
    if (inc >= G.minRaise) { G.minRaise = inc; for (const q of G.players) if (q !== p) q.acted = false; }
    G.currentBet = to; G.raises++;
    ev.a = prev === 0 ? 'bet' : 'raise'; ev.amt = to; ev.allin = p.allIn;
    p.last = p.allIn ? 'allin' : ev.a;
    if (G.street === 0) G.pfr = i;
  }
  p.acted = true; p.lastAmt = ev.amt;
  if (a.why) ev.why = a.why;                                        // a computer player: which line of its reasoning decided (see botAct)
  G.log.push(ev);
  return ev;
}
function afterAction(G) {
  if (liveCount(G) === 1) { finishUncontested(G); return; }
  G.toAct = bettingDone(G) ? -1 : nextToAct(G, G.toAct);
}
// Money nobody could match goes back to the bettor.
function returnUncalled(G) {
  let top = null, second = 0;
  for (const p of G.players) {
    if (!top || p.total > top.total) { if (top && top.total > second) second = top.total; top = p; }
    else if (p.total > second) second = p.total;
  }
  const ex = top.total - second;
  if (ex > 0 && !top.folded) {
    top.total -= ex; top.bet = Math.max(0, top.bet - ex); top.stack += ex; top.allIn = false;
    G.log.push({ t: 'refund', i: top.id, amt: ex });
  }
}
function endHand(G) {
  for (const p of G.players) { p.invested = p.total; p.total = 0; p.bet = 0; }
  G.phase = 'over'; G.toAct = -1; G.drawIdx = -1;
}
function finishUncontested(G) {
  returnUncalled(G);
  const w = G.players.find(p => !p.folded), amt = potTotal(G);
  w.stack += amt; w.won = amt;
  G.result = { showdown: false, pots: [{ amt, winners: [w.id], score: -1, el: [w.id] }], order: [w.id] };
  G.log.push({ t: 'win', i: w.id, amt, score: -1 });
  endHand(G);
}
function nextStreet(G) {
  returnUncalled(G);
  for (const p of G.players) { p.bet = 0; p.acted = false; if (p.last !== 'fold' && p.last !== 'allin' && p.last !== 'toss') p.last = ''; }
  G.currentBet = 0; G.minRaise = G.bb; G.raises = 0;
  const n = G.players.length, V = rulesOf(G.variant);
  if (!V.board) {
    if (G.street !== 0) return showdown(G);
    G.phase = 'draw'; G.drawQueue = [];
    for (let k = 1; k <= n; k++) { const i = (G.button + k) % n; if (!G.players[i].folded) G.drawQueue.push(i); }
    G.drawIdx = G.drawQueue[0]; G.toAct = -1;
    G.log.push({ t: 'street', s: 'draw', cards: [] });
    return;
  }
  if (V.toss && G.street === 1 && !G.tossed) {                     // after the betting on the flop everyone throws cards away
    G.phase = 'toss'; G.drawQueue = [];
    for (let k = 1; k <= n; k++) { const i = (G.button + k) % n; if (!G.players[i].folded) G.drawQueue.push(i); }
    G.drawIdx = G.drawQueue[0]; G.toAct = -1;
    G.log.push({ t: 'street', s: 'toss', cards: [] });
    return;
  }
  if (G.street >= 3) return showdown(G);
  G.street++;
  const k = G.street === 1 ? 3 : 1;
  for (let j = 0; j < k; j++) G.board.push(G.deck.pop());
  G.log.push({ t: 'street', s: G.street, cards: G.board.slice(-k) });
  G.toAct = bettingDone(G) ? -1 : nextToAct(G, G.button);
}
// Crazy Pineapple and Irish: throw away the cards at `discardIdx` (as many as the game asks for), nothing comes back.
function doToss(G, i, discardIdx) {
  const p = G.players[i], need = rulesOf(G.variant).toss, idx = [];
  for (const k of discardIdx) if (k >= 0 && k < p.cards.length && !idx.includes(k) && idx.length < need) idx.push(k);
  for (let k = p.cards.length - 1; idx.length < need && k >= 0; k--) if (!idx.includes(k)) idx.push(k);   // too few named: the lowest go
  p.gone = (p.gone || []).concat(p.cards.filter((c, k) => idx.includes(k)));                // the player knows: these cannot come any more
  p.cards = p.cards.filter((c, k) => !idx.includes(k)); p.drew = idx.length; p.last = 'toss'; p.lastAmt = idx.length;
  G.log.push({ t: 'toss', i, n: idx.length });
  G.drawQueue.shift();
  if (G.drawQueue.length) { G.drawIdx = G.drawQueue[0]; return; }
  G.drawIdx = -1; G.tossed = true; G.phase = 'betting';
  nextStreet(G);
}
function doDraw(G, i, discardIdx) {
  const p = G.players[i], keep = [], disc = [];
  p.cards.forEach((c, k) => (discardIdx.includes(k) ? disc : keep).push(c));
  for (let j = 0; j < disc.length; j++) {
    if (G.deck.length === 0) {                                     // deck used up: reshuffle everything that is out of play
      const busy = new Uint8Array(52);
      for (const q of G.players) if (!q.folded && q !== p) for (const c of q.cards) busy[c] = 1;
      for (const c of keep) busy[c] = 1; for (const c of disc) busy[c] = 1;
      G.deck = shuffle(freshDeck().filter(c => !busy[c]), () => rnd(G));
      for (const q of G.players) if (q !== p) q.gone = [];        // what the others gave away is back in the deck
    }
    keep.push(G.deck.pop());
  }
  p.cards = keep.sort((a, b) => b - a); p.drew = disc.length; p.last = 'draw'; p.lastAmt = disc.length; p.gone = (p.gone || []).concat(disc);
  G.log.push({ t: 'draw', i, n: disc.length });
  G.drawQueue.shift();
  if (G.drawQueue.length) { G.drawIdx = G.drawQueue[0]; return; }
  G.drawIdx = -1; G.street = 1; G.phase = 'betting';
  G.log.push({ t: 'street', s: 'postdraw', cards: [] });
  G.toAct = bettingDone(G) ? -1 : nextToAct(G, G.button);
}
function buildPots(G) {
  const P = G.players;
  const levels = [...new Set(P.filter(p => !p.folded && p.total > 0).map(p => p.total))].sort((a, b) => a - b);
  const pots = []; let prev = 0;
  for (const lv of levels) {
    let amt = 0; for (const p of P) amt += Math.max(0, Math.min(p.total, lv) - prev);
    const el = []; P.forEach((p, i) => { if (!p.folded && p.total >= lv) el.push(i); });
    if (amt > 0) {
      const last = pots[pots.length - 1];
      if (last && last.el.join() === el.join()) last.amt += amt; else pots.push({ amt, el });
    }
    prev = lv;
  }
  let extra = 0; for (const p of P) extra += Math.max(0, p.total - prev);
  if (extra > 0 && pots.length) pots[pots.length - 1].amt += extra;
  return pots;
}
function showdown(G) {
  const P = G.players, n = P.length;
  for (const p of P) if (!p.folded) { const b = bestFive(G.variant, p.cards, G.board); p.score = b.score; p.best = b.cards; p.show = true; }
  const res = [];
  for (const pot of buildPots(G)) {
    let best = -1; for (const i of pot.el) if (P[i].score > best) best = P[i].score;
    const ws = [];
    for (let k = 1; k <= n; k++) { const i = (G.button + k) % n; if (pot.el.includes(i) && P[i].score === best) ws.push(i); }
    const share = Math.floor(pot.amt / G.unit / ws.length) * G.unit, rem = pot.amt - share * ws.length;
    ws.forEach((i, k) => { const x = share + (k === 0 ? rem : 0); P[i].stack += x; P[i].won += x; });
    res.push({ amt: pot.amt, winners: ws, score: best, el: pot.el });
  }
  const order = P.filter(p => !p.folded).sort((a, b) => b.score - a.score).map(p => p.id);
  G.result = { showdown: true, pots: res, order };
  for (const p of P) if (p.won > 0) G.log.push({ t: 'win', i: p.id, amt: p.won, score: p.score });
  endHand(G);
}

/* =====================================================================
   COMPUTER PLAYERS
   ===================================================================== */
/* Every decision carries its reason (why.k), so that the hand can be looked back on once it is over:
     before the flop / before the draw   open (strong cards, raised first), openLight (good cards, raised first anyway), steal (late seat, nobody in),
                                         limp (called the blind), free (checked, it cost nothing), re, reAll (raised a raise), callRaise (paid for a raise),
                                         cheap (Five Card Draw: a weak hand, a small price, several players in)
     nobody has bet                      value, thin (a good hand bets), cbet (bets again after raising before the flop), semi (bets a draw),
                                         bluff (bets a hand below the average), probe (bets a middling hand); strongCheck, okCheck, weakCheck
     facing a bet                        raiseValue, raiseDraw, raiseBluff; odds (called: its own estimate lay above the price), loose (called although it lay below);
                                         Five Card Draw: solid (called with a good hand), cheap (a middling hand against a small bet)
   why.eq: the player's own rough estimate of its chance to win at that moment (where it made one). The reason is only written down; it changes no decision.
   How good they are is a setting: 0 easy, 1 medium, 2 hard. Medium is the plain personality.
   Easy players call too much, rarely raise or bluff, and misjudge their cards more.
   Hard players judge more exactly, give up weak hands against real pressure, bet again after raising before the flop,
   push their draws and steal blinds from late seats. The personalities stay recognisable at every level. */
function botStyle(G, p) {
  const s = p.style, lv = p.lv !== undefined ? p.lv : G.level;
  if (lv === 0) return { tight: s.tight * 0.7, aggr: s.aggr * 0.6, bluff: s.bluff * 0.4, station: Math.min(1, s.station + 0.35), noise: 1.8, sims: 0.5, lv };
  if (lv === 2) return { tight: 0.42 + s.tight * 0.4, aggr: Math.max(0.55, s.aggr), bluff: Math.min(0.45, Math.max(0.2, s.bluff)), station: s.station * 0.35, noise: 0.5, sims: 2.2, lv };
  return { tight: s.tight, aggr: s.aggr, bluff: s.bluff, station: s.station, noise: 1, sims: 1, lv: 1 };
}
function botAct(G, i) {
  const V = rulesOf(G.variant), was = RNG;
  RNG = () => rnd(G);
  let a;
  try {
    if (!V.board) a = botDrawBet(G, i);
    else if (G.street === 0) a = V.use === 'two' ? botPreOmaha(G, i) : botPreHoldem(G, i);
    else a = botPost(G, i);
  } finally { RNG = was; }
  const L = legal(G, i);
  if (a.type === 'raise') {
    if (!L.canRaise) a = { type: L.toCall > 0 ? 'call' : 'check' };
    else {
      let to = Math.round(a.to / G.unit) * G.unit;
      if (G.limit === 'no' && to >= L.allInTo * 0.85) to = L.allInTo;
      a.to = Math.max(L.minTo, Math.min(L.maxTo, to));
    }
  }
  if (a.type === 'call' && L.toCall === 0) a = { type: 'check' };
  if (a.type === 'check' && L.toCall > 0) a = { type: 'fold' };
  if (a.type === 'fold' && L.canCheck) a = { type: 'check' };
  return a;
}
// Which cards a computer player throws away in Crazy Pineapple and Irish.
function botToss(G, i) {
  const p = G.players[i], st = botStyle(G, p), was = RNG;
  RNG = () => rnd(G);
  try { return tossPlan(G.variant, p.cards, G.board, liveCount(G) - 1, Math.round(50 * st.sims), RNG).discard; } finally { RNG = was; }
}
function botPreHoldem(G, i) {
  const p = G.players[i], st = botStyle(G, p), L = legal(G, i), pc = posClass(G, i);
  const v = preScore(p.cards).score + (RNG() - 0.5) * 1.6 * st.noise + (pc === 'late' ? 1.5 : pc === 'early' ? -1 : 0) - (st.tight - 0.5) * 4;
  const bbs = G.currentBet / G.bb, press = L.toCall / Math.max(1, p.stack);
  if (G.raises === 0) {
    let limpers = 0; for (const q of G.players) if (!q.folded && q.bet === G.bb && q.id !== G.bbPos) limpers++;
    const steal = st.lv === 2 && pc === 'late' && limpers === 0 && v >= 6 && RNG() < 0.6;       // nobody in yet, late seat: take the blinds
    const top = v >= 9.5, lively = !top && v >= 7.5 && RNG() < st.aggr * 0.5;
    if (top || lively || steal)
      return { type: 'raise', to: G.bb * (2.5 + limpers + (RNG() < 0.3 ? 0.5 : 0)), why: { k: top ? 'open' : lively ? 'openLight' : 'steal' } };
    if (v >= 6 - st.station * 1.5) return { type: L.toCall > 0 ? 'call' : 'check', why: { k: L.toCall > 0 ? 'limp' : 'free' } };
    return L.toCall > 0 ? { type: 'fold' } : { type: 'check', why: { k: 'free' } };
  }
  const top = v >= 12.5, lively = !top && v >= 11 && RNG() < st.aggr * 0.5;
  if (top || lively) {
    if (G.raises >= 3 || press > 0.35) return { type: 'raise', to: L.allInTo, why: { k: 'reAll' } };
    return { type: 'raise', to: G.currentBet * 3, why: { k: 're' } };
  }
  let need = bbs <= 4 ? 8 : bbs <= 10 ? 10 : 12;
  need -= st.station * 2; if (pc === 'blind') need -= 0.5;
  if (st.lv === 2 && G.raises >= 2) need += 1;                      // a raise and a re-raise: only the real hands go on
  if (press > 0.4) need = Math.max(need, 11.5);
  return v >= need ? { type: 'call', why: { k: 'callRaise' } } : { type: L.toCall > 0 ? 'fold' : 'check' };
}
function botPreOmaha(G, i) {
  const p = G.players[i], st = botStyle(G, p), L = legal(G, i), pc = posClass(G, i), m = omahaMarks(p.cards.length), STRONG = m[0], PLAY = m[1];
  const v = omahaPre(p.cards) + (RNG() - 0.5) * 2 * st.noise + (pc === 'late' ? 1.2 : pc === 'early' ? -0.8 : 0) - (st.tight - 0.5) * 5;
  const bbs = G.currentBet / G.bb, press = L.toCall / Math.max(1, p.stack);
  if (G.raises === 0) {
    const top = v >= STRONG + 1, lively = !top && v >= STRONG - 2 && RNG() < st.aggr * 0.4;
    if (top || lively) return { type: 'raise', to: G.bb * 3.5, why: { k: top ? 'open' : 'openLight' } };
    if (v >= PLAY - st.station * 2) return { type: L.toCall > 0 ? 'call' : 'check', why: { k: L.toCall > 0 ? 'limp' : 'free' } };
    return L.toCall > 0 ? { type: 'fold' } : { type: 'check', why: { k: 'free' } };
  }
  if (v >= STRONG + 6 || (v >= STRONG + 3 && RNG() < st.aggr * 0.4)) return { type: 'raise', to: L.maxTo, why: { k: 're' } };
  let need = bbs <= 4 ? PLAY + 1 : bbs <= 12 ? STRONG : STRONG + 4;
  need -= st.station * 2; if (pc === 'blind') need -= 0.5;
  if (press > 0.4) need = Math.max(need, STRONG + 3);
  return v >= need ? { type: 'call', why: { k: 'callRaise' } } : { type: L.toCall > 0 ? 'fold' : 'check' };
}
function botPost(G, i) {
  const p = G.players[i], st = botStyle(G, p), L = legal(G, i), V = rulesOf(G.variant), hard = st.lv === 2;
  const nOpp = liveCount(G) - 1;
  const base = V.use === 'two' ? (p.cards.length >= 5 ? 28 : 40) : p.cards.length > 2 ? 70 : 140;
  const eq = simEquity(G.variant, p.cards, G.board, nOpp, Math.max(20, Math.round(base * st.sims)), RNG, p.gone);
  const pot = potTotal(G), rel = eq * (nOpp + 1), river = G.street === 3;
  let draw = 0;                                                    // hard players know when they hold a real draw
  if (hard && !river && p.cards.length === 2) draw = analyzeOuts(G.variant, p.cards, G.board, p.gone).strong;
  const est = Math.round(eq * 1000) / 1000;                         // for the record: what this player took its chance to be
  if (L.toCall === 0) {
    let pb, tier;                                                   // tier: 1 a strong hand, 2 a good one, 3 neither
    if (eq > 0.72 || (rel > 2.1 && eq > 0.45)) { pb = 0.55 + 0.4 * st.aggr; tier = 1; }
    else if (eq > 0.52 || rel > 1.5) { pb = 0.2 + 0.45 * st.aggr; tier = 2; }
    else { pb = st.bluff * (nOpp <= 1 ? 0.4 : nOpp === 2 ? 0.2 : 0.08); tier = 3; }
    const again = hard && G.street === 1 && G.pfr === i && nOpp <= 2;
    if (hard) {
      if (again) pb = Math.max(pb, 0.62);                                          // bet again after raising before the flop
      if (draw >= 8) pb = Math.max(pb, 0.45);                                      // bet the draw
      if (river && nOpp === 1 && eq > 0.6) pb = Math.max(pb, 0.7);                 // bet good hands for value on the river
    }
    if (L.canRaise && RNG() < pb) return { type: 'raise', to: p.bet + Math.max(G.bb, pot * (0.4 + 0.4 * RNG())),
      why: { k: tier === 1 ? 'value' : tier === 2 ? 'thin' : draw >= 8 ? 'semi' : again ? 'cbet' : rel < 1 ? 'bluff' : 'probe', eq: est } };
    return { type: 'check', why: { k: tier === 1 ? 'strongCheck' : tier === 2 ? 'okCheck' : 'weakCheck', eq: est } };
  }
  const odds = L.toCall / (pot + L.toCall);
  const betFrac = L.toCall / Math.max(G.bb, pot - L.toCall);
  const eqAdj = eq - 0.07 * Math.min(1.5, betFrac) - (G.raises >= 2 ? (hard ? 0.13 : 0.08) : 0);
  const margin = 0.04 + 0.1 * st.tight - 0.12 * st.station;
  const press = L.toCall / Math.max(1, p.stack);
  if ((eq > 0.8 || (rel > 2.6 && eq > 0.6)) && L.canRaise && RNG() < 0.3 + 0.5 * st.aggr)
    return { type: 'raise', to: G.currentBet + (pot + L.toCall) * (0.6 + 0.4 * RNG()), why: { k: 'raiseValue', eq: est } };
  if (hard && draw >= 12 && L.canRaise && press < 0.3 && RNG() < 0.35) return { type: 'raise', to: G.currentBet + (pot + L.toCall) * 0.75, why: { k: 'raiseDraw', eq: est } };
  if (eqAdj > odds + margin && !(press > 0.5 && eq < 0.5)) return { type: 'call', why: { k: eq > odds ? 'odds' : 'loose', eq: est } };      // loose: the price lay above its own estimate, and it called all the same (the players who rarely give up)
  if (L.canRaise && !river && RNG() < st.bluff * 0.05) return { type: 'raise', to: G.currentBet + (pot + L.toCall) * 0.7, why: { k: 'raiseBluff', eq: est } };
  return { type: 'fold' };
}
function botDrawBet(G, i) {
  const p = G.players[i], st = botStyle(G, p), L = legal(G, i);
  const v = drawStrength(p.cards) + (RNG() - 0.5) * 1.2 * st.noise - (st.tight - 0.5) * 1.5;
  const pot = potTotal(G), bbs = G.currentBet / G.bb, nOpp = liveCount(G) - 1;
  if (G.street === 0) {
    if (G.raises === 0) {
      const top = v >= 5.2, lively = !top && v >= 4 && RNG() < st.aggr * 0.4;
      if (top || lively) return { type: 'raise', to: G.bb * 3, why: { k: top ? 'open' : 'openLight' } };
      if (v >= 2.8 - st.station) return { type: L.toCall > 0 ? 'call' : 'check', why: { k: L.toCall > 0 ? 'limp' : 'free' } };
      return L.toCall > 0 ? { type: 'fold' } : { type: 'check', why: { k: 'free' } };
    }
    if (v >= 7.5) return { type: 'raise', to: G.currentBet * 3, why: { k: 're' } };
    const need = (bbs <= 4 ? 4.6 : 6.3) - st.station;
    if (v >= need || (v >= 3 && bbs <= 3 && nOpp >= 2)) return { type: 'call', why: { k: v >= need ? 'callRaise' : 'cheap' } };
    return { type: L.toCall > 0 ? 'fold' : 'check' };
  }
  if (L.toCall === 0) {
    const tier = v >= 6.3 ? 1 : v >= 5 ? 2 : 3;
    let pb = v >= 6.3 ? 0.5 + 0.4 * st.aggr : v >= 5 ? 0.25 * st.aggr + 0.1 : st.bluff * (p.drew === 1 ? 0.3 : 0.12);
    if (L.canRaise && RNG() < pb) return { type: 'raise', to: Math.max(G.bb, pot * (0.5 + 0.3 * RNG())), why: { k: tier === 1 ? 'value' : tier === 2 ? 'thin' : 'bluff' } };
    return { type: 'check', why: { k: tier === 1 ? 'strongCheck' : tier === 2 ? 'okCheck' : 'weakCheck' } };
  }
  const betFrac = L.toCall / Math.max(G.bb, pot - L.toCall);
  if (v >= 8 && L.canRaise && RNG() < 0.4 + 0.4 * st.aggr) return { type: 'raise', to: G.currentBet + (pot + L.toCall) * 0.8, why: { k: 'raiseValue' } };
  if (v >= 6 - st.station) return { type: 'call', why: { k: 'solid' } };
  if (v >= 4.8 - st.station && betFrac <= 0.5) return { type: 'call', why: { k: 'cheap' } };
  return { type: 'fold' };
}

/* =====================================================================
   LOOKING BACK at a hand that is over
   ===================================================================== */
/* handStory(G) tells the hand from its log and from what every player held.
     stages  [{ key, fresh, board, in, pot }]   key: pre, flop, turn, river (games with shared cards), d1, d2 (Five Card Draw: before and after the draw)
                                                fresh: the shared cards that came with the stage; board: all of them so far;
                                                in: who was still in when it began; pot: what lay in the pot then
     end     who was still in when the hand ended, in the order of the seats
     of(i)   player i at each of these stages: [{ key, in, cards, dead, moves }]
               cards: what the player held then (before throwing cards away or swapping: the cards that were dealt); dead: own cards given away before
               moves: [{ k: 'blind', kind, amt } | { k: 'act', a, amt, put, pot, owe, allin, why, vs } | { k: 'toss' | 'draw', n, out, got }], in order
   Only for a hand that is over: before that it would give the hidden cards away. */
function handStory(G) {
  const V = rulesOf(G.variant), P = G.players, moved = new Set();
  for (const e of G.log) if (e.t === 'act' || e.t === 'blind') moved.add(e.i);
  const first = p => (p.dealt && p.dealt.length ? p.dealt : p.cards);
  const live = new Set(); for (const p of P) if (first(p).length > 0 && (!p.folded || moved.has(p.id))) live.add(p.id);      // folded without a move: had no chips and got no hand
  const stages = [{ key: V.board ? 'pre' : 'd1', fresh: [], board: [], in: [...live], pot: 0 }];
  const moves = P.map(() => [[]]), late = P.map(() => -1);          // late[i]: from this stage on player i holds the cards of the end
  let pot = 0, board = [];
  for (const e of G.log) {
    const k = stages.length - 1;
    if (e.t === 'blind') { pot += e.amt; moves[e.i][k].push({ k: 'blind', kind: e.kind, amt: e.amt }); }
    else if (e.t === 'act') {
      moves[e.i][k].push({ k: 'act', a: e.a, amt: e.amt, put: e.put || 0, pot: e.pot || 0, owe: e.owe || 0, allin: !!e.allin, why: e.why || null, vs: live.size - 1 });      // vs: opponents still in at that moment
      pot += e.put || 0; if (e.a === 'fold') live.delete(e.i);
    } else if (e.t === 'refund') pot -= e.amt;
    else if (e.t === 'toss' || e.t === 'draw') {
      const p = P[e.i], d = first(p);
      moves[e.i][k].push({ k: e.t, n: e.n, out: d.filter(c => !p.cards.includes(c)), got: p.cards.filter(c => !d.includes(c)) });
      late[e.i] = k + 1;
    } else if (e.t === 'street' && (e.s === 1 || e.s === 2 || e.s === 3 || e.s === 'postdraw')) {
      board = board.concat(e.cards);
      stages.push({ key: e.s === 'postdraw' ? 'd2' : ['', 'flop', 'turn', 'river'][e.s], fresh: e.cards.slice(), board: board.slice(), in: [...live], pot });
      for (const m of moves) m.push([]);
    }
  }
  const of = i => {
    const p = P[i];
    return stages.map((st, k) => {                                // whoever never gave a card away holds the same cards from the first stage to the last
      const before = late[i] >= 0 && k < late[i];
      return { key: st.key, in: st.in.includes(i), cards: (before ? first(p) : p.cards).slice(), dead: late[i] >= 0 && !before ? (p.gone || []).slice() : [], moves: moves[i][k] };
    });
  };
  return { stages, end: [...live].sort((a, b) => a - b), of };
}
/* How the chance to win of player i stood at stage k of the story, as that player could reckon it then: own cards against random cards for
   everyone who was still in (the figure the page shows beside your own cards). Returns { nOpp, eq }; null where the player was out, or alone.
   The random numbers are the hand's own (seeded by the hand, the seat and the stage): the same hand always gives the same figures. */
function storyChance(G, story, i, k, iters) {
  const st = story.stages[k], me = story.of(i)[k], nOpp = st.in.length - 1;
  if (!me.in || nOpp < 1) return null;
  const V = rulesOf(G.variant), it = iters || (V.use === 'two' ? (me.cards.length >= 5 ? 320 : 700) : me.cards.length > 2 ? 1500 : 5000);
  let seed = (Math.imul(G.handNo | 0, 7919) + Math.imul(i + 1, 104729) + Math.imul(k + 1, 1299709)) | 0;
  for (const c of me.cards) seed = (Math.imul(seed, 31) + c + 1) | 0;
  const R = () => { let t = (seed = (seed + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { nOpp, eq: simEquity(G.variant, me.cards, st.board, nOpp, it, R, me.dead) };
}

/* =====================================================================
   PRACTICE TASKS (random situations for the drills)
   ===================================================================== */
const _dk = freshDeck();
function dealSome(k) {
  for (let i = 0; i < k; i++) { const j = i + ((Math.random() * (52 - i)) | 0); const t = _dk[i]; _dk[i] = _dk[j]; _dk[j] = t; }
  return _dk.slice(0, k);
}
function matchKind(kind, an, nBoard) {
  const g = {}; for (const x of an.groups) g[x.cat] = x.cards.length;
  const keys = Object.keys(g).map(Number);
  const only = (...cats) => keys.length === cats.length && cats.every(c => c in g);
  switch (kind) {
    case 'flush': return only(5) && g[5] === 9;
    case 'oesd': return only(4) && g[4] === 8;
    case 'gutshot': return only(4) && g[4] === 4;
    case 'combo': return only(5, 4) && g[5] === 9 && g[4] === 6;
    case 'overcards': return only(1) && g[1] === 6;
    case 'set': return only(3) && g[3] === 2;
    case 'pairup': return only(2, 3) && g[2] === 3 && g[3] === 2;
    case 'twopair': return only(6) && g[6] === 4;
    case 'trips': return only(6, 7) && g[7] === 1 && an.total === (nBoard === 3 ? 7 : 10);
  }
  return false;
}
const DRAW_KINDS = ['flush', 'oesd', 'gutshot', 'combo', 'overcards', 'set', 'pairup', 'twopair', 'trips'];
function genOutsScenario(kind, nBoard) {
  const want = kind === 'twopair' ? 2 : kind === 'trips' ? 3 : (kind === 'set' || kind === 'pairup') ? 1 : 0;
  for (let t = 0; t < 400000; t++) {
    const d = dealSome(2 + nBoard);
    if ((evalCards(d) >> 20) !== want) continue;
    const pp = (d[0] >> 2) === (d[1] >> 2);
    if (kind === 'set' && !pp) continue;
    if (kind === 'pairup' && pp) continue;
    if (kind === 'flush' || kind === 'combo') { const sc = [0, 0, 0, 0]; for (const c of d) sc[c & 3]++; if (Math.max(sc[0], sc[1], sc[2], sc[3]) !== 4) continue; }
    const hole = [d[0], d[1]].sort((a, b) => b - a), board = d.slice(2);
    const an = analyzeOuts('holdem', hole, board);
    if (matchKind(kind, an, nBoard)) return { kind, hole, board, an };
  }
  return null;
}
function genHandName() {
  const weights = [1, 2, 2, 2, 2, 2, 2, 1, 0.5]; let r = Math.random() * 14.5, target = 0;
  for (let c = 0; c < 9; c++) { r -= weights[c]; if (r <= 0) { target = c; break; } }
  for (let t = 0; t < 400000; t++) {
    const d = dealSome(7), s = evalCards(d);
    if ((s >> 20) === target) return { hole: [d[0], d[1]].sort((a, b) => b - a), board: d.slice(2), score: s, best: bestFive('holdem', [d[0], d[1]], d.slice(2)).cards };
  }
  const d = dealSome(7);
  return { hole: [d[0], d[1]], board: d.slice(2), score: evalCards(d), best: bestFive('holdem', [d[0], d[1]], d.slice(2)).cards };
}
function genWhoWins() {
  const close = Math.random() < 0.45;
  for (let t = 0; t < 20000; t++) {
    const d = dealSome(9), a = [d[0], d[1]].sort((x, y) => y - x), b = [d[2], d[3]].sort((x, y) => y - x), board = d.slice(4);
    const fa = bestFive('holdem', a, board), fb = bestFive('holdem', b, board);
    const ca = fa.score >> 20, cb = fb.score >> 20;
    if (Math.max(ca, cb) < 1) continue;
    if (close && ca !== cb) continue;
    return { a, b, board, fa, fb, winner: fa.score > fb.score ? 'a' : fb.score > fa.score ? 'b' : 'split' };
  }
  return null;
}
function genPotOdds(unit) {
  const kinds = ['flush', 'oesd', 'gutshot', 'combo', 'overcards'], fr = [0.2, 0.25, 1 / 3, 0.5, 2 / 3, 1];
  for (let t = 0; t < 200; t++) {
    const kind = kinds[(Math.random() * kinds.length) | 0];
    const sc = genOutsScenario(kind, 4); if (!sc) continue;
    const pot = unit * (10 + ((Math.random() * 50) | 0));
    const bet = Math.max(unit, Math.round(pot * fr[(Math.random() * fr.length) | 0] / unit) * unit);
    const need = bet / (pot + 2 * bet), have = hitProb(sc.an.total, sc.an.unseen, 1);
    if (Math.abs(need - have) < 0.03) continue;
    return { hole: sc.hole, board: sc.board, an: sc.an, kind, pot, bet, need, have, call: have > need };
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RANK_CH, VARIANTS, VARIANT_KEYS, rulesOf, freshDeck, shuffle, rnd, parseCards, evalCards, catId, handScore, bestFive, hitProb, ruleOfThumb,
    analyzeOuts, simEquity, omahaCan, chen, holeTag, omahaPre, omahaMarks, preScore, tossPlan, drawPlan, drawStrength, drawOdds, startInfo, BOTS, createGame, potTotal,
    liveCount, posKey, posClass, startHand, legal, act, afterAction, nextStreet, doDraw, doToss, buildPots, botAct, botToss, botStyle, handStory, storyChance, genOutsScenario,
    genHandName, genWhoWins, genPotOdds, DRAW_KINDS, bettingDone, OM_STRONG, OM_PLAY, OM5_STRONG, OM5_PLAY,
    rand32, randBelow, fairShuffle, flopOuts, flopOutCards, freqOf, chenParts, finalKinds, straightWindows, wayTo, becomeInfo, drawBecome, headMath, headCut, HEAD_MAX };
}
