/* Checks of the Version 4 engine parts: fair shuffle, wider odds, Chen parts, "what can this become". */
const E = require('../src/engine.js');
const assert = require('assert');
const pc = E.parseCards;
const t0 = Date.now();
function rngOf(seed) { let s = seed | 0; return () => { let t = (s = (s + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- 1. randBelow and fairShuffle
{
  const cnt = new Array(52).fill(0), N = 520000;
  for (let i = 0; i < N; i++) cnt[E.randBelow(52)]++;
  let chi = 0; for (const c of cnt) chi += (c - N / 52) ** 2 / (N / 52);
  assert(chi < 100, 'randBelow(52) chi-square ' + chi);                   // 51 degrees of freedom: 99.9 % of fair runs stay below 87
  const pos = Array.from({ length: 52 }, () => new Array(52).fill(0)), M = 200000;
  for (let i = 0; i < M; i++) { const d = E.fairShuffle(E.freshDeck(52)); assert.strictEqual(new Set(d).size, 52); for (let k = 0; k < 52; k++) pos[d[k]][k]++; }
  let chi2 = 0; for (let c = 0; c < 52; c++) for (let k = 0; k < 52; k++) chi2 += (pos[c][k] - M / 52) ** 2 / (M / 52);
  assert(chi2 > 2300 && chi2 < 2900, 'card by position chi-square ' + chi2);   // 51 x 51 = 2601 degrees of freedom, sd about 72
  console.log('1 fair shuffle ok: values chi2 ' + chi.toFixed(1) + ' (about 51), card by position chi2 ' + chi2.toFixed(0) + ' (about 2601)');
}
// ---- 2. a real game: new hand, new deck; seeded games still repeat
{
  const mk = seed => E.createGame({ variant: 'holdem', n: 6, sb: 10, bb: 20, buyin: 2000, heroName: 'T', seed });
  const a = mk(7), b = mk(7); E.startHand(a); E.startHand(b);
  assert.deepStrictEqual(a.deck, b.deck, 'seeded games deal the same'); assert.strictEqual(a.fair, false);
  const g = mk(); assert.strictEqual(g.fair, true);
  let pairs = 0, aces = 0, suited = 0, N = 300000; const first = new Array(52).fill(0);
  for (let i = 0; i < N; i++) {
    E.startHand(g); const h = g.players[0].cards;
    if ((h[0] >> 2) === (h[1] >> 2)) { pairs++; if ((h[0] >> 2) === 12) aces++; } else if ((h[0] & 3) === (h[1] & 3)) suited++;
    first[h[0]]++; first[h[1]]++;
    for (const p of g.players) p.stack = 2000;
  }
  let chi = 0; for (const c of first) chi += (c - N / 26) ** 2 / (N / 26);
  const pp = pairs / N, pa = aces / N, ps = suited / N;
  assert(Math.abs(pp - 3 / 51) < 0.002 && Math.abs(pa - 6 / 1326) < 0.0006 && Math.abs(ps - 12 / 51) < 0.004 && chi < 100, 'deal statistics ' + [pp, pa, ps, chi]);
  console.log(`2 dealing ok over ${N} hands: pair ${(pp * 100).toFixed(3)} % (5.882), two aces ${(pa * 100).toFixed(3)} % (0.452), suited ${(ps * 100).toFixed(3)} % (23.529), cards chi2 ${chi.toFixed(1)} (about 51)`);
}
// ---- 3. odds for any number of cards, flop outs, Chen parts
{
  assert.strictEqual(E.hitProb(9, 47, 1), 9 / 47);
  assert(Math.abs(E.hitProb(9, 47, 2) - 0.349676) < 1e-6);
  assert(Math.abs(E.hitProb(6, 50, 3) - (1 - (44 * 43 * 42) / (50 * 49 * 48))) < 1e-12);
  assert(Math.abs(E.hitProb(6, 50, 3) - 0.32429) < 1e-4 && Math.abs(E.hitProb(2, 50, 3) - 0.11755) < 1e-4);
  assert.strictEqual(E.ruleOfThumb(9, 1, 52), 18); assert.strictEqual(E.ruleOfThumb(9, 2, 52), 36); assert.strictEqual(E.ruleOfThumb(6, 3, 52), 36);
  assert.strictEqual(E.ruleOfThumb(9, 2, 36), 54); assert.strictEqual(E.ruleOfThumb(2, 3, 36), 18);
  assert.deepStrictEqual(E.flopOuts(pc('As 6d'), null, 52), { pair: false, outs: 6, unseen: 50 });
  assert.deepStrictEqual(E.flopOuts(pc('8s 8d'), null, 52), { pair: true, outs: 2, unseen: 50 });
  assert.deepStrictEqual(E.flopOuts(pc('As 6d'), pc('Ah 2c'), 52), { pair: false, outs: 5, unseen: 48 });
  for (let a = 0; a < 52; a++) for (let b = 0; b < 52; b++) if (a !== b) {
    const cp = E.chenParts(a, b); assert.strictEqual(cp.sum, E.chen(a, b));
    assert(Math.abs(cp.parts.reduce((s, x) => s + x[1], 0) - cp.raw) < 1e-9 && Math.ceil(cp.raw) === cp.sum);
  }
  console.log('3 odds, flop outs, Chen parts ok');
}
// ---- 4. finalKinds: exact values that can be checked by hand
{
  // four to a flush on the flop: a flush or better by the river = 1 - C(38,2)/C(47,2) = 35.0 %
  const f = E.finalKinds('holdem', pc('Ah 7h'), pc('Kh 9c 2h'));
  assert(f.exact && f.n === 1081);
  assert(Math.abs(f.by[5] + f.by[8] - (1 - (38 * 37) / (47 * 46))) < 1e-12, 'flush by the river ' + f.by[5]);
  assert(Math.abs(f.by.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  // a set on the flop: full house or better by the river = 1 - (40/47)(36/46)... counted directly below
  const s = E.finalKinds('holdem', pc('8s 8d'), pc('8h Kc 3d'));
  let boat = 0, n = 0; const used = new Set(pc('8s 8d 8h Kc 3d'));
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) if (!used.has(a) && !used.has(b)) { n++; if ((E.evalCards(pc('8s 8d 8h Kc 3d').concat([a, b])) >> 20) >= 6) boat++; }
  assert(Math.abs(s.by[6] + s.by[7] - boat / n) < 1e-12 && Math.abs(boat / n - 0.3340) < 5e-4, 'set to full house ' + boat / n);
  // the turn: one card
  const t = E.finalKinds('holdem', pc('Ah 7h'), pc('Kh 9c 2h 3s'));
  assert(t.n === 46 && Math.abs(t.by[5] - 9 / 46) < 1e-12);
  // before the flop: estimate close to known values (pocket pair: a set or better about 19.2 % by the river incl. full houses etc.)
  const pre = E.finalKinds('holdem', pc('As Ks'), [], null, 200000, rngOf(5));
  assert(!pre.exact && Math.abs(pre.by[5] + pre.by[8] - 0.0652) < 0.004, 'suited: flush by the river ' + (pre.by[5] + pre.by[8]));
  const dead = E.finalKinds('holdem', pc('Ah 7h'), pc('Kh 9c 2h'), pc('Qh Jh'));
  assert(dead.n === 45 * 44 / 2 && Math.abs(dead.by[5] + dead.by[8] - (1 - (38 * 37) / (45 * 44))) < 1e-12, 'dead cards');
  console.log('4 final kinds ok: flush draw ' + (f.by[5] * 100).toFixed(2) + ' %, set to boat ' + (boat / n * 100).toFixed(2) + ' %, AKs flush ' + ((pre.by[5] + pre.by[8]) * 100).toFixed(2) + ' %');
}
// ---- 5. wayTo: every picture can be completed, and with exactly as many cards as it says
{
  const R = rngOf(11); let checked = 0, rowsN = 0;
  const fill = (g, used, pool) => {                                      // a real card for a missing one
    for (const c of pool) if (!used.has(c) && (g.r < 0 || (c >> 2) === g.r) && (g.s < 0 || (c & 3) === g.s)) return c;
    return -1;
  };
  for (const variant of ['holdem', 'short']) for (let it = 0; it < 6000; it++) {
    const short = variant === 'short', deck = E.shuffle(E.freshDeck(short ? 36 : 52), R), nb = [0, 3, 4][it % 3];
    const hole = deck.slice(0, 2), board = deck.slice(2, 2 + nb), toCome = 5 - nb, known = new Set(hole.concat(board));
    const info = E.becomeInfo(variant, hole, board, null, 3000, R);
    assert(Math.abs(info.rows.reduce((s, r) => s + r.p, 0) - 1) < 1e-9 || !info.exact, 'probabilities add up');
    const cur = E.catId(variant, E.handScore(variant, hole, board)); assert.strictEqual(info.cur, cur);
    assert(info.rows.some(r => r.now && r.kind === cur), 'the present hand is a row');
    for (const row of info.rows) {
      rowsN++;
      if (info.exact) assert(row.p > 0 || row.now, 'no impossible rows');
      if (!row.pic) { assert(!info.exact || row.p < 0.02, `no picture for a likely hand: ${variant} kind ${row.kind} p ${row.p}`); continue; }
      const have = row.pic.filter(x => x.c !== undefined).map(x => x.c), need = row.pic.filter(x => x.c === undefined);
      assert(have.every(c => known.has(c)), 'cards shown as present are present');
      assert.strictEqual(need.length, row.miss, 'missing count'); assert(row.miss <= toCome);
      if (row.now) { assert.strictEqual(row.miss, 0); continue; }
      // every variant of the picture: the main one, and each alternative in place of the last missing card
      const variants = [need].concat(row.alts.map(a => need.slice(0, -1).concat([a])));
      for (const nd of variants) {
        const used = new Set(known), add = [];
        // free cards ("any pair") must match each other: give them the same rank
        let freeRank = -1;
        for (const g of nd) {
          let gg = g;
          if (g.r < 0 && g.s < 0) { if (freeRank < 0) { for (let r = 12; r >= (short ? 4 : 0); r--) if (!hole.concat(board).some(c => (c >> 2) === r)) { freeRank = r; break; } } gg = { r: freeRank, s: -1 }; }
          const c = fill(gg, used, short ? E.freshDeck(36) : E.freshDeck(52)); assert(c >= 0, 'a card for the missing one exists'); used.add(c); add.push(c);
        }
        const k = E.catId(variant, E.handScore(variant, hole, board.concat(add)));
        const sw = x => (short ? (x === 5 ? 6 : x === 6 ? 5 : x) : x);
        assert(sw(k) >= sw(row.kind), `${variant} ${hole} | ${board} kind ${row.kind}: picture gives ${k} with ${add}`);
        checked++;
      }
      if (row.miss === 1 && nb >= 3) assert(row.fit >= 1 || row.p > 0, 'fit count');
    }
    if (info.exact) for (const k of info.gone) assert(E.finalKinds(variant, hole, board).by[k] === 0);
  }
  console.log(`5 pictures ok: ${rowsN} rows, ${checked} completions tried`);
}
// ---- 6. known pictures
{
  const row = (v, h, b, k) => E.becomeInfo(v, pc(h), b ? pc(b) : [], null, 4000, rngOf(3)).rows.find(r => r.kind === k);
  let r = row('holdem', 'Ah 7h', 'Kh 9c 2h', 5); assert(r.miss === 1 && r.fit === 9 && r.pic.filter(x => x.c !== undefined).length === 4 && r.pic[4].s === 1 && r.pic[4].r === -1);
  r = row('holdem', '8s 7d', '6c 5h Kd', 4); assert(r.miss === 1 && r.fit === 8 && r.alts.length === 1, 'open-ender: ' + JSON.stringify(r));
  assert.deepStrictEqual([r.pic.find(x => x.c === undefined).r, r.alts[0].r].sort(), [2, 7]);          // a four or a nine
  r = row('holdem', '9s 8d', '6c 5h Kd', 4); assert(r.miss === 1 && r.fit === 4 && r.alts.length === 0 && r.pic.find(x => x.c === undefined).r === 5, 'gutshot needs the seven');
  r = row('holdem', 'As Kd', 'Ah Kc 7d', 6); assert(r.miss === 1 && r.fit === 4 && r.alts.length === 1, 'two pair to full house');
  r = row('holdem', '8s 8d', '8h Kc 3d', 7); assert(r.miss === 1 && r.fit === 1);
  r = row('holdem', 'As 6d', '', 1); assert(r.miss === 1 && r.alts.length === 1 && !r.now);
  r = row('holdem', 'As Ks', '', 5); assert(r.miss === 3 && r.pic.filter(x => x.c !== undefined).length === 2);
  // before the flop the number is an estimate over every straight flush, so the row is a straight flush and the royal picture one example of it
  r = row('holdem', 'As Ks', '', 8); assert(r.miss === 3 && r.royal === false && r.eg === true && r.pic.filter(x => x.c === undefined).map(x => x.r).join() === '8,9,10', 'AKs before the flop: ' + JSON.stringify(r));
  // on the flop it is counted: with ace and king in hand the ten is the only card to a straight flush, and that one is royal (2 of 47)
  r = row('holdem', 'As Ks', 'Qs Js 2c', 8); assert(r.miss === 1 && r.royal === true && r.eg === false && r.fit === 1 && Math.abs(r.p - 2 / 47) < 1e-12, 'AKs on Q J: ' + JSON.stringify(r));
  // king and queen in hand: the ace makes the royal flush, the nine a straight flush to the king: one row, two cards
  r = row('holdem', 'Ks Qs', 'Js Ts 2c', 8); assert(r.miss === 1 && r.royal === false && r.eg === false && r.fit === 2 && r.alts.length === 1 && Math.abs(r.p - (1 - (45 * 44) / (47 * 46))) < 1e-12, 'KQs on J 10: ' + JSON.stringify(r));
  r = row('holdem', '8s 8d', '', 1); assert(r.now && r.miss === 0);
  r = row('short', 'Ah 7h', 'Kh 9c 8h', 5); assert(r.miss === 1 && r.fit === 5, 'short deck: 9 hearts, 4 seen, 5 left: ' + r.fit);
  const sd = E.becomeInfo('short', pc('Ks Kd'), pc('Kh 9c 9d'), null).rows.map(x => x.kind); assert.deepStrictEqual(sd.filter(k => k === 5 || k === 6), [6], 'short deck: nothing above the full house but quads here: ' + sd);
  const om = E.becomeInfo('omaha', pc('Ah Kh 7c 2s'), pc('Qh 9h 3d'), null);
  r = om.rows.find(x => x.kind === 5); assert(r && r.miss === 1 && r.eg && r.fit === 9 && r.pic.length === 5, 'omaha flush example ' + JSON.stringify(r));
  r = E.becomeInfo('omaha', pc('Ah Kh 7c 2s'), pc('Qh Jh 3d'), null).rows[0]; assert(r.kind === 8 && r.royal === true && Math.abs(r.p - 2 / 45) < 1e-12, 'omaha: the ten is the only way, and it is royal ' + JSON.stringify(r));
  r = E.becomeInfo('omaha', pc('Kh Qh 7c 2s'), pc('Jh Th 3d'), null).rows[0]; assert(r.kind === 8 && r.royal === false && r.eg === true, 'omaha: ace or nine, so a straight flush ' + JSON.stringify(r));
  const omp = E.becomeInfo('omaha', pc('Ah Kh 7c 2s'), [], null, 1500, rngOf(2)); assert(!omp.exact && omp.cur === 0 && omp.rows.every(x => x.pic === null));
  // a pair in hand before the flop in Omaha: those two cards count whatever comes, so the list starts at the pair ("you have this") and has no high card
  const opp = E.becomeInfo('omaha', pc('As Ad 7c 2h'), [], null, 1500, rngOf(2)); assert(opp.cur === 1 && opp.rows[opp.rows.length - 1].kind === 1 && opp.rows[opp.rows.length - 1].now && opp.rows.every(x => x.kind >= 1) && Math.abs(opp.rows.reduce((t, x) => t + x.p, 0) - 1) < 1e-9, 'omaha, pair in hand: ' + JSON.stringify(opp.rows.map(x => [x.kind, x.p])));
  // Omaha before the flop: a kind that the small sample did not hit keeps its row as long as it can come at all (found in review, for Five Card Draw)
  // (ace and seven of one suit never meet in a run; with A K Q of hearts the run to the king takes only two of them)
  for (const [h, sf] of [['Ah Kh 7c 2s', true], ['As Kd 7c 2h', false], ['Ah 7h Kd 2c', false], ['Ah Kh Qh Jh', true], ['Ah Kh Qh 2c', true], ['Ah Kh Qh Jh Th', true], ['9s 8s 4d 4c 2h', true]]) {
    const v = pc(h).length === 5 ? 'omaha5' : 'omaha';
    for (let i = 0; i < 6; i++) { const info = E.becomeInfo(v, pc(h), [], null, 400, rngOf(40 + i)); assert.strictEqual(info.rows.some(x => x.kind === 8), sf, 'omaha before the flop, straight flush row: ' + h); assert(info.rows.some(x => x.kind === 7), 'four of a kind can come: ' + h); assert(Math.abs(info.rows.reduce((t, x) => t + x.p, 0) - 1) < 1e-9); }
  }
  // Hold'em kinds before the flop: with five cards to come every kind from the present one up can come, if need be from the table alone. Irish with
  // both threes thrown away: no straight flush through the deuces any more, yet the row is there (without a picture)
  for (let i = 0; i < 6; i++) { const ir = E.becomeInfo('irish', pc('2d 2c'), [], pc('3d 3c'), 800, rngOf(60 + i)); assert.deepStrictEqual(ir.rows.map(x => x.kind), [8, 7, 6, 5, 4, 3, 2, 1], 'irish, pair of deuces: ' + ir.rows.map(x => x.kind)); assert(ir.rows[0].pic === null && ir.rows[7].now); }
  for (let i = 0; i < 6; i++) { const hd = E.becomeInfo('holdem', pc('7c 2d'), [], null, 300, rngOf(70 + i)); assert.deepStrictEqual(hd.rows.map(x => x.kind), [8, 7, 6, 5, 4, 3, 2, 1, 0], 'a small sample still lists all nine'); assert(hd.rows.every(x => x.pic)); }
  // omahaCan against trying it out: every choice of two own cards with every three cards from the rest
  { const R = rngOf(77); let yes = [0, 0], no = [0, 0];
    for (let it = 0; it < 36; it++) {
      const deck = E.shuffle(E.freshDeck(52), R); let hole = deck.slice(0, 4 + (it % 2));
      if (it % 3 === 0) { const su = it % 4, r0 = it % 8; hole = [r0, r0 + 1, r0 + (it % 2 ? 2 : 4)].map(r => r * 4 + su).concat(deck.filter(c => (c & 3) !== su).slice(0, 1 + (it % 2))); }      // often suited cards close together
      if (it % 6 === 1) { const r = it % 13; hole = [r * 4, r * 4 + 1, r * 4 + 2].concat(it % 12 === 1 ? [r * 4 + 3] : deck.filter(c => (c >> 2) !== r).slice(0, 1)); }      // three of one rank in hand (the fourth card can still do it), or all four (then nothing can)
      const rest = E.freshDeck(52).filter(c => !hole.includes(c)), can = [false, false];
      for (let a = 0; a < hole.length; a++) for (let b = a + 1; b < hole.length; b++) for (let x = 0; x < rest.length; x++) for (let y = x + 1; y < rest.length; y++) for (let z = y + 1; z < rest.length; z++) {
        const k = E.evalCards([hole[a], hole[b], rest[x], rest[y], rest[z]]) >> 20; if (k === 7) can[0] = true; else if (k === 8) can[1] = true; }
      assert.strictEqual(E.omahaCan(7, hole, null), can[0], 'four of a kind with ' + hole); assert.strictEqual(E.omahaCan(8, hole, null), can[1], 'straight flush with ' + hole);
      (can[0] ? yes : no)[0]++; (can[1] ? yes : no)[1]++;
    }
    assert(yes[1] >= 6 && no[1] >= 6 && no[0] >= 1, 'both answers seen: ' + yes + ' / ' + no);
    console.log('6b omaha before the flop ok: four of a kind can come in ' + yes[0] + ' of 36 hands, a straight flush in ' + yes[1]);
  }
  console.log('6 known pictures ok');
}
console.log('ALL OK in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
