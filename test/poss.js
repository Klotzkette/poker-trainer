/* Checks of the Version 4.3 engine parts: a chance in words, outs with cards that are thrown away, the cards that pair you on the flop,
   and what the cards you keep in Five Card Draw can become. */
const E = require('../src/engine.js');
const assert = require('assert');
const pc = E.parseCards, t0 = Date.now();
function rngOf(seed) { let s = seed | 0; return () => { let t = (s = (s + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- 1. a chance in words
{
  const f = p => { const x = E.freqOf(p); return x.a + '/' + x.b; };
  // the numbers a table shows most often: outs on the next card (out of 47 and 46), and by the river
  const want = { 0.191: '1/5', 0.35: '1/3', 0.324: '1/3', 0.085: '1/12', 0.043: '1/25', 0.0213: '1/50', 0.128: '1/8', 0.149: '1/7', 0.17: '1/6', 0.255: '1/4', 0.298: '3/10', 0.5: '1/2', 0.43: '2/5',
    0.62: '3/5', 0.667: '2/3', 0.7: '7/10', 0.75: '3/4', 0.8: '4/5', 0.85: '5/6', 0.9: '9/10', 0.95: '19/20', 0.99: '99/100', 0.01: '1/100', 0.001: '1/1000', 0.0001: '1/10000' };
  for (const p in want) assert.strictEqual(f(+p), want[p], 'freqOf(' + p + ') = ' + f(+p));
  assert.strictEqual(f(0), '0/1'); assert.strictEqual(f(-1), '0/1'); assert.strictEqual(f(NaN), '0/1'); assert.strictEqual(f(1e-7), '0/1'); assert.strictEqual(f(1), '1/1'); assert.strictEqual(f(0.999), '1/1'); assert.strictEqual(f(1.5), '1/1');
  // never off by much, and it never runs backwards: a bigger chance is never told as a smaller fraction
  let last = 0, worst = 0, at = 0, rare = 0;
  for (let p = 0.00002; p < 0.992; p *= 1.004) {
    const x = E.freqOf(p), v = x.a / x.b; assert(x.a > 0 && x.b > x.a, 'a real fraction at ' + p);
    assert(v >= last - 1e-12, 'runs backwards at ' + p); last = v;
    const err = Math.abs(Math.log(v / (1 - v)) - Math.log(p / (1 - p)));
    if (p < 0.001) rare = Math.max(rare, err); else if (err > worst) { worst = err; at = p; }
  }
  assert(worst < 0.38, 'worst error on the odds ' + worst.toFixed(3) + ' at ' + at);      // from 0.1 % up: a factor of at most 1.46 on the odds (the widest step is from 9 of 10 to 19 of 20)
  assert(rare < 0.47, 'below 0.1 % the steps are wider: ' + rare.toFixed(3));              // "1 von 2.000" or "1 von 5.000": a factor of at most 1.6
  let mid = 0; for (let p = 0.02; p <= 0.98; p += 0.001) { const x = E.freqOf(p); mid = Math.max(mid, Math.abs(x.a / x.b - p)); }
  assert(mid < 0.051, 'between 2 % and 98 % never more than 5 points off: ' + mid.toFixed(3));
  console.log('1 chance in words ok: worst error on the odds x' + Math.exp(worst).toFixed(2) + ' (at ' + (at * 100).toFixed(3) + ' %), at most ' + (mid * 100).toFixed(1) + ' points between 2 % and 98 %');
}
// ---- 2. outs with cards that will be thrown away: they cannot come, and nobody divides by them
{
  const a = E.analyzeOuts('pineapple', pc('Ah 9h'), pc('Kh 7h 2c')), b = E.analyzeOuts('pineapple', pc('Ah 9h'), pc('Kh 7h 2c'), pc('4h')), c = E.analyzeOuts('pineapple', pc('Ah 9h'), pc('Kh 7h 2c'), pc('4s'));
  assert.strictEqual(a.total, 9); assert.strictEqual(a.unseen, 47);
  assert.strictEqual(b.total, 8, 'the heart you throw away is no out'); assert.strictEqual(b.unseen, 46); assert(!b.groups[0].cards.includes(pc('4h')[0]));
  assert.strictEqual(c.total, 9, 'a spade thrown away takes no out'); assert.strictEqual(c.unseen, 46);
  const d = E.analyzeOuts('irish', pc('Ah 9h'), pc('Kh 7h 2c'), pc('4h Ad'));
  assert.strictEqual(d.total, 8); assert.strictEqual(d.unseen, 45); assert.strictEqual(d.side.length, 1); assert.strictEqual(d.side[0].cards.length, 2, 'one ace is gone: two left for top pair');
  assert.deepStrictEqual(E.analyzeOuts('holdem', pc('Ah 9h'), pc('Kh 7h 2c'), []), a, 'no dead cards: as before');
  // never an out among the dead, over many random spots
  const R = rngOf(11); let n = 0;
  for (let i = 0; i < 4000; i++) {
    const deck = E.freshDeck(52); for (let k = 51; k > 0; k--) { const j = (R() * (k + 1)) | 0; const t = deck[k]; deck[k] = deck[j]; deck[j] = t; }
    const hole = deck.slice(0, 2), dead = deck.slice(2, 3 + (i & 1)), board = deck.slice(4, 7 + (i % 3 === 0 ? 1 : 0)), an = E.analyzeOuts('irish', hole, board, dead), plain = E.analyzeOuts('irish', hole, board);
    assert.strictEqual(an.unseen, 52 - 2 - board.length - dead.length);
    for (const g of an.groups.concat(an.side)) for (const x of g.cards) { assert(!dead.includes(x)); n++; }
    const lost = plain.groups.concat(plain.side).reduce((s, g) => s + g.cards.filter(x => dead.includes(x)).length, 0), sum = z => z.groups.concat(z.side).reduce((s, g) => s + g.cards.length, 0);
    assert.strictEqual(sum(an), sum(plain) - lost, 'exactly the dead cards are missing');
  }
  console.log('2 outs with thrown-away cards ok (' + n + ' outs looked at)');
}
// ---- 3. the cards that pair you on the flop
{
  assert.strictEqual(E.flopOutCards(pc('As Kd'), []).length, 6); assert.strictEqual(E.flopOutCards(pc('As Ad'), []).length, 2);
  assert.strictEqual(E.flopOutCards(pc('As Kd'), pc('Ah')).length, 5); assert.strictEqual(E.flopOutCards(pc('As Ad'), pc('Ah Ac')).length, 0);
  const R = rngOf(5);
  for (let i = 0; i < 3000; i++) {
    const deck = E.freshDeck(i % 4 === 0 ? 36 : 52); for (let k = deck.length - 1; k > 0; k--) { const j = (R() * (k + 1)) | 0; const t = deck[k]; deck[k] = deck[j]; deck[j] = t; }
    const hole = deck.slice(0, 2), dead = deck.slice(2, 2 + (i % 3)), cards = E.flopOutCards(hole, dead), fo = E.flopOuts(hole, dead, deck.length);
    assert.strictEqual(cards.length, fo.outs, 'as many cards as outs'); assert.strictEqual(new Set(cards).size, cards.length);
    for (const c of cards) assert(!hole.includes(c) && !dead.includes(c) && ((c >> 2) === (hole[0] >> 2) || (c >> 2) === (hole[1] >> 2)));
  }
  console.log('3 cards for a pair on the flop ok');
}
// ---- 4. Five Card Draw: what the cards you keep can become
{
  const one = E.drawBecome(pc('Ah 9h Kh 7h 2c'), [4]);
  assert.strictEqual(one.toCome, 1); assert.strictEqual(one.unseen, 47); assert.strictEqual(one.cur, 0); assert.deepStrictEqual(one.drop, pc('2c'));
  assert.deepStrictEqual(one.rows.map(r => r.kind), [5, 1, 0]); assert.deepStrictEqual(one.rows.map(r => r.now), [false, false, true]);
  assert(Math.abs(one.rows[0].p - 9 / 47) < 1e-12 && one.rows[0].fit === 9 && one.rows[0].miss === 1 && Math.abs(one.rows[1].p - 12 / 47) < 1e-12 && one.rows[1].fit === 12);
  assert.deepStrictEqual(one.help.map(g => [g.cat, g.cards.length]), [[5, 9], [1, 12]]);
  const three = E.drawBecome(pc('Kh Kd 9s 7h 2c'), [2, 3, 4]);
  assert.deepStrictEqual(three.rows.map(r => r.kind), [7, 6, 3, 2, 1]); assert.strictEqual(three.cur, 1); assert(three.rows[4].now && three.rows[4].miss === 0); assert.strictEqual(three.help.length, 0);
  assert(three.rows.every(r => r.pic && r.pic.filter(x => x.c !== undefined).every(x => pc('Kh Kd').includes(x.c))), 'only the cards you keep are drawn as being there');
  const pat = E.drawBecome(pc('9c 8d 7s 6h 5c'), []);
  assert.deepStrictEqual(pat.rows.map(r => [r.kind, r.p, r.now, r.miss]), [[4, 1, true, 0]]);
  // breaking a made hand: what you keep decides what you "have"
  const broke = E.drawBecome(pc('Kh Kd 9s 7h 2c'), [0]);
  assert.strictEqual(broke.cur, 0, 'the pair is gone with the king'); assert(broke.rows[broke.rows.length - 1].now);
  // many random hands and choices: the rows add up to 1, one row is "now", pictures never ask for more cards than come, help = the outs of drawOdds
  const R = rngOf(3); let rows = 0;
  for (let i = 0; i < 700; i++) {
    const deck = E.freshDeck(52); for (let k = 51; k > 0; k--) { const j = (R() * (k + 1)) | 0; const t = deck[k]; deck[k] = deck[j]; deck[j] = t; }
    const cards = deck.slice(0, 5), k = i % 4, idx = [0, 1, 2, 3, 4].sort(() => R() - 0.5).slice(0, k).sort(), od = E.drawOdds(cards, idx), b = E.drawBecome(cards, idx, od);
    assert(Math.abs(b.rows.reduce((s, r) => s + r.p, 0) - 1) < 1e-9, 'rows add up to 1'); assert.strictEqual(b.rows.filter(r => r.now).length, 1, 'one row is what you have');
    for (const r of b.rows) { rows++; assert(r.p > 0); if (r.pic) { assert(r.miss <= k, 'not more missing than come'); assert.strictEqual(r.pic.filter(x => x.c === undefined).length, r.miss); for (const x of r.pic) if (x.c !== undefined) assert(cards.includes(x.c) && !idx.includes(cards.indexOf(x.c)), 'only kept cards'); } }
    if (k === 1) { assert.strictEqual(b.help.reduce((s, g) => s + g.cards.length, 0), od.outs, 'help = outs'); for (const r of b.rows) if (r.miss === 1) assert.strictEqual(r.fit, Math.round(r.p * 47), 'fit = share of the 47'); }
    else assert.strictEqual(b.help.length, 0);
    for (let x = 1; x < b.rows.length; x++) assert(b.rows[x - 1].kind > b.rows[x].kind, 'strongest first');
  }
  console.log('4 five card draw ok (' + rows + ' rows)');
}
console.log('ALL OK in', ((Date.now() - t0) / 1000).toFixed(1), 's');
