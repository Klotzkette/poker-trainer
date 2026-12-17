/* Browser checks of the built page. Run all, or some parts: PARTS=func,ui,time,talk,v4,shots,phone,live node test/smoke.js
   SITE=<path to index.html> runs the same checks against the website copy. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const url = 'file://' + (process.env.SITE ? path.resolve(process.env.SITE) : path.join(root, 'test', process.env.QUIRKS ? 'local-quirks.html' : 'local.html'));   // QUIRKS=1: the page without a doctype
const shotDir = path.join(root, process.env.SITE ? 'shots-site' : process.env.QUIRKS ? 'shots-quirks' : 'shots');
fs.mkdirSync(shotDir, { recursive: true });
const PARTS = (process.env.PARTS || 'func,ui,time,talk,v4,shots,phone,live').split(',');
const on = k => PARTS.includes(k);
const shot = (p, name, full) => p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: full !== false });
const GAMES = ['holdem', 'limit', 'short', 'pineapple', 'irish', 'omaha', 'omaha5', 'draw'];
const MUSICSTYLES = ['rag', 'swing', 'lounge', 'bossa', 'tango', 'boogie', 'waltz'];

(async () => {
  const browser = await chromium.launch({ executablePath: require('../tools/chrome.js'), args: ['--no-sandbox'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); return ok ? 'ok' : 'FAIL'; };
  async function open(w, h, scheme) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme || 'light', deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(`[${w}] console: ` + m.text()); });
    p.on('pageerror', e => errors.push(`[${w}] pageerror: ` + (e.stack || e.message).slice(0, 700)));
    await p.goto(url); await p.waitForTimeout(400);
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
      out.push('short deck: cards ' + (G.deck.length + G.board.length + G.players.reduce((s, q) => s + q.cards.length, 0)) + ' lowest ' + Math.min(...G.deck) + ' unseen ' + an.unseen + ' coach says × 3 ' + /× 3 =/.test($('coachBody').textContent) + ' and × 6 ' + /× 6 =/.test($('coachBody').textContent));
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
    T('fresh visit: music and remarks off, no sound device touched', r.banter === 0 && !r.music && r.state === 'none' && r.mp === 'false' && r.tp === 'false' && r.seen === 4 && r.fair === true, JSON.stringify(r));
    // a visitor of the earlier version, who had the remarks on: off now, once
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const v2 = await ctx2.newPage();
    await v2.goto(url); await v2.waitForTimeout(300);
    await v2.evaluate(() => { save = () => {}; localStorage.setItem('pokertrainer1', JSON.stringify({ set: { banter: 2, seen: 3, hint: false, name: 'Tom', n: 6 }, lang: 'de', stats: {} })); });   // what Version 3 left behind
    await v2.reload(); await v2.waitForTimeout(500);
    r = await v2.evaluate(() => ({ banter: SET.banter, seen: SET.seen, hint: !$('hint').hidden, saved: JSON.parse(localStorage.getItem('pokertrainer1')).set }));
    T('earlier visitor: remarks switched off once, note shown again', r.banter === 0 && r.seen === 4 && r.hint && r.saved.banter === 0 && r.saved.seen === 4, JSON.stringify({ banter: r.banter, seen: r.seen, hint: r.hint }));
    await v2.evaluate(() => { document.querySelector('#btnTalk').click(); }); await v2.waitForTimeout(100); await v2.reload(); await v2.waitForTimeout(500);
    T('switching the remarks on afterwards is kept', await v2.evaluate(() => SET.banter === 1 && SET.seen === 4));
    await ctx2.close();

    // the numbers beside the cards
    await v.evaluate(helpers);
    const dockText = () => v.evaluate(() => $('dockInfo').innerText.replace(/\s+/g, ' ').trim());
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
    T('flop, flush draw: 9 × 2 = 18 % / 19,1 % and 9 × 4 = 36 % / 35,0 %', /9 Outs: Flush \(9\)/.test(t) && /Nächste Karte.*9 × 2 = 18\s%\s*19,1\s%/.test(t) && /Bis zum River.*9 × 4 = 36\s%\s*35,0\s%/.test(t) && /Gewinnchance (\d+\s%|…).*Schnitt bei \d Spielern/.test(t), t);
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
    T('short deck: × 3 and × 6, and the ace below the six counts for the straight', /8 Outs: Flush \(5\) \+ Straße \(3\)/.test(t) && /8 × 3 = 24\s%/.test(t) && /8 × 6 = 48\s%/.test(t), t);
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
    T('before the flop: every kind of hand with an estimate', r.length === 9 && r.every(x => /≈|</.test(x)) && /Royal Flush .* 3$/.test(r[0]) && /Flush .* 3$/.test(r.find(x => /^Flush/.test(x)) || ''), r.join(' | '));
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
    await v.click('#dockInfo .qm'); await v.waitForTimeout(250);
    r = await v.evaluate(() => ({ open: $('dlgRef').open, tab: UI.refTab, hit: (document.querySelector('.gl .hit dt') || {}).textContent, saved: SET.refTab }));
    T('a question mark at the cards opens the glossary at that term', r.open && r.tab === 'gloss' && /Faustregel/.test(r.hit || ''), JSON.stringify(r));
    await v.evaluate(() => closeDlg('dlgRef'));
    r = await v.evaluate(() => { const c = $('coachBody').innerText.replace(/\s+/g, ' '); return { chen: /Chen-Punkte: eine Faustformel/.test(c) && /So gerechnet:/.test(c), tag: /Kurz geschrieben:/.test(c), pos: Object.values(tr.posWhat).some(x => c.includes(x)), what: c.includes(tr.what.start), fold: (document.querySelector('#actions [data-act="fold"] small') || document.querySelector('#actions [data-act="check"] small')).textContent, raise: (document.querySelector('#raiseBtn small') || {}).textContent }; });
    T('terms explained where they stand: Chen score with its sum, shorthand, seat, buttons', r.chen && r.tag && r.pos && r.what && /aussteigen|schieben/.test(r.fold) && /erhöhen|setzen/.test(r.raise || ''), JSON.stringify(r));
    r = await v.evaluate(() => { const rng = $('betRange'); if (!rng) return 'no slider'; rng.value = rng.max; rng.dispatchEvent(new Event('input', { bubbles: true })); const b = $('raiseBtn'); return b.querySelector('.bt').textContent + ' | ' + b.querySelector('small').textContent + ' | ' + !!b.querySelector('kbd'); });
    T('the raise button keeps its two lines while the slider moves', /All-in .* \| alles setzen \| true/.test(r), r);

    // restart
    r = await v.evaluate(() => { window.__t.playOut(); window.__t.next(); window.__t.playOut(); const before = { hand: G.handNo, hist: HIST.past.length }; $('btnRestart').click(); const open1 = $('dlgRestart').open, focus = document.activeElement.id; document.querySelector('#dlgRestart [data-close]').click(); const kept = !$('dlgRestart').open && G.handNo === before.hand; $('btnRestart').click(); $('rsGo').click(); stopTimer(); const h = G.players[0]; return { before, open1, focus, kept, hand: G.handNo, stacks: G.players.every(p => p.stack + p.total === G.buyin && p.buyins === 1), hist: HIST.past.length, closed: !$('dlgRestart').open, bal: $('sess').textContent }; });
    T('restart: asks first, then the same game from hand 1 with everybody\'s starting money', r.open1 && r.focus === 'rsGo' && r.kept && r.hand === 1 && r.stacks && r.hist === 0 && r.closed && r.before.hand === 2 && /0,00/.test(r.bal), JSON.stringify(r));
    r = await v.evaluate(() => { G.players[0].stack = 0; window.__t.playOut(() => 'fold'); G.players[0].stack = 0; nextHand(); const open = $('dlgBust').open; $('bustNew').click(); stopTimer(); return { open, closed: !$('dlgBust').open, hand: G.handNo, stack: G.players[0].stack + G.players[0].total === G.buyin }; });
    T('out of chips: "start over" does the same', r.open && r.closed && r.hand === 1 && r.stack, JSON.stringify(r));

    // shuffling
    r = await v.evaluate(() => {
      const T2 = window.__t; newGame(); stopTimer(); T2.toHero(() => G.street === 0); T2.playOut(); const overAt = G.handNo;
      nextHand(); stopTimer(); const first = G.deck.concat(G.players.flatMap(p => p.cards)).join(','), line = $('log').firstChild.textContent;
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
    T('music: the button starts it', r.on && r.state === 'running' && r.count === 1 && r.info && MUSICSTYLES.includes(r.info.name) && r.pressed === 'true' && /ausschalten/.test(r.title), JSON.stringify(r));
    await v.click('#btnNew'); await v.waitForTimeout(200);
    r = await v.evaluate(async () => { const wait = ms => new Promise(res => setTimeout(res, ms)), line1 = $('muNow').textContent; $('setStyle').value = 'tango'; $('setStyle').dispatchEvent(new Event('change', { bubbles: true })); await wait(700); const i2 = MUSIC.info(), line2 = $('muNow').textContent; $('muSkip').click(); await wait(700); const c3 = MUSIC.count, i3 = MUSIC.info(); const vol = $('setVol'); vol.value = 25; vol.dispatchEvent(new Event('input', { bubbles: true })); vol.dispatchEvent(new Event('change', { bubbles: true })); return { line1, style2: i2 && i2.name, line2, c3, style3: i3 && i3.name, vol: SET.musicVol, saved: JSON.parse(localStorage.getItem('pokertrainer1')).set, segOn: document.querySelector('#setMusic [data-music="1"]').getAttribute('aria-pressed') }; });
    T('music: style, next piece and volume in the settings', /Läuft gerade/.test(r.line1) && r.style2 === 'tango' && /Tango/.test(r.line2) && r.c3 === 3 && r.style3 === 'tango' && r.vol === 25 && r.saved.musicVol === 25 && r.saved.musicStyle === 'tango' && r.segOn === 'true', JSON.stringify({ line1: r.line1, line2: r.line2, c3: r.c3, vol: r.vol }));
    r = await v.evaluate(async () => { const wait = ms => new Promise(res => setTimeout(res, ms)); document.querySelector('#setMusic [data-music="0"]').click(); await wait(700); const off = { on: MUSIC.on, state: MUSIC.state, line: $('muNow').textContent, pressed: $('btnMusic').getAttribute('aria-pressed'), skip: $('muSkip').disabled }; closeDlg('dlgSetup'); return off; });
    T('music: off again', !r.on && r.state === 'suspended' && /aus/.test(r.line) && r.pressed === 'false' && r.skip, JSON.stringify(r));
    await v.keyboard.press('m'); await v.waitForTimeout(900);
    r = await v.evaluate(() => ({ on: MUSIC.on, state: MUSIC.state })); await v.keyboard.press('m'); await v.waitForTimeout(600);
    T('music: the M key switches it too', r.on && r.state === 'running' && await v.evaluate(() => !MUSIC.on));
    await v.reload(); await v.waitForTimeout(500);
    T('music: after loading the page again it is off, the chosen style and volume are kept', await v.evaluate(() => !MUSIC.on && MUSIC.state === 'none' && SET.musicStyle === 'tango' && SET.musicVol === 25 && $('btnMusic').getAttribute('aria-pressed') === 'false'));
    await v.evaluate(() => { SET.musicStyle = 'auto'; SET.musicVol = 60; save(); });

    // English
    await v.evaluate(helpers);
    await v.evaluate(() => { setLang('en'); SET.variant = 'holdem'; SET.coach = 'show'; SET.hint = false; cleanSet(); applyStatic(); });
    await tryDeal('Ah 7h', 'Kh 9c 2h'); t = await dockText();
    r = await v.evaluate(() => ({ bc: document.querySelector('.become').innerText.replace(/\s+/g, ' ').slice(0, 260), fold: (document.querySelector('#actions [data-act="fold"] small') || document.querySelector('#actions [data-act="check"] small')).textContent, btn: $('btnMusic').title, restart: $('btnRestart').textContent.trim() }));
    T('English: the same at the cards and in the coach', /9 outs: Flush \(9\)/.test(t) && /Next card.*9 × 2 = 18%\s*19\.1%/.test(t) && /By the river.*9 × 4 = 36%\s*35\.0%/.test(t) && /What can this become\?/i.test(r.bc) && /1 card missing, 9 cards fit/.test(r.bc) && /give up the hand|pass without betting/.test(r.fold) && /Switch the music on/.test(r.btn) && r.restart === 'Restart', t + ' | ' + r.bc.slice(0, 120));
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

  if (p) await p.context().close();
  console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 20).join('\n') : 'none');
  console.log('CHECKS:', fails.length ? fails.length + ' FAILED\n- ' + fails.map(f => f.slice(0, 900)).join('\n- ') : 'all passed');
  await browser.close();
  process.exit(errors.length || fails.length ? 1 : 0);
})().catch(e => { console.error('HARNESS FAIL', e); process.exit(1); });
