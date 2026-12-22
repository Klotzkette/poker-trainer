const E = require('../src/engine.js');
const assert = require('assert');
const pc = E.parseCards, ev = s => E.evalCards(pc(s)), cat = s => ev(s) >> 20;
let t0 = Date.now();
// ---- 1. evaluator spot checks
assert.strictEqual(cat('As Ks Qs Js Ts'), 8); assert.strictEqual((ev('As Ks Qs Js Ts') >> 16) & 15, 12);
assert.strictEqual(cat('5h 4h 3h 2h Ah'), 8); assert.strictEqual((ev('5h 4h 3h 2h Ah') >> 16) & 15, 3);
assert.strictEqual(cat('Ah 2d 3c 4s 5h 9d Kc'), 4);
assert.strictEqual(cat('Qh Kd Ac 2s 3h 9d 8c'), 0);
assert.strictEqual(cat('Qh Qd Qc Qs 3h 9d 8c'), 7);
assert.strictEqual(cat('Kh Kd Kc 4s 4h 9d 8c'), 6);
assert.strictEqual(cat('Kh Kd Kc 4s 4h 4d 8c'), 6);
assert.strictEqual(cat('Ad Jd 8d 6d 2d 9c 9s'), 5);
assert.strictEqual(cat('9c 8d 7s 6h 5c Ah Ad'), 4);
assert.strictEqual(cat('8s 8h 8d Kc 3s 2d 5h'), 3);
assert.strictEqual(cat('Js Jd 4h 4c As 2d 2h'), 2);
assert.strictEqual(cat('Ts Th Ad 8c 3s 2d 5h'), 1);
const order = ['As Jd 9h 6c 3s', 'Ts Th Ad 8c 3s', 'Js Jd 4h 4c As', '8s 8h 8d Kc 3s', '9c 8d 7s 6h 5c', 'Ad Jd 8d 6d 2d', 'Kh Kd Kc 4s 4h', 'Qh Qd Qc Qs 3h', '9h 8h 7h 6h 5h', 'As Ks Qs Js Ts'];
for (let i = 1; i < order.length; i++) assert(ev(order[i]) > ev(order[i - 1]), 'order ' + i);
assert(ev('As Ad Kh 7c 2d') > ev('Ac Ah Qh 7d 2s'), 'kicker');
assert(ev('Kh Kd Kc 4s 4h') > ev('Qh Qd Qc As Ah'), 'FH trips first');
assert(ev('Js Jd 4h 4c As 2d 2h') === ev('Js Jd 4h 4c As'), 'three pairs -> best two + kicker');
assert.strictEqual(ev('As Kd Qh Jc 9s'), ev('Ah Kc Qd Js 9h'), 'suits do not rank');
// omaha: exactly two hole cards
assert.strictEqual(E.handScore('omaha', pc('As 2d 3c 4h'), pc('Ks Qs Js Ts 5d')) >> 20, 0);
assert.strictEqual(E.handScore('omaha', pc('As Ks Qd Jd'), pc('Ts 9s 8s 7s 2c')) >> 20, 5);
assert.strictEqual(E.handScore('holdem', pc('As 2d'), pc('Ks Qs Js Ts 5d')) >> 20, 8);
assert.strictEqual(E.bestFive('omaha', pc('Ah Ad 7c 2s'), pc('As Kd Kh 9c 3d')).score >> 20, 6);
console.log('1 evaluator ok');

// ---- 2. exact 5-card counts
{
  const cnt = new Array(9).fill(0); let royal = 0; const h = [0, 0, 0, 0, 0];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) for (let d = c + 1; d < 52; d++) for (let e = d + 1; e < 52; e++) {
    h[0] = a; h[1] = b; h[2] = c; h[3] = d; h[4] = e; const s = E.evalCards(h); cnt[s >> 20]++; if ((s >> 20) === 8 && ((s >> 16) & 15) === 12) royal++;
  }
  assert.deepStrictEqual(cnt, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]); assert.strictEqual(royal, 4);
  console.log('2 five-card counts exact ok', cnt.join(' '));
}
// ---- 2b. 7-card frequencies by sampling
{
  const exact7 = [23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584].map(x => x / 133784560);
  const N = 1500000, cnt = new Array(9).fill(0), d = E.freshDeck();
  for (let it = 0; it < N; it++) {
    for (let i = 0; i < 7; i++) { const j = i + ((Math.random() * (52 - i)) | 0); const t = d[i]; d[i] = d[j]; d[j] = t; }
    cnt[E.evalCards(d.slice(0, 7)) >> 20]++;
  }
  for (let c = 0; c < 9; c++) { const p = cnt[c] / N, se = Math.sqrt(exact7[c] * (1 - exact7[c]) / N); assert(Math.abs(p - exact7[c]) < 4.5 * se + 1e-6, 'freq7 cat ' + c + ' ' + p + ' vs ' + exact7[c]); }
  console.log('2b seven-card frequencies ok', cnt.map(x => (100 * x / N).toFixed(3)).join(' '));
}
// ---- 3. outs
const ao = (h, b, v = 'holdem') => E.analyzeOuts(v, pc(h), pc(b));
const grp = an => an.groups.map(g => g.cat + ':' + g.cards.length).join(',') + (an.side.length ? ' side ' + an.side.map(g => g.cat + ':' + g.cards.length).join(',') : '');
const cases = [
  ['8h 5h', 'Kh 9h 2c', '5:9', 9], ['Jc Ts', 'Qh 9d 2c', '4:8', 8], ['Jc Ts', 'Kh 9d 2c', '4:4', 4], ['5c 6s', '8h 9d Kc', '4:4', 4],
  ['8h 9h', '6h 7c Kh', '5:9,4:6', 15], ['As Kd', 'Qh 7c 2d', '1:6', 6], ['7s 7d', 'Kh 7c 2d', '7:1,6:6', 7], ['Ks Qs', 'Kh 7c 2d', '3:2,2:3', 5],
  ['As Ad', 'Kh 7c 2d', '3:2', 2], ['Ks 7s', 'Kh 7c 2d', '6:4', 4], ['Ah 7h', 'Kh 7c 2h', '5:9,3:2,2:3', 14], ['Ah Kh', 'Qh 7h 2h', '', 0],
  ['5s 5d', 'Kh 9c 2d', '3:2', 2], ['As Qs', '7h 7d 2c', '2:6', 6], ['7s 7d', 'Kh 7c 2d 9s', '7:1,6:9', 10], ['8h 5h', 'Kh 9h 2c 3s', '5:9', 9],
  ['Kh Td', '9d 7d 8d', '8:2,5:7,4:6 side 1:5', 15], ['Kc 7h', 'Ts Qh Jd', '4:8 side 1:3', 8], ['Ah Kh', 'Qh 7h 2c', '5:9 side 1:6', 9]
];
for (const [h, b, g, tot] of cases) { const an = ao(h, b); assert.strictEqual(grp(an), g, h + ' | ' + b + ' -> ' + grp(an)); assert.strictEqual(an.total, tot); }
assert.strictEqual(ao('8h 5h', 'Kh 9h 2c').unseen, 47); assert.strictEqual(ao('8h 5h', 'Kh 9h 2c 3s').unseen, 46);
const near = (a, b, e = 5e-4) => assert(Math.abs(a - b) < e, a + ' vs ' + b);
near(E.hitProb(9, 46, 1), 0.19565); near(E.hitProb(9, 47, 2), 0.34968); near(E.hitProb(15, 47, 2), 0.54117); near(E.hitProb(8, 46, 1), 0.17391); near(E.hitProb(4, 46, 1), 0.08696);
near(E.hitProb(8, 47, 2), 0.31452); near(E.hitProb(4, 47, 2), 0.16466); near(E.hitProb(2, 47, 2), 0.08418); near(E.hitProb(6, 47, 2), 0.24144);
console.log('3 outs ok; omaha sample:', grp(ao('Ah Kh 9c 8c', 'Qh 7h 2d', 'omaha')));
// ---- 4. equity sanity
const eq = (h, b, n, v = 'holdem', it = 40000) => E.simEquity(v, pc(h), b ? pc(b) : [], n, it);
const e1 = eq('As Ad', '', 1), e2 = eq('7c 2d', '', 1), e3 = eq('As Ad', '', 5), e4 = eq('As Ks', '', 1), e5 = eq('8h 9h', '6h 7c Kh', 1);
console.log('4 equity AA v1', e1.toFixed(3), '72o v1', e2.toFixed(3), 'AA v5', e3.toFixed(3), 'AKs v1', e4.toFixed(3), 'combo draw v1', e5.toFixed(3));
near(e1, 0.852, 0.012); near(e2, 0.346, 0.012); near(e3, 0.494, 0.015); near(e4, 0.67, 0.012);
// chen
assert.strictEqual(E.chen(...pc('As Ad')), 20); assert.strictEqual(E.chen(...pc('As Ks')), 12); assert.strictEqual(E.chen(...pc('As Kd')), 10);
assert.strictEqual(E.chen(...pc('7c 2d')), -1); assert.strictEqual(E.chen(...pc('Js Ts')), 9); assert.strictEqual(E.chen(...pc('2s 2d')), 5); assert.strictEqual(E.holeTag(...pc('Ts As')), 'ATs');
// draw
assert.deepStrictEqual(E.drawPlan(pc('Ks Kd 9h 4c 2s')).discard.length, 3); assert.strictEqual(E.drawPlan(pc('Kh 9h 7h 2h 4c')).kind, 'flush');
assert.strictEqual(E.drawPlan(pc('9s 8d 7h 6c Ks')).kind, 'straight'); assert.strictEqual(E.drawPlan(pc('As Kd Qh Jc 3s')).kind, 'high'); assert.strictEqual(E.drawPlan(pc('5s 4d 3h 2c Ks')).kind, 'straight');
const d1 = E.drawOdds(pc('Kh 9h 7h 2h 4c'), [4]); near(d1.improve, (9 + 12) / 47, 1e-9);   // 9 flush + 12 pair cards
const d2 = E.drawOdds(pc('Ks Kd 9h 4c 2s'), [2, 3, 4]); console.log('  pair draw3 improve', d2.improve.toFixed(4), 'n', d2.n, d2.byCat.map(x => x.toFixed(4)).join(' '));
near(d2.improve, 0.2871, 0.001);
const d3 = E.drawOdds(pc('Ks Kd 9h 9c 2s'), [4]); near(d3.improve, 4 / 47, 1e-9);
const d4 = E.drawOdds(pc('Ks Kd Kh 9c 2s'), [3, 4]); near(d4.improve, 0.1036, 0.001);
console.log('4b chen/draw ok');

// ---- 5. full games
function playHand(G, policy, stats) {
  const hero = G.players[0]; if (hero.stack < G.bb) { hero.stack = G.buyin; hero.buyins++; }
  E.startHand(G);
  const total0 = G.players.reduce((s, p) => s + p.start, 0);
  let guard = 0;
  const check = () => { let s = 0; for (const p of G.players) { s += p.stack + p.total; assert(p.stack >= 0, 'neg stack'); assert(p.stack % G.unit === 0, 'unit'); } assert.strictEqual(s, total0, 'chips conserved'); };
  check();
  /* what a player threw away or swapped is remembered (p.gone) and is nowhere in play: not in the deck, on the table or in a live hand */
  for (const p of G.players) assert.deepStrictEqual(p.gone, [], 'a new hand starts with nothing given away');
  const goneOk = () => { const live = new Set(G.deck.concat(G.board)); for (const q of G.players) if (!q.folded) for (const c of q.cards) live.add(c); for (const q of G.players) for (const c of q.gone) assert(!live.has(c), 'a card that was given away is in play'); };
  while (G.phase !== 'over') {
    if (++guard > 3000) throw new Error('endless hand');
    if (G.phase === 'draw') { const p = G.players[G.drawIdx]; assert(!p.folded); let dis = E.drawPlan(p.cards).discard; if (policy === 'fuzz') { dis = [0, 1, 2, 3, 4].filter(() => Math.random() < 0.5); } const old = p.cards.slice(), di = G.drawIdx; E.doDraw(G, di, dis); assert.strictEqual(p.cards.length, 5); assert.deepStrictEqual(p.gone.slice().sort(), old.filter((c, k) => dis.includes(k)).sort(), 'the swapped cards are remembered'); goneOk(); if (stats) stats.swapped = (stats.swapped || 0) + p.gone.length; assert.strictEqual(new Set(G.players.filter(q => !q.folded).flatMap(q => q.cards)).size, 5 * E.liveCount(G)); continue; }
    if (G.phase === 'toss') {
      const p = G.players[G.drawIdx], V = E.rulesOf(G.variant); assert(!p.folded && V.toss && G.street === 1 && G.board.length === 3, 'toss state'); assert.strictEqual(p.cards.length, V.hole);
      let dis = E.botToss(G, G.drawIdx); assert.strictEqual(dis.length, V.toss);
      if (policy === 'fuzz') { const r = Math.random(); if (r < 0.3) dis = []; else if (r < 0.5) dis = [0, 0, 9, -1]; else if (r < 0.7) dis = [0, 1, 2, 3]; }
      const old = p.cards.slice(); E.doToss(G, G.drawIdx, dis); assert.strictEqual(p.cards.length, 2, 'two cards left after the toss'); assert.deepStrictEqual(p.gone.slice().sort(), old.filter(c => !p.cards.includes(c)).sort(), 'the cards thrown away are remembered'); assert.strictEqual(p.gone.length, V.toss); goneOk(); if (stats) stats.toss = (stats.toss || 0) + 1; check(); continue;
    }
    if (G.toAct === -1) { E.nextStreet(G); check(); continue; }
    const i = G.toAct, p = G.players[i]; assert(!p.folded && !p.allIn, 'actor state');
    let a;
    if (policy === 'fuzz' && Math.random() < 0.6) {
      const L = E.legal(G, i), r = Math.random();
      if (r < 0.2) a = { type: 'fold' }; else if (r < 0.55) a = { type: L.toCall > 0 ? 'call' : 'check' };
      else if (r < 0.85) a = { type: 'raise', to: L.minTo + Math.random() * (L.maxTo - L.minTo) }; else a = { type: 'raise', to: L.allInTo };
    } else a = E.botAct(G, i);
    const pre = G.street === 0 && G.phase === 'betting';
    const L0 = E.legal(G, i), cur0 = G.currentBet, pot0 = E.potTotal(G), bet0 = p.bet, raises0 = G.raises;
    const evn = E.act(G, i, a);
    if (evn.a === 'bet' || evn.a === 'raise') {
      assert(L0.canRaise, 'raised although not allowed'); assert(evn.amt <= L0.maxTo && (evn.amt >= L0.minTo || p.allIn), 'raise outside the limits');
      if (G.limit === 'pot') assert(evn.amt <= cur0 + pot0 + Math.max(0, cur0 - bet0), 'more than the pot');
      if (G.limit === 'fixed') {
        const size = G.bb * (G.street >= 2 ? 2 : 1); assert(evn.amt - cur0 === size || p.allIn, 'fixed limit: wrong size ' + (evn.amt - cur0) + ' vs ' + size);
        assert(raises0 + (G.street === 0 ? 1 : 0) < 4, 'fixed limit: more than four bets');
      }
    }
    if (stats && pre && (evn.a === 'call' || evn.a === 'raise' || evn.a === 'bet')) stats.vpip[i].add(G.handNo);
    if (stats && evn.allin) stats.allin++;
    E.afterAction(G); check();
  }
  let s = 0; for (const p of G.players) s += p.stack; assert.strictEqual(s, total0, 'chips conserved at end');
  { const V = E.rulesOf(G.variant), seen = G.board.concat(G.players.filter(q => V.board || !q.folded).flatMap(q => q.cards)); assert.strictEqual(new Set(seen).size, seen.length, 'a card twice'); for (const c of seen) assert(c >= (V.deck === 36 ? 16 : 0) && c < 52, 'card outside the deck'); if (G.result.showdown && V.board) { assert.strictEqual(G.board.length, 5); for (const q of G.players) if (!q.folded) { assert.strictEqual(q.cards.length, V.toss ? 2 : V.hole, 'cards at showdown'); assert.strictEqual(q.best.length, 5); if (V.use === 'two') assert.strictEqual(q.best.filter(c => q.cards.includes(c)).length, 2, 'omaha: exactly two own cards'); } } }
  assert(G.result && G.result.pots.length >= 1);
  const won = G.players.reduce((x, p) => x + p.won, 0), inv = G.players.reduce((x, p) => x + p.invested, 0); assert.strictEqual(won, inv, 'won == invested');
  if (stats) { stats.hands++; if (G.result.showdown) stats.sd++; stats.pot += won / G.bb; if (G.result.pots.length > 1) stats.side++; if (G.result.pots.some(p => p.winners.length > 1)) stats.split++; }
}
assert.deepStrictEqual(E.VARIANT_KEYS, ['holdem', 'limit', 'short', 'pineapple', 'irish', 'omaha', 'omaha5', 'draw']);
for (const variant of E.VARIANT_KEYS) for (const policy of ['bots', 'fuzz']) for (const level of (policy === 'bots' ? [1, 0, 2] : [1])) {
  const agg = { hands: 0, sd: 0, pot: 0, side: 0, split: 0, allin: 0, toss: 0 }; let vp = {};
  const two = E.rulesOf(variant).use === 'two', t5 = Date.now();
  for (let n = 4; n <= 8; n++) {
    const G = E.createGame({ variant, n, sb: 10, bb: 20, buyin: 2000, heroName: 'T', heroStyle: E.BOTS[4], level });
    const stats = { hands: 0, sd: 0, pot: 0, side: 0, split: 0, allin: 0, toss: 0, vpip: G.players.map(() => new Set()) };
    const H = Math.round((variant === 'omaha5' ? 90 : two ? 200 : 500) * (level === 1 ? 1 : 0.4));
    for (let h = 0; h < H; h++) { playHand(G, policy, stats); G.log.length = 0; }
    for (const k of ['hands', 'sd', 'pot', 'side', 'split', 'allin', 'toss']) agg[k] += stats[k];
    if (n === 8 && policy === 'bots') G.players.forEach((p, i) => vp[p.name] = (100 * stats.vpip[i].size / stats.hands).toFixed(0));
  }
  console.log('5', variant.padEnd(9), policy, 'L' + level, 'hands', agg.hands, 'showdown%', (100 * agg.sd / agg.hands).toFixed(0), 'avg pot BB', (agg.pot / agg.hands).toFixed(1), 'sidepots', agg.side, 'splits', agg.split, 'allins', agg.allin, agg.toss ? 'tosses ' + agg.toss : '', (Date.now() - t5) + ' ms', policy === 'bots' ? 'VPIP@8 ' + JSON.stringify(vp) : '');
}

// ---- 5b. the new games: rules
{
  // short deck: 36 cards, ace low below the six, flush over full house, odds with 36 cards
  assert.strictEqual(E.freshDeck(36).length, 36); assert(E.freshDeck(36).every(c => (c >> 2) >= 4));
  const S = s => E.evalCards(pc(s), true);
  assert.strictEqual(S('As 6d 7c 8h 9s') >> 20, 4); assert.strictEqual((S('As 6d 7c 8h 9s') >> 16) & 15, 7); assert(S('Ts 6d 7c 8h 9s') > S('As 6d 7c 8h 9s'), 'ten-high beats the ace-low straight');
  assert(S('Ad Jd 9d 8d 6d') > S('Ks Kh Kd 7c 7s'), 'flush beats full house'); assert(S('Qs Qh Qd Qc 7s') > S('Ad Jd 9d 8d 6d'), 'quads beat a flush'); assert(S('Ks Kh Kd 7c 7s') > S('Tc 9d 8s 7h 6c'), 'full house beats a straight');
  assert.strictEqual(E.catId('short', S('Ad Jd 9d 8d 6d')), 5); assert.strictEqual(E.catId('short', S('Ks Kh Kd 7c 7s')), 6); assert.strictEqual(E.catId('holdem', ev('Ks Kh Kd 7c 7s')), 6);
  assert.strictEqual(E.catId('short', S('9h 8h 7h 6h Ah')), 8);
  const an = E.analyzeOuts('short', pc('Ah Kh'), pc('Qh 7h 6c'));
  assert.strictEqual(an.unseen, 31); assert.strictEqual(an.deck, 36); assert.strictEqual(grp(an), '5:5 side 1:6'); assert.strictEqual(E.ruleOfThumb(5, 2, 36), 30); assert.strictEqual(E.ruleOfThumb(9, 2), 36); assert.strictEqual(E.ruleOfThumb(9, 1, 52), 18);
  assert(an.groups[0].cards.every(c => (c >> 2) >= 4), 'no small cards among the outs');
  { const e = E.simEquity('short', pc('As Ad'), [], 1, 30000), f = E.simEquity('short', pc('As Ad'), pc('Ks Kd').slice(0, 0), 1, 100); assert(e > 0.68 && e < 0.80 && f > 0.4, 'aces with the short deck: ' + e); }
  // exact seven-card counts with 36 cards: the flush is rarer than the full house, which is why it ranks higher
  // Crazy Pineapple and Irish: only the best two own cards count
  assert.strictEqual(E.handScore('pineapple', pc('Ah Ad As'), pc('Kh 7c 2d')) >> 20, 1); assert.strictEqual(E.handScore('pineapple', pc('Ah Kh 9h'), pc('Qh 7h 2c')) >> 20, 0, 'three own hearts and two on the board: no flush, only two own cards count'); assert.strictEqual(E.handScore('pineapple', pc('Ah Kh 9s'), pc('Qh 7h 2h')) >> 20, 5);
  assert.strictEqual(E.handScore('irish', pc('Ah Kh 9h 3h'), pc('Qh 7d 2c')) >> 20, 0, 'three own hearts are no flush draw made');
  assert.strictEqual(E.handScore('irish', pc('9s 9d 9h 2c'), pc('Kh 7c 2d')) >> 20, 1);                // nine-nine or nine-two: one pair either way
  assert.strictEqual(E.handScore('irish', pc('Ks 7d 9h 2c'), pc('Kh 7c 2d')) >> 20, 2);
  const tp = E.tossPlan('pineapple', pc('Ah Kh 3s'), pc('9d 7h 2h'), 2, 1500); assert.strictEqual(tp.discard.length, 1); assert.strictEqual(tp.options.length, 3);
  assert.deepStrictEqual(tp.keep, [0, 1], 'keeps the flush draw with two overcards: ' + JSON.stringify(tp.options.map(o => o.eq.toFixed(2))));
  const tr9 = E.tossPlan('pineapple', pc('Ah Kh 9s'), pc('9d 7h 2h'), 2, 1500); assert(tr9.keep.includes(2), 'against random hands the made pair of nines stays');
  const tq = E.tossPlan('irish', pc('As Ad 7c 2h'), pc('Ah 9d 4s'), 3, 800); assert.deepStrictEqual(tq.keep, [0, 1]); assert.deepStrictEqual(tq.discard, [2, 3]); assert.strictEqual(tq.options.length, 6);
  assert.strictEqual(E.startInfo('pineapple', pc('As Ad 7c')).cls, 'strong'); assert.strictEqual(E.startInfo('irish', pc('7c 2d 9h 4s')).cls, 'weak'); assert.strictEqual(E.startInfo('pineapple', pc('As Ks Qs')).tag, 'AKs');
  // Omaha with five cards: still exactly two own cards
  assert.strictEqual(E.handScore('omaha5', pc('As Ks Qs Js Ts'), pc('9s 8s 2d 3c 4h')) >> 20, 0, 'five own spades, two on the board: no flush'); assert.strictEqual(E.handScore('omaha5', pc('As Ks Qd Jd Th'), pc('9s 8s 2s 3c 4h')) >> 20, 5); assert.strictEqual(E.handScore('omaha5', pc('As 2d 3c 4h 9c'), pc('Ks Qs Js Ts 5d')) >> 20, 0);
  assert.strictEqual(E.bestFive('omaha5', pc('Ah Ad 7c 2s 9d'), pc('As Kd Kh 9c 3d')).score >> 20, 6);
  assert(['strong', 'play'].includes(E.startInfo('omaha5', pc('As Ad Ks Kd Qh')).cls)); assert.strictEqual(E.startInfo('omaha5', pc('2s 7d 9h Qc 4s')).cls, 'weak');
  // fixed limit: sizes and the cap
  const G = E.createGame({ variant: 'limit', n: 4, sb: 10, bb: 20, buyin: 2000, heroName: 'T', seed: 7 }); E.startHand(G);
  let L = E.legal(G, G.toAct); assert.strictEqual(L.minTo, 40); assert.strictEqual(L.maxTo, 40);
  for (let k = 0; k < 3; k++) { const i = G.toAct; L = E.legal(G, i); assert(L.canRaise, 'raise ' + k); E.act(G, i, { type: 'raise', to: 99999 }); E.afterAction(G); assert.strictEqual(G.currentBet, 40 + 20 * k); }
  L = E.legal(G, G.toAct); assert(!L.canRaise && L.capped, 'capped after four bets'); assert.strictEqual(G.currentBet, 80);
  while (G.toAct !== -1) { E.act(G, G.toAct, { type: 'call' }); E.afterAction(G); }
  E.nextStreet(G); L = E.legal(G, G.toAct); assert.strictEqual(L.minTo, 20); E.act(G, G.toAct, { type: 'check' }); E.afterAction(G);
  while (G.toAct !== -1) { E.act(G, G.toAct, { type: 'check' }); E.afterAction(G); }
  E.nextStreet(G); L = E.legal(G, G.toAct); assert.strictEqual(L.minTo, 40, 'big bet on the turn'); assert.strictEqual(L.maxTo, 40);
  console.log('5b new games ok: short deck, pineapple, irish, omaha 5, fixed limit');
}
// ---- 5c. the same seed plays the same game; a copy of a game continues the same way
{
  const run = (variant, seed, copyAt) => {
    let G = E.createGame({ variant, n: 6, sb: 10, bb: 20, buyin: 2000, heroName: 'T', heroStyle: E.BOTS[4], seed, level: 2 }); const out = []; let steps = 0;
    for (let h = 0; h < 12; h++) {
      if (G.players[0].stack < G.bb) { G.players[0].stack = G.buyin; G.players[0].buyins++; }
      E.startHand(G); out.push('H' + G.players.map(p => p.cards.join('.')).join('/'));
      let guard = 0;
      while (G.phase !== 'over') {
        if (++guard > 3000) throw new Error('endless hand in ' + variant);
        if (++steps === copyAt) G = typeof structuredClone === 'function' ? structuredClone(G) : JSON.parse(JSON.stringify(G));
        if (G.phase === 'draw') E.doDraw(G, G.drawIdx, E.drawPlan(G.players[G.drawIdx].cards).discard);
        else if (G.phase === 'toss') E.doToss(G, G.drawIdx, E.botToss(G, G.drawIdx));
        else if (G.toAct === -1) E.nextStreet(G);
        else { const i = G.toAct, a = E.botAct(G, i); E.act(G, i, a); E.afterAction(G); out.push(i + a.type[0] + (a.to || '')); }
      }
      out.push('B' + G.board.join('.') + '=' + G.players.map(p => p.stack).join(','));
    }
    return out.join(' ');
  };
  for (const v of E.VARIANT_KEYS) { const a = run(v, 12345, -1), b = run(v, 12345, -1), c = run(v, 12345, 37), d = run(v, 54321, -1); assert.strictEqual(a, b, v + ': same seed, same game'); assert.strictEqual(a, c, v + ': a copied game goes on the same way'); assert.notStrictEqual(a, d, v + ': another seed, another game'); }
  console.log('5c repeatable: same seed and copies play out identically in all', E.VARIANT_KEYS.length, 'games');
}
// ---- 5d. harder opponents should win money from easier ones
{
  let hard = 0, easy = 0, hands = 0;
  for (let rep = 0; rep < 6; rep++) {
    const G = E.createGame({ variant: 'holdem', n: 6, sb: 10, bb: 20, buyin: 2000, heroName: 'T', heroStyle: E.BOTS[rep % 7], seed: 1000 + rep });
    G.players.forEach((p, i) => { p.lv = (i + rep) % 2 === 0 ? 2 : 0; });
    for (let h = 0; h < 700; h++) { for (const p of G.players) if (p.stack < G.bb * 40) { p.stack += G.buyin; p.buyins++; } playHand(G, 'bots'); G.log.length = 0; hands++; }
    for (const p of G.players) { const net = p.stack - p.buyins * G.buyin; if (p.lv === 2) hard += net; else easy += net; }
  }
  const per100 = hard / 20 / (hands * 3) * 100;
  console.log('5d hard against easy:', per100.toFixed(1), 'big blinds per 100 hands for each hard player;', hands, 'hands'); assert(hard > 0 && hard === -easy, 'hard players should be ahead: ' + hard + ' / ' + easy);
}
// ---- 6. drills

// ---- 5e. looking back at a hand (4.8): writing down the reasons changes no decision, and the story of a hand agrees with the hand
{
  /* the same seeded games as before the reasons were written down: every card, every move, every stack. The figure below was taken from the
     engine of 4.7 and from this one alike; it changes only if the computer players decide differently or draw their random numbers in another order. */
  const fnv = str => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
  let all = '';
  for (const variant of E.VARIANT_KEYS) for (const level of [0, 1, 2]) {
    const G = E.createGame({ variant, n: 6, sb: 10, bb: 20, buyin: 2000, heroName: 'T', heroStyle: E.BOTS[4], seed: 4711 + level, level }), out = [];
    for (let h = 0; h < 30; h++) {
      if (G.players[0].stack < G.bb) { G.players[0].stack = G.buyin; G.players[0].buyins++; }
      E.startHand(G); out.push('H' + G.players.map(p => p.cards.join('.')).join('/'));
      let guard = 0;
      while (G.phase !== 'over') {
        if (++guard > 3000) throw new Error('endless hand in ' + variant);
        if (G.phase === 'draw') E.doDraw(G, G.drawIdx, E.drawPlan(G.players[G.drawIdx].cards).discard);
        else if (G.phase === 'toss') E.doToss(G, G.drawIdx, E.botToss(G, G.drawIdx));
        else if (G.toAct === -1) E.nextStreet(G);
        else { const i = G.toAct, ev = E.act(G, i, E.botAct(G, i)); E.afterAction(G); out.push(i + ev.a[0] + ev.amt + (ev.allin ? '!' : '')); }
      }
      out.push('B' + G.board.join('.') + '=' + G.players.map(p => p.stack).join(',') + '#' + G.rs); G.log.length = 0;
    }
    all += out.join(' ') + '\n';
  }
  assert.strictEqual(fnv(all), '954565ec', 'the computer players decide as they did before their reasons were written down (' + fnv(all) + ')');

  /* the story of finished hands, in every game: who was in, what lay in the pot, what everybody held and did */
  const KNOWN = { check: ['free', 'strongCheck', 'okCheck', 'weakCheck'], call: ['limp', 'callRaise', 'odds', 'loose', 'cheap', 'solid'], bet: ['value', 'thin', 'cbet', 'semi', 'bluff', 'probe'],
    raise: ['open', 'openLight', 'steal', 're', 'reAll', 'value', 'thin', 'cbet', 'semi', 'bluff', 'probe', 'raiseValue', 'raiseDraw', 'raiseBluff'] };
  const seenWhy = new Set(); let hands = 0, moves = 0, reasons = 0, odd = 0, chances = 0, unseen = 0, sd = 0;
  for (const variant of E.VARIANT_KEYS) for (const policy of ['bots', 'fuzz']) for (const level of [0, 1, 2]) {
    const V = E.rulesOf(variant), G = E.createGame({ variant, n: 4 + (level * 2 + (policy === 'fuzz' ? 1 : 0)) % 5, sb: 10, bb: 20, buyin: 2000, heroName: 'T', heroStyle: E.BOTS[4], level });
    for (let h = 0; h < (V.use === 'two' ? 40 : 90); h++) {
      G.log.length = 0; playHand(G, policy); hands++;
      const S = E.handStory(G), P = G.players, last = S.stages[S.stages.length - 1];
      if (G.result.showdown) sd++; else unseen++;
      assert.deepStrictEqual(S.end, P.filter(p => !p.folded && p.cards.length).map(p => p.id), 'who stayed to the end');
      assert.deepStrictEqual(S.stages.map(st => st.key), V.board ? ['pre', 'flop', 'turn', 'river'].slice(0, S.stages.length) : ['d1', 'd2'].slice(0, S.stages.length), 'the stages in their order');
      assert.deepStrictEqual(last.board, V.board && S.stages.length > 1 ? G.board.slice(0, last.board.length) : [], 'the shared cards of the last stage');
      if (G.result.showdown) { assert.strictEqual(S.stages.length, V.board ? 4 : 2, 'a showdown comes after the last stage'); assert.deepStrictEqual(last.board, G.board); }
      S.stages.forEach((st, k) => { if (k) for (const i of st.in) assert(S.stages[k - 1].in.includes(i), 'nobody comes back into a hand'); assert.strictEqual(st.board.length, V.board ? [0, 3, 4, 5][k] : 0); assert.deepStrictEqual(st.fresh, st.board.slice(k > 1 ? k + 1 : 0)); });
      for (const i of S.end) assert(last.in.includes(i));
      /* the money: the pot before every move is what was put in until then, and what a player put in adds up to what the hand cost */
      let pot = 0; const paid = P.map(() => 0), live = new Set(S.stages[0].in);
      for (const e of G.log) {
        if (e.t === 'blind') { pot += e.amt; paid[e.i] += e.amt; }
        else if (e.t === 'refund') { pot -= e.amt; paid[e.i] -= e.amt; }
        else if (e.t === 'act') {
          assert.strictEqual(e.pot, pot, 'the pot before the move'); assert(e.owe >= 0 && e.put >= 0);
          if (e.a === 'call') assert.strictEqual(e.put, e.owe, 'a call puts in what is owed'); if (e.a === 'check' || e.a === 'fold') assert.strictEqual(e.put, 0);
          if (e.a === 'bet' || e.a === 'raise') assert(e.put > e.owe || e.allin, 'a raise puts in more than a call');
          pot += e.put; paid[e.i] += e.put; if (e.a === 'fold') live.delete(e.i);
        }
      }
      P.forEach((p, i) => assert.strictEqual(paid[i], p.invested, 'what the moves put in is what the hand cost'));
      assert.deepStrictEqual([...live].sort((a, b) => a - b), S.end);
      for (const p of P) {
        const mine = S.of(p.id); assert.strictEqual(mine.length, S.stages.length);
        if (!S.stages[0].in.includes(p.id)) continue;
        assert.strictEqual(mine[0].cards.length, V.hole, 'the first stage shows the cards that were dealt'); assert.deepStrictEqual(mine[0].cards, p.dealt); assert.deepStrictEqual(mine[0].dead, []);
        let gave = false;
        mine.forEach((me, k) => {
          assert.strictEqual(me.key, S.stages[k].key); assert.strictEqual(me.in, S.stages[k].in.includes(p.id));
          assert.deepStrictEqual(me.cards, gave ? p.cards : p.dealt, 'the cards of the stage'); assert.deepStrictEqual(me.dead, gave ? p.gone : []);
          for (const m of me.moves) {
            moves++;
            if (m.k === 'toss' || m.k === 'draw') { gave = true; assert.strictEqual(m.out.length, m.n); assert.strictEqual(m.got.length, m.k === 'draw' ? m.n : 0); for (const c of m.out) assert(p.dealt.includes(c) && !p.cards.includes(c)); for (const c of m.got) assert(p.cards.includes(c) && !p.dealt.includes(c)); }
            if (m.k !== 'act') continue;
            assert(m.vs >= 0 && m.vs < P.length);
            if (!m.why) continue;
            reasons++; seenWhy.add(m.why.k);
            assert(Object.values(KNOWN).some(l => l.includes(m.why.k)), 'an unknown reason: ' + m.why.k);
            if (!(KNOWN[m.a] || []).includes(m.why.k)) odd++;                      // the move became another one than was meant (nothing to call, no raise allowed)
            if (m.why.k === 'odds') assert(m.why.eq > m.owe / (m.pot + m.owe) - 0.0006, 'odds: the estimate lies above the price'); if (m.why.k === 'loose') assert(m.why.eq <= m.owe / (m.pot + m.owe) + 0.0006, 'loose: the estimate lies below the price');
            if (m.why.eq !== undefined) assert(m.why.eq >= 0 && m.why.eq <= 1);
          }
        });
        if (!p.folded) assert.deepStrictEqual(mine[mine.length - 1].cards, p.cards, 'the last stage shows the cards of the end');
      }
      /* the chances: for everyone who stayed, at every stage; the same figure every time it is asked for; none for a player who is out */
      for (const i of S.end) S.stages.forEach((st, k) => {
        const c = E.storyChance(G, S, i, k, 300), d = E.storyChance(G, S, i, k, 300); chances++;
        assert(c && c.nOpp === st.in.length - 1 && c.eq >= 0 && c.eq <= 1, 'a chance for everyone who stayed'); assert.strictEqual(c.eq, d.eq, 'the same hand gives the same figure');
      });
      for (const p of P) if (p.folded) { const k = S.stages.findIndex(st => !st.in.includes(p.id)); if (k >= 0) assert.strictEqual(E.storyChance(G, S, p.id, k, 100), null); }
    }
  }
  assert(odd < reasons * 0.02, 'reasons that do not fit their move are rare: ' + odd + ' of ' + reasons);
  for (const k of [].concat(...Object.values(KNOWN))) assert(seenWhy.has(k), 'the reason "' + k + '" never came up');
  /* the figure is the one the page shows beside your own cards: against random hands for everyone still in */
  {
    const G = E.createGame({ variant: 'holdem', n: 6, sb: 10, bb: 20, buyin: 2000, heroName: 'T', heroStyle: E.BOTS[4], seed: 99, level: 1 }); let S = null;
    for (let h = 0; h < 300 && !(S && G.result.showdown && S.end.length >= 2); h++) { G.log.length = 0; playHand(G, 'bots'); S = E.handStory(G); }
    for (const i of S.end.slice(0, 2)) S.stages.forEach((st, k) => { const me = S.of(i)[k], a = E.storyChance(G, S, i, k).eq, b = E.simEquity('holdem', me.cards, st.board, st.in.length - 1, 60000); assert(Math.abs(a - b) < 0.03, `stage ${k}: ${a.toFixed(3)} against ${b.toFixed(3)}`); });
  }
  console.log('5e looking back ok:', hands, 'hands (' + sd, 'with a showdown,', unseen, 'without),', moves, 'moves,', reasons, 'reasons of', seenWhy.size, 'kinds (' + odd, 'on a move that became another),', chances, 'chances; the computer players decide as before');
}
for (const k of E.DRAW_KINDS) for (const nb of [3, 4]) { const t = Date.now(); let fails = 0; for (let i = 0; i < 30; i++) if (!E.genOutsScenario(k, nb)) fails++; const ms = (Date.now() - t) / 30; assert(fails === 0, 'gen fail ' + k); if (ms > 40) console.log('   slow', k, nb, ms.toFixed(1), 'ms'); }
{ let t = Date.now(); for (let i = 0; i < 200; i++) { assert(E.genHandName()); assert(E.genWhoWins()); } const a = (Date.now() - t) / 200; t = Date.now(); for (let i = 0; i < 50; i++) assert(E.genPotOdds(10)); console.log('6 drills ok; hand/who avg ms', a.toFixed(2), 'potodds avg ms', ((Date.now() - t) / 50).toFixed(1)); }
// ---- 7. omaha start percentiles
{ const v = []; for (let i = 0; i < 40000; i++) { const d = E.shuffle(E.freshDeck()); v.push(E.omahaPre(d.slice(0, 4))); } v.sort((a, b) => a - b); const q = p => v[Math.floor(p * v.length)].toFixed(1); console.log('7 omahaPre percentiles 25/50/60/75/85/90/95:', q(.25), q(.5), q(.6), q(.75), q(.85), q(.9), q(.95)); }
// ---- 8. speed
{ let t = Date.now(); E.simEquity('holdem', pc('As Kd'), pc('Qh 7c 2d'), 7, 4000); const a = Date.now() - t; t = Date.now(); E.simEquity('holdem', pc('As Kd'), [], 7, 4000); const b = Date.now() - t; t = Date.now(); E.simEquity('omaha', pc('As Kd Qh Jc'), pc('Qd 7c 2d'), 7, 600); const c = Date.now() - t; t = Date.now(); E.drawOdds(pc('As Kd Qh 7c 2d'), [1, 2, 3, 4]); const d = Date.now() - t; console.log('8 ms: holdem flop 4000x7', a, 'preflop', b, 'omaha 600x7', c, 'draw4 MC', d); }
// ---- 9. table talk: every kind of remark must work at the smallest table, in both languages
{
  const { TX } = require('../src/i18n.js');
  const voices = E.BOTS.map(b => b.voice), first3 = voices.slice(0, 3);
  assert.strictEqual(new Set(voices).size, voices.length, 'one voice per player');
  const kinds = ['slow', 'next', 'fold', 'foldRun', 'check', 'call', 'raise', 'allin', 'win', 'lose', 'bust', 'hello', 'rebuy', 'undo', 'cheat'];
  let total = 0, longest = 0;
  for (const lang of ['de', 'en']) {
    const B = TX[lang].banter;
    assert.deepStrictEqual(Object.keys(B).sort(), kinds.slice().sort(), lang + ' kinds');
    const seen = new Set();
    for (const k of kinds) {
      assert.strictEqual(B[k].length, TX.de.banter[k].length, `${lang} ${k}: same number of lines in both languages`);
      for (const v of first3) assert(B[k].some(l => l[0] === v), `${lang} ${k}: no line for voice ${v}`);
      for (const [v, t] of B[k]) {
        assert(voices.includes(v), `${lang} ${k}: unknown voice ${v}`);
        assert(typeof t === 'string' && t.length >= 8 && t.length <= 112, `${lang} ${k}: length ${t.length}: ${t}`);
        assert(!/[<>&"]|--|\s{2}|^\s|\s$/.test(t), `${lang} ${k}: stray character in: ${t}`);
        assert(!seen.has(t), `${lang}: duplicate line: ${t}`); seen.add(t);
        assert(t.replace(/\{n\}/g, '').indexOf('{') < 0, 'unknown placeholder: ' + t);
        total++; longest = Math.max(longest, t.length);
      }
    }
    for (const v of voices) assert(TX[lang].botTalk[v], lang + ' botTalk ' + v);
    for (const v of voices) assert(B.slow.filter(l => l[0] === v).length >= 6, `${lang}: at least six ways to hurry you along for voice ${v}`);
  }
  console.log('9 table talk ok:', total, 'lines, longest', longest);
}
console.log('ALL OK in', ((Date.now() - t0) / 1000).toFixed(1), 's');
