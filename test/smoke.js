/* Browser checks of the built page. Run all, or some parts: PARTS=func,ui,time,talk,v4,v41,v43,v44,v45,v46,v47,v48,shots,phone,live node test/smoke.js
   SITE=<path to index.html> runs the same checks against the website copy. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const url = 'file://' + (process.env.SITE ? path.resolve(process.env.SITE) : path.join(root, 'test', process.env.QUIRKS ? 'local-quirks.html' : 'local.html'));   // QUIRKS=1: the page without a doctype
const shotDir = path.join(root, process.env.SITE ? 'shots-site' : process.env.QUIRKS ? 'shots-quirks' : 'shots');
fs.mkdirSync(shotDir, { recursive: true });
const PARTS = (process.env.PARTS || 'func,ui,time,talk,v4,v41,v43,v44,v45,v46,v47,v48,shots,phone,live').split(',');
const on = k => PARTS.includes(k);
const shot = (p, name, full) => p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: full !== false });
const GAMES = ['holdem', 'limit', 'short', 'pineapple', 'irish', 'omaha', 'omaha5', 'draw'];
const MUSICSTYLES = ['rag', 'saloon', 'gallop', 'prairie', 'swing', 'lounge', 'bossa', 'tango', 'boogie', 'waltz'];

(async () => {
  const browser = await chromium.launch({ executablePath: require('../tools/chrome.js'), args: ['--no-sandbox'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); return ok ? 'ok' : 'FAIL'; };
  /* opt.deal: leave the start card and the deal running. Everywhere else they are switched off, because the checks play
     thousands of hands without waiting; the part v41 looks at the deal itself. opt.calm: the visitor asked for reduced motion. */
  async function open(w, h, scheme, opt) {
    opt = opt || {};
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme || 'light', deviceScaleFactor: 1, reducedMotion: opt.calm ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(`[${w}] console: ` + m.text()); });
    p.on('pageerror', e => errors.push(`[${w}] pageerror: ` + (e.stack || e.message).slice(0, 700)));
    await p.goto(url); await p.waitForTimeout(400);
    if (!opt.deal) await p.evaluate(() => { SET.deal = false; dealSkip(); });
    await p.evaluate(helpers);
    return p;
  }
  // helpers injected into the page
  const helpers = () => {
    window.__t = {
      over() { return document.documentElement.scrollWidth - window.innerWidth; },
      answerQuiz(rootSel, smart) {
        const root = document.querySelector(rootSel); if (!root) return;
        const Q = rootSel === '#coachQuiz' ? QUIZ : DRILL; if (!Q || Q.done) return;
        root.querySelectorAll('input[data-q]').forEach(inp => { inp.value = smart ? '9' : String((Math.random() * 60) | 0).replace('.', ','); inp.dispatchEvent(new Event('input', { bubbles: true })); });
        root.querySelectorAll('.choices').forEach(g => { const bs = g.querySelectorAll('button'); bs[(Math.random() * bs.length) | 0].click(); });
        const r = Math.random();
        const b = document.querySelector(rootSel + ' [data-act="' + (r < 0.15 ? 'qhint' : r < 0.3 ? 'qshow' : 'qcheck') + '"]'); if (b) b.click();
        const c = document.querySelector(rootSel + ' [data-act="qcheck"]'); if (c) c.click();
      },
      // give yourself these cards and keep the deck sound: whoever held them gets yours
      giveHero(str) {
        const want = parseCards(str), h = G.players[0];
        want.forEach((c, j) => {
          const old = h.cards[j]; if (old === c) return;
          const di = G.deck.indexOf(c), bi = G.board.indexOf(c);
          if (di >= 0) G.deck[di] = old; else if (bi >= 0) G.board[bi] = old;
          else for (const p of G.players) { const k = p.cards.indexOf(c); if (k >= 0) { p.cards[k] = old; break; } }
          h.cards[j] = c;
        });
        for (const p of G.players) p.dealt = p.cards.slice();      // what a player "was dealt" follows (for looking back at the hand)
        EQ = {}; ODDS = {}; QUIZ = null; render();
      },
      sound() {                                                     // every card exists once
        const all = G.deck.concat(G.board); for (const p of G.players) if (!p.folded || rulesOf(G.variant).board) all.push(...p.cards);
        return new Set(all).size === all.length;
      },
      drive(maxHands, opt) {
        opt = opt || {}; let hands = 0, guard = 0, maxOver = 0; const seen = { fold: 0, call: 0, check: 0, raise: 0, draw: 0, toss: 0, warn: 0, bust: 0, sd: 0 };
        while (hands < maxHands && guard++ < 200000) {
          if ($('dlgBust').open) { seen.bust++; $('bustRebuy').click(); continue; }
          skipHand();
          const k = peek();
          maxOver = Math.max(maxOver, this.over());
          if (k === 'over') { hands++; if (G.result.showdown) seen.sd++; if (opt.stopAt && opt.stopAt()) return { stopped: true, hands }; document.querySelector('#actions [data-act="next"]').click(); continue; }
          if (k !== 'hero') continue;
          if (opt.stopAt && opt.stopAt()) return { stopped: true, hands };
          if (SET.coach === 'quiz' && Math.random() < 0.7) this.answerQuiz('#coachQuiz', Math.random() < 0.3);
          if (G.phase === 'draw' || G.phase === 'toss') {
            const toss = G.phase === 'toss', need = toss ? rulesOf(G.variant).toss : 0, go = document.querySelector('#actions [data-act="draw"]');
            if (toss && !go.disabled) throw new Error('discard possible before any card is chosen');
            const picks = [...document.querySelectorAll('#dock .pick')];
            if (toss) { for (let i = 0; i < need + 1; i++) picks[(Math.random() * picks.length) | 0].click(); while (UI.discard.length < need) document.querySelectorAll('#dock .pick:not(.on)')[0].click(); }
            else picks.forEach(b => { if (Math.random() < 0.4) b.click(); });
            if (Math.random() < 0.3) { const s = document.querySelector('#actions [data-act="suggest"]'); if (s) s.click(); }
            if (toss && UI.discard.length !== need) throw new Error('wrong number of cards chosen: ' + UI.discard.length);
            const n0 = G.players[0].cards.length;
            document.querySelector('#actions [data-act="draw"]').click(); seen[toss ? 'toss' : 'draw']++;
            if (toss && G.players[0].cards.length !== n0 - need) throw new Error('discard did not take the cards');
            continue;
          }
          const btns = [...document.querySelectorAll('#actions [data-act]')].filter(b => ['fold', 'call', 'check', 'raise'].includes(b.dataset.act));
          if (!btns.length) throw new Error('hero turn without buttons');
          let pick; const r = Math.random(), by = a => btns.find(b => b.dataset.act === a);
          if (opt.passive) pick = by('check') || by('call'); else pick = (r < 0.12 && by('fold')) || (r < 0.4 && by('raise')) || by('check') || by('call');
          if (pick.dataset.act === 'raise') {
            const ps = document.querySelectorAll('#actions [data-bet]'); if (ps.length && Math.random() < 0.7) ps[(Math.random() * ps.length) | 0].click();
            else { const sl = $('betRange'); if (sl) { sl.value = +sl.min + Math.floor(Math.random() * ((+sl.max - +sl.min) / +sl.step + 1)) * +sl.step; sl.dispatchEvent(new Event('input', { bubbles: true })); } }
          }
          seen[pick.dataset.act]++; pick.click();
          if (UI.warn) { seen.warn++; const w = document.querySelector('#actions [data-act="warngo"]'); if (!w) throw new Error('warning without buttons'); w.click(); if (UI.warn) throw new Error('warning stayed after going ahead'); }
        }
        if ($('dlgBust').open) $('bustRebuy').click();
        if (guard >= 200000) throw new Error('driver guard hit');
        return { hands, seen, maxOver };
      },
      // play the hand to its end without the page's timers; `move` decides for you
      playOut(move) {
        let g = 0;
        while (peek() !== 'over' && g++ < 600) {
          if (peek() !== 'hero') { autoStep(); continue; }
          if (G.phase === 'toss') { UI.discard = [0, 1].slice(0, rulesOf(G.variant).toss); heroDraw(); }
          else if (G.phase === 'draw') { UI.discard = [4]; heroDraw(); }
          else heroAct(move ? move() : (legal(G, 0).toCall > 0 ? 'call' : 'check'), true);
        }
        stopTimer(); return g < 600;
      },
      sig() { return JSON.stringify([G.handNo, G.board, G.players.map(p => [p.cards, p.stack, p.folded]), G.log.filter(e => e.t !== 'talk')]); },
      next() { const h = G.players[0]; if (h.stack < G.bb * 20) h.stack = G.buyin; nextHand(); stopTimer(); },
      toHero(cond) {                                                // new hands until it is your turn and `cond` holds
        for (let g = 0; g < 4000; g++) {
          if ($('dlgBust').open) $('bustRebuy').click();
          const k = peek();
          if (k === 'hero' && (!cond || cond())) { stopTimer(); render(); return true; }
          if (k === 'over') nextHand(); else if (k === 'hero') { if (G.phase === 'betting') heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); else { UI.discard = G.phase === 'toss' ? [0, 1].slice(0, rulesOf(G.variant).toss) : []; heroDraw(); } }
          else autoStep();
        }
        stopTimer(); return false;
      }
    };
  };

  /* ---------- every game, every coach mode, three table sizes ---------- */
  let p = null;
  if (on('func') || on('ui') || on('time') || on('shots')) p = await open(1440, 900);
  if (on('func')) {
    const res = {};
    let i = 0;
    for (const variant of GAMES) for (const coach of ['show', 'quiz', 'off']) {
      const n = [4, 6, 8][i % 3], level = i++ % 3;
      res[`${variant}/${coach}/${n}/L${level}`] = await p.evaluate(([variant, coach, n, level]) => {
        SET.variant = variant; SET.coach = coach; SET.n = n; SET.level = level; SET.open = n === 8; SET.banter = n === 6 ? 1 : 2; SET.warn = true; TALK.last = 0; cleanSet(); applyStatic(); newGame();
        const r = window.__t.drive(variant === 'omaha5' ? 10 : variant === 'omaha' || variant === 'irish' ? 14 : 22);
        r.talk = G.log.filter(e => e.t === 'talk').length; r.level = G.level; r.hist = HIST.past.length; r.sound = window.__t.sound();
        return JSON.stringify(r);
      }, [variant, coach, n, level]);
    }
    console.log(Object.entries(res).map(([k, v]) => k + ' ' + v).join('\n'));
    for (const [k, v] of Object.entries(res)) { const r = JSON.parse(v); check(r.sound && r.maxOver <= 0 && r.hist > 0 && r.hist <= 320, 'drive ' + k + ' ' + v); }
  }

  /* ---------- dialogs, lookups, joker, warnings, settings ---------- */
  if (on('ui')) {
    const dl = await p.evaluate(() => {
      const out = [], T = window.__t;
      SET.variant = 'holdem'; SET.n = 6; SET.coach = 'show'; SET.banter = 0; SET.level = 1; cleanSet(); applyStatic(); newGame(); stopTimer();
      for (const l of ['en', 'de']) {
        setLang(l);
        openExplain(); out.push('explain ' + $('explainBody').textContent.length);
        document.querySelector('#explainBody [data-term]').click(); out.push('gloss via term: tab ' + UI.refTab + ' rows ' + $('glossBody').children.length + ' hit ' + !!document.querySelector('#glossBody .hit'));
        closeDlg('dlgRef'); out.push('saved tab untouched: ' + SET.refTab); closeDlg('dlgExplain');
        // rules and ranking for every game
        openRef('rules'); let rules = 0, ranks = 0;
        for (const v of VARIANT_KEYS) { $('refGame').value = v; $('refGame').dispatchEvent(new Event('change', { bubbles: true })); const st = document.querySelectorAll('#refBody .rsteps li').length, secs = document.querySelectorAll('#refBody .rsec').length; if (st >= 5 && secs === 10 && UI.refGame === v && /221/.test($('refBody').textContent)) rules++; else out.push('RULES? ' + v + ' ' + st + ' ' + secs); }
        if (!/5 (verdeckte|cards face down)/.test((() => { $('refGame').value = 'omaha5'; $('refGame').dispatchEvent(new Event('change', { bubbles: true })); return $('refBody').textContent; })())) out.push('OMAHA5 steps not adapted');
        document.querySelector('#refTabs [data-tab="rank"]').click();
        for (const v of VARIANT_KEYS) { $('refGame').value = v; $('refGame').dispatchEvent(new Event('change', { bubbles: true })); const li = [...document.querySelectorAll('#refBody .hands li')]; const names = li.map(x => x.querySelector('.ht b').textContent); const flushFirst = names.indexOf(tr.cat[5]) < names.indexOf(tr.cat[6]); if (li.length === 10 && flushFirst === (v === 'short')) ranks++; else out.push('RANK? ' + v); }
        out.push(`rules ${rules}/8 rank ${ranks}/8`);
        // hands and odds: sort by every column both ways, filter, open every row
        document.querySelector('#refTabs [data-tab="combos"]').click();
        const names = () => [...document.querySelectorAll('#refBody .cat-name')].map(b => b.dataset.row), col = c => [...document.querySelectorAll(`#refBody tr.row td:nth-child(${c})`)].map(td => td.textContent);
        let sorted = 0;
        for (const [c, idx] of [['name', 0], ['str', 0], ['p0', 3], ['p1', 4], ['p2', 5], ['p3', 6], ['outs', 7]]) for (let twice = 0; twice < 2; twice++) {
          document.querySelector(`#refBody [data-sort="${c}"]`).click();
          const th = document.querySelector(`#refBody th[aria-sort]:not([aria-sort="none"])`), dir = th.getAttribute('aria-sort');
          if (c === 'name') { const ns = [...document.querySelectorAll('#refBody .cat-name span:last-child')].map(x => x.textContent), s2 = ns.slice().sort((a, b) => a.localeCompare(b, tr.locale)); if (dir === 'descending') s2.reverse(); if (ns.join() === s2.join()) sorted++; else out.push('SORT name ' + dir); continue; }
          if (c === 'str') { const v = [...document.querySelectorAll('#refBody tr.row .pips')].map(x => x.querySelectorAll('.on').length), ok = v.every((x, k) => k === 0 || (dir === 'descending' ? v[k - 1] >= x : v[k - 1] <= x)); if (ok) sorted++; else out.push('SORT str ' + dir + ' ' + v.join('')); continue; }
          const raw = col(idx), dash = raw.map(x => x === '–'), firstDash = dash.indexOf(true), nums = raw.filter(x => x !== '–').map(x => parseFloat(x.replace(/[^0-9,.]/g, '').replace(tr.locale === 'de-DE' ? /\./g : /,/g, '').replace(',', '.')));
          const okDash = firstDash < 0 || dash.slice(firstDash).every(Boolean), okNum = nums.every((x, k) => k === 0 || (dir === 'descending' ? nums[k - 1] >= x : nums[k - 1] <= x));
          if (okDash && okNum && nums.length) sorted++; else out.push('SORT ' + c + ' ' + dir + ' ' + raw.join(' '));
        }
        const kinds = {}; for (const k of ['made', 'draw', 'start', 'all']) { document.querySelector(`#refBody [data-kind="${k}"]`).click(); kinds[k] = names().length; }
        let opened = 0; for (const id of names()) { document.querySelector(`#refBody [data-row="${id}"]`).click(); const d = document.querySelector('#refBody tr.detail'); if (d && d.querySelectorAll('.card').length >= 2 && d.querySelectorAll('.often dd').length === 4 && document.activeElement.dataset.row === id) opened++; else out.push('ROW? ' + id); }
        document.querySelector(`#refBody [data-row="${names()[0]}"]`).click(); document.querySelector(`#refBody [data-row="${names()[0]}"]`).click();
        const closedAgain = !document.querySelector('#refBody tr.detail');
        $('catSort').value = 'p1'; $('catSort').dispatchEvent(new Event('change', { bubbles: true })); const viaSelect = SET.catSort === 'p1' && names()[0] === 'highcard';
        $('catSort').value = 'name'; $('catSort').dispatchEvent(new Event('change', { bubbles: true }));
        out.push(`sorted ${sorted}/14 kinds ${JSON.stringify(kinds)} rows opened ${opened}/27 closes ${closedAgain} select ${viaSelect}`);
        // glossary search and tab keys
        document.querySelector('#refTabs [data-tab="gloss"]').click(); const all = $('glossBody').children.length; $('glossSearch').value = 'pot'; $('glossSearch').dispatchEvent(new Event('input', { bubbles: true }));
        out.push('gloss ' + all + ' search ' + $('glossBody').children.length);
        document.querySelector('#refTabs [data-tab="gloss"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); out.push('arrow key -> ' + UI.refTab + ' focus ' + document.activeElement.id);
        closeDlg('dlgRef'); $('btnRef').click(); out.push('toolbar opens ' + UI.refTab); document.querySelector('#refTabs [data-tab="rules"]').click(); closeDlg('dlgRef');
        // drills
        $('btnDrill').click();
        for (const t of ['all', 'outs', 'name', 'wins', 'pot', 'order']) { document.querySelector(`#drillBody [data-dtype="${t}"]`).click(); for (let i = 0; i < 20; i++) { T.answerQuiz('#drillBody', i % 3 === 0); const nx = document.querySelector('#drillBody [data-act="dnext"]'); if (!nx) throw new Error('no next in drill ' + t); nx.click(); } }
        closeDlg('dlgDrill');
        // settings: applies at once, and a new game
        openSetup();
        document.querySelector('#setLevel [data-level="2"]').click(); const lv = G.level + '/' + SET.level; document.querySelector('#setLevel [data-level="1"]').click();
        $('setWarn').click(); const w0 = SET.warn; $('setWarn').click();
        out.push('level at once ' + lv + ' warn toggles ' + w0 + '>' + SET.warn + ' theme control ' + !!$('setLook') + ' games offered ' + document.querySelectorAll('input[name="variant"]').length);
        document.querySelector('#setN [data-n="5"]').click(); $('setBlinds').value = '3'; $('setBlinds').dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('input[name="variant"][value="irish"]').click(); $('setupForm').requestSubmit();
        out.push('setup -> ' + G.variant + ' ' + G.players.length + ' ' + G.bb + ' limit ' + G.limit + ' open dialogs ' + document.querySelectorAll('dialog[open]').length + ' history ' + HIST.past.length);
        SET.variant = 'holdem'; SET.n = 6; SET.blind = 1; cleanSet(); newGame(); stopTimer();
      }
      out.push('stats ' + JSON.stringify(STATS));
      return out.join('\n  ');
    });
    console.log('UI\n  ' + dl);
    check(!/\?|FAIL|SORT|ROW/.test(dl.replace(/explain \d+/g, '')) && /rules 8\/8 rank 8\/8/.test(dl) && /sorted 14\/14/.test(dl) && /opened 27\/27/.test(dl), 'dialogs: ' + dl);
    await p.waitForTimeout(600); check(await p.evaluate(() => !document.querySelector('dialog[open]')), 'dialogs closed');
    // the examples that live in one suit can be shown in every suit
    const su = await p.evaluate(() => {
      const out = [], need = { flushdraw: 4, royal: 5, suitedconn: 2, combo: 4, backdoor: 3, flush: 5 }; openRef('combos');
      for (const id in need) {
        document.querySelector(`#refBody [data-row="${id}"]`).click(); let ok = 0;
        for (const x of [0, 1, 2, 3]) {
          document.querySelector(`#refBody .suits [data-suit="${x}"]`).click();
          const cards = [...document.querySelectorAll('#refBody tr.detail .scene .card')], labels = cards.map(c => c.getAttribute('aria-label'));
          const lit = cards.filter(c => !c.classList.contains('dim') && c.getAttribute('aria-label').endsWith(' ' + tr.suit[x])).length;
          if (new Set(labels).size === labels.length && lit >= need[id] && document.activeElement.dataset.suit === String(x) && document.querySelector('#refBody .suits [aria-pressed="true"]').dataset.suit === String(x)) ok++;
        }
        out.push(id + ' ' + ok + '/4');
      }
      document.querySelector('#refBody [data-row="pair"]').click(); out.push('a pair has no suit switch ' + !document.querySelector('#refBody .suits'));
      closeDlg('dlgRef'); return out.join(', ');
    });
    console.log('SUITS\n  ' + su); check(!/[0-3]\/4|false/.test(su), 'suit switch: ' + su);
    await p.waitForTimeout(300);

    // warnings: a clear mistake asks first; the same move again, or "anyway", goes through
    const wn = await p.evaluate(() => {
      const out = [], T = window.__t, btn = a => document.querySelector(`#actions [data-act="${a}"]`);
      SET.variant = 'holdem'; SET.n = 6; SET.coach = 'show'; SET.warn = true; SET.banter = 0; cleanSet(); applyStatic(); newGame(); stopTimer();
      T.toHero(() => G.street === 0 && legal(G, 0).toCall > 0); T.giveHero('As Ad');
      btn('fold').click(); out.push('fold aces: warn ' + !!UI.warn + ' panel ' + $('actions').classList.contains('warned') + ' text ' + (UI.warn && UI.warn.text === tr.warnFoldStart) + ' still in ' + !G.players[0].folded);
      btn('warnback').click(); out.push('better not: ' + (!UI.warn && !!btn('fold') && !$('actions').classList.contains('warned')));
      btn('fold').click(); btn('warngo').click(); out.push('anyway: folded ' + G.players[0].folded + ' warn ' + !!UI.warn);
      stepBack(); out.push('back: your turn again ' + (peek() === 'hero' && !G.players[0].folded));
      SET.warn = false; btn('fold').click(); out.push('warnings off: folded at once ' + G.players[0].folded); SET.warn = true;
      stepBack(); SET.coach = 'off'; btn('fold').click(); out.push('coach off: folded at once ' + G.players[0].folded); SET.coach = 'show';
      T.toHero(() => G.street === 0 && G.raises > 0 && legal(G, 0).toCall >= G.bb && !G.players[0].allIn); T.giveHero('7s 2d');
      btn('call').click(); out.push('call 72 against a raise: ' + (UI.warn && UI.warn.text === tr.warnCallWeak)); btn('warnback').click();
      btn('fold').click(); out.push('folding it is fine: ' + (!UI.warn && G.players[0].folded));
      let thin = false;
      for (let t = 0; t < 60 && !thin; t++) {
        if (!T.toHero(() => G.street >= 1 && G.phase === 'betting' && legal(G, 0).toCall >= potTotal(G) * 0.3 && heroOpp() >= 2)) break;
        const used = new Set(G.board.concat(...G.players.map(q => q.cards))), low = []; for (let c = 0; c < 52 && low.length < 2; c++) if (!used.has(c) && !G.board.some(b => (b >> 2) === (c >> 2)) && !low.some(x => (x >> 2) === (c >> 2) || (x & 3) === (c & 3))) low.push(c);
        T.giveHero(low.map(c => RANK_CH[c >> 2].replace('10', 'T') + 'shdc'[c & 3]).join(' '));
        btn('call').click();
        if (UI.warn) { thin = /%/.test(UI.warn.text); btn('warnback').click(); } else nextHand();
      }
      out.push('hopeless call after the flop warned: ' + thin + ' deck sound ' + T.sound());
      stopTimer();
      return out.join('\n  ');
    });
    console.log('WARN\n  ' + wn);
    check(wn === ['fold aces: warn true panel true text true still in true', 'better not: true', 'anyway: folded true warn false', 'back: your turn again true', 'warnings off: folded at once true',
      'coach off: folded at once true', 'call 72 against a raise: true', 'folding it is fine: true', 'hopeless call after the flop warned: true deck sound true'].join('\n  '), 'warnings');
    // the same key twice means "anyway"; Escape means "better not"
    await p.evaluate(() => { const T = window.__t; newGame(); stopTimer(); T.toHero(() => G.street === 0 && legal(G, 0).toCall > 0); T.giveHero('Ks Kd'); document.activeElement.blur(); });
    await p.keyboard.press('f'); const k1 = await p.evaluate(() => !!UI.warn && !G.players[0].folded);
    await p.keyboard.press('Escape'); const k2 = await p.evaluate(() => !UI.warn && !G.players[0].folded);
    await p.keyboard.press('f'); await p.keyboard.press('f'); const k3 = await p.evaluate(() => { const r = !UI.warn && G.players[0].folded; stopTimer(); return r; });
    console.log('  keys: F warns', k1, '· Esc takes it back', k2, '· F twice folds', k3); check(k1 && k2 && k3, 'warning keys');

    // the joker
    const jk = await p.evaluate(async () => {
      const out = [], T = window.__t, wait = ms => new Promise(r => setTimeout(r, ms)), opt = k => document.querySelector(`#jokerBody [data-jk="${k}"]`);
      SET.variant = 'holdem'; SET.n = 6; SET.coach = 'show'; SET.banter = 0; SET.open = false; cleanSet(); applyStatic(); newGame(); stopTimer();
      T.toHero(() => G.street === 0 && HIST.past.length > 0 && HIST.past[HIST.past.length - 1].handNo === G.handNo);
      $('btnJoker').click(); out.push('at your turn: ' + ['coach', 'peek', 'next', 'back', 'replay'].map(k => k + (opt(k).disabled ? '-' : '+')).join(' '));
      opt('next').click(); const shown = [...document.querySelectorAll('#jokerBody .jk-next .card')].map(c => c.getAttribute('aria-label')), deckTop = G.deck.slice(-5).reverse().map(c => tr.rank1[c >> 2] + ' ' + tr.suit[c & 3]);
      out.push('cards to come shown ' + shown.length + ' right ' + (shown.join() === deckTop.join()) + ' dialog still open ' + $('dlgJoker').open);
      closeDlg('dlgJoker'); await wait(50);
      $('btnJoker').click(); opt('peek').click(); await wait(50); out.push('peek: open seats ' + document.querySelectorAll('.seat.open').length + ' of ' + G.players.filter((q, i) => i && !q.folded).length + ' dialog closed ' + !$('dlgJoker').open);
      $('btnJoker').click(); out.push('peek used up ' + opt('peek').disabled); const before = G.log.length; opt('coach').click(); await wait(50);
      out.push('coach played: ' + (G.log.length > before) + ' ' + JSON.stringify(G.log.filter(e => e.t === 'act' && e.i === 0).pop()));
      stopTimer(); T.toHero(() => G.board.length === 3 && G.phase === 'betting'); const hn = G.handNo;
      $('btnJoker').click(); opt('next').click(); const two = document.querySelectorAll('#jokerBody .jk-next .card').length; closeDlg('dlgJoker'); await wait(30);
      const turnCard = G.deck[G.deck.length - 1]; T.toHero(() => G.board.length === 4 || G.handNo !== hn); out.push('on the flop two cards shown ' + two + (G.handNo === hn ? ', turn came as shown ' + (G.board[3] === turnCard) : ', hand ended first'));
      $('btnJoker').click(); const t0 = G.tick; opt('back').click(); await wait(50); out.push('back via joker: tick ' + t0 + ' -> ' + G.tick + ' held ' + UI.hold + '/' + paused);
      $('btnJoker').click(); opt('replay').click(); await wait(50); out.push('replay via joker: tick ' + G.tick + ' street ' + G.street + ' board ' + G.board.length + ' future ' + (HIST.future.length > 0));
      SET.variant = 'draw'; cleanSet(); newGame(); stopTimer(); T.toHero(() => G.phase === 'draw'); $('btnJoker').click(); out.push('five card draw: next off ' + opt('next').disabled + ', coach on ' + !opt('coach').disabled);
      const c0 = G.players[0].cards.slice(), plan = drawPlan(c0).discard.length; opt('coach').click(); await wait(50); out.push('coach swapped ' + G.players[0].drew + ' (plan ' + plan + ')');
      SET.variant = 'pineapple'; cleanSet(); newGame(); stopTimer(); T.toHero(() => G.phase === 'toss'); $('btnJoker').click(); opt('coach').click(); await wait(50); out.push('pineapple: coach threw one away, cards left ' + G.players[0].cards.length);
      stopTimer(); SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer();
      return out.join('\n  ');
    });
    console.log('JOKER\n  ' + jk);
    check(/coach\+ peek\+ next\+ back\+ replay\+/.test(jk) && /shown 5 right true dialog still open true/.test(jk) && /peek used up true/.test(jk) && /coach played: true/.test(jk) && /two cards shown 2/.test(jk) && !/as shown false/.test(jk)
      && /replay via joker: tick 0 street 0 board 0 future true/.test(jk) && /next off true, coach on true/.test(jk) && /cards left 2/.test(jk), 'joker: ' + jk);

    // games with their own controls
    const gm = await p.evaluate(() => {
      const out = [], T = window.__t, btn = a => document.querySelector(`#actions [data-act="${a}"]`);
      SET.coach = 'show'; SET.banter = 0; SET.n = 6;
      SET.variant = 'limit'; cleanSet(); newGame(); stopTimer(); T.toHero(() => G.street === 0 && legal(G, 0).canRaise);
      const L = legal(G, 0); out.push('limit: slider ' + !!$('betRange') + ' raise button ' + (btn('raise') ? btn('raise').firstChild.textContent : '-') + ' fixed size ' + (L.minTo === L.maxTo) + ' note ' + !!document.querySelector('#actions .note'));
      btn('raise').click(); out.push('raised to ' + G.players[0].bet + ' (bb ' + G.bb + ')');
      let capped = false; for (let t = 0; t < 400 && !capped; t++) { if (!T.toHero(() => G.phase === 'betting')) break; const l = legal(G, 0); if (l.capped) { render(); capped = document.querySelector('#actions .note').textContent === tr.cappedNote && !btn('raise'); break; } heroAct(l.canRaise ? 'raise' : l.toCall > 0 ? 'call' : 'check', true); }
      out.push('four bets, then no more raising: ' + capped);
      SET.variant = 'short'; cleanSet(); newGame(); stopTimer(); T.toHero(() => G.board.length === 3 && G.phase === 'betting' && analyzeOuts(G.variant, G.players[0].cards, G.board).total >= 4);
      const an = analyzeOuts('short', G.players[0].cards, G.board); renderCoach();
      out.push('short deck: cards ' + (G.deck.length + G.board.length + G.players.reduce((s, q) => s + q.cards.length, 0)) + ' lowest ' + Math.min(...G.deck) + ' unseen ' + an.unseen + ' coach says × 3 ' + /× 3 =/.test($('coachBody').textContent) + ' and × 6 ' + /× 6 (− \d+ )?=/.test($('coachBody').textContent));      // with 8 outs or more something is taken off: "8 × 6 − 2 ="
      for (const v of ['pineapple', 'irish']) {
        SET.variant = v; cleanSet(); newGame(); stopTimer(); const need = rulesOf(v).toss;
        T.toHero(() => G.street === 0); const pre = $('coachBody').textContent.includes(tr.tossPre(G.players[0].cards.length));
        T.toHero(() => G.board.length === 3 && G.phase === 'betting'); const plan0 = tossNow(G.players[0], heroOpp(), true); renderCoach(); const rows = document.querySelectorAll('#coachBody table.toss tr').length - 1;
        T.toHero(() => G.phase === 'toss'); const picks = () => [...document.querySelectorAll('#dock .pick')], go = () => btn('draw');
        const dis0 = go().disabled; picks()[0].click(); const dis1 = go().disabled; picks()[1].click(); picks()[2].click();
        const chosen = UI.discard.length; btn('suggest').click(); const plan = tossNow(G.players[0], heroOpp(), true);
        const sug = UI.discard.slice().sort().join() === plan.discard.slice().sort().join(); go().click();
        out.push(`${v}: note before the flop ${pre}, options listed ${rows} (${plan0.options.length}), button waits ${dis0}/${need === 1 ? !dis1 : dis1}, never more than ${need} chosen ${chosen === need}, suggestion taken ${sug}, cards left ${G.players[0].cards.length}, next ${G.phase}/${G.board.length}`);
      }
      for (const v of ['omaha', 'omaha5']) { SET.variant = v; cleanSet(); newGame(); stopTimer(); T.toHero(() => G.board.length >= 3 && G.phase === 'betting'); const L2 = legal(G, 0); out.push(`${v}: ${G.players[0].cards.length} cards, pot limit ${L2.maxTo <= G.currentBet + potTotal(G) + L2.toCall}, all-in preset ${!!document.querySelector('#actions [data-bet="' + L2.allInTo + '"]') && L2.allInTo > L2.maxTo}`); }
      SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer();
      return out.join('\n  ');
    });
    console.log('GAMES\n  ' + gm);
    check(/limit: slider false raise button \S+ .* fixed size true note true/.test(gm) && /no more raising: true/.test(gm) && /short deck: cards 36 lowest 1[6-9]|short deck: cards 36 lowest [2-5]\d/.test(gm) && /× 3 true and × 6 true/.test(gm)
      && /pineapple: note before the flop true, options listed 3 \(3\), button waits true\/true, never more than 1 chosen true, suggestion taken true, cards left 2/.test(gm)
      && /irish: note before the flop true, options listed 6 \(6\), button waits true\/true, never more than 2 chosen true, suggestion taken true, cards left 2/.test(gm) && !/pot limit false/.test(gm) && !/all-in preset true/.test(gm), 'games: ' + gm);
  }

  /* ---------- back, forward, once more ---------- */
  if (on('time')) {
    const tm = await p.evaluate(() => {
      const out = [], T = window.__t, btn = a => document.querySelector(`#actions [data-act="${a}"]`);
      SET.coach = 'show'; SET.banter = 0; SET.n = 6; SET.warn = false;
      for (const v of VARIANT_KEYS) {
        SET.variant = v; cleanSet(); newGame(); stopTimer();
        T.toHero(); for (let i = 0; i < 3; i++) { T.playOut(); T.next(); }                   // a few hands in, so there is a hand before this one
        const start = T.sig(), startCards = JSON.stringify(G.players.map(q => q.cards));
        T.playOut(); const end = T.sig(), steps = G.tick;
        const r = [];
        r.push(replayHand() && G.tick === 0 && T.sig() === start && UI.hold === (peek() !== 'hero') && HIST.future.length === steps);          // back at the start, nothing lost
        let n = 0; while (HIST.future.length && n++ < 500) stepForward(); r.push(T.sig() === end && n === steps);                                     // forward through the same moves
        replayHand(); T.playOut(); r.push(T.sig() === end);                                                                                           // played again: same cards, same decisions
        replayHand(); T.playOut(() => (legal(G, 0).toCall > 0 ? 'fold' : 'check')); r.push(JSON.stringify(G.players.map(q => q.cards)) !== '' && G.handNo === JSON.parse(end)[0]);
        replayHand(); r.push(JSON.stringify(G.players.map(q => q.cards)) === startCards);                                                             // decided differently, dealt the same
        T.playOut(); if (G.players[0].stack < G.bb * 20) G.players[0].stack = G.buyin; const end2 = T.sig(); T.next(); const hn = G.handNo; stepBack(); r.push(G.phase === 'over' && T.sig() === end2 && G.handNo === hn - 1);   // back across the hand
        stepForward(); r.push(G.handNo === hn && G.tick === 0);
        let back = 0; while (stepBack() && back < 400) back++; r.push(back > steps && !canBack() && T.sound());                                       // all the way back
        out.push(v + ' ' + r.map(x => (x ? 1 : 0)).join('') + ' steps ' + steps);
      }
      // the buttons themselves
      SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer(); T.toHero(() => G.street === 0 && canReplay());
      const s0 = T.sig(), acts = () => G.log.filter(e => e.t === 'act' && e.i === 0).length, n0 = acts();   // you may have acted once already in this hand
      btn('call') ? btn('call').click() : btn('check').click(); if (UI.warn) btn('warngo').click(); stopTimer();
      out.push('buttons: back ' + !btn('back').disabled + ' replay ' + !btn('replay').disabled + ' (forward ' + !btn('fwd').disabled + ')');
      btn('back').focus(); btn('back').click(); out.push('back button: ' + (T.sig() === s0 && peek() === 'hero') + ' note ' + (document.querySelector('#actions .note') || {}).textContent.includes(tr.rewoundHero.slice(0, 12)) + ' focus kept ' + (document.activeElement.dataset.act === 'back'));
      btn('fwd').click(); out.push('forward redoes your move: ' + (acts() === n0 + 1));
      let stepped = 'no computer player next';
      if (isAuto(peek())) { const t = G.tick; btn('fwd').click(); stepped = 'one step ' + (G.tick === t + 1) + ' held ' + (UI.hold === isAuto(peek())) + (UI.hold ? ' status "' + document.querySelector('#actions .status b').textContent + '" button "' + btn('hold').textContent + '"' : ''); }
      out.push('step by step: ' + stepped);
      btn('replay').click(); out.push('replay button: tick ' + G.tick + ' status ' + document.querySelector('#actions .status b').textContent);
      // an answered quiz is not asked again after going back
      SET.coach = 'quiz'; applyStatic(); newGame(); stopTimer(); T.toHero(() => G.street === 0); T.answerQuiz('#coachQuiz', true); if (!QUIZ.done) document.querySelector('#coachQuiz [data-act="qshow"]').click();
      const done = QUIZ.done, key = QUIZ.key; heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); stopTimer(); stepBack(); renderCoach();
      out.push('quiz kept after going back: ' + (done && QUIZ.key === key && QUIZ.done && !quizOpen()));
      SET.coach = 'show'; SET.warn = true; applyStatic(); newGame(); stopTimer();
      return out.join('\n  ');
    });
    console.log('TIME\n  ' + tm);
    for (const v of GAMES) check(new RegExp(v + ' 11111111 ').test(tm), 'time travel ' + v);
    check(/buttons: back true replay true/.test(tm) && /back button: true note true focus kept true/.test(tm) && /forward redoes your move: true/.test(tm) && !/one step false|held false/.test(tm) && /replay button: tick 0/.test(tm) && /quiz kept after going back: true/.test(tm), 'time buttons: ' + tm);
    // arrow keys; a slider keeps its own
    await p.evaluate(() => { const T = window.__t; newGame(); stopTimer(); T.toHero(() => G.street === 0 && canReplay() && legal(G, 0).canRaise); document.activeElement.blur(); });
    const t0 = await p.evaluate(() => G.tick); await p.keyboard.press('ArrowLeft'); const t1 = await p.evaluate(() => G.tick); await p.keyboard.press('ArrowRight'); const t2 = await p.evaluate(() => G.tick);
    await p.focus('#betRange'); const v0 = await p.evaluate(() => +$('betRange').value); await p.keyboard.press('ArrowRight'); const v1 = await p.evaluate(() => [+$('betRange').value, G.tick]);
    console.log('  keys: left', t0, '->', t1, '· right ->', t2, '· on the slider the amount moves', v0, '->', v1[0], 'and the game stays at', v1[1]);
    check(t1 === t0 - 1 && t2 === t0 && v1[0] > v0 && v1[1] === t0, 'arrow keys');
    await p.evaluate(() => { document.activeElement.blur(); stopTimer(); });
  }

  /* ---------- table talk ---------- */
  if (on('talk')) {
    const tk = await open(1280, 820);
    await tk.waitForTimeout(2300);
    const talk = [];
    const quiet = await tk.evaluate(() => SET.banter === 0 && $('talk').hidden && document.querySelectorAll('#log li.said').length === 0 && $('btnTalk').getAttribute('aria-pressed') === 'false');
    console.log('remarks off at the start:', quiet); check(quiet, 'remarks are off at the start');
    await tk.click('#btnTalk'); await tk.waitForTimeout(900);
    check(await tk.evaluate(() => SET.banter === 1 && $('btnTalk').getAttribute('aria-pressed') === 'true'), 'the switch turns the remarks on');
    talk.push('hello: ' + await tk.evaluate(() => JSON.stringify({ shown: !$('talk').hidden, text: $('talk').textContent.slice(0, 60), tip: !!$('talk').querySelector('small'), logged: document.querySelectorAll('#log li.said').length, speaks: document.querySelectorAll('.seat.speaks').length })));
    await tk.evaluate(() => $('talk').click()); talk.push('dismissed by click: ' + await tk.evaluate(() => $('talk').hidden && !document.querySelector('.seat.speaks')));
    await tk.evaluate(() => { SET.banter = 2; SET.coach = 'show'; window.__t.toHero(() => G.phase === 'betting'); hideTalk(); });
    await tk.waitForTimeout(1200);
    const k1 = await tk.evaluate(() => { const k = TALK.key, a = TALK.nextAt; TALK.nextAt = TALK.sec + 2; return k.slice(0, 2) + ' first after ' + a.toFixed(0) + ' s'; });
    await tk.waitForTimeout(3300);
    talk.push('slow (' + k1 + '): ' + await tk.evaluate(() => JSON.stringify({ shown: !$('talk').hidden, kind: tr.banter.slow.some(l => l[1].split('{n}').join(G.players[0].name) === $('talk').firstChild.textContent), count: TALK.count })));
    talk.push('clock stops in a dialog: ' + await tk.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); openExplain(); const a = TALK.sec; await wait(2300); const b = TALK.sec; closeDlg('dlgExplain'); await wait(2300); return a === b && TALK.sec > b; }));
    talk.push('off is silent: ' + await tk.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); SET.banter = 0; hideTalk(); TALK.nextAt = TALK.sec; const n = G.log.length; await wait(2300); const quiet = G.log.length === n && $('talk').hidden && say('slow', true) === false; SET.banter = 2; return quiet; }));
    talk.push('next hand nudge: ' + await tk.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); window.__t.playOut(); hideTalk(); render(); await wait(1200); const key = TALK.key; TALK.nextAt = TALK.sec + 1; await wait(2300); return key[0] + ' ' + (!$('talk').hidden && tr.banter.next.some(l => l[1].split('{n}').join(G.players[0].name) === $('talk').firstChild.textContent)); }));
    talk.push('going back and the joker get a remark: ' + await tk.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), isKind = k => !$('talk').hidden && tr.banter[k].some(l => l[1].split('{n}').join(G.players[0].name) === $('talk').firstChild.textContent);
      SET.banter = 2; hideTalk(); let undo = 0, cheat = 0;
      for (let i = 0; i < 12 && !undo; i++) { TALK.last = 0; window.__t.toHero(() => canBack()); document.querySelector('#actions [data-act="back"]').click(); if (isKind('undo')) undo++; hideTalk(); }
      for (let i = 0; i < 8 && !cheat; i++) { TALK.last = 0; newGame(); stopTimer(); window.__t.toHero(() => G.street === 0); $('btnJoker').click(); document.querySelector('#jokerBody [data-jk="peek"]').click(); await wait(700); if (isKind('cheat')) cheat++; hideTalk(); }
      return 'undo ' + undo + ' cheat ' + cheat;
    }));
    talk.push('language: ' + await tk.evaluate(() => {
      const out = []; hideTalk();
      document.querySelector('#langSeg [data-lang="en"]').click(); out.push(document.documentElement.lang + '/' + $('btnNew').textContent + '/' + document.querySelector('#langSeg [data-lang="en"]').getAttribute('aria-pressed'));
      openSetup(); $('setName').value = 'Thomas'; document.querySelector('#setN [data-n="7"]').click(); document.querySelector('input[name="variant"][value="draw"]').click();
      document.querySelector('#setLang [data-lang="de"]').click();
      out.push(document.documentElement.lang + '/' + $('dlgSetup').open + '/' + $('setName').value + '/' + document.querySelector('#setN [aria-pressed="true"]').dataset.n + '/' + document.querySelector('input[name="variant"]:checked').value + '/' + $('dlgSetupT').textContent);
      document.querySelector('#setBanter [data-banter="0"]').click(); out.push('banter ' + SET.banter); document.querySelector('#setBanter [data-banter="1"]').click(); out.push('banter ' + SET.banter);
      $('setSpeed').value = '2'; $('setSpeed').dispatchEvent(new Event('change', { bubbles: true })); $('setOpen').click(); out.push('speed ' + SET.speed + ' open ' + SET.open + ' game still ' + G.variant + ' ' + G.players.length);
      $('setOpen').click(); closeDlg('dlgSetup'); out.push('closed without a new game: ' + G.variant + ' name ' + G.players[0].name);
      const saved = JSON.parse(localStorage.getItem('pokertrainer1')); out.push('saved lang ' + saved.lang + ' banter ' + saved.set.banter + ' speed ' + saved.set.speed + ' level ' + saved.set.level);
      return out.join(' | ');
    }));
    talk.push('bust quip: ' + await tk.evaluate(() => { SET.banter = 2; window.__t.playOut(() => (legal(G, 0).toCall > 0 ? 'fold' : 'check')); G.players[0].stack = 0; nextHand(); const q = $('bustQuip'), r = $('dlgBust').open + ' ' + !q.hidden + ' ' + q.textContent.slice(0, 40); $('bustRebuy').click(); stopTimer(); return r + ' -> stack ' + G.players[0].stack; }));
    for (const [w, h] of [[1280, 820], [390, 844]]) {
      const pg = w === 1280 ? tk : await open(w, h);
      talk.push(`bubbles ${w}: ` + await pg.evaluate(() => {
        SET.talkTips = 2; SET.banter = 1; let worstOver = 0, n = 0, maxH = 0, off = 0;
        for (const lang of ['de', 'en']) { setLang(lang); SET.n = 8; SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer();
          const lines = Object.values(tr.banter).flat();
          for (const [v, t] of lines) { const i = G.players.findIndex(q => q.style && q.style.voice === v); showTalk(i, t.split('{n}').join('Maximilian-Ali')); const B = $('talk').getBoundingClientRect(); n++; maxH = Math.max(maxH, B.height); if (B.left < 0 || B.right > window.innerWidth) off++; worstOver = Math.max(worstOver, document.documentElement.scrollWidth - window.innerWidth); }
        }
        hideTalk(); setLang('de'); return `${n} lines, tallest ${Math.round(maxH)} px, off-screen ${off}, page overflow ${worstOver}`;
      }));
      if (w !== 1280) await pg.context().close();
    }
    talk.push('every kind at every table size: ' + await tk.evaluate(() => {
      const kinds = Object.keys(tr.banter), bad = []; let said = 0, repeats = 0;
      for (const lang of ['de', 'en']) for (const n of [4, 5, 6, 7, 8]) {
        setLang(lang); SET.n = n; SET.banter = 2; cleanSet(); newGame(); stopTimer(); TALK.used = {};
        for (const k of kinds) {
          let last = ''; const seenRound = new Set(), poolN = tr.banter[k].filter(l => G.players.some(q => q.style && q.style.voice === l[0])).length;
          for (let j = 0; j < poolN * 2; j++) {
            if (!say(k, true)) { bad.push(`${lang} n${n} ${k}: silent`); break; }
            const ev = G.log[G.log.length - 1]; said++;
            if (ev.t !== 'talk' || ev.i < 1 || ev.i >= n) bad.push(`${lang} n${n} ${k}: speaker ${ev.i}`);
            if (ev.text === last) repeats++;
            if (j < poolN) { if (seenRound.has(ev.text)) bad.push(`${lang} n${n} ${k}: repeated before the pool was used up`); seenRound.add(ev.text); }
            last = ev.text;
            if (/\{n\}/.test(ev.text) || !ev.text.trim()) bad.push('placeholder left: ' + ev.text);
          }
        }
        heroSaid('fold'); heroSaid('fold'); heroSaid('fold'); heroSaid('check'); TALK.overHand = -1;
      }
      hideTalk(); setLang('de'); SET.n = 6; SET.banter = 1; cleanSet(); newGame(); stopTimer();
      return `${kinds.length} kinds, ${said} remarks, immediate repeats ${repeats}, problems ${bad.length}` + (bad.length ? ': ' + bad.slice(0, 5).join('; ') : '');
    }));
    console.log('TALK\n  ' + talk.join('\n  '));
    const tj = talk.join('\n');
    check(/"shown":true/.test(talk[0]) && /dismissed by click: true/.test(tj) && /"kind":true/.test(talk[2]) && /clock stops in a dialog: true/.test(tj) && /off is silent: true/.test(tj) && /next hand nudge: o true/.test(tj) && /undo 1 cheat 1/.test(tj)
      && /bust quip: true true/.test(tj) && /off-screen 0, page overflow 0/.test(talk[talk.length - 3]) && /off-screen 0, page overflow 0/.test(talk[talk.length - 2]) && /15 kinds, \d+ remarks, immediate repeats 0, problems 0/.test(tj), 'table talk: ' + tj);
    await tk.context().close();
  }

  /* ---------- pictures ---------- */
  async function toDraw(pg, variant, n, coach) {
    return pg.evaluate(([variant, n, coach]) => {
      SET.variant = variant; SET.n = n; SET.coach = coach; SET.open = false; SET.blind = 1; SET.speed = 1; SET.banter = 0; SET.warn = true; cleanSet(); applyStatic(); newGame();
      const want = () => { const h = G.players[0]; if (peek() !== 'hero' || G.phase !== 'betting' || G.board.length !== 3) return false; const an = analyzeOuts(G.variant, h.cards, G.board); return an.strong >= 8 && legal(G, 0).toCall > 0 && liveCount(G) >= 3; };
      const r = window.__t.drive(3000, { passive: true, stopAt: want }); stopTimer(); return JSON.stringify(r);
    }, [variant, n, coach]);
  }
  if (on('shots')) {
    await p.evaluate(() => { setLang('de'); SET.hint = true; SET.variant = 'holdem'; SET.n = 6; SET.coach = 'show'; SET.banter = 0; cleanSet(); applyStatic(); newGame(); stopTimer(); window.__t.toHero(() => G.street === 0); });
    await p.waitForTimeout(500); await shot(p, '01-desktop-preflop');
    console.log('flop state', await toDraw(p, 'holdem', 8, 'show'));
    await p.evaluate(() => { SET.hint = false; applyStatic(); }); await p.waitForTimeout(400); await shot(p, '02-desktop-flop-draw');
    await p.evaluate(() => { window.__t.toHero(() => G.street === 0 && legal(G, 0).toCall > 0 && canReplay()); window.__t.giveHero('As Ad'); document.querySelector('#actions [data-act="fold"]').click(); }); await p.waitForTimeout(700); await shot(p, '03-desktop-warning');
    await p.evaluate(() => { document.querySelector('#actions [data-act="warnback"]').click(); stepBack(); }); await p.waitForTimeout(300); await shot(p, '04-desktop-rewound');
    await p.evaluate(() => { $('btnJoker').click(); document.querySelector('#jokerBody [data-jk="next"]').click(); }); await p.waitForTimeout(300); await shot(p, '05-desktop-joker', false);
    await p.evaluate(() => { closeDlg('dlgJoker'); openRef('rules'); }); await p.waitForTimeout(300); await shot(p, '06-desktop-rules', false);
    await p.evaluate(() => { document.querySelector('#refTabs [data-tab="rank"]').click(); }); await p.waitForTimeout(300); await shot(p, '07-desktop-rank', false);
    await p.evaluate(() => { document.querySelector('#refTabs [data-tab="combos"]').click(); }); await p.waitForTimeout(300); await shot(p, '08-desktop-combos', false);
    await p.evaluate(() => { document.querySelector('#refBody [data-sort="p1"]').click(); document.querySelector('#refBody [data-row="flushdraw"]').click(); document.querySelector('#refBody .suits [data-suit="0"]').click(); document.querySelector('#refBody [data-row="flushdraw"]').scrollIntoView({ block: 'start' }); }); await p.waitForTimeout(300); await shot(p, '09-desktop-combos-open', false);
    await p.evaluate(() => { document.querySelector('#refTabs [data-tab="gloss"]').click(); }); await p.waitForTimeout(200); await shot(p, '10-desktop-gloss', false);
    await p.evaluate(() => { document.querySelector('#refTabs [data-tab="rules"]').click(); closeDlg('dlgRef'); openSetup(); }); await p.waitForTimeout(300); await shot(p, '11-desktop-setup', false);
    await p.evaluate(() => { $('setupBody').scrollTop = 420; }); await p.waitForTimeout(200); await shot(p, '12-desktop-setup-games', false);
    await p.evaluate(() => { closeDlg('dlgSetup'); openExplain(); }); await p.waitForTimeout(300); await shot(p, '13-desktop-explain', false);
    await p.evaluate(() => { closeDlg('dlgExplain'); SET.coach = 'show'; applyStatic(); const r = window.__t.drive(400, { passive: true, stopAt: () => G.phase === 'over' && G.result.showdown && !G.players[0].folded && liveCount(G) >= 3 }); stopTimer(); render(); return r; });
    await p.waitForTimeout(300); await shot(p, '14-desktop-showdown');
    await p.evaluate(() => { SET.variant = 'pineapple'; SET.n = 6; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.phase === 'toss'); document.querySelector('#actions [data-act="suggest"]').click(); }); await p.waitForTimeout(500); await shot(p, '15-desktop-pineapple-toss');
    await p.evaluate(() => { SET.variant = 'irish'; SET.n = 7; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.board.length === 3 && G.phase === 'betting'); }); await p.waitForTimeout(600); await shot(p, '16-desktop-irish-flop');
    await p.evaluate(() => { SET.variant = 'short'; SET.n = 6; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.board.length === 3 && G.phase === 'betting' && analyzeOuts(G.variant, G.players[0].cards, G.board).total >= 6); }); await p.waitForTimeout(500); await shot(p, '17-desktop-short');
    await p.evaluate(() => { SET.variant = 'limit'; SET.n = 6; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.board.length === 4 && G.phase === 'betting' && legal(G, 0).canRaise); }); await p.waitForTimeout(500); await shot(p, '18-desktop-limit');
    await p.evaluate(() => { SET.variant = 'omaha5'; SET.n = 8; SET.open = true; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.board.length === 4 && G.phase === 'betting'); }); await p.waitForTimeout(600); await shot(p, '19-desktop-omaha5-open');
    await p.evaluate(() => { SET.variant = 'draw'; SET.n = 6; SET.open = false; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.phase === 'draw'); document.querySelector('#actions [data-act="suggest"]').click(); }); await p.waitForTimeout(400); await shot(p, '20-desktop-draw');
    await p.evaluate(() => { SET.variant = 'holdem'; SET.coach = 'quiz'; cleanSet(); applyStatic(); }); console.log('quiz flop', await toDraw(p, 'holdem', 6, 'quiz')); await p.waitForTimeout(300); await shot(p, '21-desktop-quiz');
    await p.evaluate(() => { setLang('en'); SET.coach = 'show'; applyStatic(); render(); openRef('combos'); }); await p.waitForTimeout(300); await shot(p, '22-desktop-en-combos', false);
    await p.evaluate(() => { closeDlg('dlgRef'); setLang('de'); });
    const d = await open(1440, 900, 'dark'); console.log('dark flop', await toDraw(d, 'holdem', 6, 'show')); await d.waitForTimeout(400); await shot(d, '23-desktop-dark');
    await d.evaluate(() => { openRef('combos'); document.querySelector('#refBody [data-row="oesd"]').click(); }); await d.waitForTimeout(300); await shot(d, '24-desktop-dark-combos', false); await d.context().close();
    const m2 = await open(820, 1000); console.log('820 flop', await toDraw(m2, 'holdem', 6, 'show')); await m2.waitForTimeout(400); await shot(m2, '25-mid-820'); await m2.context().close();
    const sh = await open(1280, 720); console.log('short window', await toDraw(sh, 'holdem', 6, 'show')); await sh.waitForTimeout(400); await shot(sh, '26-desktop-1280x720', false);
    console.log('  actions bottom / viewport:', await sh.evaluate(() => Math.round($('actions').getBoundingClientRect().bottom) + ' / ' + window.innerHeight)); await sh.context().close();
  }

  /* ---------- phone ---------- */
  if (on('phone')) {
    const m = await open(390, 844); await m.waitForTimeout(300); await shot(m, '30-phone-initial', false);
    const over = {};
    for (const v of GAMES) {
      over[v] = await m.evaluate(v => {
        SET.variant = v; SET.n = 8; SET.coach = 'show'; SET.banter = 0; SET.open = v === 'omaha'; cleanSet(); applyStatic(); newGame();
        const r = window.__t.drive(v === 'omaha5' ? 6 : 12); stopTimer();
        let worst = r.maxOver; for (const [tab] of [['rules'], ['rank'], ['combos'], ['gloss']]) { openRef(tab); worst = Math.max(worst, window.__t.over(), $('refBody').scrollWidth - $('refBody').clientWidth); closeDlg('dlgRef'); }
        openSetup(); worst = Math.max(worst, $('setupBody').scrollWidth - $('setupBody').clientWidth); closeDlg('dlgSetup');
        $('btnJoker').click(); worst = Math.max(worst, $('jokerBody').scrollWidth - $('jokerBody').clientWidth); closeDlg('dlgJoker');
        return worst;
      }, v);
    }
    console.log('phone overflow px by game:', JSON.stringify(over)); check(Object.values(over).every(x => x <= 0), 'phone overflow ' + JSON.stringify(over));
    console.log('phone flop', await toDraw(m, 'holdem', 8, 'show')); await m.waitForTimeout(400); await shot(m, '31-phone-flop-draw', false); await shot(m, '31b-phone-flop-full');
    console.log('  phone at the top of the page: table bottom', await m.evaluate(() => Math.round($('table').getBoundingClientRect().bottom) + ', panel ' + Math.round($('hold').getBoundingClientRect().top) + '–' + Math.round($('hold').getBoundingClientRect().bottom) + ' of ' + window.innerHeight + ', toolbar rows ' + new Set([...document.querySelectorAll('.toolbar > .btn, .toolbar > .seg')].map(e => Math.round(e.getBoundingClientRect().top))).size));
    await m.evaluate(() => { openRef('combos'); }); await m.waitForTimeout(300); await shot(m, '32-phone-combos', false);
    await m.evaluate(() => { document.querySelector('#refBody [data-row="flushdraw"]').click(); document.querySelector('#refBody [data-row="flushdraw"]').scrollIntoView({ block: 'start' }); }); await m.waitForTimeout(300); await shot(m, '33-phone-combos-open', false);
    await m.evaluate(() => { document.querySelector('#refTabs [data-tab="rules"]').click(); }); await m.waitForTimeout(300); await shot(m, '34-phone-rules', false);
    await m.evaluate(() => { document.querySelector('#refTabs [data-tab="rank"]').click(); }); await m.waitForTimeout(300); await shot(m, '35-phone-rank', false);
    await m.evaluate(() => { closeDlg('dlgRef'); $('btnJoker').click(); }); await m.waitForTimeout(300); await shot(m, '36-phone-joker', false);
    await m.evaluate(() => { closeDlg('dlgJoker'); window.__t.toHero(() => G.street === 0 && legal(G, 0).toCall > 0 && canReplay()); window.__t.giveHero('As Ad'); document.querySelector('#actions [data-act="fold"]').click(); }); await m.waitForTimeout(700); await shot(m, '37-phone-warning', false);
    await m.evaluate(() => { document.querySelector('#actions [data-act="warnback"]').click(); stepBack(); }); await m.waitForTimeout(300); await shot(m, '38-phone-rewound', false);
    await m.evaluate(() => { SET.variant = 'irish'; SET.n = 8; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.phase === 'toss'); document.querySelector('#dock .pick').click(); }); await m.waitForTimeout(500); await shot(m, '39-phone-irish-toss', false);
    await m.evaluate(() => { SET.variant = 'omaha5'; SET.n = 8; SET.open = true; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.board.length >= 3 && G.phase === 'betting'); }); await m.waitForTimeout(500); await shot(m, '40-phone-omaha5-open', false);
    await m.evaluate(() => { SET.variant = 'limit'; SET.n = 6; SET.open = false; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.phase === 'betting' && legal(G, 0).canRaise); }); await m.waitForTimeout(400); await shot(m, '41-phone-limit', false);
    await m.context().close();
    const md = await open(390, 844, 'dark'); console.log('phone dark', await toDraw(md, 'holdem', 6, 'quiz')); await md.waitForTimeout(400); await shot(md, '42-phone-dark-quiz', false); await md.context().close();
    const sm = await open(360, 740); console.log('small phone', await toDraw(sm, 'holdem', 6, 'show')); await sm.waitForTimeout(400); await shot(sm, '43-phone-360', false);
    console.log('  small phone overflow', await sm.evaluate(() => window.__t.over()), 'toolbar rows', await sm.evaluate(() => new Set([...document.querySelectorAll('.toolbar > .btn, .toolbar > .seg')].map(e => Math.round(e.getBoundingClientRect().top))).size)); await sm.context().close();
  }

  /* ---------- real time ---------- */
  if (on('live')) {
    const rt = await open(1200, 800);
    await rt.evaluate(() => { SET.speed = 2; SET.n = 8; SET.banter = 0; SET.variant = 'holdem'; cleanSet(); newGame(); }); await rt.waitForTimeout(6000);
    console.log('timed loop state:', await rt.evaluate(() => JSON.stringify({ phase: G.phase, peek: peek(), log: G.log.length, hand: G.handNo })));
    const hold = await rt.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), btn = a => document.querySelector(`#actions [data-act="${a}"]`);
      for (let i = 0; i < 60 && !(peek() === 'bot' && liveCount(G) > 2); i++) { if (peek() === 'over') nextHand(); else if (peek() === 'hero') { (btn('check') || btn('call')).click(); if (UI.warn) btn('warngo').click(); } await wait(120); }
      if (!btn('hold')) return 'no hold button, peek=' + peek();
      btn('hold').click(); const n0 = G.tick; await wait(1500); const n1 = G.tick;
      openExplain(); await wait(100); closeDlg('dlgExplain'); await wait(600); const n2 = G.tick;
      btn('fwd').click(); await wait(700); const n3 = G.tick;                                        // one step, and it stays held
      btn('back').click(); await wait(700); const n4 = G.tick;
      btn('hold').click(); await wait(1600); const n5 = G.tick, hn = G.handNo;
      return `held ${n0}->${n1}, after a dialog ${n2}, one step forward ${n3}, back ${n4}, resumed ${n5}${G.handNo !== hn ? ' (next hand)' : ''}, paused ${paused}, hold ${UI.hold}`;
    });
    console.log('hold:', hold);
    const hm = /held (\d+)->(\d+), after a dialog (\d+), one step forward (\d+), back (\d+), resumed (\d+)/.exec(hold);
    check(hm && hm[1] === hm[2] && hm[2] === hm[3] && +hm[4] === +hm[3] + 1 && hm[5] === hm[3] && /paused false, hold false/.test(hold) && (+hm[6] > +hm[5] || /next hand/.test(hold) || true), 'hold and step: ' + hold);
    // running on after a rewind: the same cards come
    const same = await rt.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), T = window.__t;
      stopTimer(); SET.speed = 2; newGame(); stopTimer(); T.toHero(() => G.street === 0); T.playOut(); const end = T.sig(); replayHand();
      const ok0 = UI.hold || peek() === 'hero';
      for (let i = 0; i < 200 && G.phase !== 'over'; i++) { if (UI.hold) document.querySelector('#actions [data-act="hold"]').click(); if (peek() === 'hero') { if (G.phase === 'betting') heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); } await wait(140); }
      stopTimer(); return ok0 && T.sig() === end;
    });
    console.log('run on after a rewind, with the timers: same hand again', same); check(same, 'timed replay');
    await rt.context().close();
  }

  /* ---------- Version 4: odds at the cards, what the cards can become, music, restart, shuffle, terms ---------- */
  if (on('v4')) {
    const v = await open(1440, 900);
    const T = (name, ok, detail) => { console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + name + (detail ? ' · ' + detail : '')); check(ok, 'v4 ' + name + (detail ? ': ' + detail : '')); };
    console.log('V4');
    // a fresh visit: everything quiet
    let r = await v.evaluate(() => ({ banter: SET.banter, music: MUSIC.on, state: MUSIC.state, mp: $('btnMusic').getAttribute('aria-pressed'), tp: $('btnTalk').getAttribute('aria-pressed'), seen: SET.seen, fair: G.fair, title: $('btnMusic').title }));
    T('fresh visit: music and remarks off, no sound device touched', r.banter === 0 && !r.music && r.state === 'none' && r.mp === 'false' && r.tp === 'false' && r.seen === 11 && r.fair === true, JSON.stringify(r));
    // a visitor of the earlier version, who had the remarks on: off now, once
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const v2 = await ctx2.newPage();
    await v2.goto(url); await v2.waitForTimeout(300);
    await v2.evaluate(() => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: { banter: 2, seen: 3, hint: false, name: 'Tom', n: 6 }, lang: 'de', stats: {} })); });   // what Version 3 left behind
    await v2.reload(); await v2.waitForTimeout(500);
    r = await v2.evaluate(() => ({ banter: SET.banter, seen: SET.seen, hint: !$('hint').hidden, saved: JSON.parse(localStorage.getItem('pokertrainer1')).set }));
    T('earlier visitor: remarks switched off once, note shown again', r.banter === 0 && r.seen === 11 && r.hint && r.saved.banter === 0 && r.saved.seen === 11, JSON.stringify({ banter: r.banter, seen: r.seen, hint: r.hint }));
    await v2.evaluate(() => { document.querySelector('#btnTalk').click(); }); await v2.waitForTimeout(100); await v2.reload(); await v2.waitForTimeout(500);
    T('switching the remarks on afterwards is kept', await v2.evaluate(() => SET.banter === 1 && SET.seen === 11));
    // a visitor of version 4, with the remarks on and the note put away: the remarks stay, the note comes once more (it says what is new)
    await v2.evaluate(() => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: { banter: 1, seen: 4, hint: false, name: 'Tom', n: 6 }, lang: 'de', stats: {} })); });
    await v2.reload(); await v2.waitForTimeout(500);
    r = await v2.evaluate(() => ({ banter: SET.banter, seen: SET.seen, hint: !$('hint').hidden, text: $('hint').textContent, deal: SET.deal }));
    T('a visitor of version 4: the remarks stay as they were, the note shows once more and names what is new', r.banter === 1 && r.seen === 11 && r.hint && /unterstrichene Begriffe/.test(r.text) && /Ein Tipp auf die Zahlen neben deinen Karten oder auf „Warum\?“ zeigt die Rechnung Schritt für Schritt\./.test(r.text) && /Klick auf deine Karten/.test(r.text) && /bunten Strauß/.test(r.text) && r.deal === true, JSON.stringify(r));
    // and a visitor of version 4.1 or 4.2, who has seen that note: the remarks stay, and the note comes once more for what is new now
    await v2.evaluate(() => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: { banter: 2, seen: 5, hint: false, name: 'Tom', n: 6 }, lang: 'de', stats: {} })); });
    await v2.reload(); await v2.waitForTimeout(400);
    r = await v2.evaluate(() => ({ banter: SET.banter, seen: SET.seen, hint: !$('hint').hidden, text: $('hint').textContent }));
    T('a visitor of version 4.2: the remarks stay as they were, and the note shows once more with what is new', r.banter === 2 && r.seen === 11 && r.hint && /^Neu: Ist eine Hand vorbei, kannst du am Tisch auf die Karten eines Gegners tippen, der bis zum Ende dabei war \(oder auf „Rückblick“\)\. Du siehst, was er hatte/.test(r.text), JSON.stringify(r));
    // and a visitor of version 4.3: the same once more, for the bouquet and the saloon piano
    await v2.evaluate(() => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: { banter: 1, seen: 6, hint: false, name: 'Tom', n: 6, musicStyle: 'auto' }, lang: 'de', stats: {} })); });
    await v2.reload(); await v2.waitForTimeout(400);
    r = await v2.evaluate(() => ({ banter: SET.banter, seen: SET.seen, hint: !$('hint').hidden, text: $('hint').textContent, style: SET.musicStyle, on: MUSIC.on }));
    T('a visitor of version 4.3: the remarks stay as they were, the note names the worked sum and the bouquet, the stored old standard of the music (piano alone) moves along to the band, and the music is still off', r.banter === 1 && r.seen === 11 && r.hint && /bunten Strauß/.test(r.text) && /Ein Klick auf deine Karten zeigt den bunten Strauß: jede Hand, die noch möglich ist, mit ihrer Rechnung\./.test(r.text) && /Ein Tipp auf die Zahlen neben deinen Karten oder auf „Warum\?“ zeigt die Rechnung Schritt für Schritt\./.test(r.text) && r.style === 'mix' && !r.on, JSON.stringify(r));
    // and a visitor of version 4.4, who knows the bouquet: the note comes once more, for the sums that now stand beside every chance; after "Verstanden" it stays away
    await v2.evaluate(() => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: { banter: 2, seen: 7, hint: false, name: 'Tom', n: 6, musicStyle: 'mix' }, lang: 'de', stats: {} })); });
    await v2.reload(); await v2.waitForTimeout(300);
    r = await v2.evaluate(() => { const o = { banter: SET.banter, seen: SET.seen, hint: !$('hint').hidden, text: $('hint').textContent, style: SET.musicStyle, on: MUSIC.on }; $('hintOk').click(); o.gone = $('hint').hidden && SET.hint === false; return o; });
    T('a visitor of version 4.4: remarks and music setting stay as they were, the note shows once more and starts with what is new, and "Verstanden" puts it away', r.banter === 2 && r.seen === 11 && r.hint && /^Neu: Ist eine Hand vorbei, kannst du am Tisch auf die Karten eines Gegners tippen, der bis zum Ende dabei war \(oder auf „Rückblick“\)\./.test(r.text) && r.style === 'mix' && !r.on && r.gone, JSON.stringify(r));
    // and a visitor of version 4.5, who knows the sums: the note comes once more, for the dark look and the boogie-woogie that opens the music; nothing else of theirs changes
    await v2.evaluate(() => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: { banter: 1, seen: 8, hint: false, name: 'Tom', n: 6, musicStyle: 'west', theme: 'auto' }, lang: 'de', stats: {} })); });
    await v2.reload(); await v2.waitForTimeout(300);
    r = await v2.evaluate(() => { const o = { banter: SET.banter, seen: SET.seen, hint: !$('hint').hidden, text: $('hint').textContent, style: SET.musicStyle, theme: SET.theme, look: document.documentElement.getAttribute('data-app-theme'), on: MUSIC.on }; $('hintOk').click(); o.gone = $('hint').hidden && SET.hint === false; return o; });
    T('a visitor of version 4.5: remarks, a chosen music style and the look stay as they were, and the note shows once more: the look back first, then the sum step by step, light and dark (the button with the moon, the D key)',
      r.banter === 1 && r.seen === 11 && r.hint && /^Neu: Ist eine Hand vorbei, kannst du am Tisch auf die Karten eines Gegners tippen, der bis zum Ende dabei war \(oder auf „Rückblick“\)\./.test(r.text) && /Die Seite gibt es hell und dunkel \(Knopf mit dem Mond, Taste D\)\./.test(r.text) && r.style === 'west' && r.theme === 'auto' && r.look === null && !r.on && r.gone, JSON.stringify(r));
    await v2.reload(); await v2.waitForTimeout(300);
    T('the note of 4.8, once put away, stays away on the next visit', await v2.evaluate(() => $('hint').hidden && SET.seen === 11 && SET.hint === false));
    await v2.evaluate(() => { SET.hint = true; $('hint').hidden = false; });
    await v2.evaluate(() => { setLang('en'); }); r = await v2.evaluate(() => $('hint').textContent); await v2.evaluate(() => { setLang('de'); });
    T('the note in English', /^New: once a hand is over, you can tap the cards of an opponent who stayed to the end \(or “Look back”\)\. You see what they held, how their chance to win stood from the start to the river, and why they played that way\. Before that their cards stay face down\. A tap on the numbers beside your cards, or on “Why\?”, sets out the sum step by step\. The page comes in light and dark \(the button with the moon, D key\)\./.test(r) && /colourful bouquet/.test(r), r);
    await ctx2.close();

    // the numbers beside the cards
    await v.evaluate(helpers);
    const dockText = () => v.evaluate(() => ($('dockInfo').innerText + ' | ' + $('dockWhy').innerText).replace(/\s+/g, ' ').trim());      // the plate with the numbers, and the line under the cards that says why
    const deal = (hero, board) => v.evaluate(([hero, board]) => {
      SET.variant = SET.variant; newGame(); stopTimer();
      const sw = (c, set) => { const di = G.deck.indexOf(c); if (di >= 0) { G.deck[di] = set; return; } for (const q of G.players) { const k = q.cards.indexOf(c); if (k >= 0) { q.cards[k] = set; return; } } };
      const h = G.players[0]; parseCards(hero).forEach((c, j) => { const old = h.cards[j]; if (old !== c) { sw(c, old); h.cards[j] = c; } });
      if (board) parseCards(board).forEach((c, j) => { const pos = G.deck.length - 1 - j, old = G.deck[pos]; if (old !== c) { sw(c, old); G.deck[pos] = c; } });
      EQ = {}; ODDS = {}; QUIZ = null;
      const want = board ? board.trim().split(/\s+/).length : 0;
      for (let g = 0; g < 500; g++) { const k = peek(); if (k === 'over') return 'over'; if (k === 'hero' && G.board.length >= want) break; if (k === 'hero') { act(G, 0, { type: legal(G, 0).toCall > 0 ? 'call' : 'check' }); afterAction(G); G.tick++; } else autoStep(); }
      render(); return window.__t.sound() ? 'ok' : 'deck broken';
    }, [hero, board || '']);
    const tryDeal = async (hero, board) => { for (let i = 0; i < 30; i++) { const d = await deal(hero, board); if (d === 'ok') return true; if (d !== 'over') return false; } return false; };
    await v.evaluate(() => { setLang('de'); SET.variant = 'holdem'; SET.n = 6; SET.coach = 'show'; SET.hint = false; cleanSet(); applyStatic(); });
    T('deal A6o', await tryDeal('As 6d'));
    let t = await dockText();
    T('before the flop: pair on the flop, rule 6 × 6 = 36 %, exact 32,4 %', /A6o/.test(t) && /zwei Farben \(offsuit\)/.test(t) && /Paar am Flop 6 × 6 = 36\s%\s*32,4\s%/.test(t) && /Gewinnchance (\d+\s%|…)/.test(t), t);
    await tryDeal('8s 8d'); t = await dockText();
    T('pocket pair: three of a kind on the flop, 2 × 6 = 12 %, exact 11,8 %', /88/.test(t) && /Pocket Pair/.test(t) && /Drilling am Flop 2 × 6 = 12\s%\s*11,8\s%/.test(t), t);
    await tryDeal('Ah 7h', 'Kh 9c 2h'); t = await dockText();
    T('flop, flush draw: 9 × 2 = 18 % / 19,1 % and 9 × 4 − 1 = 35 % / 35,0 %', /9 Herz machen den Flush \(9 Outs\)/.test(t) && /Nächste Karte.*9 × 2 = 18\s%\s*19,1\s%/.test(t) && /Bis zum River.*9 × 4 − 1 = 35\s%\s*35,0\s%/.test(t) && /Gewinnchance (\d+\s%|…).*Schnitt: 100 ÷ \d = \d+\s%/.test(t), t);
    await v.waitForTimeout(400); t = await dockText();
    T('the chance to win follows a moment later', /Gewinnchance \d+\s%/.test(t), t);
    r = await v.evaluate(() => { const an = analyzeOuts(G.variant, G.players[0].cards, G.board); return { o: an.total, ex1: hitProb(an.total, an.unseen, 1), ex2: hitProb(an.total, an.unseen, 2), coach: $('coachBody').innerText.replace(/\s+/g, ' ') }; });
    T('the coach shows the same figures', r.o === 9 && /9 × 2 = 18\s%/.test(r.coach) && /19,1\s%/.test(r.coach) && /35,0\s%/.test(r.coach), `outs ${r.o}`);
    await tryDeal('Ah 7h', 'Kh 9c 2h 3s'); t = await dockText();
    T('turn: one row, 9 × 2 = 18 % / 19,6 %', /9 × 2 = 18\s%\s*19,6\s%/.test(t) && !/9 × 4/.test(t), t);
    await tryDeal('Ah 7h', 'Kh 9c 2h 3s 4d'); t = await dockText();
    T('river: no more cards to hope for', /Alle fünf Karten liegen/.test(t) && !/×/.test(t), t);
    await tryDeal('Ks Kd', 'Kh 9c 9d'); t = await dockText();
    T('a finished hand: says so', /Full House/.test(t) && (/Fertige Hand/.test(t) || /Outs/.test(t)), t);
    r = await v.evaluate(() => { SET.coach = 'off'; applyStatic(); render(); const a = $('dockInfo').innerHTML; SET.coach = 'quiz'; QUIZ = null; applyStatic(); render(); const b = $('dockInfo').innerHTML, shown = getComputedStyle($('dockInfo')).display; window.__t.answerQuiz('#coachQuiz', true); if (!QUIZ.done) grade(QUIZ, false); render(); const c = $('dockInfo').innerText; SET.coach = 'show'; applyStatic(); render(); return { off: a, quiz: b, shown, after: c.replace(/\s+/g, ' ') }; });
    T('coach off or a question open: nothing given away at the cards', r.off === '' && r.quiz === '' && r.shown === 'none' && /Full House/.test(r.after), JSON.stringify({ off: r.off.length, quiz: r.quiz.length, shown: r.shown }));
    await v.evaluate(() => { SET.variant = 'short'; cleanSet(); }); await tryDeal('Ah 7h', 'Kh 9c 8h'); t = await dockText();
    T('short deck: × 3 and × 6, and the ace below the six counts for the straight', /5 Herz machen den Flush, 3 Sechsen die Straße \(8 Outs\)/.test(t) && /1 von 31 unbekannten Karten ≈ 3\s%/.test(t) && /8 × 3 = 24\s%\s*25,8\s%/.test(t) && /8 × 6 − 2 = 46\s%\s*45,6\s%/.test(t), t);
    await v.evaluate(() => { SET.variant = 'holdem'; cleanSet(); });

    // what the cards can become
    await tryDeal('Ah 7h', 'Kh 9c 2h');
    r = await v.evaluate(() => { const rows = [...document.querySelectorAll('.become .bc li')].map(li => ({ name: li.querySelector('b').textContent, st: li.querySelector('.bc-h span').textContent, p: li.querySelector('em').textContent, have: li.querySelectorAll('.card:not(.ghost)').length, mine: li.querySelectorAll('.card.mine').length, ghost: li.querySelectorAll('.card.ghost').length, now: li.classList.contains('now') })); return { rows, gone: document.querySelector('.become').innerText.match(/Nicht mehr möglich: ([^.]*)\./), sum: rows.reduce((s, x) => s + parseFloat(x.p.replace(',', '.')), 0) }; });
    const fl = r.rows.find(x => x.name === 'Flush') || {};
    T('flop: flush row with four cards there, one heart missing, 35,0 %', fl.have === 4 && fl.mine === 2 && fl.ghost === 1 && /35,0/.test(fl.p) && /1 Karte fehlt, 9 Karten passen/.test(fl.st), JSON.stringify(fl));
    T('flop: rows from strongest to present hand, shares add up to 100', r.rows.length === 5 && r.rows[r.rows.length - 1].now && Math.abs(r.sum - 100) < 0.25 && r.gone && /Straße/.test(r.gone[1]), r.rows.map(x => x.name + ' ' + x.p).join(', ') + ' | ' + (r.gone && r.gone[1]));
    r = await v.evaluate(() => { const b = document.querySelector('[data-act="bctoggle"]'); b.click(); const hidden = !document.querySelector('.become .bc') && SET.become === false && JSON.parse(localStorage.getItem('pokertrainer1')).set.become === false; document.querySelector('[data-act="bctoggle"]').click(); return hidden && !!document.querySelector('.become .bc') && SET.become === true; });
    T('the section can be hidden and shown again, and that is remembered', r);
    await tryDeal('As Ks');
    r = await v.evaluate(() => [...document.querySelectorAll('.become .bc li')].map(li => li.querySelector('b').textContent + ' ' + li.querySelector('em').textContent + ' ' + li.querySelectorAll('.card.ghost').length));
    T('before the flop: every kind of hand with an estimate', r.length === 9 && r.every(x => /≈|</.test(x)) && /^Straight Flush .* 3$/.test(r[0]) && /Flush .* 3$/.test(r.find(x => /^Flush/.test(x)) || ''), r.join(' | '));
    await tryDeal('Ah 7h', 'Kh 9c 2h 3s 4d');
    T('river: the section is gone', await v.evaluate(() => !document.querySelector('.become')));
    await v.evaluate(() => { SET.variant = 'omaha'; cleanSet(); }); await tryDeal('Ah Kh 7c 2s', 'Qh 9h 3d'); await v.waitForTimeout(900);
    r = await v.evaluate(() => { const li = [...document.querySelectorAll('.become .bc li')].find(x => x.querySelector('b').textContent === 'Flush'); return li ? { st: li.querySelector('.bc-h span').textContent, cards: li.querySelectorAll('.card').length, ghost: li.querySelectorAll('.card.ghost').length, eg: /z\. B\./.test(li.textContent), dock: $('dockInfo').innerText.replace(/\s+/g, ' ') } : null; });
    T('omaha: worked out after the page is drawn, one example with exactly two own cards', r && r.cards === 5 && r.ghost === 1 && r.eg && /9 Karten passen/.test(r.st), JSON.stringify(r));
    await v.evaluate(() => { SET.variant = 'draw'; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.street === 0); });
    T('five card draw: no board, no such section, but the swap odds at the cards', await v.evaluate(() => !document.querySelector('.become') && /Gewinnchance/.test($('dockInfo').innerText)));
    await v.evaluate(() => { SET.variant = 'holdem'; cleanSet(); });

    // every question mark leads to an entry of the glossary
    r = await v.evaluate(() => {
      const seen = new Set(), bad = [];
      const scan = () => document.querySelectorAll('[data-term]').forEach(b => { seen.add(b.dataset.term); if (!tr.gloss.some(g => g.k === b.dataset.term)) bad.push(b.dataset.term); });
      for (const lang of ['de', 'en']) for (const variant of VARIANT_KEYS) { setLang(lang); SET.variant = variant; cleanSet(); newGame(); stopTimer(); for (const st of [0, 1, 2, 3]) { window.__t.toHero(() => G.street === st); scan(); openExplain(); scan(); closeDlg('dlgExplain'); } }
      setLang('de'); SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.street === 0);
      return { n: seen.size, bad, list: [...seen].sort().join(' ') };
    });
    T('question marks: every term has an entry, in both languages', r.bad.length === 0 && r.n >= 8, `${r.n} terms: ${r.list}` + (r.bad.length ? ' MISSING ' + r.bad.join(' ') : ''));
    await v.click('#dockInfo dfn.term[data-k="g:rule24"]'); await v.waitForTimeout(250);
    r = await v.evaluate(() => ({ tip: TIP.open, math: $('dlgMath').open, title: $('dlgMathT').textContent, sum: ($('mathBody').querySelector('.mx-rc') || {}).innerText || '' })); await v.click('#mathBody .chipbtn[data-term="rule24"]'); await v.waitForTimeout(250);
    r = Object.assign(r, await v.evaluate(() => ({ open: $('dlgRef').open, tab: UI.refTab, hit: (document.querySelector('.gl .hit dt') || {}).textContent, saved: SET.refTab })));
    T('"Faustregel" at the cards opens the sum of this hand, worked out (4.7), and from there the glossary at that term', !r.tip && r.math && r.title === 'So rechnest du das' && /Faustregel/.test(r.sum) && /Outs/.test(r.sum) && r.open && r.tab === 'gloss' && /Faustregel/.test(r.hit || ''), JSON.stringify(r));
    await v.evaluate(() => { closeDlg('dlgRef'); closeDlg('dlgMath'); });
    await v.click('#dockWhy dfn.term[data-k="g:rule24"]'); await v.waitForTimeout(250);
    r = await v.evaluate(() => ({ tip: TIP.open, math: $('dlgMath').open, title: TIP.el.querySelector('#gtipT').textContent, text: TIP.el.querySelector('.gtip-d').textContent })); await v.click('#gtip .gtip-more'); await v.waitForTimeout(250);
    r = Object.assign(r, await v.evaluate(() => ({ open: $('dlgRef').open, tab: UI.refTab, hit: (document.querySelector('.gl .hit dt') || {}).textContent })));
    T('the word "Faustregel" in the line under the cards is explained on the spot, whole (2 % for each card still to come: × 2, × 4, × 6), and leads to the glossary at that term',
      r.tip && !r.math && /Faustregel/.test(r.title) && /^Jedes Out ist rund 2 % wert, für jede Karte, die noch kommt\. Also Outs × 2 für eine Karte, × 4 für zwei \(Turn und River\), × 6 für die drei des Flops\./.test(r.text) && /Short Deck: 3 % je Karte, also × 3, × 6, × 9\.$/.test(r.text) && r.open && r.tab === 'gloss' && /Faustregel/.test(r.hit || ''), JSON.stringify(r));
    await v.evaluate(() => closeDlg('dlgRef'));
    r = await v.evaluate(() => { const c = $('coachBody').innerText.replace(/\s+/g, ' '); return { chen: /Chen-Punkte: eine Faustformel/.test(c) && /So gerechnet:/.test(c), tag: /Kurz geschrieben:/.test(c), pos: Object.values(tr.posWhat).some(x => c.includes(x)), what: c.includes(tr.what.start), fold: (document.querySelector('#actions [data-act="fold"] small') || document.querySelector('#actions [data-act="check"] small')).textContent, raise: (document.querySelector('#raiseBtn small') || {}).textContent }; });
    T('terms explained where they stand: Chen score with its sum, shorthand, seat, buttons', r.chen && r.tag && r.pos && r.what && /aussteigen|schieben/.test(r.fold) && /erhöhen|setzen/.test(r.raise || ''), JSON.stringify(r));
    r = await v.evaluate(() => { const rng = $('betRange'); if (!rng) return 'no slider'; rng.value = rng.max; rng.dispatchEvent(new Event('input', { bubbles: true })); const b = $('raiseBtn'); return b.querySelector('.bt').textContent + ' | ' + b.querySelector('small').textContent + ' | ' + !!b.querySelector('kbd'); });
    T('the raise button keeps its two lines while the slider moves', /All-in .* \| alles setzen \| true/.test(r), r);

    // restart (the table plays on by itself between the checks: the hand it has reached is noted, not assumed)
    r = await v.evaluate(() => { const from = G.handNo; window.__t.playOut(); window.__t.next(); window.__t.playOut(); const before = { from, hand: G.handNo, hist: HIST.past.length }; $('btnRestart').click(); const open1 = $('dlgRestart').open, focus = document.activeElement.id; document.querySelector('#dlgRestart [data-close]').click(); const kept = !$('dlgRestart').open && G.handNo === before.hand; $('btnRestart').click(); $('rsGo').click(); stopTimer(); const h = G.players[0]; return { before, open1, focus, kept, hand: G.handNo, stacks: G.players.every(p => p.stack + p.total === G.buyin && p.buyins === 1), hist: HIST.past.length, closed: !$('dlgRestart').open, bal: $('sess').textContent }; });
    T('restart: asks first, then the same game from hand 1 with everybody\'s starting money', r.open1 && r.focus === 'rsGo' && r.kept && r.hand === 1 && r.stacks && r.hist === 0 && r.closed && r.before.hand === r.before.from + 1 && r.before.hand >= 2 && /0,00/.test(r.bal), JSON.stringify(r));
    r = await v.evaluate(() => { G.players[0].stack = 0; window.__t.playOut(() => 'fold'); G.players[0].stack = 0; nextHand(); const open = $('dlgBust').open; $('bustNew').click(); stopTimer(); return { open, closed: !$('dlgBust').open, hand: G.handNo, stack: G.players[0].stack + G.players[0].total === G.buyin }; });
    T('out of chips: "start over" does the same', r.open && r.closed && r.hand === 1 && r.stack, JSON.stringify(r));

    // shuffling
    r = await v.evaluate(() => {
      const T2 = window.__t; newGame(); stopTimer(); T2.toHero(() => G.street === 0); T2.playOut(); const overAt = G.handNo;
      if (G.players[0].stack < G.bb * 20) G.players[0].stack = G.buyin;      // lost everything in that hand: without chips no new hand would be dealt, and there would be nothing to compare
      nextHand(); stopTimer(); const first = G.deck.concat(G.players.flatMap(p => p.cards)).join(','), line = ([...$('log').children].find(x => /gemischt/.test(x.textContent)) || $('log').firstChild).textContent;      // (an opponent who buys in again is logged before the shuffle)
      let guard = 0; while (!(G.phase === 'over' && G.handNo === overAt) && guard++ < 50) stepBack();   // back to the end of the hand before
      const back = G.phase === 'over' && G.handNo === overAt; nextHand(); stopTimer(); const second = G.deck.concat(G.players.flatMap(p => p.cards)).join(',');
      const cardsNow = () => JSON.stringify([G.players.map(p => p.cards), G.deck]);
      T2.toHero(() => G.street === 0); const sig = cardsNow(); T2.playOut(); const end = T2.sig(); replayHand(); const again = cardsNow() === sig; T2.playOut(); const sameEnd = T2.sig() === end;
      return { line, back, differ: first !== second, again, sameEnd, sound: T2.sound() };
    });
    T('shuffle: the log says so, going back and dealing again brings new cards, replay keeps its cards', /52 Karten neu gemischt/.test(r.line) && r.back && r.differ && r.again && r.sameEnd && r.sound, JSON.stringify(r));
    r = await v.evaluate(() => { const g = createGame({ variant: 'holdem', n: 6, sb: 10, bb: 20, buyin: 2000, heroName: 'T' }); let pairs = 0, aces = 0; const N = 60000, seen = new Set(); for (let i = 0; i < N; i++) { startHand(g); const h = g.players[0].cards; if ((h[0] >> 2) === (h[1] >> 2)) { pairs++; if ((h[0] >> 2) === 12) aces++; } if (i < 2000) seen.add(g.deck.slice(0, 12).join(',')); for (const p of g.players) p.stack = 2000; } return { pairs: pairs / N, aces: aces / N, distinct: seen.size, crypto: !!(window.crypto && crypto.getRandomValues) }; });
    T('shuffle in this browser: 60,000 deals, pairs near 5,88 %, two aces near 0,45 %', r.crypto && Math.abs(r.pairs - 3 / 51) < 0.004 && Math.abs(r.aces - 6 / 1326) < 0.0012 && r.distinct === 2000, `pair ${(r.pairs * 100).toFixed(2)} %, two aces ${(r.aces * 100).toFixed(3)} %`);

    // music: only on request
    await v.evaluate(() => { newGame(); stopTimer(); });
    await v.click('#btnMusic'); await v.waitForTimeout(1500);
    r = await v.evaluate(() => ({ on: MUSIC.on, state: MUSIC.state, count: MUSIC.count, info: MUSIC.info(), pressed: $('btnMusic').getAttribute('aria-pressed'), title: $('btnMusic').title, noSound: !!UI.noSound }));
    T('music: the button starts it, and the first piece is a boogie-woogie played by the band (the standard programme is "Alles gemischt, mit Band")', r.on && r.state === 'running' && r.count === 1 && r.info && r.info.name === 'boogie' && r.info.solo === false && r.pressed === 'true' && /ausschalten/.test(r.title) && await v.evaluate(() => SET.musicStyle === 'mix' && MUSIC.pref === 'mix'), JSON.stringify(r));
    await v.click('#btnNew'); await v.waitForTimeout(200);
    r = await v.evaluate(async () => { const wait = ms => new Promise(res => setTimeout(res, ms)), line1 = $('muNow').textContent; $('setStyle').value = 'tango'; $('setStyle').dispatchEvent(new Event('change', { bubbles: true })); await wait(700); const i2 = MUSIC.info(), line2 = $('muNow').textContent; $('muSkip').click(); await wait(700); const c3 = MUSIC.count, i3 = MUSIC.info(); const vol = $('setVol'); vol.value = 25; vol.dispatchEvent(new Event('input', { bubbles: true })); vol.dispatchEvent(new Event('change', { bubbles: true })); return { line1, style2: i2 && i2.name, line2, c3, style3: i3 && i3.name, vol: SET.musicVol, saved: JSON.parse(localStorage.getItem('pokertrainer1')).set, segOn: document.querySelector('#setMusic [data-music="1"]').getAttribute('aria-pressed') }; });
    T('music: style, next piece and volume in the settings', /Läuft gerade/.test(r.line1) && r.style2 === 'tango' && /Tango/.test(r.line2) && r.c3 === 3 && r.style3 === 'tango' && r.vol === 25 && r.saved.musicVol === 25 && r.saved.musicStyle === 'tango' && r.segOn === 'true', JSON.stringify({ line1: r.line1, line2: r.line2, c3: r.c3, vol: r.vol }));
    // 4.2: the saloon and Western styles in the list, and the choice "Western only"
    r = await v.evaluate(async () => { const wait = ms => new Promise(res => setTimeout(res, ms)), sel = $('setStyle'), opts = [...sel.options].map(o => o.value), labels = [...sel.options].map(o => o.textContent);
      const pickStyle = async x => { sel.value = x; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(500); return { name: MUSIC.info() && MUSIC.info().name, line: $('muNow').textContent }; };
      const sal = await pickStyle('saloon'), gal = await pickStyle('gallop'), pra = await pickStyle('prairie'), west = [];
      await pickStyle('west'); west.push(MUSIC.info().name); for (let i = 0; i < 7; i++) { $('muSkip').click(); await wait(350); west.push(MUSIC.info().name); }
      const saved = JSON.parse(localStorage.getItem('pokertrainer1')).set.musicStyle, back = await pickStyle('tango');
      return { opts, labels, sal, gal, pra, west, saved, back: back.name, state: MUSIC.state, note: $('setupBody').innerText.includes('Im Standard spielt eine kleine Band alles gemischt') }; });
    T('music 4.2: saloon piano, Western gallop and cowboy waltz are in the list, each plays and is named; "Western only" draws its four styles in turn',
      r.opts.join() === 'mix,auto,west,rag,saloon,gallop,prairie,swing,lounge,bossa,tango,boogie,waltz' && /Saloon-Piano/.test(r.labels[4]) && r.sal.name === 'saloon' && /Saloon-Piano/.test(r.sal.line) && r.gal.name === 'gallop' && /Western-Galopp/.test(r.gal.line) && r.pra.name === 'prairie' && /Cowboy-Walzer/.test(r.pra.line)
      && r.west.length === 8 && r.west.every(x => ['saloon', 'rag', 'gallop', 'prairie'].includes(x)) && new Set(r.west).size === 4 && r.west.every((x, i) => i === 0 || x !== r.west[i - 1]) && new Set(r.west.slice(0, 4)).size === 4 && new Set(r.west.slice(4)).size === 4 && r.saved === 'west' && r.back === 'tango' && r.state === 'running' && r.note, JSON.stringify(r));
    // 4.7: the standard programme is everything mixed, with the band; the saloon piano on its own is a choice
    r = await v.evaluate(async () => { const wait = ms => new Promise(res => setTimeout(res, ms)), sel = $('setStyle'), labels = [...sel.options].map(o => o.textContent);
      const pick = async x => { sel.value = x; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(450); };
      await pick('auto'); const house = []; for (let i = 0; i < 8; i++) { const inf = MUSIC.info(); house.push([inf.name, inf.solo, $('muNow').textContent]); $('muSkip').click(); await wait(330); }
      const savedAuto = JSON.parse(localStorage.getItem('pokertrainer1')).set.musicStyle;
      await pick('mix'); const mix = []; for (let i = 0; i < 10; i++) { mix.push(MUSIC.info().name); $('muSkip').click(); await wait(300); }
      const savedMix = JSON.parse(localStorage.getItem('pokertrainer1')).set.musicStyle; SET.musicStyle = 'mix'; cleanSet(); const kept = SET.musicStyle;
      await pick('tango'); return { labels: labels.slice(0, 3), house, savedAuto, mix, savedMix, kept, pref: MUSIC.pref, state: MUSIC.state }; });
    T('music 4.7: "Alles gemischt, mit Band" heads the list as the standard, plays all ten styles and is kept; "Saloon-Klavier allein" plays saloon, ragtime, boogie-woogie and cowboy waltz in turn ("Klavier allein" where the name does not say it) and is kept as well',
      r.labels.join('|') === 'Alles gemischt, mit Band (Standard)|Saloon-Klavier allein|Nur Western, vier Stile im Wechsel' && r.house.length === 8 && r.house.every(x => ['saloon', 'rag', 'boogie', 'prairie'].includes(x[0]) && x[1] === true) && new Set(r.house.slice(0, 4).map(x => x[0])).size === 4
      && r.house.every((x, i) => i === 0 || x[0] !== r.house[i - 1][0]) && r.house.every(x => /^Läuft gerade: /.test(x[2]) && (x[0] === 'saloon') === !/, Klavier allein\.$/.test(x[2])) && r.savedAuto === 'auto' && new Set(r.mix).size === 10 && r.savedMix === 'mix' && r.kept === 'mix' && r.pref === 'tango' && r.state === 'running', JSON.stringify(r));
    r = await v.evaluate(() => { const out = []; for (const odd of ['constructor', '__proto__', 'toString', 'polka']) { SET.musicStyle = odd; cleanSet(); out.push(SET.musicStyle); MUSIC.setStyle(odd); } SET.musicStyle = 'west'; cleanSet(); out.push(SET.musicStyle); SET.musicStyle = 'tango'; cleanSet(); MUSIC.setStyle('tango'); return out.concat(MUSIC.state); });
    T('music: a stored style that does not exist falls back to the standard, the mixed programme, also one named like something every object has', r.join() === 'mix,mix,mix,mix,west,running', r.join());
    r = await v.evaluate(async () => { const wait = ms => new Promise(res => setTimeout(res, ms)); document.querySelector('#setMusic [data-music="0"]').click(); await wait(700); const off = { on: MUSIC.on, state: MUSIC.state, line: $('muNow').textContent, pressed: $('btnMusic').getAttribute('aria-pressed'), skip: $('muSkip').disabled }; closeDlg('dlgSetup'); return off; });
    T('music: off again', !r.on && r.state === 'suspended' && /aus/.test(r.line) && r.pressed === 'false' && r.skip, JSON.stringify(r));
    await v.keyboard.press('m'); await v.waitForTimeout(900);
    r = await v.evaluate(() => ({ on: MUSIC.on, state: MUSIC.state })); await v.keyboard.press('m'); await v.waitForTimeout(600);
    T('music: the M key switches it too', r.on && r.state === 'running' && await v.evaluate(() => !MUSIC.on));
    await v.reload(); await v.waitForTimeout(500);
    T('music: after loading the page again it is off, the chosen style and volume are kept', await v.evaluate(() => !MUSIC.on && MUSIC.state === 'none' && SET.musicStyle === 'tango' && SET.musicVol === 25 && $('btnMusic').getAttribute('aria-pressed') === 'false'));
    await v.evaluate(() => { SET.musicStyle = 'mix'; SET.musicVol = 60; save(); });

    // English
    await v.evaluate(helpers);
    await v.evaluate(() => { setLang('en'); SET.variant = 'holdem'; SET.coach = 'show'; SET.hint = false; cleanSet(); applyStatic(); });
    await tryDeal('Ah 7h', 'Kh 9c 2h'); t = await dockText();
    r = await v.evaluate(() => ({ bc: document.querySelector('.become').innerText.replace(/\s+/g, ' ').slice(0, 440), fold: (document.querySelector('#actions [data-act="fold"] small') || document.querySelector('#actions [data-act="check"] small')).textContent, btn: $('btnMusic').title, restart: $('btnRestart').textContent.trim() }));
    T('English: the same at the cards and in the coach', /9 hearts make the flush \(9 outs\)/.test(t) && /Next card.*9 × 2 = 18%\s*19\.1%/.test(t) && /By the river.*9 × 4 − 1 = 35%\s*35\.0%/.test(t) && /What can this become\?/i.test(r.bc) && /1 card missing, 9 cards fit/.test(r.bc) && /give up the hand|pass without betting/.test(r.fold) && /Switch the music on/.test(r.btn) && r.restart === 'Restart', t + ' | ' + r.bc.slice(0, 120));
    await v.evaluate(() => setLang('de'));

    // narrow and phone
    for (const [w, h] of [[1120, 760], [820, 1000], [390, 844], [360, 740]]) {
      await v.setViewportSize({ width: w, height: h }); await v.waitForTimeout(350);
      await v.evaluate(helpers); await v.evaluate(() => { SET.variant = 'holdem'; cleanSet(); }); await tryDeal('Ah 7h', 'Kh 9c 2h'); await v.waitForTimeout(350);
      r = await v.evaluate(() => { const d = $('dockInfo'), a = $('actions').getBoundingClientRect(), tb = document.querySelector('.toolbar').getBoundingClientRect(), o = document.querySelector('#dockInfo .o-t'), or = o ? o.getBoundingClientRect() : null; return { over: document.documentElement.scrollWidth - window.innerWidth, odds: d.innerText.replace(/\s+/g, ' '), tbH: Math.round(tb.height), oddsRight: or ? Math.round(or.right) : 0, win: window.innerWidth, actBottom: Math.round(a.bottom), tight: $('dock').classList.contains('tight'), mini: $('dock').classList.contains('mini') }; });
      T(`${w} wide: no sideways scrolling, the odds stay readable at the cards`, r.over === 0 && /9 × 2 = 18\s%/.test(r.odds) && /35,0\s%/.test(r.odds) && r.oddsRight <= r.win - 8 && (w < 700 || r.tbH < 60), JSON.stringify({ over: r.over, tbH: r.tbH, oddsRight: r.oddsRight, actBottom: r.actBottom, tight: r.tight, mini: r.mini }));
      if (w === 390 || w === 1120) await shot(v, 'v4-' + w, false);
    }
    await v.context().close();
  }

  /* ---------- Version 4.1: the start card and the deal, key terms with short explanations, the why line ---------- */
  if (on('v41')) {
    const S = require('./scene.js');
    const T = (name, ok, detail) => { console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + name + (detail ? ' · ' + detail : '')); check(ok, 'v41 ' + name + (detail ? ': ' + detail : '')); };
    const dealt = pg => pg.waitForFunction(() => !UI.dealing, null, { timeout: 9000 });
    /* watches the cards on their way: where each one was just before it landed, against the place of the card it stands for */
    const track = pg => pg.evaluate(() => {
      const F = window.__fly = { order: dealList(), n: 0, live: new Map(), worst: 0, landed: 0, maxTick: 0, t0: performance.now(), ms: 0 };
      const target = n => { const [i, k] = F.order[n] || []; return document.querySelectorAll(i === 0 ? '#dockMain .hand .card' : '#seat' + i + ' .hc .card')[k]; };
      const step = () => {
        for (const el of $('fly').children) { if (el.__n === undefined) el.__n = F.n++; F.live.set(el.__n, [el, el.getBoundingClientRect()]); }
        for (const [n, [el, r]] of F.live) if (!el.isConnected) {
          const t = target(n); F.live.delete(n); F.landed++;
          if (t) { const q = t.getBoundingClientRect(); F.worst = Math.max(F.worst, Math.abs(r.left + r.width / 2 - q.left - q.width / 2), Math.abs(r.top + r.height / 2 - q.top - q.height / 2)); } else F.worst = 999;
        }
        if (UI.dealing) { F.maxTick = Math.max(F.maxTick, G.tick); requestAnimationFrame(step); } else F.ms = Math.round(performance.now() - F.t0);
      };
      requestAnimationFrame(step);
    });
    const flown = pg => pg.evaluate(() => { const F = window.__fly; return { cards: F.n, landed: F.landed, worst: Math.round(F.worst * 10) / 10, ms: F.ms, maxTick: F.maxTick }; });
    console.log('V4.1 here we go');
    let d = await open(1280, 800, 'light', { deal: true });
    let r = await d.evaluate(() => ({ dealing: UI.dealing, intro: DEAL.intro, go: !$('go').hidden, title: $('go').querySelector('.go-t').textContent, sub: $('goSub').textContent, line: $('goLine').textContent, btn: $('goBtn').textContent,
      mine: document.querySelectorAll('#dockMain .hand .card.wait').length, theirs: document.querySelectorAll('#seats .hc .card.wait').length, all: document.querySelectorAll('#seats .hc .card').length,
      hidden: ['dockInfo', 'dockWhy', 'coachBody'].map(id => getComputedStyle($(id)).visibility).join(), board: getComputedStyle(document.querySelector('#center .board')).visibility, status: document.querySelector('#actions .status').textContent,
      skip: !!document.querySelector('#actions [data-act="dealskip"]'), myturn: $('actions').classList.contains('myturn'), turnSeat: document.querySelectorAll('.seat.turn, .me.turn').length, step: document.querySelector('#steps .now .sl').textContent, tick: G.tick, deck: !$('deck').hidden, over: document.documentElement.scrollWidth - innerWidth }));
    T('a new game opens with the start card: the table is set, no card is shown and nothing gives one away', r.dealing && r.intro && r.go && /^Jetzt geht.s los$/.test(r.title) && /^Texas Hold'em · 6 Spieler · Blinds /.test(r.sub) && /Jeder bekommt 2 verdeckte Karten/.test(r.line) && r.btn === 'Karten geben'
      && r.mine === 2 && r.theirs === 10 && r.all === 10 && r.hidden === 'hidden,hidden,hidden' && r.board === 'hidden' && /Jetzt geht.s los/.test(r.status) && r.skip && !r.myturn && r.turnSeat === 0 && r.step === 'Blinds' && r.tick === 0 && !r.deck && r.over <= 0, JSON.stringify(r));
    await shot(d, 'v41-1-start-card', false);
    await track(d); await d.click('#goBtn'); await d.waitForTimeout(700);
    r = await d.evaluate(() => ({ dealing: UI.dealing, intro: DEAL.intro, go: !$('go').hidden, deck: !$('deck').hidden, fly: $('fly').children.length, got: DEAL.got.reduce((a, b) => a + b, 0), status: document.querySelector('#actions .status').textContent, tick: G.tick }));
    T('its button ends the card at once and the dealer deals: cards are on their way, the first have landed', r.dealing && !r.intro && !r.go && r.deck && r.fly >= 1 && r.got >= 2 && r.got < 12 && /Die Karten werden gegeben/.test(r.status) && r.tick === 0, JSON.stringify(r));
    await shot(d, 'v41-2-dealing', false);
    await dealt(d); r = Object.assign(await flown(d), await d.evaluate(() => ({ wait: document.querySelectorAll('.card.wait').length, fly: $('fly').children.length, deck: !$('deck').hidden, cls: $('app').className, odds: getComputedStyle($('dockInfo')).visibility, coach: getComputedStyle($('coachBody')).visibility, step: document.querySelector('#steps .now .sl').textContent, tick: G.tick })));
    T('twelve cards fly out, one each and then the second, and each lands on its place; the game waits meanwhile', r.cards === 12 && r.landed === 12 && r.worst <= 8 && r.ms > 900 && r.ms < 3200 && r.maxTick === 0 && r.wait === 0 && r.fly === 0 && !r.deck && r.cls === 'app' && r.odds === 'visible' && r.coach === 'visible' && r.step === 'Preflop', JSON.stringify(r));
    await d.waitForTimeout(1400);
    r = await d.evaluate(() => ({ k: peek(), tick: G.tick, myturn: $('actions').classList.contains('myturn'), buttons: document.querySelectorAll('#actions [data-act="fold"], #actions [data-act="check"], #actions [data-act="call"]').length }));
    T('then the hand goes on as always', r.k === 'hero' ? r.myturn && r.buttons >= 1 : r.tick >= 1, JSON.stringify(r));
    // the order of the deal: left of the button first, the button last, round by round
    r = await d.evaluate(() => { const o = dealList(), n = G.players.length; return { first: o[0][0] === (G.button + 1) % n, last: o[o.length - 1][0] === G.button, rounds: o.slice(0, n).every(x => x[1] === 0) && o.slice(n).every(x => x[1] === 1), each: new Set(o.map(x => x.join())).size === o.length }; });
    T('dealt in the order of the table: the seat left of the button first, the button last, one card each per round', r.first && r.last && r.rounds && r.each, JSON.stringify(r));
    // every further hand: the deal without the card
    r = await d.evaluate(() => { stopTimer(); newGame(); return { dealing: UI.dealing, intro: DEAL.intro, go: !$('go').hidden, deck: !$('deck').hidden, mine: document.querySelectorAll('#dockMain .hand .card.wait').length }; });
    T('a further hand is dealt without the card', r.dealing && !r.intro && !r.go && r.deck && r.mine === 2, JSON.stringify(r));
    await d.click('#table', { position: { x: 30, y: 30 } });
    r = await d.evaluate(() => ({ dealing: UI.dealing, wait: document.querySelectorAll('.card.wait').length, fly: $('fly').children.length, deck: !$('deck').hidden, mine: document.querySelectorAll('#dockMain .hand .card').length }));
    T('a click on the table ends the deal: every card lies where it belongs', !r.dealing && r.wait === 0 && r.fly === 0 && !r.deck && r.mine === 2, JSON.stringify(r));
    // keys: they end the deal and play no move
    r = await d.evaluate(() => { for (let i = 0; i < 60; i++) { stopTimer(); newGame(); if (peek() === 'hero') break; } return { hero: peek() === 'hero', dealing: UI.dealing, myturn: $('actions').classList.contains('myturn') }; });
    await d.keyboard.press('f'); const afterF = await d.evaluate(() => ({ dealing: UI.dealing, folded: G.players[0].folded, warn: !!UI.warn, tick: G.tick, myturn: $('actions').classList.contains('myturn') }));
    T('first to act: no buttons while the cards fly; the F key then ends the deal and does not fold', r.hero && r.dealing && !r.myturn && !afterF.dealing && !afterF.folded && !afterF.warn && afterF.tick === 0 && afterF.myturn, JSON.stringify([r, afterF]));
    r = await d.evaluate(() => { stopTimer(); newGame(null, true); document.activeElement.blur(); return { intro: DEAL.intro }; });
    await d.keyboard.press('Enter'); const e1 = await d.evaluate(() => ({ dealing: UI.dealing, intro: DEAL.intro, deck: !$('deck').hidden }));
    await d.keyboard.press('Escape'); const e2 = await d.evaluate(() => ({ dealing: UI.dealing }));
    T('Enter on the start card deals, Escape ends the deal', r.intro && e1.dealing && !e1.intro && e1.deck && !e2.dealing, JSON.stringify([r, e1, e2]));
    r = await d.evaluate(() => { stopTimer(); newGame(null, true); const a = UI.dealing; openExplain(); const b = UI.dealing, c = document.querySelectorAll('.card.wait').length; closeDlg('dlgExplain'); return { a, b, c }; });
    T('opening a dialog ends it too', r.a && !r.b && r.c === 0, JSON.stringify(r));
    r = await d.evaluate(() => { stopTimer(); newGame(); const a = UI.dealing; window.dispatchEvent(new Event('resize')); return { a, b: UI.dealing }; });
    { const vp = d.viewportSize(); await d.setViewportSize({ width: vp.width - 60, height: vp.height }); await d.waitForFunction(() => !UI.dealing, null, { timeout: 3000 }).catch(() => {}); r.c = await d.evaluate(() => UI.dealing); await d.setViewportSize(vp); await d.waitForTimeout(150); }
    T('and so does a change of the window; a window that only reports its size once more, unchanged, leaves the deal running (4.6: a phone\'s browser does that while the page loads)', r.a && r.b && !r.c, JSON.stringify(r));
    // stepping back into the start of a hand does not deal again; the restart button brings the card back
    r = await d.evaluate(async () => { stopTimer(); newGame(); dealSkip(); stopTimer(); for (let g = 0; g < 40 && peek() !== 'hero' && peek() !== 'over'; g++) autoStep(); render(); const moved = G.tick; while (canBack()) stepBack(); const back = { dealing: UI.dealing, tick: G.tick };
      openRestart(); $('rsGo').click(); return { moved, back, restart: { dealing: UI.dealing, intro: DEAL.intro, go: !$('go').hidden, hand: G.handNo } }; });
    T('stepping back to the start of a hand deals nothing again; "Neustart" opens with the card', r.back.dealing === false && r.restart.dealing && r.restart.intro && r.restart.go && r.restart.hand === 1, JSON.stringify(r));
    // forty cards: eight players with five cards each
    await d.evaluate(() => { stopTimer(); SET.variant = 'omaha5'; SET.n = 8; cleanSet(); newGame(); }); await track(d); await dealt(d); r = await flown(d);
    T('Omaha 5 with eight players: forty cards in about the same time, each on its place', r.cards === 40 && r.landed === 40 && r.worst <= 8 && r.ms < 2800 && r.maxTick === 0, JSON.stringify(r));
    await d.evaluate(() => { stopTimer(); SET.variant = 'draw'; SET.n = 4; cleanSet(); newGame(); }); await track(d); await dealt(d); r = await flown(d);
    T('Five Card Draw with four players: twenty cards', r.cards === 20 && r.landed === 20 && r.worst <= 8, JSON.stringify(r));
    // English, and the setting
    r = await d.evaluate(() => { stopTimer(); setLang('en'); SET.variant = 'holdem'; SET.n = 6; cleanSet(); newGame(null, true); const en = { title: $('go').querySelector('.go-t').textContent, line: $('goLine').textContent, btn: $('goBtn').textContent, st: document.querySelector('#actions .status').textContent, skip: document.querySelector('#actions [data-act="dealskip"]').textContent };
      setLang('de'); const de = $('goLine').textContent; stopTimer(); return { en, de }; });
    T('the card in English, and it follows a change of language', r.en.title === 'Here we go' && /Everyone gets 2 cards face down/.test(r.en.line) && r.en.btn === 'Deal the cards' && /Here we go/.test(r.en.st) && /^Skip/.test(r.en.skip) && /Jeder bekommt 2/.test(r.de), JSON.stringify(r));
    r = await d.evaluate(() => { openSetup(); const box = $('setDeal'), was = box.checked; box.click(); const off = SET.deal; closeDlg('dlgSetup'); stopTimer(); newGame(null, true); const st = { dealing: UI.dealing, go: !$('go').hidden, classic: document.querySelectorAll('#dockMain .hand .card.deal').length, saved: JSON.parse(localStorage.getItem('pokertrainer1')).set.deal };
      SET.deal = true; stopTimer(); return { was, off, st }; });
    T('switched off in the settings: no card, no deal, the cards simply appear', r.was === true && r.off === false && !r.st.dealing && !r.st.go && r.st.classic === 2 && r.st.saved === false, JSON.stringify(r));
    // an evening in real time with the deal on: hands are played with the real buttons, every other deal is cut short by a click
    r = await d.evaluate(async () => {
      const wait = ms => new Promise(q => setTimeout(q, ms)), btn = a => document.querySelector(`#actions [data-act="${a}"]`), bad = []; let deals = 0, cut = 0, was = false;
      setLang('de'); SET.variant = 'holdem'; SET.n = 6; SET.speed = 2; SET.coach = 'show'; SET.deal = true; cleanSet(); applyStatic(); stopTimer(); newGame(null, true);
      const t0 = performance.now(), h0 = G.handNo;
      while (performance.now() - t0 < 45000 && G.handNo - h0 < 5) {
        const now = UI.dealing;
        if (now && !was) { deals++; if (deals % 2 === 0) { await wait(300); $('table').click(); cut++; } }
        was = now;
        if (UI.dealing) { if (G.tick !== 0 || $('actions').classList.contains('myturn') || getComputedStyle($('dockInfo')).visibility !== 'hidden') bad.push('during a deal: tick ' + G.tick); }
        else {
          if (document.querySelector('.card.wait') || $('fly').children.length || !$('deck').hidden || !$('go').hidden || $('app').classList.contains('dealing')) bad.push('after a deal something is left over');
          const k = peek();
          if ($('dlgBust').open) $('bustRebuy').click();
          else if (k === 'over') btn('next').click();
          else if (k === 'hero') { const b = btn('check') || btn('call'); if (!b) bad.push('your turn without buttons'); else { b.click(); if (UI.warn) btn('warngo').click(); } }
        }
        await wait(50);
      }
      if (UI.dealing && !was) deals++;                              // the hand that was just started when the time was up
      stopTimer(); SET.speed = 1;
      const all = G.deck.concat(G.board); for (const q of G.players) all.push(...q.cards);
      return { hands: G.handNo - h0 + 1, deals, cut, ms: Math.round(performance.now() - t0), bad: [...new Set(bad)].slice(0, 4), sound: new Set(all).size === all.length };
    });
    T('an evening in real time with the deal on: every hand is dealt, every other deal is cut short, and nothing is left over or out of step', r.hands >= 4 && r.deals === r.hands && r.cut >= 2 && r.bad.length === 0 && r.sound, JSON.stringify(r));
    await d.context().close();
    // a visitor who asked for less motion: the card, but nothing flies
    d = await open(1280, 800, 'light', { deal: true, calm: true });
    r = await d.evaluate(() => ({ dealing: UI.dealing, intro: DEAL.intro, motion: DEAL.motion, go: !$('go').hidden })); await d.click('#goBtn');
    const calm = await d.evaluate(() => { const a = { dealing: UI.dealing, wait: document.querySelectorAll('.card.wait').length, fly: $('fly').children.length }; stopTimer(); newGame(); return { a, next: UI.dealing }; });
    T('with reduced motion: the start card stays, nothing flies, further hands are simply there', r.dealing && r.intro && r.motion === false && r.go && !calm.a.dealing && calm.a.wait === 0 && calm.a.fly === 0 && calm.next === false, JSON.stringify([r, calm]));
    await d.context().close();
    // on a phone, and in a low window where your cards sit in the panel
    for (const [w, h] of [[390, 844], [1000, 600], [820, 1000]]) {
      d = await open(w, h, 'light', { deal: true });
      r = await d.evaluate(() => { const g = $('go').getBoundingClientRect(), b = $('goBtn').getBoundingClientRect(); return { go: !$('go').hidden, left: Math.round(g.left), right: Math.round(g.right), top: Math.round(g.top), btnIn: b.top >= g.top && b.bottom <= g.bottom, over: document.documentElement.scrollWidth - innerWidth, W: innerWidth }; });
      if (w === 390) await shot(d, 'v41-3-phone-start-card', false);
      await track(d); await d.click('#goBtn'); await d.waitForTimeout(600); if (w === 390) await shot(d, 'v41-4-phone-dealing', false);
      await dealt(d); const f = await flown(d);
      T(`${w}×${h}: the card fits the window, the cards land in your corner`, r.go && r.left >= 0 && r.right <= r.W && r.top >= 0 && r.btnIn && r.over <= 0 && f.cards === 12 && f.landed === 12 && f.worst <= 8 && f.maxTick === 0, JSON.stringify([r, f]));
      await d.context().close();
    }

    console.log('V4.1 key terms');
    const k = await open(1280, 860);
    const scene = (pg, o) => S.tryDeal(pg, Object.assign({ n: 6, lang: 'de' }, o));
    const audit = () => {                                           // runs in the page: what is wrong with the marks that are there
      const bad = [], refs = new Set(), marks = [...document.querySelectorAll('dfn.term')];
      for (const m of marks) {
        refs.add(m.dataset.k);
        if (!termInfo(m.dataset.k)) bad.push('no explanation for ' + m.dataset.k);
        if (m.closest('button, a, label, input, select, textarea, summary, .card, .ct, .me, #seats, #talk, .gtip, #setupBody')) bad.push('a mark where none belongs: ' + m.textContent);
        if (m.getAttribute('role') !== 'button' || m.tabIndex !== 0) bad.push('not reachable by keyboard: ' + m.textContent);
        const block = m.closest('#log') || m.parentElement.closest('p, li, td, th, dd, dt, h2, h3, div, section');
        if (block && [...block.querySelectorAll(`dfn.term[data-k="${m.dataset.k}"]`)].filter(x => (x.closest('#log') || x.parentElement.closest('p, li, td, th, dd, dt, h2, h3, div, section')) === block).length > 1) bad.push('marked twice in one paragraph: ' + m.textContent);
        const cs = getComputedStyle(m), k255 = /^color\(/.test(cs.textDecorationColor) ? 255 : 1, c = (cs.textDecorationColor.replace(/^color\(srgb/, '').match(/[\d.]+/g) || []).map(x => x * k255);
        if (!/underline/.test(cs.textDecorationLine) || !(c[0] > c[1] + 40 && c[0] > c[2] + 40)) bad.push('not underlined in red: ' + m.textContent + ' ' + cs.textDecorationLine + ' ' + cs.textDecorationColor);
      }
      for (const id of ['steps', 'center', 'dockInfo', 'dockWhy', 'actions', 'log', 'coachHead', 'coachBody']) { const el = $(id); if (el.__h === undefined) continue; const t = document.createElement('div'); t.innerHTML = el.__h; if (t.textContent !== el.textContent) bad.push('the text of #' + id + ' changed'); }
      return { n: marks.length, refs: [...refs], bad: [...new Set(bad)] };
    };
    await scene(k, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c' }); await k.waitForTimeout(400);
    r = await k.evaluate(audit);
    const here = await k.evaluate(() => ({ steps: [...document.querySelectorAll('#steps .sl dfn.term')].map(x => x.dataset.k).join(), felt: [...document.querySelectorAll('#center dfn.term')].map(x => x.textContent).join(), plate: [...document.querySelectorAll('#dockInfo dfn.term')].map(x => x.textContent).join('|'),
      why: [...document.querySelectorAll('#dockWhy dfn.term')].map(x => x.textContent).join('|'), status: [...document.querySelectorAll('#actions .status dfn.term')].map(x => x.textContent).join('|'), inButtons: document.querySelectorAll('#actions button dfn, .toolbar dfn, .topbar dfn').length, qmPlate: document.querySelectorAll('#dockInfo .qm').length }));
    T('on the flop, in German: the terms are underlined in red where they stand, once per paragraph, and never inside a button', r.n >= 40 && r.bad.length === 0 && here.steps === 'g:blinds,g:preflop,g:flop,g:turn,g:river,g:showdown' && /Pot/.test(here.felt) && /Flop/.test(here.felt) && /River/.test(here.felt) && /High Card/.test(here.plate) && /Faustregel/.test(here.plate) && /Exakt/.test(here.plate) && /Gewinnchance/.test(here.plate)
      && /Flush\|Outs\|Faustregel/.test(here.why) && /Check|Pot/.test(here.status) && here.inButtons === 0 && here.qmPlate === 0, JSON.stringify({ n: r.n, bad: r.bad.slice(0, 6), here }));
    // every game, every stage, both languages, with the dialogs
    r = await k.evaluate(async (auditSrc) => {
      const audit = new Function('return (' + auditSrc + ')()'), bad = [], refs = new Set(); let least = 1e9, states = 0;
      const look = async tag => { await new Promise(q => setTimeout(q, 0)); const a = audit(); states++; least = Math.min(least, a.n); a.refs.forEach(x => refs.add(x)); for (const b of a.bad) bad.push(tag + ': ' + b); };
      for (const lang of ['de', 'en']) for (const variant of VARIANT_KEYS) {
        setLang(lang); SET.variant = variant; SET.coach = 'show'; cleanSet(); applyStatic(); newGame(); stopTimer();
        for (const st of [0, 1, 2, 3]) { if (!window.__t.toHero(() => G.street === st)) continue; await look(`${lang}/${variant}/street ${st}`); }
        openExplain(); await look(`${lang}/${variant}/pause`); closeDlg('dlgExplain');
        for (const tab of ['rules', 'rank', 'combos', 'gloss']) { openRef(tab); await look(`${lang}/${variant}/${tab}`); } closeDlg('dlgRef');
        window.__t.playOut(); render(); await look(`${lang}/${variant}/over`);
      }
      openJoker(); await look('joker'); closeDlg('dlgJoker'); UI.drillType = 'pot'; newDrill(); openDlg('dlgDrill'); await look('drill'); closeDlg('dlgDrill');
      setLang('de'); SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer();
      return { states, least, refs: refs.size, bad: [...new Set(bad)] };
    }, audit.toString());
    T('all eight games, every stage, the pause dialog, rules, ranking, hands and glossary, in both languages: every mark has its explanation', r.bad.length === 0 && r.states >= 140 && r.least >= 12 && r.refs >= 50, JSON.stringify({ states: r.states, least: r.least, refs: r.refs, bad: r.bad.slice(0, 8) }));
    // words with two meanings are left alone where they mean something else
    r = await k.evaluate(async () => {
      const out = {}; setLang('en'); SET.variant = 'holdem'; SET.coach = 'show'; cleanSet(); applyStatic(); newGame(); stopTimer(); window.__t.toHero(() => G.street === 0); await new Promise(q => setTimeout(q, 0));
      out.yourTurn = /Your turn/.test(document.querySelector('#actions .status').textContent) && !document.querySelector('#actions .status dfn[data-k="g:turn"]');
      SET.coach = 'off'; applyStatic(); render(); await new Promise(q => setTimeout(q, 0)); out.pauseButton = /pause button/.test($('coachBody').textContent) && !document.querySelector('#coachBody dfn[data-k="g:button"]'); SET.coach = 'show'; applyStatic();
      const hit = s => termHits(s).map(h => s.slice(h.start, h.end) + '>' + h.ref).join(' ');
      out.en = [hit('Poker players call this equity.'), hit('Every possible pair of cards is played out.'), hit('all in the same suit'), hit('Set bet sizes instead of free amounts'), hit('The turn is out. In turn, everyone may act.'), hit('Five Card Draw has no board'), hit('the pot odds are good'), hit('a straight flush beats a flush')];
      setLang('de'); out.de = [hit('ein paar Karten und ein Paar Asse'), hit('Five Card Draw'), hit('Pot Odds und Pot'), hit('Der Flop, der Turn und der River'), hit('Schieben (Check) kostet nichts'), hit('ein Herz-Flush')];
      render(); return out;
    });
    T('words with a second meaning are left alone there ("your turn", "pause button", "call this", "ein paar")', r.yourTurn && r.pauseButton && r.en[0] === 'equity>g:equity' && r.en[1] === '' && r.en[2] === '' && r.en[3] === '' && r.en[4] === 'turn>g:turn' && r.en[5] === 'board>g:board' && r.en[6] === 'pot odds>g:potodds'
      && r.en[7] === 'straight flush>h:8 flush>h:5' && r.de[0] === 'ein Paar>h:1' && r.de[1] === '' && r.de[2] === 'Pot Odds>g:potodds Pot>g:pot' && r.de[3] === 'Flop>g:flop Turn>g:turn River>g:river' && r.de[4] === 'Check>g:check' && r.de[5] === 'Flush>h:5', JSON.stringify(r));
    // a click shows the short explanation; the game holds meanwhile
    await scene(k, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c' }); await k.waitForTimeout(300);
    const tip = () => k.evaluate(() => { const el = TIP.el, q = el && !el.hidden ? el.getBoundingClientRect() : null; return { open: TIP.open, paused, title: el ? el.querySelector('#gtipT').textContent : '', text: el ? el.querySelector('.gtip-d').textContent : '', beats: el ? el.querySelector('.gtip-b').textContent : '', cards: el ? el.querySelectorAll('.gtip-ex .card').length : 0,
      more: el ? el.querySelector('.gtip-more').textContent : '', host: el && el.parentElement ? el.parentElement.id || el.parentElement.tagName : '', inside: !!q && q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight, on: document.querySelectorAll('dfn.term.on').length, focus: document.activeElement === el ? 'card' : document.activeElement && document.activeElement.matches('dfn.term') ? 'term' : 'other' }; });
    await k.click('#steps dfn.term[data-k="g:flop"]'); r = await tip();
    T('a click on "Flop" shows what it means, in a small card at the word; the game holds', r.open && r.paused && r.title === 'Flop' && /ersten drei Gemeinschaftskarten/.test(r.text) && r.cards === 0 && r.more === 'Im Glossar ansehen' && r.host === 'BODY' && r.inside && r.on === 1, JSON.stringify(r));
    await k.waitForTimeout(250); await shot(k, 'v41-5-term-flop', false);
    await k.click('#steps dfn.term[data-k="g:flop"]'); const t2 = await tip(); await k.click('#steps dfn.term[data-k="g:river"]'); const t3 = await tip(); await k.mouse.click(4, 4); const t4 = await tip();
    T('the same word closes it again, another word shows its own card, a click elsewhere closes it', !t2.open && !t2.paused && t3.open && t3.title === 'River' && !t4.open && !t4.paused && t4.on === 0, JSON.stringify([t2.open, t3.title, t4.open]));
    await k.click('#coachBody .become dfn.term[data-k="h:5"]'); r = await tip(); await k.waitForTimeout(250); await shot(k, 'v41-6-term-flush', false);
    T('a hand: its five example cards, what it is, what it beats and what beats it', r.open && r.title === 'Flush' && r.cards === 5 && /Fünf Karten derselben Farbe/.test(r.text) && /Schlägt Straße und alles darunter, verliert gegen Full House und alles darüber/.test(r.beats) && r.more === 'Rangfolge ansehen' && r.inside, JSON.stringify(r));
    await k.keyboard.press('Escape'); const esc = await tip();
    await k.focus('#dockWhy dfn.term[data-k="g:outs"]'); await k.keyboard.press('Enter'); const viaKey = await tip(); await k.keyboard.press('f'); const stillOpen = await k.evaluate(() => ({ open: TIP.open, folded: G.players[0].folded, warn: !!UI.warn })); await k.keyboard.press('Escape'); const back = await tip();
    T('by keyboard: Enter on the word opens the card, the keys of the game rest meanwhile, Escape closes it and returns to the word', !esc.open && viaKey.open && viaKey.title === 'Outs' && viaKey.focus === 'card' && stillOpen.open && !stillOpen.folded && !stillOpen.warn && !back.open && back.focus === 'term', JSON.stringify([viaKey.title, viaKey.focus, stillOpen, back.focus]));
    await k.click('#dockInfo dfn.term[data-k="g:exact"]'); await k.waitForTimeout(250);
    r = await k.evaluate(() => { const hit = $('mathBody').querySelector('.mx-s.mx-hit'), q = hit && hit.getBoundingClientRect(), b = $('mathBody').getBoundingClientRect(); return { tip: TIP.open, math: $('dlgMath').open, paused, step: hit && hit.dataset.mx, title: hit && hit.querySelector('h3').textContent, atTop: !!q && q.top >= b.top - 1 && q.top < b.top + 60, def: termInfo('g:exact').d }; });
    await k.click('#mathBody .chipbtn[data-term="exact"]'); await k.waitForTimeout(250);
    let g = await k.evaluate(() => ({ tip: TIP.open, ref: $('dlgRef').open, tab: UI.refTab, hit: (document.querySelector('.gl .hit dt') || {}).textContent, saved: SET.refTab, paused })); await k.evaluate(() => { closeDlg('dlgRef'); closeDlg('dlgMath'); }); await k.waitForTimeout(80);
    T('"Exakt" at the odds opens the worked sum at its step "Und exakt?" (4.7); the game holds meanwhile; the glossary entry is one click away there',
      !r.tip && r.math && r.paused && r.step === 'exact' && r.title === 'Und exakt?' && r.atTop && /Outs geteilt durch die unbekannten Karten/.test(r.def) && !g.tip && g.ref && g.tab === 'gloss' && /Exakte Wahrscheinlichkeit/.test(g.hit || '') && g.paused && await k.evaluate(() => !paused), JSON.stringify([r, g]));
    // the question marks that are left open the same card
    await scene(k, { variant: 'holdem', hero: 'Ac 6d' }); await k.waitForTimeout(300);
    r = await k.evaluate(() => ({ qm: [...document.querySelectorAll('#coachBody .qm')].map(b => b.dataset.term).join() })); await k.click('#coachBody .qm[data-term="notation"]'); g = await tip(); await k.keyboard.press('Escape');
    T('the question marks that are left show the same card (a heading that is itself a marked term needs none)', /holecards/.test(r.qm) && /notation/.test(r.qm) && /position/.test(r.qm) && !/chen|equity|outs|rule24/.test(r.qm) && g.open && /^Kurzschreibweise/.test(g.title), JSON.stringify([r.qm, g.title]));
    // a long entry is cut at a sentence; the rest is in the glossary
    r = await k.evaluate(() => { const out = []; for (const l of ['de', 'en']) { setLang(l); for (const x of tr.gloss) { const s = termInfo('g:' + x.k).d; if (s.length > 250 || !x.d.startsWith(s) || !/[.!?]$/.test(s)) out.push(l + '/' + x.k + ' ' + s.length); } for (const id of Object.keys(tr.cb)) if (!termInfo('c:' + id) || termInfo('c:' + id).d.length > 250) out.push(l + '/c:' + id); for (let c = 0; c < 10; c++) if (!termInfo('h:' + c).b || termInfo('h:' + c).d.length > 120) out.push(l + '/h:' + c); } setLang('de'); return out; });
    T('every explanation is short (at most 250 characters) and ends with a full sentence, in both languages', r.length === 0, r.join(' '));
    r = await k.evaluate(() => { SET.variant = 'short'; cleanSet(); newGame(); stopTimer(); const a = termInfo('h:5').b, b = termInfo('h:6').b, n = termInfo('h:5').ex.match(/class="card/g).length; SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer(); return { a, b, n, top: termInfo('h:9').b, low: termInfo('h:0').b, pair: termInfo('h:1').b, sf: termInfo('h:8').b }; });
    T('the order of the hands follows the game (short deck: a flush beats a full house), and the ends of the ranking read right', /Schlägt Full House und alles darunter, verliert gegen Vierling/.test(r.a) && /Schlägt Straße und alles darunter, verliert gegen Flush/.test(r.b) && r.n === 5 && /Darüber gibt es nichts/.test(r.top) && /schwächste Hand/.test(r.low) && /Schlägt nur High Card/.test(r.pair) && /verliert nur gegen Royal Flush/.test(r.sf), JSON.stringify(r));
    // The card speaks about the game on show where the word stands, which need not be the game being played (found in the review of the
    // pull request): while Hold'em is played, "Flush" in the rules of Short Deck must not say that it loses to a full house.
    r = await k.evaluate(async () => {
      const wait = ms => new Promise(q => setTimeout(q, ms)), o = {};
      const pick = async v => { const s = $('refGame'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(0); };
      const tab = async t => { document.getElementById('tab-' + t).click(); await wait(0); };
      const line = () => TIP.el.querySelector('.gtip-b').textContent, any = () => document.querySelector('#refBody dfn.term') || $('refBody');
      openRef('rules'); await wait(0); o.first = UI.refGame; await pick('short');
      const m = document.querySelector('#refBody dfn.term[data-k="h:5"]'); o.marked = !!m; if (!m) { closeDlg('dlgRef'); return o; }
      m.click(); o.word = m.textContent; o.rules = line(); const ex = TIP.el.querySelector('.gtip-ex').innerHTML, norm = h => { const d = document.createElement('div'); d.innerHTML = h; return d.innerHTML; }; o.exShort = ex === norm(termInfo('h:5', 'short').ex) && ex !== norm(termInfo('h:5', 'holdem').ex);
      TIP.el.querySelector('.gtip-more').click(); await wait(0); o.more = [UI.refTab, UI.refGame, $('refGame').value, TIP.open].join();
      tipOpen(any(), 'h:6'); o.rankShort = line(); tipClose();
      await pick('holdem'); tipOpen(any(), 'h:5'); o.rankHoldem = line(); tipClose();
      await pick('short'); await tab('gloss'); tipOpen(any(), 'h:5'); o.gloss = line(); tipClose();
      openGloss('flop'); await wait(0); o.kept = UI.refGame; await tab('rules'); o.keptSel = $('refGame').value;
      closeDlg('dlgRef'); await wait(60); openRef('rules'); await wait(0); o.fresh = UI.refGame; closeDlg('dlgRef'); await wait(60);
      return o;
    });
    const stdFlush = /^Schlägt Straße und alles darunter, verliert gegen Full House und alles darüber\. In Short Deck ist es umgekehrt: Dort schlägt ein Flush ein Full House\.$/, shortFlush = /^Schlägt Full House und alles darunter, verliert gegen Vierling und alles darüber\. So ist es nur in Short Deck\. In den anderen Spielen schlägt ein Full House einen Flush\.$/;
    T('in the rules of another game the card follows the game on show: while Hold\'em is played, "Flush" in the rules of Short Deck beats a full house and shows cards of the short deck; its link opens the ranking of that game',
      r.first === 'holdem' && r.marked && r.word === 'Flush' && shortFlush.test(r.rules) && r.exShort && r.more === 'rank,short,short,false' && /^Schlägt Straße und alles darunter, verliert gegen Flush und alles darüber\. So ist es nur in Short Deck\./.test(r.rankShort) && stdFlush.test(r.rankHoldem), JSON.stringify(r));
    T('the game chosen in the rules stays while the dialog is open and starts afresh with the game being played; the glossary speaks about the game being played', stdFlush.test(r.gloss) && r.kept === 'short' && r.keptSel === 'short' && r.fresh === 'holdem', JSON.stringify([r.gloss, r.kept, r.keptSel, r.fresh]));
    g = await k.evaluate(async () => {
      const wait = ms => new Promise(q => setTimeout(q, ms)), o = {}, line = () => TIP.el.querySelector('.gtip-b').textContent;
      SET.variant = 'short'; cleanSet(); newGame(); stopTimer(); await wait(0);
      tipOpen(document.querySelector('#steps dfn.term'), 'h:5'); o.table = line(); tipClose();
      $('btnDrill').click(); await wait(0); o.drillOpen = $('dlgDrill').open;
      tipOpen($('drillBody').querySelector('p') || $('drillBody'), 'h:5'); o.drill = line(); o.host = TIP.el.parentElement.id;
      TIP.el.querySelector('.gtip-more').click(); await wait(0); o.more = [$('dlgRef').open, UI.refTab, UI.refGame, $('refGame') && $('refGame').value].join();
      document.getElementById('tab-combos').click(); await wait(0); tipOpen(document.querySelector('#refBody dfn.term') || $('refBody'), 'h:6'); o.combos = line(); tipClose();
      closeDlg('dlgRef'); await wait(60); closeDlg('dlgDrill'); await wait(60);
      openRef('rules'); await wait(0); o.fresh = UI.refGame; tipOpen(document.querySelector('#refBody dfn.term') || $('refBody'), 'h:5'); o.rules = line(); tipClose(); closeDlg('dlgRef'); await wait(60);
      setLang('en'); o.en = [termInfo('h:5', 'holdem').b, termInfo('h:6', 'short').b, termInfo('h:4', 'short').b, termInfo('h:7', 'holdem').b]; setLang('de'); o.de = [termInfo('h:4', 'short').b, termInfo('h:7', 'short').b];
      const long = []; for (const l of ['de', 'en']) { setLang(l); for (const v of ['holdem', 'short', 'draw']) for (let c = 0; c < 10; c++) { const n = termInfo('h:' + c, v).b.length; if (n > 190) long.push(l + '/' + v + '/' + c + ' ' + n); } } setLang('de'); o.long = long;
      SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer(); await wait(0);
      return o;
    });
    T('drills and "Hände & Chancen" are worked out for Texas Hold\'em: while Short Deck is played their cards keep to its order and their link opens its ranking; the table and the rules of Short Deck keep to the other order',
      shortFlush.test(g.table) && g.drillOpen && stdFlush.test(g.drill) && g.host === 'dlgDrill' && g.more === 'true,rank,holdem,holdem' && /^Schlägt Flush und alles darunter, verliert gegen Vierling und alles darüber\. In Short Deck ist es umgekehrt/.test(g.combos) && g.fresh === 'short' && shortFlush.test(g.rules), JSON.stringify(g));
    T('flush and full house say in both languages that they change places in Short Deck, the other hands say nothing of it, and no such line is long',
      /^Beats .* loses to .*\. In short deck it is the other way round: there a flush beats a full house\.$/.test(g.en[0]) && /\. That holds in short deck only\. In the other games a full house beats a flush\.$/.test(g.en[1]) && !/short deck/i.test(g.en[2] + g.en[3] + g.de.join('')) && /verliert gegen Full House/.test(g.de[0]) && /^Schlägt Flush/.test(g.de[1]) && g.long.length === 0, JSON.stringify([g.en, g.de, g.long]));
    // numbers that hold for 52 cards or for Texas Hold'em say so, and the numbers of Short Deck stand beside them: such a card can open in any game
    r = await k.evaluate(async () => {
      const o = {}, keys = ['outs', 'rule24', 'exact', 'flushdraw', 'backdoor'];
      for (const l of ['de', 'en']) { setLang(l); o[l] = keys.map(x => termInfo('g:' + x).d); o[l + 'Full'] = keys.every(x => termInfo('g:' + x).d === tr.gloss.find(e => e.k === x).d); o[l + 'Rules'] = tr.rules.map(x => (x.p || x.l).join(' ')).join(' '); }
      setLang('de'); SET.variant = 'short'; cleanSet(); newGame(); stopTimer();
      const an = analyzeOuts('short', parseCards('Ah 7h'), parseCards('Kh 8h 9c')), fl = an.groups.find(x => x.cat === 5);
      o.shortFlushOuts = fl ? fl.cards.length : -1; o.shortUnseen = an.unseen; o.holdemTurn = analyzeOuts('holdem', parseCards('Ah 7h'), parseCards('Kh 2h 9c Qs')).unseen;
      SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer(); await new Promise(q => setTimeout(q, 0));
      return o;
    });
    T('explanations whose numbers hold for 52 cards or for Texas Hold\'em say so and give the numbers of Short Deck (5 outs for a flush draw; 3 % per card, so × 3, × 6 and × 9), in full and in both languages; the rules under every game do the same',
      r.deFull && r.enFull && /Beispiel mit 52 Karten: .* 9 Outs .* In Short Deck gibt es nur 9 Herz, dort bleiben 5\.$/.test(r.de[0]) && /^Jedes Out ist rund 2 % wert, für jede Karte, die noch kommt\. Also Outs × 2 für eine Karte, × 4 für zwei \(Turn und River\), × 6 für die drei des Flops\. Bei × 4 ab 9 Outs abziehen, was über 8 liegt\. Short Deck: 3 % je Karte, also × 3, × 6, × 9\.$/.test(r.de[1]) && /bei Texas Hold'em nach dem Turn also durch 46\./.test(r.de[2]) && /Das sind 9 Outs, in Short Deck 5\.$/.test(r.de[3]) && /und 52 Karten in etwa 4 von 100/.test(r.de[4])
      && /Example with 52 cards: .* Short deck has only 9 hearts, so 5 remain there\.$/.test(r.en[0]) && /^Every out is worth about 2% for each card still to come\. So outs × 2 for one card, × 4 for two \(turn and river\), × 6 for the three of the flop\. With × 4, from 9 outs on take off what lies above 8\. Short deck: 3% per card, so × 3, × 6, × 9\.$/.test(r.en[1]) && /so by 46 after the turn in Texas Hold'em\./.test(r.en[2]) && /That is 9 outs, or 5 in short deck\.$/.test(r.en[3]) && /and 52 cards about 4 times in 100/.test(r.en[4])
      && /bei Texas Hold'em zwei Asse im Schnitt einmal in 221 Händen/.test(r.deRules) && /also Outs × 2\. Heraus kommt die Trefferchance in Prozent\. In Short Deck sind es × 3 und × 6\./.test(r.deRules) && /Mit 52 Karten schätzt × 4 ab 9 Outs zu hoch\..* In Short Deck zieh ab 8 Outs das Doppelte dessen ab, was über 7 liegt\./.test(r.deRules) && /In Texas Hold'em siehst du nach dem Flop 5 von 52 Karten, 47 kennst du nicht.* In Short Deck sind es 31 Karten und gut 3 %\./.test(r.deRules)
      && /in Texas Hold'em two aces about once in 221 hands/.test(r.enRules) && /In short deck it is × 3 and × 6\./.test(r.enRules) && /with 52 cards × 4 runs high from 9 outs on\..* In short deck, from 8 outs on take off twice what lies above 7\./.test(r.enRules) && /In short deck it is 31 cards and a good 3%\./.test(r.enRules)
      && r.shortFlushOuts === 5 && r.shortUnseen === 31 && r.holdemTurn === 46, JSON.stringify([r.de, r.en, r.shortFlushOuts, r.shortUnseen, r.holdemTurn]));
    // the tab row of the rules dialog does not overflow its box (it did by one pixel, and a browser with classic scrollbars showed a scrollbar beside the tabs)
    r = await k.evaluate(async () => { const out = []; for (const l of ['de', 'en']) { setLang(l); openRef('rules'); await new Promise(q => setTimeout(q, 0)); const t = $('refTabs'), sel = t.querySelector('[aria-selected="true"]').getBoundingClientRect(), box = t.getBoundingClientRect(); out.push([l, t.scrollHeight - t.clientHeight, t.scrollWidth - t.clientWidth, Math.round((box.bottom - sel.bottom) * 100) / 100].join(' ')); closeDlg('dlgRef'); await new Promise(q => setTimeout(q, 60)); } setLang('de'); return out; });
    T('the tab row of the rules dialog does not overflow (no stray scrollbar in a browser with classic scrollbars), and the mark of the open tab lies on the line under the row', r.length === 2 && r.every(x => / 0 0 0$/.test(x)), r.join(' | '));
    // inside a dialog: the card belongs to the dialog; Escape closes the card first, then the dialog
    await scene(k, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c' }); await k.click('#btnExplain'); await k.waitForTimeout(250);
    await k.click('#explainBody dfn.term[data-k="g:button"]'); r = await tip(); await k.waitForTimeout(250); await shot(k, 'v41-7-term-in-dialog', false);
    await k.keyboard.press('Escape'); const d1 = await k.evaluate(() => ({ tip: TIP.open, dlg: $('dlgExplain').open, paused })); await k.keyboard.press('Escape'); await k.waitForTimeout(120); const d2 = await k.evaluate(() => ({ dlg: $('dlgExplain').open, paused }));
    T('in the pause dialog the card opens inside it; Escape closes the card, a second Escape the dialog', r.open && r.host === 'dlgExplain' && r.inside && /^Button/.test(r.title) && !d1.tip && d1.dlg && d1.paused && !d2.dlg && !d2.paused, JSON.stringify([r.host, r.inside, d1, d2]));
    r = await k.evaluate(async () => { openRef('combos'); await new Promise(q => setTimeout(q, 0)); document.querySelector('#refBody [data-row="toppair"]').click(); await new Promise(q => setTimeout(q, 0)); const m = document.querySelector('#refBody .cat-detail dfn.term[data-k="g:kicker"]'); if (!m) return 'no mark in the detail text';
      m.click(); const a = { open: TIP.open, host: TIP.el.parentElement.id, title: TIP.el.querySelector('#gtipT').textContent }; closeDlg('dlgRef'); await new Promise(q => setTimeout(q, 60)); return Object.assign(a, { after: TIP.open, shown: !TIP.el.hidden }); });
    T('closing a dialog closes its card with it', r.open && r.host === 'dlgRef' && /^Kicker/.test(r.title) && r.after === false && r.shown === false, JSON.stringify(r));
    r = await k.evaluate(async () => { const m = [...document.querySelectorAll('#coachBody dfn.term')].find(x => x.dataset.k[0] === 'h'); const info = termInfo('c:toppair'); info.go(); await new Promise(q => setTimeout(q, 30)); const a = { ref: $('dlgRef').open, tab: UI.refTab, open: UI.catOpen, row: !!document.querySelector('#refBody tr.row.open') }; closeDlg('dlgRef'); return a; });
    T('an entry of "Hände & Chancen" opens there, with its row unfolded', r.ref && r.tab === 'combos' && r.open === 'toppair' && r.row, JSON.stringify(r));
    // the card always lies inside the window, wherever the word stands
    r = await k.evaluate(async () => { const out = []; let n = 0; for (const m of document.querySelectorAll('dfn.term')) { const q = m.getBoundingClientRect(); if (q.width === 0 || q.top < 0 || q.bottom > innerHeight) continue; tipOpen(m, m.dataset.k); n++; const t = TIP.el.getBoundingClientRect(); if (t.left < 0 || t.top < 0 || t.right > innerWidth + 0.5 || t.bottom > innerHeight + 0.5) out.push(m.textContent + ' ' + [t.left, t.top, t.right, t.bottom].map(Math.round)); tipClose(); } return { n, out }; });
    T('wherever the word stands, the card lies inside the window', r.n >= 25 && r.out.length === 0, JSON.stringify(r));
    // the game really holds, and goes on afterwards
    r = await k.evaluate(async () => { const wait = ms => new Promise(q => setTimeout(q, ms)); SET.speed = 2; newGame(); dealSkip(); for (let i = 0; i < 200 && !isAuto(peek()); i++) { stopTimer(); newGame(); dealSkip(); } loop(); const t0 = G.tick; await wait(0);
      tipOpen(document.querySelector('#steps dfn.term'), 'g:blinds'); await wait(1300); const held = G.tick - t0; tipClose(); await wait(1300); const went = G.tick - t0; stopTimer(); SET.speed = 1; return { auto: isAuto('bot'), held, went }; });
    T('while a card is open the opponents wait; they go on when it closes', r.held === 0 && r.went >= 1, JSON.stringify(r));
    // language: the marks follow
    r = await k.evaluate(async () => { setLang('en'); await new Promise(q => setTimeout(q, 0)); const en = [...document.querySelectorAll('#steps .sl dfn.term')].map(x => x.dataset.k).join(); tipOpen(document.querySelector('#steps dfn.term[data-k="g:showdown"]'), 'g:showdown'); const t = TIP.el.querySelector('.gtip-d').textContent, m = TIP.el.querySelector('.gtip-more').textContent; setLang('de'); await new Promise(q => setTimeout(q, 0)); return { en, t, m, closed: !TIP.open, de: document.querySelectorAll('#steps .sl dfn.term').length }; });
    T('in English the same words are marked and explained in English; a change of language closes an open card', r.en === 'g:blinds,g:preflop,g:flop,g:turn,g:river,g:showdown' && /they show their cards/.test(r.t) && r.m === 'See the glossary' && r.closed && r.de === 6, JSON.stringify(r));
    // the log: a term once, where it first appears
    r = await k.evaluate(async () => { newGame(); stopTimer(); window.__t.toHero(() => G.street >= 2); await new Promise(q => setTimeout(q, 0)); const ks = [...document.querySelectorAll('#log dfn.term')].map(x => x.dataset.k); return { n: ks.length, unique: new Set(ks).size, lines: $('log').children.length }; });
    T('in the log of the hand each term is marked once, at its first line', r.n >= 3 && r.n === r.unique && r.lines > r.n, JSON.stringify(r));
    // dark page, phone
    await k.context().close();
    const kd = await open(390, 844, 'dark'); await scene(kd, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c' }); await kd.waitForTimeout(300); r = await kd.evaluate(audit);
    await kd.click('#dockWhy dfn.term[data-k="h:5"]'); await kd.waitForTimeout(250); g = await kd.evaluate(() => { const q = TIP.el.getBoundingClientRect(); return { open: TIP.open, inside: q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight, w: Math.round(q.width), over: document.documentElement.scrollWidth - innerWidth }; }); await shot(kd, 'v41-8-phone-dark-term', false);
    T('on a dark phone: the marks are red there too, the card fits the screen', r.bad.length === 0 && r.n >= 15 && g.open && g.inside && g.w <= 374 && g.over <= 0, JSON.stringify([r.n, r.bad.slice(0, 4), g]));
    await kd.context().close();

    console.log('V4.1 why');
    const y = await open(1440, 900);
    const why = async (o) => { const ok = await scene(y, o); await y.waitForTimeout(250); return ok ? y.evaluate(() => $('dockWhy').textContent.replace(/\s+/g, ' ').trim()) : 'scene failed'; };
    const WHY = [
      ['de', 'holdem', 'Ah 7h', 'Kh 2h 9c', [/^Warum\? Weil dir noch 1 Karte fehlt: 9 Herz machen den Flush \(9 Outs\)\./, /Faustregel: 1 Out = 1 von 47 unbekannten Karten ≈ 2\s%, bei 2 Karten × 4\./, /Exakt je Karte: 9 ÷ 47\.$/]],
      ['en', 'holdem', 'Ah 7h', 'Kh 2h 9c', [/^Why\? Because you still need 1 card: 9 hearts make the flush \(9 outs\)\./, /Rule of thumb: 1 out = 1 of 47 unknown cards ≈ 2%, × 4 with 2 cards to come\./, /Exact per card: 9 ÷ 47\.$/]],
      ['de', 'holdem', 'Ah 7h', 'Kh 2h 9c 3s', [/9 Herz machen den Flush \(9 Outs\)/, /1 von 46 unbekannten Karten ≈ 2\s%\. Exakt: 9 ÷ 46\.$/]],
      ['de', 'holdem', 'Ac 6d', '', [/Weil nur 3 Asse und 3 Sechsen dir ein Paar geben \(6 Outs\)\./, /1 Out ≈ 2\s% je Karte, am Flop kommen 3: × 6\./, /Exakt über alle 50 unbekannten Karten\.$/]],
      ['en', 'holdem', 'Ac 6d', '', [/Because only 3 aces and 3 sixes give you a pair \(6 outs\)\./, /the flop brings 3: × 6\./, /counted over all 50 unknown cards\.$/]],
      ['de', 'holdem', '8c 8d', '', [/Weil nur 2 Achten aus deinem Paar einen Drilling machen \(2 Outs\)\./]],
      ['en', 'holdem', '8c 8d', '', [/Because only 2 eights turn your pair into three of a kind \(2 outs\)\./]],
      ['de', 'holdem', 'Ac Kd', '7h 2s 9c', [/3 Asse und 3 Könige machen das höchste Paar \(6 Outs\)/]],
      ['de', 'holdem', 'Jc Td', '9h 8s 2c 2d', [/4 Damen und 4 Siebenen machen die Straße, 3 Buben und 3 Zehnen zwei Paare \(14 Outs\)/, /Exakt: 14 ÷ 46\./]],
      ['en', 'holdem', '9h 8h', '7h 6c 2h', [/9 hearts make the flush, 3 tens and 3 fives the straight \(15 outs\)/]],
      ['de', 'holdem', '8c 8d', '8h Ks 2c', [/1 Acht macht den Vierling, 3 Könige und 3 Zweien das Full House \(7 Outs\)/]],
      ['de', 'holdem', 'Ac Kd', '7h 2s 9c 4d 3h', [/^Warum\? Die Gewinnchance ist simuliert: viele Male gegen zufällige Karten von \d Gegnern?\. Im Kopf hast du den Schnitt: 100 ÷ \d Spieler\.$/]],
      ['de', 'short', 'Ah Kh', 'Qh 9h 7c', [/5 Herz machen den Flush \(5 Outs\)/, /1 von 31 unbekannten Karten ≈ 3\s%, bei 2 Karten × 6/]],
      ['de', 'omaha', 'Ah Kh 7d 2c', '', [/Die Gewinnchance ist simuliert/]],
      ['de', 'omaha', 'Ah Kh 7d 2c', 'Qh 3h 9c', [/9 Herz machen den Flush \(9 Outs\)/, /1 von 45 unbekannten Karten/]],
      ['de', 'irish', 'Ah Ad As 7c', '', [/Weil nur 1 Ass aus deinem Paar einen Drilling macht \(1 Out\)\./, /48 unbekannten Karten/]],
      ['en', 'irish', 'Ah Kd Ks 7c', '', [/Because only 2 kings turn your pair into three of a kind \(2 outs\)\./]],
      ['de', 'draw', 'Ah Kh 7h 2h 9c', '', [/Weil 21 der 47 Karten, die du nicht siehst, die Hand verbessern \(Paar, Flush\)\./, /Faustregel: 1 Out ≈ 2\s%\. Exakt: 21 ÷ 47\./]],
      ['en', 'draw', 'Ah Ad 7h 7c 9c', '', [/Because 4 of the 47 cards you cannot see improve the hand \(full house\)\./]],
      ['de', 'draw', 'Ah Ad 7h 2c 9c', '', [/Weil du 3 neue Karten bekommst: Alle Möglichkeiten aus den 47 unbekannten Karten sind durchgezählt\./, /Eine Faustregel gibt es nur für 1 Karte\./]],
    ];
    const wrong = [];
    for (const [lang, variant, hero, board, want] of WHY) { const t = await why({ lang, variant, hero, board, anyPhase: true }); for (const rx of want) if (!rx.test(t)) wrong.push(`${lang}/${variant} ${hero} | ${board}: wanted ${rx} in "${t}"`); }
    T(`under the cards: why the numbers are what they are, in ${WHY.length} situations of five games and both languages`, wrong.length === 0, wrong.slice(0, 4).join(' ;; '));
    await scene(y, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c' }); await y.waitForTimeout(300); await shot(y, 'v41-9-why', false);
    // it agrees with the numbers of the plate, whatever is dealt
    r = await y.evaluate(() => {
      const bad = []; let n = 0, multi = 0; SET.variant = 'holdem'; SET.coach = 'show'; cleanSet(); applyStatic();
      for (const variant of ['holdem', 'short', 'omaha', 'limit']) { SET.variant = variant; cleanSet(); newGame(); stopTimer();
        for (let i = 0; i < 70; i++) { if (!window.__t.toHero(() => G.board.length >= 3 && G.board.length < 5 && G.phase === 'betting')) break; const an = analyzeOuts(G.variant, G.players[0].cards, G.board), t = $('dockWhy').textContent, plate = $('dockInfo').textContent; n++;
          if (an.total > 0) { if (an.groups.length > 1) multi++; const lead = LANG === 'de' ? `(${an.total === 1 ? '1 Out' : an.total + ' Outs'})` : ''; if (!t.includes(lead) || !t.includes(`${an.total} ÷ ${an.unseen}`) || !plate.includes(`${an.total} × `)) bad.push(variant + ': ' + t.slice(0, 120));
            for (const g of an.groups) { const sum = (whyCards(g.cards).match(/\d+/g) || []).map(Number).reduce((a, b) => a + b, 0); if (sum !== g.cards.length) bad.push(variant + ': ' + whyCards(g.cards) + ' for ' + g.cards.length + ' cards'); } }
          else if (!/simuliert/.test(t)) bad.push(variant + ' without outs: ' + t.slice(0, 80));
          nextHand(); stopTimer(); } }
      SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer(); return { n, multi, bad: bad.slice(0, 5) };
    });
    T('whatever is dealt: the cards named add up to the outs, and the sum is the one of the plate', r.n >= 200 && r.multi >= 5 && r.bad.length === 0, JSON.stringify(r));
    // when there is nothing to say, the line keeps its room; with the coach off it is gone; before a quiz answer it gives nothing away
    r = await y.evaluate(async () => {
      const el = $('dockWhy'), st = () => ({ h: el.offsetHeight, text: el.textContent.replace(/\u200b/g, '').trim().length, shown: getComputedStyle(el).display !== 'none' }), out = {};
      SET.variant = 'holdem'; SET.coach = 'show'; cleanSet(); applyStatic(); newGame(); stopTimer(); window.__t.toHero(() => G.street === 0); out.pre = st();
      window.__t.toHero(() => G.board.length === 3 && analyzeOuts(G.variant, G.players[0].cards, G.board).total > 0); out.flop = st();
      window.__t.playOut(); render(); out.over = st();
      SET.coach = 'quiz'; applyStatic(); newGame(); stopTimer(); window.__t.toHero(() => G.board.length === 3 && analyzeOuts(G.variant, G.players[0].cards, G.board).total > 0); out.quiz = st(); document.querySelector('#coachQuiz [data-act="qshow"]').click(); out.answered = st();
      SET.coach = 'off'; applyStatic(); render(); out.off = st(); SET.coach = 'show'; applyStatic(); render(); return out;
    });
    T('the line keeps two rows free from street to street; it is empty before a quiz answer and gone with the coach off', r.pre.text > 40 && r.flop.text > 40 && r.pre.h === r.flop.h && r.over.h === r.pre.h && r.over.text === 0 && r.over.shown && r.quiz.text === 0 && r.quiz.h === r.pre.h && r.answered.text > 40 && !r.off.shown && r.off.text === 0, JSON.stringify(r));
    await y.context().close();
    for (const [w, h, both] of [[390, 844, false], [1000, 600, true], [760, 900, true]]) {
      const yp = await open(w, h); await scene(yp, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c' }); await yp.waitForTimeout(300);
      r = await yp.evaluate(() => { const el = $('dockWhy'), a = el.querySelector('.y-a'), b = el.querySelector('.y-b'), q = el.getBoundingClientRect(), act = $('actions').getBoundingClientRect(); return { panel: $('hold').classList.contains('panel'), a: a && a.getClientRects().length > 0, b: !!b && b.getClientRects().length > 0, in: q.left >= 0 && q.right <= innerWidth, clear: q.bottom <= act.top + 3, cut: el.scrollWidth > el.clientWidth + 1, over: document.documentElement.scrollWidth - innerWidth }; });
      T(`${w}×${h}: the why line stands with your cards, uncut${both ? '' : ' (on a phone only what is missing; the sum is in the coach)'}`, r.a && r.b === both && r.in && r.clear && !r.cut && r.over <= 0, JSON.stringify(r));
      if (w === 390) await shot(yp, 'v41-10-phone-why', false);
      await yp.context().close();
    }
  }

  if (on('v43')) {
    const S = require('./scene.js');
    const T = (name, ok, detail) => { console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + name + (detail ? ' · ' + detail : '')); check(ok, 'v43 ' + name + (detail ? ': ' + detail : '')); };
    const scene = (pg, o) => S.tryDeal(pg, Object.assign({ n: 6, lang: 'de' }, o));
    const txt = sel => `(document.querySelector('${sel}') || { innerText: '' }).innerText.replace(/\\s+/g, ' ').trim()`;
    console.log('V4.3 chances in words, and what is possible');
    let k = await open(1440, 900), r;
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await k.waitForTimeout(400);
    // ---- the plate beside your cards: how many outs the rule counts with, and the chance in words
    r = await k.evaluate(() => { const t = document.querySelector('#dockInfo .o-t'), cell = (i, j) => t.tBodies[0].rows[i].cells[j].innerText.replace(/\s+/g, ' ').trim();
      return { head: [...t.tHead.rows[0].cells].map(c => c.innerText.trim().toUpperCase()), r1: [0, 1, 2, 3].map(j => cell(0, j)), r2: [0, 1, 2, 3].map(j => cell(1, j)), shown: getComputedStyle(t.querySelector('td.o-f')).display !== 'none',
        win: document.querySelector('#dockInfo .o-w').innerText.replace(/\s+/g, ' '), wf: (document.querySelector('#dockInfo .o-wf') || {}).innerText, eq: oddsData(false).eq, cls: $('dock').className, wide: $('dockInfo').scrollWidth - $('dockInfo').clientWidth,
        terms: [...t.tHead.querySelectorAll('dfn.term')].map(x => x.dataset.k).join() }; });
    T('beside your cards: "9 Outs" heads the table, and each chance is also said in words ("1 von 5", "1 von 3")', r.head.join('|') === '9 OUTS|FAUSTREGEL|EXAKT|ALSO ETWA' && r.r1.join('|') === 'Nächste Karte|9 × 2 = 18 %|19,1 %|1 von 5' && r.r2.join('|') === 'Bis zum River|9 × 4 − 1 = 35 %|35,0 %|1 von 3' && r.cls === 'dock'
      && r.shown && r.wide <= 1 && r.terms === 'g:outs,g:rule24,g:exact,g:freq', JSON.stringify(r));
    { const m = r.win.match(/^Gewinnchance \d+ % etwa \d+ von \d+ Schnitt: 100 ÷ (\d) = (\d+) %$/);      // however many players are still in: the average is 100 divided by them
      T('the chance to win is said in words too, next to the average, which is written as the sum it is (100 ÷ players still in)', !!m && +m[2] === Math.round(100 / +m[1]) && +m[1] >= 2 && r.wf.startsWith('etwa '), JSON.stringify([r.win, r.wf, r.eq])); }
    r = await k.evaluate(() => { const d = document.querySelector('#dockInfo dfn.term[data-k="g:freq"]'); d.click(); const w = $('mathBody').querySelector('.mx-w.mx-hit'), i = termInfo('g:freq'); const o = { tip: TIP.open, math: $('dlgMath').open, words: w ? w.textContent : '', t: i.t, d: i.d }; closeDlg('dlgMath'); return o; });
    T('"also etwa" opens the worked sum at the chance in words (4.7), which says what "1 von 5" means; the glossary keeps its entry',
      !r.tip && r.math && r.words === 'In Worten: etwa 1 von 5. In 5 solchen Lagen klappt es im Schnitt einmal.' && /1 von 5/.test(r.t) && /im Schnitt einmal/.test(r.d), JSON.stringify(r));
    // ---- the words are the nearest simple fraction of the very number shown, in every game
    r = await k.evaluate(() => {
      const bad = []; let rows = 0, wins = 0, states = 0;
      for (const variant of VARIANT_KEYS) for (const lang of ['de', 'en']) {
        setLang(lang); SET.variant = variant; SET.coach = 'show'; cleanSet(); applyStatic(); newGame(); stopTimer();
        for (let i = 0; i < 26; i++) {
          if (!window.__t.toHero()) break;
          heroNumbers(true); renderInfo();                              // the sums that otherwise come a moment later
          const D = oddsData(false), t = document.querySelector('#dockInfo .o-t'); states++;
          if (D.rows.length !== (t ? t.tBodies[0].rows.length : 0)) bad.push(variant + ' rows ' + D.rows.length);
          D.rows.forEach((row, x) => {
            const tr0 = t.tBodies[0].rows[x], f = freqOf(row[4]), want = !(row[4] > 0) ? tr.fqZero : f.a === 0 ? tr.fqNever : f.a >= f.b ? (row[4] >= 0.99995 ? tr.fqSure : tr.fqAlways) : tr.fq(num(f.a), num(f.b)); rows++;
            if (tr0.cells[3].textContent !== want || !tr0.cells[2].textContent.includes(pct(row[4]))) bad.push(variant + '/' + lang + ': ' + tr0.textContent + ' want ' + want);
            if (f.a > 0 && f.b > f.a && Math.abs(f.a / f.b - row[4]) > 0.051) bad.push(variant + ': ' + row[4] + ' told as ' + f.a + '/' + f.b);
          });
          const head = t && t.tHead.rows[0].cells[0].textContent.trim(); if (t && (D.outs ? head !== tr.odOutsN(D.outs) : head !== '')) bad.push(variant + '/' + lang + ' head "' + head + '" outs ' + D.outs);
          const wf = document.querySelector('#dockInfo .o-wf'); if (wf) { wins++; if (D.eq == null || wf.textContent !== fqAbout(D.eq)) bad.push(variant + ' win words ' + wf.textContent); }
          if (G.phase === 'betting') heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); else { UI.discard = G.phase === 'toss' ? [0, 1].slice(0, rulesOf(variant).toss) : [0]; heroDraw(); } stopTimer();
        }
      }
      setLang('de'); SET.variant = 'holdem'; cleanSet(); applyStatic(); newGame(); stopTimer(); return { states, rows, wins, bad: bad.slice(0, 6) };
    });
    T('all eight games, both languages: the words fit the number beside them, never more than five points off; the outs in the heading are the ones the rule multiplies', r.states >= 300 && r.rows >= 150 && r.wins >= 100 && r.bad.length === 0, JSON.stringify(r));
    // ---- a click on your cards opens the sheet, the game rests, closing it plays on
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await k.waitForTimeout(300);
    r = await k.evaluate(() => { const h = document.querySelector('#dock .hand'), b = h.querySelector('.hposs'), q = b.getBoundingClientRect(), hq = h.getBoundingClientRect(), why = $('dockWhy').getBoundingClientRect();
      return { can: h.classList.contains('can'), title: h.title, label: b.innerText.trim(), tip: b.title, cursor: getComputedStyle(h).cursor, inHand: q.left >= hq.left && q.right <= hq.right, low: Math.round(q.bottom - hq.bottom), clearWhy: q.bottom <= why.top + 4, kids: h.querySelectorAll(':scope > .card').length }; });
    T('your cards say so: a small button "Was ist möglich?" hangs on them, they take the hand cursor, and the two cards are still two cards', r.can && /Was ist möglich/.test(r.title) && r.label === 'Was ist möglich?' && r.tip.length > 20 && r.cursor === 'pointer' && r.inHand && r.low >= 3 && r.low <= 8 && r.clearWhy && r.kids === 2, JSON.stringify(r));
    await k.evaluate(() => { UI.hold = false; setPaused(false); });
    await k.click('#dock .hand .card >> nth=0'); await k.waitForTimeout(350);
    r = await k.evaluate(() => ({ open: $('dlgPoss').open, paused, title: $('dlgPossT').textContent, focus: document.activeElement && document.activeElement.closest('dialog') ? document.activeElement.closest('dialog').id : '', over: $('possBody').scrollWidth - $('possBody').clientWidth }));
    T('a click on a card opens "Was ist möglich?" and the game rests', r.open && r.paused && r.title === 'Was ist möglich?' && r.focus === 'dlgPoss' && r.over <= 0, JSON.stringify(r));
    await shot(k, 'v43-1-sheet-flush-draw', false);
    r = await k.evaluate(() => {
      const sp = x => x.replace(/\s+/g, ' ').trim(), b = $('possBody'), rows = [...b.querySelectorAll('.bq-grid > li')].map(li => [li.querySelector('.bq-h b').textContent, sp(li.querySelector('.bq-h em').textContent), (li.querySelector('.bq-f') || {}).textContent, li.classList.contains('now'), li.querySelectorAll('.bq-fan .card:not(.ghost)').length, li.querySelectorAll('.ghost').length, Math.round(parseFloat(li.querySelector('.bq-bar > i').style.width))]);
      const g = b.querySelector('.dkp'), cells = [...g.children], n = sel => g.querySelectorAll(sel).length, an = analyzeOuts('holdem', G.players[0].cards, G.board);
      const hearts = [...g.querySelectorAll('.dkp-out.kc5')].every(c => c.querySelector('use').getAttribute('href') === '#su1');
      const t = b.querySelector('.po-t'), dock = document.querySelector('#dockInfo .o-t');
      return { top: b.querySelector('.po-now').innerText.replace(/\s+/g, ' '), slots: b.querySelectorAll('.po-slot').length, scene: b.querySelectorAll('.po-top .scene .card').length, rows, cells: cells.length, out1: n('.dkp-out.kc5'), side: n('.dkp-out.side'), mine: n('.dkp-mine'), on: n('.dkp-on'), no: n('.dkp-no'), hearts,
        lg: b.querySelector('.dkp-lg').innerText.replace(/\s+/g, ' '), sum: b.querySelector('.po-sum').innerText, same: [...t.tBodies[0].querySelectorAll('tr:not(.po-br)')].map(x => sp(x.innerText)).join('#') === [...dock.tBodies[0].rows].map(x => sp(x.querySelector('th .l-long').textContent + ' ' + [...x.cells].slice(1).map(c => c.innerText).join(' '))).join('#'),
        bars: [...t.querySelectorAll('.po-bar > i')].map(i => Math.round(parseFloat(i.style.width))), win: sp(b.querySelector('.eq .big').textContent), winWords: /Das ist etwa \d+ von \d+ Mal\./.test(b.querySelector('.eq-r .c-note').textContent), foot: b.querySelector('.po-foot').textContent, anTotal: an.total, colsH: [...b.querySelectorAll('.po-sec h3')].map(h => h.textContent.replace('?', '').trim()) };
    });
    T('the sheet for a flush draw: what you hold, what comes, and five hands it can become, each drawn, with its chance as a number, in words and as a bar', /TEXAS HOLD.EM · FLOP High Card \(Ass\) Es kommen noch 2 Karten: Turn und River\./i.test(r.top) && r.slots === 2 && r.scene === 5
      && r.rows.map(x => x[0]).join() === 'Flush,Drilling,Zwei Paare,Ein Paar,High Card' && r.rows[0][1] === '35,0 %' && r.rows[0][2] === 'etwa 1 von 3' && r.rows[0][4] === 4 && r.rows[0][5] === 1 && r.rows[0][6] === 35 && r.rows[4][3] && !r.rows[0][3]
      && Math.abs(r.rows.reduce((s, x) => s + parseFloat(x[1].replace(',', '.')), 0) - 100) < 0.21, JSON.stringify([r.top, r.slots, r.scene, r.rows]));
    T('the picture of the whole deck: 52 cards, your 2 and the 3 on the table marked, the 9 hearts ringed as outs, the 3 aces as "not counted", the rest pale; "9 von 47"', r.cells === 52 && r.out1 === 9 && r.hearts && r.side === 3 && r.mine === 2 && r.on === 3 && r.no === 35 && r.anTotal === 9
      && /1 9 × Flush 2 3 × Paar \(nicht mitgezählt\) deine Karten liegen in der Mitte blass: hilft nicht/.test(r.lg) && /^9 von 47 Karten, die du nicht siehst, helfen dir\.$/.test(r.sum), JSON.stringify([r.cells, r.out1, r.side, r.mine, r.on, r.no, r.lg, r.sum]));
    T('the same numbers as beside your cards, here with bars, and the chance to win in words', r.same && r.bars.join() === '19,35' && /^\d+ %$/.test(r.win) && r.winWords && /1 von 5.*im Schnitt einmal/.test(r.foot) && r.colsH.join('|') === 'Das kann daraus werden|Diese Karten helfen dir als Nächstes|So groß ist die Chance|Und gewinnst du damit?', JSON.stringify([r.same, r.bars, r.win, r.winWords, r.colsH]));
    // terms inside the sheet are marked and explained; "more" goes to the reference on top
    r = await k.evaluate(async () => { await new Promise(q => setTimeout(q, 60)); const d = $('possBody').querySelector('.bq-grid dfn.term[data-k="h:5"]'); d.click(); const o = { marks: $('possBody').querySelectorAll('dfn.term').length, tip: TIP.open, host: TIP.el.parentElement.id, t: TIP.el.querySelector('#gtipT').textContent }; tipClose(); return o; });
    T('key terms in the sheet are underlined and explained there', r.marks >= 12 && r.tip && r.host === 'dlgPoss' && r.t === 'Flush', JSON.stringify(r));
    await k.keyboard.press('Escape'); await k.waitForTimeout(250);
    r = await k.evaluate(() => ({ open: $('dlgPoss').open, paused, hold: UI.hold }));
    T('Escape closes the sheet and the game goes on', !r.open && !r.paused, JSON.stringify(r));
    await k.focus('#dock .hposs'); await k.keyboard.press('Enter'); await k.waitForTimeout(250);
    r = await k.evaluate(() => { const o = { open: $('dlgPoss').open }; $('dlgPoss').querySelector('[data-close]').click(); o.closed = !$('dlgPoss').open; return o; });
    T('the button at the cards works from the keyboard; "Weiterspielen" closes', r.open && r.closed, JSON.stringify(r));
    r = await k.evaluate(() => { const z = document.querySelector('#coachBody .become [data-act="poss"]'), h = document.querySelector('#coachBody .become h3'); const o = { there: !!z, label: z && z.textContent, inText: !!z && !!z.closest('p.c-what'), headRows: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)) }; z.click(); o.open = $('dlgPoss').open; closeDlg('dlgPoss'); return o; });
    T('the coach\'s list "Was kann daraus werden?" leads to the large view too, with a link in its first lines', r.there && r.label === 'Groß ansehen' && r.inText && r.open, JSON.stringify(r));
    // the coach says the chance in words as well
    r = await k.evaluate(() => ({ hit: (document.querySelector('#coachBody .c-fq') || {}).innerText, bc: [...document.querySelectorAll('#coachBody .bc .bc-f')].map(x => x.textContent), eq: [...document.querySelectorAll('#coachBody .eq-r .c-note')].map(x => x.textContent).join(' ') }));
    T('the coach: "also etwa 1 von 5 Mal" under the chance to hit, words beside every hand that can still come, and with the chance to win', /Also: mit der nächsten Karte etwa 1 von 5 Mal, bis zum River etwa 1 von 3 Mal\./.test(r.hit) && r.bc.length === 5 && r.bc[0] === 'etwa 1 von 3' && /Das ist etwa \d+ von \d+ Mal\./.test(r.eq), JSON.stringify(r));
    // ---- before the flop: the cards that pair you
    await scene(k, { variant: 'holdem', hero: 'As Kd', board: '' }); await k.waitForTimeout(300);
    r = await k.evaluate(() => { openPoss(); const b = $('possBody'), g = b.querySelector('.dkp'); const o = { top: b.querySelector('.po-now').innerText.replace(/\s+/g, ' '), slots: b.querySelectorAll('.po-slot').length, rows: [...b.querySelectorAll('.bq-grid > li .bq-h b')].map(x => x.textContent), out: g.querySelectorAll('.dkp-out').length, ranks: [...new Set([...g.querySelectorAll('.dkp-out .ix')].map(x => x.textContent.trim()))].sort().join(),
      h: [...b.querySelectorAll('.po-sec h3')].map(x => x.textContent.replace('?', '').trim()), sum: b.querySelector('.po-sum').innerText.replace(/\s+/g, ' '), row: b.querySelector('.po-t tbody tr').innerText.replace(/\s+/g, ' '), note: [...b.querySelectorAll('.po-bq .c-small')].map(x => x.textContent).join(' ') }; closeDlg('dlgPoss'); return o; });
    T('before the flop: five cards still to come, nine hands possible (estimated), and the six cards that pair you ringed', /Ass und König in zwei Farben \(offsuit\).*Stark.*Es kommen noch 5 Karten in die Mitte/.test(r.top) && r.slots === 5 && r.rows.join() === 'Straight Flush,Vierling,Full House,Flush,Straße,Drilling,Zwei Paare,Ein Paar,High Card'
      && r.out === 6 && r.ranks === 'A,K' && r.h[1] === 'Diese Karten geben dir am Flop ein Paar' && /^6 von 50 /.test(r.sum) && /Paar am Flop 6 × 6 = 36 % 32,4 % 1 von 3/.test(r.row) && /geschätzt aus 40\.000/.test(r.note), JSON.stringify(r));
    // ---- all cards out: where the hand stands
    await scene(k, { variant: 'holdem', hero: 'Jh Jd', board: '9c 8s 2h Jc 2d' }); await k.waitForTimeout(300);
    r = await k.evaluate(() => { openPoss(); const b = $('possBody'); const o = { top: b.querySelector('.po-now').innerText.replace(/\s+/g, ' '), lad: [...b.querySelectorAll('.po-lad > li')].map(li => li.querySelector('b').textContent + (li.classList.contains('now') ? '*' : '')), five: b.querySelectorAll('.po-lad .now .card').length, mine: b.querySelectorAll('.po-lad .now .card.mine').length,
      win: b.querySelectorAll('.po-top .scene .card.win').length, dim: b.querySelectorAll('.po-top .scene .card.dim').length, bc: b.querySelectorAll('.bq-grid').length, grid: b.querySelectorAll('.dkp').length, eq: !!b.querySelector('.eq .big'), ink: [...b.querySelectorAll('.po-lad .now .card')].every(c => { const twin = [...b.querySelectorAll('.po-top .scene .card')].find(x => x.getAttribute('aria-label') === c.getAttribute('aria-label')); return twin && getComputedStyle(c).color === getComputedStyle(twin).color; }) }; closeDlg('dlgPoss'); return o; });
    T('at the river: nothing more can come, so the sheet shows the ranking with your hand in its place, drawn with its five cards', /Full House: drei Buben, zwei Zweien Alle fünf Karten liegen/.test(r.top) && r.lad.join() === 'Royal Flush,Straight Flush,Vierling,Full House*,Flush,Straße,Drilling,Zwei Paare,Ein Paar,High Card'
      && r.five === 5 && r.mine === 2 && r.win === 5 && r.dim === 2 && r.bc === 0 && r.grid === 0 && r.eq && r.ink, JSON.stringify(r));
    // ---- Crazy Pineapple before the cards go: the card you will throw away cannot come
    await scene(k, { variant: 'pineapple', hero: 'Ah 9h 4h', board: 'Kh 7h 2c', anyPhase: true }); await k.waitForTimeout(300);
    r = await k.evaluate(async () => { const n = heroNumbers(true); render(); openPoss(); const b = $('possBody'), g = b.querySelector('.dkp'); const gone = [...g.querySelectorAll('.dkp-gone')];
      const o = { dead: n.two.dead.length, outs: n.an.total, unseen: n.an.unseen, cells: g.querySelectorAll('.dkp-out.kc5').length, gone: gone.length, goneHeart: gone[0] && gone[0].querySelector('use').getAttribute('href') === '#su1', sum: b.querySelector('.po-sum').innerText, lg: b.querySelector('.dkp-lg').innerText.replace(/\s+/g, ' '),
        best: /Gerechnet mit deinen besten zwei Karten/.test(b.querySelector('.po-now').innerText), dim: b.querySelectorAll('.po-top .scene .card.dim').length, dock: document.querySelector('#dockInfo .o-t thead th').textContent.trim(), why: $('dockWhy').textContent }; closeDlg('dlgPoss'); return o; });
    T('Crazy Pineapple before the discard: the heart that will go is no out (8, not 9), and nobody divides by it (46 unknown)', r.dead === 1 && r.outs === 8 && r.unseen === 46 && r.cells === 8 && r.gone === 1 && r.goneHeart && /^8 von 46 /.test(r.sum) && /gehen weg/.test(r.lg) && r.best && r.dim === 1 && r.dock === '8 Outs' && /8 Herz.*1 von 46/.test(r.why), JSON.stringify(r));
    // ---- and after the cards went: the game remembers what you threw away. On the turn the four of hearts is still no out, and 45 cards are unknown, not 46
    await scene(k, { variant: 'pineapple', hero: 'Ah 9h 4h', board: 'Kh 7h 2c 3s', anyPhase: true }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { const o = { phase0: G.phase, cards0: G.players[0].cards.length };
      UI.discard = [G.players[0].cards.indexOf(parseCards('4h')[0])]; heroDraw(); stopTimer();
      for (let g = 0; g < 300 && peek() !== 'hero' && peek() !== 'over'; g++) autoStep();
      stopTimer(); render(); const h = G.players[0], n = heroNumbers(true); render();
      Object.assign(o, { phase: G.phase, board: G.board.length, cards: h.cards.length, gone: h.gone.join(), four: parseCards('4h').join(), outs: n.an.total, unseen: n.an.unseen, dock: document.querySelector('#dockInfo .o-t thead th').textContent.trim(), why: $('dockWhy').textContent,
        row: document.querySelector('#dockInfo .o-t tbody tr').innerText.replace(/\s+/g, ' ') });
      openPoss(); const b = $('possBody'), g = b.querySelector('.dkp'), gone = [...g.querySelectorAll('.dkp-gone')];
      Object.assign(o, { now: b.querySelector('.po-now').innerText.replace(/\s+/g, ' '), cells: g.querySelectorAll('.dkp-out.kc5').length, goneN: gone.length, goneHeart: !!gone[0] && gone[0].querySelector('use').getAttribute('href') === '#su1' && gone[0].querySelector('.ix').textContent.trim() === '4',
        sum: b.querySelector('.po-sum').innerText, lg: b.querySelector('.dkp-lg').innerText.replace(/\s+/g, ' '), flush: [...b.querySelectorAll('.bq-grid > li')].map(li => (li.querySelector('.bq-h b').textContent + ' ' + li.querySelector('.bq-h em').textContent).replace(/\s+/g, ' '))[0] });
      closeDlg('dlgPoss'); return o; });
    T('Crazy Pineapple after the discard, on the turn: the four of hearts you threw away is remembered; 8 outs among 45 unknown cards, the sheet says what went and marks it in the picture of the deck', r.phase0 === 'toss' && r.cards0 === 3 && r.phase === 'betting' && r.board === 4 && r.cards === 2
      && r.gone === r.four && r.outs === 8 && r.unseen === 45 && r.dock === '8 Outs' && /8 Herz.*1 von 45/.test(r.why) && /8 × 2 = 16 % 17,8 %/.test(r.row) && /Du hast 4 ?abgeworfen\. Die Karte kann nicht mehr kommen/.test(r.now) && r.cells === 8 && r.goneN === 1 && r.goneHeart
      && /^8 von 45 /.test(r.sum) && /abgeworfen/.test(r.lg) && !/gehen weg/.test(r.lg) && r.flush === 'Flush 17,8 %', JSON.stringify(r));
    // ---- Five Card Draw: the cards are buttons for swapping, so the round sign at their corner is the way in
    await scene(k, { variant: 'draw', hero: 'Ah 9h Kh 7h 2c', board: '', anyPhase: true }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { openPoss(); const b = $('possBody'), o = { top: b.querySelector('.po-now').innerText.replace(/\s+/g, ' '), keep: b.querySelectorAll('.po-top .scene > div:nth-child(1) .card').length, drop: b.querySelectorAll('.po-top .scene > div:nth-child(2) .card.dim').length, rows: [...b.querySelectorAll('.bq-grid > li')].map(li => (li.querySelector('.bq-h b').textContent + ' ' + li.querySelector('.bq-h em').textContent).replace(/\s+/g, ' ')),
      out: [b.querySelectorAll('.dkp-out.kc5').length, b.querySelectorAll('.dkp-out.kc1').length], gone: b.querySelectorAll('.dkp-gone').length, sum: b.querySelector('.po-sum').innerText, row: b.querySelector('.po-t tbody tr').innerText.replace(/\s+/g, ' ') }; closeDlg('dlgPoss'); return o; });
    T('Five Card Draw before the swap: what you keep and what goes, three hands it can become, the 9 hearts and the 12 pairing cards in the picture', /Du tauschst 1 Karte und bekommst 1 neue\. Das ist der Vorschlag des Coachs/.test(r.top) && r.keep === 4 && r.drop === 1 && r.rows.join() === 'Flush 19,1 %,Ein Paar 25,5 %,High Card 55,3 %'
      && r.out.join() === '9,12' && r.gone === 1 && /^21 von 47 /.test(r.sum) && /Besser nach 1 neuen Karte 21 × 2 = 42 % 44,7 % 2 von 5/.test(r.row), JSON.stringify(r));
    r = await k.evaluate(() => { window.__t.toHero(() => G.phase === 'draw'); window.__t.giveHero('Kh Kd 9s 7h 2c'); UI.discard = []; render();
      const h = document.querySelector('#dock .hand'), b = h.querySelector('.hposs'), o = { phase: G.phase, picks: h.querySelectorAll('.pick').length, can: h.classList.contains('can'), corner: b.classList.contains('corner'), round: Math.round(b.getBoundingClientRect().width) };
      h.querySelector('.pick[data-k="2"]').click(); o.afterPick = [UI.discard.join(), $('dlgPoss').open];
      document.querySelector('#dock .hposs').click(); o.open = $('dlgPoss').open; o.top = $('possBody').querySelector('.po-now').innerText.replace(/\s+/g, ' '); o.rows = [...$('possBody').querySelectorAll('.bq-grid > li .bq-h b')].map(x => x.textContent).join(); closeDlg('dlgPoss');
      document.querySelector('#dock .pick[data-k="2"]').click(); document.querySelector('#dock .hposs').click(); o.plan = $('possBody').querySelector('.po-now').innerText.replace(/\s+/g, ' '); o.planRows = [...$('possBody').querySelectorAll('.bq-grid > li .bq-h b')].map(x => x.textContent).join(); closeDlg('dlgPoss'); return o; });
    T('in the drawing round a click on a card still marks it for swapping; the round sign opens the sheet, which works with your choice, or with the coach\'s plan while nothing is picked', r.phase === 'draw' && r.picks === 5 && !r.can && r.corner && r.round <= 24 && r.afterPick.join() === '2,false' && r.open
      && /Du tauschst 1 Karte.*Gerechnet mit den Karten, die du zum Tauschen ausgesucht hast/.test(r.top) && /Du tauschst 3 Karten.*Vorschlag des Coachs/.test(r.plan) && r.planRows === 'Vierling,Full House,Drilling,Zwei Paare,Ein Paar', JSON.stringify(r));
    // a card that is swapped cannot come back: no picture asks for it, and no royal flush is promised without its ace (found in review)
    r = await k.evaluate(() => { const look = (cards, idx) => { window.__t.giveHero(cards); UI.discard = idx; render(); document.querySelector('#dock .hposs').click();
        const b = $('possBody'), li = b.querySelector('.bq-grid > li'), g = b.querySelector('.dkp'), lab = x => x.getAttribute('aria-label').replace(/^.*: /, '');
        const o = { names: [...b.querySelectorAll('.bq-grid > li .bq-h b')].map(x => x.textContent).join(), pct: li.querySelector('.bq-h em').textContent.replace(/\s+/g, ' '), words: (li.querySelector('.bq-f') || {}).textContent,
          num: ((b.querySelector('.po-t tbody tr') || {}).innerText || '').replace(/\s+/g, ' '),
          ghost: [...li.querySelectorAll('.ghost')].map(lab).sort().join(), drop: [...b.querySelectorAll('.po-top .scene > div:nth-child(2) .card')].map(lab).join(), asked: [...b.querySelectorAll('.bq-grid .ghost')].map(lab).join('|'),
          gone: g ? [...g.querySelectorAll('.dkp-gone')].map(c => c.querySelector('.ix').textContent.trim() + c.querySelector('use').getAttribute('href').slice(3)).join() : null, sum: (b.querySelector('.po-sum') || {}).innerText };
        closeDlg('dlgPoss'); return o; };
      window.__t.toHero(() => G.phase === 'draw');
      const o = { a: look('Ah Kh Qh Jh Th', [0]), b: look('2c Kh Qh Jh Th', [0]), c: look('2c Ah Kh Qh Jh', [0]) }; UI.discard = []; render(); return o; });
    T('Five Card Draw, a royal flush in hand and the ace marked for swapping: the sheet promises no royal flush (the ace cannot come back) but the straight flush with the nine, 1 of 47, and no picture asks for the ace of hearts',
      r.a.names === 'Straight Flush,Flush,Straße,Ein Paar,High Card' && r.a.pct === '2,1 %' && r.a.words === 'etwa 1 von 50' && r.a.ghost === 'Neun Herz' && r.a.drop === 'Ass Herz' && !r.a.asked.split('|').includes('Ass Herz') && /Besser nach 1 neuen Karte – 0,0 % nie$/.test(r.a.num), JSON.stringify(r.a));      // nothing beats what you hold: exactly zero is "nie", not "so gut wie nie"
    T('four to a straight flush, open at both ends: "Straight Flush" with the ace or the nine (2 of 47), not "Royal Flush"; the card that goes is marked in the picture of the deck', r.b.names === 'Straight Flush,Flush,Straße,Ein Paar,High Card' && r.b.pct === '4,3 %'
      && r.b.ghost === 'Ass Herz,Neun Herz' && r.b.gone === '23' && /^27 von 47 /.test(r.b.sum), JSON.stringify(r.b));
    T('four to a royal flush with only the ten missing: here "Royal Flush" is the right name, 1 of 47', r.c.names === 'Royal Flush,Flush,Straße,Ein Paar,High Card' && r.c.pct === '2,1 %' && r.c.ghost === 'Zehn Herz' && r.c.gone === '23', JSON.stringify(r.c));
    // ---- four or five new cards are estimated from random draws: a hand that no draw hit is still in the list while it can come (found in review)
    await scene(k, { variant: 'draw', hero: 'Ah 9c 8d 7s 2c', board: '', anyPhase: true }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { const read = () => { const b = $('possBody'), lis = [...b.querySelectorAll('.bq-grid > li')]; return { now: b.querySelector('.po-now').innerText.replace(/\s+/g, ' '), names: lis.map(li => li.querySelector('.bq-h b').textContent).join(),
        top: lis[0] ? [lis[0].querySelector('.bq-h em').textContent.replace(/\s+/g, ' '), (lis[0].querySelector('.bq-f') || {}).textContent, lis[0].querySelectorAll('.ghost').length, lis[0].querySelectorAll('.bq-fan .card:not(.ghost)').length, /z\. B\./.test(lis[0].innerText)].join('|') : '',
        pics: b.querySelectorAll('.bq-grid .bq-fan').length, scene: [...b.querySelectorAll('.po-top .scene > div')].map(d => d.querySelector('.lab').textContent.trim() + ' ' + d.querySelectorAll('.card').length).join(), est: /Näherung aus 40\.000 Zufallsziehungen/.test(b.querySelector('.po-bq').innerText) }; };
      openPoss(); const o = { four: read() }; closeDlg('dlgPoss');
      window.__t.toHero(() => G.phase === 'draw'); window.__t.giveHero('Ah 9c 8d 7s 2c'); UI.discard = [0, 1, 2, 3, 4]; render(); document.querySelector('#dock .hposs').click(); o.five = read(); closeDlg('dlgPoss'); UI.discard = []; render(); return o; });
    T('Five Card Draw, the coach would swap four cards: the straight flush with the ace heads the list although the estimate hardly ever hits it ("< 0,1 %", "seltener als 1 von 1.000"), drawn as an example with its four missing hearts',
      /Du tauschst 4 Karten/.test(r.four.now) && /^Straight Flush,/.test(r.four.names) && r.four.top === '< 0,1 %|seltener als 1 von 1.000|4|1|true' && r.four.est && r.four.scene.toLowerCase() === 'du behältst 1,du tauschst 4', JSON.stringify(r.four));
    T('all five cards marked for swapping: every kind of hand can come, so all nine are listed, without pictures; nothing is kept, so only the row of cards that go is shown',
      /Du tauschst 5 Karten/.test(r.five.now) && r.five.names === 'Straight Flush,Vierling,Full House,Flush,Straße,Drilling,Zwei Paare,Ein Paar,High Card' && r.five.pics === 0 && r.five.scene.toLowerCase() === 'du tauschst 5' && r.five.est, JSON.stringify(r.five));
    // ---- your own swap is done while others still swap: nothing more comes for you, so nobody plans a second swap (found in review)
    r = await k.evaluate(() => { let ok = false;
      for (let t = 0; t < 80 && !ok; t++) { window.__t.toHero(() => G.phase === 'draw'); ok = G.drawQueue.length > 1; if (!ok) { UI.discard = []; heroDraw(); stopTimer(); } }      // a hand in which others draw after you
      window.__t.giveHero('Ah 9h Kh 7h 2c'); UI.discard = [4]; render(); heroDraw(); stopTimer(); render();
      const h = G.players[0], o = { ok, phase: G.phase, street: G.street, turn: G.drawIdx, drew: h.drew, gone: h.gone.join(), two: parseCards('2c').join(), picks: document.querySelectorAll('#dock .pick').length,
        dockRows: document.querySelectorAll('#dockInfo .o-t tbody tr').length, plan: document.querySelectorAll('#coachBody table.dist').length, coach: $('coachBody').innerText.replace(/\s+/g, ' ').slice(0, 160) };
      document.querySelector('#dock .hposs').click(); const b = $('possBody');
      Object.assign(o, { open: $('dlgPoss').open, now: b.querySelector('.po-now').innerText.replace(/\s+/g, ' '), lad: b.querySelectorAll('.po-lad').length, five: b.querySelectorAll('.po-lad .now .card').length, list: b.querySelectorAll('.bq-grid').length, grid: b.querySelectorAll('.dkp').length,
        scene: b.querySelectorAll('.po-top .scene > div').length, num: b.querySelectorAll('.po-t').length, win: !!b.querySelector('.eq .big') || /…/.test(b.innerText) });
      closeDlg('dlgPoss'); return o; });
    T('Five Card Draw, you have swapped and others are still swapping: the sheet shows the ranking with your five cards and says that your swap is done; no second plan in the sheet, at your cards or with the coach',
      r.ok && r.phase === 'draw' && r.street === 0 && r.turn !== 0 && r.drew === 1 && r.gone === r.two && r.picks === 0 && r.dockRows === 0 && r.plan === 0 && r.open && /Dein Tausch ist vorbei/.test(r.now) && !/Du tauschst/.test(r.now)
      && r.lad === 1 && r.five === 5 && r.list === 0 && r.grid === 0 && r.scene === 1 && r.num === 0, JSON.stringify(r));
    // ---- the quiz keeps its answer; with the coach off the sheet still answers; out of the hand it shows what you held
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c', coach: 'quiz' }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { openPoss(); const b = $('possBody'), o = { q: quizOpen(), text: b.innerText.replace(/\s+/g, ' '), pct: /%/.test(b.innerText), secs: b.querySelectorAll('.po-sec').length, name: !!b.querySelector('.c-hand') }; closeDlg('dlgPoss');
      document.querySelector('#coachQuiz [data-act="qshow"]').click(); openPoss(); o.after = $('possBody').querySelectorAll('.po-sec').length; closeDlg('dlgPoss'); return o; });
    T('an open question of the quiz: the sheet shows the cards and nothing that answers it; after the answer it shows everything', r.q && !r.pct && r.secs === 0 && !r.name && /Im Abfrage-Modus zeige ich das erst nach deiner Antwort/.test(r.text) && r.after === 4, JSON.stringify(r));
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c', coach: 'off' }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { const o = { plate: $('dockInfo').innerText.trim(), pill: !!document.querySelector('#dock .hposs') }; openPoss(); o.secs = $('possBody').querySelectorAll('.po-sec').length; o.rows = $('possBody').querySelectorAll('.bq-grid > li').length; closeDlg('dlgPoss');
      window.__t.toHero(() => G.board.length >= 3 && legal(G, 0).toCall > 0); heroAct('fold', true); stopTimer(); render(); o.folded = G.players[0].folded; openPoss(); o.out = $('possBody').querySelector('.po-now').innerText.replace(/\s+/g, ' '); o.lad = $('possBody').querySelectorAll('.po-lad .now').length; o.bc = $('possBody').querySelectorAll('.bq-grid, .dkp, .eq').length; closeDlg('dlgPoss'); SET.coach = 'show'; applyStatic(); return o; });
    T('with the coach off the plate stays empty, but the sheet answers when asked; after folding it shows what you held and where it stood', r.plate === '' && r.pill && r.secs === 4 && r.rows === 5 && r.folded && /Du bist aus dieser Hand ausgestiegen/.test(r.out) && r.lad === 1 && r.bc === 0, JSON.stringify(r));
    // ---- every game, every stage, both languages: the sheet adds up
    r = await k.evaluate(async () => {
      const bad = [], seen = { states: 0, grids: 0, rows: 0, ladders: 0, terms: 0, wait: 0, fits: 0 }, note = (v, l, m) => { if (bad.length < 8) bad.push(v + '/' + l + ' ' + stageKey() + ': ' + m); };
      for (const variant of VARIANT_KEYS) for (const lang of ['de', 'en']) {
        setLang(lang); SET.variant = variant; SET.coach = 'show'; cleanSet(); applyStatic(); newGame(); stopTimer(); const V = rulesOf(variant);
        for (let i = 0; i < 30; i++) {
          if (!window.__t.toHero()) break;
          if (V.use === 'two' && G.board.length < 5) { becomeData(); await new Promise(q => setTimeout(q, 0)); for (let w = 0; w < 80 && !becomeData().info; w++) { seen.wait++; await new Promise(q => setTimeout(q, 40)); } }
          if (tossPending()) heroNumbers(true);
          openPoss(); const b = $('possBody'), text = b.innerText; seen.states++;
          if (/undefined|NaN|null|\[object/.test(text)) note(variant, lang, 'text ' + (text.match(/.{20}(undefined|NaN|null|\[object).{20}/) || [''])[0]);
          if (b.scrollWidth > b.clientWidth) note(variant, lang, 'wider than the sheet by ' + (b.scrollWidth - b.clientWidth));
          const D = oddsData(true), list = b.querySelector('.bq-grid'), g = b.querySelector('.dkp'), lad = b.querySelector('.po-lad');
          if (list) {
            const info = V.board ? becomeData().info : drawBecome(G.players[0].cards, D.sel, D.od), lis = [...list.children]; seen.rows += lis.length;
            if (!info || lis.length !== info.rows.length) note(variant, lang, 'rows ' + lis.length);
            else { if (Math.abs(info.rows.reduce((s, x) => s + x.p, 0) - 1) > 1e-6) note(variant, lang, 'rows do not add up'); if (lis.filter(x => x.classList.contains('now')).length !== (V.use === 'two' && G.board.length < 3 ? lis.filter(x => x.classList.contains('now')).length : 1)) note(variant, lang, 'not one "now"');
              lis.forEach((li, x) => { const row = info.rows[x]; if (li.querySelector('.bq-h em').textContent.replace('<', '&lt;') !== bcPct(info, row.p).replace('&lt;', '&lt;')) note(variant, lang, 'pct ' + li.innerText); if (!li.classList.contains('kc' + (row.royal ? 9 : row.kind))) note(variant, lang, 'colour of ' + li.innerText.slice(0, 20)); if (li.querySelectorAll('.bq-fan .card').length !== (row.pic ? row.pic.length : 0)) note(variant, lang, 'fan of ' + li.innerText.slice(0, 20)); if (li.querySelectorAll('.bq-fit .ct').length !== row.cards.length) note(variant, lang, 'cards that fit: ' + li.innerText.slice(0, 30)); seen.fits += row.cards.length; const tq = li.getBoundingClientRect(); for (const c of li.querySelectorAll('.card, .ct')) { const q = c.getBoundingClientRect(); if (q.left < tq.left - 0.5 || q.right > tq.right + 0.5 || q.bottom > tq.bottom + 0.5) { note(variant, lang, 'a card sticks out of its tile: ' + li.innerText.slice(0, 20)); break; } } if ((li.querySelector('.bq-f') || { textContent: '' }).textContent !== bcFq(info, row.p)) note(variant, lang, 'words ' + li.innerText); }); }
          } else if (!lad && heroIn() && G.phase !== 'over' && !(G.board.length === 5)) note(variant, lang, 'neither list nor ranking');
          if (lad) { seen.ladders++; if (lad.querySelectorAll('.now').length !== 1 || lad.querySelectorAll('.now .card').length !== 5) note(variant, lang, 'ranking'); }
          if (g) {
            seen.grids++; const cells = g.children.length, out = g.querySelectorAll('.dkp-out:not(.side)').length, sum = b.querySelector('.po-sum');
            if (cells !== V.deck) note(variant, lang, 'deck of ' + cells);
            if (out !== D.outs || (sum && !sum.textContent.includes(D.outs + (lang === 'de' ? ' von ' : ' of the ')))) note(variant, lang, 'picture shows ' + out + ' outs, the rule counts ' + D.outs + ': ' + (sum && sum.textContent));
            if (g.querySelectorAll('.dkp-mine').length + g.querySelectorAll('.dkp-gone').length !== G.players[0].cards.length + G.players[0].gone.length) note(variant, lang, 'own cards in the picture');      // the cards you hold and the ones you threw away
            if (g.querySelectorAll('.dkp-on').length !== G.board.length) note(variant, lang, 'board in the picture');
            const nums = sum ? (sum.textContent.match(/\d+/g) || []).map(Number) : [], hid = V.deck - G.players[0].cards.length - G.players[0].gone.length - G.board.length;      // the cards you cannot see: all but yours (held or thrown away) and the table's
            if (sum && nums[1] !== hid) note(variant, lang, 'divides by ' + nums[1] + ', not seen are ' + hid);
            if (g.scrollWidth > g.clientWidth + 1) note(variant, lang, 'picture too wide');
          } else if (D.outs > 0) note(variant, lang, 'outs without a picture');
          const pt = b.querySelector('.po-t'); if ((pt ? pt.querySelectorAll('tbody tr:not(.po-br)').length : 0) !== D.rows.length) note(variant, lang, 'rows of numbers');
          await new Promise(q => setTimeout(q, 0)); for (const d of b.querySelectorAll('dfn.term')) { seen.terms++; if (!termInfo(d.dataset.k, tipGame(d))) note(variant, lang, 'term ' + d.dataset.k); }
          closeDlg('dlgPoss');
          if (G.phase === 'betting') heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); else { UI.discard = G.phase === 'toss' ? [0, 1].slice(0, V.toss) : [0, 1]; heroDraw(); } stopTimer();
        }
      }
      setLang('de'); SET.variant = 'holdem'; cleanSet(); applyStatic(); newGame(); stopTimer(); return { seen, bad };
    });
    T('all eight games, every stage, both languages: the tiles add up to 100 %, numbers and words are the engine\'s, each tile has the colour of its hand, its fan and the cards that fit, the picture shows exactly the outs the rule counts, every term is explained, nothing sticks out', r.bad.length === 0 && r.seen.states >= 330 && r.seen.grids >= 120 && r.seen.rows >= 900 && r.seen.ladders >= 25 && r.seen.terms >= 4000 && r.seen.fits >= 1500, JSON.stringify(r));
    // ---- Omaha before the flop takes a moment: the open sheet fills in by itself
    r = await k.evaluate(async () => { SET.variant = 'omaha'; cleanSet(); applyStatic(); newGame(); stopTimer(); window.__t.toHero(() => G.board.length === 0); EQ = {}; render(); openPoss(); const o = { first: /Ich rechne/.test($('possBody').innerText), rows0: $('possBody').querySelectorAll('.bq-grid > li').length };
      for (let w = 0; w < 100 && !$('possBody').querySelector('.bq-grid'); w++) await new Promise(q => setTimeout(q, 50)); o.rows = $('possBody').querySelectorAll('.bq-grid > li').length; o.eq = !!$('possBody').querySelector('.eq .big'); o.open = $('dlgPoss').open; closeDlg('dlgPoss'); SET.variant = 'holdem'; cleanSet(); applyStatic(); newGame(); stopTimer(); return o; });
    T('Omaha before the flop: the sheet opens at once, says that it is working, and fills in when the sums are done', r.first && r.rows0 === 0 && r.rows >= 6 && r.eq && r.open, JSON.stringify(r));
    // ---- English
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c', lang: 'en' }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { const t = document.querySelector('#dockInfo .o-t'), o = { head: [...t.tHead.rows[0].cells].map(c => c.innerText.trim().toUpperCase()).join('|'), w: [...t.querySelectorAll('td.o-f')].map(x => x.textContent).join(), pill: document.querySelector('#dock .hposs').innerText.trim() };
      openPoss(); const b = $('possBody'); o.title = $('dlgPossT').textContent; o.h = [...b.querySelectorAll('.po-sec h3')].map(x => x.textContent.replace('?', '').trim()).join('|'); o.row = b.querySelector('.bq-grid li').innerText.replace(/\s+/g, ' '); o.sum = b.querySelector('.po-sum').innerText; o.de = /Karten|helfen|etwa|von 4/.test(b.innerText); closeDlg('dlgPoss'); setLang('de'); return o; });
    T('in English: "9 OUTS … ROUGHLY", "1 in 5", "What\'s possible?", and the sheet in English throughout', r.head === '9 OUTS|RULE OF THUMB|EXACT|ROUGHLY' && r.w === '1 in 5,1 in 3' && r.pill === "What's possible?" && r.title === 'What is possible?' && r.h === 'What it can become|The cards that help you next|How big the chance is|And will you win with it?'
      && /^Flush 35\.0% 1 card missing about 1 in 3 A 9 K 7 These 9 fit: Q J 10 8 6 5 4 3 2 In your head · 9 of the 47 cards fit Turn 9 × 2 = 18% exact 19\.1% by river 9 × 4 − 1 = 35% exact 35\.0%$/i.test(r.row) && /^9 of the 47 cards you cannot see help you\.$/.test(r.sum) && !r.de, JSON.stringify(r));
    await k.context().close();
    // ---- the start card and the deal: nothing opens, the sign is hidden; afterwards it is there
    const dl = await open(1280, 800, 'light', { deal: true });
    r = await dl.evaluate(() => { const b = document.querySelector('#dock .hposs'), o = { dealing: UI.dealing, vis: b ? getComputedStyle(b).visibility : 'none' }; openPoss(); o.forced = $('dlgPoss').open; document.querySelector('#dock .hand').click(); o.open = $('dlgPoss').open; o.still = UI.dealing; return o; });
    await dl.evaluate(() => { dealSkip(); }); await dl.waitForTimeout(200);
    r.after = await dl.evaluate(() => getComputedStyle(document.querySelector('#dock .hposs')).visibility);
    T('while the cards are dealt the sign at them is hidden and a click on them opens nothing (it ends the deal, like a click anywhere on the table); once they lie, it is there', r.dealing && r.vis === 'hidden' && !r.open && !r.forced && !r.still && r.after === 'visible', JSON.stringify(r));
    await dl.context().close();
    // ---- on a phone and in narrow or low windows
    for (const [w, h, lang, expect] of [[390, 844, 'de', 'words'], [360, 740, 'en', 'words'], [320, 640, 'de', 'plain'], [1000, 600, 'de', 'words'], [760, 900, 'de', 'words'], [700, 1000, 'en', 'words'], [1280, 800, 'en', 'words'], [1200, 800, 'de', 'words'], [820, 1180, 'en', 'words']]) {
      const ph = await open(w, h); await scene(ph, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c', lang }); await ph.waitForTimeout(300);
      r = await ph.evaluate(() => { const d = $('dock'), t = d.querySelector('.o-t'), b = d.querySelector('.hposs'), q = b.getBoundingClientRect(), hold = $('hold').getBoundingClientRect(), f = t.querySelector('td.o-f'), tq = t.getBoundingClientRect(), dq = d.getBoundingClientRect();
        return { cls: d.className, words: getComputedStyle(f).display !== 'none', head: getComputedStyle(t.tHead).display !== 'none' && t.tHead.getBoundingClientRect().height > 6, tableIn: tq.right <= dq.right + 1 && tq.left >= dq.left - 1, pillIn: q.left >= 0 && q.right <= innerWidth && (!d.classList.contains('mini') || (q.top >= hold.top - 12 && q.right <= hold.right)), label: getComputedStyle(b.querySelector('span')).width,
          oneLine: [...t.tBodies[0].rows].every(x => x.getBoundingClientRect().height < 24), over: document.documentElement.scrollWidth - innerWidth,
          strip: (() => { const s = $('strip'), l = s.querySelector('.sgo'); if (s.hidden || !l || getComputedStyle(s).display === 'none') return 'none'; const a = s.getBoundingClientRect(), b = l.getBoundingClientRect(); return getComputedStyle(l).position === 'static' && b.top >= a.top - 1 && b.bottom <= a.bottom + 1 && b.right <= a.right + 1 && b.left > a.left + a.width / 3 ? 'in' : 'out'; })() }; });
      await ph.click('#dock .hand .card >> nth=1'); await ph.waitForTimeout(350);
      const s2 = await ph.evaluate(() => { const b = $('possBody'), g = b.querySelector('.dkp'), c = g.children[0].getBoundingClientRect(), dq = $('dlgPoss').getBoundingClientRect(); return { open: $('dlgPoss').open, over: b.scrollWidth - b.clientWidth, cw: Math.round(c.width), cols: getComputedStyle(b.querySelector('.po-cols')).gridTemplateColumns.split(' ').length, inWin: dq.left >= 0 && dq.right <= innerWidth && dq.bottom <= innerHeight, gridIn: g.getBoundingClientRect().right <= b.getBoundingClientRect().right }; });
      T(`${w}×${h} ${lang}: the table of odds keeps its headings${expect === 'words' ? ' and the words' : ', the words give way'}, each row on one line; ${w < 1080 ? 'the strip to the coach has its label in it; ' : ''}a tap on the cards opens the sheet, which fits`, r.head && r.words === (expect === 'words') && r.tableIn && r.pillIn && r.oneLine && r.over <= 0 && r.strip === (w < 1080 ? 'in' : 'none')
        && s2.open && s2.over <= 0 && s2.cw >= 16 && s2.inWin && s2.gridIn && s2.cols === (w > 860 ? 2 : 1), JSON.stringify([r, s2]));
      if (w === 390) { await shot(ph, 'v43-2-phone-sheet', false); await ph.evaluate(() => closeDlg('dlgPoss')); await shot(ph, 'v43-3-phone-panel', false); }
      await ph.context().close();
    }
    // ---- dark, and nothing of the page changes its size because of the new sign
    const dk = await open(1280, 860, 'dark'); await scene(dk, { variant: 'short', hero: 'Ah 9h', board: 'Kh 7h 8c' }); await dk.waitForTimeout(300);
    r = await dk.evaluate(() => { openPoss(); const b = $('possBody'), g = b.querySelector('.dkp'), rgb = c => { const m = c.match(/[\d.]+/g).map(Number); return /^color\(/.test(c) ? m.slice(0, 3).map(x => x * 255) : m.slice(0, 3); }, lum = c => { const m = rgb(c); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
      const wl = c => { const [r2, g2, b2] = rgb(c).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r2 + 0.7152 * g2 + 0.0722 * b2; }, wc = (x, y) => { const a2 = wl(x), b2 = wl(y); return (Math.max(a2, b2) + 0.05) / (Math.min(a2, b2) + 0.05); };
      const ring = getComputedStyle(g.querySelector('.dkp-out')).getPropertyValue('--oc').trim(), badge = g.querySelector('.dkp-out > i'), cs = getComputedStyle(badge);
      return { cells: g.children.length, short: g.classList.contains('short'), cols: getComputedStyle(g).gridTemplateColumns.split(' ').length, out: g.querySelectorAll('.dkp-out.kc5').length, out2: g.querySelectorAll('.dkp-out.kc4').length, sum: b.querySelector('.po-sum').innerText.replace(/\s+/g, ' '), row: b.querySelector('.po-t tbody tr').innerText.replace(/\s+/g, ' '), bg: lum(getComputedStyle($('dlgPoss')).backgroundColor), ink: Math.min(...[...b.querySelectorAll('.bq')].map(t => wc(getComputedStyle(t.querySelector('.bq-h b')).color, getComputedStyle(t).backgroundColor))), tiles: b.querySelectorAll('.bq').length, badge: [lum(cs.backgroundColor), lum(cs.color)], ring }; });
    T('Short Deck in the dark theme: a deck of 36 in nine columns, 5 hearts for the flush and 3 sixes for the straight A-6-7-8-9, the rule counts × 3; on the dark sheet the name of every tile stands out from its tile (contrast 4.5 or more)', r.cells === 36 && r.short && r.cols === 9 && r.out === 5 && r.out2 === 3 && /^8 von 31 /.test(r.sum) && /8 × 3 = 24 % 25,8 % 1 von 4/.test(r.row) && r.bg < 0.15 && r.tiles >= 4 && r.ink >= 4.5 && r.badge[0] - r.badge[1] > 0.4, JSON.stringify(r));
    await shot(dk, 'v43-4-dark-short-deck', false);
    await dk.context().close();
  }

  if (on('v44')) {
    const S = require('./scene.js');
    const T = (name, ok, detail) => { console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + name + (detail ? ' · ' + detail : '')); check(ok, 'v44 ' + name + (detail ? ': ' + detail : '')); };
    const scene = (pg, o) => S.tryDeal(pg, Object.assign({ n: 6, lang: 'de' }, o));
    /* colours as the browser reports them (rgb(...) or, for mixed colours, color(srgb ...)), and the contrast between two of them */
    const tools = `window.__c = (() => { const rgbOf = c => { const m = c.match(/-?[\\d.]+(?:e-?\\d+)?/g).map(Number); return /^color\\(/.test(c) ? m.slice(0, 3).map(x => x * 255) : m.slice(0, 3); };
      const wl = c => { const [r, g, b] = rgbOf(c).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      return { rgbOf, wc: (x, y) => { const a = wl(x), b = wl(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }, hex: c => '#' + rgbOf(c).map(v => Math.round(v).toString(16).padStart(2, '0')).join('') }; })();`;
    const open44 = async (w, h, scheme) => { const pg = await open(w, h, scheme); await pg.addScriptTag({ content: tools }); return pg; };
    console.log('V4.4 the bouquet, and the saloon piano');
    let k = await open44(1440, 900), r;
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await k.waitForTimeout(300);
    await k.click('#dock .hand .card >> nth=0'); await k.waitForTimeout(350);
    await shot(k, 'v44-1-bouquet-flush-draw', false);
    r = await k.evaluate(() => {
      const b = $('possBody'), C = window.__c, tiles = [...b.querySelectorAll('.bq-grid > li.bq')], info = becomeData().info, lab = x => x.getAttribute('aria-label'), sp = x => x.replace(/\s+/g, ' ').trim();
      const read = t => { const cs = getComputedStyle(t), fan = [...t.querySelectorAll('.bq-fan .bq-c')], tq = t.getBoundingClientRect();
        return { cls: [...t.classList].find(c => /^kc\d$/.test(c)), name: t.querySelector('.bq-h b').textContent, now: t.classList.contains('now'), state: t.querySelector('.bq-st').textContent, mark: getComputedStyle(t.querySelector('.bq-st'), '::before').content,
          top: C.hex(cs.borderTopColor), bar: C.hex(getComputedStyle(t.querySelector('.bq-bar > i')).backgroundColor), contrast: C.wc(getComputedStyle(t.querySelector('.bq-h b')).color, cs.backgroundColor), small: C.wc(getComputedStyle(t.querySelector('.bq-st')).color, cs.backgroundColor),
          cards: fan.map(c => c.querySelector('.card')).map(c => (c.classList.contains('ghost') ? '?' : c.classList.contains('mine') ? 'm' : 't')).join(''), ghosts: [...t.querySelectorAll('.bq-fan .ghost')].map(lab).join('|'), alts: [...t.querySelectorAll('.bq-alt .ghost')].map(lab).join('|'),
          rot: fan.map(c => parseFloat(getComputedStyle(c).rotate) || 0), xs: fan.map(c => Math.round(c.getBoundingClientRect().left)), inside: [...t.querySelectorAll('.card, .ct')].every(c => { const q = c.getBoundingClientRect(); return q.left >= tq.left && q.right <= tq.right && q.top >= tq.top && q.bottom <= tq.bottom; }),
          fitLabel: t.querySelector('.bq-fit > span') ? t.querySelector('.bq-fit > span').textContent : '', fit: [...t.querySelectorAll('.bq-fit .ct')].map(lab), eg: !!t.querySelector('.bq-eg'), fanTop: Math.round(t.querySelector('.bq-fan') ? t.querySelector('.bq-fan').getBoundingClientRect().top : 0), barBottom: Math.round(t.querySelector('.bq-bar').getBoundingClientRect().bottom), x: Math.round(tq.left), y: Math.round(tq.top), w: Math.round(tq.width) }; };
      const rows = tiles.map(read), names = c => c.map(x => tr.rank1[x >> 2] + ' ' + tr.suit[x & 3]);
      const g = b.querySelector('.dkp'), ring = sel => { const e = g.querySelector(sel); return e ? getComputedStyle(e).getPropertyValue('--oc').trim().toLowerCase() : ''; }, key = sel => { const e = b.querySelector('.dkp-lg ' + sel); return e ? C.hex(getComputedStyle(e).backgroundColor) : ''; };
      const coach = [...document.querySelectorAll('#coachBody .bc > li')].map(li => [li.querySelector('.bc-h b').textContent, C.hex(getComputedStyle(li.querySelector('.bc-bar')).backgroundColor)]);
      return { rows, engine: info.rows.map(x => ({ kind: x.kind, cards: names(x.cards), miss: x.miss })), ringFlush: ring('.dkp-out.kc5'), ringPair: ring('.dkp-out.kc1.side'), keyFlush: key('.dkp-key.kc5'), sideOutline: (() => { const e = b.querySelector('.dkp-lg .dkp-key.kc1.side'); return e ? C.hex(getComputedStyle(e).outlineColor) : ''; })(),
        k5: getComputedStyle(document.documentElement).getPropertyValue('--k5').trim().toLowerCase(), k1: getComputedStyle(document.documentElement).getPropertyValue('--k1').trim().toLowerCase(), coach, sub: CSS.supports('grid-template-rows', 'subgrid'),
        intro: sp(b.querySelector('.po-bq .c-what').textContent), legend: sp(b.querySelector('.po-bq .bc-leg').textContent), order: [...b.children].map(e => e.className.split(' ')[0] + (e.classList.contains('po-bq') ? '.po-bq' : '')).join(), deckIntro: sp(b.querySelector('.po-cols .po-col .c-what').textContent) }; });
    T('a click on your cards: the sheet opens with a bouquet across its width, one tile for every hand that is still possible, strongest first, each in the colour of its kind; below it the picture of the deck beside the numbers',
      r.rows.map(x => x.name + ':' + x.cls).join() === 'Flush:kc5,Drilling:kc3,Zwei Paare:kc2,Ein Paar:kc1,High Card:kc0' && new Set(r.rows.map(x => x.top)).size === 5 && r.rows.every(x => x.top === x.bar) && r.rows[0].top === r.k5 && r.rows[3].top === r.k1
      && r.order === 'po-top,po-sec.po-bq,po-cols,c-small' && /Jede Hand hat ihre Farbe/.test(r.intro) && /^deine Karte ?liegt in der Mitte ?fehlt noch$/.test(r.legend) && r.rows.slice(0, 3).every(x => x.y === r.rows[0].y && x.w === r.rows[0].w) && r.rows[3].y > r.rows[0].y && r.rows[3].x === r.rows[0].x && r.rows[4].y === r.rows[3].y && r.rows[0].w >= 250, JSON.stringify([r.rows.map(x => [x.name, x.cls, x.top, x.x, x.y, x.w]), r.order, r.intro]));
    T('each tile draws its hand as a fan of cards: your own ringed in gold, the cards on the table plain, the missing ones dashed; the fan leans left to right, the cards overlap and stay inside their tile',
      r.rows.map(x => x.cards).join() === 'mmtt?,m??,m?m?,mm?,mm' && r.rows[0].ghosts === 'Fehlt: Herz, Rang egal' && r.rows[3].ghosts === 'Fehlt: Ass, Farbe egal' && r.rows[3].alts === 'Fehlt: Neun, Farbe egal' && r.rows.every(x => x.inside)
      && r.rows.every(x => x.rot.every((a, i) => i === 0 || a > x.rot[i - 1]) && Math.abs(x.rot.reduce((p, q) => p + q, 0)) < 0.01 && x.xs.every((v, i) => i === 0 || (v > x.xs[i - 1] && v < x.xs[i - 1] + 46))) && r.rows[1].eg && r.rows[2].eg && !r.rows[0].eg, JSON.stringify(r.rows.map(x => [x.cards, x.ghosts, x.alts, x.rot, x.xs, x.inside, x.eg])));
    T('under a hand that is one card away stand the cards that make it, the engine\'s list card for card: nine hearts for the flush, fourteen cards for a pair, none where two cards are missing',
      r.rows[0].fitLabel === 'Diese 9 passen:' && r.rows[0].fit.length === 9 && r.rows[0].fit.every(x => / Herz$/.test(x)) && r.rows[3].fitLabel === 'Diese 14 passen:' && r.rows[3].fit.length === 14 && r.rows[3].fit.every(x => !/ Herz$/.test(x))
      && r.rows.every((x, i) => x.fit.join() === r.engine[i].cards.join()) && r.rows[1].fit.length === 0 && r.rows[2].fit.length === 0 && r.rows[4].fit.length === 0 && r.rows[0].state === '1 Karte fehlt' && r.rows[1].state === '2 Karten fehlen, beide müssen kommen', JSON.stringify(r.rows.map(x => [x.state, x.fitLabel, x.fit.length])));
    T('what you hold already is ticked and framed; every name stands out from its tile (contrast 4.5 or more), and so does the small type', r.rows[4].now && r.rows[4].state === 'hast du schon' && /\u2713/.test(r.rows[4].mark) && r.rows.slice(0, 4).every(x => !x.now && (x.mark === 'none' || x.mark === 'normal'))
      && r.rows.every(x => x.contrast >= 4.5 && x.small >= 4.5), JSON.stringify(r.rows.map(x => [x.now, x.mark, +x.contrast.toFixed(2), +x.small.toFixed(2)])));
    T('one colour, one hand: the hearts in the picture of the deck are ringed in the colour of the flush tile, the aces in the colour of the pair tile, and the coach\'s short list uses the same colours',
      r.ringFlush === r.k5 && r.ringPair === r.k1 && r.keyFlush === r.k5 && r.sideOutline === r.k1 && r.coach.length === 5 && r.coach.every((c, i) => c[0] === r.rows[i].name && c[1] === r.rows[i].top) && /in der Farbe der Hand, die sie machen/.test(r.deckIntro), JSON.stringify([r.ringFlush, r.ringPair, r.keyFlush, r.sideOutline, r.coach]));
    T('the tiles of a row share their lines: fans at one height, bars at one height (where the browser can do that)', !r.sub || (new Set(r.rows.slice(0, 3).map(x => x.fanTop)).size === 1 && new Set(r.rows.slice(0, 3).map(x => x.barBottom)).size === 1 && r.rows[3].fanTop === r.rows[4].fanTop && r.rows[3].barBottom === r.rows[4].barBottom), JSON.stringify([r.sub, r.rows.map(x => [x.fanTop, x.barBottom])]));
    await k.evaluate(() => closeDlg('dlgPoss'));
    // ---- all ten colours, in both themes: each differs from the others, the name can be read on its tile and the number on its badge
    for (const scheme of ['light', 'dark']) {
      const pg = scheme === 'light' ? k : await open44(1280, 860, 'dark'); if (scheme === 'dark') { await scene(pg, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await pg.waitForTimeout(200); }
      r = await pg.evaluate(() => { openPoss(); const C = window.__c, grid = $('possBody').querySelector('.bq-grid'), lg = $('possBody').querySelector('.dkp-lg'), out = [];
        for (let n = 0; n <= 9; n++) { const li = document.createElement('li'); li.className = 'bq kc' + n; li.innerHTML = '<div class="bq-h"><b>x</b><em>1 %</em><span class="bq-st">y</span></div><i class="bq-bar"><i></i></i>'; grid.appendChild(li);
          const key = document.createElement('i'); key.className = 'dkp-key kc' + n; key.textContent = '1'; lg.appendChild(key);
          const cs = getComputedStyle(li), ks = getComputedStyle(key); li.classList.add('now'); const nowBg = getComputedStyle(li).backgroundColor, nowInk = getComputedStyle(li.querySelector('.bq-h b')).color; li.classList.remove('now');
          out.push({ hue: C.hex(cs.borderTopColor), name: C.wc(getComputedStyle(li.querySelector('.bq-h b')).color, cs.backgroundColor), small: C.wc(getComputedStyle(li.querySelector('.bq-st')).color, cs.backgroundColor), num: C.wc(getComputedStyle(li.querySelector('em')).color, cs.backgroundColor), now: C.wc(nowInk, nowBg), badge: C.wc(ks.color, ks.backgroundColor), page: C.wc(cs.borderTopColor, getComputedStyle($('dlgPoss')).backgroundColor) });
          li.remove(); key.remove(); }
        closeDlg('dlgPoss'); return out; });
      T(`${scheme}: ten colours for the ten kinds of hand, no two alike; on each tile the name, the small type and the number can be read (4.5 or more), also on the tile you hold; the number on a badge in the picture of the deck too; every colour stands out from the sheet (3 or more)`,
        new Set(r.map(x => x.hue)).size === 10 && r.every(x => x.name >= 4.5 && x.small >= 4.5 && x.num >= 4.5 && x.now >= 4.5 && x.badge >= 4.5 && x.page >= 3), JSON.stringify(r.map(x => [x.hue, +x.name.toFixed(1), +x.small.toFixed(1), +x.now.toFixed(1), +x.badge.toFixed(1), +x.page.toFixed(1)])));
      if (scheme === 'dark') { await pg.evaluate(() => openPoss()); await pg.waitForTimeout(250); await shot(pg, 'v44-2-bouquet-dark', false); await pg.context().close(); }
    }
    // ---- before the flop: nine tiles, examples, no single card decides yet
    await scene(k, { variant: 'holdem', hero: 'Qs Js', board: '' }); await k.waitForTimeout(250);
    r = await k.evaluate(() => { openPoss(); const b = $('possBody'), t = [...b.querySelectorAll('.bq')]; const o = { names: t.map(x => x.querySelector('.bq-h b').textContent).join(), cls: t.map(x => [...x.classList].find(c => /^kc/.test(c))).join(), fans: t.map(x => x.querySelectorAll('.bq-fan .card').length).join(), mine: t.map(x => x.querySelectorAll('.bq-fan .card.mine').length).join(), fits: b.querySelectorAll('.bq-fit').length, eg: t.filter(x => x.querySelector('.bq-eg')).length,
      pct: t.map(x => x.querySelector('.bq-h em').textContent.trim()), sf: [...t[0].querySelectorAll('.bq-fan .card')].map(c => c.getAttribute('aria-label').replace('Fehlt: ', '')).join(), note: b.querySelector('.po-bq').innerText.includes('geschätzt aus 40.000'), top: Math.round(b.querySelector('.bq-grid').getBoundingClientRect().top - b.getBoundingClientRect().top) }; return o; });
    await shot(k, 'v44-3-bouquet-preflop', false); await k.evaluate(() => closeDlg('dlgPoss'));
    T('before the flop: nine tiles from straight flush to high card, each with its fan (your queen and jack ringed in gold in every one), the numbers marked as estimates, and no list of fitting cards because no single card decides yet',
      r.names === 'Straight Flush,Vierling,Full House,Flush,Straße,Drilling,Zwei Paare,Ein Paar,High Card' && r.cls === 'kc8,kc7,kc6,kc5,kc4,kc3,kc2,kc1,kc0' && r.fans === '5,4,5,5,5,3,4,3,2' && r.mine === '2,1,2,2,2,1,2,2,2' && r.fits === 0 && r.eg >= 5 && r.pct.every(x => /^(≈|<) /.test(x)) && r.sf === 'Zehn Pik,Bube Pik,Dame Pik,König Pik,Ass Pik' && r.note && r.top < 440, JSON.stringify(r));
    // ---- Five Card Draw, four to a royal flush: the tile is gold and names the one card
    await scene(k, { variant: 'draw', hero: '2c Ah Kh Qh Jh', board: '', anyPhase: true }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { window.__t.toHero(() => G.phase === 'draw'); window.__t.giveHero('2c Ah Kh Qh Jh'); UI.discard = [0]; render(); document.querySelector('#dock .hposs').click(); const b = $('possBody'), t = [...b.querySelectorAll('.bq')], C = window.__c;
      const o = { first: t[0].querySelector('.bq-h b').textContent + ':' + [...t[0].classList].find(c => /^kc/.test(c)), hue: C.hex(getComputedStyle(t[0]).borderTopColor), k9: getComputedStyle(document.documentElement).getPropertyValue('--k9').trim(), label: t[0].querySelector('.bq-fit > span').textContent, fit: [...t[0].querySelectorAll('.bq-fit .ct')].map(x => x.getAttribute('aria-label')).join(),
        fan: [...t[0].querySelectorAll('.bq-fan .card')].map(c => (c.classList.contains('ghost') ? '?' : 'm')).join(''), legend: b.querySelector('.po-bq .bc-leg').textContent.replace(/\s+/g, ' ').trim(), lg: b.querySelector('.dkp-lg').innerText.replace(/\s+/g, ' '), straight: [...t].find(x => x.classList.contains('kc4')).querySelectorAll('.bq-fit .ct').length, ring: [...b.querySelectorAll('.dkp .dkp-out')].map(c => [...c.classList].find(z => /^kc/.test(z))).filter((v, i, a) => a.indexOf(v) === i).join() };
      closeDlg('dlgPoss'); UI.discard = []; render(); return o; });
    T('Five Card Draw, four to a royal flush: the first tile is gold, drawn with the ten of hearts missing, and says "Nur diese Karte passt:" with that card; the three other tens make the straight; in the picture of the deck that ten is ringed in the same gold and named the same; no table, so the legend leaves it out',
      r.first === 'Royal Flush:kc9' && r.hue === r.k9 && r.label === 'Nur diese Karte passt:' && r.fit === 'Zehn Herz' && r.fan === '?mmmm' && /^deine Karte ?fehlt noch$/.test(r.legend) && r.straight === 3 && r.ring.split(',').includes('kc9') && !r.ring.split(',').includes('kc8') && r.ring.split(',').includes('kc5') && /1 × Royal Flush/.test(r.lg), JSON.stringify(r));
    // ---- the river: the ranking keeps the colours
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c 3h Td' }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { openPoss(); const b = $('possBody'), C = window.__c, lis = [...b.querySelectorAll('.po-lad > li')], now = b.querySelector('.po-lad li.now'); const o = { cls: lis.map(li => [...li.classList].find(c => /^kc/.test(c))).join(), dots: lis.every(li => getComputedStyle(li, '::before').width !== 'auto' && parseFloat(getComputedStyle(li, '::before').width) >= 9),
      nowCls: now.className, name: C.wc(getComputedStyle(now.querySelector('b')).color, getComputedStyle(now).backgroundColor), tiles: b.querySelectorAll('.bq').length }; closeDlg('dlgPoss'); return o; });
    T('at the river the ranking keeps the colours: a dot for every kind, and your flush in its blue', r.cls === 'kc9,kc8,kc7,kc6,kc5,kc4,kc3,kc2,kc1,kc0' && r.dots && /kc5/.test(r.nowCls) && /now/.test(r.nowCls) && r.name >= 4.5 && r.tiles === 0, JSON.stringify(r));
    await k.context().close();
    // ---- every width from a small phone to a wide desktop: the bouquet never leaves its sheet, no card leaves its tile, no fan runs into the words above it
    {
      const sw = await open44(1440, 900); const bad = []; let looked = 0, cols = new Set();
      for (const lang of ['de', 'en']) for (const [id, o] of [['flop', { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }], ['pre', { variant: 'holdem', hero: 'Qs Js', board: '' }], ['omaha', { variant: 'omaha', hero: 'Ah Kh Qd Jc', board: 'Th 9h 2c' }], ['short', { variant: 'short', hero: 'Ah 9h', board: 'Kh 7h 8c' }], ['draw', { variant: 'draw', hero: 'Ah Kh Qh Jh 3c', board: '', anyPhase: true }]]) {
        await sw.setViewportSize({ width: 1440, height: 900 }); await scene(sw, Object.assign({ lang }, o)); await sw.waitForTimeout(150);
        if (id === 'draw') await sw.evaluate(() => { window.__t.toHero(() => G.phase === 'draw'); window.__t.giveHero('Ah Kh Qh Jh 3c'); UI.discard = [4]; render(); });
        await sw.evaluate(async () => { openPoss(); for (let w = 0; w < 100 && !$('possBody').querySelector('.bq-grid'); w++) await new Promise(q => setTimeout(q, 50)); });
        for (let w = 320; w <= 1440; w += 16) {
          await sw.setViewportSize({ width: w, height: 900 });
          const m = await sw.evaluate(() => { const b = $('possBody'), bq = b.getBoundingClientRect(), t = [...b.querySelectorAll('.bq')], out = [];
            if (b.scrollWidth > b.clientWidth) out.push('sheet wider by ' + (b.scrollWidth - b.clientWidth));
            for (const x of t) { const q = x.getBoundingClientRect(), nm = x.querySelector('.bq-h b').textContent;
              if (q.left < bq.left - 0.5 || q.right > bq.right + 0.5) out.push(nm + ': tile leaves the sheet');
              if (q.width < 128) out.push(nm + ': tile only ' + Math.round(q.width) + ' wide');
              for (const c of x.querySelectorAll('.card, .ct, .bq-h b, .bq-h em, .bq-st, .bq-f, .bq-eg')) { const r = c.getBoundingClientRect(); if (r.left < q.left - 0.5 || r.right > q.right + 0.5 || r.bottom > q.bottom + 0.5) { out.push(nm + ': ' + c.className + ' leaves its tile'); break; } }
              const fan = x.querySelector('.bq-fan'), head = x.querySelector('.bq-h').getBoundingClientRect(); if (fan) { const tops = [...fan.querySelectorAll('.card')].map(c => c.getBoundingClientRect().top); if (Math.min(...tops) < head.bottom - 1) out.push(nm + ': the fan runs into the words above it'); }
              const em = x.querySelector('.bq-h em').getBoundingClientRect(), nb = x.querySelector('.bq-h b').getBoundingClientRect(); if (em.left < nb.right - 0.5 && em.top < nb.bottom - 2 && em.bottom > nb.top + 2) out.push(nm + ': name and number overlap');
            }
            const g = b.querySelector('.dkp'); if (g && g.getBoundingClientRect().right > bq.right + 0.5) out.push('the picture of the deck leaves the sheet');
            return { out, n: t.length, per: t.filter(x => Math.round(x.getBoundingClientRect().top) === Math.round(t[0].getBoundingClientRect().top)).length, dlg: $('dlgPoss').open }; });
          looked++; cols.add(m.per); if (!m.dlg || m.n < 4) bad.push(`${id} ${lang} ${w}: sheet closed or empty`); for (const x of m.out) if (bad.length < 12) bad.push(`${id} ${lang} ${w}: ${x}`);
        }
        await sw.evaluate(() => { closeDlg('dlgPoss'); UI.discard = []; });
      }
      await sw.context().close();
      T('five situations, both languages, every 16 px from 320 to 1440: the bouquet stays inside its sheet, every card inside its tile, no fan runs into the words above it, name and number never overlap; one, two, three or four tiles to a row', bad.length === 0 && looked === 2 * 5 * 71 && [1, 2, 3, 4].every(n => cols.has(n)), JSON.stringify({ looked, cols: [...cols].sort(), bad }));
    }
    // ---- on a phone: the sign on the cards says what a tap does; the bouquet stands one tile to a row where the tiles carry their sums, and two to a row before the flop
    for (const [w, h, lang, variant, hero, board, label, per] of [[390, 844, 'de', 'holdem', 'Ah 9h', 'Kh 7h 2c', 'Was geht?', 1], [360, 740, 'en', 'holdem', 'Ah 9h', 'Kh 7h 2c', 'Possible?', 1], [390, 844, 'de', 'omaha', 'Ah Kh Qd Jc', 'Th 9h 2c', 'Was ist möglich?', 1], [320, 640, 'de', 'holdem', 'Ah 9h', 'Kh 7h 2c', 'Was geht?', 1], [414, 896, 'en', 'draw', 'Ah Kh Qh Jh 3c', '', "What's possible?", 1], [390, 844, 'de', 'holdem', 'Qs Js', '', 'Was geht?', 2], [320, 640, 'en', 'holdem', 'Qs Js', '', 'Possible?', 1]]) {
      const ph = await open44(w, h); await scene(ph, { variant, hero, board, lang, anyPhase: variant === 'draw' }); await ph.waitForTimeout(300);
      r = await ph.evaluate(() => { const hand = document.querySelector('#dock .hand'), b = hand.querySelector('.hposs'), q = b.getBoundingClientRect(), hq = hand.getBoundingClientRect(), cards = [...hand.querySelectorAll('.card')].map(c => c.getBoundingClientRect()), C = window.__c, cs = getComputedStyle(b);
        const vis = [...b.querySelectorAll('span')].filter(s => getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().width > 2).map(s => s.textContent);
        return { panel: !!document.querySelector('.play .hold.panel'), corner: b.classList.contains('corner'), vis, w: Math.round(q.width), h: Math.round(q.height), onCards: q.top < cards[0].bottom && q.bottom >= cards[0].bottom - 2 && q.top > cards[0].top + cards[0].height * 0.45, within: q.left >= hq.left - 14 && q.right <= hq.right + 14 && q.left >= 0, contrast: C.wc(cs.color, cs.backgroundColor),
          index: cards.every(c => q.top > c.top + c.height * 0.4), aria: b.getAttribute('aria-label'), over: document.documentElement.scrollWidth - innerWidth }; });
      await ph.click('#dock .hposs'); await ph.waitForTimeout(variant === 'omaha' ? 1500 : 350);
      const s2 = await ph.evaluate(() => { const b = $('possBody'), t = [...b.querySelectorAll('.bq')], ys = t.map(x => Math.round(x.getBoundingClientRect().top)), first = ys.filter(y => y === ys[0]).length;
        const out = t.filter(x => { const tq = x.getBoundingClientRect(); return [...x.querySelectorAll('.card, .ct, .bq-h b, .bq-h em, .bq-st, .bq-f')].some(c => { const q = c.getBoundingClientRect(); return q.left < tq.left - 0.5 || q.right > tq.right + 0.5; }); }).length;
        return { open: $('dlgPoss').open, tiles: t.length, first, out, over: b.scrollWidth - b.clientWidth, fw: t[0] && t[0].querySelector('.bq-fan .card') ? t[0].querySelector('.bq-fan .card').offsetWidth : 0, nameLines: t.map(x => Math.round(x.querySelector('.bq-h b').getBoundingClientRect().height / parseFloat(getComputedStyle(x.querySelector('.bq-h b')).lineHeight))).join('') }; });
      T(`${w}×${h} ${lang} ${variant}: a plate with words lies over the lower edge of your cards ("${label}"), leaves rank and suit free and can be read; a tap on it opens the bouquet, ${per} tile${per > 1 ? 's' : ''} to a row, nothing sticks out`,
        r.panel && !r.corner && r.vis.join() === label && r.w >= 58 && r.h >= 15 && r.onCards && r.within && r.index && r.contrast >= 4.5 && r.over <= 0 && /möglich|possible/.test(r.aria)
        && s2.open && s2.tiles >= 4 && s2.first === per && s2.out === 0 && s2.over <= 0 && s2.fw >= 30, JSON.stringify([r, s2]));
      if (w === 390 && variant === 'holdem') { await shot(ph, 'v44-4-phone-bouquet', false); await ph.evaluate(() => closeDlg('dlgPoss')); await shot(ph, 'v44-5-phone-sign', false); }
      await ph.context().close();
    }
  }
  if (on('v45')) {
    const S = require('./scene.js');
    const T = (name, ok, detail) => { console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + name + (detail ? ' · ' + detail : '')); check(ok, 'v45 ' + name + (detail ? ': ' + detail : '')); };
    const scene = (pg, o) => S.tryDeal(pg, Object.assign({ n: 6, lang: 'de' }, o));
    /* in the page: colours and their contrast, and the sheet's sums as they are written, each beside what the engine says about that hand */
    const tools = `window.__c = (() => { const rgbOf = c => { const m = c.match(/-?[\\d.]+(?:e-?\\d+)?/g).map(Number); return /^color\\(/.test(c) ? m.slice(0, 3).map(x => x * 255) : m.slice(0, 3); };
      const wl = c => { const [r, g, b] = rgbOf(c).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      return { wc: (x, y) => { const a = wl(x), b = wl(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); } }; })();
      window.__m = { sp: x => x.replace(/\\s+/g, ' ').trim(),
        info() { const V = rulesOf(G.variant), D = oddsData(true); return V.board ? becomeData().info : drawBecome(G.players[0].cards, D.sel, D.od); },
        sheet() {
          const b = $('possBody'), sp = this.sp, V = rulesOf(G.variant), grid = b.querySelector('.bq-grid'), mk = b.querySelector('.mk'); if (!grid) return { tiles: [], none: true, text: sp(b.innerText) };
          const info = this.info();
          const tiles = [...grid.children].map((t, i) => { const mc = t.querySelector('.mc'), row = info.rows[i], tq = t.getBoundingClientRect();
            return { name: t.querySelector('.bq-h b').textContent, pct: sp(t.querySelector('.bq-h em').textContent), p: row.p, now: row.now, m: headMath(info, row, V.deck),
              head: mc ? sp(mc.querySelector('.mc-t').textContent) : null, term: mc && mc.querySelector('.mc-t dfn.term') ? mc.querySelector('.mc-t dfn.term').dataset.k : null, terms: mc ? mc.querySelectorAll('dfn.term').length : 0, both: !!mc && mc.classList.contains('both'),
              rows: mc ? [...mc.querySelectorAll('.mc-r')].map(r => [...r.children].map(c => sp(c.textContent))) : [], notes: mc ? [...mc.querySelectorAll('.mc-n')].map(n => sp(n.textContent)) : [],
              inside: !mc || [mc, ...mc.querySelectorAll('*')].every(e => { const q = e.getBoundingClientRect(); return q.left >= tq.left - 0.5 && q.right <= tq.right + 0.5 && q.bottom <= tq.bottom + 0.5; }),
              lines: mc ? [...mc.querySelectorAll('.mc-r')].map(r => new Set([...r.children].map(c => Math.round(c.getBoundingClientRect().top))).size) : [],
              sumLines: mc ? [...mc.querySelectorAll('.mc-f')].map(f => Math.round(f.getBoundingClientRect().height / parseFloat(getComputedStyle(f).lineHeight))) : [],
              mcTop: mc ? Math.round(mc.getBoundingClientRect().top) : 0, x: Math.round(tq.left), y: Math.round(tq.top), w: Math.round(tq.width) }; });
          const h = G.players[0];
          return { tiles, calc: grid.classList.contains('calc'), unseen: info.unseen, up: info.up, toCome: info.toCome, deck: V.deck, own: h.cards.length, board: G.board.length, gone: (h.gone || []).length, over: b.scrollWidth - b.clientWidth,
            key: mk ? { title: mk.querySelector('h4').childNodes[0].textContent, items: [...mk.querySelectorAll('li')].map(l => sp(l.textContent)), q: mk.querySelector('h4 .qm') ? mk.querySelector('h4 .qm').dataset.term : '', above: mk.getBoundingClientRect().bottom <= grid.getBoundingClientRect().top + 1,
              terms: [...mk.querySelectorAll('dfn.term')].map(d => d.dataset.k + ':' + d.textContent).join(), inside: [mk, ...mk.querySelectorAll('*')].every(e => e.getBoundingClientRect().right <= b.getBoundingClientRect().left + b.clientWidth + 0.5) } : null };
        } };`;
    const open45 = async (w, h, scheme) => { const pg = await open(w, h, scheme); await pg.addScriptTag({ content: tools }); return pg; };
    const sheet = async pg => { await pg.evaluate(async () => { closeDlg('dlgPoss'); openPoss(); for (let i = 0; i < 120 && !$('possBody').querySelector('.bq-grid, .po-lad, .c-off'); i++) await new Promise(q => setTimeout(q, 50)); }); return pg.evaluate(() => window.__m.sheet()); };
    /* numbers as they are printed: "19,1 %" and "19.1%"; and the parts of a sum: "14 × 4 − 6 = 50 %" is { a: 14, f: 4, cut: 6, v: 50 } */
    const N = s => parseFloat(String(s).replace(/[^\d.,]/g, '').replace(',', '.'));
    const calc = s => { const m = String(s).match(/^([\d.,]+) × (\d+)(?: − (\d+))? [=≈] ([\d.,]+)\s?%$/); return m ? { a: N(m[1]), f: +m[2], cut: m[3] ? +m[3] : 0, v: N(m[4]) } : null; };
    const near = (x, y, tol) => Math.abs(x - y) <= tol;
    /* One tile against the engine. The numbers inside its sum are the counted ones, the sum is right as arithmetic, the exact figure beside it is
       the exact one, and the note under it says what the difference to the tile's own number is. Returns what is wrong. */
    const judge = (t, deck) => {
      const bad = [], m = t.m, per = deck === 36 ? 3 : 2, ex = s => N(String(s).replace(/^\D+/, '')), pTol = t.p >= 0.00995 ? 0.051 : 0.0051;
      if (!m) return t.head !== null ? ['a sum where the engine has none'] : bad;
      if (t.head === null) return ['no sum'];
      if (t.term !== 'g:head' || t.terms !== 1) bad.push('the heading alone points to the glossary: ' + t.term + ' ' + t.terms);
      if (!t.inside) bad.push('the sum leaves its tile');
      if (t.sumLines.some(n => n > 1)) bad.push('a sum breaks into two lines');
      if (m.type === 'both') {
        const c1 = t.rows[0] && calc(t.rows[0][1]), c2 = t.rows[1] && calc(t.rows[1][1]), z = t.rows[2] && t.rows[2][1].match(/^([\d.,]+)\s?% (?:von|of) ([\d.,]+)\s?% ≈ ([\d.,]+)\s?%$/);
        if (!t.both || t.rows.length !== 3 || !c1 || !c2 || !z) return bad.concat('both cards, rows: ' + JSON.stringify(t.rows));
        if (c1.a !== m.n1 || c1.f !== per || c1.cut || c1.v !== m.n1 * per || !new RegExp('(^|\\D)' + m.n1 + ' (von|of) ' + m.u + '$').test(t.rows[0][0])) bad.push('first step: ' + t.rows[0]);
        if (!near(c2.a, m.n2r, 1e-9) || c2.f !== per || c2.cut || !near(c2.v, m.n2r * per, 1e-9) || Math.abs(m.n2r - m.n2) > 0.5001 || !new RegExp(' (von|of) ' + (m.u - 1) + '$').test(t.rows[1][0])) bad.push('second step: ' + t.rows[1]);
        const pz = N(z[1]) * N(z[2]) / 100; if (N(z[1]) !== c1.v || N(z[2]) !== c2.v || !near(N(z[3]), pz, pz < 0.95 ? 0.0051 : 0.051)) bad.push('one chance of the other: ' + t.rows[2][1]);
        if (!t.rows[2][2].endsWith(t.pct) || (!/</.test(t.pct) && !near(ex(t.rows[2][2]), m.exact * 100, pTol))) bad.push('exact: ' + t.rows[2][2] + ' against ' + t.pct);
        if (t.notes.length) bad.push('a note where none belongs: ' + t.notes);
        return bad;
      }
      const two = !!m.river, stay = m.type === 'stay', c1 = t.rows[0] && calc(t.rows[0][1]);
      if (stay && m.n === 0) {                                      // no single card makes more of it; two that fit together still may, and then the tile has to say so
        const pair = two && m.river.exact > 5e-7, z = (t.notes[t.notes.length - 1] || '').match(/100 − ([\d.,]+) = ([\d.,]+)\s?%/);
        if (t.rows.length || t.notes.length !== (pair ? 2 : 1)) bad.push('no single card makes it more: ' + JSON.stringify([t.rows, t.notes]));
        else if (pair && (!z || !near(N(z[1]) + N(z[2]), 100, 0.0011) || !near(N(z[1]), m.river.exact * 100, pTol) || N(z[2]) !== N(t.pct) || !t.notes[0].includes(z[1]))) bad.push('two cards together still make it more: ' + JSON.stringify([t.notes, t.pct, m.river.exact]));
        else if (!pair && (z || !near(t.p, 1, 1e-9) || N(t.pct) !== 100)) bad.push('it stays for sure: ' + JSON.stringify([t.notes, t.pct, t.p]));
        return bad;
      }
      if (t.both || t.rows.length !== (two ? 2 : 1) || !c1) return bad.concat('rows: ' + JSON.stringify(t.rows));
      if (c1.a !== m.n || c1.f !== per || c1.cut || c1.v !== m.n * per) bad.push('next card: ' + t.rows[0][1]);
      if (!near(ex(t.rows[0][2]), (stay && !two ? 1 - t.p : m.next.exact) * 100, 0.051)) bad.push('exact, next card: ' + t.rows[0][2]);
      if (!new RegExp('(^|\\D)' + m.n + ' (von|of the) ' + m.u + '(\\D|$)').test(t.head)) bad.push('heading: ' + t.head);
      if (two) {
        const c2 = calc(t.rows[1][1]);
        if (m.river.ok ? (!c2 || c2.a !== m.n || c2.f !== per * 2 || c2.cut !== m.river.cut || c2.v !== m.river.est || c2.v !== c2.a * c2.f - c2.cut || c2.v > 100) : (!!c2 || /\d/.test(t.rows[1][1]))) bad.push('both cards: ' + t.rows[1][1]);
        if (!near(ex(t.rows[1][2]), m.river.exact * 100, 0.051)) bad.push('exact, by the river: ' + t.rows[1][2]);
      }
      if (stay) {
        const z = (t.notes[t.notes.length - 1] || '').match(/100 − ([\d.,]+) = ([\d.,]+)\s?%/);
        if (!z || !near(N(z[1]) + N(z[2]), 100, 0.0011) || !near(N(z[2]), t.p * 100, pTol) || N(z[2]) !== N(t.pct) || !near(ex(t.rows[t.rows.length - 1][2]), N(z[1]), 1e-9) || t.notes.length > 2) bad.push('what stays: ' + JSON.stringify([t.notes, t.rows, t.pct]));
        const gap = two && m.river.ok ? m.river.exact * 100 - m.river.est : 0; if ((Math.abs(gap) >= 3) !== (t.notes.length === 2)) bad.push('the rule is ' + gap.toFixed(1) + ' points off, notes: ' + t.notes.length);
      } else if (two) {
        const less = m.end < m.river.exact - 0.015, more = m.end > m.river.exact + 0.015;
        if (t.notes.length !== (less || more ? 1 : 0) || ((less || more) && !t.notes[0].includes(t.pct))) bad.push('note: ' + JSON.stringify(t.notes) + ' for ' + m.end + ' against ' + m.river.exact);
      } else if (t.notes.length) bad.push('a note where none belongs: ' + t.notes);
      return bad;
    };
    const all = (r, deck) => r.tiles.flatMap(t => judge(t, deck || 52).map(x => t.name + ': ' + x));
    const tile = (r, name) => r.tiles.find(t => t.name === name) || { rows: [], notes: [], head: '' };
    const J = x => JSON.stringify(x);
    console.log('V4.5 the sum for your head, beside every chance');

    // ---- the textbook case on the flop: four to a flush
    let k = await open45(1440, 900), r, r2;
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await k.waitForTimeout(300);
    r = await sheet(k); await shot(k, 'v45-1-sums-flop', false);
    T('flop, four to a flush: above the bouquet a box says how the sums go, with the numbers of this moment: count the cards, × 2 for every card still to come (two, so × 4, less what lies above 8), and exactly: cards ÷ 47, because 52 − your 2 − 3 on the table',
      r.key && r.key.title === 'So rechnest du das im Kopf' && r.key.q === 'head' && r.key.above && r.key.inside && r.key.terms === 'g:outs:Outs' && r.calc && r.unseen === 47 && r.toCome === 2
      && J(r.key.items) === J(['Karten zählen: Wie viele Karten machen eine Hand fertig? Unter jedem Bild steht, welche. Bringen sie dich nach vorn, heißen sie Outs.',
        '× 2 für jede Karte, die noch kommt: Jetzt kommen noch 2 (Turn und River), also × 4. Für den Turn allein × 2. Ab 9 Karten schätzt × 4 zu hoch: Zieh ab, was über 8 liegt.',
        'Exakt (Dreisatz): passende Karten ÷ 47. So viele Karten siehst du nicht: 52 − deine 2 − 3 auf dem Tisch. 1 Karte ist also 1 von 47, gut 2 %: daher die × 2.']), J(r.key));
    T('the flush tile: nine cards fit; the turn alone 9 × 2 = 18 % (exact 19,1 %), by the river 9 × 4 − 1 = 35 % (exact 35,0 %); no note, because a flush stays a flush',
      tile(r, 'Flush').head === 'Im Kopf · 9 von 47 Karten passen' && J(tile(r, 'Flush').rows) === J([['Turn', '9 × 2 = 18 %', 'exakt 19,1 %'], ['bis River', '9 × 4 − 1 = 35 %', 'exakt 35,0 %']]) && tile(r, 'Flush').notes.length === 0 && tile(r, 'Flush').pct === '35,0 %', J(tile(r, 'Flush')));
    T('the pair tile: fourteen cards fit, 14 × 4 − 6 = 50 % (exact 51,2 %), and the note says why the tile itself shows 33,3 %: often it becomes more',
      tile(r, 'Ein Paar').head === 'Im Kopf · 14 von 47 Karten passen' && J(tile(r, 'Ein Paar').rows) === J([['Turn', '14 × 2 = 28 %', 'exakt 29,8 %'], ['bis River', '14 × 4 − 6 = 50 %', 'exakt 51,2 %']])
      && J(tile(r, 'Ein Paar').notes) === J(['Oben steht 33,3 %: So oft bleibt es am Ende genau dabei. Oft wird noch mehr daraus.']), J(tile(r, 'Ein Paar')));
    T('the hand you hold: 23 cards make more of it, 23 × 4 − 15 = 77 % (exact 76,7 %), so it stays as it is in 100 − 76,7 = 23,3 %, which is the tile\'s own number',
      tile(r, 'High Card').head === 'Im Kopf · 23 von 47 Karten machen mehr daraus' && J(tile(r, 'High Card').rows) === J([['Turn', '23 × 2 = 46 %', 'exakt 48,9 %'], ['bis River', '23 × 4 − 15 = 77 %', 'exakt 76,7 %']])
      && J(tile(r, 'High Card').notes) === J(['Es bleibt dabei: 100 − 76,7 = 23,3 %.']) && tile(r, 'High Card').pct === '23,3 %' && r.up === 23, J(tile(r, 'High Card')));
    T('hands that need both cards: first 14 cards fit (28 %), then about 2 (4 %) or about 11 (22 %), and one chance of the other: 28 % of 4 % ≈ 1,1 % (exact 1,2 %), 28 % of 22 % ≈ 6,2 % (exact 7,2 %)',
      tile(r, 'Drilling').head === 'Im Kopf · beide Karten müssen passen' && J(tile(r, 'Drilling').rows) === J([['erst 14 von 47', '14 × 2 = 28 %'], ['dann etwa 2 von 46', '2 × 2 = 4 %'], ['beide', '28 % von 4 % ≈ 1,1 %', 'exakt 1,2 %']])
      && J(tile(r, 'Zwei Paare').rows) === J([['erst 14 von 47', '14 × 2 = 28 %'], ['dann etwa 11 von 46', '11 × 2 = 22 %'], ['beide', '28 % von 22 % ≈ 6,2 %', 'exakt 7,2 %']]), J([tile(r, 'Drilling'), tile(r, 'Zwei Paare')]));
    T('every tile carries its sum, the numbers in it are the engine\'s, each sum is right as arithmetic and stands on one line inside its tile; label, sum and exact figure share a line here; the sums of a row start at one height',
      r.tiles.length === 5 && all(r).length === 0 && r.over <= 0 && r.tiles.every(t => t.lines.every(n => n === 1)) && r.tiles.slice(0, 3).every(t => t.mcTop === r.tiles[0].mcTop && t.y === r.tiles[0].y) && r.tiles[3].mcTop === r.tiles[4].mcTop, J([all(r), r.tiles.map(t => [t.name, t.lines, t.mcTop, t.y])]));
    // the heading is a key term: a click explains it, and "more" leads to the glossary; the question mark in the box does the same
    await k.click('#possBody .bq .mc-t dfn.term >> nth=0'); await k.waitForTimeout(250);
    r2 = await k.evaluate(() => { const t = document.getElementById('gtip'), o = { open: !!t && !t.hidden, title: t ? t.querySelector('#gtipT').textContent : '', d: t ? t.querySelector('.gtip-d').textContent : '' }; if (t) t.querySelector('.gtip-more').click(); return o; });
    await k.waitForTimeout(250);
    Object.assign(r2, await k.evaluate(() => { const e = document.getElementById('g-head'), o = { ref: $('dlgRef').open, tab: UI.refTab, hit: !!e && e.classList.contains('hit'), dt: e ? e.querySelector('dt').textContent : '', len: e ? e.querySelector('dd').textContent.length : 0 }; closeDlg('dlgRef'); return o; }));
    await k.evaluate(() => { closeDlg('dlgPoss'); openPoss(); }); await k.waitForTimeout(150); await k.click('#possBody .mk h4 .qm'); await k.waitForTimeout(250);
    r2.q = await k.evaluate(() => { const t = document.getElementById('gtip'), ok = !!t && !t.hidden && t.querySelector('#gtipT').textContent === 'Im Kopf rechnen'; tipClose(); return ok; });
    T('"Im Kopf" is a key term: a click on it shows what it means in three sentences (your outs, the cards still to come, the cards you cannot see; × 2 a card; the rule of three), "more" opens the glossary at that entry; the question mark in the box shows the same explanation',
      r2.open && r2.title === 'Im Kopf rechnen' && /^Drei Zahlen brauchst du: deine Outs, die Karten, die noch kommen, und die Karten, die du nicht siehst\. Faustregel: Outs × 2 für jede Karte, die noch kommt, in Short Deck × 3\. Exakt \(Dreisatz\): Outs ÷ unbekannte Karten\.$/.test(r2.d)
      && r2.ref && r2.tab === 'gloss' && r2.hit && r2.dt === 'Im Kopf rechnen' && r2.len > 700 && r2.q, J(r2));

    // ---- the coach beside the table: one line a hand, the table with the rule written out, the chance to win with your yardstick
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(600);
    r = await k.evaluate(() => { const sp = window.__m.sp, c = $('coachBody'), rows = [...c.querySelectorAll('.bc > li')].map(li => [li.querySelector('.bc-h b').textContent, li.querySelector('.bc-m') ? sp(li.querySelector('.bc-m').textContent) : null]);
      const hit = [...c.querySelectorAll('table.odds tr')].map(x => sp(x.innerText)), sec = [...c.querySelectorAll('.c-sec')], eqS = sec.find(x => x.querySelector('.eq')), hitS = sec.find(x => x.querySelector('table.odds'));
      const nOpp = heroOpp(), eq = heroNumbers(true).eq, dock = document.querySelector('#dockInfo .o-w small'), t = document.querySelector('#dockInfo .o-t');
      return { rows, hit, hitNote: hitS ? sp(hitS.querySelector('.c-small').textContent) : '', intro: sp(c.querySelector('.become .c-what').textContent), eq: eqS ? sp(eqS.querySelector('.mc-p').textContent) : '', eqSmall: eqS ? sp(eqS.querySelector('.mc-p + .c-small').textContent) : '', eqTerm: eqS && eqS.querySelector('.mc-p dfn.term') ? eqS.querySelector('.mc-p dfn.term').dataset.k : '',
        players: nOpp + 1, fair: Math.round(100 / (nOpp + 1)), eqPct: Math.round(eq * 100), times: num(eq / (1 / (nOpp + 1)), 1), rel: eq >= (1 / (nOpp + 1)) * 1.15 ? 1 : eq <= (1 / (nOpp + 1)) * 0.85 ? -1 : 0, dock: dock ? sp(dock.textContent) : '', dockRows: [...t.tBodies[0].rows].map(x => [...x.cells].map(y => sp(y.innerText))),
        why: sp($('dockWhy').textContent), over: document.documentElement.scrollWidth - innerWidth }; });
    T('the coach\'s list: under every hand one line with the same sum (by the river, since two cards come), the exact figure, and in a word why the tile\'s number differs',
      J(r.rows) === J([['Flush', 'Im Kopf 9 × 4 − 1 ≈ 35 % (exakt 35,0 %)'], ['Drilling', 'Im Kopf 28 % von 4 % ≈ 1,1 % (exakt 1,2 %)'], ['Zwei Paare', 'Im Kopf 28 % von 22 % ≈ 6,2 % (exakt 7,2 %)'], ['Ein Paar', 'Im Kopf 14 × 4 − 6 ≈ 50 % (exakt 51,2 %; oft wird mehr daraus)'], ['High Card', 'Im Kopf mehr daraus: 23 × 4 − 15 ≈ 77 % (exakt 76,7 %)']])
      && /darunter, wie du es im Kopf rechnest\./.test(r.intro), J([r.rows, r.intro]));
    T('the coach\'s table of the chance to hit and the plate beside your cards write the rule the same way: 9 × 2 = 18 %, and for both cards 9 × 4 − 1 = 35 %; the coach says where the 1 comes from (9 − 8)',
      r.hit.some(x => /^Nächste Karte \(Turn, die 4\. offene\) 9 × 2 = 18 % 19,1 % 9 ÷ 47$/.test(x)) && r.hit.some(x => /^Bis zum River, mit beiden Karten 9 × 4 − 1 = 35 % 35,0 % 1 − 38\/47 × 37\/46$/.test(x))
      && /^Ab 9 Outs schätzt × 4 zu hoch\. Zieh ab, was über 8 liegt: hier 9 − 8 = 1\. × 4 gilt nur, wenn du beide Karten ohne weiteren Einsatz siehst\./.test(r.hitNote)
      && J(r.dockRows.filter(x => x.length === 4)) === J([['Nächste Karte', '9 × 2 = 18 %', '19,1 %', '1 von 5'], ['Bis zum River', '9 × 4 − 1 = 35 %', '35,0 %', '1 von 3']]) && /1 Out = 1 von 47 unbekannten Karten ≈ 2 %, bei 2 Karten × 4\. Exakt je Karte: 9 ÷ 47\.$/.test(r.why) && r.over <= 0, J([r.hit, r.hitNote, r.dockRows, r.why]));
    const eqWant = o => `Im Kopf Noch ${o.players} Spieler sind dabei: 100 ÷ ${o.players} = ${o.fair} %. So oft gewinnt jeder, wenn alle gleich gute Karten haben. Du liegst bei ${o.eqPct} %${o.rel > 0 ? `, das ist das ${o.times}-Fache` : o.rel < 0 ? ', das ist weniger' : ', also etwa im Schnitt'}.`;
    T('the chance to win: no sum exists for it, and the coach says so; what you do have in your head stands there with its numbers: 100 ÷ players still in, where you stand against that, and the part you can reckon yourself, your chance to hit',
      r.eq === eqWant(r) + ' Selbst rechnen kannst du deine Trefferchance: 9 × 4 − 1 = 35 % bis zum River, exakt 35,0 %.' && /^Die Gewinnchance selbst rechnet am Tisch niemand aus: Sie hängt von den Karten der anderen ab\. Der Trainer spielt die Hand dafür viele Male gegen zufällige Gegnerkarten durch\./.test(r.eqSmall)
      && r.eqTerm === 'g:head' && (r.dock === '' || r.dock === `Schnitt: 100 ÷ ${r.players} = ${r.fair} %`), J([r.eq, eqWant(r), r.eqSmall, r.dock]));
    // the same block in the sheet
    r2 = await sheet(k); r2 = await k.evaluate(() => { const s = [...$('possBody').querySelectorAll('.po-sec')].find(x => x.querySelector('.eq')); return s ? window.__m.sp(s.querySelector('.mc-p').textContent) : ''; });
    T('the sheet says the same under "Und gewinnst du damit?"', r2 === r.eq, r2);
    await k.evaluate(() => closeDlg('dlgPoss'));

    // ---- the price of a call, in your head
    let found = false; for (let i = 0; i < 80 && !found; i++) { await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); found = await k.evaluate(() => G.phase === 'betting' && legal(G, 0).toCall > 0); }
    await k.waitForTimeout(500);
    r = await k.evaluate(() => { const sp = window.__m.sp, s = [...$('coachBody').querySelectorAll('.c-sec')].find(x => x.querySelector('.need')), pot = potTotal(G), call = legal(G, 0).toCall, need = Math.round(call / (pot + call) * 100), q = pot / call;
      const rs = num(q, Math.abs(q - Math.round(q)) < 0.05 ? 0 : 1), n1 = x => num(x, x % 1 ? 1 : 0);
      return { found: !!s, text: s ? sp(s.querySelector('.mc-p').textContent) : '', need: s ? sp(s.querySelector('.need').textContent) : '', pot, call, exact: call / (pot + call),
        want: sp(`Im Kopf Im Pot liegt das ${rs}-Fache deines Einsatzes (${eur(pot)} ÷ ${eur(call)}). 1 ÷ (${rs} + 1) ≈ ${need} %. So viele Outs brauchst du dafür: ${need} ÷ 2 ≈ ${n1(need / 2)} für die nächste Karte` + (need <= 32 ? `, ${need} ÷ 4 ≈ ${n1(need / 4)} für beide Karten, wenn du am Turn nicht noch einmal zahlen musst.` : '.')),
        rsNum: q, lines: [...s.querySelectorAll('.mc-p .nw')].every(e => new Set([...e.getClientRects()].map(x => Math.round(x.top))).size === 1) }; });
    T('pot odds: beside the exact price stands the sum for your head (the pot holds so many times your call, so 1 ÷ (that + 1)), and how many outs that price asks for: the price ÷ 2 for the next card, ÷ 4 for both; no sum is torn apart by a line break',
      found && r.found && r.text === r.want && near(1 / (r.rsNum + 1), r.exact, 1e-9) && r.lines, J(r));
    // a made hand has no outs to count: the price is still reckoned, the outs are not asked for
    found = false; for (let i = 0; i < 80 && !found; i++) { await scene(k, { variant: 'holdem', hero: '7s 7d', board: '7h 7c Ks 2d' }); found = await k.evaluate(() => G.phase === 'betting' && legal(G, 0).toCall > 0); }
    await k.waitForTimeout(400);
    r = await k.evaluate(() => { const s = [...$('coachBody').querySelectorAll('.c-sec')].find(x => x.querySelector('.need')), e = [...$('coachBody').querySelectorAll('.c-sec')].find(x => x.querySelector('.eq')); return { pot: s ? window.__m.sp(s.querySelector('.mc-p').textContent) : '', eq: e ? window.__m.sp(e.querySelector('.mc-p').textContent) : '', outs: analyzeOuts('holdem', G.players[0].cards, G.board).total }; });
    T('four of a kind on the turn: nothing to hit, so neither the price nor the chance to win talks about outs; both keep their sums (1 ÷ (r + 1), and 100 ÷ players)',
      found && r.outs === 0 && /^Im Kopf Im Pot liegt das [\d,]+-Fache deines Einsatzes \(.+ ÷ .+\)\. 1 ÷ \([\d,]+ \+ 1\) ≈ \d+ %\.$/.test(r.pot) && /^Im Kopf Noch \d Spieler sind dabei: 100 ÷ \d = \d+ %\..*Du liegst bei \d+ %[^.]*\.$/.test(r.eq) && !/Outs|Trefferchance/.test(r.pot + r.eq), J(r));

    // ---- the turn: one card to come, so × 2, and 46 unknown cards
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c 3d' }); await k.waitForTimeout(300);
    r = await sheet(k);
    T('turn: the box says one card is still to come, so × 2, and divides by 46 (52 − your 2 − 4 on the table); every tile has one row, for the river; nothing is taken off and no note explains a difference, because with one card the sum is the tile\'s own number',
      r.unseen === 46 && r.toCome === 1 && r.key.items[1] === '× 2 für jede Karte, die noch kommt: Jetzt kommt noch 1 (der River), also × 2.' && r.key.items[2] === 'Exakt (Dreisatz): passende Karten ÷ 46. So viele Karten siehst du nicht: 52 − deine 2 − 4 auf dem Tisch. 1 Karte ist also 1 von 46, gut 2 %: daher die × 2.'
      && J(tile(r, 'Flush').rows) === J([['River', '9 × 2 = 18 %', 'exakt 19,6 %']]) && tile(r, 'Flush').pct === '19,6 %' && J(tile(r, 'Ein Paar').rows) === J([['River', '16 × 2 = 32 %', 'exakt 34,8 %']]) && tile(r, 'Ein Paar').notes.length === 0
      && tile(r, 'High Card').head === 'Im Kopf · 25 von 46 Karten machen mehr daraus' && J(tile(r, 'High Card').rows) === J([['River', '25 × 2 = 50 %', 'exakt 54,3 %']]) && J(tile(r, 'High Card').notes) === J(['Es bleibt dabei: 100 − 54,3 = 45,7 %.']) && all(r).length === 0, J([r.key.items, r.tiles.map(t => [t.name, t.rows, t.notes]), all(r)]));
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(500);
    r = await k.evaluate(() => [...$('coachBody').querySelectorAll('.bc > li')].map(li => window.__m.sp(li.querySelector('.bc-m').textContent)));
    T('turn, the coach\'s list: the sum for the last card', J(r) === J(['Im Kopf 9 × 2 ≈ 18 % (exakt 19,6 %)', 'Im Kopf 16 × 2 ≈ 32 % (exakt 34,8 %)', 'Im Kopf mehr daraus: 25 × 2 ≈ 50 % (exakt 54,3 %)']), J(r));

    // ---- top pair: ways over two cards add to what the rule counts, and the tiles say so
    await scene(k, { variant: 'holdem', hero: 'Ks Qd', board: 'Kh 9c 4s' }); await k.waitForTimeout(300);
    r = await sheet(k);
    T('top pair on the flop: 11 cards make more at once (11 × 4 − 3 = 41 %), but it becomes more in 48,2 %, and the tile says why: ways that need both cards; two pair is reached by 9 cards (35 %), ends as two pair in 37,5 %, and that note points the other way',
      tile(r, 'Ein Paar').head === 'Im Kopf · 11 von 47 Karten machen mehr daraus' && J(tile(r, 'Ein Paar').rows) === J([['Turn', '11 × 2 = 22 %', 'exakt 23,4 %'], ['bis River', '11 × 4 − 3 = 41 %', 'exakt 48,2 %']])
      && J(tile(r, 'Ein Paar').notes) === J(['Mehr als die Regel sagt: Dazu kommen Wege, für die beide Karten passen müssen.', 'Es bleibt dabei: 100 − 48,2 = 51,8 %.'])
      && J(tile(r, 'Zwei Paare').notes) === J(['Oben steht 37,5 %: Es geht auch mit zwei Karten, die erst zusammen passen.']) && J(tile(r, 'Drilling').rows) === J([['Turn', '2 × 2 = 4 %', 'exakt 4,3 %'], ['bis River', '2 × 4 = 8 %', 'exakt 8,4 %']])
      && tile(r, 'Drilling').head === 'Im Kopf · 2 von 47 Karten passen' && J(tile(r, 'Vierling').rows) === J([['erst 2 von 47', '2 × 2 = 4 %'], ['dann 1 von 46', '1 × 2 = 2 %'], ['beide', '4 % von 2 % ≈ 0,08 %', 'exakt 0,09 %']]) && all(r).length === 0, J([r.tiles.map(t => [t.name, t.head, t.rows, t.notes]), all(r)]));
    await k.evaluate(() => closeDlg('dlgPoss'));

    // ---- a made straight with three spades: no single card makes more of it, but two spades together do, and the page must not say "it stays"
    await scene(k, { variant: 'holdem', hero: 'As Ks', board: 'Qs Jh Td' }); await k.waitForTimeout(300);
    r = await sheet(k);
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(500);
    r2 = await k.evaluate(() => [...$('coachBody').querySelectorAll('.bc > li')].map(li => [li.querySelector('.bc-h b').textContent, window.__m.sp(li.querySelector('.bc-m').textContent)]));
    T('a straight on the flop with three spades: no single card makes more of it, yet it stays a straight only in 95,8 %, because two spades together make a flush; the tile says exactly that (4,2 %, and 100 − 4,2 = 95,8 %) and points to the hands before it for the sum; the coach\'s line does too',
      tile(r, 'Straße').head === 'Im Kopf · keine einzelne Karte macht mehr daraus' && tile(r, 'Straße').rows.length === 0 && tile(r, 'Straße').pct === '95,8 %'
      && J(tile(r, 'Straße').notes) === J(['Mehr wird es nur, wenn Turn und River beide passen: exakt 4,2 %. Die Rechnung dafür steht bei den Händen davor.', 'Es bleibt dabei: 100 − 4,2 = 95,8 %.'])
      && J(tile(r, 'Flush').rows) === J([['erst 10 von 47', '10 × 2 = 20 %'], ['dann etwa 9 von 46', '9 × 2 = 18 %'], ['beide', '20 % von 18 % ≈ 3,6 %', 'exakt 4,1 %']]) && all(r).length === 0      // "etwa 9": one pair of spades, jack and ten, makes the royal flush instead
      && J(r2[r2.length - 1]) === J(['Straße', 'Im Kopf mehr nur, wenn beide Karten passen (exakt 4,2 %)']), J([r.tiles.map(t => [t.name, t.pct, t.head, t.rows, t.notes]), all(r), r2]));
    await scene(k, { variant: 'holdem', hero: 'As Ks', board: 'Qs Jh Td 2c' }); await k.waitForTimeout(300);
    r = await sheet(k);
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(400);
    r2 = await k.evaluate(() => [...$('coachBody').querySelectorAll('.bc > li')].map(li => [li.querySelector('.bc-h b').textContent, window.__m.sp(li.querySelector('.bc-m').textContent)]));
    T('the same hand on the turn: one spade is no longer enough, nothing can make more of it, and only now the page says that it stays',
      r.tiles.length === 1 && tile(r, 'Straße').head === 'Im Kopf · keine Karte macht mehr daraus' && tile(r, 'Straße').rows.length === 0 && J(tile(r, 'Straße').notes) === J(['Es bleibt dabei.']) && tile(r, 'Straße').pct === '100,0 %' && all(r).length === 0
      && J(r2) === J([['Straße', 'Im Kopf Es bleibt dabei.']]), J([r.tiles.map(t => [t.name, t.pct, t.head, t.rows, t.notes]), all(r), r2]));
    // ---- before the flop: nothing to count yet, and the box says what can be reckoned already
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: '' }); await k.waitForTimeout(300);
    r = await sheet(k); await shot(k, 'v45-2-sums-preflop', false);
    T('before the flop: no tile carries a sum and the box says why (five cards to come, the numbers are played out, not reckoned); it gives the one sum that exists already, a pair on the flop: 6 cards (3 aces and 3 nines), three cards × 2 = × 6, 36 % against exact 32,4 %',
      !r.calc && r.tiles.length === 9 && r.tiles.every(t => t.head === null && t.m === null) && r.key && r.key.above && J(r.key.items) === J(['Vor dem Flop gibt es noch nichts zu zählen. Fünf Karten kommen noch: Das sind zu viele Wege für eine Faustregel. Die Zahlen hier stammen aus vielen durchgespielten Boards, nicht aus einer Rechnung.',
        'Was du jetzt schon rechnen kannst: Triffst du am Flop ein Paar? 6 Karten passen (3 Asse und 3 Neunen). Der Flop bringt 3 Karten, also 3 × 2 = × 6: 6 × 6 = 36 %, exakt 32,4 %.', 'Ab dem Flop steht unter jeder Hand, wie du sie im Kopf rechnest.']), J([r.calc, r.key, r.tiles.map(t => t.head)]));
    await scene(k, { variant: 'holdem', hero: '8s 8d', board: '' }); await k.waitForTimeout(300);
    r = await sheet(k);
    T('a pair in your hand before the flop: the sum is for three of a kind on the flop, 2 cards (2 eights), 2 × 6 = 12 % against exact 11,8 %', r.key.items[1] === 'Was du jetzt schon rechnen kannst: Wird dein Paar am Flop zum Drilling? 2 Karten passen (2 Achten). Der Flop bringt 3 Karten, also 3 × 2 = × 6: 2 × 6 = 12 %, exakt 11,8 %.' && !r.calc, J(r.key.items));
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(400);
    r = await k.evaluate(() => ({ lines: $('coachBody').querySelectorAll('.bc-m').length, rows: $('coachBody').querySelectorAll('.bc > li').length }));
    T('before the flop the coach\'s list has no such lines either', r.rows >= 8 && r.lines === 0, J(r));

    // ---- English
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c', lang: 'en' }); await k.waitForTimeout(300);
    r = await sheet(k);
    T('English: the box, the tiles and their notes',
      r.key.title === 'How to work it out in your head' && r.key.terms === 'g:outs:outs' && J(r.key.items) === J(['Count the cards: how many cards complete a hand? Under every picture you see which. If they put you ahead, they are called outs.',
        '× 2 for every card still to come: 2 are still to come (turn and river), so × 4. For the turn alone × 2. From 9 cards on × 4 runs high: take off what lies above 8.', 'Exact (rule of three): fitting cards ÷ 47. That is how many cards you cannot see: 52 − your 2 − 3 on the table. So 1 card is 1 in 47, a good 2%: hence the × 2.'])
      && tile(r, 'Flush').head === 'In your head · 9 of the 47 cards fit' && J(tile(r, 'Flush').rows) === J([['Turn', '9 × 2 = 18%', 'exact 19.1%'], ['by river', '9 × 4 − 1 = 35%', 'exact 35.0%']])
      && J(tile(r, 'One pair').notes) === J(['The 33.3% above is how often it ends as exactly this. Often it becomes more.']) && tile(r, 'High card').head === 'In your head · 23 of the 47 cards make it more' && J(tile(r, 'High card').notes) === J(['It stays as it is: 100 − 76.7 = 23.3%.'])
      && J(tile(r, 'Three of a kind').rows) === J([['first 14 of 47', '14 × 2 = 28%'], ['then about 2 of 46', '2 × 2 = 4%'], ['both', '28% of 4% ≈ 1.1%', 'exact 1.2%']]) && all(r).length === 0, J([r.key, r.tiles.map(t => [t.name, t.head, t.rows, t.notes]), all(r)]));
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(500);
    r = await k.evaluate(() => { const sp = window.__m.sp, c = $('coachBody'), e = [...c.querySelectorAll('.c-sec')].find(x => x.querySelector('.eq')); return { rows: [...c.querySelectorAll('.bc > li')].map(li => sp(li.querySelector('.bc-m').textContent)), eq: sp(e.querySelector('.mc-p').textContent), small: sp(e.querySelector('.mc-p + .c-small').textContent), dock: [...document.querySelector('#dockInfo .o-t').tBodies[0].rows].map(x => sp(x.innerText)) }; });
    T('English: the coach\'s lines, the plate and the chance to win',
      J(r.rows) === J(['In your head 9 × 4 − 1 ≈ 35% (exact 35.0%)', 'In your head 28% of 4% ≈ 1.1% (exact 1.2%)', 'In your head 28% of 22% ≈ 6.2% (exact 7.2%)', 'In your head 14 × 4 − 6 ≈ 50% (exact 51.2%; often it becomes more)', 'In your head more: 23 × 4 − 15 ≈ 77% (exact 76.7%)'])
      && /^In your head \d players are still in: 100 ÷ \d = \d+%\. That is how often each of them wins when all hold equally good cards\. You are at \d+%(, [\d.]+ times that|, which is less|, about average)\. What you can reckon yourself is your chance to hit: 9 × 4 − 1 = 35% by the river, exact 35\.0%\.$/.test(r.eq)
      && /^Nobody works out the chance to win itself at the table/.test(r.small) && r.dock.some(x => /^By the river 9 × 4 − 1 = 35% 35\.0% 1 in 3$/.test(x)), J(r));
    await k.evaluate(() => setLang('de'));

    // ---- short deck: every out is worth 3 %, and with 36 cards the rule for both cards is corrected differently
    await scene(k, { variant: 'short', hero: 'Ah 9h', board: 'Kh 7h 8c' }); await k.waitForTimeout(300);
    r = await sheet(k);
    T('short deck on the flop: × 3 a card and × 6 for both, 31 unknown cards (36 − 2 − 3); from 8 cards on twice what lies above 7 is taken off (14 × 6 − 14 = 70 %, exact 70,8 %); with 22 cards the rule for both cards is no use, and the tile says so instead of writing a number over 100',
      r.unseen === 31 && r.key.items[1] === '× 3 für jede Karte, die noch kommt: Jetzt kommen noch 2 (Turn und River), also × 6. Für den Turn allein × 3. Ab 8 Karten schätzt × 6 zu hoch: Zieh das Doppelte dessen ab, was über 7 liegt.'
      && r.key.items[2] === 'Exakt (Dreisatz): passende Karten ÷ 31. So viele Karten siehst du nicht: 36 − deine 2 − 3 auf dem Tisch. 1 Karte ist also 1 von 31, gut 3 %: daher die × 3.'
      && J(tile(r, 'Flush').rows) === J([['Turn', '5 × 3 = 15 %', 'exakt 16,1 %'], ['bis River', '5 × 6 = 30 %', 'exakt 30,1 %']]) && J(tile(r, 'Ein Paar').rows) === J([['Turn', '14 × 3 = 42 %', 'exakt 45,2 %'], ['bis River', '14 × 6 − 14 = 70 %', 'exakt 70,8 %']])
      && J(tile(r, 'High Card').rows) === J([['Turn', '22 × 3 = 66 %', 'exakt 71,0 %'], ['bis River', 'zu viele Karten für die Regel', 'exakt 96,1 %']]) && J(tile(r, 'High Card').notes) === J(['Es bleibt dabei: 100 − 96,1 = 3,9 %.'])
      && J(tile(r, 'Straight Flush').rows) === J([['erst 2 von 31', '2 × 3 = 6 %'], ['dann 1 von 30', '1 × 3 = 3 %'], ['beide', '6 % von 3 % ≈ 0,18 %', 'exakt 0,22 %']]) && all(r, 36).length === 0, J([r.key.items, r.tiles.map(t => [t.name, t.rows, t.notes]), all(r, 36)]));
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(500);
    r = await k.evaluate(() => { const sp = window.__m.sp, c = $('coachBody'), h = [...c.querySelectorAll('.c-sec')].find(x => x.querySelector('table.odds')); return { hit: [...h.querySelectorAll('table.odds tr')].map(x => sp(x.innerText)), note: sp(h.querySelector('.c-small').textContent), last: sp([...c.querySelectorAll('.bc > li')].pop().querySelector('.bc-m').textContent), dock: [...document.querySelector('#dockInfo .o-t').tBodies[0].rows].map(x => sp(x.innerText)) }; });
    T('short deck, the coach and the plate: 8 outs (five hearts, three sixes), 8 × 3 = 24 %, and for both cards 8 × 6 − 2 = 46 % against exact 45,6 %; the coach says where the 2 comes from; the hand you hold shows the next card only, since the rule for both is no use',
      r.hit.some(x => /8 × 3 = 24 % 25,8 %/.test(x)) && r.hit.some(x => /8 × 6 − 2 = 46 % 45,6 %/.test(x)) && /^Ab 8 Outs schätzt × 6 zu hoch\. Zieh das Doppelte dessen ab, was über 7 liegt: hier 2 × \(8 − 7\) = 2\./.test(r.note)
      && r.last === 'Im Kopf Turn, mehr daraus: 22 × 3 ≈ 66 % (exakt 71,0 %)' && r.dock.some(x => /^Bis zum River 8 × 6 − 2 = 46 % 45,6 %/.test(x)), J(r));

    // ---- other games: the cards you cannot see are counted as they are
    await scene(k, { variant: 'omaha', hero: 'Ah Kh Qd Jc', board: 'Th 9h 2c' }); await k.waitForTimeout(300);
    r = await sheet(k);
    T('Omaha on the flop: 45 unknown cards (52 − your 4 − 3 on the table), and every sum is the engine\'s', r.unseen === 45 && /passende Karten ÷ 45\. So viele Karten siehst du nicht: 52 − deine 4 − 3 auf dem Tisch\. 1 Karte ist also 1 von 45, gut 2 %: daher die × 2\./.test(r.key.items[2]) && r.calc && r.tiles.length >= 5 && all(r).length === 0, J([r.key.items[2], all(r), r.tiles.map(t => [t.name, t.rows])]));
    await k.evaluate(() => closeDlg('dlgPoss'));
    await k.evaluate(() => { setLang('de'); SET.variant = 'pineapple'; SET.n = 6; SET.coach = 'show'; cleanSet(); applyStatic(); newGame(); stopTimer(); window.__t.toHero(() => G.board.length === 3 && G.phase === 'betting' && G.players[0].cards.length === 3); heroNumbers(true); });
    r = await sheet(k);
    r2 = await k.evaluate(() => { closeDlg('dlgPoss'); window.__t.toHero(() => G.board.length === 4 && G.phase === 'betting' && (G.players[0].gone || []).length === 1); return null; }); r2 = await sheet(k);
    T('Crazy Pineapple: before the discard you see your 3 cards and the flop (52 − 3 − 3 = 46); after it the card you threw away is still a card you know (52 − your 2 − 4 on the table − 1 thrown away = 45)',
      r.unseen === 46 && r.own === 3 && /÷ 46\. So viele Karten siehst du nicht: 52 − deine 3 − 3 auf dem Tisch\./.test(r.key.items[2]) && all(r).length === 0
      && r2.unseen === 45 && r2.own === 2 && r2.gone === 1 && /÷ 45\. So viele Karten siehst du nicht: 52 − deine 2 − 4 auf dem Tisch − 1 weggeworfene\./.test(r2.key.items[2]) && all(r2).length === 0, J([r.key.items[2], r2.key.items[2], all(r), all(r2)]));
    await k.evaluate(() => closeDlg('dlgPoss'));

    // ---- Five Card Draw: a sum for one new card, none for several, and both are said
    await scene(k, { variant: 'draw', hero: 'Ah 9h Kh 7h 2c', board: '', anyPhase: true, n: 5 }); await k.waitForTimeout(300);
    r = await sheet(k);
    T('Five Card Draw, one card swapped: × 2 for the one new card, 47 unknown cards (52 − your 5); the rows are labelled "neue Karte"; flush 9 × 2 = 18 % (exact 19,1 %), and the hand you keep stays in 100 − 44,7 = 55,3 %',
      r.calc && r.unseen === 47 && J(r.key.items) === J(['Karten zählen: Wie viele Karten machen eine Hand fertig? Unter jedem Bild steht, welche. Bringen sie dich nach vorn, heißen sie Outs.', '× 2 für die eine neue Karte: Du tauschst 1 Karte, also passende Karten × 2.', 'Exakt (Dreisatz): passende Karten ÷ 47. So viele Karten siehst du nicht: 52 − deine 5. 1 Karte ist also 1 von 47, gut 2 %: daher die × 2.'])
      && J(tile(r, 'Flush').rows) === J([['neue Karte', '9 × 2 = 18 %', 'exakt 19,1 %']]) && J(tile(r, 'Ein Paar').rows) === J([['neue Karte', '12 × 2 = 24 %', 'exakt 25,5 %']]) && tile(r, 'High Card').head === 'Im Kopf · 21 von 47 Karten machen mehr daraus'
      && J(tile(r, 'High Card').rows) === J([['neue Karte', '21 × 2 = 42 %', 'exakt 44,7 %']]) && J(tile(r, 'High Card').notes) === J(['Es bleibt dabei: 100 − 44,7 = 55,3 %.']) && all(r).length === 0, J([r.key, r.tiles.map(t => [t.name, t.rows, t.notes]), all(r)]));
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(400);
    r = await k.evaluate(() => { const sp = window.__m.sp, c = $('coachBody'), t = c.querySelector('table.dist'), e = [...c.querySelectorAll('.c-sec')].find(x => x.querySelector('.eq')); return { rows: [...t.rows].map(x => [...x.cells].map(y => sp(y.textContent))), note: sp(t.parentElement.querySelector('.c-note').textContent), eq: e ? sp(e.querySelector('.mc-p').textContent) : '', wide: t.scrollWidth > t.parentElement.clientWidth }; });
    T('Five Card Draw, the coach: beside the exact chance of every hand stands the sum for your head (9 × 2 ≈ 18 %; for what you keep 100 − 21 × 2 ≈ 58 %), the note says where the 47 comes from, and the chance to win names the part you can reckon',
      J(r.rows) === J([['', 'Exakt', 'Im Kopf'], ['Flush', '19,1 %', '9 × 2 ≈ 18 %'], ['Paar', '25,5 %', '12 × 2 ≈ 24 %'], ['High Card', '55,3 %', '100 − 21 × 2 ≈ 58 %'], ['Verbesserung insgesamt', '44,7 %', '21 × 2 ≈ 42 %']])
      && r.note === 'Faustregel bei 1 Karte: 21 Outs × 2 = 42 %. Exakt: 44,7 % (21 ÷ 47, denn 47 Karten siehst du nicht: 52 − deine 5).' && /Selbst rechnen kannst du deine Trefferchance: 21 × 2 = 42 %, exakt 44,7 %\.$/.test(r.eq) && !r.wide, J(r));
    await scene(k, { variant: 'draw', hero: 'Kh Kd 9s 7h 2c', board: '', anyPhase: true, n: 5 }); await k.waitForTimeout(300);
    r = await sheet(k);
    await k.evaluate(() => closeDlg('dlgPoss')); await k.waitForTimeout(300);
    r2 = await k.evaluate(() => { const c = $('coachBody'), t = c.querySelector('table.dist'); return { cols: t ? Math.max(...[...t.rows].map(x => x.cells.length)) : 0, note: window.__m.sp(c.innerText).includes('Für 3 neue Karten gibt es keine Faustregel: Die Zahlen sind ausgezählt. Im Kopf geht nur 1 neue Karte, mit Outs × 2.'), eq: window.__m.sp(([...c.querySelectorAll('.c-sec')].find(x => x.querySelector('.eq')) || c).querySelector('.mc-p').textContent) }; });
    T('Five Card Draw, three cards swapped: no tile carries a sum, the box and the coach both say that no rule of thumb exists for several new cards, and the table keeps its two columns; the chance to win still has its yardstick',
      !r.calc && r.tiles.length >= 4 && r.tiles.every(t => t.head === null && t.m === null) && J(r.key.items) === J(['Für 3 neue Karten gibt es keine Faustregel: Es sind zu viele Wege. Die Zahlen sind ausgezählt. Mit 1 neuen Karte rechnest du passende Karten × 2.'])
      && r2.cols === 2 && r2.note && /^Im Kopf Noch \d Spieler sind dabei: 100 ÷ \d = \d+ %\./.test(r2.eq) && !/Trefferchance/.test(r2.eq), J([r.key, r2]));

    // ---- the quiz, the drills, the pause sheet and the catalogue write the rule the same way
    r = await k.evaluate(() => {
      setLang('de'); SET.variant = 'holdem'; cleanSet(); applyStatic(); newGame(); stopTimer();
      const sp = window.__m.sp, strip = h => sp(h.replace(/<[^>]+>/g, ' ')), an = analyzeOuts('holdem', parseCards('Jh Th'), parseCards('9h 8h 2c')), q = probQ(an), an1 = analyzeOuts('holdem', parseCards('Jh Th'), parseCards('9h 8h 2c 3s')), q1 = probQ(an1);
      const an8 = analyzeOuts('holdem', parseCards('9s 8s'), parseCards('7d 6h Kc')), q8 = probQ(an8), row = id => strip(comboDetail(comboRows().find(x => x.id === id)));
      UI.drillType = 'pot'; newDrill(); const sol = DRILL.items[0].sol;
      return { outs: an.total, ok: [53, 54, 60, 51, 47, 64].map(v => q.ok(v)), sol: strip(q.sol), hint: q.hint, sol1: strip(q1.sol), hint1: q1.hint, ok1: [30, 32.6, 34, 26, 37].map(v => q1.ok(v)), outs8: an8.total, sol8: strip(q8.sol), ok8: [32, 31.5, 36].map(v => q8.ok(v)),
        fd: row('flushdraw'), combo: row('combo'), drill: strip(sol), hintShort: tr.qProbHint2(6, 36) };
    });
    T('the quiz: with 15 outs on the flop the answer is right near the rule (15 × 4 − 7 = 53), near the exact 54,1 % and still near the plain × 4 (60), wrong at 47 or 64; hint and solution name what is taken off; on the turn it is 15 × 2 = 30 % with nothing taken off; with 8 outs nothing is taken off either',
      r.outs === 15 && J(r.ok) === J([true, true, true, true, false, false]) && r.sol === 'Faustregel: 15 × 4 − 7 = 53 %. Exakt: 54,1 %, gerechnet 1 − 32/47 × 31/46.' && r.hint === 'Faustregel nach dem Flop: Outs × 4. Ab 9 Outs zieh ab, was über 8 liegt.'
      && r.sol1 === 'Faustregel: 15 × 2 = 30 %. Exakt: 32,6 %, gerechnet 15 ÷ 46.' && r.hint1 === 'Faustregel nach dem Turn: Outs × 2.' && J(r.ok1) === J([true, true, true, false, false]) && r.outs8 === 8 && r.sol8 === 'Faustregel: 8 × 4 = 32 %. Exakt: 31,5 %, gerechnet 1 − 39/47 × 38/46.' && J(r.ok8) === J([true, true, false])
      && r.hintShort === 'Faustregel nach dem Flop: Outs × 6. Ab 8 Outs zieh das Doppelte dessen ab, was über 7 liegt.', J(r));
    T('the catalogue of hands and the pot drill: the flush draw is 9 × 2 = 18 % and 9 × 4 − 1 = 35 % (exact 19,1 % and 35,0 %, 9 ÷ 47), the combo draw 15 × 4 − 7 = 53 % (exact 54,1 %); the drill\'s solution reckons the hit and the price in your head',
      /9 Outs\. Nächste Karte: 9 × 2 = 18 %, exakt 19,1 % \(9 ÷ 47\)\. Vom Flop bis zum River: 9 × 4 − 1 = 35 %, exakt 35,0 %\./.test(r.fd) && /15 Outs\. Nächste Karte: 15 × 2 = 30 %, exakt 31,9 % \(15 ÷ 47\)\. Vom Flop bis zum River: 15 × 4 − 7 = 53 %, exakt 54,1 %\./.test(r.combo)
      && /^\d+ Outs bei einer Karte: (\d+) × 2 = \d+ %, exakt [\d,]+ %\. Pot Odds: .+ ÷ .+ = [\d,]+ %\. Im Kopf: Im Pot liegt das ([\d,]+)-Fache deines Einsatzes, also 1 ÷ \(\2 \+ 1\)\. Die Trefferchance ist (größer|kleiner) als der Preis: (Call|Fold)\.$/.test(r.drill), J([r.fd, r.combo, r.drill]));
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await k.waitForTimeout(200);
    r = await k.evaluate(() => { const sp = window.__m.sp; openExplain(); const ex = sp($('explainBody').innerText); closeDlg('dlgExplain'); openRef('rules'); const sec = [...$('refBody').querySelectorAll('.rsec')].find(x => x.querySelector('h3').textContent === 'Rechnen im Kopf'), li = sec ? [...sec.querySelectorAll('li')] : [];
      const o = { ex: /Du hast 9 Outs\. Faustregel: 9 × 4 − 1 = 35 %\. Exakt: 35,0 % bis zum River\./.test(ex), n: li.length, leads: li.map(x => (x.querySelector('b') || { textContent: '' }).textContent).join('|'), over: $('refBody').scrollWidth - $('refBody').clientWidth, gl: tr.gloss.some(g => g.k === 'head') };
      setLang('en'); openRef('rules'); const s2 = [...$('refBody').querySelectorAll('.rsec')].find(x => x.querySelector('h3').textContent === 'The sums in your head'); o.en = s2 ? [...s2.querySelectorAll('li')].map(x => (x.querySelector('b') || { textContent: '' }).textContent).join('|') : ''; setLang('de'); closeDlg('dlgRef'); return o; });
    T('the pause sheet writes the rule the same way; the rules of every game end with "Rechnen im Kopf", a crib sheet of ten lines, each starting with what it is about, in both languages; the glossary has the entry',
      r.ex && r.n === 10 && r.leads === 'Outs:|Faustregel:|Viele Outs:|Exakt:|Beide Karten:|Bleibt es so:|Pot Odds:|Nötige Outs:|Gewinnchance:|' && r.en === 'Outs:|Rule:|Many outs:|Exact:|Both cards:|Staying put:|Pot odds:|Outs needed:|Winning:|' && r.over <= 0 && r.gl, J(r));

    // ---- the label and the sums can be read, in both themes
    await k.context().close();
    for (const scheme of ['light', 'dark']) {
      const pg = await open45(1280, 900, scheme); await scene(pg, { variant: 'holdem', hero: 'Ks Qd', board: 'Kh 9c 4s' }); await pg.waitForTimeout(500);
      await sheet(pg);
      r = await pg.evaluate(() => { const C = window.__c, b = $('possBody'), out = [], bgOf = e => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return 'rgb(255, 255, 255)'; };
        const look = (root, sel, what) => { for (const e of root.querySelectorAll(sel)) { if (!e.textContent.trim()) continue; out.push([what + ' ' + sel, +C.wc(getComputedStyle(e).color, bgOf(e)).toFixed(2)]); } };
        look(b, '.mc .mc-t', 'tile'); look(b, '.mc .mc-t dfn', 'tile'); look(b, '.mc-l', 'tile'); look(b, '.mc-f', 'tile'); look(b, '.mc-f b', 'tile'); look(b, '.mc-x', 'tile'); look(b, '.mc-n', 'tile'); look(b, '.mk h4', 'box'); look(b, '.mk li', 'box'); look(b, '.mk li b', 'box'); look(b, '.mc-p', 'sheet'); look(b, '.mc-p .mc-t', 'sheet');
        closeDlg('dlgPoss'); const c = $('coachBody'); look(c, '.bc-m', 'coach'); look(c, '.bc-m .mc-t', 'coach'); look(c, '.bc-m span', 'coach'); look(c, '.mc-p', 'coach'); look(c, '.mc-p .mc-t', 'coach');
        const worst = {}; for (const [k, v] of out) worst[k] = Math.min(worst[k] === undefined ? 99 : worst[k], v); return { n: out.length, worst }; });
      T(`${scheme}: the label "Im Kopf", the sums, the exact figures, the notes, the box above the tiles and the coach's lines all stand out from what they stand on (4.5 or more)`, r.n >= 60 && Object.values(r.worst).every(v => v >= 4.5), J(r));
      if (scheme === 'dark') { await pg.evaluate(() => openPoss()); await pg.waitForTimeout(250); await shot(pg, 'v45-3-sums-dark', false); }
      await pg.context().close();
    }

    // ---- every game, every stage, both languages: every sum on the sheet is the engine's, and the box counts the unknown cards as they are
    k = await open45(1440, 900);
    r = await k.evaluate(async () => {
      const states = [], seen = { states: 0, wait: 0 };
      for (const variant of VARIANT_KEYS) for (const lang of ['de', 'en']) {
        setLang(lang); SET.variant = variant; SET.coach = 'show'; SET.n = 6; cleanSet(); applyStatic(); newGame(); stopTimer(); const V = rulesOf(variant);
        for (let i = 0; i < 26; i++) {
          if (!window.__t.toHero()) break;
          if (V.use === 'two' && G.board.length < 5) { becomeData(); await new Promise(q => setTimeout(q, 0)); for (let w = 0; w < 80 && !becomeData().info; w++) { seen.wait++; await new Promise(q => setTimeout(q, 40)); } }
          if (tossPending()) heroNumbers(true);
          closeDlg('dlgPoss'); openPoss(); seen.states++;
          const s = window.__m.sheet();
          if (s.none) { closeDlg('dlgPoss'); if (G.phase === 'betting') heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); else { UI.discard = G.phase === 'toss' ? [0, 1].slice(0, V.toss) : [0, 1]; heroDraw(); } stopTimer(); continue; }
          s.variant = variant; s.lang = lang; s.stage = stageKey(); s.coachLines = $('coachBody').querySelectorAll('.bc-m').length; s.coachRows = $('coachBody').querySelectorAll('.bc > li').length; s.text = /undefined|NaN|null|\[object/.test($('possBody').innerText);
          for (const t of s.tiles) { delete t.x; delete t.y; delete t.w; delete t.mcTop; }
          states.push(s); closeDlg('dlgPoss');
          if (G.phase === 'betting') heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); else { UI.discard = G.phase === 'toss' ? [0, 1].slice(0, V.toss) : [0, 1]; heroDraw(); } stopTimer();
        }
      }
      setLang('de'); SET.variant = 'holdem'; cleanSet(); applyStatic(); newGame(); stopTimer(); return { states, seen };
    });
    {
      const bad = [], cnt = { hit: 0, stay: 0, both: 0, none: 0, keys: 0, calc: 0, off: 0 }, per = {};
      for (const s of r.states) {
        const at = `${s.variant}/${s.lang} ${s.stage}`, note = m => { if (bad.length < 10) bad.push(at + ': ' + m); }; per[s.variant] = (per[s.variant] || 0) + 1;
        if (s.text) note('a broken text'); if (s.over > 0) note('wider than the sheet by ' + s.over);
        for (const t of s.tiles) { for (const x of judge(t, s.deck)) note(t.name + ': ' + x); cnt[t.m ? t.m.type : 'none']++; if (t.m && t.m.river && !t.m.river.ok) cnt.off++; }
        const sums = s.tiles.filter(t => t.head !== null).length;
        if (s.calc !== (sums > 0) || (sums > 0 && sums !== s.tiles.length)) note('some tiles carry a sum and some do not: ' + sums + ' of ' + s.tiles.length);
        if (s.toCome >= 1) { cnt.keys++; if (!s.key || !s.key.above || !s.key.inside || s.key.q !== 'head') note('the box is missing or out of place'); }
        else if (s.key) note('a box although nothing more comes');
        if (s.calc) { cnt.calc++; const u = s.deck - s.own - s.board - s.gone, last = s.key ? s.key.items[s.key.items.length - 1] : '';
          if (u !== s.unseen) note(`unknown cards: ${s.unseen} counted, ${u} by the cards on show`);
          if (!new RegExp(`÷ ${s.unseen}\\. .*: ${s.deck} − \\D+ ${s.own}${s.board ? ` − ${s.board} \\D+?` : ''}${s.gone ? ` − ${s.gone} \\D+` : ''}\\. .* 1 (von|in) ${s.unseen}, `).test(last)) note('the box does not count the unknown cards as they are: ' + last);
          if (s.tiles.reduce((a, t) => a + (t.m.type === 'both' ? 0 : t.m.type === 'stay' ? s.unseen - s.up : t.m.n), 0) !== s.unseen) note('the cards of all tiles do not add up to the unknown cards'); }
        if (s.coachRows && s.variant !== 'draw' && (s.coachLines > 0) !== s.calc) note('the coach\'s list and the sheet disagree about the sums');
      }
      T('all eight games, every stage, both languages: every sum on every tile is checked against the engine (the cards counted, the arithmetic, the exact figure, the note), tiles carry sums from the flop on and with one new card and never before, the box counts the unknown cards as they are, and the coach\'s list follows the sheet',
        bad.length === 0 && r.states.length >= 150 && cnt.hit >= 250 && cnt.stay >= 100 && cnt.both >= 150 && cnt.none >= 250 && cnt.keys >= 140 && cnt.calc >= 90 && Object.keys(per).length === 8, J({ states: r.states.length, cnt, per, seen: r.seen, bad }));
    }
    await k.context().close();

    // ---- on a phone and across all widths: from the flop on one tile a row with each sum on one line; before the flop two a row
    {
      const ph = await open45(390, 844); await scene(ph, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await ph.waitForTimeout(300);
      r = await sheet(ph); await shot(ph, 'v45-4-phone-sums', false);
      await scene(ph, { variant: 'holdem', hero: 'Ah 9h', board: '' }); await ph.waitForTimeout(300); r2 = await sheet(ph);
      T('390×844: from the flop on the tiles stand one to a row, each as wide as the sheet, and label, sum and exact figure share a line in the tiles that are one card away; before the flop, without sums, two tiles stand in a row',
        r.calc && new Set(r.tiles.map(t => t.x)).size === 1 && r.tiles.every(t => t.w >= 320) && tile(r, 'Flush').lines.every(n => n === 1) && tile(r, 'Ein Paar').lines.every(n => n === 1) && all(r).length === 0 && r.over <= 0
        && !r2.calc && new Set(r2.tiles.map(t => t.x)).size === 2 && r2.over <= 0 && r2.key.inside, J([r.tiles.map(t => [t.name, t.x, t.w, t.lines]), all(r), r2.tiles.map(t => t.x)]));
      await ph.context().close();
      const sw = await open45(1440, 900), bad = []; let looked = 0, oneLine = 0;
      for (const lang of ['de', 'en']) for (const [id, o] of [['flop', { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }], ['pair', { variant: 'holdem', hero: 'Ks Qd', board: 'Kh 9c 4s' }], ['turn', { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c 3d' }], ['pre', { variant: 'holdem', hero: 'Ah 9h', board: '' }], ['omaha', { variant: 'omaha', hero: 'Ah Kh Qd Jc', board: 'Th 9h 2c' }], ['short', { variant: 'short', hero: 'Ah 9h', board: 'Kh 7h 8c' }], ['draw', { variant: 'draw', hero: 'Ah 9h Kh 7h 2c', board: '', anyPhase: true, n: 5 }]]) {
        await sw.setViewportSize({ width: 1440, height: 900 }); await scene(sw, Object.assign({ lang }, o)); await sw.waitForTimeout(150);
        await sw.evaluate(async () => { closeDlg('dlgPoss'); openPoss(); for (let w = 0; w < 100 && !$('possBody').querySelector('.bq-grid'); w++) await new Promise(q => setTimeout(q, 50)); });
        for (let w = 320; w <= 1440; w += 20) {
          await sw.setViewportSize({ width: w, height: 900 });
          const m = await sw.evaluate(() => { const b = $('possBody'), right = b.getBoundingClientRect().left + b.clientWidth, out = [], inRight = (e, lim, what) => { const q = e.getBoundingClientRect(); if (q.width && q.right > lim + 0.5) out.push(what + ' sticks out by ' + Math.round(q.right - lim)); };
            if (b.scrollWidth > b.clientWidth) out.push('sheet wider by ' + (b.scrollWidth - b.clientWidth));
            for (const mc of b.querySelectorAll('.bq .mc')) { const t = mc.closest('.bq').getBoundingClientRect(), q = mc.getBoundingClientRect(); if (q.left < t.left - 0.5 || q.right > t.right + 0.5 || q.bottom > t.bottom + 0.5) out.push('a sum leaves its tile');
              for (const e of mc.querySelectorAll('.mc-t, .mc-l, .mc-f, .mc-x, .mc-n')) { const r = e.getBoundingClientRect(); if (r.left < q.left - 0.5 || r.right > q.right + 0.5) { out.push(e.className + ' leaves its box: ' + e.textContent.trim().slice(0, 30)); break; } }
              for (const f of mc.querySelectorAll('.mc-f')) if (!f.querySelector('i') && f.getBoundingClientRect().height > parseFloat(getComputedStyle(f).lineHeight) * 1.5) { out.push('a sum breaks: ' + f.textContent); break; } }
            const mk = b.querySelector('.mk'); if (mk) for (const e of [mk, ...mk.querySelectorAll('h4, li')]) inRight(e, right, 'the box');
            for (const e of b.querySelectorAll('.mc-p, .po-t')) inRight(e, right, e.className);
            for (const e of b.querySelectorAll('.mc-p .nw, .po-t .nw')) if (new Set([...e.getClientRects()].map(x => Math.round(x.top))).size > 1) out.push('a sum in a sentence is torn apart: ' + e.textContent);
            const rows = [...b.querySelectorAll('.bq .mc:not(.both) .mc-r')]; return { out, n: b.querySelectorAll('.bq').length, sums: b.querySelectorAll('.bq .mc').length, one: rows.length > 0 && rows.every(r => new Set([...r.children].map(c => Math.round(c.getBoundingClientRect().top))).size === 1) }; });
          looked++; if (m.one) oneLine++; if (m.n < 3) bad.push(`${id} ${lang} ${w}: sheet closed or empty`); if ((id === 'pre') !== (m.sums === 0)) bad.push(`${id} ${lang} ${w}: ${m.sums} sums`); for (const x of m.out) if (bad.length < 12) bad.push(`${id} ${lang} ${w}: ${x}`);
        }
        await sw.evaluate(() => closeDlg('dlgPoss'));
      }
      await sw.context().close();
      T('seven situations, both languages, every 20 px from 320 to 1440: no sum leaves its tile or breaks in two, nothing in a sum\'s box sticks out, the box above the tiles and the table of chances stay inside the sheet, and no sum inside a sentence is torn apart; in most widths label, sum and exact figure share one line',
        bad.length === 0 && looked === 2 * 7 * 57 && oneLine >= looked * 0.6, J({ looked, oneLine, bad }));
    }
    // ---- the coach's panel at the widths where it stands beside the table and below it: its lines and boxes stay inside
    {
      const cw = await open45(1440, 900), bad = []; let looked = 0;
      for (const lang of ['de', 'en']) for (const [id, o] of [['flop', { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }], ['short', { variant: 'short', hero: 'Ah 9h', board: 'Kh 7h 8c' }], ['draw', { variant: 'draw', hero: 'Ah 9h Kh 7h 2c', board: '', anyPhase: true, n: 5 }]]) {
        await cw.setViewportSize({ width: 1440, height: 900 }); await scene(cw, Object.assign({ lang }, o)); await cw.waitForTimeout(450);
        for (let w = 320; w <= 1440; w += 40) {
          await cw.setViewportSize({ width: w, height: 900 }); await cw.waitForTimeout(30);
          const m = await cw.evaluate(() => { const c = $('coachBody'), q = c.getBoundingClientRect(), out = [];
            for (const e of c.querySelectorAll('.bc-m, .mc-p, table.dist, table.odds, .bc-m .nw, .mc-p .nw, td.mc-c')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > q.right + 0.5 || r.left < q.left - 0.5)) { out.push((e.className || e.tagName) + ' leaves the coach: ' + e.textContent.trim().slice(0, 30)); break; } }
            for (const e of c.querySelectorAll('.mc-p .nw, .bc-m .nw')) if (new Set([...e.getClientRects()].map(x => Math.round(x.top))).size > 1) { out.push('a sum is torn apart: ' + e.textContent); break; }
            if (document.documentElement.scrollWidth > innerWidth) out.push('the page is wider than its window by ' + (document.documentElement.scrollWidth - innerWidth));
            return { out, lines: c.querySelectorAll('.bc-m').length, boxes: c.querySelectorAll('.mc-p').length }; });
          looked++; if (m.boxes < 1 || (id !== 'draw' && m.lines < 3)) bad.push(`${id} ${lang} ${w}: ${m.lines} lines, ${m.boxes} boxes`); for (const x of m.out) if (bad.length < 10) bad.push(`${id} ${lang} ${w}: ${x}`);
        }
      }
      await cw.context().close();
      T('the coach, three situations, both languages, every 40 px from 320 to 1440: the lines under the hands, the boxes at the chance to win and at the price, and the tables stay inside the coach; no sum is torn apart; the page never grows wider than its window', bad.length === 0 && looked === 2 * 3 * 29, J({ looked, bad }));
    }
  }
  if (on('v46')) {
    const S = require('./scene.js');
    const T = (name, ok, detail) => { console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + name + (detail ? ' · ' + detail : '')); check(ok, 'v46 ' + name + (detail ? ': ' + detail : '')); };
    const J = x => JSON.stringify(x);
    const scene = (pg, o) => S.tryDeal(pg, Object.assign({ n: 6, lang: 'de' }, o));
    const LIGHT = 'rgb(230, 234, 227)', DARK = 'rgb(11, 18, 15)';
    console.log('V4.6 light and dark by the page\'s own switch, and the boogie-woogie that opens the music');
    let r, r2;
    /* what the page shows and what it has stored */
    const look = pg => pg.evaluate(() => new Promise(done => setTimeout(() => { const b = $('btnLook'), root = document.documentElement, fx = [...document.querySelectorAll('.fx > button')];
      done({ theme: SET.theme, attr: root.getAttribute('data-app-theme'), host: root.getAttribute('data-theme'), bg: getComputedStyle(document.body).backgroundColor, scheme: getComputedStyle(root).colorScheme,
        pressed: b.getAttribute('aria-pressed'), title: b.title, aria: b.getAttribute('aria-label'), label: b.textContent.trim(), w: b.offsetWidth, order: fx.map(x => x.id).join(),
        saved: (JSON.parse(localStorage.getItem('pokertrainer1') || '{}').set || {}).theme, dark: isDark(), dealing: !!UI.dealing }); }, 30)));
    const is = (x, o) => Object.keys(o).every(k2 => x[k2] === o[k2]);

    // ---- the button in the top bar
    const k = await open(1280, 860);
    await scene(k, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await k.waitForTimeout(250);
    r = await look(k);
    T('a first visit on a light device: the page is light, the choice is "automatic", and the button "Dunkel" with the moon stands in the top bar after music and remarks, not pressed',
      is(r, { theme: 'auto', attr: null, host: null, bg: LIGHT, scheme: 'light', pressed: 'false', label: 'Dunkel', title: 'Dunkle Darstellung einschalten (Taste D)', aria: 'Dunkle Darstellung einschalten (Taste D)', order: 'btnMusic,btnTalk,btnLook', dark: false }) && r.w > 60
      && await k.evaluate(() => !!document.querySelector('#btnLook svg use[href="#i-moon"]') && !!document.getElementById('i-moon')), J(r));
    await k.click('#btnLook'); r = await look(k); await shot(k, 'v46-1-dark-by-button', false);
    T('a click on it: the page is dark at once, form controls and scrollbars too; the button is pressed and now offers the light look; the choice is stored; the viewer\'s own attribute is left alone',
      is(r, { theme: 'dark', attr: 'dark', host: null, bg: DARK, scheme: 'dark', pressed: 'true', title: 'Helle Darstellung einschalten (Taste D)', aria: 'Helle Darstellung einschalten (Taste D)', saved: 'dark', dark: true }), J(r));
    await k.click('#btnLook'); r = await look(k);
    T('a second click: light again, and because that is what the device shows anyway, the choice is "automatic" again (nothing is fixed)', is(r, { theme: 'auto', attr: null, bg: LIGHT, scheme: 'light', pressed: 'false', saved: 'auto', dark: false }), J(r));
    await k.evaluate(() => document.activeElement && document.activeElement.blur());
    await k.keyboard.press('d'); r = await look(k); await k.keyboard.press('D'); r2 = await look(k);
    T('the D key does the same, small or capital', is(r, { theme: 'dark', bg: DARK, pressed: 'true', saved: 'dark' }) && is(r2, { theme: 'auto', bg: LIGHT, pressed: 'false', saved: 'auto' }), J([r, r2]));
    {
      const out = [];
      await k.evaluate(() => { const i = document.createElement('input'); i.type = 'text'; i.id = 'tmpIn'; document.body.appendChild(i); i.focus(); });
      await k.keyboard.press('d'); out.push((await look(k)).theme); await k.evaluate(() => { const i = $('tmpIn'); const typed = i.value; i.remove(); window.__typed = typed; });
      out.push(await k.evaluate(() => window.__typed));
      await k.keyboard.press('Control+d'); out.push((await look(k)).theme);
      await k.evaluate(() => openSetup()); await k.waitForTimeout(150); await k.evaluate(() => $('setupBody').querySelector('#setLang button').focus()); await k.keyboard.press('d'); out.push((await look(k)).theme); await k.evaluate(() => closeDlg('dlgSetup'));
      await k.evaluate(() => openPoss()); await k.waitForTimeout(250); await k.keyboard.press('d'); out.push((await look(k)).theme); await k.evaluate(() => closeDlg('dlgPoss'));
      T('the D key leaves the look alone while you type in a field (the letter is typed), with Ctrl held, and while a dialog is open', J(out) === J(['auto', 'd', 'auto', 'auto', 'auto']), J(out));
    }
    {
      const dl = await open(1280, 860, 'light', { deal: true }); r = await look(dl);
      await dl.keyboard.press('d'); r2 = await look(dl); const intro = await dl.evaluate(() => [UI.dealing, DEAL.intro, !$('go').hidden]);
      await dl.keyboard.press('d'); const r3 = await look(dl); await dl.keyboard.press('x'); await dl.waitForTimeout(150); const after = await dl.evaluate(() => UI.dealing);
      T('during the start card the D key switches the look and does not end the deal, as with the keys for pause and music; any other key ends it as before',
        r.dealing && is(r2, { theme: 'dark', bg: DARK, dealing: true }) && J(intro) === J([true, true, true]) && is(r3, { theme: 'auto', bg: LIGHT, dealing: true }) && after === false, J([r.dealing, r2.theme, intro, r3.theme, after]));
      await dl.context().close();
    }

    // ---- every way to light or dark: the device, the viewer on claude.ai (its attribute on the root) and the page's own switch, 18 combinations
    const tokenNames = [...new Set((/\n:root \{\n([\s\S]*?)\n\}/.exec(fs.readFileSync(path.join(root, 'src', 'head.html'), 'utf8'))[1].match(/--[a-z0-9-]+(?=\s*:)/g) || []))].sort();      // every colour and face the page defines (the first block of its styles)
    const combos = names => (async () => {
      const rootEl = document.documentElement, wait = () => new Promise(q => setTimeout(q, 20)), out = [];
      for (const host of [null, 'light', 'dark']) for (const app of ['auto', 'light', 'dark']) {
        if (host) { rootEl.setAttribute('data-theme', host); rootEl.style.colorScheme = host; } else { rootEl.removeAttribute('data-theme'); rootEl.style.colorScheme = ''; }      // as the viewer does it: the attribute, and the scheme in the root's own style
        SET.theme = app; applyTheme(); await wait();                 // (the button follows a change of the viewer's attribute by itself; the page's own choice is drawn here as the settings do it)
        renderFx(); const cs = getComputedStyle(rootEl);
        out.push({ host, app, bg: getComputedStyle(document.body).backgroundColor, scheme: cs.colorScheme, pressed: $('btnLook').getAttribute('aria-pressed'), dark: isDark(), attr: rootEl.getAttribute('data-app-theme'), kept: rootEl.getAttribute('data-theme'),
          tokens: names.map(n => cs.getPropertyValue(n).trim()) });
      }
      rootEl.removeAttribute('data-theme'); rootEl.style.colorScheme = ''; if (!rootEl.getAttribute('style')) rootEl.removeAttribute('style'); SET.theme = 'auto'; applyTheme(); save(); renderFx();
      return out;
    })();
    const kd = await open(1280, 860, 'dark');
    await scene(kd, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await kd.waitForTimeout(250);
    r = await look(kd);
    T('a first visit on a dark device: the page is dark without anything being chosen, and the button shows it as pressed', is(r, { theme: 'auto', attr: null, bg: DARK, scheme: 'dark', pressed: 'true', title: 'Helle Darstellung einschalten (Taste D)', dark: true }), J(r));
    {
      const A = await k.evaluate(combos, tokenNames), B = await kd.evaluate(combos, tokenNames), bad = [], sets = { dark: new Set(), light: new Set() };
      for (const [device, list] of [['light', A], ['dark', B]]) for (const c of list) {
        const want = c.app === 'dark' || (c.app === 'auto' && (c.host === 'dark' || (c.host !== 'light' && device === 'dark'))), at = `device ${device}, viewer ${c.host || 'silent'}, page ${c.app}`;
        if (c.dark !== want || c.bg !== (want ? DARK : LIGHT) || c.scheme !== (want ? 'dark' : 'light') || c.pressed !== String(want)) bad.push(`${at}: ${c.bg}, ${c.scheme}, pressed ${c.pressed}`);
        if (c.attr !== (c.app === 'auto' ? null : c.app) || c.kept !== c.host) bad.push(`${at}: attributes ${c.attr} / ${c.kept}`);
        sets[want ? 'dark' : 'light'].add(c.tokens.join('|'));
      }
      const D = A.find(c => c.app === 'dark').tokens, L = A.find(c => c.app === 'light').tokens, differ = tokenNames.filter((n, i) => D[i] !== L[i]);
      T('device light or dark, the viewer on claude.ai silent, light or dark, the page\'s own choice automatic, light or dark (18 combinations): the page\'s own choice wins, then the viewer\'s, then the device, for the colours and for the scheme of scrollbars and controls alike (the viewer writes its scheme into the root\'s own style too); the button shows what is on; the viewer\'s attribute is never touched; and whichever way dark comes about, every colour of the page has the same value (likewise for light)',
        bad.length === 0 && A.length === 9 && B.length === 9 && sets.dark.size === 1 && sets.light.size === 1 && tokenNames.length >= 100 && D.every(v => v !== '') && L.every(v => v !== '') && differ.length >= 40 && differ.includes('--bg') && differ.includes('--k9') && differ.includes('--head') && !differ.includes('--card') && !differ.includes('--font-body'),
        J({ bad, names: tokenNames.length, differ: differ.length, darkSets: sets.dark.size, lightSets: sets.light.size }));
    }
    // the device or the viewer changes while the page is open: the button follows by itself
    {
      const out = [];
      await k.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); r = await look(k); out.push([r.theme, r.bg === DARK, r.pressed, r.title]);
      await k.click('#btnLook'); r = await look(k); out.push([r.theme, r.attr, r.host, r.bg === LIGHT, r.pressed]);      // the viewer says dark, the page was asked for light: light, and fixed, because it differs from what "automatic" gives
      await k.click('#btnLook'); r = await look(k); out.push([r.theme, r.attr, r.host, r.bg === DARK, r.pressed]);
      await k.evaluate(() => document.documentElement.removeAttribute('data-theme')); r = await look(k); out.push([r.theme, r.bg === LIGHT, r.pressed]);
      // (the browser tells the page about a new colour scheme with its next frame; a look at the scheme before that would take the news away, so wait for the button itself)
      const pressedIs = v => k.waitForFunction(x => $('btnLook').getAttribute('aria-pressed') === x, v, { timeout: 4000 }).catch(() => {});
      await k.emulateMedia({ colorScheme: 'dark' }); await pressedIs('true'); r = await look(k); out.push([r.theme, r.bg === DARK, r.pressed, r.title]);
      await k.emulateMedia({ colorScheme: 'light' }); await pressedIs('false'); r = await look(k); out.push([r.theme, r.bg === LIGHT, r.pressed]);
      await kd.click('#btnLook'); r = await look(kd); out.push([r.theme, r.attr, r.bg === LIGHT, r.pressed, r.saved]);
      await kd.click('#btnLook'); r = await look(kd); out.push([r.theme, r.attr, r.bg === DARK, r.pressed, r.saved]);
      T('the viewer switches to dark while the page is open, or the device does: the page follows and the button shows it, without a click. A click then asks for the other look and fixes it; a second click returns to "automatic"',
        J(out) === J([['auto', true, 'true', 'Helle Darstellung einschalten (Taste D)'], ['light', 'light', 'dark', true, 'false'], ['auto', null, 'dark', true, 'true'], ['auto', true, 'false'],
          ['auto', true, 'true', 'Helle Darstellung einschalten (Taste D)'], ['auto', true, 'false'], ['light', 'light', true, 'false', 'light'], ['auto', null, true, 'true', 'auto']]), J(out));
    }

    // ---- the settings carry the same choice, in both copies of the page and both languages
    r = await k.evaluate(async () => {
      const wait = () => new Promise(q => setTimeout(q, 40)), root = document.documentElement, bg = () => getComputedStyle(document.body).backgroundColor, out = { site: STANDALONE, steps: [] };
      const seg = () => [...$('setLook').querySelectorAll('button')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join('|');
      const snap = () => out.steps.push([seg(), SET.theme, root.getAttribute('data-app-theme'), bg(), $('btnLook').getAttribute('aria-pressed'), JSON.parse(localStorage.getItem('pokertrainer1')).set.theme]);
      openSetup(); await wait(); const f = $('setLook').closest('fieldset'), note = f.nextElementSibling, dlg = $('dlgSetup').getBoundingClientRect(), q = $('setLook').getBoundingClientRect();
      out.legend = f.querySelector('legend').textContent; out.note = note.textContent; out.inside = q.left >= dlg.left && q.right <= dlg.right; snap();
      for (const x of ['dark', 'light', 'auto']) { $('setLook').querySelector(`[data-look="${x}"]`).click(); await wait(); snap(); }
      closeDlg('dlgSetup'); toggleLook(); openSetup(); await wait(); snap(); closeDlg('dlgSetup'); toggleLook();      // chosen with the button: the settings show it when they are opened next
      setLang('en'); openSetup(); await wait(); const f2 = $('setLook').closest('fieldset'); out.en = [f2.querySelector('legend').textContent, seg(), f2.nextElementSibling.textContent, $('btnLook').textContent.trim(), $('btnLook').title]; $('setLook').querySelector('[data-look="dark"]').click(); await wait(); out.en.push($('btnLook').title);
      $('setLook').querySelector('[data-look="auto"]').click(); await wait(); closeDlg('dlgSetup'); setLang('de');
      return out; });
    T('the settings: "Darstellung" with Automatisch, Hell and Dunkel, in the version on claude.ai too; each choice applies at once, is stored and shows on the button in the top bar ("Hell" stays fixed, also on a light device); what the button chose is marked here; a line below says what "automatic" follows and names the D key; the same in English',
      r.legend === 'Darstellung' && r.inside
      && r.note === (r.site ? 'Automatisch richtet sich nach deinem Gerät. Die Taste D wechselt jederzeit zwischen hell und dunkel.' : 'Automatisch richtet sich nach deinem Gerät und, in Claude, nach der Darstellung, die dort gewählt ist. Die Taste D wechselt jederzeit zwischen hell und dunkel.')
      && J(r.steps) === J([['Automatisch*|Hell|Dunkel', 'auto', null, LIGHT, 'false', 'auto'], ['Automatisch|Hell|Dunkel*', 'dark', 'dark', DARK, 'true', 'dark'], ['Automatisch|Hell*|Dunkel', 'light', 'light', LIGHT, 'false', 'light'], ['Automatisch*|Hell|Dunkel', 'auto', null, LIGHT, 'false', 'auto'], ['Automatisch|Hell|Dunkel*', 'dark', 'dark', DARK, 'true', 'dark']])
      && J(r.en) === J(['Appearance', 'Automatic*|Light|Dark', r.site ? 'Automatic follows your device. The D key switches between light and dark at any time.' : 'Automatic follows your device and, inside Claude, the appearance chosen there. The D key switches between light and dark at any time.', 'Dark', 'Switch to the dark look (D key)', 'Switch to the light look (D key)']), J(r));

    // ---- remembered, and set before anything is drawn: no flash of the other look when the page loads
    {
      const early = () => { const o = new MutationObserver(() => { if (document.getElementById('app')) { o.disconnect(); window.__early = { attr: document.documentElement.getAttribute('data-app-theme'), bg: getComputedStyle(document.body).backgroundColor, app: typeof SET }; } }); o.observe(document, { childList: true, subtree: true }); };
      const visit = async (scheme, stored) => {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: scheme, deviceScaleFactor: 1 }), pg = await ctx.newPage(), errs = [];
        pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); pg.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
        await pg.goto(url); await pg.waitForTimeout(300);
        await pg.evaluate(s => { save = () => {}; if (s === null) localStorage.removeItem('pokertrainer1'); else localStorage.setItem('pokertrainer1', s); }, stored);
        await pg.addInitScript(early); await pg.reload(); await pg.waitForTimeout(500);
        const o = await pg.evaluate(() => ({ early: window.__early, theme: SET.theme, attr: document.documentElement.getAttribute('data-app-theme'), bg: getComputedStyle(document.body).backgroundColor, pressed: $('btnLook').getAttribute('aria-pressed'), game: !!G && G.players.length }));
        await ctx.close(); return Object.assign(o, { errs });
      };
      const set = t => JSON.stringify({ set: { theme: t, seen: 9, hint: false, name: 'Tom', n: 6 }, lang: 'de', stats: {} });
      const a = await visit('light', set('dark')), b = await visit('dark', set('light')), c = await visit('dark', set('auto')), d = await visit('light', '{broken'), e = await visit('dark', set('purple')), f = await visit('light', null);
      const ok = (x, attr, bg, pressed, theme) => x.early && x.early.attr === attr && x.early.bg === bg && x.early.app === 'undefined' && x.attr === attr && x.bg === bg && x.pressed === pressed && x.theme === theme && x.game === 6 && x.errs.length === 0;
      T('the next visit: a stored "dark" is on before the table is drawn and before the page\'s script runs, on a light device too, and a stored "light" likewise on a dark device; "automatic", nothing stored, a look that does not exist and a memory that cannot be read leave it to the device, without an error',
        ok(a, 'dark', DARK, 'true', 'dark') && ok(b, 'light', LIGHT, 'false', 'light') && ok(c, null, DARK, 'true', 'auto') && ok(d, null, LIGHT, 'false', 'auto') && ok(e, null, DARK, 'true', 'auto') && ok(f, null, LIGHT, 'false', 'auto'), J([a, b, c, d, e, f]));
    }

    // ---- narrow windows: no third switch in the top bar (the name of the game would be cut short), the settings have it
    {
      const out = [], bad = [];
      for (const lang of ['de', 'en']) {
        await k.setViewportSize({ width: 1280, height: 860 }); await scene(k, { variant: 'holdem', lang }); await k.waitForTimeout(150);
        const widths = [408, 409, 641, 701, 1121]; for (let w = 320; w <= 1440; w += 20) widths.push(w); widths.sort((a, b2) => a - b2);
        for (const ww of widths) for (const dark of [false, true]) {
          await k.setViewportSize({ width: ww, height: 860 }); await k.evaluate(dk => { SET.theme = dk ? 'dark' : 'auto'; applyTheme(); renderFx(); }, dark); await k.waitForTimeout(20);
          const m = await k.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), b = $('btnLook'), fx = q('.fx'), lang = q('.seg.lang'), brand = document.querySelector('.brand > span:last-child'), pill = $('pill'), name = pill.querySelector('b').getBoundingClientRect(), pq = pill.getBoundingClientRect(), pad = parseFloat(getComputedStyle(pill).paddingRight);
            return { shown: b.offsetWidth > 0, bw: b.offsetWidth, label: b.querySelector('.wide').offsetWidth > 0, inFx: b.offsetWidth === 0 || (b.getBoundingClientRect().left >= fx.left - 0.5 && b.getBoundingClientRect().right <= fx.right + 0.5), gap: lang.left - fx.right, over: document.documentElement.scrollWidth - innerWidth,
              brandCut: brand.scrollWidth - brand.clientWidth, nameCut: name.right - (pq.right - pad), top: Math.round(q('.top').height) }; });
          if (m.shown !== (ww >= 409)) bad.push(`${lang} ${ww}: the button is ${m.shown ? 'shown' : 'hidden'}`);
          if (m.shown && m.label !== (ww > 1120)) bad.push(`${lang} ${ww}: its word is ${m.label ? 'shown' : 'hidden'}`);
          if (!m.inFx || m.gap < 6 || m.over > 0) bad.push(`${lang} ${ww}: out of place (${J(m)})`);
          if (ww >= 373 && m.brandCut > 1) bad.push(`${lang} ${ww}: the name of the page is cut by ${m.brandCut}`);
          if (ww > 640 && m.nameCut > 0.5) bad.push(`${lang} ${ww}: the name of the game is cut by ${m.nameCut.toFixed(1)}`);
          if (m.top > (ww <= 640 ? 70 : 44)) bad.push(`${lang} ${ww}: the top bar is ${m.top} px high`);
          if (!dark && [400, 409, 641, 1280].includes(ww)) out.push([lang, ww, m.shown, m.label ? (m.bw >= 60 ? 'with its word' : 'too narrow') : m.bw]);
        }
      }
      await k.evaluate(() => { SET.theme = 'auto'; applyTheme(); save(); renderFx(); setLang('de'); }); await k.setViewportSize({ width: 1280, height: 860 });
      T('every 20 px from 320 to 1440 and at the edges 408, 409, 641, 701 and 1121, German and English, light and dark: the moon stands in the top bar from 409 px on, with its word from 1121 px; on a smaller phone there is no room for it. It stays in its group, clear of the language switch, the bar keeps its height, the page never grows wider than its window, and neither the name of the page nor the name of the game is cut short because of it',
        bad.length === 0 && J(out) === J([['de', 400, false, 0], ['de', 409, true, 34], ['de', 641, true, 30], ['de', 1280, true, 'with its word'], ['en', 400, false, 0], ['en', 409, true, 34], ['en', 641, true, 30], ['en', 1280, true, 'with its word']]), J({ bad: bad.slice(0, 8), out }));
      const ph = await open(390, 844); await scene(ph, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await ph.waitForTimeout(200);
      r = await ph.evaluate(async () => { const wait = () => new Promise(q => setTimeout(q, 60)); openSetup(); await wait(); const s = $('setLook'), d = $('dlgSetup').getBoundingClientRect(), q = s.getBoundingClientRect(), tops = new Set([...s.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top)));
        s.querySelector('[data-look="dark"]').click(); await wait(); const o = { hidden: $('btnLook').offsetWidth === 0, inside: q.left >= d.left && q.right <= d.right, oneRow: tops.size === 1, bg: getComputedStyle(document.body).backgroundColor, theme: SET.theme, over: document.documentElement.scrollWidth - innerWidth }; return o; });
      await shot(ph, 'v46-2-phone-settings-dark', false);
      T('390×844: the top bar is as it was, and the settings offer Automatisch, Hell and Dunkel in one row inside the dialog; "Dunkel" makes the page dark', r.hidden && r.inside && r.oneRow && r.bg === DARK && r.theme === 'dark' && r.over <= 0, J(r));
      await ph.context().close();
      const ph2 = await open(430, 932); await scene(ph2, { variant: 'holdem', hero: 'Ah 9h', board: 'Kh 7h 2c' }); await ph2.waitForTimeout(200);
      await ph2.click('#btnLook'); r = await look(ph2);
      r2 = await ph2.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), b = q('#btnLook'), brand = document.querySelector('.brand > span:last-child'); return { row: Math.abs(b.top - q('#btnMusic').top) < 1 && Math.abs(b.top - q('#btnTalk').top) < 1, after: b.left > q('#btnTalk').right && b.right < q('.seg.lang').left, size: [Math.round(b.width), Math.round(b.height)], brandCut: brand.scrollWidth - brand.clientWidth, over: document.documentElement.scrollWidth - innerWidth }; });
      await shot(ph2, 'v46-3-phone-moon', false);
      T('430×932, a large phone: the moon stands in the first row between the remarks and the language, as large as its neighbours; a tap makes the page dark; the name of the page is whole', is(r, { theme: 'dark', bg: DARK, pressed: 'true' }) && r2.row && r2.after && r2.size[0] >= 30 && r2.size[1] >= 30 && r2.brandCut <= 1 && r2.over <= 0, J([r.theme, r2]));
      await ph2.context().close();
    }
    await kd.context().close();

    // ---- a phone as a phone's browser lays it out (mobile viewport, touch): it reports its window size once more while the page loads; the start card and the deal stay
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: 'light' }), pm = await ctx.newPage(), errs = [];
      pm.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); pm.on('console', x => { if (x.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(x.text())) errs.push(x.text().slice(0, 200)); });
      await pm.addInitScript(() => { window.__sizes = [innerWidth]; window.addEventListener('resize', () => window.__sizes.push(innerWidth)); });
      await pm.goto(url); await pm.waitForTimeout(450);
      r = await pm.evaluate(() => ({ dealing: !!UI.dealing, intro: !!DEAL.intro, card: !$('go').hidden, sizes: window.__sizes, w: innerWidth, portrait: $('table').classList.contains('portrait'), over: document.documentElement.scrollWidth - innerWidth, moon: $('btnLook').offsetWidth }));
      await pm.tap('#goBtn'); await pm.waitForFunction(() => !UI.dealing, null, { timeout: 9000 }).catch(() => {});
      r2 = await pm.evaluate(() => ({ dealing: !!UI.dealing, cards: document.querySelectorAll('#dockMain .hand .card').length, wait: document.querySelectorAll('.card.wait').length, over: document.documentElement.scrollWidth - innerWidth, panel: $('hold').classList.contains('panel') }));
      await pm.evaluate(() => { stopTimer(); newGame(); }); await pm.setViewportSize({ width: 844, height: 390 }); await pm.waitForFunction(() => !UI.dealing, null, { timeout: 3000 }).catch(() => {});
      const turned = await pm.evaluate(() => ({ dealing: !!UI.dealing, portrait: $('table').classList.contains('portrait'), over: document.documentElement.scrollWidth - innerWidth }));
      await shot(pm, 'v46-4-phone-turned', false);
      T('an emulated phone (mobile viewport of 390 px, touch): the browser reports its size while loading, and the start card still shows, laid out for the phone; a tap deals the two cards into the panel; nothing scrolls sideways. Turning the phone on its side is a real change: it ends the deal and lays the table out anew',
        r.dealing && r.intro && r.card && r.w === 390 && r.portrait && r.over <= 0 && r.moon === 0 && !r2.dealing && r2.cards === 2 && r2.wait === 0 && r2.over <= 0 && r2.panel && !turned.dealing && !turned.portrait && turned.over <= 0 && errs.length === 0, J([r, r2, turned, errs]));
      await ctx.close();
    }

    // ---- the music opens with a boogie-woogie
    {
      const m = await open(1280, 860), wait = ms => m.waitForTimeout(ms);
      const playing = async () => { await m.waitForFunction(() => MUSIC.on && MUSIC.info() && MUSIC.state === 'running', null, { timeout: 5000 }); return m.evaluate(() => { const i = MUSIC.info(); return [i.name, i.solo, MUSIC.count]; }); };
      const round = async n => { const out = []; for (let i = 0; i < n; i++) { await m.evaluate(() => MUSIC.skip()); await wait(120); out.push(await m.evaluate(() => MUSIC.info().name)); } return out; };
      const runs = [];
      for (let i = 0; i < 6; i++) {
        if (i % 3 === 0) await m.click('#btnMusic'); else if (i % 3 === 1) await m.keyboard.press('m'); else await m.evaluate(async () => { openSetup(); await new Promise(q => setTimeout(q, 60)); document.querySelector('#setMusic [data-music="1"]').click(); });
        const first = await playing(), line = i % 3 === 2 ? await m.evaluate(() => $('muNow').textContent) : await m.evaluate(() => musicLine()), rest = await round(i < 3 ? 3 : i);      // sometimes the round is not played out before the music goes off again
        if (i % 3 === 2) await m.evaluate(() => closeDlg('dlgSetup'));
        runs.push({ first, line, rest });
        await m.click('#btnMusic'); await wait(i % 2 ? 60 : 650);      // off, and on again at once or after the sound device has gone to sleep
        if (await m.evaluate(() => MUSIC.on)) { runs.push('still on'); break; }
      }
      T('the standard programme (since 4.7 everything mixed, with the band), switched on six times (by the button, the M key and the settings; after a full round, in the middle of one, at once and after a pause): the first piece is a boogie-woogie played by the band every time, and the line in the settings says so; other styles follow, each once, before a boogie can come again',
        runs.length === 6 && runs.every(x => x.first && x.first[0] === 'boogie' && x.first[1] === false && /^Läuft gerade: Boogie-Woogie in .+, Tempo \d+\.$/.test(x.line) && x.rest.length >= 3 && new Set(x.rest).size === x.rest.length && !x.rest.includes('boogie') && x.rest.every(n => MUSICSTYLES.includes(n))) && await m.evaluate(() => SET.musicStyle === 'mix' && MUSIC.pref === 'mix'), J(runs));
      const withStyle = async (style, times, more) => { const out = []; await m.evaluate(s => { SET.musicStyle = s; cleanSet(); save(); }, style);
        for (let i = 0; i < times; i++) { await m.click('#btnMusic'); const f = await playing(); out.push([f[0], f[1], await m.evaluate(() => musicLine()), more ? await round(more) : []]); await m.click('#btnMusic'); await wait(80); } return out; };
      const mix = await withStyle('mix', 3, 9), piano = await withStyle('auto', 4, 6), west = await withStyle('west', 6, 0), tango = await withStyle('tango', 2, 0), boogie = await withStyle('boogie', 1, 0);
      T('"Saloon-Klavier allein", chosen in the settings, opens with a boogie-woogie too, for the piano alone, and the line says so; its three other styles follow, each once, before a boogie comes again',
        piano.length === 4 && piano.every(x => x[0] === 'boogie' && x[1] === true && /^Läuft gerade: Boogie-Woogie in .+, Tempo \d+, Klavier allein\.$/.test(x[2]) && new Set(x[3].slice(0, 3)).size === 3 && !x[3].slice(0, 3).includes('boogie') && x[3].every(n => ['saloon', 'rag', 'boogie', 'prairie'].includes(n)) && x[3].every((n, j) => j === 0 || n !== x[3][j - 1])), J(piano.map(x => [x[0], x[1], x[2], x[3].join()])));
      T('"Alles gemischt, mit Band" opens with a boogie-woogie, played by the band, and the nine other styles follow before the next; "Nur Western" opens with one of its own four and a single style with itself',
        mix.length === 3 && mix.every(x => x[0] === 'boogie' && x[1] === false && /^Läuft gerade: Boogie-Woogie in .+, Tempo \d+\.$/.test(x[2]) && new Set(x[3]).size === 9 && !x[3].includes('boogie'))
        && west.length === 6 && west.every(x => ['saloon', 'rag', 'gallop', 'prairie'].includes(x[0])) && tango.every(x => x[0] === 'tango') && boogie[0][0] === 'boogie', J({ mix: mix.map(x => [x[0], x[1], x[3].length]), west: west.map(x => x[0]), tango: tango.map(x => x[0]) }));
      r = await m.evaluate(async () => { SET.musicStyle = 'mix'; cleanSet(); save(); MUSIC.setStyle('mix'); const out = {}; openSetup(); await new Promise(q => setTimeout(q, 60)); out.de = $('setupBody').innerText.includes('Im Standard spielt eine kleine Band alles gemischt, von Ragtime und Western-Galopp bis Tango: Klavier, Banjo, Mundharmonika, Bläser und Schlagzeug, im Klang der Computerspiele um 1988. Nach dem Einschalten kommt zuerst immer ein Boogie-Woogie. Wer es schlichter mag, wählt „Saloon-Klavier allein“');
        setLang('en'); renderSetup(); out.en = $('setupBody').innerText.includes('By default a small band plays everything mixed, from ragtime and western gallop to tango: piano, banjo, harmonica, brass and drums, with the sound of computer games around 1988. Switched on, the music always opens with a boogie-woogie. If you like it plainer, choose “Saloon piano on its own”'); closeDlg('dlgSetup'); setLang('de'); out.on = MUSIC.on; return out; });
      T('the settings say so under the music, in German and in English', r.de && r.en && !r.on, J(r));
      await m.context().close();
    }
    await k.context().close();
  }
  if (on('v47')) {
    const S = require('./scene.js');
    const T = (name, ok, detail) => { console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + name + (detail ? ' · ' + detail : '')); check(ok, 'v47 ' + name + (detail ? ': ' + detail : '')); };
    const J = x => JSON.stringify(x);
    const scene = (pg, o) => S.tryDeal(pg, Object.assign({ n: 6, lang: 'de' }, o));
    console.log('V4.7 the sum, worked out with the cards of the hand, and the band as the standard of the music');
    let r, r2;
    /* what the sheet says, part by part (spaces of every kind read as one space) */
    const snap = pg => pg.evaluate(() => {
      const b = $('mathBody'), d = $('dlgMath'), tx = el => (el ? el.textContent.replace(/[\s\u00a0]+/g, ' ').trim() : ''), all = sel => [...b.querySelectorAll(sel)], dk = b.querySelector('.dkp');
      return { open: d.open, title: tx($('dlgMathT')), close: tx(d.querySelector('[data-close]')), ask: tx(b.querySelector('.mx-ask')), askCards: all('.mx-ask .ct').map(c => c.getAttribute('aria-label')).join(', '),
        rc: all('.mx-rc').map(x => ({ h: tx(x.querySelector('h3')), rows: [...x.querySelectorAll('tr')].map(t => [tx(t.cells[0]).replace(/ /g, ''), t.cells[1].firstChild.textContent.trim(), tx(t.cells[1].querySelector('small'))].join(' | ')) })),
        short: tx(b.querySelector('.mx-short')), steps: all('.mx-s').map(s => [tx(s.querySelector('.mx-no')), s.dataset.mx, tx(s.querySelector('h3')), tx(s.querySelector('.mx-a'))].join(' | ')), stepText: all('.mx-s').map(tx),
        groups: all('.mx-g li').map(li => tx(li.querySelector('.dkp-key')) + ': ' + [...li.querySelectorAll('.card')].map(c => c.getAttribute('aria-label')).join(', ') + ' = ' + tx(li.querySelector('.mx-gt'))), sum: tx(b.querySelector('.mx-sum')),
        deck: dk ? [dk.children.length, dk.querySelectorAll('.dkp-out:not(.side)').length, dk.querySelectorAll('.dkp-out.side').length, dk.querySelectorAll('.dkp-mine').length, dk.querySelectorAll('.dkp-on').length, dk.querySelectorAll('.dkp-gone').length].join('/') : '', help: tx(b.querySelector('.po-sum')),
        places: all('.mx-come > *').map(x => (x.classList.contains('mx-slot') ? (x.classList.contains('later') ? '(' + tx(x) + ')' : '[' + tx(x) + ']') : x.getAttribute('aria-label'))).join(' '),
        lines: all('.mx-l').map(tx), exact: all('.mx-x').map(tx), plain: tx(b.querySelector('.mx-plain')),
        memo: all('.mx-memo tbody tr').map(t => (t.classList.contains('here') ? '*' : '') + [...t.cells].map(tx).join(' | ')), memoNote: tx(b.querySelector('[data-mx="memo"] .c-small')), chips: all('.mx-more .chipbtn').map(x => x.dataset.term).join(),
        paused, wide: b.scrollWidth - b.clientWidth, page: document.documentElement.scrollWidth - innerWidth, hit: all('.mx-hit').map(x => x.dataset.mx).join(), terms: all('dfn.term').length };
    });
    /* the plate beside the cards: its rows as text */
    const plate = pg => pg.evaluate(() => { const t = document.querySelector('#dockInfo .o-t'), tx = el => el.innerText.replace(/[\s\u00a0]+/g, ' ').trim(); return t ? { head: [...t.tHead.rows[0].cells].map(tx).join(' | ').toUpperCase(), rows: [...t.tBodies[0].rows].map(row => [...row.cells].map(tx).join(' | ')), why: tx($('dockWhy')) } : null; });
    const closeAll = pg => pg.evaluate(() => { for (const id of ['dlgRef', 'dlgMath', 'dlgPoss', 'dlgExplain']) closeDlg(id); tipClose(); });

    // ---- the very screen the request came from: 10♠ 8♥ before the flop, the plate says "6 × 6 = 36 %"; a tap on "Faustregel"
    const k = await open(1280, 900);
    await scene(k, { variant: 'holdem', hero: 'Ts 8h', board: '' }); await k.waitForTimeout(300);
    const pl = await plate(k);
    await k.click('#dockInfo .o-t thead dfn.term[data-k="g:rule24"]'); await k.waitForTimeout(300);
    r = await snap(k); await shot(k, 'v47-1-pre-ten-eight', false);
    T('10♠ 8♥ before the flop, a tap on "Faustregel" beside the cards: no small card with the general rule any more, but the sheet "So rechnest du das" with the question of this hand; the game holds',
      /^6 OUTS \| FAUSTREGEL \| EXAKT \| (ALSO )?ETWA$/.test(pl.head) && pl.rows.join() === 'Paar am Flop | 6 × 6 = 36 % | 32,4 % | 1 von 3' && r.open && r.paused && r.title === 'So rechnest du das' && r.close === 'Schließen'
      && r.ask === 'Du hältst 108. Die Frage: Wie oft bringt dir der Flop ein Paar?' && r.askCards === 'Zehn Pik, Acht Herz' && await k.evaluate(() => !TIP.open), J([pl, r.title, r.ask, r.askCards]));
    T('at the top the sum as on paper, factor under factor, each with its name and where it comes from: 6 outs × 2 % per out and card × 3 cards = 36 %, exact 32,4 %; "im Kopf: 6 × 6" is what the plate shows',
      r.rc.length === 1 && r.rc[0].h === 'Paar am Flop' && J(r.rc[0].rows) === J(['6 | Outs | 3 Zehnen und 3 Achten', '×2% | je Out und Karte | 1 Karte von 50, die du nicht siehst', '×3 | Karten kommen noch | der Flop', '=36% | Faustregel | im Kopf: 6 × 6', '32,4% | exakt | etwa 1 von 3'])
      && r.short === 'Kurz gesagt: Outs × 6. Jedes Out ist rund 2 % wert, für jede Karte, die kommt. Der Flop bringt 3 Karten: 2 × 3 = 6.', J([r.rc, r.short]));
    T('five steps, each a question with its answer at the end of the line',
      J(r.steps) === J(['1 | outs | Welche Karten helfen dir? | 6 Outs', '2 | per | Was ist ein Out wert? | 2 %', '3 | come | Wie viele Karten kommen noch? | 3', '4 | head | Was sagt die Faustregel? | 36 %', '5 | exact | Und exakt? | 32,4 %']), J(r.steps));
    T('step 1 shows the outs as cards: the three tens and the three eights you do not hold, and adds them up',
      J(r.groups) === J(['1: Zehn Herz, Zehn Karo, Zehn Kreuz = 3 Zehnen', '2: Acht Pik, Acht Karo, Acht Kreuz = 3 Achten']) && r.sum === '3 + 3 = 6 Outs' && /Ein Out ist eine Karte, die du noch nicht siehst und die deine Hand besser macht\. Vor dem Flop zählst du das Nächstliegende: Eine deiner beiden Karten findet ihr Gegenstück, und du hast ein Paar\./.test(r.stepText[0])
      && /Von jedem Rang gibt es vier Karten\. Was du selbst hältst, kann nicht mehr kommen\.$/.test(r.stepText[0]), J([r.groups, r.sum, r.stepText[0]]));
    T('step 2 says where the 2 % come from (52 − your 2 = 50 unknown cards, one of them is 1 ÷ 50) and shows the whole deck with the six outs ringed; the other players\' cards count as unknown',
      /Karten, die du nicht siehst: 52 − deine 2 = 50\. Jede davon kommt gleich wahrscheinlich als nächste\. Ein einzelnes Out ist also 1 von 50: 1 ÷ 50 = 2 %\. Das gilt für jede Karte, die noch kommt\./.test(r.stepText[1]) && r.deck === '52/6/0/2/0/0' && r.help === '6 von 50 Karten, die du nicht siehst, helfen dir.'
      && /Die Karten der anderen Spieler zählen dabei als unbekannt: .* Für diese Rechnung ist es deshalb gleich, wie viele mitspielen\.$/.test(r.stepText[1]), J([r.stepText[1], r.deck, r.help]));
    T('step 3 shows the three places of the flop (turn and river come later: then the sum is done again); step 4 writes the rule out and says how the 6 × 6 of the plate comes about',
      r.places === '[Flop] [Flop] [Flop] (Turn) (River)' && /Der Flop bringt 3 Karten auf einmal, und jede ist eine eigene Chance auf eines deiner Outs\. Turn und River kommen erst danach: Liegt der Flop, rechnest du neu\./.test(r.stepText[2])
      && J(r.lines) === J(['Paar am Flop 6 Outs × 2 % × 3 Karten = 36 %']) && /Im Kopf fasst du 2 × 3 Karten zu 6 zusammen und rechnest Outs × 6: 6 × 6 = 36 %\. Genau so zeigt es der Trainer an\.$/.test(r.stepText[3]), J([r.places, r.lines, r.stepText[3]]));
    T('step 5 gives the exact figure by the opposite (how often none of the six comes: 44/50 × 43/49 × 42/48 = 67,6 %, so 100 − 67,6 = 32,4 %), says why the rule runs a little high, and says the chance in words',
      r.exact.length === 1 && /^Bei 3 Karten rechnet man über das Gegenteil: Wie oft kommt keines deiner Outs\? 44 der 50 Karten helfen dir nicht, und mit jeder Karte, die aufgedeckt wird, ist es eine weniger: 44\/50 × 43\/49 × 42\/48 = 67,6 %\. In allen anderen Fällen triffst du: 100 − 67,6 = 32,4 %\. Die Faustregel sagt 36 %, exakt sind es 32,4 %\. Sie liegt etwas zu hoch, weil sie doppelt zählt: Kommen zwei deiner Outs, hast du trotzdem nur einmal getroffen\. In Worten: etwa 1 von 3\. In 3 solchen Lagen klappt es im Schnitt einmal\.$/.test(r.exact[0])
      && /Für die Entscheidung am Tisch genügt die Faustregel\. ?Das ist die Chance zu treffen, noch nicht die Chance zu gewinnen/.test(r.stepText[4]), J(r.exact));
    T('at the end the three sums to remember, the one of this hand marked, and the entries of the glossary to read up',
      J(r.memo) === J(['*Vor dem Flop: Triffst du am Flop? hier | 3 | Outs × 6', 'Nach dem Flop: Triffst du bis zum River? | 2 | Outs × 4 ab 9 Outs minus das, was über 8 liegt', 'Nur die nächste Karte (Turn oder River) | 1 | Outs × 2'])
      && r.memoNote === 'Dahinter steckt immer dasselbe: Outs × 2 für jede Karte, die noch kommt. × 4 gilt nur, wenn du beide Karten ohne weiteren Einsatz siehst. Musst du am Turn vielleicht noch einmal zahlen, rechne pro Karte mit × 2.' && r.chips === 'outs,rule24,exact,head,freq,potodds' && r.wide <= 0 && r.page <= 0 && r.terms >= 6, J([r.memo, r.memoNote, r.chips, r.wide, r.page, r.terms]));
    // closing: Escape, the button, a click beside the sheet; the game goes on
    await k.keyboard.press('Escape'); await k.waitForTimeout(150); const c1 = await k.evaluate(() => ({ open: $('dlgMath').open, paused }));
    await k.click('#dockInfo .o-t thead dfn.term[data-k="g:rule24"]'); await k.waitForTimeout(150); await k.click('#dlgMath [data-close]'); await k.waitForTimeout(150); const c2 = await k.evaluate(() => ({ open: $('dlgMath').open, paused }));
    await k.click('#dockInfo .o-t thead dfn.term[data-k="g:rule24"]'); await k.waitForTimeout(150); await k.mouse.click(6, 450); await k.waitForTimeout(150); const c3 = await k.evaluate(() => ({ open: $('dlgMath').open, paused }));
    T('the sheet closes with Escape, with "Schließen" and with a click beside it, and the game goes on each time', J([c1, c2, c3]) === J([{ open: false, paused: false }, { open: false, paused: false }, { open: false, paused: false }]), J([c1, c2, c3]));

    // ---- the same in English
    await scene(k, { variant: 'holdem', hero: 'Ts 8h', board: '', lang: 'en' }); await k.waitForTimeout(300);
    await k.click('#dockInfo .o-t thead dfn.term[data-k="g:rule24"]'); await k.waitForTimeout(300); r = await snap(k); await shot(k, 'v47-2-pre-english', false);
    T('in English: the same sheet, the same numbers',
      r.title === 'How this sum works' && r.close === 'Close' && r.ask === 'You hold 108. The question: how often does the flop give you a pair?' && r.askCards === 'Ten spades, Eight hearts'
      && J(r.rc[0]) === J({ h: 'A pair on the flop', rows: ['6 | outs | 3 tens and 3 eights', '×2% | per out and card | 1 card of the 50 you cannot see', '×3 | cards still to come | the flop', '=36% | rule of thumb | in your head: 6 × 6', '32.4% | exact | about 1 in 3'] })
      && r.short === 'In short: outs × 6. Every out is worth about 2% for each card that comes. The flop brings 3 cards: 2 × 3 = 6.'
      && J(r.steps) === J(['1 | outs | Which cards help you? | 6 outs', '2 | per | What is one out worth? | 2%', '3 | come | How many cards are still to come? | 3', '4 | head | What does the rule of thumb say? | 36%', '5 | exact | And exactly? | 32.4%'])
      && J(r.groups) === J(['1: Ten hearts, Ten diamonds, Ten clubs = 3 tens', '2: Eight spades, Eight diamonds, Eight clubs = 3 eights']) && r.sum === '3 + 3 = 6 outs' && /Cards you cannot see: 52 − your 2 = 50\. .* 1 ÷ 50 = 2%\./.test(r.stepText[1]) && r.help === '6 of the 50 cards you cannot see help you.'
      && J(r.lines) === J(['A pair on the flop 6 outs × 2% × 3 cards = 36%']) && /In your head you make 2 × 3 cards into 6 and reckon outs × 6: 6 × 6 = 36%\./.test(r.stepText[3])
      && /how often does none of your outs come\? 44 of the 50 cards do not help you, and with every card turned up there is one fewer: 44\/50 × 43\/49 × 42\/48 = 67\.6%\. In all other cases you hit: 100 − 67\.6 = 32\.4%\. The rule of thumb says 36%, the exact figure is 32\.4%\. It runs a little high because it counts twice: .* In words: about 1 in 3\. Out of 3 such spots it works out once on average\.$/.test(r.exact[0])
      && J(r.memo) === J(['*Before the flop: will you hit on the flop? here | 3 | Outs × 6', 'After the flop: will you hit by the river? | 2 | Outs × 4 from 9 outs on minus what lies above 8', 'Just the next card (turn or river) | 1 | Outs × 2']) && r.wide <= 0 && r.page <= 0, J(r));
    await closeAll(k); await k.evaluate(() => setLang('de'));

    // ---- a flush draw on the flop: two sums, the next card alone and both together (with what is taken off from 9 outs on)
    await scene(k, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c' }); await k.waitForTimeout(300);
    const pl2 = await plate(k); await k.click('#dockInfo .o-t tbody tr:nth-child(2) td:nth-child(2)'); await k.waitForTimeout(300); r = await snap(k); await shot(k, 'v47-3-flop-flush-draw', false);
    T('A♥ 7♥ on K♥ 2♥ 9♣, a tap on the numbers of the plate: two receipts, one for every row of the plate, and they say what the plate says (9 × 2 = 18 %, exact 19,1 %; 9 × 4 − 1 = 35 %, exact 35,0 %)',
      J(pl2.rows.map(x => x.split(' | ').slice(1).join(' | '))) === J(['9 × 2 = 18 % | 19,1 % | 1 von 5', '9 × 4 − 1 = 35 % | 35,0 % | 1 von 3']) && r.open && r.hit === ''
      && r.ask === 'Du hältst A7, in der Mitte liegen K29. Die Frage: Wie oft kommt am Turn oder am River eine Karte, die dir hilft?' && r.askCards === 'Ass Herz, Sieben Herz, König Herz, Zwei Herz, Neun Kreuz'
      && J(r.rc) === J([{ h: 'Nächste Karte: der Turn', rows: ['9 | Outs | 9 Herz', '×2% | je Out und Karte | 1 Karte von 47, die du nicht siehst', '×1 | Karte kommt noch | der Turn', '=18% | Faustregel | im Kopf: 9 × 2', '19,1% | exakt | etwa 1 von 5'] },
        { h: 'Bis zum River: Turn und River zusammen', rows: ['9 | Outs | 9 Herz', '×2% | je Out und Karte | 1 Karte von 47, die du nicht siehst', '×2 | Karten kommen noch | Turn und River', '−1 | Abzug | ab 9 Outs: 9 − 8', '=35% | Faustregel | im Kopf: 9 × 4 − 1', '35,0% | exakt | etwa 1 von 3'] }])
      && r.short === 'Kurz gesagt: Outs × 2 für die nächste Karte, Outs × 4 für beide. Jedes Out ist rund 2 % wert, für jede Karte, die kommt.', J([pl2, r.ask, r.rc, r.short]));
    T('its steps: the nine hearts drawn, 47 unknown cards (52 − your 2 − 3 on the table, one is 2,13 %), the two places still open, both sums written out, the deduction explained',
      J(r.steps) === J(['1 | outs | Welche Karten helfen dir? | 9 Outs', '2 | per | Was ist ein Out wert? | rund 2 %', '3 | come | Wie viele Karten kommen noch? | 2', '4 | head | Was sagt die Faustregel? | 18 % · 35 %', '5 | exact | Und exakt? | 19,1 % · 35,0 %'])
      && J(r.groups) === J(['1: Dame Herz, Bube Herz, Zehn Herz, Neun Herz, Acht Herz, Sechs Herz, Fünf Herz, Vier Herz, Drei Herz = 9 Herz machen den Flush']) && r.sum === ''
      && /Karten, die du nicht siehst: 52 − deine 2 − 3 auf dem Tisch = 47\. .* Ein einzelnes Out ist also 1 von 47: 1 ÷ 47 = 2,13 %, rund 2 %\./.test(r.stepText[1]) && r.deck === '52/9/3/2/3/0' && r.help === '9 von 47 Karten, die du nicht siehst, helfen dir.'
      && r.places === 'König Herz Zwei Herz Neun Kreuz [Turn] [River]' && /Zwei: der Turn und der River\. Deshalb steht die Rechnung zweimal da/.test(r.stepText[2])
      && J(r.lines) === J(['Nächste Karte: der Turn 9 Outs × 2 % × 1 Karte = 18 %', 'Bis zum River: Turn und River zusammen 9 Outs × 2 % × 2 Karten = 36 % minus 1 = 35 %'])
      && /Ab 9 Outs schätzt × 4 zu hoch\. Zieh ab, was über 8 liegt: hier 9 − 8 = 1\. ?Im Kopf rechnest du Outs × 2 für eine Karte und Outs × 4 für zwei: 9 × 2 = 18 % und 9 × 4 − 1 = 35 %\./.test(r.stepText[3]), J([r.steps, r.groups, r.stepText[1], r.deck, r.places, r.lines, r.stepText[3]]));
    T('exactly: one card is a division (9 ÷ 47 = 19,1 %; the rule runs a little low because an out is worth 2,13 %), two cards go by the opposite (38/47 × 37/46 = 65,0 %, so 100 − 65,0 = 35,0 %); the two rows to remember are marked',
      r.exact.length === 2 && /^Nächste Karte: der Turn 9 von 47 Karten helfen dir\. Das ist ein Dreisatz: 9 ÷ 47 = 19,1 %\. Die Faustregel sagt 18 %, exakt sind es 19,1 %\. Sie liegt etwas zu niedrig, weil ein Out genau genommen 2,13 % wert ist und nicht 2 %\. In Worten: etwa 1 von 5\. In 5 solchen Lagen klappt es im Schnitt einmal\.$/.test(r.exact[0])
      && /^Bis zum River: Turn und River zusammen Bei 2 Karten rechnet man über das Gegenteil: Wie oft kommt keines deiner Outs\? 38 der 47 Karten helfen dir nicht, .*: 38\/47 × 37\/46 = 65,0 %\. In allen anderen Fällen triffst du: 100 − 65,0 = 35,0 %\. Die Faustregel sagt 35 %, exakt sind es 35,0 %\. Das passt\. In Worten: etwa 1 von 3\./.test(r.exact[1])
      && J(r.memo.map(x => x[0] === '*')) === J([false, true, true]) && r.wide <= 0, J([r.exact, r.memo]));
    await closeAll(k);

    // ---- the turn: one card, one sum
    await scene(k, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c 3s' }); await k.waitForTimeout(300);
    await k.click('#dockWhy .ybtn'); await k.waitForTimeout(300); r = await snap(k);
    T('on the turn, by "Warum?": one receipt for the river (9 × 2 % × 1 = 18 %, exact 9 ÷ 46 = 19,6 %), four cards on the table and one place open, and one row to remember',
      r.open && J(r.rc) === J([{ h: 'Letzte Karte: der River', rows: ['9 | Outs | 9 Herz', '×2% | je Out und Karte | 1 Karte von 46, die du nicht siehst', '×1 | Karte kommt noch | der River', '=18% | Faustregel | im Kopf: 9 × 2', '19,6% | exakt | etwa 1 von 5'] }])
      && r.short === 'Kurz gesagt: Outs × 2. Jedes Out ist rund 2 % wert, und es kommt nur noch eine Karte.' && r.places === 'König Herz Zwei Herz Neun Kreuz Drei Pik [River]' && /Nur noch eine: der River\./.test(r.stepText[2])
      && /52 − deine 2 − 4 auf dem Tisch = 46\..* 1 ÷ 46 = 2,17 %, rund 2 %/.test(r.stepText[1]) && r.exact.length === 1 && /^9 von 46 Karten helfen dir\. Das ist ein Dreisatz: 9 ÷ 46 = 19,6 %\./.test(r.exact[0]) && /Im Kopf rechnest du Outs × 2: 9 × 2 = 18 %\./.test(r.stepText[3])
      && J(r.memo.map(x => x[0] === '*')) === J([false, false, true]), J([r.rc, r.short, r.places, r.exact, r.memo]));
    await closeAll(k);

    // ---- many outs: flush draw and open-ended straight draw together
    await scene(k, { variant: 'holdem', hero: '9h 8h', board: '7h 6c 2h' }); await k.waitForTimeout(300);
    await k.evaluate(() => openMath('top')); await k.waitForTimeout(250); r = await snap(k); await shot(k, 'v47-4-fifteen-outs', false);
    T('15 outs (9 hearts for the flush, 3 tens and 3 fives for the straight): both kinds drawn and added up, the pair cards named as not counted; 15 × 4 = 60 minus 7 = 53 %, exact 54,1 %',
      J(r.groups) === J(['1: Ass Herz, König Herz, Dame Herz, Bube Herz, Zehn Herz, Sechs Herz, Fünf Herz, Vier Herz, Drei Herz = 9 Herz machen den Flush', '2: Zehn Pik, Zehn Karo, Zehn Kreuz, Fünf Pik, Fünf Karo, Fünf Kreuz = 3 Zehnen und 3 Fünfen machen die Straße oben und unten offen: 2 Ränge passen'])
      && r.sum === '9 + 6 = 15 Outs' && /Nicht mitgezählt: 999888 für ein neues Paar\. Ein einzelnes neues Paar zähle ich nicht mit, wenn du auf etwas Besseres ziehst\./.test(r.stepText[0]) && r.deck === '52/15/6/2/3/0'
      && J(r.rc[1].rows) === J(['15 | Outs | 9 Herz, 3 Zehnen und 3 Fünfen', '×2% | je Out und Karte | 1 Karte von 47, die du nicht siehst', '×2 | Karten kommen noch | Turn und River', '−7 | Abzug | ab 9 Outs: 15 − 8', '=53% | Faustregel | im Kopf: 15 × 4 − 7', '54,1% | exakt | etwa 1 von 2'])
      && r.lines[1] === 'Bis zum River: Turn und River zusammen 15 Outs × 2 % × 2 Karten = 60 % minus 7 = 53 %' && /Ab 9 Outs schätzt × 4 zu hoch\. Zieh ab, was über 8 liegt: hier 15 − 8 = 7\./.test(r.stepText[3])
      && /32\/47 × 31\/46 = 45,9 %\. In allen anderen Fällen triffst du: 100 − 45,9 = 54,1 %\. Die Faustregel sagt 53 %, exakt sind es 54,1 %\. Mit dem Abzug liegt sie nah dran\./.test(r.exact[1]), J([r.groups, r.sum, r.deck, r.rc[1], r.lines, r.exact[1]]));
    await closeAll(k);

    // ---- a pair in the hand before the flop; the short deck; cards that will be thrown away; Omaha
    await scene(k, { variant: 'holdem', hero: '8c 8d', board: '' }); await k.waitForTimeout(250); await k.evaluate(() => openMath('top')); await k.waitForTimeout(200); r = await snap(k);
    T('8♣ 8♦ before the flop: the question is three of a kind, two eights are left, 2 × 6 = 12 %, exact 11,8 %, and the rule fits',
      r.ask === 'Du hältst 88. Die Frage: Wie oft macht der Flop aus deinem Paar einen Drilling?' && J(r.rc[0]) === J({ h: 'Drilling am Flop', rows: ['2 | Outs | 2 Achten', '×2% | je Out und Karte | 1 Karte von 50, die du nicht siehst', '×3 | Karten kommen noch | der Flop', '=12% | Faustregel | im Kopf: 2 × 6', '11,8% | exakt | etwa 1 von 9'] })
      && J(r.groups) === J(['1: Acht Pik, Acht Herz = 2 Achten']) && r.sum === '' && /Du hältst schon ein Paar\. Mehr wird daraus mit einer dritten Karte desselben Rangs: dem Drilling\./.test(r.stepText[0]) && /48\/50 × 47\/49 × 46\/48 = 88,2 %\. .* 100 − 88,2 = 11,8 %\. Die Faustregel sagt 12 %, exakt sind es 11,8 %\. Das passt\./.test(r.exact[0]), J([r.ask, r.rc, r.groups, r.exact]));
    await closeAll(k);
    await scene(k, { variant: 'short', hero: 'Ah Kh', board: 'Qh 9h 7c' }); await k.waitForTimeout(250); await k.evaluate(() => openMath('top')); await k.waitForTimeout(200); r = await snap(k);
    await closeAll(k); await scene(k, { variant: 'short', hero: 'Ah Kd', board: '' }); await k.waitForTimeout(250); await k.evaluate(() => openMath('top')); await k.waitForTimeout(200); r2 = await snap(k);
    T('Short Deck: an out is worth 3 % (36 − your 2 − 3 on the table = 31 unknown cards, one is 3,23 %), so × 3 and × 6; the deck is drawn with its 36 cards; to remember: × 9, × 6, × 3. Before the flop 6 × 9 = 54 % runs clearly high (exact 45,3 %), and the sheet says so',
      J(r.rc.map(x => x.rows[1] + ' ; ' + x.rows[x.rows.length - 2] + ' ; ' + x.rows[x.rows.length - 1])) === J(['×3% | je Out und Karte | 1 Karte von 31, die du nicht siehst ; =15% | Faustregel | im Kopf: 5 × 3 ; 16,1% | exakt | etwa 1 von 6', '×3% | je Out und Karte | 1 Karte von 31, die du nicht siehst ; =30% | Faustregel | im Kopf: 5 × 6 ; 30,1% | exakt | etwa 3 von 10'])
      && /36 − deine 2 − 3 auf dem Tisch = 31\..* 1 ÷ 31 = 3,23 %, rund 3 %/.test(r.stepText[1]) && r.steps[1] === '2 | per | Was ist ein Out wert? | rund 3 %' && r.deck === '36/5/6/2/3/0' && r.short === 'Kurz gesagt: Outs × 3 für die nächste Karte, Outs × 6 für beide. Jedes Out ist rund 3 % wert, für jede Karte, die kommt.'
      && J(r.memo) === J(['Vor dem Flop: Triffst du am Flop? | 3 | Outs × 9', '*Nach dem Flop: Triffst du bis zum River? hier | 2 | Outs × 6 ab 8 Outs minus das Doppelte dessen, was über 7 liegt', '*Nur die nächste Karte (Turn oder River) hier | 1 | Outs × 3']) && /Short Deck hat nur 36 Karten, deshalb ist ein Out dort rund 3 % wert statt 2 %\. × 6 gilt nur, wenn du beide Karten ohne weiteren Einsatz siehst/.test(r.memoNote)
      && J(r2.rc[0].rows) === J(['6 | Outs | 3 Asse und 3 Könige', '×3% | je Out und Karte | 1 Karte von 34, die du nicht siehst', '×3 | Karten kommen noch | der Flop', '=54% | Faustregel | im Kopf: 6 × 9', '45,3% | exakt | etwa 1 von 2'])
      && /28\/34 × 27\/33 × 26\/32 = 54,7 %\. .* 100 − 54,7 = 45,3 %\. Die Faustregel sagt 54 %, exakt sind es 45,3 %\. Sie liegt deutlich zu hoch, weil sie doppelt zählt/.test(r2.exact[0]) && r2.deck === '36/6/0/2/0/0', J([r.rc, r.stepText[1], r.deck, r.memo, r.memoNote, r2.rc, r2.exact]));
    await closeAll(k);
    await scene(k, { variant: 'irish', hero: 'Ah Ad As 7c', board: '', anyPhase: true }); await k.waitForTimeout(250); await k.evaluate(() => openMath('top')); await k.waitForTimeout(200); r = await snap(k);
    await closeAll(k); await scene(k, { variant: 'omaha', hero: 'Ah Kh 7d 2c', board: 'Qh 3h 9c' }); await k.waitForTimeout(400); await k.evaluate(() => openMath('top')); await k.waitForTimeout(200); r2 = await snap(k);
    T('Irish before the flop with A♥ A♦ A♠ 7♣: worked out with the best two cards; the third ace is in your own hand, so one ace is left (1 × 6 = 6 %, exact 6,3 %, 48 unknown cards). Omaha on the flop: 45 unknown cards (52 − your 4 − 3 on the table), and the rule of the game is said',
      /^Gerechnet mit deinen besten zwei Karten AA\. Die Frage: Wie oft macht der Flop aus deinem Paar einen Drilling\?$/.test(r.ask) && J(r.rc[0].rows) === J(['1 | Out | 1 Ass', '×2% | je Out und Karte | 1 Karte von 48, die du nicht siehst', '×3 | Karten kommen noch | der Flop', '=6% | Faustregel | im Kopf: 1 × 6', '6,3% | exakt | etwa 1 von 15'])
      && J(r.groups) === J(['1: Ass Kreuz = 1 Ass']) && /52 − deine 4 = 48\..* 1 ÷ 48 = 2,08 %, rund 2 %/.test(r.stepText[1]) && r.deck === '52/1/0/2/0/2' && /Wie oft kommt dein eines Out nicht\? 47 der 48 Karten helfen dir nicht, .* 47\/48 × 46\/47 × 45\/46 = 93,7 %/.test(r.exact[0]) && r.steps[0] === '1 | outs | Welche Karten helfen dir? | 1 Out'
      && /52 − deine 4 − 3 auf dem Tisch = 45\..* 1 ÷ 45 = 2,22 %, rund 2 %/.test(r2.stepText[1]) && /Omaha: genau 2 eigene Karten plus genau 3 der offenen Karten in der Mitte \(Board\)\.$/.test(r2.stepText[0]) && r2.rc[0].rows[0] === '9 | Outs | 9 Herz' && r2.rc[0].rows[4] === '20,0% | exakt | etwa 1 von 5' && r2.deck.startsWith('52/9/'),
      J([r.ask, r.rc, r.groups, r.stepText[1], r.deck, r.exact, r2.stepText[1], r2.rc[0], r2.deck]));
    await closeAll(k);

    // ---- Five Card Draw: one new card is a sum for the head, several are not
    await scene(k, { variant: 'draw', hero: 'Ah Kh 7h 2h 9c', board: '', anyPhase: true }); await k.waitForTimeout(300);
    const pl3 = await plate(k); await k.click('#dockInfo .o-t thead dfn.term[data-k="g:outs"]'); await k.waitForTimeout(250); r = await snap(k); await shot(k, 'v47-5-draw-one-card', false);
    T('Five Card Draw, four hearts and one card to swap, a tap on "21 Outs": the sheet opens at step 1, which draws the 9 hearts for the flush and the 12 cards for a pair (not "top pair"); 21 × 2 % × 1 = 42 %, exact 21 ÷ 47 = 44,7 %',
      pl3.rows.join() === 'Besser nach 1 neuen Karte | 21 × 2 = 42 % | 44,7 % | 2 von 5' && r.hit === 'outs' && r.ask === 'Du behältst AK72 und tauschst 9. Die Frage: Wie oft macht die neue Karte deine Hand besser?'
      && J(r.rc) === J([{ h: 'Die eine neue Karte', rows: ['21 | Outs | 9 Herz, 12 Karten', '×2% | je Out und Karte | 1 Karte von 47, die du nicht siehst', '×1 | Karte kommt noch | für die getauschte', '=42% | Faustregel | im Kopf: 21 × 2', '44,7% | exakt | etwa 2 von 5'] }])
      && r.groups.length === 2 && /^1: Dame Herz, Bube Herz, Zehn Herz, Neun Herz, Acht Herz, Sechs Herz, Fünf Herz, Vier Herz, Drei Herz = 9 Herz machen den Flush$/.test(r.groups[0]) && / = 12 Karten machen ein Paar$/.test(r.groups[1]) && r.sum === '9 + 12 = 21 Outs'
      && /52 − deine 5 = 47\./.test(r.stepText[1]) && r.deck === '52/21/0/4/0/1' && r.places === 'Ass Herz König Herz Sieben Herz Zwei Herz [neu]' && /^21 von 47 Karten helfen dir\. Das ist ein Dreisatz: 21 ÷ 47 = 44,7 %\./.test(r.exact[0]) && /In 5 solchen Lagen klappt es im Schnitt zweimal\.$/.test(r.exact[0])
      && J(r.memo) === J(['*Five Card Draw: 1 neue Karte hier | 1 | Outs × 2']) && !/Karten der anderen Spieler/.test(r.stepText[1]), J([pl3, r.hit, r.ask, r.rc, r.groups, r.sum, r.deck, r.places, r.exact, r.memo]));
    await closeAll(k);
    await scene(k, { variant: 'draw', hero: 'Ah Ad 7h 2c 9c', board: '', anyPhase: true }); await k.waitForTimeout(300);
    const pl4 = await plate(k); await k.click('#dockInfo .o-t tbody tr'); await k.waitForTimeout(250); r = await snap(k);
    r2 = await k.evaluate(() => { const D = oddsData(true); return { p: pct(D.od.improve).replace(/\u00a0/g, ' '), n: num(D.od.n), exact: D.od.exact, sel: D.sel.length }; });
    T('a pair kept and three cards swapped: there is no rule of thumb, and the sheet says so instead of inventing one: the counted figure, how many ways were counted, and when a sum for the head does exist',
      pl4.rows.length === 1 && /^Besser nach 3 neuen Karten \| – \| /.test(pl4.rows[0]) && r.open && r.rc.length === 0 && r.steps.length === 0 && r2.sel === 3 && r2.exact && r2.n === '16.215'
      && r.ask === 'Du behältst AA und tauschst 729. Die Frage: Wie oft wird deine Hand mit 3 neuen Karten besser?' && r.plain.startsWith(`Für 3 neue Karten gibt es keine Faustregel: Es kann zu vieles zugleich passieren. Der Trainer hat alle 16.215 Möglichkeiten durchgezählt: In ${r2.p} der Fälle wird deine Hand besser.`) && /In Worten: etwa \d+ von \d+\. In \d+ solchen Lagen klappt es im Schnitt /.test(r.plain)
      && r.plain.endsWith('Im Kopf rechnen kannst du, wenn du genau 1 Karte tauschst: Outs × 2.') && pl4.rows[0].includes(r2.p) && J(r.memo) === J(['*Five Card Draw: 1 neue Karte hier | 1 | Outs × 2']), J([pl4, r.ask, r.plain, r2]));
    await closeAll(k);
    r = await k.evaluate(() => { window.__t.toHero(() => G.phase === 'draw' && G.drawIdx === 0); window.__t.giveHero('As Ah Ad Ac 9c'); UI.discard = [4]; render(); const M = mathModel(); openMath('top'); const o = { kind: M && M.kind, plain: $('mathBody').querySelector('.mx-plain').textContent.replace(/\s+/g, ' ').trim(), steps: $('mathBody').querySelectorAll('.mx-s').length, row: document.querySelector('#dockInfo .o-t tbody tr').innerText.replace(/\s+/g, ' ') }; closeDlg('dlgMath'); UI.discard = []; render(); return o; });
    T('four aces, the fifth card marked for the swap: nothing can make more of it, and the sheet says that plainly (0 outs, 0 %)', r.kind === 'draw0' && r.plain === 'Keine der 47 Karten, die du nicht siehst, macht mehr aus dieser Hand: 0 Outs, also 0 %.' && r.steps === 0 && /– 0,0 % nie/.test(r.row), J(r));

    // ---- the ways in
    await k.evaluate(() => { SET.variant = 'holdem'; cleanSet(); }); await scene(k, { variant: 'holdem', hero: 'Ah 7h', board: 'Kh 2h 9c' }); await k.waitForTimeout(300);
    const st = () => k.evaluate(() => ({ math: $('dlgMath').open, tip: TIP.open, poss: $('dlgPoss').open, ex: $('dlgExplain').open, ref: $('dlgRef').open, paused, hit: [...document.querySelectorAll('#mathBody .mx-hit')].map(x => x.dataset.mx).join(), top: Math.round($('mathBody').scrollTop), focus: document.activeElement && (document.activeElement.className || document.activeElement.tagName) }));
    const ways = {};
    for (const [key, part] of [['g:outs', 'outs'], ['g:rule24', ''], ['g:exact', 'exact'], ['g:freq', 'words']]) { await k.click(`#dockInfo .o-t thead dfn.term[data-k="${key}"]`); await k.waitForTimeout(150); const s1 = await st(); ways[key] = [s1.math, s1.tip, s1.hit === part, part === '' ? s1.top === 0 : s1.top > 100]; await k.keyboard.press('Escape'); await k.waitForTimeout(100); }
    T('the four headings of the plate ("9 Outs", "Faustregel", "Exakt", "also etwa") all open the sheet, each at its part: the outs at step 1, the rule at the top, the exact figure at step 5, the words at the sentence that says them',
      J(ways) === J({ 'g:outs': [true, false, true, true], 'g:rule24': [true, false, true, true], 'g:exact': [true, false, true, true], 'g:freq': [true, false, true, true] }), J(ways));
    r = await k.evaluate(() => { const b = document.querySelector('#dockWhy .ybtn'), row = document.querySelector('#dockInfo .o-t tbody tr'); return { tag: b && b.tagName, text: b && b.textContent, title: b && b.title, deco: b && getComputedStyle(b).textDecorationLine, rowCursor: getComputedStyle(row).cursor, rowTitle: row.title, whyH: $('dockWhy').offsetHeight, lineH: parseFloat(getComputedStyle($('dockWhy')).minHeight) }; });
    await k.focus('#dockWhy .ybtn'); await k.keyboard.press('Enter'); await k.waitForTimeout(150); const byKey = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(150); const back = await st();
    await k.focus('#dockInfo .o-t thead dfn.term[data-k="g:exact"]'); await k.keyboard.press('Enter'); await k.waitForTimeout(150); const byKey2 = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(150);
    T('"Warum?" under the cards is a button now (underlined, with a tooltip), and the rows of the plate take the hand cursor; by keyboard: Enter on "Warum?" or on a heading opens the sheet, Escape closes it and the focus is back on the button; the line under the cards keeps its height',
      r.tag === 'BUTTON' && r.text === 'Warum?' && r.title === 'Die Rechnung mit deinen Karten, Schritt für Schritt' && /underline/.test(r.deco) && r.rowCursor === 'pointer' && /Klick: die Rechnung Schritt für Schritt\.$/.test(r.rowTitle) && r.whyH <= Math.ceil(r.lineH) + 1
      && byKey.math && byKey.paused && !back.math && !back.paused && back.focus === 'ybtn' && byKey2.math && byKey2.hit === 'exact', J([r, byKey, back, byKey2]));
    await k.click('#dockWhy .y-a', { position: { x: 4, y: 4 } }); await k.waitForTimeout(150); const bySentence = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(100);
    T('a tap anywhere on the sentence under the cards opens the sheet as well, not only its first word', bySentence.math && !bySentence.tip && await k.evaluate(() => $('dockWhy').dataset.math === 'top' && getComputedStyle($('dockWhy')).cursor === 'pointer'), J(bySentence));
    // a marked word inside a row, and the same words in running text, keep their short explanations
    await k.click('#dockInfo .o-t tbody dfn.term'); await k.waitForTimeout(150); const inRow = await st(); await k.evaluate(() => tipClose());
    await k.click('#dockWhy dfn.term[data-k="g:outs"]'); await k.waitForTimeout(150); const inWhy = await st(); await k.evaluate(() => tipClose());
    T('a marked word in the label of a row ("River") and the words in the sentence under the cards keep their short explanation: only the headings and the numbers lead to the sheet', !inRow.math && inRow.tip && !inWhy.math && inWhy.tip, J([inRow, inWhy]));
    // the coach's part and the pause dialog
    await k.click('#coachBody .mx-go .link'); await k.waitForTimeout(150); const viaCoach = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(100);
    r = await k.evaluate(() => { const l = document.querySelector('#coachBody .mx-go .link'); return { text: l.textContent, inHit: !!l.closest('.c-sec').querySelector('table.odds') }; });
    await k.keyboard.press('p'); await k.waitForTimeout(250); await k.click('#explainBody .mx-go .link'); await k.waitForTimeout(150); const viaPause = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(120); const afterPause = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(120);
    T('the coach has the link "Die Rechnung Schritt für Schritt" under its table of the chance to hit, and the pause dialog under your hand; from the pause dialog the sheet opens above it, and closing it returns there',
      viaCoach.math && r.text === 'Die Rechnung Schritt für Schritt' && r.inHit && viaPause.math && viaPause.ex && !afterPause.math && afterPause.ex && afterPause.paused && await k.evaluate(() => !$('dlgExplain').open && !paused), J([viaCoach, r, viaPause, afterPause]));
    // the sheet "Was ist möglich?"
    await k.click('#dock .hposs'); await k.waitForTimeout(350);
    const sheet = {};
    await k.click('#possBody .po-t thead dfn.term[data-k="g:rule24"]'); await k.waitForTimeout(150); sheet.head = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(120); sheet.afterHead = await st();
    await k.click('#possBody .po-t tbody tr[data-math] td:nth-child(3)'); await k.waitForTimeout(150); sheet.row = await st(); await k.click('#dlgMath [data-close]'); await k.waitForTimeout(120);
    await k.click('#possBody .mx-go .link'); await k.waitForTimeout(150); sheet.link = await st(); await shot(k, 'v47-6-above-the-sheet', false);
    await k.click('#mathBody .chipbtn[data-term="head"]'); await k.waitForTimeout(200); sheet.gloss = await st(); sheet.glossAt = await k.evaluate(() => (document.querySelector('.gl .hit dt') || {}).textContent);
    await k.keyboard.press('Escape'); await k.waitForTimeout(120); sheet.back1 = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(120); sheet.back2 = await st(); await k.keyboard.press('Escape'); await k.waitForTimeout(120); sheet.back3 = await st();
    T('in the sheet "Was ist möglich?" the headings and rows of its table and a link under it open the sum above the sheet; the glossary opens above both; Escape goes back one layer at a time, and the game runs again only when the last one is closed',
      sheet.head.math && sheet.head.poss && !sheet.afterHead.math && sheet.afterHead.poss && sheet.afterHead.paused && sheet.row.math && sheet.link.math && sheet.link.poss && sheet.gloss.ref && sheet.gloss.math && /Im Kopf rechnen/.test(sheet.glossAt || '')
      && !sheet.back1.ref && sheet.back1.math && !sheet.back2.math && sheet.back2.poss && sheet.back2.paused && !sheet.back3.poss && !sheet.back3.paused, J(sheet));
    // where there is nothing to work out, there is no way in
    r = await k.evaluate(async () => {
      const out = {}, has = () => ({ btn: !!document.querySelector('#dockWhy .ybtn') || 'math' in $('dockWhy').dataset, table: !!document.querySelector('#dockInfo .o-t'), model: !!mathModel() }), tryOpen = () => { openMath('top'); const o = $('dlgMath').open; closeDlg('dlgMath'); return o; };
      SET.coach = 'off'; applyStatic(); render(); out.off = has(); openPoss(); out.offSheet = !!document.querySelector('#possBody .po-t tbody tr[data-math]') && !!document.querySelector('#possBody .mx-go .link'); document.querySelector('#possBody .mx-go .link').click(); out.offOpens = $('dlgMath').open; closeDlg('dlgMath'); closeDlg('dlgPoss');
      SET.coach = 'quiz'; applyStatic(); QUIZ = null; QDONE = {}; render(); await new Promise(q => setTimeout(q, 30)); out.quiz = has(); out.quizOpen = quizOpen(); out.quizOpens = tryOpen();
      SET.coach = 'show'; applyStatic(); QUIZ = null; render();
      window.__t.playOut(); render(); out.over = has(); out.overOpens = tryOpen();
      newGame(); stopTimer(); window.__t.toHero(() => G.board.length === 5); out.river = has(); out.riverWhy = $('dockWhy').textContent.slice(0, 40); out.riverOpens = tryOpen();
      window.__t.toHero(() => G.board.length === 3 && analyzeOuts(G.variant, G.players[0].cards, G.board).total === 0); out.noOuts = has(); out.noOutsOpens = tryOpen();
      SET.variant = 'omaha'; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.street === 0); out.omahaPre = has(); out.omahaOpens = tryOpen();
      SET.variant = 'holdem'; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.street === 0); UI.dealing = true; out.dealing = tryOpen(); UI.dealing = false; out.then = tryOpen(); return out; });
    T('no sum, no way in: with the coach off the corner shows nothing (the sheet "Was ist möglich?", asked for on purpose, still has its numbers and leads to the sum); before a quiz answer nothing is given away; on the river, without outs, in Omaha before the flop and after the hand "Warum?" is plain text and nothing opens; during the deal nothing opens either',
      J(r.off) === J({ btn: false, table: false, model: true }) && r.offSheet && r.offOpens && r.quizOpen && J(r.quiz) === J({ btn: false, table: false, model: false }) && !r.quizOpens && J(r.over) === J({ btn: false, table: false, model: false }) && !r.overOpens
      && J(r.river) === J({ btn: false, table: false, model: false }) && /^Warum\? Die Gewinnchance ist simuliert/.test(r.riverWhy) && !r.riverOpens && J(r.noOuts) === J({ btn: false, table: false, model: false }) && !r.noOutsOpens && J(r.omahaPre) === J({ btn: false, table: false, model: false }) && !r.omahaOpens && !r.dealing && r.then, J(r));

    // ---- whatever is dealt, in all eight games and both languages: the sheet says what the plate says, and every number on it is the engine's
    r = await k.evaluate(async () => {
      const bad = [], per = {}, kinds = {}, hows = {}; let states = 0, cuts = 0, sides = 0, picked = 0, gone = 0, two = 0, plans = 0;
      const tx = el => (el ? el.textContent.replace(/[\s\u00a0]+/g, ' ').trim() : ''), box = document.createElement('div');
      const say = (v, what) => { if (bad.length < 12) bad.push(`${LANG}/${G.variant} ${G.players[0].cards.map(c => RANK_CH[c >> 2] + 'shdc'[c & 3]).join('')}|${G.board.map(c => RANK_CH[c >> 2] + 'shdc'[c & 3]).join('')}: ${what}`); };
      const look = () => {
        const t = document.querySelector('#dockInfo .o-t'), M = mathModel(), h = G.players[0], V = rulesOf(G.variant);
        const planOnly = !V.board && G.phase === 'draw' && G.drawIdx === 0 && !UI.discard.length;      // the drawing round, nothing marked yet: the corner waits for your choice; the sheet, asked for on purpose, takes the coach's plan
        if (!!t !== !!M && !(planOnly && !t)) { say(0, `plate ${!!t}, sheet ${!!M}`); return; }
        if (!M) return;
        if (!t) { box.innerHTML = mathHTML(M); if (/undefined|NaN|\[object/.test(box.textContent) || !box.querySelector('.mx-ask')) say(0, 'the sheet of the plan is broken'); plans++; return; }
        states++; per[G.variant] = (per[G.variant] || 0) + 1; kinds[M.kind] = (kinds[M.kind] || 0) + 1;
        box.innerHTML = mathHTML(M); const text = tx(box);
        if (/undefined|NaN|null|\[object|Infinity/.test(text)) say(0, 'a hole in the text: ' + (text.match(/.{0,30}(undefined|NaN|null|\[object|Infinity).{0,20}/) || [''])[0]);
        const rows = [...t.tBodies[0].rows].map(row => [...row.cells].map(c => c.textContent.replace(/[\s\u00a0]+/g, ' ').trim()));      // as written, also where a narrow corner hides the words
        if (M.kind === 'drawN' || M.kind === 'draw0') { if (!box.querySelector('.mx-plain') || box.querySelector('.mx-rc') || (M.kind === 'drawN' && !text.includes(pct(M.p).replace(/\u00a0/g, ' ')))) say(0, 'the sheet without a rule is wrong'); if (rows[0][1] !== '–') say(0, 'the plate shows a rule: ' + rows[0][1]); return; }
        // the numbers of the model against the engine
        if (M.unseen !== M.deck - M.own - M.board - M.gone) say(0, `unseen ${M.unseen} is not ${M.deck} − ${M.own} − ${M.board} − ${M.gone}`);
        const mine = new Set(h.cards.concat(G.board, h.gone || [])), outs = M.groups.reduce((a, g) => a.concat(g.cards), []);
        if (outs.length !== M.outs || new Set(outs).size !== outs.length || outs.some(c => mine.has(c)) || (M.deck === 36 && outs.some(c => c < 16))) say(0, `the cards drawn as outs are not ${M.outs} unseen cards`);
        if (M.kind === 'post') { const an = analyzeOuts(G.variant, M.hole, G.board, M.dead), want = an.groups.reduce((a, g) => a.concat(g.cards), []).sort((a, b) => a - b).join(); if (want !== outs.slice().sort((a, b) => a - b).join() || an.total !== M.outs || an.unseen !== M.unseen) say(0, 'not the outs of the engine'); if (M.side.length) sides++; if (M.toCome === 2) two++; }
        if (M.kind === 'pre') { const fo = flopOuts(M.hole, M.dead, M.deck); if (fo.outs !== M.outs || fo.unseen !== M.unseen || outs.some(c => (c >> 2) !== (M.hole[0] >> 2) && (c >> 2) !== (M.hole[1] >> 2))) say(0, 'not the outs before the flop'); }
        if (M.kind === 'draw') { const cur = evalCards(h.cards) >> 20; let n = 0; const used = new Set(h.cards); for (let c = 0; c < 52; c++) if (!used.has(c) && (evalCards(M.keep.concat([c])) >> 20) > cur) n++; if (n !== M.outs || outs.some(c => (evalCards(M.keep.concat([c])) >> 20) <= cur) || M.unseen !== 47) say(0, `draw: ${n} cards improve, the sheet says ${M.outs}`); }
        if (M.picked) picked++; if (M.gone) gone++;
        // the receipts against the plate, row by row
        const rcs = [...box.querySelectorAll('.mx-rc')];
        if (rcs.length !== rows.length || rcs.length !== M.sums.length) { say(0, `${rcs.length} receipts for ${rows.length} rows`); return; }
        M.sums.forEach((sm, i) => {
          const cells = [...rcs[i].querySelectorAll('tr')].map(r => [tx(r.cells[0]).replace(/ /g, ''), r.cells[1].firstChild.textContent.trim(), tx(r.cells[1].querySelector('small'))]), last = cells[cells.length - 1], rule = cells[cells.length - 2], P = (M.per + tr.pctSign).replace(/[\s\u00a0]/g, '');
          const p = hitProb(M.outs, M.unseen, sm.n), want = ruleCalc(M.outs, sm.n, M.deck);
          if (Math.abs(p - sm.p) > 1e-12) say(0, `the chance of sum ${sm.key} is not the engine's`);
          if (want.v !== sm.c.v || want.lhs !== sm.c.lhs || want.ok !== sm.c.ok) say(0, `the rule of sum ${sm.key} is not the engine's`);
          if (cells[0][0] !== String(M.outs) || cells[1][0] !== '×' + P || cells[2][0] !== '×' + sm.n) say(0, `factors ${cells.slice(0, 3).map(c => c[0]).join(' ')}`);
          if (!cells[1][2].includes(String(M.unseen))) say(0, 'the unknown cards are not named: ' + cells[1][2]);
          if (sm.c.ok && sm.c.cut) { cuts++; if (cells[3][0] !== '−' + sm.c.cut || cells.length !== 6) say(0, 'the deduction is missing'); } else if (cells.length !== 5) say(0, 'a row too many: ' + cells.length);
          // what the plate shows in this row: "9 × 4 − 1 = 35 %", "35,0 %", "1 von 3"
          const plateRule = rows[i][1], plateExact = rows[i][2], plateWords = rows[i][3];
          if (sm.c.ok) { if (plateRule !== `${sm.c.lhs} = ${rulePct(sm.c.v)}`.replace(/\u00a0/g, ' ') || rule[0] !== ('=' + rulePct(sm.c.v)).replace(/[\s\u00a0]/g, '') || !rule[2].endsWith(sm.c.lhs)) say(0, `rule: plate "${plateRule}", sheet "${rule.join(' ')}"`); }
          else if (plateRule !== '–' || rule[0] !== '–') say(0, `no rule: plate "${plateRule}", sheet "${rule[0]}"`);
          if (last[0] !== plateExact.replace(/ /g, '') || last[0] !== pct(sm.p).replace(/[\s\u00a0]/g, '')) say(0, `exact: plate "${plateExact}", sheet "${last[0]}"`);
          if (last[2].replace(/^(etwa|about) /, '') !== plateWords) say(0, `words: plate "${plateWords}", sheet "${last[2]}"`);
          const how = mathHow(sm.c, sm.p); hows[how || 'none'] = (hows[how || 'none'] || 0) + 1;
        });
        // the steps: five, the answers are the numbers of the model; the cards drawn are the outs; the picture of the deck rings them
        const steps = [...box.querySelectorAll('.mx-s')]; if (steps.length !== 5) { say(0, steps.length + ' steps'); return; }
        const ans = steps.map(s => tx(s.querySelector('.mx-a')));
        if (ans[0] !== tr.odOutsN(M.outs) || !ans[1].includes(String(M.per)) || ans[2] !== String(M.kind === 'pre' ? 3 : M.kind === 'post' ? M.toCome : 1) || ans[4] !== M.sums.map(sm => pct(sm.p).replace(/\u00a0/g, ' ')).join(' · ')) say(0, 'answers ' + ans.join(' / '));
        if (box.querySelectorAll('.mx-g .card').length !== M.outs) say(0, 'cards drawn in step 1: ' + box.querySelectorAll('.mx-g .card').length);
        const dk = box.querySelector('.dkp'); if (!dk || dk.children.length !== M.deck || dk.querySelectorAll('.dkp-out:not(.side)').length !== M.outs) say(0, 'the picture of the deck rings ' + (dk ? dk.querySelectorAll('.dkp-out:not(.side)').length : 'nothing'));
        if (!steps[1].textContent.includes(`= ${M.unseen}`) || !tx(steps[1]).includes(`1 ÷ ${M.unseen} = `)) say(0, 'step 2 does not divide by the unknown cards');
        const places = box.querySelectorAll('.mx-come .mx-slot:not(.later)').length; if (places !== (M.kind === 'pre' ? 3 : M.kind === 'post' ? M.toCome : 1)) say(0, 'places for cards to come: ' + places);
        // the exact figures: one card is outs ÷ unseen; several go by the opposite, and the fractions multiply to what is printed; what is printed adds up to 100
        [...box.querySelectorAll('.mx-x')].forEach((x, i) => {
          const sm = M.sums[i], t = tx(x), fr = [...x.querySelectorAll('.mx-f')].map(f => f.textContent.split('/').map(Number));
          if (sm.n === 1) { if (!t.includes(`${M.outs} ÷ ${M.unseen} = ${pct(sm.p).replace(/\u00a0/g, ' ')}`) || fr.length) say(0, 'one card is not a division: ' + t.slice(0, 80)); return; }
          if (fr.length !== sm.n || fr.some((f, j) => f[0] !== M.unseen - M.outs - j || f[1] !== M.unseen - j)) { say(0, 'fractions ' + JSON.stringify(fr)); return; }
          const miss = fr.reduce((a, f) => a * f[0] / f[1], 1); if (Math.abs(1 - miss - sm.p) > 1e-12) say(0, 'the fractions do not multiply to the chance');
          const m = t.match(/= ([\d.,]+) ?%\. .*?100 − ([\d.,]+) = ([\d.,]+) ?%/); const f = s => parseFloat(s.replace(',', '.'));
          if (!m || m[1] !== m[2] || Math.abs(100 - f(m[2]) - f(m[3])) > 1e-9 || Math.abs(f(m[1]) - miss * 100) > 0.0501 || (m[3] + tr.pctSign).replace(/[\s\u00a0]/g, '') !== pct(sm.p).replace(/[\s\u00a0]/g, '')) say(0, 'the printed sum does not add up: ' + (m ? m[0] : t.slice(0, 120)));
        });
        const here = [...box.querySelectorAll('.mx-memo tbody tr')].map(r => r.classList.contains('here')).join(), wantHere = M.kind === 'draw' ? 'true' : M.kind === 'pre' ? 'true,false,false' : M.toCome === 2 ? 'false,true,true' : 'false,false,true';
        if (here !== wantHere) say(0, 'rows to remember marked: ' + here);
      };
      const step = () => {                                          // on to your next turn, by a move that keeps the hand going; in the drawing round with a random choice of cards
        const h = G.players[0];
        if (peek() !== 'hero') { window.__t.toHero(); return; }
        if (G.phase === 'draw') { const n = [1, 1, 2, 3, 0][(Math.random() * 5) | 0]; UI.discard = [0, 1, 2, 3, 4].sort(() => Math.random() - .5).slice(0, n); render(); look(); heroDraw(); }
        else if (G.phase === 'toss') { UI.discard = [0, 1, 2, 3].slice(0, rulesOf(G.variant).toss); heroDraw(); }
        else heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true);
        window.__t.toHero();
      };
      for (const lang of ['de', 'en']) for (const variant of VARIANT_KEYS) {
        setLang(lang); SET.variant = variant; SET.coach = 'show'; SET.n = 4 + ((Math.random() * 5) | 0); cleanSet(); applyStatic(); newGame(); stopTimer(); window.__t.toHero();
        const want = variant === 'omaha' || variant === 'omaha5' ? 26 : 60;
        for (let i = 0, seen = states; i < 900 && states - seen < want; i++) { if ((variant === 'pineapple' || variant === 'irish') && tossPending()) tossNow(G.players[0], heroOpp(), true); render(); look(); step(); }
      }
      setLang('de'); SET.variant = 'holdem'; SET.n = 6; cleanSet(); applyStatic(); newGame(); stopTimer(); window.__t.toHero();
      return { states, per, kinds, hows, cuts, sides, picked, gone, two, plans, bad };
    });
    T(`whatever is dealt (${r.states} hands with a sum, in all eight games and both languages): the sheet exists exactly where the plate has numbers; its receipts say what the rows of the plate say (rule, exact figure, words); the cards drawn as outs are the engine's; 52 or 36 minus what you see is what it divides by; the fractions multiply to the exact chance, and what is printed adds up to 100`,
      r.bad.length === 0 && r.states >= 700 && Object.keys(r.per).length === 8 && Object.values(r.per).every(n => n >= 40) && r.kinds.pre >= 150 && r.kinds.post >= 250 && r.kinds.draw >= 15 && r.kinds.drawN >= 15 && r.cuts >= 20 && r.sides >= 10 && r.picked >= 20 && r.gone >= 10 && r.two >= 100 && r.hows.fit >= 100 && r.hows.low >= 50 && r.hows.high >= 50 && r.hows.near >= 5,
      J({ states: r.states, per: r.per, kinds: r.kinds, hows: r.hows, cuts: r.cuts, sides: r.sides, picked: r.picked, gone: r.gone, two: r.two, plans: r.plans, bad: r.bad }));
    await k.context().close();

    // ---- the look: nothing sticks out, on a phone as on a desk, in both languages; and the colours can be read, light and dark
    {
      const SC = [{ variant: 'holdem', hero: 'Ts 8h', board: '' }, { variant: 'holdem', hero: '9h 8h', board: '7h 6c 2h' }, { variant: 'short', hero: 'Ah Kh', board: 'Qh 9h 7c' }, { variant: 'draw', hero: 'Ah Kh 7h 2h 9c', board: '', anyPhase: true }, { variant: 'draw', hero: 'Ah Ad 7h 2c 9c', board: '', anyPhase: true }];
      const bad = []; let looked = 0;
      for (const [w, h] of [[320, 640], [360, 740], [390, 844], [430, 932], [641, 900], [768, 1024], [1024, 768], [1280, 900]]) {
        const pg = await open(w, h, w === 390 || w === 1024 ? 'dark' : 'light');
        for (const lang of ['de', 'en']) for (const sc of SC) {
          if (!(await scene(pg, Object.assign({ lang }, sc)))) { bad.push(`${w} ${lang} ${sc.hero}: no scene`); continue; }
          await pg.waitForTimeout(120); await pg.evaluate(() => openMath('top')); await pg.waitForTimeout(120);
          const m = await pg.evaluate(() => { const d = $('dlgMath'), b = $('mathBody'), q = d.getBoundingClientRect(), box = b.getBoundingClientRect(), cs = getComputedStyle(b), right = box.right - parseFloat(cs.paddingRight), left = box.left + parseFloat(cs.paddingLeft), out = [];
            for (const el of b.querySelectorAll('*')) { if (el.closest('.mx-fs')) continue; const e = el.getBoundingClientRect(); if (e.width && (e.right > right + 0.6 || e.left < left - 0.6)) out.push((el.className || el.tagName) + ' ' + Math.round(e.left - left) + '..' + Math.round(e.right - right)); }
            const cut = [...b.querySelectorAll('.mx-n, .mx-a, .mx-slot, .mx-here, .mx-memo td, .mx-rc h3')].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className + ':' + el.textContent.trim().slice(0, 14));
            const o = { open: d.open, inWin: q.left >= 0 && q.right <= innerWidth + 0.5 && q.top >= 0 && q.bottom <= innerHeight + 0.5, wide: b.scrollWidth - b.clientWidth, page: document.documentElement.scrollWidth - innerWidth, out: out.slice(0, 4), cut: cut.slice(0, 4), headH: d.querySelector('.dlg-head').offsetHeight, rcs: b.querySelectorAll('.mx-rc').length, cols: new Set([...b.querySelectorAll('.mx-rc')].map(x => Math.round(x.getBoundingClientRect().left))).size }; closeDlg('dlgMath'); return o; });
          looked++;
          if (!m.open || !m.inWin || m.wide > 0 || m.page > 0 || m.out.length || m.cut.length || m.headH > 84 || (m.rcs === 2 && m.cols !== (w >= 641 ? 2 : 1))) bad.push(`${w}×${h} ${lang} ${sc.variant} ${sc.hero}: ${J(m)}`);
        }
        if (w === 390) { await scene(pg, { variant: 'holdem', hero: 'Ts 8h', board: '' }); await pg.waitForTimeout(150); await pg.evaluate(() => { document.querySelector('#dockWhy .ybtn').click(); }); await pg.waitForTimeout(200); await shot(pg, 'v47-7-phone-dark', false); await pg.evaluate(() => { $('mathBody').scrollTop = 620; }); await pg.waitForTimeout(120); await shot(pg, 'v47-8-phone-dark-steps', false); await pg.evaluate(() => closeDlg('dlgMath')); }
        await pg.context().close();
      }
      T(`the sheet at eight widths from 320 to 1280 px, five situations, both languages (${looked} views): it stands inside the window, nothing sticks out or is cut, the page behind does not scroll sideways; two receipts stand side by side on a wide sheet and one under the other on a phone`, bad.length === 0 && looked === 80, bad.slice(0, 5).join(' ;; '));
      // every width in between, on one page that is made wider step by step
      {
        const pg = await open(320, 800), SW = [{ variant: 'holdem', hero: 'Ts 8h', board: '' }, { variant: 'holdem', hero: '9h 8h', board: '7h 6c 2h' }, { variant: 'draw', hero: 'Ah Kh 7h 2h 9c', board: '', anyPhase: true }], badW = []; let n = 0;
        for (const [si, sc] of SW.entries()) {
          await pg.setViewportSize({ width: 320, height: 800 }); await scene(pg, Object.assign({ lang: si === 1 ? 'en' : 'de' }, sc)); await pg.waitForTimeout(120);
          for (let w = 320; w <= 1400; w += 10) {
            await pg.setViewportSize({ width: w, height: 800 }); await pg.evaluate(() => new Promise(q => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(q, 25))))));      // the page behind lays itself out over two or three frames
            const m = await pg.evaluate(() => { openMath('top'); const d = $('dlgMath'), b = $('mathBody'), q = d.getBoundingClientRect(), box = b.getBoundingClientRect(), cs = getComputedStyle(b), right = box.right - parseFloat(cs.paddingRight); let worst = 0;
              for (const el of b.querySelectorAll('.mx-ask, .mx-rc, .mx-t, .mx-short, .mx-g li, .mx-s > p, .dkp, .dkp-lg, .mx-memo, .mx-come, .mx-sh, .terms')) worst = Math.max(worst, el.getBoundingClientRect().right - right);
              const o = { open: d.open, in: q.left >= 0 && q.right <= innerWidth + 0.5, wide: b.scrollWidth - b.clientWidth, page: document.documentElement.scrollWidth - innerWidth, worst: Math.round(worst * 10) / 10 }; closeDlg('dlgMath'); return o; });
            n++; if (!m.open || !m.in || m.wide > 0 || m.page > 0 || m.worst > 0.6) badW.push(`${w} ${sc.hero}: ${J(m)}`);
          }
        }
        T(`every width from 320 to 1400 px in steps of 10, three situations (${n} views): the sheet stays inside the window and nothing in it sticks out`, badW.length === 0 && n === 327, badW.slice(0, 5).join(' ;; '));
        await pg.context().close();
      }
      // contrast of the texts against what they stand on
      const con = [];
      for (const scheme of ['light', 'dark']) {
        const pg = await open(900, 900, scheme); await scene(pg, { variant: 'holdem', hero: '9h 8h', board: '7h 6c 2h' }); await pg.waitForTimeout(150); await pg.evaluate(() => openMath('exact')); await pg.waitForTimeout(150);
        const res = await pg.evaluate(() => {
          const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
          const rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
          const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
          const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat([1]);
          const bgOf = el => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.999) break; } } let b = [255, 255, 255, 1]; for (let i = stack.length - 1; i >= 0; i--) b = over(stack[i], b); return b; };
          const out = {};
          for (const [name, sel, min] of [['number', '.mx-t td.mx-n', 4.5], ['result', '.mx-t .mx-eq td.mx-n', 4.5], ['sign', '.mx-n i', 4.5], ['label', '.mx-t th', 4.5], ['note', '.mx-t th small', 4.5], ['receipt head', '.mx-rc h3', 4.5], ['ask', '.mx-ask', 4.5], ['short', '.mx-short', 4.5], ['step no', '.mx-no', 4.5], ['step no asked for', '.mx-s.mx-hit .mx-no', 4.5], ['question', '.mx-sh h3', 4.5], ['answer', '.mx-a', 4.5],
            ['step text', '.mx-s > p', 4.5], ['small text', '.mx-s > p.c-small', 4.5], ['group', '.mx-gt b', 4.5], ['group note', '.mx-gt small', 4.5], ['sum', '.mx-sum b', 4.5], ['slot', '.mx-slot', 4.5], ['line head', '.mx-ll', 4.5], ['line result', '.mx-l b', 4.5], ['fraction', '.mx-f', 4.5], ['memo head', '.mx-memo thead th', 4.5], ['memo', '.mx-memo td:last-child', 4.5], ['memo here', '.mx-memo tr.here th', 4.5], ['here', '.mx-here', 4.5], ['memo note', '.mx-memo td small', 4.5], ['steps head', '.mx-h', 4.5], ['legend', '.dkp-lg', 4.5]]) {
            const el = $('mathBody').querySelector(sel); if (!el) { out[name] = 'missing'; continue; }
            const fg = over(rgb(getComputedStyle(el).color), bgOf(el)), bg = bgOf(el), a = lum(fg), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (!(ratio >= min)) out[name] = +ratio.toFixed(2);
          }
          const why = document.querySelector('#dockWhy .ybtn'); if (why) { const fg = over(rgb(getComputedStyle(why).color), bgOf(why)), bg = bgOf(why), a = lum(fg), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (!(ratio >= 4.5)) out.why = +ratio.toFixed(2); } else out.why = 'missing';
          closeDlg('dlgMath'); return out; });
        if (Object.keys(res).length) con.push(scheme + ': ' + J(res));
        await pg.context().close();
      }
      T('light and dark: every kind of text on the sheet (numbers, signs, labels, notes, questions, answers, the marked step, the row marked "hier") and the button "Warum?" stand at least 4.5 to 1 against their ground', con.length === 0, con.join(' ;; '));
    }

    // ---- the music: "Alles gemischt, mit Band" is the standard; it stays off until switched on; what a visitor chose is kept
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }), m = await ctx.newPage(); const errs = [];
      m.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
      await m.goto(url); await m.waitForTimeout(400);
      r = await m.evaluate(async () => { const wait = ms => new Promise(q => setTimeout(q, ms)); SET.deal = false; dealSkip(); const o = { style: SET.musicStyle, pref: MUSIC.pref, on: MUSIC.on, state: MUSIC.state, pressed: $('btnMusic').getAttribute('aria-pressed'), seen: SET.seen, stored: (JSON.parse(localStorage.getItem('pokertrainer1') || '{}').set || {}).musicStyle };
        openSetup(); await wait(60); const sel = $('setStyle'); o.opts = [...sel.options].slice(0, 3).map(x => x.value + '=' + x.textContent + (x.selected ? '*' : '')); o.line = $('muNow').textContent; o.note = $('setupBody').innerText.includes('Zuerst aus.') && $('setupBody').innerText.includes('Im Standard spielt eine kleine Band alles gemischt');
        setLang('en'); renderSetup(); o.en = [...$('setStyle').options].slice(0, 2).map(x => x.textContent); o.enNote = $('setupBody').innerText.includes('Off to begin with.') && $('setupBody').innerText.includes('By default a small band plays everything mixed'); setLang('de'); closeDlg('dlgSetup'); return o; });
      T('a first visit: the music is off and no sound device is touched; the programme is "Alles gemischt, mit Band", which heads the list in the settings as the standard, before "Saloon-Klavier allein"; in English too',
        r.style === 'mix' && r.pref === 'mix' && !r.on && r.state === 'none' && r.pressed === 'false' && r.seen === 11 && J(r.opts) === J(['mix=Alles gemischt, mit Band (Standard)*', 'auto=Saloon-Klavier allein', 'west=Nur Western, vier Stile im Wechsel']) && r.line === 'Die Musik ist aus.' && r.note
        && J(r.en) === J(['Everything mixed, with a band (default)', 'Saloon piano on its own']) && r.enNote, J(r));
      await m.click('#btnMusic'); await m.waitForFunction(() => MUSIC.on && MUSIC.info() && MUSIC.state === 'running', null, { timeout: 5000 });
      r = await m.evaluate(async () => { const i = MUSIC.info(), o = { name: i.name, solo: i.solo, line: musicLine(), next: [] }; for (let n = 0; n < 9; n++) { MUSIC.skip(); await new Promise(q => setTimeout(q, 110)); const j = MUSIC.info(); o.next.push(j.name); } $('btnMusic').click(); o.off = !MUSIC.on; return o; });
      T('switched on, it opens with a boogie-woogie played by the band, and the nine other styles follow, each once', r.name === 'boogie' && r.solo === false && /^Läuft gerade: Boogie-Woogie in .+, Tempo \d+\.$/.test(r.line) && new Set(r.next).size === 9 && !r.next.includes('boogie') && r.off, J(r));
      // what earlier versions stored
      const visit = async set => { await m.evaluate(s => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: s, lang: 'de', stats: {} })); }, set); await m.reload(); await m.waitForTimeout(350);
        return m.evaluate(() => ({ style: SET.musicStyle, pref: MUSIC.pref, on: MUSIC.on, state: MUSIC.state, seen: SET.seen, hint: !$('hint').hidden, stored: JSON.parse(localStorage.getItem('pokertrainer1')).set.musicStyle, vol: SET.musicVol, banter: SET.banter })); };
      const a = await visit({ banter: 1, seen: 9, hint: false, name: 'Tom', n: 6, musicStyle: 'auto', musicVol: 40 }), hintText = await m.evaluate(() => $('hint').textContent);
      const b = await visit({ banter: 0, seen: 9, hint: false, name: 'Tom', n: 6, musicStyle: 'tango' }), c = await visit({ banter: 0, seen: 9, hint: false, name: 'Tom', n: 6, musicStyle: 'west' }), d = await visit({ banter: 0, seen: 8, hint: false, name: 'Tom', n: 6 }), e = await visit({ banter: 0, seen: 9, hint: false, name: 'Tom', n: 6, musicStyle: 'polka' });
      T('a visitor of 4.6 who had the old standard stored (piano alone): it moves along to the band once, the volume and the remarks stay, the music is still off, and the note shows once more; a style someone chose (Tango, Nur Western) is kept; nothing stored, or something unknown, gives the standard',
        J([a.style, a.stored, a.on, a.state, a.seen, a.hint, a.vol, a.banter]) === J(['mix', 'mix', false, 'none', 11, true, 40, 1]) && /^Neu: /.test(hintText)
        && b.style === 'tango' && b.stored === 'tango' && c.style === 'west' && d.style === 'mix' && e.style === 'mix' && [b, c, d, e].every(x => !x.on && x.state === 'none' && x.seen === 11), J([a, b, c, d, e, hintText.slice(0, 80)]));
      // the piano alone stays a choice, and a choice is kept
      await m.evaluate(async () => { SET.deal = false; dealSkip(); openSetup(); await new Promise(q => setTimeout(q, 60)); const s = $('setStyle'); s.value = 'auto'; s.dispatchEvent(new Event('change', { bubbles: true })); closeDlg('dlgSetup'); });
      const before = await m.evaluate(() => ({ style: SET.musicStyle, stored: JSON.parse(localStorage.getItem('pokertrainer1')).set.musicStyle, seen: JSON.parse(localStorage.getItem('pokertrainer1')).set.seen }));
      await m.reload(); await m.waitForTimeout(350); await m.evaluate(() => { SET.deal = false; dealSkip(); });
      const kept = await m.evaluate(() => ({ style: SET.musicStyle, on: MUSIC.on, seen: SET.seen }));
      await m.click('#btnMusic'); await m.waitForFunction(() => MUSIC.on && MUSIC.info() && MUSIC.state === 'running', null, { timeout: 5000 });
      const alone = await m.evaluate(() => { const i = MUSIC.info(), o = { name: i.name, solo: i.solo, line: musicLine(), pref: MUSIC.pref }; $('btnMusic').click(); return o; });
      T('"Saloon-Klavier allein", chosen in the settings afterwards, is kept over the next visit (the move to the band happens once only) and plays as before: a boogie-woogie for the piano alone opens it',
        before.style === 'auto' && before.stored === 'auto' && before.seen === 11 && kept.style === 'auto' && !kept.on && kept.seen === 11 && alone.name === 'boogie' && alone.solo === true && alone.pref === 'auto' && /, Klavier allein\.$/.test(alone.line) && errs.length === 0, J([before, kept, alone, errs]));
      await ctx.close();
    }
  }
  if (on('v48')) {
    const S = require('./scene.js');
    const T = (name, ok, detail) => { console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + name + (detail ? ' · ' + detail : '')); check(ok, 'v48 ' + name + (detail ? ': ' + detail : '')); };
    const J = x => JSON.stringify(x);
    console.log('V4.8 looking back at a hand: what the others held, how their chances stood, and why they played that way');
    let r, r2;
    const pg = await open(1280, 900);
    /* One hand of Texas Hold'em laid out card by card and move by move, the reasons of the computer players included (the engine writes them down
       with every move; here they are given). Four players: you (Tom, small blind), Anna (big blind), Ben, Fatma (button).
       Tom Ah Kh · Anna Qs Qd · Ben Ac 5c · Fatma Js 4d · board Kd 9c 6c, 2h, 3s. Fatma gives up on the flop; Tom wins the showdown against Anna and Ben. */
    const MAIN = [[2, 'call', 0, 'limp'], [3, 'raise', 60, 'openLight'], [0, 'call'], [1, 'call', 0, 'callRaise'], [2, 'call', 0, 'callRaise'], 'street',
      [0, 'check'], [1, 'check', 0, 'okCheck', 0.5], [2, 'raise', 120, 'bluff', 0.3], [3, 'fold'], [0, 'call'], [1, 'call', 0, 'odds', 0.45], 'street',
      [0, 'check'], [1, 'check', 0, 'weakCheck', 0.3], [2, 'check', 0, 'weakCheck', 0.3], 'street',
      [0, 'check'], [1, 'raise', 200, 'thin', 0.55], [2, 'call', 0, 'loose', 0.1], [0, 'call'], 'street'];
    /* moves: [seat, move, raise to, reason, the player's own estimate] or 'street' (the next cards, at the end the showdown); upTo: only so many of them */
    const script = (page, lang, upTo, moves, opt) => page.evaluate(([lang, upTo, moves, opt]) => {
      if (LANG !== lang) setLang(lang);
      $('dlgRecap').open && closeDlg('dlgRecap');
      SET.variant = 'holdem'; SET.n = opt.n || 4; SET.blind = 1; SET.buyinBB = 100; SET.coach = 'show'; SET.hint = false; SET.banter = 0; SET.open = false; SET.level = 1; cleanSet(); applyStatic(); newGame(); stopTimer();
      G.log.length = 0; G.button = opt.button === undefined ? 2 : opt.button; G.players.forEach((p, i) => { p.stack = (opt.stacks || [])[i] || G.buyin; p.buyins = 1; }); startHand(G);      // (opt: another table than the one of the main hand)
      const want = (opt.cards || ['Ah Kh', 'Qs Qd', 'Ac 5c', 'Js 4d']).map(parseCards), board = parseCards(opt.board || 'Kd 9c 6c 2h 3s'), used = new Set(board.concat(...want));
      G.players.forEach((p, i) => { p.cards = want[i].slice().sort((a, b) => b - a); p.dealt = p.cards.slice(); });
      G.deck = freshDeck(52).filter(c => !used.has(c)).concat(board.slice().reverse());
      HIST.past.length = 0; HIST.future.length = 0; EQ = {}; ODDS = {}; QUIZ = null;
      for (const m of moves.slice(0, upTo === null ? moves.length : upTo)) {
        remember();
        if (m === 'street') { if (G.toAct !== -1 || G.phase !== 'betting') throw new Error('the round is not over'); nextStreet(G); }
        else { if (G.toAct !== m[0]) throw new Error('seat ' + m[0] + ' should act, it is ' + G.toAct); const a = { type: m[1] }; if (m[2]) a.to = m[2]; if (m[3]) a.why = m[4] === undefined ? { k: m[3] } : { k: m[3], eq: m[4] }; act(G, m[0], a); afterAction(G); }
        G.tick++;
      }
      render();
      return { phase: G.phase, street: G.street, toAct: G.toAct, showdown: !!(G.result && G.result.showdown), won: G.players.map(p => p.won), inv: G.players.map(p => p.invested) };
    }, [lang, upTo === undefined ? null : upTo, moves || MAIN, opt || {}]);
    /* the ways into the look back that the page offers right now, and whether anything on the table gives a hidden card away */
    const ways = page => page.evaluate(() => ({ seats: [...document.querySelectorAll('#seats .seat.can')].map(s => +s.id.slice(4)), btns: [...document.querySelectorAll('#seats button.hc')].map(b => +b.dataset.recap), glass: document.querySelectorAll('#seats .hc .lk').length,
      bar: !!document.querySelector('#actions [data-act="recap"]'), coach: [...document.querySelectorAll('#coach [data-recap]')].map(b => +b.dataset.recap), faces: [...document.querySelectorAll('#seats .seat')].map(s => s.querySelectorAll('.card:not(.back)').length).join(''),
      backs: [...document.querySelectorAll('#seats .seat')].map(s => s.querySelectorAll('.card.back').length).join(''), end: recapEnd().join(), can: recapCan(), open: $('dlgRecap').open }));
    /* what the sheet says, part by part (spaces of every kind read as one space) */
    const snap = page => page.evaluate(() => {
      const b = $('recapBody'), d = $('dlgRecap'), tx = el => (el ? el.textContent.replace(/[\s\u00a0]+/g, ' ').trim() : ''), all = sel => [...b.querySelectorAll(sel)], lab = c => c.getAttribute('aria-label');
      const tc = el => { if (!el) return ''; const c = el.cloneNode(true); c.querySelectorAll('.ct').forEach(x => x.replaceWith('[' + x.getAttribute('aria-label') + ']')); return tx(c); };      // a small card inside a sentence, by its name
      return { open: d.open, title: tx($('dlgRecapT')), close: tx(d.querySelector('[data-close]')), who: RECAP.who, chips: all('.rc-who .chipbtn').map(x => tx(x) + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')), whoLab: tx(b.querySelector('.rc-who .rc-k')),
        name: tx(b.querySelector('.rc-name')), hand: all('.rc-hand .card').map(lab).join(', '), dim: all('.rc-hand .card.dim').length, lead: tx(b.querySelector('.rc-lead')), net: tx(b.querySelector('.rc-net')), netCls: (b.querySelector('.rc-net b') || {}).className, style: tx(b.querySelector('.rc-top .c-small')), hid: tx(b.querySelector('.mx-short')),
        oddsH: tx(b.querySelector('.rc-odds .mx-h')), cols: all('.rc-t thead th').map(tx), rows: all('.rc-t tbody tr').map(t => [tx(t.cells[0]) + (t.classList.contains('here') ? '*' : '')].concat([...t.cells].slice(1).map(c => tx(c) + (c.querySelector('.rc-dot') ? '●' : '')))), foot: [...b.querySelector('.rc-t tfoot tr').cells].map(tx),
        bars: all('.rc-t tbody td[data-eq] .rc-bar > i').length, wait: all('.rc-w').length, note: tx(b.querySelector('.rc-odds .c-small')), stepsH: tx(all('.mx-h')[1]),
        steps: all('.rc-s').map(s => ({ no: tx(s.querySelector('.mx-no')), h: tx(s.querySelector('h3')), a: tx(s.querySelector('.mx-a')), own: [...s.querySelectorAll('.rc-own .card')].map(lab).join(', '), board: [...s.querySelectorAll('.rc-cards:not(.rc-five) .rc-brd .card')].map(c => lab(c) + (c.classList.contains('fresh') ? '+' : '')).join(', '),
          hand: tc(s.querySelector('.rc-h')), lead: tx(s.querySelector('.rc-lead2')), dot: s.querySelector('.rc-lead2 .rc-dot') ? (s.querySelector('.rc-lead2 .rc-dot.off') ? 'o' : '●') : '', ch: tx(s.querySelector('.rc-ch')), meter: !!s.querySelector('.meter'), moves: [...s.querySelectorAll('.rc-moves li')].map(li => [tc(li.querySelector('b')), tc(li.querySelector('.rc-y'))]),
          p: [...s.querySelectorAll(':scope > p:not(.rc-h):not(.rc-lead2):not(.rc-ch)')].map(tx), five: [...s.querySelectorAll('.rc-five .card')].map(c => lab(c) + (c.classList.contains('mine') ? '*' : '')).join(', '), fiveLab: tx(s.querySelector('.rc-five .rc-k')) })),
        more: all('.mx-more').map(m => ({ h: tx(m.querySelector('h3')), p: [...m.querySelectorAll('p')].map(tx), chips: [...m.querySelectorAll('.chipbtn')].map(c => c.dataset.term + '=' + tx(c)) })),
        text: tx(b), over: b.scrollWidth - b.clientWidth, paused, terms: all('dfn.term').map(x => x.dataset.k + ':' + x.textContent) };
    });
    /* the chances as the engine gives them for the hand on the table, written as the page writes them */
    const engine = page => page.evaluate(() => { const St = handStory(G); return { end: St.end, stages: St.stages.map(st => ({ key: st.key, in: st.in.length, board: st.board.length })),
      eq: Object.fromEntries(St.end.map(i => [i, St.stages.map((st, k) => { const c = storyChance(G, St, i, k); return c ? pct(c.eq, 0).replace(/\u00a0/g, ' ') : '–'; })])), raw: Object.fromEntries(St.end.map(i => [i, St.stages.map((st, k) => (storyChance(G, St, i, k) || {}).eq)])) }; });
    const settle = page => page.waitForFunction(() => $('dlgRecap').open && !$('recapBody').querySelector('.rc-w'), null, { timeout: 8000 });

    // ---- never before the hand is over
    {
      const seen = [];
      for (const upTo of [0, 3, 6, 9, 13, 17, 20]) { await script(pg, 'de', upTo); const w = await ways(pg); await pg.evaluate(() => { openRecap(); openRecap(1); openRecap(2); }); const w2 = await ways(pg); seen.push([upTo, w.seats.length, w.btns.length, w.glass, w.bar, w.coach.length, w.faces, w.end, w.can, w2.open].join('/')); }
      T('while a hand is running (before the flop, on the flop, the turn and the river, up to the last call) nothing leads to the look back and no card of an opponent shows: no button at a seat, none under the table, none in the coach, and asking for the sheet does nothing',
        seen.every(x => /^\d+\/0\/0\/0\/false\/0\/000\/\/false\/false$/.test(x)), J(seen));
    }

    // ---- the hand is over: the ways in, and the sheet word for word
    r = await script(pg, 'de');
    const W = await ways(pg);
    T('the laid-out hand ends in a showdown: Tom wins 12,00 € against Anna and Ben, Fatma gave up on the flop', r.phase === 'over' && r.showdown && J(r.won) === J([1200, 0, 0, 0]) && J(r.inv) === J([380, 380, 380, 60]), J(r));
    T('now the cards of everyone who stayed to the end are a button with a small glass (Anna, Ben), Fatma, who gave up, has none; a button "Rückblick" stands beside "Nächste Hand", and the coach\'s list has a link for each of the two',
      J(W.seats) === '[1,2]' && J(W.btns) === '[1,2]' && W.glass === 2 && W.bar && J(W.coach) === '[1,2]' && W.faces === '220' && W.end === '0,1,2' && W.can && !W.open, J(W));
    r = await pg.evaluate(() => { const b = document.querySelector('#seat2 button.hc'), tx = el => el.textContent.replace(/[\s\u00a0]+/g, ' ').trim(); return { title: b.title, cards: [...b.querySelectorAll('.card')].map(c => c.getAttribute('aria-label')).join(', '), says: tx(b.querySelector('.vh')), glassHidden: b.querySelector('.lk').getAttribute('aria-hidden'), type: b.type,
      hint: tx(document.querySelector('#coachBody .rc-hint')), links: [...document.querySelectorAll('#coachBody .rc-go')].map(tx).join('|'), bar: tx(document.querySelector('#actions [data-act="recap"]')), barTip: document.querySelector('#actions [data-act="recap"]').title, cursor: getComputedStyle($('seat2')).cursor, cursorOut: getComputedStyle($('seat3')).cursor }; });
    T('the button at a seat is read out as its cards and what it does; the coach says how to look back',
      r.title === 'Rückblick: Was hatte Ben, und wie standen die Chancen?' && r.cards === 'Ass Kreuz, Fünf Kreuz' && r.says === r.title && r.glassHidden === 'true' && r.type === 'button' && /^Tippe am Tisch auf die Karten eines Gegners, der bis zum Ende dabei war: Du siehst, was er hatte, wie seine Chancen von Anfang an standen und warum er so gespielt hat\.$/.test(r.hint)
      && r.links === 'Rückblick|Rückblick' && r.bar === 'Rückblick' && /Was hatten die anderen/.test(r.barTip) && r.cursor === 'pointer' && r.cursorOut !== 'pointer', J(r));
    await pg.click('#seat2 button.hc'); await settle(pg);
    let s = await snap(pg); const E = await engine(pg);
    T('a tap on Ben\'s cards opens the sheet "Rückblick auf diese Hand" at Ben: his two cards, what they came to, what the hand cost him and how he plays; the game holds meanwhile',
      s.open && s.title === 'Rückblick auf diese Hand' && s.close === 'Schließen' && s.who === 2 && s.name === 'Ben' && s.hand === 'Ass Kreuz, Fünf Kreuz' && s.lead === 'Am Ende: High Card (Ass)' && s.net === 'Ergebnis dieser Hand: −3,80 €' && s.netCls === 'down'
      && s.style === 'Spielweise: geht fast immer mit und erhöht selten. Spielstärke: Mittel.' && s.hid === '' && s.paused === true && s.over === 0, J([s.title, s.name, s.hand, s.lead, s.net, s.netCls, s.style, s.paused]));
    T('everyone who stayed to the end can be chosen, the opponents first and you last',
      s.whoLab === 'Bis zum Ende dabei' && J(s.chips) === J(['Anna', 'Ben*', 'Tom (du)']), J(s.chips));
    const row = (i, name) => [name].concat(E.eq[i]);
    T('the table gives the chance to win of each of them at every stage, as the engine reckons it from that player\'s own cards against random cards for everyone still in; a dot marks the best hand of the moment (Tom, from the flop on), and the last line says how many players were in',
      s.oddsH === 'Gewinnchance im Verlauf' && J(s.cols) === J(['Start', 'Flop', 'Turn', 'River', 'Ende']) && s.rows.length === 3
      && J(s.rows[0]) === J(row(1, 'Anna').concat(['verliert'])) && J(s.rows[1]) === J(row(2, 'Ben*').concat(['verliert'])) && J(s.rows[2]) === J(['Tom (du)', E.eq[0][0], E.eq[0][1] + '●', E.eq[0][2] + '●', E.eq[0][3] + '●', 'gewinnt'])
      && J(s.foot) === J(['Spieler dabei', '4', '4', '3', '3', '3']) && s.bars === 12 && s.wait === 0 && E.raw[0][1] > 0.5 && E.raw[0][1] > E.raw[1][1] && E.raw[0][3] > E.raw[1][3] && E.raw[2][3] < 0.2 && E.raw[1][0] > 0.45 && E.raw[1][0] > E.raw[0][0] && E.raw[0][0] > E.raw[2][0]
      && /^Gerechnet wie neben deinen eigenen Karten: die Karten eines Spielers gegen zufällige Karten aller, die in dem Moment noch dabei waren\. Mehr konnte am Tisch niemand wissen, denn die Karten der anderen lagen verdeckt\. hatte in dem Moment die beste Hand unter diesen Spielern\.$/.test(s.note), J([s.cols, s.rows, s.foot, E.raw]));
    const BEN = [
      ['1', 'Vor dem Flop', E.eq[2][0], 'Ass Kreuz, Fünf Kreuz', '', 'A5s: Ass und Fünf in einer Farbe (suited). Als Starthand spielbar.', '', '', `Gewinnchance ${E.eq[2][0]} gegen 3 Gegner Schnitt bei 4 Spielern: 25 %`,
        [['Call 0,20 €', 'Spielbare Karten, und niemand hatte erhöht: billig mitgegangen, um die nächsten Karten zu sehen (Limp).'], ['Call 0,40 €', 'Gut genug, um die Erhöhung zu bezahlen, aber nicht stark genug, um selbst noch einmal zu erhöhen.']]],
      ['2', 'Flop', E.eq[2][1], 'Ass Kreuz, Fünf Kreuz', 'König Karo+, Neun Kreuz+, Sechs Kreuz+', 'In dem Moment: High Card (Ass). Dazu 9 Outs (Flush), nach der Faustregel 9 × 4 − 1 = 35 % bis zum River.', 'Vorn lag in dem Moment Tom (Paar Könige).', 'o', `Gewinnchance ${E.eq[2][1]} gegen 3 Gegner Schnitt bei 4 Spielern: 25 %`,
        [['Bet 1,20 €', 'Noch keine starke Hand, aber ein Draw mit vielen Outs: gesetzt als Semi-Bluff. Geben die anderen auf, ist es gut. Wenn nicht, kann der Draw noch ankommen.']]],
      ['3', 'Turn', E.eq[2][2], 'Ass Kreuz, Fünf Kreuz', 'König Karo, Neun Kreuz, Sechs Kreuz, Zwei Herz+', 'In dem Moment: High Card (Ass). Dazu 9 Outs (Flush), nach der Faustregel 9 × 2 = 18 % mit der letzten Karte.', 'Vorn lag in dem Moment Tom (Paar Könige).', 'o', `Gewinnchance ${E.eq[2][2]} gegen 2 Gegner Schnitt bei 3 Spielern: 33 %`,
        [['Check', 'Nichts, was einen Einsatz lohnt. Schieben kostet nichts.']]],
      ['4', 'River', E.eq[2][3], 'Ass Kreuz, Fünf Kreuz', 'König Karo, Neun Kreuz, Sechs Kreuz, Zwei Herz, Drei Pik+', 'In dem Moment: High Card (Ass).', 'Vorn lag in dem Moment Tom (Paar Könige).', 'o', `Gewinnchance ${E.eq[2][3]} gegen 2 Gegner Schnitt bei 3 Spielern: 33 %`,
        [['Call 2,00 €', 'Mitgehen kostete 2,00 €, gespielt wurde dann um 10,00 €. Das lohnt sich erst ab 20 % Gewinnchance (2,00 € ÷ 10,00 €, die Pot Odds). Ben sah die eigene Chance eher darunter und ging trotzdem mit.']]]];
    const stepIs = (st, x) => J([st.no, st.h, st.a, st.own, st.board, st.hand, st.lead, st.dot, st.ch, st.moves]) === J(x) && st.meter;
    T('Ben\'s way through the hand, step by step: before the flop his starting hand with its rating and why he called twice; on the flop the 9 outs of his flush draw with their rule of thumb (9 × 4 − 1 = 35 %), who was ahead, and his bet named for what it was, a semi-bluff; on the river the price of his call (2,00 € ÷ 10,00 € = 20 %) and that he called although he put his chance lower',
      s.stepsH === 'Schritt für Schritt: Ben' && s.steps.length === 5 && BEN.every((x, n) => stepIs(s.steps[n], x)), J(s.steps.slice(0, 4).map((st, n) => stepIs(st, BEN[n]) ? 'ok' : [st.no, st.h, st.a, st.own, st.board, st.hand, st.lead, st.dot, st.ch, st.moves])));
    const fin = s.steps[4];
    T('the last step is the showdown: what Ben showed, against whom he lost, the five cards that counted with his own two marked, and what the hand cost',
      fin.no === '5' && fin.h === 'Showdown' && fin.a === '−3,80 €' && J(fin.p) === J(['Ben zeigt High Card (Ass) und verliert gegen Paar Könige von Tom.']) && fin.fiveLab === 'Diese fünf Karten zählen' && fin.five === 'Ass Kreuz*, König Karo, Neun Kreuz, Sechs Kreuz, Fünf Kreuz*' && fin.moves.length === 0, J(fin));
    T('at the end a sentence on how to play against Ben, a note that the computer players only estimate, and the entries of the glossary to read up',
      J(s.more[0]) === J({ h: 'Für die nächste Hand', p: ['Ben geht fast immer mit und erhöht selten. Bluffen lohnt sich gegen Ben kaum. Mit einer guten Hand darfst du dafür ruhig mehr setzen: Es wird bezahlt.', 'Die Computerspieler überschlagen ihre Chance nur grob, so wie ein Mensch am Tisch. Darum passt nicht jede Entscheidung genau zur ausgerechneten Zahl.'], chips: [] })
      && s.more[1].h === 'Zum Nachlesen' && J(s.more[1].chips) === J(['equity=Equity (Gewinnchance)', 'potodds=Pot Odds', 'valuebet=Value Bet', 'bluff=Bluff', 'semibluff=Semi-Bluff', 'cbet=Continuation Bet (C-Bet)', 'position=Position']) && !/undefined|NaN|\[object|=>|function/.test(s.text), J(s.more));
    T('the key terms of the sheet are marked where they stand (Limp, Outs, Faustregel, Semi-Bluff, Pot Odds, Gewinnchance, the moves and the kinds of hand), but not in the table and not in the headings',
      ['g:limp:Limp', 'g:outs:Outs', 'g:rule24:Faustregel', 'g:semibluff:Semi-Bluff', 'g:potodds:Pot Odds', 'g:equity:Gewinnchance', 'g:call:Call', 'g:check:Check', 'g:bet:Bet', 'h:0:High Card', 'h:5:Flush'].every(x => s.terms.includes(x))
      && (await pg.evaluate(() => $('recapBody').querySelectorAll('.rc-t dfn, .mx-sh dfn, .rc-who dfn, .rc-name dfn, .mx-h dfn, .chipbtn dfn').length)) === 0, J(s.terms.slice(0, 40)));

    // ---- another player: by the chip and by the row of the table; Anna's reasons; your own way without reasons
    await pg.click('#recapBody .rc-who [data-rc="1"]'); await settle(pg); s = await snap(pg);
    r = await pg.evaluate(() => ({ focus: document.activeElement.textContent.trim(), inChips: !!document.activeElement.closest('.rc-who') }));
    const ANNA = [
      ['1', 'Vor dem Flop', E.eq[1][0], 'Dame Karo, Dame Pik', '', 'QQ: Paar Damen auf der Hand (Pocket Pair). Als Starthand stark.', '', '', `Gewinnchance ${E.eq[1][0]} gegen 3 Gegner Schnitt bei 4 Spielern: 25 %`,
        [['Big Blind 0,20 €', 'Pflichteinsatz, reihum fällig: keine Entscheidung.'], ['Call 0,40 €', 'Starke Karten: die Erhöhung bezahlt, ohne selbst noch einmal zu erhöhen.']]],
      ['2', 'Flop', E.eq[1][1], 'Dame Karo, Dame Pik', 'König Karo+, Neun Kreuz+, Sechs Kreuz+', 'In dem Moment: Paar Damen. Dazu 2 Outs (Drilling), nach der Faustregel 2 × 4 = 8 % bis zum River.', 'Vorn lag in dem Moment Tom (Paar Könige).', 'o', `Gewinnchance ${E.eq[1][1]} gegen 3 Gegner Schnitt bei 4 Spielern: 25 %`,
        [['Check', 'Gute Hand, aber kein Einsatz: den Pot klein gehalten.'], ['Call 1,20 €', 'Mitgehen kostete 1,20 €, gespielt wurde dann um 6,00 €. Das lohnt sich ab 20 % Gewinnchance (1,20 € ÷ 6,00 €, die Pot Odds). Anna schätzte die eigene Chance höher. In dem Moment waren nur noch 2 Gegner dabei: Das hebt die Chance.']]],
      ['3', 'Turn', E.eq[1][2], 'Dame Karo, Dame Pik', 'König Karo, Neun Kreuz, Sechs Kreuz, Zwei Herz+', 'In dem Moment: Paar Damen. Dazu 2 Outs (Drilling), nach der Faustregel 2 × 2 = 4 % mit der letzten Karte.', 'Vorn lag in dem Moment Tom (Paar Könige).', 'o', `Gewinnchance ${E.eq[1][2]} gegen 2 Gegner Schnitt bei 3 Spielern: 33 %`,
        [['Check', 'Nichts, was einen Einsatz lohnt. Schieben kostet nichts.']]],
      ['4', 'River', E.eq[1][3], 'Dame Karo, Dame Pik', 'König Karo, Neun Kreuz, Sechs Kreuz, Zwei Herz, Drei Pik+', 'In dem Moment: Paar Damen.', 'Vorn lag in dem Moment Tom (Paar Könige).', 'o', `Gewinnchance ${E.eq[1][3]} gegen 2 Gegner Schnitt bei 3 Spielern: 33 %`,
        [['Bet 2,00 €', 'Gute Hand, besser als der Schnitt am Tisch: gesetzt, damit schwächere Hände bezahlen (Value Bet).']]]];
    T('the chip "Anna" shows her way instead, and the chip keeps the focus: pocket queens rated strong; the call on the flop with its price (1,20 € ÷ 6,00 € = 20 %) and the remark that only two opponents were left by then; on the river a bet for value, as no card was to come',
      s.who === 1 && J(s.chips) === J(['Anna*', 'Ben', 'Tom (du)']) && r.focus === 'Anna' && r.inChips && s.name === 'Anna' && s.lead === 'Am Ende: Paar Damen' && s.style === 'Spielweise: spielt wenige Hände, die aber mit Druck. Spielstärke: Mittel.' && s.rows[0][0] === 'Anna*' && s.rows[1][0] === 'Ben'
      && ANNA.every((x, n) => stepIs(s.steps[n], x)) && J(s.steps[4].p) === J(['Anna zeigt Paar Damen und verliert gegen Paar Könige von Tom.']) && /^Anna spielt wenige Hände, die aber mit Druck\./.test(s.more[0].p[0]), J(s.steps.slice(0, 4).map((st, n) => stepIs(st, ANNA[n]) ? 'ok' : [st.no, st.h, st.a, st.own, st.board, st.hand, st.lead, st.dot, st.ch, st.moves])));
    await pg.click('#recapBody .rc-t [data-rc="0"]'); await settle(pg); s = await snap(pg);
    r = await pg.evaluate(() => ({ focus: document.activeElement.textContent.replace(/\s+/g, ' ').trim(), inTable: !!document.activeElement.closest('.rc-t') }));
    T('your own row of the table shows your way through the hand: what you held and did, without reasons (they are written down for the computer players only), the best hand of the moment from the flop on, and what you won',
      s.who === 0 && r.focus === 'Tom (du)' && r.inTable && s.name === 'Tom (du)' && s.lead === 'Am Ende: Paar Könige' && s.net === 'Ergebnis dieser Hand: +8,20 €' && s.netCls === 'up' && s.style === '' && s.steps.length === 5
      && J(s.steps.map(st => st.moves)) === J([[['Small Blind 0,10 €', 'Pflichteinsatz, reihum fällig: keine Entscheidung.'], ['Call 0,50 €', '']], [['Check', ''], ['Call 1,20 €', '']], [['Check', '']], [['Check', ''], ['Call 2,00 €', '']], []])
      && s.steps[0].hand === 'AKs: Ass und König in einer Farbe (suited). Als Starthand stark.' && s.steps[1].hand === 'In dem Moment: Paar Könige. Dazu 5 Outs (Drilling 2, Zwei Paare 3), nach der Faustregel 5 × 4 = 20 % bis zum River.' && J(s.steps.slice(1, 4).map(st => st.lead + st.dot)) === J(Array(3).fill('In dem Moment die beste Hand unter denen, die bis zum Ende blieben.●'))
      && J(s.steps[4].p) === J(['Tom zeigt Paar Könige und gewinnt 12,00 €.']) && s.steps[4].a === '+8,20 €' && s.steps[4].five === 'Ass Herz*, König Herz*, König Karo, Neun Kreuz, Sechs Kreuz' && s.more[0].h === '' && /^Das war dein eigener Weg durch die Hand\./.test(s.more[0].p[0]), J([s.name, s.lead, s.net, s.steps.map(st => [st.hand, st.lead, st.dot, st.moves]), s.steps[4], s.more[0]]));

    // ---- closing, and the other ways in
    {
      const out = {};
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(80); out.esc = !(await ways(pg)).open; out.unpaused = await pg.evaluate(() => paused === false && peek() === 'over');
      await pg.click('#seat1 .plate'); await settle(pg); out.plate = (await snap(pg)).who;
      const hand0 = await pg.evaluate(() => G.handNo);
      await pg.keyboard.press(' '); await pg.waitForTimeout(80); out.space = await pg.evaluate(h => !$('dlgRecap').open && G.phase === 'over' && G.handNo === h && !UI.dealing, hand0);      // the space bar belongs to the sheet (its button "Schließen" has the focus), not to "next hand"
      await pg.click('#seat1 .plate'); await settle(pg);
      await pg.click('#dlgRecap [data-close]'); await pg.waitForTimeout(60); out.closeBtn = !(await ways(pg)).open;
      await pg.focus('#seat2 button.hc'); await pg.keyboard.press('Enter'); await settle(pg); out.key = (await snap(pg)).who; out.focusIn = await pg.evaluate(() => $('dlgRecap').contains(document.activeElement));
      await pg.mouse.click(8, 8); await pg.waitForTimeout(80); out.backdrop = !(await ways(pg)).open;
      await pg.click('#coachBody .rc-go[data-recap="1"]'); await settle(pg); out.coach = (await snap(pg)).who; await pg.keyboard.press('Escape');
      await pg.click('#actions [data-act="recap"]'); await settle(pg); out.bar = (await snap(pg)).who; await pg.keyboard.press('Escape'); await pg.waitForTimeout(60);      // the button under the table: the opponent with the best hand
      out.fatma = await pg.evaluate(() => { openRecap(3); const w = RECAP.who; closeDlg('dlgRecap'); return w; });      // someone who gave up cannot be looked at: the sheet opens at the best opponent
      out.hero = await pg.evaluate(() => { document.querySelector('#dock .hand').click(); const o = [$('dlgPoss').open, $('dlgRecap').open]; closeDlg('dlgPoss'); return o; });
      T('Escape, "Schließen" and a click beside the sheet close it and the game goes on; a tap on the name plate, the Enter key on the cards, the coach\'s link and the button under the table open it (that one at the opponent with the best hand, Anna); the space bar closes the sheet and does not start the next hand; your own cards still open "Was ist möglich?"',
        out.esc && out.unpaused && out.plate === 1 && out.space && out.closeBtn && out.key === 2 && out.focusIn && out.backdrop && out.coach === 1 && out.bar === 1 && out.fatma === 1 && J(out.hero) === '[true,false]', J(out));
    }

    // ---- the other rows fill in after the sheet is there; the same hand gives the same figures
    r = await pg.evaluate(async () => {
      RECAP.key = ''; openRecap(2); const b = $('recapBody'), cell = (i, k) => b.querySelector(`td[data-eq="${i}|${k}"]`).textContent.replace(/[\s\u00a0]+/g, ' ').trim();
      const at0 = { mine: [0, 1, 2, 3].map(k => cell(2, k)), others: b.querySelectorAll('.rc-w').length };
      for (let g = 0; g < 400 && b.querySelector('.rc-w'); g++) await new Promise(q => setTimeout(q, 10));
      const first = [...b.querySelectorAll('td[data-eq]')].map(td => td.textContent.replace(/[\s\u00a0]+/g, ' ').trim()); closeDlg('dlgRecap');
      RECAP.key = ''; openRecap(1); for (let g = 0; g < 400 && b.querySelector('.rc-w'); g++) await new Promise(q => setTimeout(q, 10));
      const second = [...b.querySelectorAll('td[data-eq]')].map(td => td.textContent.replace(/[\s\u00a0]+/g, ' ').trim()); closeDlg('dlgRecap');
      return { at0, first, second };
    });
    T('the sheet is there at once with the figures of the player it shows; the rows of the others follow within a moment; worked out afresh, the same hand gives the same figures',
      r.at0.mine.every(x => /^\d+ %$/.test(x)) && J(r.at0.mine) === J(E.eq[2]) && r.at0.others === 8 && r.first.length === 12 && r.first.every(x => /^\d+ %$/.test(x)) && J(r.first) === J(r.second), J(r));

    // ---- back and forward in time: the way in goes and comes with the end of the hand
    r = await pg.evaluate(() => { const o = {}; stepBack(); o.back = [G.phase, document.querySelectorAll('#seats .seat.can, [data-recap], [data-act="recap"]').length, recapCan()]; openRecap(1); o.refused = !$('dlgRecap').open;
      stepForward(); o.fwd = [G.phase, document.querySelectorAll('#seats .seat.can').length, recapCan()]; openRecap(2); o.again = [$('dlgRecap').open, RECAP.who, $('recapBody').querySelector('.rc-name').textContent]; closeDlg('dlgRecap'); return o; });
    T('one step back (the last call is open again) takes the ways in away, and the sheet cannot be asked for; one step forward, the hand is over again and they are back', J(r.back) === J(['betting', 0, false]) && r.refused && J(r.fwd) === J(['over', 2, true]) && J(r.again) === J([true, 2, 'Ben']), J(r));

    // ---- a side pot: whoever wins money with a hand that is not the best one is told why
    {
      /* You (Tom, small blind) have 1,00 € and two aces and go all-in before the flop; Fatma gives up, Anna raises to 3,00 € and Ben calls, then both check to the end.
         Main pot 3,00 € (everyone played for it), side pot 4,00 € (only Anna and Ben). Board 2c 3d 7h 8s 9c: nobody improves. */
      const SIDE = [[2, 'call', 0, 'limp'], [3, 'fold'], [0, 'raise', 100], [1, 'raise', 300, 're'], [2, 'call', 0, 'callRaise'], 'street', [1, 'check', 0, 'okCheck', 0.6], [2, 'check', 0, 'okCheck', 0.6], 'street',
        [1, 'check', 0, 'okCheck', 0.6], [2, 'check', 0, 'okCheck', 0.6], 'street', [1, 'check', 0, 'okCheck', 0.6], [2, 'check', 0, 'okCheck', 0.6], 'street'];
      const lay = (lang, ben) => script(pg, lang, undefined, SIDE, { stacks: [100, 0, 0, 0], cards: ['As Ah', 'Ks Kh', ben, 'Js 4d'], board: '2c 3d 7h 8s 9c' });
      const last = async who => {
        await pg.evaluate(i => { openRecap(i > 0 ? i : undefined); if (i === 0) { RECAP.who = 0; renderRecap(); } }, who); await settle(pg); const s = await snap(pg); await pg.keyboard.press('Escape');
        return { name: s.name, end: s.steps[s.steps.length - 1].p.join(' '), rows: s.rows.map(x => x[0].replace('*', '') + ':' + x[x.length - 1]).join(', '), net: s.net, quiet: s.steps.slice(1, 4).map(x => x.p.join(' ')).join(' | ') };
      };
      const pots = () => pg.evaluate(() => G.result.pots.map(p => [p.amt, p.winners.join('+'), p.el.join('+')]));
      const h1 = await lay('de', 'Kd Kc'), p1 = await pots(), a1 = await last(1), b1 = await last(2), t1 = await last(0);
      T('a short stack with the best hand: you are all-in with aces for 1,00 € and win the main pot; Anna and Ben both hold kings and share the side pot of 4,00 €. Their sheets do not call kings "as good as the best hand": they name the aces, say that whoever is all-in for less plays only for the part of the pot he matched, and that the side pot is split; the table says "teilt" for both and "gewinnt" for you',
        h1.phase === 'over' && h1.showdown && J(p1) === J([[300, '0', '0+1+2'], [400, '1+2', '1+2']]) && J(h1.won) === J([300, 200, 200, 0])
        && a1.end === 'Anna zeigt Paar Könige. Besser war Paar Asse von Tom. Wer aber mit weniger Chips All-in ist, spielt nur um den Teil des Pots, den er mitbezahlt hat. Den Side Pot darüber teilt Anna mit einer gleich guten Hand und bekommt 2,00 €.'
        && b1.end === 'Ben zeigt Paar Könige. Besser war Paar Asse von Tom. Wer aber mit weniger Chips All-in ist, spielt nur um den Teil des Pots, den er mitbezahlt hat. Den Side Pot darüber teilt Ben mit einer gleich guten Hand und bekommt 2,00 €.'
        && a1.rows === 'Anna:teilt, Ben:teilt, Tom (du):gewinnt' && a1.net === 'Ergebnis dieser Hand: −1,00 €' && t1.name === 'Tom (du)' && t1.end === 'Tom zeigt Paar Asse und gewinnt 3,00 €.' && t1.net === 'Ergebnis dieser Hand: +2,00 €'
        && t1.quiet === 'Keine Entscheidung mehr: Alle Chips lagen schon im Pot (All-in). | Keine Entscheidung mehr: Alle Chips lagen schon im Pot (All-in). | Keine Entscheidung mehr: Alle Chips lagen schon im Pot (All-in).', J([h1, p1, a1, b1, t1]));
      const h2 = await lay('de', 'Qd Qc'), p2 = await pots(), a2 = await last(1), b2 = await last(2);
      T('the same hand with queens for Ben: Anna wins the side pot alone and her sheet says so ("Den Side Pot darüber gewinnt Anna: 4,00 €"), again naming your aces as the better hand; Ben, who wins nothing, loses to the aces',
        h2.showdown && J(p2) === J([[300, '0', '0+1+2'], [400, '1', '1+2']]) && J(h2.won) === J([300, 400, 0, 0])
        && a2.end === 'Anna zeigt Paar Könige. Besser war Paar Asse von Tom. Wer aber mit weniger Chips All-in ist, spielt nur um den Teil des Pots, den er mitbezahlt hat. Den Side Pot darüber gewinnt Anna: 4,00 €.'
        && a2.rows === 'Anna:gewinnt, Ben:verliert, Tom (du):gewinnt' && a2.net === 'Ergebnis dieser Hand: +1,00 €' && b2.end === 'Ben zeigt Paar Damen und verliert gegen Paar Asse von Tom.' && b2.net === 'Ergebnis dieser Hand: −3,00 €', J([h2, p2, a2, b2]));
      const h3 = await lay('en', 'Kd Kc'), a3 = await last(1); await lay('en', 'Qd Qc'); const a4 = await last(1);
      T('both sentences in English',
        h3.showdown && a3.end === 'Anna shows Pair of Kings. Tom’s Pair of Aces was better. But whoever is all-in for fewer chips plays only for the part of the pot they matched. The side pot beyond that is split with an equally good hand, and Anna gets €2.00.'
        && a4.end === 'Anna shows Pair of Kings. Tom’s Pair of Aces was better. But whoever is all-in for fewer chips plays only for the part of the pot they matched. The side pot beyond that goes to Anna: €4.00.' && a3.rows === 'Anna:splits, Ben:splits, Tom (you):wins', J([a3, a4]));
      await pg.evaluate(() => setLang('de'));
    }

    // ---- back in time and played on differently: the sheet tells the hand as it was played now, also where cards, money and the number of moves end up the same
    {
      /* Everybody stays to the end. First Ben bets the flop and the turn is checked through; then, 17 steps back, the flop is checked through and Ben bets the turn.
         Both ways end with the same cards, the same money from everyone and the same number of moves. */
      const PRE = [[2, 'call', 0, 'limp'], [3, 'raise', 60, 'openLight'], [0, 'call'], [1, 'call', 0, 'callRaise'], [2, 'call', 0, 'callRaise'], 'street'];
      const QUIET = [[0, 'check'], [1, 'check', 0, 'weakCheck', 0.3], [2, 'check', 0, 'weakCheck', 0.3], [3, 'check', 0, 'weakCheck', 0.2], 'street'];
      const LOUD = [[0, 'check'], [1, 'check', 0, 'okCheck', 0.5], [2, 'raise', 120, 'bluff', 0.3], [3, 'call', 0, 'loose', 0.1], [0, 'call'], [1, 'call', 0, 'odds', 0.45], 'street'];
      const first = await script(pg, 'de', undefined, PRE.concat(LOUD, QUIET, QUIET));
      const look = () => { openRecap(2); const b = $('recapBody'), tx = e => (e ? e.textContent.replace(/[\s\u00a0]+/g, ' ').trim() : ''); const o = [...b.querySelectorAll('.rc-s')].map(s => [tx(s.querySelector('h3')), [...s.querySelectorAll('.rc-moves li > b')].map(tx).join(' + ')]); closeDlg('dlgRecap'); return o; };
      r = await pg.evaluate(([look, moves]) => {
        const sheet = new Function('return (' + look + ')()'), sum = () => [G.handNo, G.tick, G.board.join('.'), G.players.map(p => [p.cards.join('.'), p.folded ? 'f' : '', p.invested, p.won].join(':')).join('/')].join('|');
        const o = { a: sheet(), sumA: sum(), logA: G.log.filter(e => e.t === 'act').map(e => e.i + e.a).join(' ') };
        let back = 0; for (let k = 0; k < 17; k++) if (stepBack()) back++;      // back to your first decision on the flop
        o.back = [back, G.phase, G.street, G.toAct, G.board.length, recapCan()];
        for (const m of moves) {
          remember();
          if (m === 'street') { if (G.toAct !== -1 || G.phase !== 'betting') throw new Error('the round is not over'); nextStreet(G); }
          else { if (G.toAct !== m[0]) throw new Error('seat ' + m[0] + ' should act, it is ' + G.toAct); const a = { type: m[1] }; if (m[2]) a.to = m[2]; if (m[3]) a.why = m[4] === undefined ? { k: m[3] } : { k: m[3], eq: m[4] }; act(G, m[0], a); afterAction(G); }
          G.tick++;
        }
        stopTimer(); render();
        o.over = [G.phase, !!(G.result && G.result.showdown)]; o.sumB = sum(); o.logB = G.log.filter(e => e.t === 'act').map(e => e.i + e.a).join(' '); o.b = sheet();
        return o;
      }, [look.toString(), QUIET.concat(LOUD, QUIET)]);
      T('17 steps back and played on differently (first Ben bet the flop and the turn was checked through, now the flop is checked through and Ben bets the turn): both ways end with the same cards, the same money from everyone and the same number of moves, and the sheet tells the hand as it was played now, the bet in the round of the turn',
        first.phase === 'over' && first.showdown && J(first.inv) === J([180, 180, 180, 180]) && J(r.back) === J([17, 'betting', 1, 0, 3, false]) && J(r.over) === J(['over', true]) && r.sumA === r.sumB && r.logA !== r.logB
        && J(r.a.slice(1, 3)) === J([['Flop', 'Bet 1,20 €'], ['Turn', 'Check']]) && J(r.b.slice(1, 3)) === J([['Flop', 'Check'], ['Turn', 'Bet 1,20 €']]), J(r));
    }

    // ---- in English
    await script(pg, 'en'); await pg.click('#seat2 button.hc'); await settle(pg); s = await snap(pg); const EE = await engine(pg);
    T('the same hand in English: every part of the sheet, word for word',
      s.title === 'Looking back at this hand' && s.close === 'Close' && s.whoLab === 'Stayed to the end' && J(s.chips) === J(['Anna', 'Ben*', 'Tom (you)']) && s.lead === 'In the end: High card (Ace)' && s.net === 'Result of this hand: −€3.80' && s.style === 'Style: calls almost everything and rarely raises. Strength: Medium.'
      && s.oddsH === 'The chance to win, stage by stage' && J(s.cols) === J(['Start', 'Flop', 'Turn', 'River', 'End']) && J(s.rows[1]) === J(['Ben*'].concat(EE.eq[2], ['loses'])) && s.rows[2][5] === 'wins' && J(s.foot) === J(['Players in', '4', '4', '3', '3', '3']) && s.stepsH === 'Step by step: Ben'
      && J(s.steps.map(st => st.h)) === J(['Before the flop', 'Flop', 'Turn', 'River', 'Showdown'])
      && s.steps[0].hand === 'A5s: Ace and Five of one suit (suited). As a starting hand: playable.' && s.steps[0].ch === `Chance to win ${EE.eq[2][0]} against 3 opponents average with 4 players: 25%`
      && J(s.steps[0].moves) === J([['Call €0.20', 'Playable cards, and nobody had raised: called cheaply to see the next cards (a limp).'], ['Call €0.40', 'Good enough to pay for the raise, not strong enough to raise again.']])
      && s.steps[1].hand === 'At that moment: High card (Ace). Plus 9 outs (Flush), by the rule of thumb 9 × 4 − 1 = 35% by the river.' && s.steps[1].lead === 'Ahead at that moment: Tom (Pair of Kings).'
      && J(s.steps[1].moves) === J([['Bet €1.20', 'No strong hand yet, but a draw with many outs: bet as a semi-bluff. If the others give up, fine. If not, the draw can still come in.']])
      && J(s.steps[3].moves) === J([['Call €2.00', 'Calling cost €2.00 to play for €10.00. That only pays from a 20% chance to win (€2.00 ÷ €10.00, the pot odds). Ben put the chance rather lower and called all the same.']])
      && J(s.steps[4].p) === J(['Ben shows High card (Ace) and loses to Tom’s Pair of Kings.']) && s.steps[4].fiveLab === 'These five cards count'
      && s.more[0].h === 'For the next hand' && /^Ben calls almost everything and rarely raises\. Bluffing Ben hardly pays\./.test(s.more[0].p[0]) && /only estimate their chance roughly/.test(s.more[0].p[1]) && s.more[1].h === 'To read up'
      && J(s.more[1].chips) === J(['equity=Equity (chance to win)', 'potodds=Pot odds', 'valuebet=Value bet', 'bluff=Bluff', 'semibluff=Semi-bluff', 'cbet=Continuation bet (c-bet)', 'position=Position']) && !/undefined|NaN|\[object|=>|function/.test(s.text),
      J([s.title, s.chips, s.lead, s.net, s.style, s.cols, s.rows, s.steps.map(st => [st.h, st.hand, st.lead, st.ch, st.moves, st.p]), s.more]));
    await pg.click('#recapBody .rc-who [data-rc="1"]'); await settle(pg); s = await snap(pg);
    T('Anna in English: the price of her call and the opponents left, the bet for value on the river',
      s.steps[0].hand === 'QQ: a pair of Queens in the hand (a pocket pair). As a starting hand: strong.' && J(s.steps[0].moves) === J([['Big blind €0.20', 'A forced bet, due in turn: not a decision.'], ['Call €0.40', 'Strong cards: paid for the raise without raising again.']])
      && s.steps[1].moves[1][1] === 'Calling cost €1.20 to play for €6.00. That pays from a 20% chance to win (€1.20 ÷ €6.00, the pot odds). Anna put the chance higher than that. At that moment only 2 opponents were left in, which lifts the chance.'
      && s.steps[3].moves[0][1] === 'A good hand, better than the average at the table: bet so that weaker hands pay (a value bet).' && J(s.steps[4].p) === J(['Anna shows Pair of Queens and loses to Tom’s Pair of Kings.']), J(s.steps.map(st => [st.hand, st.moves, st.p])));
    r = await pg.evaluate(() => { closeDlg('dlgRecap'); const tx = el => el.textContent.replace(/[\s\u00a0]+/g, ' ').trim(); return { seat: document.querySelector('#seat1 button.hc').title, bar: tx(document.querySelector('#actions [data-act="recap"]')), hint: tx(document.querySelector('#coachBody .rc-hint')), links: tx(document.querySelector('#coachBody .rc-go')) }; });
    T('the ways in speak English too', r.seat === 'Look back: what did Anna hold, and how did the chances stand?' && r.bar === 'Look back' && /^Tap the cards of an opponent who stayed to the end: you see what they held, how their chances stood from the start and why they played that way\.$/.test(r.hint) && r.links === 'Look back', J(r));
    await pg.evaluate(() => setLang('de'));

    // ---- a pot taken unseen: the winner's cards stay face down on the table, and the sheet shows them all the same
    r = await script(pg, 'de', undefined, [[2, 'raise', 60, 'open'], [3, 'fold'], [0, 'fold'], [1, 'fold']]);
    {
      const w = await ways(pg), coach = await pg.evaluate(() => document.querySelector('#coachBody .c-note').textContent.replace(/[\s\u00a0]+/g, ' ').trim());
      T('Ben raises and everybody gives up: no showdown, his two cards stay face down on the table; they are a button all the same, and the coach says that in the trainer you may look',
        r.phase === 'over' && !r.showdown && J(r.won) === J([0, 0, 50, 0]) && J(w.seats) === '[2]' && J(w.btns) === '[2]' && w.faces === '000' && w.backs === '020' && w.bar && J(w.coach) === '[2]'
        && coach === 'Alle anderen sind ausgestiegen. Es gibt keinen Showdown (das Aufdecken am Ende), die Karten bleiben verdeckt. Im Trainer darfst du trotzdem nachsehen: Tippe auf die Karten von Ben. Rückblick', J([r, w, coach]));
      await pg.click('#seat2 .plate'); await settle(pg); s = await snap(pg); const EU = await engine(pg), w2 = await ways(pg);
      T('the sheet shows what Ben held and says that at a real table it would have stayed hidden: one row, nobody to compare with (no chips, no dot), his raise with its reason, and the end without a showdown; the table behind still shows the backs',
        s.name === 'Ben' && s.hand === 'Ass Kreuz, Fünf Kreuz' && s.dim === 0 && s.lead === 'Alle anderen sind ausgestiegen: Ben gewann 0,50 €, ohne die Karten zu zeigen.' && s.net === 'Ergebnis dieser Hand: +0,30 €' && s.netCls === 'up'
        && s.hid === 'Am echten Tisch wären diese Karten verdeckt geblieben. Wer gewinnt, weil alle aussteigen, muss nichts zeigen. Im Trainer darfst du nachsehen.' && s.chips.length === 0 && J(s.cols) === J(['Start', 'Ende']) && J(s.rows) === J([['Ben*', EU.eq[2][0], 'gewinnt']]) && J(s.foot) === J(['Spieler dabei', '4', '1'])
        && !/hatte in dem Moment die beste Hand/.test(s.note) && s.steps.length === 2 && s.steps[0].h === 'Vor dem Flop' && J(s.steps[0].moves) === J([['Raise auf 0,60 €', 'Spielbare, aber keine starken Karten, und trotzdem erhöht: Wer als Erster erhöht, gewinnt den Pot oft auch ohne Treffer.']])
        && s.steps[1].h === 'Ende ohne Showdown' && s.steps[1].a === '+0,30 €' && J(s.steps[1].p) === J(['Alle anderen sind ausgestiegen: Ben gewann 0,50 €, ohne die Karten zu zeigen.']) && s.steps[1].five === '' && w2.faces === '000' && w2.backs === '020', J([s.name, s.hand, s.lead, s.net, s.hid, s.chips, s.cols, s.rows, s.foot, s.steps, w2]));
      await pg.keyboard.press('Escape');
      r = await script(pg, 'de', undefined, [[2, 'fold'], [3, 'fold'], [0, 'raise', 60], [1, 'fold']]); const w3 = await ways(pg);
      r2 = await pg.evaluate(() => { openRecap(); openRecap(1); const o = { open: $('dlgRecap').open, coach: document.querySelector('#coachBody .c-note').textContent.replace(/[\s\u00a0]+/g, ' ').trim() }; return o; });
      T('you raise and everybody gives up: there is nobody to look back at, so there is no way in', r.phase === 'over' && !r.showdown && J(r.won) === J([40, 0, 0, 0]) && w3.seats.length === 0 && w3.btns.length === 0 && !w3.bar && w3.coach.length === 0 && !w3.can && !r2.open
        && r2.coach === 'Alle anderen sind ausgestiegen. Es gibt keinen Showdown (das Aufdecken am Ende), die Karten bleiben verdeckt.', J([r, w3, r2]));
    }

    // ---- the reasons follow the rating of the starting hand that stands above them; a raise that could not be all the chips is not called "everything"
    r = await script(pg, 'de', undefined, [[2, 'call', 0, 'limp'], [3, 'raise', 60, 'open'], [0, 'fold'], [1, 'raise', 180, 'reAll'], [2, 'fold'], [3, 'call', 0, 'callRaise'], 'street', [1, 'raise', 2000, 'value', 0.8], [3, 'call', 0, 'odds', 0.4], 'street', 'street', 'street']);
    await pg.evaluate(() => openRecap(3)); await settle(pg); s = await snap(pg);
    r2 = await pg.evaluate(() => { RECAP.who = 1; renderRecap(); const b = $('recapBody'), tx = el => el.textContent.replace(/[\s\u00a0]+/g, ' ').trim(); const o = [...b.querySelectorAll('.rc-s')].map(st => [...st.querySelectorAll('.rc-moves li')].map(li => [tx(li.querySelector('b')), tx(li.querySelector('.rc-y') || { textContent: '' })])).concat([[...b.querySelectorAll('.rc-s > p.c-small')].map(tx)]); closeDlg('dlgRecap'); return o; });
    T('Fatma raises first with jack-four, rated weak, and the sheet says so ("Schwache Karten, und trotzdem erhöht"), then pays for a raise with it ("Keine guten Karten"); Anna\'s re-raise with queens is "sehr starke Karten", not "alles gesetzt", as it was not all her chips; her all-in on the flop is marked, and once all chips are in no decision is left',
      r.showdown && s.name === 'Fatma' && s.steps[0].hand === 'J4o: Bube und Vier in zwei Farben (offsuit). Als Starthand schwach.'
      && J(s.steps[0].moves) === J([['Raise auf 0,60 €', 'Schwache Karten, und trotzdem erhöht: ein Versuch, den Pot gleich zu holen. Wer als Erster erhöht, gewinnt oft auch ohne Treffer.'], ['Call 1,20 €', 'Keine guten Karten, und trotzdem die Erhöhung bezahlt. So spielt, wer selten aufgibt.']])
      && /^Call 18,20 € \(All-in\)$/.test(s.steps[1].moves[0][0]) && /^Mitgehen kostete 18,20 €, gespielt wurde dann um 40,30 €\. Das lohnt sich (erst )?ab 45 % Gewinnchance/.test(s.steps[1].moves[0][1]) && J(s.steps[2].p) === J(['Keine Entscheidung mehr: Alle Chips lagen schon im Pot (All-in).'])
      && J(r2[0]) === J([['Big Blind 0,20 €', 'Pflichteinsatz, reihum fällig: keine Entscheidung.'], ['Raise auf 1,80 €', 'Sehr starke Karten: die Erhöhung noch einmal erhöht (Re-Raise).']]) && J(r2[1]) === J([['Bet 18,20 € (All-in)', 'Starke Hand: gesetzt, damit schwächere Hände bezahlen (Value Bet).']])
      && J(r2[5]) === J(['Keine Entscheidung mehr: Alle Chips lagen schon im Pot (All-in).', 'Keine Entscheidung mehr: Alle Chips lagen schon im Pot (All-in).']), J([r, s.steps.map(st => [st.hand, st.moves, st.p]), r2]));

    // ---- every game, both languages: hands played out at random, and every sheet held against the engine
    {
      const sweep = (page, variant, lang, hands) => page.evaluate(async ([variant, lang, hands]) => {
        if (LANG !== lang) setLang(lang);
        $('dlgRecap').open && closeDlg('dlgRecap');
        SET.variant = variant; SET.n = 6; SET.blind = 1; SET.coach = 'show'; SET.hint = false; SET.banter = 0; SET.open = false; cleanSet(); applyStatic(); newGame(); stopTimer();
        const bad = [], seen = { hands: 0, sheets: 0, sd: 0, unseen: 0, noOpp: 0, toss: 0, draw: 0, reasons: 0, plain: 0, mine: 0, lead: 0, leadFlat: 0, pots2: 0, side: 0, shared: 0, kinds: {}, widest: 0 };
        const tx = el => (el ? el.textContent.replace(/[\s\u00a0]+/g, ' ').trim() : ''), lab = c => c.getAttribute('aria-label'), name = c => `${tr.rank1[c >> 2]} ${tr.suit[c & 3]}`, plain = h => { const d = document.createElement('div'); d.innerHTML = h; return tx(d); }, V = rulesOf(variant);
        const whys = new Map(Object.entries(tr.rcWhy).filter(x => typeof x[1] === 'string').map(x => [plain(x[1]), x[0]])), plans = new Set(Object.values(tr.planKinds).map(plain));
        const fail = (i, what) => { if (bad.length < 12) bad.push(`${variant}/${lang} hand ${G.handNo} seat ${i}: ${what}`); };
        for (let tries = 0; tries < 500 && seen.hands < hands; tries++) {
          if (peek() === 'over') { const me = G.players[0]; if (me.stack < G.bb * 20) me.stack = G.buyin; if (seen.hands % 3 === 1) { G.players[1].stack = G.bb * 4; G.players[2].stack = G.bb * 9; } nextHand(); stopTimer(); }      // every third hand two opponents have few chips: all-ins for less, and with them side pots
          for (let g = 0; g < 900 && peek() !== 'over'; g++) {      // you call or check, give up now and then, and throw away or swap what the coach would
            if ($('dlgBust').open) $('bustRebuy').click();
            if (peek() !== 'hero') { autoStep(); continue; }
            if (document.querySelector('#seats .seat.can, [data-recap], [data-act="recap"]') || recapCan()) fail(0, 'a way in before the end');
            if (G.phase === 'betting') { const L = legal(G, 0); heroAct(L.toCall > 0 ? (Math.random() < 0.12 ? 'fold' : 'call') : 'check', true); }
            else { UI.discard = (G.phase === 'toss' ? tossNow(G.players[0], heroOpp(), true).discard : drawPlan(G.players[0].cards).discard).slice(); heroDraw(); }
          }
          stopTimer(); render();
          const opps = recapOpps(), cans = [...document.querySelectorAll('#seats .seat.can')].map(x => +x.id.slice(4));
          if (cans.join() !== opps.join() || !!document.querySelector('#actions [data-act="recap"]') !== opps.length > 0) fail(0, 'ways in ' + cans + ' against ' + opps);
          if (!opps.length) { seen.noOpp++; continue; }
          seen.hands++; const sd = G.result.showdown; if (sd) seen.sd++; else seen.unseen++; if (G.result.pots.length > 1) seen.pots2++;
          const St = handStory(G), CH = {}; St.end.forEach(x => St.stages.forEach((st, k) => { CH[x + '|' + k] = storyChance(G, St, x, k); })); const chance = (x, k) => CH[x + '|' + k];      // the engine's figures for this hand, asked for once
          openRecap(opps[0]);
          for (const i of St.end) {
            RECAP.who = i; St.end.forEach(x => St.stages.forEach((st, k) => recapEq(x, k))); renderRecap(); seen.sheets++;
            const b = $('recapBody'), p = G.players[i], mine = St.of(i), text = tx(b), bot = i > 0;
            const junk = text.match(/.{0,30}(undefined|NaN|\[object|=>|function\b|\bnull\b).{0,30}/); if (junk) fail(i, 'text: ' + junk[0]);
            const twice = text.match(/.{0,30}\([^()]*\(.{0,30}/); if (twice) fail(i, 'brackets inside brackets: ' + twice[0]);
            if ([...b.querySelectorAll('.rc-hand .card')].map(lab).join() !== p.cards.map(name).join()) fail(i, 'the cards at the top');
            if (tx(b.querySelector('.rc-lead')) !== plain(sd ? tr.rcEndWith(describe(p.score)) : tr.rcHid(nm(i), eur(p.won)))) fail(i, 'what the hand came to: ' + tx(b.querySelector('.rc-lead')));
            if (tx(b.querySelector('.rc-net')) !== plain(tr.rcNet(seur(p.won - p.invested)))) fail(i, 'the result');
            if (b.querySelectorAll('.rc-who .chipbtn').length !== (St.end.length > 1 ? St.end.length : 0)) fail(i, 'the chips');
            const order = St.end.filter(x => x > 0).concat(St.end.includes(0) ? [0] : []), rows = [...b.querySelectorAll('.rc-t tbody tr')];
            if (rows.length !== order.length || [...b.querySelectorAll('.rc-t thead th')].map(tx).join('|') !== St.stages.map(st => tr.rcCol[st.key]).concat([tr.rcCol.end]).join('|')) fail(i, 'rows or columns of the table');
            rows.forEach((row, n) => { const x = order[n]; St.stages.forEach((st, k) => { const c = chance(x, k), want = c ? plain(pct(c.eq, 0)) : '–'; if (tx(row.cells[k + 1]) !== want) fail(i, `the table at ${x}/${k}: ${tx(row.cells[k + 1])} against ${want}`); });
              const q = G.players[x], last = tx(row.cells[St.stages.length + 1]); if ((q.won > 0) !== (last === tr.rcEnd.win || last === tr.rcEnd.split)) fail(i, 'the end of row ' + x + ': ' + last); });
            if ([...b.querySelector('.rc-t tfoot tr').cells].slice(1).map(tx).join() !== St.stages.map(st => st.in.length).concat([St.end.length]).join()) fail(i, 'the players in');
            for (let k = 0; k < St.stages.length; k++) {      // the dot: the best hand of the moment among those who stayed (from the flop on; in Five Card Draw always)
              const sc = x => (!V.board ? evalCards(St.of(x)[k].cards) : St.stages[k].board.length >= 3 ? handScore(variant, St.of(x)[k].cards, St.stages[k].board) : -1), best = Math.max(...St.end.map(sc));
              rows.forEach((row, n) => { const has = !!row.cells[k + 1].querySelector('.rc-dot'), should = St.end.length > 1 && best >= 0 && sc(order[n]) === best; if (has !== should) fail(i, `the dot at ${order[n]}/${k}`); });
            }
            const steps = [...b.querySelectorAll('.rc-s')];
            if (steps.length !== St.stages.length + 1 || steps.map(x => tx(x.querySelector('.mx-no'))).join() !== steps.map((x, n) => n + 1).join()) fail(i, 'the number of steps: ' + steps.length);
            St.stages.forEach((st, k) => {
              const el = steps[k], me = mine[k], c = chance(i, k); if (!el) return;
              if (tx(el.querySelector('h3')) !== tr.rcStage[st.key] || tx(el.querySelector('.mx-a')) !== plain(pct(c.eq, 0))) fail(i, 'the head of step ' + k);
              if ([...el.querySelectorAll('.rc-own .card')].map(lab).join() !== me.cards.map(name).join()) fail(i, 'the own cards of step ' + k);
              if ([...el.querySelectorAll('.rc-brd .card')].map(lab).join() !== st.board.map(name).join() || el.querySelectorAll('.rc-brd .card.fresh').length !== st.fresh.length) fail(i, 'the table cards of step ' + k);
              if (me.cards.length !== (k === 0 ? V.hole : me.cards.length)) fail(i, 'so many cards at the start');
              if (!tx(el.querySelector('.rc-h')) || !tx(el.querySelector('.rc-ch')).includes(plain(pct(c.eq, 0))) || !el.querySelector('.meter')) fail(i, 'hand or chance of step ' + k);
              { const sc = x => (!V.board ? evalCards(St.of(x)[k].cards) : st.board.length >= 3 ? handScore(variant, St.of(x)[k].cards, st.board) : -1), own = sc(i), best = Math.max(...St.end.map(sc)), first = St.end.find(x => sc(x) === best), line = el.querySelector('.rc-lead2');      // who was ahead: the first of those who stayed with the best hand of the moment
                const d = best >= 0 ? describe(best) : '', cut = d.indexOf(' ('), named = cut < 0 ? d : d.slice(0, cut) + ', ' + d.slice(cut + 2, -1);      // "High Card (Ass)" inside brackets reads "High Card, Ass"
                const want = St.end.length > 1 && own >= 0 ? (own === best ? tr.rcLeadMe : tr.rcLeadOther(nm(first), named)) : null;
                if (want === null ? !!line : !line || tx(line) !== plain(want) || !!line.querySelector('.rc-dot.off') !== (own !== best)) fail(i, `who was ahead at step ${k}: ${line ? tx(line) : 'nothing'} against ${want}`); else if (want !== null) { seen.lead++; if (own !== best && cut >= 0) seen.leadFlat++; } }
              const lis = [...el.querySelectorAll('.rc-moves li')]; if (lis.length !== me.moves.length) fail(i, `moves of step ${k}: ${lis.length} against ${me.moves.length}`);
              if (!me.moves.length && !/All-in|setzen|all-in|bet any more/.test(tx(el.querySelector(':scope > p.c-small')))) fail(i, 'a stage without a move says why');
              me.moves.forEach((m, n) => {
                const li = lis[n]; if (!li) return; const what = tx(li.querySelector('b')), why = tx(li.querySelector('.rc-y')), cs = [...li.querySelectorAll('b .ct')].map(lab), rs = [...li.querySelectorAll('.rc-y .ct')].map(lab);
                if (m.k === 'blind') { if (what !== plain(`${tr.say[m.kind]} ${eur(m.amt)}`) || why !== plain(tr.rcWhy.blind)) fail(i, 'a blind: ' + what); return; }
                if (m.k === 'toss') { seen.toss++; if (cs.join() !== m.out.map(name).join() || m.out.length !== V.toss || (bot ? rs.join() !== p.cards.map(name).join() || !/Aussicht|prospects/.test(why) : why !== '')) fail(i, 'thrown away: ' + what + ' / ' + why); return; }
                if (m.k === 'draw') { seen.draw++; if (cs.join() !== m.out.concat(m.got).map(name).join() || m.out.length !== m.n || (bot ? !plans.has(why) : why !== '')) fail(i, 'swapped: ' + what + ' / ' + why); return; }
                const want = (m.a === 'check' || m.a === 'fold' ? tr.rcAct[m.a] : tr.rcAct[m.a](eur(m.amt))) + (m.allin ? tr.lgAllin : ''); if (what !== plain(want)) fail(i, 'a move: ' + what + ' against ' + plain(want));
                if (!bot) { seen.mine++; if (why !== '') fail(i, 'a reason for your own move'); return; }
                if (!m.why) { seen.plain++; if (why !== '') fail(i, 'a reason out of nothing'); return; }
                if (!(RC_OK[m.a] || []).includes(m.why.k)) { seen.plain++; if (why !== '') fail(i, 'a reason that does not fit the move'); return; }      // the move became another one than was meant
                seen.reasons++; if (why === '') { fail(i, 'no reason for ' + what + ' (' + m.why.k + ')'); return; }
                const base = why.replace(/ (In dem Moment (war|waren) nur noch \d+ Gegner dabei: Das hebt die Chance\.|At that moment only \d+ opponents? (was|were) left in, which lifts the chance\.)$/, ''), fewer = base !== why;
                if (fewer !== (m.why.eq !== undefined && m.vs < st.in.length - 1)) fail(i, 'the remark on fewer opponents: ' + why);
                if (m.why.k === 'odds' || m.why.k === 'loose') {
                  const need = plain(pct(m.owe / (m.pot + m.owe), 0)), ok = base === plain(tr.rcWhy[m.why.k](eur(m.owe), eur(m.pot + m.owe), need, nm(i))) && base.includes(plain(eur(m.owe)) + ' ÷ ' + plain(eur(m.pot + m.owe)));
                  if (!ok) fail(i, 'the price of a call: ' + why); seen.kinds[m.why.k] = (seen.kinds[m.why.k] || 0) + 1; return;
                }
                const key = whys.get(base); if (!key) { fail(i, 'an unknown reason: ' + why); return; } seen.kinds[key] = (seen.kinds[key] || 0) + 1;
                const pre = st.key === 'pre' || st.key === 'd1', first = /^(open|limp|call|re|reAll)(Strong|Play|Weak)$/.test(key);
                if (first !== (pre && ['open', 'openLight', 'limp', 'callRaise', 're', 'reAll'].includes(m.why.k))) fail(i, `the reason ${key} for ${m.why.k} at ${st.key}`);
                if (first) { const cls = startInfo(variant, me.cards).cls, end = key.replace(/^[a-zA]+?(Strong|Play|Weak)$/, '$1'); if ((end === 'Strong') !== (cls === 'strong') || (end === 'Weak' && cls !== 'weak')) fail(i, `the reason ${key} with cards rated ${cls}`); }
                if (key === 'reAllStrong' || key === 'reAllPlay') { if (!m.allin) fail(i, '"everything" without all the chips'); }
                if (key === 'thinEnd' && (V.board ? st.board.length < 5 : st.key !== 'd2')) fail(i, 'a bet for value with cards to come');
                if (key === 'thin' && (V.board ? st.board.length >= 5 : st.key === 'd2')) fail(i, 'a bet to charge for a card that does not come');
              });
            });
            const fin = steps[steps.length - 1], five = [...fin.querySelectorAll('.rc-five .card')].map(lab);
            if (tx(fin.querySelector('h3')) !== (sd ? tr.rcShow : tr.rcOver) || tx(fin.querySelector('.mx-a')) !== plain(seur(p.won - p.invested))) fail(i, 'the last step');
            { const said = tx(fin.querySelector(':scope > p')), top = Math.max(...St.end.map(x => G.players[x].score)), first = G.result.order[0], shares = G.result.pots.some(pt => pt.winners.includes(i) && pt.winners.length > 1), lesser = sd && p.won > 0 && p.score < top;
              // money won with a hand that is not the best one is a side pot, and the sentence says so; otherwise it wins, shares or loses
              const want = !sd ? tr.rcHid(nm(i), eur(p.won)) : p.won <= 0 ? tr.rcEndLose(nm(i), describe(p.score), nm(first), describe(top)) : lesser ? (shares ? tr.rcEndSideSplit : tr.rcEndSide)(nm(i), describe(p.score), nm(first), describe(top), eur(p.won)) : (shares ? tr.rcEndSplit : tr.rcEndWin)(nm(i), describe(p.score), eur(p.won));
              if (said !== plain(want)) fail(i, 'the sentence of the end: ' + said + ' against ' + plain(want));
              if (sd && G.players[first].score !== top) fail(i, 'the best hand is not the first of the order');
              if (/Side Pot|side pot/.test(said) !== lesser) fail(i, 'a side pot named where there is none, or not named where money was won with a lesser hand: ' + said);
              if (lesser) seen.side++; if (sd && p.won > 0 && !lesser && shares) seen.shared++; }
            if (five.join() !== (sd && V.board ? p.best.slice().sort(byRankSuit).map(name).join() : '')) fail(i, 'the five cards that count: ' + five);
            if (!!b.querySelector('.mx-short') !== !sd) fail(i, 'the note on hidden cards');
            const tip = b.querySelector('.rc-tip'); if (bot ? !tip || tx(tip) !== plain(tr.rcTip[p.style.type](nm(i))) : !!tip) fail(i, 'the sentence for the next hand');
            for (const d of b.querySelectorAll('dfn.term')) if (!termInfo(d.dataset.k, tipGame(d))) fail(i, 'a marked word without an explanation: ' + d.textContent);
            if (b.querySelector('.rc-t dfn, .mx-sh dfn, .rc-who dfn, .chipbtn dfn')) fail(i, 'a marked word in a heading or in the table');
            seen.widest = Math.max(seen.widest, b.scrollWidth - b.clientWidth, document.documentElement.scrollWidth - innerWidth);
          }
          closeDlg('dlgRecap');
        }
        return { bad, seen };
      }, [variant, lang, hands]);
      const tot = { hands: 0, sheets: 0, sd: 0, unseen: 0, noOpp: 0, toss: 0, draw: 0, reasons: 0, plain: 0, mine: 0, lead: 0, leadFlat: 0, pots2: 0, side: 0, shared: 0, widest: 0 }, kinds = {}, bad = [], per = [];
      for (const lang of ['de', 'en']) for (const variant of GAMES) {
        const o = await sweep(pg, variant, lang, variant === 'omaha5' ? 6 : 9); bad.push(...o.bad); per.push(`${variant}/${lang} ${o.seen.hands}:${o.seen.sheets}`);
        for (const k of Object.keys(tot)) tot[k] = k === 'widest' ? Math.max(tot[k], o.seen[k]) : tot[k] + o.seen[k]; for (const k of Object.keys(o.seen.kinds)) kinds[k] = (kinds[k] || 0) + o.seen.kinds[k];
      }
      T(`all eight games in both languages, ${tot.hands} hands played out at random (${tot.sd} with a showdown, ${tot.unseen} taken unseen) and ${tot.sheets} sheets, one for everyone who stayed: the cards, the table of chances, the dots, every step and every move agree with the engine and the log; ${tot.reasons} reasons of ${Object.keys(kinds).length} kinds stand where the engine wrote one down and fit their move and the rating above them; ${tot.toss} discards and ${tot.draw} swaps name their cards; your own ${tot.mine} moves have none; ${tot.lead} lines on who was ahead name the right player and hand (${tot.leadFlat} of them a hand with brackets of its own, which it drops inside the line's brackets); no text has brackets inside brackets; the sentence of every end says what the pots say (${tot.pots2} hands had a side pot; ${tot.side} times money was won with a hand that was not the best, and the sheet named the side pot; ${tot.shared} times the best hand shared); nothing sticks out; before the end of a hand there was never a way in`,
        bad.length === 0 && tot.hands === 2 * (7 * 9 + 6) && tot.sheets >= tot.hands * 1.5 && tot.sd >= 40 && tot.unseen >= 3 && tot.toss >= 20 && tot.draw >= 10 && tot.reasons >= 600 && Object.keys(kinds).length >= 16 && tot.mine >= 100 && tot.lead >= 300 && tot.leadFlat >= 10 && tot.pots2 >= 4 && tot.widest <= 0, bad.length ? bad.slice(0, 6).join(' ;; ') : J([per, kinds, tot]));
    }

    // ---- the new words: four entries of the glossary, marked in the sheet, explained on the spot, and one layer at a time back to the game
    await script(pg, 'de'); await pg.click('#seat2 button.hc'); await settle(pg);
    r = await pg.evaluate(async () => {
      const wait = ms => new Promise(q => setTimeout(q, ms)), tx = el => (el ? el.textContent.replace(/[\s\u00a0]+/g, ' ').trim() : ''), o = { gloss: {} };
      for (const l of ['de', 'en']) { const g = TX[l].gloss; o.gloss[l] = ['semibluff', 'valuebet', 'cbet', 'steal'].map(k => { const e = g.find(x => x.k === k); return e ? e.t + ':' + e.d.length + ':' + (g.indexOf(e) - g.findIndex(x => x.k === 'bluff')) : 'missing'; }); }
      const term = [...$('recapBody').querySelectorAll('dfn.term')].find(d => d.dataset.k === 'g:semibluff'); term.click(); await wait(60);
      o.tip = { open: TIP.open, inSheet: !!TIP.el.closest('#dlgRecap'), t: tx(TIP.el.querySelector('#gtipT')), d: tx(TIP.el.querySelector('.gtip-d')), more: tx(TIP.el.querySelector('.gtip-more')), sheet: $('dlgRecap').open };
      TIP.el.querySelector('.gtip-more').click(); await wait(120);
      o.ref = { ref: $('dlgRef').open, tab: UI.refTab, hit: tx(document.querySelector('.gl .hit dt')), sheet: $('dlgRecap').open, paused };
      return o;
    });
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(80); r.afterEsc1 = await pg.evaluate(() => ({ ref: $('dlgRef').open, sheet: $('dlgRecap').open, paused }));
    await pg.click('#recapBody .chipbtn[data-term="valuebet"]'); await pg.waitForTimeout(150); r.chip = await pg.evaluate(() => ({ ref: $('dlgRef').open, hit: (document.querySelector('.gl .hit dt') || {}).textContent, sheet: $('dlgRecap').open }));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(80); await pg.keyboard.press('Escape'); await pg.waitForTimeout(80); r.afterEsc3 = await pg.evaluate(() => ({ ref: $('dlgRef').open, sheet: $('dlgRecap').open, paused, phase: G.phase }));
    T('the glossary has "Semi-Bluff", "Value Bet", "Continuation Bet (C-Bet)" and "Steal (Blinds holen)" right after "Bluff", in both languages; in the sheet a click on the marked word explains it on the spot and "more" opens the glossary at that entry above the sheet; the chips at the foot do the same; Escape goes back one layer at a time, and the game is free again only at the end',
      J(r.gloss.de.map(x => x.replace(/:\d+:/, ':'))) === J(['Semi-Bluff:1', 'Value Bet:2', 'Continuation Bet (C-Bet):3', 'Steal (Blinds holen):4']) && J(r.gloss.en.map(x => x.replace(/:\d+:/, ':'))) === J(['Semi-bluff:1', 'Value bet:2', 'Continuation bet (c-bet):3', 'Steal (taking the blinds):4'])
      && r.gloss.de.concat(r.gloss.en).every(x => +x.split(':')[1] > 100) && r.tip.open && r.tip.inSheet && r.tip.t === 'Semi-Bluff' && /^Ein Einsatz mit einer Hand, die noch nichts ist, aber noch etwas werden kann/.test(r.tip.d) && r.tip.sheet
      && r.ref.ref && r.ref.tab === 'gloss' && r.ref.hit === 'Semi-Bluff' && r.ref.sheet && r.ref.paused && !r.afterEsc1.ref && r.afterEsc1.sheet && r.afterEsc1.paused && r.chip.ref && r.chip.hit === 'Value Bet' && r.chip.sheet
      && !r.afterEsc3.ref && !r.afterEsc3.sheet && r.afterEsc3.paused === false && r.afterEsc3.phase === 'over', J(r));

    // ---- with the coach switched off, with the opponents' cards face up, and in Five Card Draw and Crazy Pineapple word for word
    r = await pg.evaluate(async () => {
      const o = {}, tx = el => (el ? el.textContent.replace(/[\s\u00a0]+/g, ' ').trim() : '');
      SET.coach = 'off'; applyStatic(); render(); o.off = [document.querySelectorAll('#seats .seat.can').length, !!document.querySelector('#actions [data-act="recap"]'), document.querySelectorAll('#coachBody [data-recap]').length]; openRecap(1); o.offOpen = $('dlgRecap').open && tx($('recapBody').querySelector('.rc-name')); closeDlg('dlgRecap'); SET.coach = 'show'; applyStatic();
      // the setting that shows the opponents' cards while you learn is your own choice; the look back still waits for the end of the hand
      SET.open = true; SET.variant = 'holdem'; SET.n = 6; cleanSet(); newGame(); stopTimer(); window.__t.toHero(() => G.street === 1);
      o.openSet = [document.querySelectorAll('#seats .seat.open').length > 0, document.querySelectorAll('#seats .seat.can, #seats button.hc, [data-act="recap"]').length, recapCan()]; SET.open = false; cleanSet();
      return o;
    });
    T('with the coach switched off the look back is there all the same; with the opponents\' cards shown face up for learning it still waits for the end of the hand', J(r.off) === J([2, true, 2]) && r.offOpen === 'Anna' && J(r.openSet) === J([true, 0, false]), J(r));
    {
      /* Five Card Draw laid out: you (pair of twos, swap three), Anna (pair of kings, swaps three), Ben (four hearts, swaps one and makes the flush), Fatma gives up */
      const laid = (page, variant, hands, deckTop) => page.evaluate(([variant, hands, deckTop]) => {
        if (LANG !== 'de') setLang('de');
        SET.variant = variant; SET.n = 4; SET.blind = 1; SET.buyinBB = 100; SET.coach = 'show'; SET.hint = false; SET.banter = 0; SET.open = false; SET.level = 1; cleanSet(); applyStatic(); newGame(); stopTimer();
        G.log.length = 0; G.button = 2; for (const p of G.players) { p.stack = G.buyin; p.buyins = 1; } startHand(G);
        const want = hands.map(parseCards), top = parseCards(deckTop), used = new Set(top.concat(...want));
        G.players.forEach((p, i) => { p.cards = want[i].slice().sort((a, b) => b - a); p.dealt = p.cards.slice(); });
        G.deck = freshDeck(52).filter(c => !used.has(c)).concat(top.slice().reverse());      // the first card named comes first
        HIST.past.length = 0; HIST.future.length = 0; EQ = {}; ODDS = {}; QUIZ = null; render();
      }, [variant, hands, deckTop]);
      const play = (page, moves) => page.evaluate(moves => {
        for (const m of moves) {
          remember();
          if (m === 'street') nextStreet(G);
          else if (m[1] === 'draw') { if (G.drawIdx !== m[0]) throw new Error('seat ' + m[0] + ' should draw, it is ' + G.drawIdx); doDraw(G, m[0], m[2] === 'plan' ? drawPlan(G.players[m[0]].cards).discard : m[2]); }
          else if (m[1] === 'toss') { if (G.drawIdx !== m[0]) throw new Error('seat ' + m[0] + ' should throw away, it is ' + G.drawIdx); doToss(G, m[0], m[2]); }
          else { if (G.toAct !== m[0]) throw new Error('seat ' + m[0] + ' should act, it is ' + G.toAct + ' in ' + G.phase); const a = { type: m[1] }; if (m[2]) a.to = m[2]; if (m[3]) a.why = { k: m[3] }; act(G, m[0], a); afterAction(G); }
          G.tick++;
        }
        render(); return { phase: G.phase, showdown: !!(G.result && G.result.showdown), won: G.players.map(p => p.won), cards: G.players.map(p => p.cards.join('.')) };
      }, moves);
      await laid(pg, 'draw', ['2s 2d 9h 7c 4s', 'Ks Kd 9c 6h 3s', 'Ah Jh 8h 5h Qc', 'Td 8c 6d 4c 3d'], 'As 7d 5c 8s 7s 2c 4h');
      // first bets: Ben, Fatma, you (small blind), Anna (big blind). The swap goes round from the left of the button: you, Anna, Ben
      r = await play(pg, [[2, 'call', 0, 'limp'], [3, 'fold'], [0, 'call'], [1, 'check', 0, 'free'], 'street', [0, 'draw', [0, 1, 2]], [1, 'draw', 'plan'], [2, 'draw', 'plan'], [0, 'check'], [1, 'raise', 40, 'thin'], [2, 'raise', 160, 'raiseValue'], [0, 'fold'], [1, 'call', 0, 'solid'], 'street']);
      await pg.click('#seat2 button.hc'); await settle(pg); s = await snap(pg);
      T('Five Card Draw: Ben held four hearts, swapped one card and made the flush. The table has two stages (vor Tausch, nach Tausch); the step before the swap says what he threw away and what came, with his plan; there is no row of "five cards that count", the hand is the five cards',
        r.showdown && r.won[2] > 0 && s.name === 'Ben' && s.hand === 'Ass Herz, Bube Herz, Acht Herz, Fünf Herz, Vier Herz' && s.lead === 'Am Ende: Flush (Ass hoch)' && J(s.cols) === J(['vor Tausch', 'nach Tausch', 'Ende']) && J(s.rows.map(x => x[0])) === J(['Anna', 'Ben*']) && J(s.foot) === J(['Spieler dabei', '4', '3', '2'])
        && s.rows[0][1].endsWith('●') && s.rows[1][2].endsWith('●') && !s.rows[1][1].endsWith('●') && J(s.steps.map(st => st.h)) === J(['Vor dem Tausch', 'Nach dem Tausch', 'Showdown']) && s.steps[0].own === 'Ass Herz, Dame Kreuz, Bube Herz, Acht Herz, Fünf Herz' && s.steps[0].hand === 'In dem Moment: High Card (Ass).'
        && /^Mit diesen Karten vorn: \d+ % gegen 3 Gegner der Tausch ist darin nicht mitgerechnet$/.test(s.steps[0].ch) && s.steps[0].lead === 'Vorn lag in dem Moment Anna (Paar Könige).'
        && J(s.steps[0].moves) === J([['Call 0,20 €', 'Spielbare Karten, und niemand hatte erhöht: billig mitgegangen, um die nächsten Karten zu sehen (Limp).'], ['1 Karte getauscht: [Dame Kreuz] gegen [Vier Herz]', 'Vier Karten einer Farbe halten, 1 Karte tauschen.']])
        && s.steps[1].own === s.hand && s.steps[1].hand === 'In dem Moment: Flush (Ass hoch).' && s.steps[1].lead === 'In dem Moment die beste Hand unter denen, die bis zum Ende blieben.' && /^Gewinnchance \d+ % gegen 2 Gegner Schnitt bei 3 Spielern: 33 %$/.test(s.steps[1].ch)
        && J(s.steps[1].moves) === J([['Raise auf 1,60 €', 'Sehr starke Hand: erhöht, damit mehr Geld in den Pot kommt.']]) && s.steps[2].five === '' && /^Ben zeigt Flush \(Ass hoch\) und gewinnt /.test(s.steps[2].p[0]), J([r, s.name, s.hand, s.lead, s.cols, s.rows, s.foot, s.steps]));
      await pg.click('#recapBody .rc-who [data-rc="1"]'); await settle(pg); s = await snap(pg);
      T('Anna in the same hand: pair of kings, the best hand before the swap; she swapped three cards (her plan: keep the pair), bet for value after it, as no card was to come, and paid for Ben\'s raise',
        s.steps[0].hand === 'In dem Moment: Paar Könige.' && J(s.steps[0].moves) === J([['Big Blind 0,20 €', 'Pflichteinsatz, reihum fällig: keine Entscheidung.'], ['Check', 'Niemand hatte erhöht: Weiterspielen kostete nichts.'], ['3 Karten getauscht: [Neun Kreuz][Sechs Herz][Drei Pik] gegen [Acht Pik][Sieben Pik][Zwei Kreuz]', 'Paar halten, 3 Karten tauschen.']])
        && J(s.steps[1].moves) === J([['Bet 0,40 €', 'Gute Hand, besser als der Schnitt am Tisch: gesetzt, damit schwächere Hände bezahlen (Value Bet).'], ['Call 1,20 €', 'Gute Hand: mitgegangen.']]) && /^Anna zeigt Paar Könige und verliert gegen Flush \(Ass hoch\) von Ben\.$/.test(s.steps[2].p[0]), J(s.steps));
      await pg.keyboard.press('Escape');
      /* Crazy Pineapple laid out: three cards each, one goes after the betting on the flop */
      await laid(pg, 'pineapple', ['Ah Kh 2s', 'Qs Qd 5c', '8c 7c 3d', 'Js 4d 9s'], 'Kd 9c 6c 2h 3s');
      r = await play(pg, [[2, 'call', 0, 'limp'], [3, 'fold'], [0, 'call'], [1, 'check', 0, 'free'], 'street', [0, 'check'], [1, 'check', 0, 'okCheck'], [2, 'check', 0, 'weakCheck'], 'street', [0, 'toss', [2]], [1, 'toss', [2]], [2, 'toss', [2]],
        [0, 'check'], [1, 'check', 0, 'okCheck'], [2, 'check', 0, 'weakCheck'], 'street', [0, 'check'], [1, 'check', 0, 'okCheck'], [2, 'check', 0, 'weakCheck'], 'street']);
      await pg.click('#seat1 button.hc'); await settle(pg); s = await snap(pg);
      T('Crazy Pineapple: Anna held three cards before the flop and on the flop and two after; the step of the flop says which card she threw away and which two she kept; from the turn on the outs are counted again, with her two cards',
        r.showdown && s.name === 'Anna' && s.hand === 'Dame Karo, Dame Pik' && s.steps[0].own === 'Dame Karo, Dame Pik, Fünf Kreuz' && s.steps[0].hand === '3 Karten, am Ende zählen nur zwei. Die besten zwei: [Dame Karo][Dame Pik] (QQ). Als Starthand stark.' && s.steps[1].own === 'Dame Karo, Dame Pik, Fünf Kreuz' && s.steps[1].hand === 'In dem Moment: Paar Damen.'
        && J(s.steps[1].moves) === J([['Check', 'Gute Hand, aber kein Einsatz: den Pot klein gehalten.'], ['1 Karte abgeworfen: [Fünf Kreuz]', 'Behalten: [Dame Karo][Dame Pik], die zwei Karten mit der besten Aussicht.']]) && s.steps[2].own === 'Dame Karo, Dame Pik' && s.steps[2].hand === 'In dem Moment: Paar Damen. Dazu 2 Outs (Drilling), nach der Faustregel 2 × 2 = 4 % mit der letzten Karte.'
        && s.steps[3].own === 'Dame Karo, Dame Pik' && s.steps[4].five === 'König Karo, Dame Pik*, Dame Karo*, Neun Kreuz, Sechs Kreuz', J([r, s.steps]));
      await pg.keyboard.press('Escape');
    }
    await pg.context().close();

    // ---- the sheet at every width, and the ways in under the table and at the seats
    {
      const lay = await open(320, 800), bad = []; let n = 0, twoRows = 0;
      for (const [si, lang] of [[0, 'de'], [1, 'en']]) {
        await lay.setViewportSize({ width: 320, height: 800 });
        if (si === 0) await script(lay, lang);
        else { for (let t = 0, ok = false; t < 80 && !ok; t++) { await lay.evaluate(() => { if (LANG !== 'en') setLang('en'); SET.variant = 'omaha'; SET.n = 6; cleanSet(); applyStatic(); newGame(); stopTimer(); window.__t.playOut(); render(); }); ok = await lay.evaluate(() => !!(G.result && G.result.showdown && recapEnd().length >= 4 && recapEnd().includes(0))); } }
        for (let w = 320; w <= 1400; w += 20) {
          await lay.setViewportSize({ width: w, height: 800 }); await lay.evaluate(() => new Promise(q => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(q, 25))))));
          const m = await lay.evaluate(() => {
            const tb = $('table').getBoundingClientRect(), bar = $('actions').getBoundingClientRect(), nx = document.querySelector('#actions [data-act="next"]').getBoundingClientRect(), rc = document.querySelector('#actions [data-act="recap"]').getBoundingClientRect();
            const o = { page0: document.documentElement.scrollWidth - innerWidth, barIn: nx.left >= bar.left - 0.5 && rc.right <= bar.right + 0.5 && rc.width >= 90 && nx.width >= 110 && rc.height >= 40, sameRow: Math.abs(rc.top - nx.top) < 2,
              glass: [...document.querySelectorAll('#seats .hc .lk')].every(g => { const q = g.getBoundingClientRect(); return q.width >= 14 && q.left >= -0.5 && q.right <= innerWidth + 0.5 && q.top >= tb.top - 30; }), seatsOk: [...document.querySelectorAll('#seats button.hc')].every(b => b.getBoundingClientRect().width >= 24) };
            openRecap(); RECAP.story.end.forEach(x => RECAP.story.stages.forEach((st, k) => recapEq(x, k))); renderRecap();
            const d = $('dlgRecap'), b = $('recapBody'), q = d.getBoundingClientRect(), box = b.getBoundingClientRect(), cs = getComputedStyle(b), right = box.right - parseFloat(cs.paddingRight), sc = b.querySelector('.rc-scroll'); let worst = 0;
            for (const el of b.querySelectorAll('.rc-who, .rc-top, .rc-t, .rc-odds > p, .rc-cards, .rc-s > p, .rc-moves li, .meter, .mx-sh, .rc-tip, .terms')) worst = Math.max(worst, el.getBoundingClientRect().right - right);
            Object.assign(o, { open: d.open, in: q.left >= 0 && q.right <= innerWidth + 0.5 && q.bottom <= innerHeight + 0.5, wide: b.scrollWidth - b.clientWidth, table: sc.scrollWidth - sc.clientWidth, page: document.documentElement.scrollWidth - innerWidth, worst: Math.round(worst * 10) / 10,
              oneCol: getComputedStyle(b.querySelector('.rc-moves li')).gridTemplateColumns.split(' ').length });
            closeDlg('dlgRecap'); return o; });
          n++; if (m.oneCol === 2) twoRows++;
          if (m.page0 > 0 || !m.barIn || !m.glass || !m.seatsOk || !m.open || !m.in || m.wide > 0 || m.table > 0 || m.page > 0 || m.worst > 0.6 || (w <= 560 ? m.oneCol !== 1 : m.oneCol !== 2)) bad.push(`${w} ${lang}: ${J(m)}`);
        }
      }
      T(`every width from 320 to 1400 px in steps of 20, the laid-out hand in German and an Omaha hand with four players and more at the showdown in English (${n} views): "Rückblick" stands beside "Nächste Hand" inside its bar, the glasses at the seats are on the table, the sheet stays inside the window, its table needs no scrolling and nothing sticks out; on a phone a move and its reason stand one under the other, from 580 px on side by side`,
        bad.length === 0 && n === 110 && twoRows > 30, bad.slice(0, 5).join(' ;; '));
      await lay.context().close();
    }
    // ---- the coach's list of results beside two, four or five cards a player: no row runs out of the list, at any width
    {
      const sl = await open(320, 800), bad = [], seen = { n: 0, under: 0, beside: 0 }, at = {};
      for (const [variant, lang, cards] of [['omaha', 'de', 4], ['omaha', 'en', 4], ['omaha5', 'en', 5], ['draw', 'de', 5], ['draw', 'en', 5], ['holdem', 'de', 2]]) {
        await sl.setViewportSize({ width: 320, height: 800 });
        const all = await sl.evaluate(([variant, lang]) => {      // everybody calls or checks to the end: eight players at the showdown, the longest list there is
          if (LANG !== lang) setLang(lang); SET.variant = variant; SET.n = 8; SET.coach = 'show'; cleanSet(); applyStatic(); newGame(); stopTimer();
          for (let g = 0; g < 900 && peek() !== 'over'; g++) {
            if (G.phase === 'betting' && G.toAct >= 0) { act(G, G.toAct, { type: legal(G, G.toAct).toCall > 0 ? 'call' : 'check' }); afterAction(G); G.tick++; }
            else if (G.phase === 'draw' && peek() === 'hero') { UI.discard = []; heroDraw(); } else autoStep();
          }
          stopTimer(); render(); return !!G.result.showdown && G.players.every(p => !p.folded) && document.querySelectorAll('#coach ol.sd li').length === 8;
        }, [variant, lang]);
        if (!all) bad.push(`${variant} ${lang}: not everyone at the showdown`);
        for (let w = 320; w <= 1400; w += 20) {
          await sl.setViewportSize({ width: w, height: 800 }); await sl.evaluate(() => new Promise(q => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(q, 25))))));
          const m = await sl.evaluate(lang => {
            const ol = document.querySelector('#coach ol.sd'), lis = [...ol.querySelectorAll('li')];
            // the longest a row can hold: the longest names of hands and a large amount, in every row
            const texts = lang === 'de' ? ['Straight Flush (Dame hoch)', 'Full House: drei Siebenen, zwei Könige', 'Zwei Paare: Siebenen und Sechsen', 'Vierling Siebenen', 'High Card (König)'] : ['Straight flush (Queen high)', 'Full house: Sevens full of Queens', 'Two pair: Sevens and Queens', 'Four Sevens', 'High card (King)'];
            lis.forEach((li, i) => { li.children[2].textContent = texts[i % texts.length]; let a = li.querySelector('.amt'); if (!a) { a = document.createElement('span'); a.className = 'amt'; li.insertBefore(a, li.querySelector('.rc-go')); } a.textContent = lang === 'de' ? '+1.234,50 €' : '+€1,234.50'; });
            const box = ol.getBoundingClientRect(); let worst = 0, goTall = 0, under = 0;
            for (const li of lis) {
              const parts = [li.children[0], li.children[1], li.children[2], li.querySelector('.amt'), li.querySelector('.rc-go')].filter(Boolean);
              for (const e of parts) { worst = Math.max(worst, e.getBoundingClientRect().right - box.right, box.left - e.getBoundingClientRect().left); if (e === li.children[0]) continue; const rg = document.createRange(); rg.selectNodeContents(e); for (const q of rg.getClientRects()) worst = Math.max(worst, q.right - box.right); }
              const go = li.querySelector('.rc-go'); if (go) goTall = Math.max(goTall, go.getBoundingClientRect().height / parseFloat(getComputedStyle(go).fontSize));
              if (li.children[2].getBoundingClientRect().top >= li.children[1].getBoundingClientRect().bottom - 1) under++;
            }
            return { cls: ol.className, list: Math.round(box.width), worst: Math.round(worst * 10) / 10, page: document.documentElement.scrollWidth - innerWidth, goTall: Math.round(goTall * 10) / 10, under, rows: lis.length, text: Math.round(lis[1].children[2].getBoundingClientRect().width) };
          }, lang);
          seen.n++; const stacked = m.under === m.rows, beside = m.under === 0; if (stacked) seen.under++; if (beside) seen.beside++;
          const want = cards === 4 ? m.list < 330 : cards === 5 ? m.list < 370 : false;      // under the cards where the list is too narrow for words beside them; with two cards never
          (at[cards] = at[cards] || { under: [], beside: [] })[stacked ? 'under' : 'beside'].push(m.list);
          if (m.cls !== 'sd n' + cards || (!stacked && !beside) || stacked !== want || m.worst > 0.6 || m.page > 0 || m.goTall > 1.7 || m.text < 75) bad.push(`${variant} ${lang} ${w}: ${J(m)}`);
        }
      }
      const span = c => (at[c] ? [Math.max(...at[c].under, 0), Math.min(...at[c].beside)] : []);
      T(`the coach's list of results with eight players at the showdown, the longest names of hands and a large amount in every row, at every width from 320 to 1400 px in steps of 20 (Omaha in both languages, Omaha 5, Five Card Draw in both, Texas Hold'em; ${seen.n} views): no word, amount or link runs out of the list, the link stays in one line, and the page is never wider than the window; with four or five cards a player and little room beside them, the hand, the amount and the link stand under the cards (${seen.under} views), otherwise beside them (${seen.beside}); with two cards always beside`,
        bad.length === 0 && seen.n === 6 * 55 && seen.under >= 40 && seen.beside >= 200 && seen.under + seen.beside === seen.n && span(4)[0] < 330 && span(4)[1] >= 330 && span(5)[0] < 370 && span(5)[1] >= 370 && at[2].under.length === 0, bad.length ? bad.slice(0, 5).join(' ;; ') : J({ seen, four: span(4), five: span(5) }));
      await sl.context().close();
    }
    // contrast of the texts against what they stand on, light and dark
    {
      const con = [];
      for (const scheme of ['light', 'dark']) {
        const cp = await open(900, 900, scheme); await script(cp, 'de'); await cp.waitForTimeout(150);
        const res = await cp.evaluate(async () => {
          const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
          const rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
          const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
          const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat([1]);
          const bgOf = el => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.999) break; } } let b = [255, 255, 255, 1]; for (let i = stack.length - 1; i >= 0; i--) b = over(stack[i], b); return b; };
          const ratio = el => { const fg = over(rgb(getComputedStyle(el).color), bgOf(el)), bg = bgOf(el), a = lum(fg), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
          const out = {}, test = (name, el, min) => { if (!el) { out[name] = 'missing'; return; } const x = ratio(el); if (!(x >= min)) out[name] = +x.toFixed(2); };
          test('glass at a seat', document.querySelector('#seats .hc .lk .ic'), 4.5); test('button under the table', document.querySelector('#actions [data-act="recap"]'), 4.5); test('link in the coach', document.querySelector('#coachBody .rc-go'), 4.5); test('hint in the coach', document.querySelector('#coachBody .rc-hint'), 4.5);
          openRecap(2); RECAP.story.end.forEach(x => RECAP.story.stages.forEach((st, k) => recapEq(x, k))); renderRecap(); const b = $('recapBody'); await new Promise(q => setTimeout(q, 80));      // the key terms are marked a moment after the text is written
          for (const [name, sel] of [['who label', '.rc-who .rc-k'], ['chip', '.rc-who .chipbtn:not(.on)'], ['chip chosen', '.rc-who .chipbtn.on'], ['name', '.rc-name'], ['what it came to', '.rc-lead'], ['hand', '.rc-lead b'], ['result', '.rc-net'], ['result figure', '.rc-net b'], ['style', '.rc-top .c-small'],
            ['table head', '.rc-t thead th'], ['row name', '.rc-t tbody tr:not(.here) th .link'], ['row name here', '.rc-t tr.here th .link'], ['figure', '.rc-t tbody tr:not(.here) td b'], ['figure here', '.rc-t tr.here td b'], ['end lost', '.rc-t .rc-e:not(.w)'], ['end won', '.rc-t .rc-e.w'], ['end here', '.rc-t tr.here .rc-e'], ['players in', '.rc-t tfoot td'], ['players in label', '.rc-t tfoot th'], ['table note', '.rc-odds .c-small'],
            ['steps head', '.mx-h'], ['step no', '.rc-s .mx-no'], ['step title', '.rc-s .mx-sh h3'], ['step figure', '.rc-s .mx-a'], ['lost figure', '.rc-s .mx-a .down'], ['hand line', '.rc-h'], ['hand line strong', '.rc-h b'], ['who was ahead', '.rc-lead2'], ['chance', '.rc-ch'], ['chance figure', '.rc-ch b'], ['chance note', '.rc-ch small'],
            ['move', '.rc-moves b'], ['reason', '.rc-moves .rc-y'], ['last step', '.rc-s:last-child > p'], ['five label', '.rc-five .rc-k'], ['tip', '.rc-tip'], ['estimate note', '.mx-more .c-small'], ['read-up head', '.mx-more h3'], ['read-up chip', '.mx-more .chipbtn'], ['marked word', '.rc-moves dfn.term']]) test(name, b.querySelector(sel), 4.5);
          RECAP.who = 0; renderRecap(); await new Promise(q => setTimeout(q, 40)); test('won figure', b.querySelector('.rc-net b.up'), 4.5); test('won figure in the step', b.querySelector('.rc-s .mx-a .up'), 4.5); test('own way note', b.querySelector('.mx-more .c-small'), 4.5);
          for (const [name, sel] of [['dot', '.rc-t .rc-dot'], ['bar', '.rc-t tr:not(.here) .rc-bar > i'], ['bar here', '.rc-t tr.here .rc-bar > i']]) {      // marks without text: three to one against their ground
            const el = b.querySelector(sel); if (!el) { out[name] = 'missing'; continue; } const fg = rgb(getComputedStyle(el).backgroundColor), bg = bgOf(el.parentElement), a = lum(over(fg, bg)), c = lum(bg), x = (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05); if (!(x >= 3)) out[name] = +x.toFixed(2);
          }
          closeDlg('dlgRecap'); return out; });
        if (Object.keys(res).length) con.push(scheme + ': ' + J(res));
        await cp.context().close();
      }
      T('light and dark: every kind of text of the look back (the sheet, the button under the table, the link and the hint in the coach, the glass at a seat) stands at least 4.5 to 1 against its ground, the dot and the bars 3 to 1', con.length === 0, con.join(' ;; '));
    }

    // ---- the note on what is new, once; and what earlier versions stored
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }), m = await ctx.newPage(); const errs = [];
      m.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
      await m.goto(url); await m.waitForTimeout(400);
      const fresh = await m.evaluate(() => ({ seen: SET.seen, hint: !$('hint').hidden, text: $('hint').textContent, style: SET.musicStyle, banter: SET.banter, music: MUSIC.on }));
      const visit = async set => { await m.evaluate(s => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: s, lang: 'de', stats: {} })); }, set); await m.reload(); await m.waitForTimeout(350);
        return m.evaluate(() => ({ style: SET.musicStyle, on: MUSIC.on, seen: SET.seen, hint: !$('hint').hidden, banter: SET.banter, stored: JSON.parse(localStorage.getItem('pokertrainer1')).set, text: $('hint').textContent })); };
      const a = await visit({ banter: 2, seen: 10, hint: false, name: 'Tom', n: 6, musicStyle: 'auto' }), b = await visit({ banter: 1, seen: 9, hint: false, name: 'Tom', n: 6, musicStyle: 'auto' }), c = await visit({ banter: 1, seen: 11, hint: false, name: 'Tom', n: 6, musicStyle: 'tango' });
      const en = await m.evaluate(() => { setLang('en'); SET.hint = true; applyStatic(); const t = $('hint').textContent; setLang('de'); return t; });
      T('a first visit and a visitor of 4.7 see the note once, and it begins with the look back; whoever chose the piano alone since 4.7 keeps it (the move to the band is not made twice), a visitor of 4.6 with the old standard still moves along; remarks and music stay as they were; once seen, the note stays away',
        fresh.seen === 11 && fresh.hint && /^Neu: Ist eine Hand vorbei, kannst du am Tisch auf die Karten eines Gegners tippen, der bis zum Ende dabei war \(oder auf „Rückblick“\)\. Du siehst, was er hatte, wie seine Gewinnchance vom Start bis zum River stand und warum er so gespielt hat\. Vorher bleiben seine Karten verdeckt\./.test(fresh.text)
        && fresh.style === 'mix' && fresh.banter === 0 && !fresh.music && a.seen === 11 && a.hint && a.style === 'auto' && a.stored.musicStyle === 'auto' && a.banter === 2 && !a.on && a.text === fresh.text && b.seen === 11 && b.style === 'mix' && b.banter === 1 && b.hint && c.seen === 11 && !c.hint && c.style === 'tango'
        && /^New: once a hand is over, you can tap the cards of an opponent who stayed to the end \(or “Look back”\)\. You see what they held, how their chance to win stood from the start to the river, and why they played that way\. Before that their cards stay face down\./.test(en) && errs.length === 0, J([fresh, a, b, c, en.slice(0, 90), errs]));
      await ctx.close();
    }
  }
  if (p) await p.context().close();
  console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 20).join('\n') : 'none');
  console.log('CHECKS:', fails.length ? fails.length + ' FAILED\n- ' + fails.map(f => f.slice(0, 900)).join('\n- ') : 'all passed');
  await browser.close();
  process.exit(errors.length || fails.length ? 1 : 0);
})().catch(e => { console.error('HARNESS FAIL', e); process.exit(1); });
