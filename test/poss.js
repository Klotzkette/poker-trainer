/* Checks of the Version 4.3 engine parts: a chance in words, outs with cards that are thrown away, the cards that pair you on the flop,
   what the cards you keep in Five Card Draw can become, and pictures that never ask for a card that is gone. */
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
// ---- 5. the pictures know which cards are gone, and "royal" is said only where it is counted exactly and every straight flush still possible is one
{
  const live = (known, gone) => { const out = []; for (let c = 0; c < 52; c++) if (!known.includes(c) && !gone.includes(c)) out.push(c); return out; };
  const fits = (g, c) => (g.r < 0 || (c >> 2) === g.r) && (g.s < 0 || (c & 3) === g.s);
  /* can the cards that are missing in the picture be taken from the cards that can still come, and is the hand then of this kind? `rest`: further cards that come as well */
  const reach = (ghosts, pool, rest, test) => {
    const pick = [], used = new Set();
    const fill = i => {
      if (i === ghosts.length) return more(0, 0);
      for (const c of pool) { if (used.has(c) || !fits(ghosts[i], c)) continue; used.add(c); pick.push(c); if (fill(i + 1)) return true; pick.pop(); used.delete(c); }
      return false;
    };
    const more = (from, n) => {
      if (n === rest) return test(pick);
      for (let j = from; j < pool.length; j++) { const c = pool[j]; if (used.has(c)) continue; used.add(c); pick.push(c); const hit = more(j + 1, n + 1); pick.pop(); used.delete(c); if (hit) return true; }
      return false;
    };
    return fill(0);
  };
  // the case from the review: a royal flush in hand, the ace is swapped. The ace cannot come back; what can come is the nine
  const a = E.drawBecome(pc('Ah Kh Qh Jh Th'), [0]), top = a.rows[0];
  assert.strictEqual(top.kind, 8); assert.strictEqual(top.royal, false, 'no royal flush without the ace'); assert(Math.abs(top.p - 1 / 47) < 1e-12);
  assert.deepStrictEqual(top.pic.filter(x => x.c === undefined), [{ r: 7, s: 1 }], 'the missing card is the nine of hearts'); assert.strictEqual(top.alts.length, 0);
  // four to the royal, the fifth card swapped: ace or nine, so it is a straight flush, and a royal one half of the time
  const b = E.drawBecome(pc('2c Kh Qh Jh Th'), [0]).rows[0];
  assert(b.kind === 8 && b.royal === false && Math.abs(b.p - 2 / 47) < 1e-12 && b.pic.some(x => x.r === 12 && x.s === 1) && b.alts.length === 1 && b.alts[0].r === 7);
  // only the ace completes it: then it is a royal flush
  const c = E.drawBecome(pc('9c Kh Qh Jh Th'), [0]).rows[0];            // the nine of hearts can still come here, the nine of clubs is the one that goes
  assert(c.kind === 8 && c.royal === false);
  const d = E.drawBecome(pc('9h Kh Qh Jh Th'), [0]).rows[0];            // the nine of hearts is swapped: only the ace is left
  assert(d.kind === 8 && d.royal === true && Math.abs(d.p - 1 / 47) < 1e-12 && d.pic.filter(x => x.c === undefined).length === 1 && d.pic.some(x => x.r === 12 && x.s === 1), 'royal: ' + JSON.stringify(d));
  // with a board: every straight flush that can come is a royal one, or not
  assert.strictEqual(E.becomeInfo('holdem', pc('Ah Kh'), pc('Qh Jh 2c'), []).rows[0].royal, true);
  const e = E.becomeInfo('holdem', pc('2c 3d'), pc('Kh Qh Jh Th'), []).rows[0]; assert(e.kind === 8 && e.royal === false && e.alts.length === 1);
  assert.strictEqual(E.becomeInfo('holdem', pc('Ah Kh'), pc('Qh Jh Th'), []).rows[0].royal, true, 'a royal flush in hand stays one');
  const f = E.becomeInfo('pineapple', pc('Ah Kh'), pc('Jh Th 2c'), pc('Qh'));
  assert(f.gone.includes(8) && f.rows.every(r => r.kind !== 8), 'the queen that is thrown away was the only way to a straight flush');
  assert(E.becomeInfo('pineapple', pc('Ah Kh'), pc('Jh Th 2c'), pc('Qs')).rows[0].royal === true, 'another queen thrown away changes nothing');
  // where the number is an estimate (before the flop; four or five new cards) it covers every straight flush, so no row is called royal there
  for (const h of ['Ah Kh', 'Jh Th', 'As Kd', 'Kc 7d']) { const pre = E.becomeInfo('holdem', pc(h), [], null, 3000, rngOf(5)); assert(!pre.exact && pre.rows.every(r => !r.royal), 'before the flop: ' + h); const sf = pre.rows.find(r => r.kind === 8); assert(sf && sf.pic && sf.miss >= 3, 'the row is there, with a picture'); if (sf.pic.some(x => (x.c !== undefined ? x.c >> 2 : x.r) === 12 && sf.pic.some(y => (y.c !== undefined ? y.c >> 2 : y.r) === 8))) assert(sf.eg, 'a royal picture under "Straight Flush" is marked as an example: ' + h); }
  // four or five new cards are estimated from random draws. A kind that no draw hit is not impossible: its row stays as long as a way is left (found in review)
  for (let i = 0; i < 12; i++) {
    const four = E.drawBecome(pc('Ah 9c 8d 7s 2c'), [1, 2, 3, 4]); assert(!four.exact && four.rows.every(r => !r.royal));
    const sf = four.rows[0]; assert(sf.kind === 8 && sf.pic && sf.miss === 4 && sf.eg && !sf.now && sf.p < 0.001, 'the straight flush with the ace is in the list: ' + JSON.stringify(sf));
    assert(Math.abs(four.rows.reduce((t, r) => t + r.p, 0) - 1) < 1e-9 && four.rows.filter(r => r.now).length === 1 && four.rows[four.rows.length - 1].now);
    const shut = E.drawBecome(pc('Ah Kh 5h 7s 2c'), [1, 2, 3, 4]); assert(shut.rows.every(r => r.kind !== 8), 'king and five of hearts are swapped: no straight flush with the ace is left');
    const odd = E.drawBecome(pc('Ah As 9c 8d 7s'), [1, 2, 3, 4]), q = odd.rows.find(r => r.kind === 7);      // one ace kept, the other swapped: no four aces any more, but four new cards of one rank
    assert(q && (q.pic === null || q.p > 0), 'four of a kind can come from the new cards alone: ' + JSON.stringify(odd.rows.map(r => [r.kind, r.p])));
    const five = E.drawBecome(pc('Ah 9c 8d 7s 2c'), [0, 1, 2, 3, 4]); assert.deepStrictEqual(five.rows.map(r => r.kind), [8, 7, 6, 5, 4, 3, 2, 1, 0], 'five new cards: every kind can come'); assert(five.rows.every(r => r.pic === null && !r.now));
  }
  // Five Card Draw, many random hands and choices: every picture can be completed from the cards that can still come
  const R = rngOf(17); let pics = 0, royals = 0, sfs = 0;
  for (let i = 0; i < 900; i++) {
    const deck = E.freshDeck(52); for (let k = 51; k > 0; k--) { const j = (R() * (k + 1)) | 0; const t = deck[k]; deck[k] = deck[j]; deck[j] = t; }
    let cards = deck.slice(0, 5); if (i % 3 === 0) { const su = i % 4, r0 = 3 + (i % 9); cards = [r0, r0 + 1, r0 + 2, r0 + 3].map(r => (r % 13) * 4 + su).concat([deck.find(x => (x & 3) !== su)]); }      // often four cards of one suit in a row
    const k = 1 + (i % 3), idx = (i % 3 === 0 ? [[4], [0], [3], [0, 4], [1, 4]][i % 5] : [0, 1, 2, 3, 4].sort(() => R() - 0.5).slice(0, k)).slice().sort(), kk = idx.length;
    const od = E.drawOdds(cards, idx), bc = E.drawBecome(cards, idx, od), keep = bc.keep, pool = live(cards, []);
    for (const r of bc.rows) {
      const isKind = (add, royal) => { const sc = E.evalCards(keep.concat(add)); return (sc >> 20) === r.kind && (!royal || ((sc >> 16) & 15) === 12); };
      if (r.pic) {
        pics++; const ghosts = r.pic.filter(x => x.c === undefined);
        for (const g of ghosts) if (g.r >= 0 && g.s >= 0) assert(!cards.includes(g.r * 4 + g.s), 'a picture asks for a card you hold or swap: ' + JSON.stringify([cards, idx, r]));
        assert(reach(ghosts, pool, kk - ghosts.length, add => isKind(add, r.royal)), 'this picture cannot come true: ' + JSON.stringify([cards, idx, r]));
        for (const g of r.alts) assert(reach([g], pool, kk - 1, add => isKind(add, false)), 'this other card cannot come or does not make it: ' + JSON.stringify([cards, idx, r, g]));
      }
      if (r.kind === 8 && od.exact) {                                  // "royal" exactly when every straight flush that can come is one
        sfs++; let sf = 0, ry = 0; const h = keep.concat(new Array(kk).fill(0));
        const rec = (from, dpt) => { if (dpt === kk) { const sc = E.evalCards(h); if ((sc >> 20) === 8) { sf++; if (((sc >> 16) & 15) === 12) ry++; } return; } for (let j = from; j < pool.length; j++) { h[keep.length + dpt] = pool[j]; rec(j + 1, dpt + 1); } };
        rec(0, 0);
        assert(sf > 0, 'a row for a straight flush that cannot come'); assert.strictEqual(r.royal, ry === sf && !!(r.pic && r.pic.some(x => (x.c !== undefined ? x.c >> 2 : x.r) === 12)), 'royal label ' + JSON.stringify([cards, idx, sf, ry, r]));
        if (r.royal) royals++;
      }
    }
  }
  assert(pics > 2500 && sfs > 100 && royals > 5, 'enough to look at: ' + [pics, sfs, royals]);
  // the same with a board, where own cards are thrown away (Crazy Pineapple, Irish)
  let pics2 = 0, sf2 = 0, ry2 = 0;
  for (let i = 0; i < 500; i++) {
    const deck = E.freshDeck(52); for (let k = 51; k > 0; k--) { const j = (R() * (k + 1)) | 0; const t = deck[k]; deck[k] = deck[j]; deck[j] = t; }
    let hole = deck.slice(0, 2), dead = deck.slice(2, 3 + (i & 1)), board = deck.slice(4, 7 + (i % 3 === 0 ? 1 : 0));
    if (i % 2 === 0) { const su = i % 4, r0 = 3 + ((i >> 2) % 6), run = [r0, r0 + 1, r0 + 2, r0 + 3, r0 + 4].map(r => r * 4 + su), far = deck.filter(x => (x & 3) !== su); hole = [run[0], run[1]]; dead = [run[(i >> 1) % 2 ? 2 : 4]]; board = [run[(i >> 1) % 2 ? 4 : 2], run[3], far[0]]; }      // often a straight flush draw whose key card is thrown away
    const variant = dead.length === 2 ? 'irish' : 'pineapple', toCome = 5 - board.length, info = E.becomeInfo(variant, hole, board, dead), pool = live(hole.concat(board), dead);
    assert(Math.abs(info.rows.reduce((s, r) => s + r.p, 0) - 1) < 1e-9);
    for (const r of info.rows) {
      const isKind = (add, royal) => { const sc = E.handScore(variant, hole, board.concat(add)); return E.catId(variant, sc) === r.kind && (!royal || ((sc >> 16) & 15) === 12); };
      if (r.pic) {
        pics2++; const ghosts = r.pic.filter(x => x.c === undefined);
        for (const g of ghosts.concat(r.alts)) if (g.r >= 0 && g.s >= 0) assert(!dead.includes(g.r * 4 + g.s), 'a picture asks for a card that is thrown away: ' + JSON.stringify([hole, board, dead, r]));
        if (r.kind >= 1 && !r.now) assert(reach(ghosts, pool, 0, add => E.catId(variant, E.handScore(variant, hole, board.concat(add))) >= r.kind), 'this picture cannot come true: ' + JSON.stringify([hole, board, dead, r]));
      }
      if (r.kind === 8) {
        sf2++; let sf = 0, ry = 0; const nb = board.concat(new Array(toCome).fill(0));
        const rec = (from, dpt) => { if (dpt === toCome) { const sc = E.handScore(variant, hole, nb); if (E.catId(variant, sc) === 8) { sf++; if (((sc >> 16) & 15) === 12) ry++; } return; } for (let j = from; j < pool.length; j++) { nb[board.length + dpt] = pool[j]; rec(j + 1, dpt + 1); } };
        rec(0, 0);
        assert(sf > 0); if (r.royal) { assert.strictEqual(ry, sf, 'royal said, but another straight flush can come: ' + JSON.stringify([hole, board, dead])); ry2++; } else assert(ry < sf || !(r.pic && r.pic.some(x => (x.c !== undefined ? x.c >> 2 : x.r) === 12)), 'every straight flush is royal, but the row does not say so');
      }
    }
  }
  assert(pics2 > 1500 && sf2 > 60, 'enough to look at: ' + [pics2, sf2, ry2]);
  console.log('5 pictures without the cards that are gone ok: draw ' + pics + ' pictures, ' + sfs + ' straight flushes (' + royals + ' royal); with a board ' + pics2 + ' pictures, ' + sf2 + ' straight flushes (' + ry2 + ' royal)');
}
// ---- 6. what you threw away stays away: after the discard too, for the outs, for the chance to win and in a played hand
{
  // Crazy Pineapple, the turn, the four of hearts thrown away on the flop: 8 hearts are left, among 45 unknown cards (not 9 among 46)
  const an = E.analyzeOuts('pineapple', pc('Ah 9h'), pc('Kh 7h 2c 3s'), pc('4h'));
  assert.strictEqual(an.total, 8); assert.strictEqual(an.unseen, 45); assert(!an.groups.some(g => g.cards.includes(pc('4h')[0])));
  const plain = E.analyzeOuts('pineapple', pc('Ah 9h'), pc('Kh 7h 2c 3s')); assert.strictEqual(plain.total, 9); assert.strictEqual(plain.unseen, 46);
  const bi = E.becomeInfo('pineapple', pc('Ah 9h'), pc('Kh 7h 2c 3s'), pc('4h')), fl = bi.rows.find(r => r.kind === 5);
  assert(bi.exact && bi.unseen === 45 && Math.abs(fl.p - 8 / 45) < 1e-12 && fl.fit === 8, 'the flush on the river: 8 of 45');
  // the chance to win: nobody is dealt a card you know is gone. Here only the ten of spades beats you (a royal flush): with it gone you cannot lose
  const R = rngOf(23), hole = pc('9s 2c'), board = pc('As Ks Qs Js 3d');
  const open = E.simEquity('holdem', hole, board, 1, 20000, R), shut = E.simEquity('holdem', hole, board, 1, 20000, R, pc('Ts'));
  assert.strictEqual(shut, 1, 'the ten of spades is gone'); assert(Math.abs(open - (1 - 2 / 45)) < 0.006, 'with it in the deck: 43 of 45, got ' + open);
  // choosing which two to keep: the card that goes with a choice cannot come back for that choice
  const plan = E.tossPlan('pineapple', pc('9s 2c Ts'), board, 1, 4000, R), o = plan.options.find(x => x.cards.includes(hole[0]) && x.cards.includes(hole[1]));
  assert.strictEqual(o.eq, 1, 'keeping nine and deuce, the ten goes: nobody can hold it');
  // a played hand: the game remembers what each player threw away, and a new hand forgets it
  for (const [variant, n] of [['pineapple', 1], ['irish', 2]]) {
    const G = E.createGame({ variant, n: 5, sb: 10, bb: 20, buyin: 2000, heroName: 'T', seed: 77 }); E.startHand(G); let guard = 0, tossed = 0; const before = G.players.map(p => p.cards.slice());
    while (G.phase !== 'over' && ++guard < 500) {
      if (G.phase === 'toss') { const i = G.drawIdx, p = G.players[i], dis = i === 0 ? [0, 1].slice(0, n) : E.botToss(G, i), out = dis.map(k => p.cards[k]); E.doToss(G, i, dis); assert.deepStrictEqual(p.gone, out); assert(out.every(c => before[i].includes(c) && !p.cards.includes(c))); tossed++; continue; }
      if (G.toAct === -1) { E.nextStreet(G); continue; }
      const L = E.legal(G, G.toAct); E.act(G, G.toAct, { type: L.toCall > 0 ? 'call' : 'check' }); E.afterAction(G);
    }
    assert.strictEqual(tossed, 5, variant + ': everybody threw cards away'); assert(G.players.every(p => p.gone.length === n));
    const h = G.players[0], an2 = E.analyzeOuts(variant, h.cards, G.board.slice(0, 4), h.gone); assert.strictEqual(an2.unseen, 52 - 2 - 4 - n, variant + ': the unknown cards on the turn');
    E.startHand(G); assert(G.players.every(p => p.gone.length === 0), 'a new hand: nothing is gone');
  }
  // Five Card Draw: the swapped cards are remembered; when the deck runs out and is shuffled again, the others' old cards are back in it
  const G = E.createGame({ variant: 'draw', n: 6, sb: 10, bb: 20, buyin: 2000, heroName: 'T', seed: 5 }); E.startHand(G); let guard = 0;
  while (G.phase !== 'draw' && G.phase !== 'over' && ++guard < 200) { if (G.toAct === -1) { E.nextStreet(G); continue; } const L = E.legal(G, G.toAct); E.act(G, G.toAct, { type: L.toCall > 0 ? 'call' : 'check' }); E.afterAction(G); }
  assert.strictEqual(G.phase, 'draw');
  const i1 = G.drawIdx, p1 = G.players[i1], d1 = [p1.cards[0], p1.cards[1]]; E.doDraw(G, i1, [0, 1]); assert.deepStrictEqual(p1.gone, d1);
  G.deck.length = 1;                                                 // nearly used up: the next player's second new card needs a new shuffle
  const i2 = G.drawIdx, p2 = G.players[i2], d2 = [p2.cards[0], p2.cards[1], p2.cards[2]]; E.doDraw(G, i2, [0, 1, 2]);
  assert.deepStrictEqual(p2.gone, d2, 'the cards just swapped stay out'); assert.deepStrictEqual(p1.gone, [], 'the cards swapped earlier went back into the deck');
  assert(d2.every(c => !G.deck.includes(c)) && new Set(G.players.flatMap(p => p.cards)).size === 30);
  console.log('6 cards that were thrown away stay away ok: equity with the ten in the deck ' + (open * 100).toFixed(1) + ' %, without it ' + (shut * 100).toFixed(0) + ' %');
}
// ---- 7. the bouquet: for a hand that is one card away the list says which cards make it, and each of them does
{
  const R = rngOf(4404); let rows = 0, listed = 0, most = 0, drawRows = 0;
  const deal = (deck, n) => { const d = E.freshDeck(deck); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d.slice(0, n); };
  for (const [variant, nh, dead] of [['holdem', 2, 0], ['short', 2, 0], ['omaha', 4, 0], ['pineapple', 2, 1], ['irish', 2, 2]]) {
    const V = E.rulesOf(variant);
    for (let it = 0; it < (variant === 'omaha' ? 60 : 260); it++) for (const bl of [3, 4]) {
      const all = deal(V.deck, nh + dead + bl), hole = all.slice(0, nh), gone = all.slice(nh, nh + dead), board = all.slice(nh + dead);
      const info = E.becomeInfo(variant, hole, board, gone, 2000, R), seen = new Set(all);
      for (const r of info.rows) {
        rows++;
        if (r.miss !== 1) { assert.deepStrictEqual(r.cards, [], `${variant}: only a hand that is one card away lists its cards`); continue; }
        assert.strictEqual(r.cards.length, r.fit, `${variant}: as many cards as counted`); listed += r.cards.length; most = Math.max(most, r.cards.length);
        assert(r.cards.every((c, i) => i === 0 || (c >> 2) < (r.cards[i - 1] >> 2) || ((c >> 2) === (r.cards[i - 1] >> 2) && (c & 3) > (r.cards[i - 1] & 3))), 'highest rank first, within a rank spades to clubs, no card twice');
        for (const c of r.cards) { assert(!seen.has(c) && c >= (V.deck === 36 ? 16 : 0), 'a card you cannot see, and one of this deck');
          assert.strictEqual(E.catId(variant, E.handScore(variant, hole, board.concat([c]))), r.kind, `${variant}: with this card the hand is exactly that`); }
      }
      // and the other way round: every unseen card is listed under what it makes, or under nothing if that kind is not one card away
      const by = new Map(info.rows.map(r => [r.kind, r]));
      for (let c = V.deck === 36 ? 16 : 0; c < 52; c++) { if (seen.has(c)) continue; const k = E.catId(variant, E.handScore(variant, hole, board.concat([c]))), r = by.get(k); if (r && r.miss === 1) assert(r.cards.includes(c), `${variant}: ${c} makes kind ${k} and is missing from its list`); }
    }
  }
  // Five Card Draw with one card swapped: the same
  for (let it = 0; it < 400; it++) {
    const cards = deal(52, 5), k = Math.floor(R() * 5), keep = cards.filter((_, i) => i !== k), info = E.drawBecome(cards, [k]);
    for (const r of info.rows) { drawRows++;
      if (r.miss !== 1) { assert.deepStrictEqual(r.cards, []); continue; }
      assert.strictEqual(r.cards.length, r.fit); assert(r.cards.every((c, i) => i === 0 || (c >> 2) < (r.cards[i - 1] >> 2) || ((c >> 2) === (r.cards[i - 1] >> 2) && (c & 3) > (r.cards[i - 1] & 3))));
      for (const c of r.cards) { assert(!cards.includes(c), 'not a card you hold or throw away'); assert.strictEqual(E.evalCards(keep.concat([c])) >> 20, r.kind); } }
    for (const n of [0, 2, 3]) for (const r of E.drawBecome(cards, [0, 1, 2].slice(0, n)).rows) assert.deepStrictEqual(r.cards, [], 'no list unless exactly one card is swapped');
  }
  // the textbook case: four to a flush on the flop
  const fl = E.becomeInfo('holdem', pc('Ah 9h'), pc('Kh 7h 2c'), null), flush = fl.rows.find(r => r.kind === 5), pair = fl.rows.find(r => r.kind === 1);
  assert.deepStrictEqual(flush.cards, pc('Qh Jh Th 8h 6h 5h 4h 3h 2h')); assert.strictEqual(pair.cards.length, pair.fit); assert.deepStrictEqual(pair.cards, pc('As Ad Ac Ks Kd Kc 9s 9d 9c 7s 7d 7c 2s 2d'), 'a pair: three aces, kings, nines and sevens and two deuces; the hearts among them make the flush instead');
  assert.deepStrictEqual(E.becomeInfo('holdem', pc('Ah 9h'), [], null, 3000, R).rows.flatMap(r => r.cards), [], 'before the flop no single card decides: no lists');
  console.log(`7 the cards that fit ok: ${rows} rows of five games, ${listed} cards listed (at most ${most} for one hand), ${drawRows} rows of Five Card Draw`);
}
// ---- 8. the sum for your head: the numbers the rule of thumb is fed with are the ones counted, and the exact figure beside it is exact
{
  const R = rngOf(4505), C2 = u => u * (u - 1) / 2, near = (a, b, what) => assert(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);
  const deal = (deck, n) => { const d = E.freshDeck(deck); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d.slice(0, n); };
  // what is taken off the rule for two cards, and up to where the rule is used
  assert.deepStrictEqual([1, 8, 9, 12, 15, 20, 24].map(n => E.headCut(n, 52)), [0, 0, 1, 4, 7, 12, 16]);
  assert.deepStrictEqual([1, 7, 8, 10, 14, 18].map(n => E.headCut(n, 36)), [0, 0, 2, 6, 14, 22]);
  assert.deepStrictEqual(E.HEAD_MAX, { 52: 24, 36: 18 });
  // with it the rule for two cards is never far from the exact chance, as long as it is used at all
  for (const [deck, us, lim] of [[52, [47, 46, 45, 44], 4.2], [36, [31], 3]]) for (const u of us)      // the unseen cards on a flop: 47 in Hold'em down to 44 in Omaha with five cards, 31 with the short deck
    for (let n = 1; n <= E.HEAD_MAX[deck]; n++) {
    const est = n * (deck === 36 ? 6 : 4) - E.headCut(n, deck), ex = E.hitProb(n, u, 2) * 100;
    assert(Math.abs(est - ex) <= lim, `${deck} cards, ${u} unseen, ${n} outs: ${est} against ${ex.toFixed(1)}`);
  }
  const worst = {}, seen = { hit: 0, stay: 0, both: 0 }; let rows = 0, off = 0, bothLo = 9, bothHi = 0;
  for (const [variant, nh, dead, n] of [['holdem', 2, 0, 220], ['short', 2, 0, 220], ['omaha', 4, 0, 45], ['omaha5', 5, 0, 20], ['pineapple', 2, 1, 120], ['irish', 2, 2, 120]]) {
    const V = E.rulesOf(variant), per = V.deck === 36 ? 3 : 2, lo = V.deck === 36 ? 16 : 0;
    for (let it = 0; it < n; it++) for (const bl of [3, 4]) {
      const all = deal(V.deck, nh + dead + bl), hole = all.slice(0, nh), gone = all.slice(nh, nh + dead), board = all.slice(nh + dead), known = new Set(all);
      const info = E.becomeInfo(variant, hole, board, gone, 2000, R), u = info.unseen, tc = 5 - bl, free = [];
      for (let c = lo; c < 52; c++) if (!known.has(c)) free.push(c);
      assert.strictEqual(u, free.length, 'the cards you cannot see'); assert.strictEqual(info.toCome, tc);
      const kindWith = cs => E.catId(variant, E.handScore(variant, hole, board.concat(cs))), cur = kindWith([]);
      // counted by hand: what every single card makes, and with two cards to come what every pair of cards ends as
      const one = new Array(9).fill(0); for (const c of free) one[kindWith([c])]++;
      assert.strictEqual(info.up, u - one[cur], `${variant}: as many cards make more of the hand as the count says`);
      assert.strictEqual(info.rows.reduce((a, r) => a + r.one, 0), u, `${variant}: every card you cannot see is counted under exactly one hand`);
      const pairs = new Array(9).fill(0), first = Array.from({ length: 9 }, () => new Set()), hitPairs = new Array(9).fill(0);
      if (tc === 2) for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
        const k = kindWith([free[i], free[j]]); pairs[k]++; first[k].add(free[i]); first[k].add(free[j]);
        const ki = kindWith([free[i]]), kj = kindWith([free[j]]); hitPairs[ki]++; if (kj !== ki) hitPairs[kj]++;      // at least one of the two is a card that makes this kind on its own
      }
      for (const r of info.rows) {
        rows++;
        const m = E.headMath(info, r, V.deck); assert(m, `${variant}: from the flop on every hand has its sum`); seen[m.type]++;
        assert.strictEqual(r.one, one[r.kind]); assert.strictEqual(m.per, per); assert.strictEqual(m.u, u);
        if (m.type === 'both') {
          assert(tc === 2 && !r.now && r.one === 0, 'both cards are only needed where no single card does it');
          assert.strictEqual(r.pairs, pairs[r.kind]); assert.strictEqual(r.first, first[r.kind].size); assert.strictEqual(m.n1, r.first);
          near(m.n1 * m.n2, 2 * r.pairs, 'first cards times second cards'); near(m.exact, r.pairs / C2(u), 'both cards, exact'); near(m.exact, r.p, 'the row\'s own number');
          assert.strictEqual(m.n2r, m.n2 < 2.75 ? Math.max(1, Math.round(m.n2 * 2) / 2) : Math.round(m.n2)); assert(m.n2 >= 1 - 1e-9, 'every first card has a second one'); assert.strictEqual(m.r1, m.n1 * per); assert.strictEqual(m.r2, m.n2r * per); near(m.rule, m.r1 * m.r2 / 100, 'one share of the other');
          const q = m.rule / (m.exact * 100); bothLo = Math.min(bothLo, q); bothHi = Math.max(bothHi, q);
          continue;
        }
        const n = m.n; assert.strictEqual(m.type, r.now ? 'stay' : 'hit'); assert.strictEqual(n, r.now ? info.up : r.one); near(m.end, r.p, 'how it ends');
        assert.strictEqual(m.next.rule, n * per); near(m.next.exact, n / u, 'the next card');
        if (tc === 1) { assert.strictEqual(m.river, null); near(m.next.exact, r.now ? 1 - r.p : r.p, 'with one card to come the sum is the row\'s own number'); continue; }
        assert.strictEqual(m.river.rule, n * per * 2); assert.strictEqual(m.river.cut, E.headCut(n, V.deck)); assert.strictEqual(m.river.est, m.river.rule - m.river.cut); assert.strictEqual(m.river.ok, n <= E.HEAD_MAX[V.deck]);
        if (r.now) { near(m.river.exact, 1 - r.p, 'more by the river'); assert(m.river.exact >= E.hitProb(n, u, 2) - 1e-9, 'ways that need both cards can only add to it'); }
        else {
          near(m.river.exact, E.hitProb(n, u, 2), 'at least one of the cards comes'); near(m.river.exact, hitPairs[r.kind] / C2(u), 'the same, counted pair by pair');
          if (m.river.ok) { const d = Math.abs(m.river.est - m.river.exact * 100); worst[variant] = Math.max(worst[variant] || 0, d); } else off++;
        }
      }
    }
  }
  assert(seen.hit > 1500 && seen.stay > 1000 && seen.both > 1000, 'all three kinds of sum came up: ' + JSON.stringify(seen));
  for (const v in worst) assert(worst[v] <= (v === 'short' ? 3 : 4.2), `${v}: the rule for two cards is ${worst[v].toFixed(1)} points off`);
  assert(bothLo > 0.65 && bothHi < 1.02, `both cards: the rule gives ${bothLo.toFixed(2)} to ${bothHi.toFixed(2)} times the exact share`);
  // before the flop and with several new cards there is no such rule, and no numbers are made up for one
  const pre = E.becomeInfo('holdem', pc('Ah 9h'), [], null, 3000, R); assert.strictEqual(pre.up, 0);
  for (const r of pre.rows) { assert.strictEqual(r.one, undefined); assert.strictEqual(E.headMath(pre, r, 52), null); }
  for (const idx of [[], [0, 1], [0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 3, 4]]) { const d = E.drawBecome(pc('Kh Kd 9s 7h 2c'), idx); assert.strictEqual(d.up, 0); for (const r of d.rows) assert.strictEqual(E.headMath(d, r, 52), null, 'Five Card Draw: a rule only for one new card'); }
  // Five Card Draw, one new card: the same sum as with one shared card to come
  let drawRows = 0;
  for (let it = 0; it < 300; it++) {
    const cards = deal(52, 5), k = Math.floor(R() * 5), keep = cards.filter((_, i) => i !== k), d = E.drawBecome(cards, [k]), one = new Array(9).fill(0);
    for (let c = 0; c < 52; c++) if (!cards.includes(c)) one[E.evalCards(keep.concat([c])) >> 20]++;
    const now = d.rows.find(r => r.now); assert(now, 'the cards you keep are something already'); assert.strictEqual(d.up, 47 - one[now.kind]);
    assert.strictEqual(d.rows.reduce((a, r) => a + r.one, 0), 47);
    for (const r of d.rows) { drawRows++; const m = E.headMath(d, r, 52); assert(m && m.river === null && m.u === 47); assert.strictEqual(m.n, r.now ? d.up : one[r.kind]); near(m.next.exact, r.now ? 1 - r.p : r.p, 'one new card'); assert.strictEqual(m.next.rule, m.n * 2); }
  }
  // the textbook cases
  const H = (v, hole, board, kind, deck) => { const i = E.becomeInfo(v, pc(hole), pc(board), null); return E.headMath(i, i.rows.find(r => r.kind === kind), deck || 52); };
  let m = H('holdem', 'Ah 9h', 'Kh 7h 2c', 5);                           // four to a flush on the flop: nine hearts
  assert.deepStrictEqual([m.type, m.n, m.u, m.next.rule, m.river.rule, m.river.cut, m.river.est, m.river.ok], ['hit', 9, 47, 18, 36, 1, 35, true]); near(m.next.exact, 9 / 47, 'nine of 47'); near(m.river.exact, 1 - (38 * 37) / (47 * 46), 'by the river'); near(m.end, m.river.exact, 'a flush stays a flush here');
  m = H('holdem', 'Ah 9h', 'Kh 7h 2c', 1);                               // a pair: 14 cards, and it often becomes more
  assert.deepStrictEqual([m.type, m.n, m.river.rule, m.river.cut, m.river.est], ['hit', 14, 56, 6, 50]); assert(m.end < m.river.exact - 0.15, 'it ends as exactly one pair much less often than a pair card comes');
  m = H('holdem', 'Ah 9h', 'Kh 7h 2c', 0);                               // the hand you hold: 23 cards make more of it
  assert.deepStrictEqual([m.type, m.n, m.next.rule, m.river.rule, m.river.cut, m.river.est, m.river.ok], ['stay', 23, 46, 92, 15, 77, true]); near(m.river.exact + m.end, 1, 'more or the same');
  m = H('holdem', 'Ah 9h', 'Kh 7h 2c', 3);                               // three of a kind needs both cards: 14 cards start it, then about 2 finish it
  assert.deepStrictEqual([m.type, m.n1, m.n2r, m.r1, m.r2], ['both', 14, 2, 28, 4]); near(m.rule, 1.12, '28 % of 4 %'); near(m.exact, 13 / 1081, 'thirteen pairs of cards');
  m = H('holdem', 'Ah 9h', 'Kh 7d 2c', 5);                               // the backdoor flush: ten hearts, then nine
  assert.deepStrictEqual([m.type, m.n1, m.n2, m.r1, m.r2], ['both', 10, 9, 20, 18]); near(m.rule, 3.6, '20 % of 18 %'); near(m.exact, 45 / 1081, '45 pairs of hearts');
  m = H('holdem', 'Ah 9h', 'Kh 7h 2c 3d', 5);                            // the same draw on the turn: one card, so times 2
  assert.deepStrictEqual([m.type, m.n, m.u, m.next.rule, m.river], ['hit', 9, 46, 18, null]); near(m.next.exact, 9 / 46, 'nine of 46');
  m = H('holdem', 'Ks Qd', 'Kh 9c 4s', 1);                               // top pair: 11 cards make more at once, and two matching cards in a row add to it
  assert.deepStrictEqual([m.type, m.n, m.river.est], ['stay', 11, 41]); assert(m.river.exact > 0.47 && m.river.exact < 0.49);
  m = H('holdem', 'As Ks', 'Qs Jh Td', 4);                               // a made straight with three spades: no single card makes more of it, two spades together do
  assert.deepStrictEqual([m.type, m.n, m.next.rule, m.next.exact, m.river.rule, m.river.est], ['stay', 0, 0, 0, 0, 0]); near(m.river.exact, 45 / 1081, 'two more spades (one pair of them makes the royal flush)'); near(m.end, 1 - 45 / 1081, 'and so it does not always stay');
  m = H('holdem', 'As Ks', 'Qs Jh Td 2c', 4); assert.deepStrictEqual([m.type, m.n, m.river, m.end], ['stay', 0, null, 1], 'on the turn one spade is not enough: it stays');
  m = H('holdem', '7s 7d', '7h 7c Ks', 7); assert.deepStrictEqual([m.type, m.n, m.river.exact, m.end], ['stay', 0, 0, 1], 'four of a kind stays four of a kind');
  m = H('short', 'Ah 9h', 'Kh 7h 8c', 5, 36);                            // short deck: five hearts left, 3 % each
  assert.deepStrictEqual([m.type, m.n, m.per, m.u, m.next.rule, m.river.rule, m.river.cut, m.river.est], ['hit', 5, 3, 31, 15, 30, 0, 30]);
  m = H('short', 'Ah 9h', 'Kh 7h 8c', 1, 36); assert.deepStrictEqual([m.n, m.river.rule, m.river.cut, m.river.est, m.river.ok], [14, 84, 14, 70, true]);
  m = H('short', 'Ah 9h', 'Kh 7h 8c', 0, 36); assert.deepStrictEqual([m.type, m.n, m.river.ok], ['stay', 22, false], 'too many cards for the rule: it says so');
  console.log(`8 the sum for your head ok: ${rows} rows of six games (${seen.hit} one card away, ${seen.both} needing both cards, ${seen.stay} held), ${drawRows} rows of Five Card Draw; rule for two cards at most `
    + Object.keys(worst).map(v => `${worst[v].toFixed(1)} (${v})`).join(', ') + ` points off, ${off} rows beyond its range; both cards: ${bothLo.toFixed(2)} to ${bothHi.toFixed(2)} times the exact share`);
}
console.log('ALL OK in', ((Date.now() - t0) / 1000).toFixed(1), 's');
