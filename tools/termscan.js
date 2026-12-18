/* Review: where do the key terms hit in all the texts of the page, and which uses of ambiguous words are left alone?
   node tools/termscan.js <de|en> [word,word]   (banter lines are left out: remarks are never marked) */
const S = require('../test/scene.js');
(async () => {
  const lang = process.argv[2] || 'en', only = (process.argv[3] || '').split(',').filter(Boolean);
  const b = await S.launch(), p = await S.openPage(b, 1200, 800);
  const res = await p.evaluate(({ lang, only }) => {
    stopTimer(); setLang(lang);
    const texts = [], seen = new Set();
    const walk = (o, path) => {
      if (path === 'banter' || path === 'terms' || path === 'botTalk') return;
      if (typeof o === 'string') { if (!seen.has(o)) { seen.add(o); texts.push([path, o]); } }
      else if (typeof o === 'function') { try { const s = o('X1', 'X2', 3, 4, 5, 6); if (typeof s === 'string') walk(s, path + '()'); } catch (e) { /* needs other arguments */ } try { const s = o(2, 3, 4, 5, 6, 7); if (typeof s === 'string') walk(s, path + '(n)'); } catch (e) { /* same */ } }
      else if (Array.isArray(o)) o.forEach((x, i) => walk(x, path + '[' + i + ']'));
      else if (o && typeof o === 'object') for (const k in o) walk(o[k], path ? path + '.' + k : k);
    };
    walk(tr, '');
    const hits = {}, miss = {};
    const amb = lang === 'en' ? ['turn', 'set', 'button', 'call', 'calls', 'check', 'draw', 'pair', 'straight', 'flush', 'pot', 'position', 'board', 'stack', 'blind', 'bet', 'out', 'limit', 'split', 'suit', 'nuts', 'limp', 'bluff', 'discard', 'trips']
      : ['paar', 'set', 'pot', 'position', 'draw', 'check', 'call', 'stack', 'limp', 'nuts', 'blind', 'bet', 'out', 'fold', 'raise', 'straight', 'flush', 'bluff', 'limit', 'split'];
    for (const [path, t] of texts) {
      const plain = t.replace(/<[^>]+>/g, ' '), hs = termHits(plain), cover = new Array(plain.length).fill(0);
      for (const h of hs) { const w = plain.slice(h.start, h.end); (hits[w.toLowerCase()] = hits[w.toLowerCase()] || []).push('[' + h.ref + '] ' + plain.slice(Math.max(0, h.start - 28), h.start) + '«' + w + '»' + plain.slice(h.end, h.end + 22)); for (let i = h.start; i < h.end; i++) cover[i] = 1; }
      for (const a of amb) { const rx = new RegExp('(^|[^\\p{L}\\p{N}])(' + a + ')(?![\\p{L}\\p{N}])', 'giu'); let m; while ((m = rx.exec(plain))) { const st = m.index + m[1].length; if (!cover[st]) (miss[a] = miss[a] || []).push(plain.slice(Math.max(0, st - 30), st) + '«' + m[2] + '»' + plain.slice(st + a.length, st + a.length + 24)); } }
    }
    const pick = o => Object.fromEntries(Object.entries(o).filter(([k]) => !only.length || only.includes(k)));
    return { n: texts.length, hits: pick(hits), miss: pick(miss) };
  }, { lang, only });
  console.log('texts:', res.n);
  const show = process.env.SHOW || 'both';
  if (show !== 'miss') for (const [w, list] of Object.entries(res.hits).sort()) { console.log(`\n== ${w} (${list.length})`); for (const c of [...new Set(list)].slice(0, +(process.env.MAX || 6))) console.log('   ' + c.replace(/\s+/g, ' ')); }
  if (show !== 'hits') { console.log('\n######## left alone ########'); for (const [w, list] of Object.entries(res.miss).sort()) { console.log(`\n-- ${w} (${list.length})`); for (const c of [...new Set(list)].slice(0, +(process.env.MAX || 8))) console.log('   ' + c.replace(/\s+/g, ' ')); } }
  console.log(p.errors);
  await b.close();
})();
