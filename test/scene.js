/* Shared by the layout tests: open the built page and put a chosen hand and board on the table. */
const { chromium } = require('playwright');
const path = require('path');
const root = path.resolve(__dirname, '..');
/* SITE=<path to index.html> looks at the website copy instead, QUIRKS=1 at the page without a doctype */
const pageUrl = () => 'file://' + (process.env.SITE ? path.resolve(process.env.SITE) : path.join(root, 'test', process.env.QUIRKS ? 'local-quirks.html' : 'local.html'));
/* BARS=1: with the classic scrollbars of a desktop browser, which take 15 px of the width (headless Chrome hides them otherwise) */
async function launch() { return chromium.launch({ executablePath: require('../tools/chrome.js'), args: ['--no-sandbox'], ignoreDefaultArgs: process.env.BARS ? ['--hide-scrollbars'] : [] }); }
/* opt.deal: leave the start card and the deal running (otherwise they are ended at once, so that the scene can be set);
   opt.calm: the visitor asked for reduced motion */
async function openPage(browser, w, h, scheme, opt) {
  opt = opt || {};
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme || 'light', deviceScaleFactor: 1, reducedMotion: opt.calm ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) p.errors.push('console: ' + m.text()); });
  p.on('pageerror', e => p.errors.push('pageerror: ' + (e.stack || e.message).slice(0, 500)));
  await p.goto(pageUrl()); await p.waitForTimeout(350);
  if (!opt.deal) await p.evaluate(() => { if (typeof dealSkip === 'function') dealSkip(); });      // (an older build, looked at for comparison, has no deal)
  return p;
}
/* The game `variant` with n players in language `lang`; you hold `hero`; the deck is arranged so that `board` comes; the game runs
   (everybody calls or checks) until it is your turn with that board. Returns 'ok', or 'over' if the hand ended first. */
function deal(p, o) {
  return p.evaluate(o => {
    if (LANG !== o.lang) setLang(o.lang);
    SET.variant = o.variant; SET.n = o.n || 6; SET.coach = o.coach || 'show'; SET.hint = false; SET.banter = 0; SET.open = false; SET.speed = 1; cleanSet(); applyStatic(); newGame(); stopTimer();
    const sw = (c, set) => { const di = G.deck.indexOf(c); if (di >= 0) { G.deck[di] = set; return; } for (const q of G.players) { const k = q.cards.indexOf(c); if (k >= 0) { q.cards[k] = set; return; } } };
    const h = G.players[0];
    if (o.hero) parseCards(o.hero).forEach((c, j) => { const old = h.cards[j]; if (old !== c) { sw(c, old); h.cards[j] = c; } });
    const want = o.board ? o.board.trim().split(/\s+/).length : 0;
    if (o.board) parseCards(o.board).forEach((c, j) => { const pos = G.deck.length - 1 - j, old = G.deck[pos]; if (old !== c) { sw(c, old); G.deck[pos] = c; } });
    for (const q of G.players) q.dealt = q.cards.slice();      // the cards were arranged after the deal: what a player "was dealt" follows (for looking back at the hand)
    EQ = {}; ODDS = {}; QUIZ = null;
    if (o.handNo) { G.handNo = o.handNo; h.buyins = o.buyins || 1; }
    for (let g = 0; g < 600; g++) {
      const k = peek(); if (k === 'over') { render(); return o.toEnd ? 'ok' : 'over'; }
      if (k === 'hero' && !o.toEnd && G.board.length >= want && (G.phase === 'betting' || o.anyPhase)) break;
      if (k === 'hero') { if (G.phase === 'betting') { act(G, 0, { type: legal(G, 0).toCall > 0 ? 'call' : 'check' }); afterAction(G); G.tick++; } else if (o.anyPhase) break; else return 'stuck in ' + G.phase; }
      else autoStep();
    }
    render();
    const all = G.deck.concat(G.board); for (const q of G.players) all.push(...q.cards);
    return new Set(all).size === all.length ? 'ok' : 'deck broken';
  }, o);
}
async function tryDeal(p, o) { for (let i = 0; i < 40; i++) { const d = await deal(p, o); if (d === 'ok') return true; if (d !== 'over') { console.log('  deal failed:', d, JSON.stringify(o)); return false; } } return false; }
module.exports = { launch, openPage, deal, tryDeal, root };
