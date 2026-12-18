/* Checks the ZIP the way a visitor's browser would see the unpacked folder: opened as plain files, no network. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '..'), zip = path.join(root, 'poker-trainer-website.zip'), dir = path.join(root, 'site-unzipped');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
execFileSync('unzip', ['-q', zip, '-d', dir]);
const site = path.join(dir, 'poker-trainer'), index = path.join(site, 'index.html');
const shots = path.join(root, 'shots-site'); fs.mkdirSync(shots, { recursive: true });
const fails = [], check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

(async () => {
  // every file the page refers to is in the folder
  const html = fs.readFileSync(index, 'utf8'), refs = [...html.matchAll(/(?:href|src|content)="([^"#?]+\.(?:css|js|svg|png|jpg|webmanifest|woff2))(?:\?[^"]*)?"/g)].map(m => m[1]);
  const css = fs.readFileSync(path.join(site, 'css/fonts.css'), 'utf8'), fonts = [...css.matchAll(/url\("\.\.\/([^"]+)"\)/g)].map(m => m[1]);
  const man = JSON.parse(fs.readFileSync(path.join(site, 'site.webmanifest'), 'utf8'));
  const missing = refs.concat(fonts, man.icons.map(i => i.src)).filter(f => !fs.existsSync(path.join(site, f)));
  check(refs.length >= 10 && fonts.length === 5 && !missing.length, `all ${refs.length + fonts.length + man.icons.length} referenced files are in the folder` + (missing.length ? ': missing ' + missing.join(', ') : ''));
  const all = execFileSync('grep', ['-rlE', 'https?://', site, '--include=*.html', '--include=*.css', '--include=*.js', '--include=*.webmanifest']).toString().trim().split('\n').filter(Boolean);
  const outside = [];
  for (const f of all) for (const m of fs.readFileSync(f, 'utf8').matchAll(/https?:\/\/[^\s"'`)<]+/g)) if (!/^http:\/\/www\.w3\.org\/2000\/svg/.test(m[0])) outside.push(path.basename(f) + ': ' + m[0]);
  check(!outside.length, 'no address of another server anywhere in the page, styles or scripts' + (outside.length ? ': ' + outside.slice(0, 5).join(' | ') : ''));
  check(!/claude|anthropic/i.test(html) && !/fonts\.googleapis/.test(html + fs.readFileSync(path.join(site, 'css/style.css'), 'utf8')), 'the page itself carries no claude.ai tags and no Google Fonts link');

  const browser = await chromium.launch({ executablePath: require('../tools/chrome.js'), args: ['--no-sandbox'] });
  const errors = [], requests = [];
  async function open(w, h, scheme) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme || 'light', deviceScaleFactor: 1, offline: true });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error') errors.push(`[${w}] console: ` + m.text()); });
    p.on('pageerror', e => errors.push(`[${w}] pageerror: ` + (e.stack || e.message).slice(0, 500)));
    p.on('request', r => requests.push(r.url()));
    p.on('requestfailed', r => errors.push('request failed: ' + r.url()));
    await p.goto('file://' + index); await p.waitForTimeout(700);
    return p;
  }
  const p = await open(1440, 900);
  // Version 4.1 in the unpacked copy: the start card, then the deal; afterwards the key terms and the why line
  const go = await p.evaluate(() => ({ dealing: UI.dealing, intro: DEAL.intro, card: !$('go').hidden, title: $('go').querySelector('.go-t').textContent, hidden: document.querySelectorAll('#dockMain .hand .card.wait').length }));
  await p.click('#goBtn'); await p.waitForTimeout(500);
  const fly = await p.evaluate(() => ({ dealing: UI.dealing, deck: !$('deck').hidden, got: DEAL.got.reduce((a, b) => a + b, 0), fly: $('fly').children.length }));
  await p.waitForFunction(() => !UI.dealing, null, { timeout: 9000 });
  const marks = await p.evaluate(() => { SET.deal = false; return { n: document.querySelectorAll('dfn.term').length, steps: document.querySelectorAll('#steps .sl dfn.term').length, wait: document.querySelectorAll('.card.wait').length, why: $('dockWhy').textContent.length }; });
  await p.click('#steps dfn.term[data-k="g:blinds"]');
  const tip = await p.evaluate(() => { const r = { open: TIP.open, title: TIP.el.querySelector('#gtipT').textContent }; tipClose(); return r; });
  console.log('     ' + JSON.stringify([go, fly, marks, tip]));
  check(go.dealing && go.intro && go.card && /Jetzt geht/.test(go.title) && go.hidden === 2 && fly.dealing && fly.deck && fly.got + fly.fly >= 2 && marks.wait === 0 && marks.steps === 6 && marks.n >= 15 && marks.why > 20 && tip.open && /^Blinds/.test(tip.title),
    'opens with the start card and deals; then the key terms are marked and explained on a click, and the why line stands under the cards');
  check(requests.length >= 8 && requests.every(u => u.startsWith('file://' + site)), `offline and from files only: ${requests.length} requests, all inside the folder`);
  const st = await p.evaluate(async () => {
    await document.fonts.ready;
    const loaded = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, ''));
    return { standalone: STANDALONE, lang: document.documentElement.lang, game: G.variant + '/' + G.players.length + '/L' + G.level, fonts: [...new Set(loaded)].sort().join(', '),
      brand: getComputedStyle(document.querySelector('.brand')).fontFamily.split(',')[0], header: document.querySelector('.top').tagName, askShown: getComputedStyle($('askBox')).display !== 'none',
      title: document.title, hint: !$('hint').hidden, foot: document.querySelector('.foot').textContent.length > 20 };
  });
  console.log('     ' + JSON.stringify(st));
  check(st.standalone && st.lang === 'de' && st.game === 'holdem/6/L1' && /Bodoni Moda/.test(st.fonts) && /Instrument Sans/.test(st.fonts) && st.header === 'HEADER' && !st.askShown && st.title === 'Poker Trainer' && st.foot,
    'starts in German with Texas Hold\'em, six players, medium opponents; both typefaces come from the folder; no ask-the-coach box');
  await p.screenshot({ path: path.join(shots, 's1-desktop.png') });
  // theme: automatic, light, dark
  const th = await p.evaluate(() => {
    const bg = () => getComputedStyle(document.body).backgroundColor, out = [];
    openSetup(); out.push(!!$('setLook'));
    document.querySelector('#setLook [data-look="dark"]').click(); out.push(document.documentElement.getAttribute('data-theme') + ' ' + bg());
    document.querySelector('#setLook [data-look="light"]').click(); out.push(document.documentElement.getAttribute('data-theme') + ' ' + bg());
    document.querySelector('#setLook [data-look="auto"]').click(); out.push(document.documentElement.getAttribute('data-theme') + ' ' + bg());
    document.querySelector('#setLook [data-look="dark"]').click(); closeDlg('dlgSetup');
    out.push(JSON.parse(localStorage.getItem('pokertrainer1')).set.theme);
    return out;
  });
  console.log('     ' + JSON.stringify(th));
  check(th[0] === true && /^dark rgb\(11, 18, 15\)/.test(th[1]) && /^light rgb\(230, 234, 227\)/.test(th[2]) && /^null rgb\(230, 234, 227\)/.test(th[3]) && th[4] === 'dark', 'the appearance setting switches between automatic, light and dark and is remembered');
  await p.waitForTimeout(300); await p.screenshot({ path: path.join(shots, 's2-desktop-dark-by-setting.png') });
  await p.reload(); await p.waitForTimeout(600);
  check(await p.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark' && SET.theme === 'dark'), 'after a reload the page is dark again');
  // every game plays, with back and forward, in the unpacked copy
  const play = await p.evaluate(() => {
    const out = {}; SET.banter = 0; SET.theme = 'auto'; SET.deal = false; dealSkip(); applyTheme();      // the deal is switched off here: these hands are played without waiting
    const act = () => { const k = peek(); if (k === 'over') { const h = G.players[0]; if (h.stack < G.bb * 20) h.stack = G.buyin; nextHand(); } else if (k === 'hero') { if (G.phase === 'betting') heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); else { UI.discard = G.phase === 'toss' ? [0, 1].slice(0, rulesOf(G.variant).toss) : [0]; heroDraw(); } } else autoStep(); };
    for (const v of VARIANT_KEYS) {
      SET.variant = v; SET.n = 6; cleanSet(); newGame(); stopTimer();
      for (let g = 0; g < 900 && G.handNo < 9; g++) act();
      while (peek() !== 'over') act();
      stopTimer(); const sig = () => JSON.stringify([G.board, G.players.map(q => [q.cards, q.stack])]), end = sig(), hn = G.handNo;
      const re = replayHand(); let n = 0; while (HIST.future.length && n++ < 300) stepForward();
      out[v] = hn + ' hands, replayed the last one ' + (re && sig() === end) + ', ' + n + ' steps';
      openRef('rules'); openRef('rank'); closeDlg('dlgRef');
    }
    for (const l of ['en', 'de']) { setLang(l); SET.catSort = 'name'; SET.catDir = 1; SET.catKind = 'all'; openRef('combos'); document.querySelector('#refBody [data-sort="p3"]').click(); document.querySelector('#refBody [data-row="flush"]').click(); out['combos ' + l] = document.querySelectorAll('#refBody tr.row').length + ' rows, first ' + document.querySelector('#refBody .cat-name').dataset.row; closeDlg('dlgRef'); }
    SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer();
    return out;
  });
  console.log('     ' + JSON.stringify(play));
  check(Object.entries(play).filter(([k]) => !k.startsWith('combos')).every(([, v]) => /replayed the last one true/.test(v)) && /27 rows, first pair/.test(play['combos de']) && /27 rows, first pair/.test(play['combos en']), 'all eight games play and replay; the odds table sorts');
  // Version 4 in the unpacked copy: quiet at first, the odds at the cards, the pictures, music from the folder's own script, a fair deal
  const v4a = await p.evaluate(() => ({ banter: SET.banter, music: MUSIC.on, state: MUSIC.state, fair: G.fair, odds: /Faustregel|Gewinnchance/i.test($('dockInfo').innerText) || peek() !== 'hero' || !heroIn(), become: !!document.querySelector('.become') || G.board.length >= 5 || !heroIn(), restart: !!$('btnRestart') }));
  await p.click('#btnMusic'); await p.waitForTimeout(1300);
  const v4b = await p.evaluate(() => ({ on: MUSIC.on, state: MUSIC.state, piece: MUSIC.info() && MUSIC.info().name })); await p.click('#btnMusic'); await p.waitForTimeout(600);
  const v4c = await p.evaluate(() => ({ on: MUSIC.on, state: MUSIC.state }));
  console.log('     ' + JSON.stringify([v4a, v4b, v4c]));
  check(v4a.banter === 0 && !v4a.music && v4a.state === 'none' && v4a.fair && v4a.odds && v4a.become && v4a.restart && v4b.on && v4b.state === 'running' && !!v4b.piece && !v4c.on && v4c.state === 'suspended',
    'remarks and music are off until switched on; the music plays from the folder alone; the deck is shuffled with secure random numbers');
  await p.evaluate(() => { openRef('combos'); }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(shots, 's3-desktop-combos.png') });
  await p.evaluate(() => { closeDlg('dlgRef'); try { localStorage.removeItem('pokertrainer1'); } catch (e) { /* nothing stored */ } });
  await p.context().close();
  const m = await open(390, 844, 'dark'); await m.screenshot({ path: path.join(shots, 's4-phone-dark-start.png') });
  await m.evaluate(() => dealSkip()); await m.waitForTimeout(200); await m.screenshot({ path: path.join(shots, 's4-phone-dark.png') });
  check(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && getComputedStyle(document.body).backgroundColor === 'rgb(11, 18, 15)'), 'phone width: no sideways scrolling, and a dark system setting gives the dark page');
  await m.context().close();
  await browser.close();
  check(!errors.length, 'no errors in the browser' + (errors.length ? ':\n' + errors.slice(0, 10).join('\n') : ''));
  console.log(fails.length ? fails.length + ' CHECKS FAILED' : 'SITE OK: ' + execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n').filter(f => !f.endsWith('/')).length + ' files in the ZIP, ' + Math.round(fs.statSync(zip).size / 1024) + ' KB');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('HARNESS FAIL', e); process.exit(1); });
