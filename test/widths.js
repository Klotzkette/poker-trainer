/* Every window width from a small phone to a wide desktop, in every game and both languages: nothing may leave the window,
   be cut off or overlap, the header and the toolbar keep tidy rows, and in a window of ordinary height your cards, the odds
   beside them, the line that says why and the buttons are on screen together.
   Usage: node test/widths.js [from] [to] [step]      (default 320 1400 10)
   QUIRKS=1 uses the page without a doctype. GAMES=holdem,omaha5 and LANGS=de limit the run. SHOTS=1 writes pictures to shots-w/. */
const S = require('./scene.js'), fs = require('fs'), path = require('path');
const FROM = +process.argv[2] || 320, TO = +process.argv[3] || 1400, STEP = +process.argv[4] || 10;
const ONLY = (process.env.GAMES || '').split(',').filter(Boolean), LANGS = (process.env.LANGS || 'de,en').split(',');
const COMPACT = 700;                     // up to this width the toolbar has two rows, above it one; the header has two rows up to 640

/* hands that fill the corner with your cards in different ways */
const SCENES = [
  { id: 'holdem pre', variant: 'holdem', hero: 'As 6d', n: 8 },
  { id: 'holdem pair', variant: 'holdem', hero: '8s 8d' },
  { id: 'holdem flop', variant: 'holdem', hero: 'Ah 7h', board: 'Kh 9c 2h', handNo: 128, buyins: 25 },
  { id: 'holdem big draw', variant: 'holdem', hero: 'Jh Th', board: '9h 8h 2c' },
  { id: 'holdem turn', variant: 'holdem', hero: 'Ah 7h', board: 'Kh 9c 2h 3s' },
  { id: 'holdem river', variant: 'holdem', hero: 'Ah 7h', board: 'Kh 9c 2h 3s 4d' },
  { id: 'holdem end', variant: 'holdem', hero: 'Ah Ad', toEnd: true },
  { id: 'holdem quiz', variant: 'holdem', hero: 'Ah 7h', board: 'Kh 9c 2h', coach: 'quiz' },
  { id: 'holdem coach off', variant: 'holdem', hero: 'Ah 7h', board: 'Kh 9c 2h', coach: 'off' },
  { id: 'limit flop', variant: 'limit', hero: 'Qs Js', board: 'Ts 9d 2s' },
  { id: 'short flop', variant: 'short', hero: 'Ah 9h', board: 'Kh 8c 7h' },
  { id: 'pineapple pre', variant: 'pineapple', hero: 'As Kd 7c', anyPhase: true },
  { id: 'pineapple flop', variant: 'pineapple', hero: 'Ah 7h 2c', board: 'Kh 9c 3h', anyPhase: true },
  { id: 'irish pre', variant: 'irish', hero: 'As Kd 7c 6c', anyPhase: true },
  { id: 'irish flop', variant: 'irish', hero: 'Ah 7h Kd 6c', board: 'Qh 9c 2h', anyPhase: true },
  { id: 'omaha pre', variant: 'omaha', hero: 'Ah Kh 7d 6c' },
  { id: 'omaha flop', variant: 'omaha', hero: 'Ah Kh 7d 6c', board: 'Qh 9c 2h', n: 8 },
  { id: 'omaha5 pre', variant: 'omaha5', hero: 'Ah Kh 7d 6c 2s' },
  { id: 'omaha5 flop', variant: 'omaha5', hero: 'Ah Kh 7d 6c 2s', board: 'Qh 9c 3h', handNo: 31, buyins: 2 },
  { id: 'draw first', variant: 'draw', hero: 'Ah Kh 7h 6h 2s', anyPhase: true },
];

/* runs in the page: everything that is wrong at this width */
function measure(COMPACT) {
  const W = document.documentElement.clientWidth, bad = [];
  const vis = e => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const R = e => e.getBoundingClientRect();
  const over = document.documentElement.scrollWidth - W;
  if (over > 0) bad.push('sideways scrolling ' + over + ' px');
  // nothing of these leaves the window to the left or the right
  for (const sel of ['.top', '.topbar > *', '.toolbar > *', '.steps li', '#table', '.seat', '#dock .me', '#dock .hand', '#dockInfo', '#dockInfo .o-t', '#dockInfo .o-w', '#dockInfo .hlabel', '#dockWhy', '#actions', '#actions button', '.strip']) {
    for (const e of document.querySelectorAll(sel)) {
      if (!vis(e)) continue; const b = R(e); if (b.width === 0) continue;
      if (b.left < -0.5 || b.right > W + 0.5) { bad.push(`${sel} outside the window (${Math.round(b.left)}..${Math.round(b.right)} of ${W})`); break; }
    }
  }
  // the corner with your cards: name plate, cards and the plate with the odds do not cover one another, and the plate shows all of its content
  const dock = document.getElementById('dock'), me = dock.querySelector('.me'), hand = dock.querySelector('.hand'), info = document.getElementById('dockInfo');
  const cut = (a, b) => { if (!vis(a) || !vis(b)) return 0; const x = R(a), y = R(b); return Math.max(0, Math.min(x.right, y.right) - Math.max(x.left, y.left)) * Math.max(0, Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top)); };
  const boxed = info.firstChild && getComputedStyle(info).display !== 'contents';
  if (boxed && cut(info, hand) > 40) bad.push('the odds plate covers your cards');
  if (boxed && cut(info, me) > 4) bad.push('the odds plate covers your name plate');
  if (boxed && info.scrollWidth > info.clientWidth + 1) bad.push(`the odds plate is too narrow for its content (${info.scrollWidth} in ${info.clientWidth})`);
  if (vis(me) && R(me).left < R(dock).left - 1 && !dock.classList.contains('mini')) bad.push('your name plate sticks out of the corner on the left');
  // the line that says why: under your cards, in one piece, covering nothing
  const why = document.getElementById('dockWhy'), said = why.textContent.trim().length > 1;
  if (said && vis(why)) {
    if (why.scrollWidth > why.clientWidth + 1) bad.push('the why line is cut');
    for (const [what, e] of [['your cards', hand], ['your name plate', me], ['the odds', boxed ? info : dock.querySelector('.odds')]]) if (cut(why, e) > 4) bad.push('the why line covers ' + what);
    if (R(why).left < R(dock).left - 1 || R(why).right > R(dock).right + 1) bad.push('the why line leaves your corner');
    const lh = parseFloat(getComputedStyle(why).lineHeight) || 17, rowsY = Math.round(why.getBoundingClientRect().height / lh);
    if (!dock.classList.contains('mini') && rowsY > (dock.clientWidth >= 760 ? 2 : 3)) bad.push(`the why line takes ${rowsY} rows`);      // two rows are kept free for it; three kinds of outs at once may need a third where it is narrow
  }
  if (dock.classList.contains('mini')) {                           // cards, name, hand and odds in the panel with the buttons
    const parts = [['your cards', hand], ['your name', me], ['the name of your hand', dock.querySelector('.hlabel')], ['the odds', dock.querySelector('.odds')]].filter(q => vis(q[1]) && R(q[1]).width > 0);
    const dr = R(dock);
    for (let i = 0; i < parts.length; i++) {
      const b = R(parts[i][1]); if (b.left < dr.left - 1 || b.right > dr.right + 1) bad.push(parts[i][0] + ' leave the panel');
      for (let j = i + 1; j < parts.length; j++) if (cut(parts[i][1], parts[j][1]) > 6) bad.push(`in the panel ${parts[i][0]} and ${parts[j][0]} collide`);
    }
    for (const q of parts) if (q[1].scrollWidth > q[1].clientWidth + 1 && q[0] !== 'your cards') bad.push(q[0] + ' is cut in the panel');
  }
  const tbl = info.querySelector('.o-t');
  if (tbl && vis(tbl)) for (const c of tbl.querySelectorAll('td, th')) { if (c.scrollWidth > c.clientWidth + 1) { bad.push('a cell of the odds table is cut'); break; } }
  // the strip under the buttons that leads to the coach: its label stands in it, at its right end
  const strip = document.getElementById('strip'), sgo = strip && strip.querySelector('span:last-child');
  if (vis(strip) && sgo) { const a = R(strip), b = R(sgo); if (getComputedStyle(sgo).position !== 'static' || b.top < a.top - 1 || b.bottom > a.bottom + 1 || b.right > a.right + 1 || b.left < a.left + a.width / 3) bad.push('the label of the strip to the coach is not in the strip'); }
  // the sign at your cards ("Was ist möglich?"): in the window, on your cards, and on nothing else that is written
  const sign = dock.querySelector('.hposs');
  if (vis(sign)) {
    const q = R(sign), touch = e => { if (!vis(e)) return 0; const r = document.createRange(); r.selectNodeContents(e); let a = 0; for (const t of r.getClientRects()) a += Math.max(0, Math.min(q.right, t.right) - Math.max(q.left, t.left)) * Math.max(0, Math.min(q.bottom, t.bottom) - Math.max(q.top, t.top)); return a; };
    if (q.left < -0.5 || q.right > W + 0.5) bad.push('the sign at your cards leaves the window');
    if (cut(sign, hand) < 60) bad.push('the sign is not at your cards');
    for (const [what, e] of [['the why line', why], ['the name of your hand', dock.querySelector('.hlabel')], ['the odds', dock.querySelector('.odds')], ['your name', dock.querySelector('.me .who')]]) if (touch(e) > 3) bad.push('the sign at your cards covers ' + what);
    if (boxed && cut(sign, info) > 8) bad.push('the sign at your cards covers the odds plate');
    if (!dock.classList.contains('mini') && sign.classList.contains('corner') !== !!hand.querySelector('.pick')) bad.push('the sign has the wrong shape for these cards');
  } else if (hand && hand.children.length && !document.getElementById('app').classList.contains('dealing')) bad.push('no sign at your cards');
  // wherever the plate stands beside or under your cards it is complete: the chance in words gives way only in the panel of a narrow phone or a narrow low window
  if (dock.classList.contains('nofq') && !dock.classList.contains('mini')) bad.push('the plate has no room for the chance in words');
  if (tbl && vis(tbl) && !dock.classList.contains('nofq') && ![...tbl.querySelectorAll('.o-f')].every(vis)) bad.push('the chance in words is hidden');
  // header and toolbar: tidy rows
  const lines = sel => { const tops = []; for (const e of document.querySelectorAll(sel)) { if (!vis(e) || R(e).width === 0) continue; const b = R(e), mid = b.top + b.height / 2; if (!tops.some(t => Math.abs(t - mid) < 14)) tops.push(mid); } return tops.length; };
  const hl = lines('.topbar > *'), tl = lines('.toolbar > .btn, .toolbar > .seg');
  if (hl > (W > 640 ? 1 : 2)) bad.push(`header in ${hl} rows`);
  if (tl > (W > COMPACT ? 1 : 2)) bad.push(`toolbar in ${tl} rows`);
  // no label of the header, the toolbar or the step strip is cut or broken in the middle of a word
  const rows = e => { const r = document.createRange(); r.selectNodeContents(e); const ys = []; for (const q of r.getClientRects()) { if (q.width > 0 && !ys.some(y => Math.abs(y - q.top) < 4)) ys.push(q.top); } return ys.length; };
  for (const e of document.querySelectorAll('.steps .sl')) { if (vis(e) && W >= 340 && rows(e) > 1) { bad.push('a step label breaks: ' + e.textContent); break; } }
  for (const e of document.querySelectorAll('.brand span:last-child, .toolbar .btn, .toolbar .seg button, #sess')) { if (vis(e) && (rows(e) > 1 || e.scrollWidth > e.clientWidth + 1)) { bad.push('cut or broken: ' + e.textContent.trim().slice(0, 24)); break; } }
  return { W, bad, cls: dock.className.replace('dock', '').trim(), hl, tl };
}
/* in a window of this height: are your cards, the odds and the buttons on screen at once, without scrolling? */
function together() {
  window.scrollTo(0, 0);
  const H = window.innerHeight, R = e => e.getBoundingClientRect(), vis = e => e && e.getClientRects().length > 0;
  const hand = document.querySelector('#dock .hand'), info = document.getElementById('dockInfo'), act = document.getElementById('actions'), tbl = document.getElementById('table');
  const a = R(act), bad = [];
  if (a.bottom > H + 1) bad.push(`buttons end ${Math.round(a.bottom - H)} px below the window`);
  if (vis(hand) && R(hand).bottom > a.top + 6 && !document.getElementById('dock').classList.contains('mini')) bad.push(`the bar with the buttons covers ${Math.round(R(hand).bottom - a.top)} px of your cards`);
  if (info.firstChild && getComputedStyle(info).display !== 'contents' && R(info).bottom > a.top + 6) bad.push(`the bar with the buttons covers ${Math.round(R(info).bottom - a.top)} px of the odds`);
  const why = document.getElementById('dockWhy');
  if (why.textContent.trim().length > 1 && vis(why) && !document.getElementById('dock').classList.contains('mini') && R(why).bottom > a.top + 3) bad.push(`the bar with the buttons covers ${Math.round(R(why).bottom - a.top)} px of the why line`);
  if (why.textContent.trim().length > 1 && vis(why) && (R(why).top < 0 || R(why).bottom > H + 1)) bad.push('the why line is not on screen');
  return { bad, table: Math.round(R(tbl).width) + 'x' + Math.round(R(tbl).height), actTop: Math.round(a.top), H };
}

/* after a change of the window: wait until the page has taken it in (the page lays itself out over two or three frames),
   however busy the machine is, instead of a fixed time */
const settled = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 25))))));

(async () => {
  const browser = await S.launch(), fails = [], notes = [];
  const scenes = SCENES.filter(s => !ONLY.length || ONLY.includes(s.variant));
  let n = 0;
  if (process.env.SHOTS) fs.mkdirSync(path.join(S.root, 'shots-w'), { recursive: true });
  for (const lang of LANGS) for (const sc of scenes) {
    const p = await S.openPage(browser, 1280, 900);
    if (!await S.tryDeal(p, Object.assign({ lang }, sc))) { fails.push(`${lang}/${sc.id}: could not set the scene`); await p.context().close(); continue; }
    await p.waitForTimeout(450);                                   // the chance to win arrives a moment later
    const modes = {};
    for (let w = FROM; w <= TO; w += STEP) {
      await p.setViewportSize({ width: w, height: 900 }); await settled(p);
      const m = await p.evaluate(measure, COMPACT); n++;
      modes[m.cls || 'wide'] = (modes[m.cls || 'wide'] || []).concat(w);
      for (const b of m.bad) fails.push(`${lang}/${sc.id} at ${w}: ${b}`);
      if (process.env.SHOTS && (m.bad.length || process.env.SHOTS.split(',').includes(String(w)))) await p.screenshot({ path: path.join(S.root, 'shots-w', `${sc.id.replace(/\s+/g, '-')}-${lang}-${w}.png`) });
    }
    notes.push(`${lang}/${sc.id}: ` + Object.keys(modes).map(k => `${k} ${modes[k][0]}–${modes[k][modes[k].length - 1]}`).join(', '));
    // the same in a low window: above the phone widths the cards then sit in the panel with the buttons
    for (let w = Math.max(FROM, 650); w <= TO; w += STEP * 3) {
      await p.setViewportSize({ width: w, height: 640 }); await settled(p);
      const m = await p.evaluate(measure, COMPACT); n++;
      for (const b of m.bad) fails.push(`${lang}/${sc.id} low at ${w}: ${b}`);
      if (process.env.SHOTS && m.bad.length) await p.screenshot({ path: path.join(S.root, 'shots-w', `${sc.id.replace(/\s+/g, '-')}-${lang}-low-${w}.png`) });
    }
    // windows as they are beside a chat, on a laptop and on a desktop screen
    if (sc.board && !sc.toEnd && sc.coach !== 'off') for (const [w, h] of [[660, 720], [700, 720], [720, 740], [760, 760], [820, 760], [900, 780], [1000, 800], [1024, 740], [1100, 760], [1200, 760], [1280, 720], [1366, 700], [1440, 780], [1680, 940]]) {
      await p.setViewportSize({ width: w, height: h }); await settled(p); await p.waitForTimeout(60);
      const t = await p.evaluate(together); n++;
      for (const b of t.bad) fails.push(`${lang}/${sc.id} in a ${w}×${h} window: ${b} (table ${t.table})`);
    }
    if (p.errors.length) fails.push(`${lang}/${sc.id}: ` + p.errors[0]);
    await p.context().close();
  }
  // opened afresh in a window of this size: the arrangement is right at once, and the same as after the window changes
  for (const [w, h, variant] of [[700, 720, 'holdem'], [1366, 600, 'holdem'], [820, 700, 'omaha'], [1280, 800, 'holdem'], [760, 900, 'omaha5'], [390, 844, 'holdem']]) {
    const p = await S.openPage(browser, w, h);
    const st = () => p.evaluate(() => ({ panel: $('hold').classList.contains('panel'), dock: $('dock').className, fit: document.querySelector('.play').dataset.fit, table: Math.round($('table').getBoundingClientRect().width) }));
    await p.evaluate(v => { SET.variant = v; SET.n = 6; SET.hint = false; cleanSet(); applyStatic(); newGame(); stopTimer(); }, variant);
    await p.waitForTimeout(350); const first = await st();
    await p.evaluate(() => window.dispatchEvent(new Event('resize'))); await p.waitForTimeout(250); const again = await st(); n++;
    if (first.panel !== again.panel || first.dock !== again.dock || Math.abs(first.table - again.table) > 2) fails.push(`opened in a ${w}×${h} window (${variant}): ${JSON.stringify(first)} at first, ${JSON.stringify(again)} after the window changed`);
    notes.push(`opened in ${w}×${h} (${variant}): ` + JSON.stringify(first));
    await p.context().close();
  }
  await browser.close();
  if (process.env.VERBOSE) console.log(notes.join('\n'));
  // the same complaint at many widths in a row is one line
  const grouped = new Map();
  for (const f of fails) { const m = /^(.*?) at (\d+): (.*)$/.exec(f); if (!m) { grouped.set(f, null); continue; } const k = m[1] + ' | ' + m[3].replace(/\d+/g, '#'); if (!grouped.has(k)) grouped.set(k, []); grouped.get(k).push(+m[2]); }
  const span = ws => { const out = []; let a = ws[0], b = ws[0]; for (const w of ws.slice(1)) { if (w - b <= STEP) b = w; else { out.push(a === b ? '' + a : a + '–' + b); a = b = w; } } out.push(a === b ? '' + a : a + '–' + b); return out.join(', '); };
  console.log(`${n} measurements: ${scenes.length} hands × ${LANGS.length} languages, widths ${FROM}–${TO} in steps of ${STEP}${process.env.QUIRKS ? ', without a doctype' : ''}`);
  if (!fails.length) { console.log('WIDTHS OK: nothing leaves the window, is cut off or overlaps; cards, odds, the why line and buttons are on screen together'); return; }
  console.log(`WIDTHS: ${fails.length} complaints in ${grouped.size} groups`);
  for (const [k, ws] of grouped) console.log('  ' + (ws ? k + ' | at ' + span(ws) : k));
  process.exit(1);
})();
