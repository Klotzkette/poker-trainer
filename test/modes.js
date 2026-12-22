/* The same views with and without a doctype (standards and quirks mode), compared pixel by pixel.
   Some viewers show a page without a doctype; it has to look the same. Usage: node test/modes.js */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const root = path.resolve(__dirname, '..'), dir = path.join(root, 'shots-modes'); fs.mkdirSync(dir, { recursive: true });
(async () => {
  const browser = await chromium.launch({ executablePath: require('../tools/chrome.js'), args: ['--no-sandbox'] });
  const views = [
    ['preflop', 1440, 900, () => {}], ['flop', 1440, 900, () => {}], ['rules', 1440, 900, () => openRef('rules')], ['rank', 1440, 900, () => openRef('rank')], ['combos', 1440, 900, () => { openRef('combos'); document.querySelector('#refBody [data-row="flush"]').click(); }],
    ['gloss', 1440, 900, () => openRef('gloss')], ['setup', 1440, 900, () => openSetup()], ['explain', 1440, 900, () => openExplain()], ['joker', 1440, 900, () => openJoker()], ['restart', 1440, 900, () => openRestart()], ['drill', 1440, 900, () => { UI.drillType = 'outs'; newDrill(); openDlg('dlgDrill'); }],
    ['coach-scrolled', 1440, 900, () => { $('coach').scrollTop = 600; }], ['omaha', 1440, 900, () => {}], ['draw', 1440, 900, () => {}], ['dark', 1440, 900, () => {}], ['mid', 1120, 760, () => {}], ['tablet', 820, 1000, () => {}], ['phone', 390, 844, () => {}], ['phone-coach', 390, 844, () => $('coach').scrollIntoView()], ['phone-rules', 390, 844, () => openRef('rules')], ['phone-combos', 390, 844, () => openRef('combos')],
    ['poss', 1440, 900, () => openPoss()], ['poss-scrolled', 1440, 900, () => { openPoss(); $('possBody').scrollTop = 900; }], ['tablet-poss', 820, 1000, () => { openPoss(); $('possBody').scrollTop = 420; }], ['phone-poss', 390, 844, () => { openPoss(); $('possBody').scrollTop = 700; }],
    // 4.7: the sum, worked out (the hero is given a hand with two kinds of outs, or a hand before the flop, so that the sheet has something to say)
    ['math', 1440, 900, () => { G.players[0].cards = parseCards('9h 8h'); G.board = parseCards('7h 6c 2h'); EQ = {}; ODDS = {}; render(); openMath('top'); }],
    ['math-steps', 1440, 900, () => { G.players[0].cards = parseCards('9h 8h'); G.board = parseCards('7h 6c 2h'); EQ = {}; ODDS = {}; render(); openMath('exact'); }],
    ['tablet-math', 820, 1000, () => { G.players[0].cards = parseCards('Ts 8h'); G.board = []; EQ = {}; ODDS = {}; render(); openMath('top'); $('mathBody').scrollTop = 560; }],
    ['phone-math', 390, 844, () => { G.players[0].cards = parseCards('9h 8h'); G.board = parseCards('7h 6c 2h'); EQ = {}; ODDS = {}; render(); openMath('top'); $('mathBody').scrollTop = 640; }],
    // 4.8: looking back at a hand (the seeded game is played on, you calling or checking, to the first showdown with two opponents and more)
    ['over', 1440, 900, () => { window.__end(); }],
    ['recap', 1440, 900, () => { window.__end(); window.__recap(0); }],
    ['recap-steps', 1440, 900, () => { window.__end(); window.__recap(760); }],
    ['tablet-recap', 820, 1000, () => { window.__end(); window.__recap(420); }],
    ['phone-recap', 390, 844, () => { window.__end(); window.__recap(560); }],
    ['phone-recap-top', 390, 844, () => { window.__end(); window.__recap(0); }],
    ['phone-recap-end', 390, 844, () => { window.__end(); window.__recap(99999); }],
    ['small-recap', 320, 700, () => { window.__end(); window.__recap(1300); }],
    // the coach's list of results beside four or five cards: under the cards where the room is small (a phone, and with five cards the column beside the table)
    ['phone-over-draw', 390, 844, () => { window.__end(); document.querySelector('#coach ol.sd').scrollIntoView(); }],
    ['phone-over-omaha', 390, 844, () => { window.__end(); document.querySelector('#coach ol.sd').scrollIntoView(); }],
    ['over-draw', 1440, 900, () => { window.__end(); }]
  ];
  const fix = (name) => {   // the same game in both pages: seeded, with fixed cards
    let s = 7; Math.random = () => { let t = (s = (s + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const variant = name === 'omaha' || name === 'phone-over-omaha' ? 'omaha' : name === 'draw' || name === 'phone-over-draw' || name === 'over-draw' ? 'draw' : 'holdem';
    setLang('de'); SET.hint = false; SET.variant = variant; SET.n = 6; SET.coach = 'show'; SET.banter = 0; cleanSet(); applyStatic(); stopTimer(); hideTalk();
    G = createGame(Object.assign(cfg(), { seed: 4242 })); HIST.past.length = 0; HIST.future.length = 0; buildSeats(); EQ = {}; ODDS = {}; QUIZ = null; G.log.length = 0; startHand(G);
    const street = name === 'preflop' || name === 'draw' ? 0 : 1;
    for (let g = 0; g < 400; g++) { const k = peek(); if (k === 'over') break; if (k === 'hero' && G.street >= street) break; if (k === 'hero') { if (G.phase === 'betting') { act(G, 0, { type: legal(G, 0).toCall > 0 ? 'call' : 'check' }); afterAction(G); G.tick++; } else break; } else autoStep(); }
    render(); document.querySelectorAll('*').forEach(e => { e.style.animation = 'none'; e.style.transition = 'none'; });
    window.__end = () => {                                           // on to the end of a hand that two opponents and more see through to the showdown
      SET.deal = false;
      for (let h = 0; h < 60; h++) {
        for (let g = 0; g < 600 && peek() !== 'over'; g++) { if (peek() !== 'hero') { autoStep(); continue; } if (G.phase === 'draw') { UI.discard = []; heroDraw(); stopTimer(); continue; } remember(); act(G, 0, { type: legal(G, 0).toCall > 0 ? 'call' : 'check' }); afterAction(G); G.tick++; }      // (in Five Card Draw you keep your five cards)
        if (G.result.showdown && recapOpps().length >= 2 && !G.players[0].folded) break;
        if (G.players[0].stack < G.bb * 20) G.players[0].stack = G.buyin;
        nextHand(); stopTimer();
      }
      stopTimer(); hideTalk(); render();
    };
    window.__recap = top => { openRecap(); RECAP.story.end.forEach(x => RECAP.story.stages.forEach((st, k) => recapEq(x, k))); renderRecap(); $('recapBody').scrollTop = top; };      // every figure at once, so that both pages show the same
    return [peek(), G.street, G.handNo].join('/');
  };
  const { PNG } = (() => { try { return require('pngjs'); } catch (e) { return {}; } })();
  let worst = 0; const rows = [];
  for (const [name, w, h, fn] of views) {
    const shots = [];
    for (const file of ['local.html', 'local-quirks.html']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: name === 'dark' ? 'dark' : 'light', deviceScaleFactor: 1 });
      const p = await ctx.newPage(); await p.goto('file://' + path.join(root, 'test', file)); await p.waitForTimeout(350);
      const st = await p.evaluate(fix, name); await p.waitForTimeout(700); await p.evaluate(fn); await p.waitForTimeout(450);
      await p.evaluate(() => { document.querySelectorAll('*').forEach(e => { e.style.animation = 'none'; e.style.transition = 'none'; }); });
      const mode = await p.evaluate(() => document.compatMode);
      const f = path.join(dir, `${name}-${mode === 'CSS1Compat' ? 'standards' : 'quirks'}.png`); await p.screenshot({ path: f }); shots.push([f, mode, st]);
      await ctx.close();
    }
    // compare in a browser: draw both, count differing pixels
    const cmp = await browser.newPage();
    const data = shots.map(([f]) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
    const diff = await cmp.evaluate(async ([a, b]) => {
      const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
      const [A, B] = [await load(a), await load(b)], c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const x = c.getContext('2d');
      x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data; x.clearRect(0, 0, c.width, c.height); x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
      let n = 0, minY = 1e9, maxY = -1, minX = 1e9, maxX = -1;
      for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 36) { n++; const px = (i / 4) % c.width, py = Math.floor(i / 4 / c.width); if (py < minY) minY = py; if (py > maxY) maxY = py; if (px < minX) minX = px; if (px > maxX) maxX = px; }
      return { n, share: n / (c.width * c.height), box: n ? [minX, minY, maxX, maxY] : null };
    }, data);
    await cmp.close();
    worst = Math.max(worst, diff.share);
    rows.push(`${name.padEnd(15)} ${shots[0][1]} / ${shots[1][1]}  state ${shots[0][2]} / ${shots[1][2]}  differing pixels ${diff.n} (${(diff.share * 100).toFixed(3)} %)${diff.box ? ' in ' + diff.box.join(',') : ''}`);
  }
  console.log(rows.join('\n'));
  console.log(worst < 0.0005 ? 'MODES OK: the page looks the same with and without a doctype' : 'MODES DIFFER');
  await browser.close();
  process.exit(worst < 0.0005 ? 0 : 1);
})();
