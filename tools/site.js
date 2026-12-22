/* Builds the website copy: a folder with index.html and everything it needs, and a ZIP of that folder.
   Same page, same game logic as the single file for claude.ai; only the fonts come from the folder instead of Google,
   and the "ask the coach" box (which needs claude.ai) is left out.
   In the folder lies the same page once more as ONE file with everything built in (poker-trainer-single-file.html):
   for phones and readers that can open a single file only, and for passing on. */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '..'), src = path.join(root, 'src'), out = path.join(root, 'site', 'poker-trainer'), V = '4.8.0';
const read = f => fs.readFileSync(path.join(src, f), 'utf8');
const write = (f, s) => { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const copy = (from, f) => { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.copyFileSync(from, p); };

fs.rmSync(path.join(root, 'site'), { recursive: true, force: true });

/* ---- styles ---- */
const head = read('head.html'), css = /<style>\n?([\s\S]*?)<\/style>/.exec(head)[1];
write('css/style.css', `/* Poker Trainer: all styles. The colours are the variables at the top (light first, then dark). */
:root { color-scheme: light; padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px); }
body { margin: 0; }
img { max-width: 100%; }
${css}`);

/* ---- fonts: in the folder, so that the page asks no other server for anything ---- */
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const ft = path.join(root, 'vendor', 'fonts');
const FONTS = [
  ['Bodoni Moda', 'normal', '400 900', '', 'bodoni-moda-latin.woff2', 'bodoni-moda-latin.woff2', LATIN],
  ['Bodoni Moda', 'normal', '400 900', '', 'bodoni-moda-latin-ext.woff2', 'bodoni-moda-latin-ext.woff2', LATIN_EXT],
  ['Instrument Sans', 'normal', '400 700', '75% 100%', 'instrument-sans-latin.woff2', 'instrument-sans-latin.woff2', LATIN],
  ['Instrument Sans', 'normal', '400 700', '75% 100%', 'instrument-sans-latin-ext.woff2', 'instrument-sans-latin-ext.woff2', LATIN_EXT],
  ['Instrument Sans', 'italic', '400 700', '75% 100%', 'instrument-sans-latin-italic.woff2', 'instrument-sans-latin-italic.woff2', LATIN]
];
let fcss = '/* The two typefaces of the page, served from the fonts folder. Both are under the SIL Open Font License 1.1 (see fonts/). */\n';
for (const [fam, style, wght, wdth, from, name, range] of FONTS) {
  copy(path.join(ft, from), 'fonts/' + name);
  fcss += `@font-face { font-family: "${fam}"; font-style: ${style}; font-weight: ${wght}; ${wdth ? `font-stretch: ${wdth}; ` : ''}font-display: swap; src: url("../fonts/${name}") format("woff2"); unicode-range: ${range}; }\n`;
}
write('css/fonts.css', fcss);
copy(path.join(ft, 'OFL-Bodoni-Moda.txt'), 'fonts/OFL-Bodoni-Moda.txt');
copy(path.join(ft, 'OFL-Instrument-Sans.txt'), 'fonts/OFL-Instrument-Sans.txt');

/* ---- scripts ---- */
const JS = [['i18n.js', 'texts.js', 'every text on the page, German and English'], ['data.js', 'data.js', 'exact counts and odds'],
  ['engine.js', 'engine.js', 'cards, rules, odds and the computer players'], ['music.js', 'music.js', 'background music: tunes written on the spot, played by a saloon piano or a small band'],
  ['ui.js', 'app.js', 'the page: table, coach, dialogs']];
for (const [from, to] of JS) write('js/' + to, "'use strict';\n" + read(from));
write('js/look.js', read('look.js'));      // runs in the head, before anything is drawn: the look chosen on an earlier visit

/* ---- pictures ---- */
const SPADE = 'M12 2.2C16.6 6.6 21.6 10 21.6 14.4c0 2.7-2 4.6-4.5 4.6-1.6 0-3-.7-4-1.9.2 2 .8 3.4 2 4.5H8.9c1.2-1.1 1.8-2.5 2-4.5-1 1.2-2.4 1.9-4 1.9-2.5 0-4.5-1.9-4.5-4.6C2.4 10 7.4 6.6 12 2.2z';
const coin = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#coin)" stroke="#8d6a17" stroke-width="${(r / 15).toFixed(2)}"/><circle cx="${cx}" cy="${cy}" r="${(r * 0.82).toFixed(2)}" fill="none" stroke="#3b2b07" stroke-opacity=".3" stroke-width="${(r / 20).toFixed(2)}"/>`
  + `<path fill="#3b2b07" transform="translate(${(cx - r * 0.52).toFixed(2)} ${(cy - r * 0.55).toFixed(2)}) scale(${(r * 1.04 / 24).toFixed(4)})" d="${SPADE}"/>`;
const DEFS = '<defs><radialGradient id="coin" cx="34%" cy="26%" r="80%"><stop offset="0" stop-color="#f3dd96"/><stop offset=".55" stop-color="#cfa74e"/><stop offset="1" stop-color="#8d6a17"/></radialGradient>'
  + '<radialGradient id="felt" cx="50%" cy="30%" r="85%"><stop offset="0" stop-color="#3f9d74"/><stop offset=".5" stop-color="#2c7e5a"/><stop offset="1" stop-color="#0d3627"/></radialGradient></defs>';
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${DEFS}${coin(32, 32, 30)}</svg>\n`;
const appIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${DEFS}<rect width="512" height="512" fill="url(#felt)"/>${coin(256, 256, 168)}</svg>\n`;
write('img/favicon.svg', favicon);
write('img/icon.svg', appIcon);
write('site.webmanifest', JSON.stringify({ name: 'Poker Trainer', short_name: 'Poker Trainer', start_url: './index.html', display: 'standalone', background_color: '#0b120f', theme_color: '#175039',
  icons: [{ src: 'img/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'img/icon-512.png', sizes: '512x512', type: 'image/png' }] }, null, 2) + '\n');

/* ---- the page ---- */
const body = read('body.html').replace('<claude-header class="top">', '<header class="top">').replace('</claude-header>', '</header>');
if (/claude-header/.test(body)) throw new Error('header not replaced');
const DESC = "Poker lernen am simulierten Kartentisch: Texas Hold'em, Omaha und sechs weitere Varianten gegen Computergegner, mit einem Coach für Outs, Faustregel und exakte Wahrscheinlichkeiten, dazu Regeln, Aufgaben und Glossar. Deutsch und Englisch.";
write('index.html', `<!doctype html>
<html lang="de" data-site>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Poker Trainer</title>
<meta name="description" content="${DESC}">
<meta name="theme-color" content="#175039">
<meta property="og:type" content="website">
<meta property="og:title" content="Poker Trainer">
<meta property="og:description" content="${DESC}">
<meta property="og:image" content="img/social.jpg">
<link rel="icon" href="img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="img/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="img/apple-touch-icon.png">
<link rel="manifest" href="site.webmanifest">
<link rel="stylesheet" href="css/fonts.css?v=${V}">
<link rel="stylesheet" href="css/style.css?v=${V}">
<script src="js/look.js?v=${V}"></script>
</head>
<body>
<noscript><p style="margin:2rem;font:16px/1.5 system-ui,sans-serif">Der Poker Trainer braucht JavaScript. Bitte im Browser einschalten. · The Poker Trainer needs JavaScript. Please switch it on in your browser.</p></noscript>
${body}
${JS.map(j => `<script src="js/${j[1]}?v=${V}"></script>`).join('\n')}
</body>
</html>
`);

/* ---- the same page as one file: styles, typefaces and scripts are built in, it needs nothing beside it ---- */
const SINGLE = 'poker-trainer-single-file.html';
{
  const b64 = f => fs.readFileSync(f).toString('base64');
  let fonts1 = '';
  for (const [fam, style, wght, wdth, from, , range] of FONTS) fonts1 += `@font-face { font-family: "${fam}"; font-style: ${style}; font-weight: ${wght}; ${wdth ? `font-stretch: ${wdth}; ` : ''}font-display: swap; src: url(data:font/woff2;base64,${b64(path.join(ft, from))}) format("woff2"); unicode-range: ${range}; }\n`;
  const style1 = fs.readFileSync(path.join(out, 'css/style.css'), 'utf8'), scripts1 = JS.map(j => "'use strict';\n" + read(j[0]));
  for (const [what, text, end] of [['styles', fonts1 + style1, /<\/style/i], ...scripts1.map(t => ['a script', t, /<\/script/i]), ['the early script', read('look.js'), /<\/script/i]]) if (end.test(text)) throw new Error(what + ' cannot be built into a page: closing tag inside');
  const licences = ['OFL-Bodoni-Moda.txt', 'OFL-Instrument-Sans.txt'].map(f => fs.readFileSync(path.join(ft, f), 'utf8').trim());
  if (licences.some(t => /<\/script/i.test(t))) throw new Error('licence text cannot be built in');
  write(SINGLE, `<!doctype html>
<html lang="de" data-site>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Poker Trainer</title>
<meta name="description" content="${DESC}">
<meta name="theme-color" content="#175039">
<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(favicon).toString('base64')}">
<!-- Poker Trainer ${V}: the whole page in this one file. Styles, typefaces and scripts are built in; it needs no other file and no network.
     The same page as a folder of separate files is index.html. The typefaces Bodoni Moda and Instrument Sans are under the
     SIL Open Font License 1.1; their copyright notices and the licence stand at the end of this file. -->
<style>
${fonts1}</style>
<style>
${style1}</style>
<script>
${read('look.js')}</script>
</head>
<body>
<noscript><p style="margin:2rem;font:16px/1.5 system-ui,sans-serif">Der Poker Trainer braucht JavaScript. Bitte im Browser einschalten. · The Poker Trainer needs JavaScript. Please switch it on in your browser.</p></noscript>
${body}
${scripts1.map(t => `<script>\n${t}</script>`).join('\n')}
<script type="text/plain" id="font-licences">
The typefaces built into this file, each with its copyright notice and licence:

${licences.join('\n\n==========\n\n')}
</script>
</body>
</html>
`);
}

/* ---- notes for whoever puts it online ---- */
const today = new Date().toISOString().slice(0, 10);
write('LIESMICH.txt', `POKER TRAINER – Website-Ordner (Stand ${today})

STARTEN
  index.html doppelt anklicken. Die Seite läuft sofort im Browser, auch ohne Internet,
  am Computer wie auf dem Telefon (sie passt sich jeder Bildschirmbreite an).

  Kann ein Gerät oder ein HTML-Leseprogramm nur eine einzelne Datei öffnen (auf Telefonen
  ist das oft so): ${SINGLE} nehmen. Diese eine Datei enthält alles, auch
  das Aussehen, die Schriften und das Programm; sie braucht den Rest des Ordners nicht und
  lässt sich allein kopieren oder weitergeben. JavaScript muss erlaubt sein.

INS NETZ STELLEN
  Den ganzen Ordner "poker-trainer" auf den Webspace laden, so wie er ist.
  Startseite ist index.html. Es gibt keinen Server-Teil und keine Datenbank:
  Jeder Webspace, der Dateien ausliefert, genügt. Der Ordner darf umbenannt und
  in ein Unterverzeichnis gelegt werden; alle Verweise sind relativ.

WAS IM ORDNER LIEGT
  index.html          die Seite
  ${SINGLE}
                      dieselbe Seite in einer einzigen Datei, alles eingebaut
  css/style.css       Aussehen; die Farben stehen ganz oben als Variablen (hell, dann dunkel)
  css/fonts.css       bindet die zwei Schriften aus dem Ordner fonts ein
  js/texts.js         alle Texte, deutsch und englisch (hier lassen sich Formulierungen ändern)
  js/data.js          die exakt ausgezählten Häufigkeiten und Wahrscheinlichkeiten
  js/engine.js        Karten, Mischen, Regeln der acht Spiele, Wahrscheinlichkeiten, Computergegner
  js/music.js         Hintergrundmusik: schreibt jedes Stück neu; es spielt ein Saloon-Klavier oder eine kleine Band
  js/app.js           die Oberfläche: Tisch, Coach, Dialoge, Zurück und Vor
  js/look.js          hell oder dunkel: stellt die gewählte Darstellung ein, bevor die Seite gezeichnet wird
  fonts/              die Schriften Bodoni Moda und Instrument Sans mit ihren Lizenztexten
  img/                Symbol der Seite (favicon.svg, PNG-Größen) und Vorschaubild (social.jpg)
  site.webmanifest    Name und Symbole, falls jemand die Seite auf den Startbildschirm legt

GUT ZU WISSEN
  - Die Gegner sind Computerspieler mit festen Regeln und drei Spielstärken
    (Einstellungen: Leicht, Mittel, Schwer; voreingestellt ist Mittel). Es ist keine KI
    beteiligt, alles läuft im Browser des Besuchers. Die Version auf claude.ai spielt genauso.
  - Nur die Fragebox "Frag den Coach" fehlt hier: Sie braucht claude.ai.
  - Gemischt wird vor jeder Hand neu, mit den sicheren Zufallszahlen des Browsers
    (crypto.getRandomValues). Jede Reihenfolge der Karten ist gleich wahrscheinlich.
  - Ein neues Spiel beginnt mit einer kurzen Startkarte, und zu Beginn jeder Hand werden die
    Karten sichtbar ausgeteilt. Ein Klick oder eine Taste beendet beides; unter "Einstellungen"
    lässt es sich abschalten. Wer im System "weniger Bewegung" gewählt hat, sieht keine fliegenden Karten.
  - Wichtige Begriffe sind rot unterstrichen; ein Klick zeigt eine kurze Erklärung. Die Wörter und
    ihre Formen stehen in js/texts.js unter "terms", die Erklärungen im Glossar darunter.
  - Ein Klick auf die eigenen Karten öffnet "Was ist möglich?": ein bunter Strauß, in dem jede
    Hand, die daraus noch werden kann, ihre eigene Farbe hat und als Fächer von Karten gezeichnet
    ist (was schon liegt, was noch fehlt, welche Karten genau passen), mit ihrer Chance. Darunter
    das ganze Kartenspiel als Bild mit den Karten, die helfen, in denselben Farben. Jede Chance
    steht als Prozentzahl und in Worten da ("1 von 5"). Die zehn Farben stehen in css/style.css
    ganz oben als --k0 (High Card) bis --k9 (Royal Flush), hell und dunkel.
  - Neben jeder Chance steht, wie man sie am Tisch im Kopf überschlägt: Karten zählen, die passen,
    mal 2 für jede Karte, die noch kommt, und exakt als Dreisatz (passende Karten geteilt durch die
    Karten, die man nicht sieht). Unter jeder Hand des Straußes steht diese Rechnung mit ihren
    Zahlen und der exakten Zahl daneben. Die Regeln jedes Spiels enden mit dem Spickzettel
    "Rechnen im Kopf".
  - Ein Tipp auf die Zahlen neben den eigenen Karten (auf ihre Überschriften, die Zeilen oder
    auf "Warum?") öffnet das Blatt "So rechnest du das": dieselbe Rechnung mit den Karten
    dieser Hand, Faktor unter Faktor (Outs mal 2 % je Out und Karte mal Karten, die noch kommen),
    und darunter Schritt für Schritt: die Outs als Karten, was eine davon wert ist, wie viele
    Karten noch kommen, die Faustregel und die exakte Zahl mit ihrer Gegenprobe.
  - Rückblick: Ist eine Hand vorbei, öffnet ein Tipp auf die Karten eines Gegners, der bis zum
    Ende dabei war (oder der Knopf "Rückblick"), ein Blatt: was er hatte, wie seine Gewinnchance
    vom Start über Flop, Turn und River stand, was er in jeder Runde getan hat und warum. Vorher
    bleiben die Karten der Gegner verdeckt.
  - Musik und die Sprüche der Gegner sind aus, bis der Besucher sie einschaltet. Die Musik ist
    keine Aufnahme: Sie entsteht im Browser (Web Audio), es liegen keine Tondateien im Ordner.
    Im Standard spielt eine kleine Band alles gemischt; unter "Einstellungen" lässt sich
    "Saloon-Klavier allein", "Nur Western" oder ein einzelner Stil wählen. Nach dem Einschalten
    kommt zuerst immer ein Boogie-Woogie (außer bei einem einzelnen Stil und bei "Nur Western").
  - Hell und dunkel: Die Seite richtet sich nach dem Gerät des Besuchers. Der Knopf mit dem Mond
    oben (Taste D) und "Darstellung" in den Einstellungen wählen fest hell oder dunkel; das merkt
    sich der Browser. Die Farben beider Darstellungen stehen in css/style.css ganz oben.
  - Die Seite lädt nichts von fremden Servern (auch die Schriften liegen im Ordner), setzt keine
    Cookies und zählt keine Besuche. Sprache, Einstellungen und der Trainingszähler werden nur im
    Browser des Besuchers gespeichert (localStorage, Eintrag "pokertrainer1").
  - Gespielt wird um Spielgeld. Es gibt keine echten Einsätze und keine Auszahlung.
  - Für das Vorschaubild beim Teilen von Links erwarten manche Dienste eine vollständige Adresse.
    Dann in index.html bei og:image die Adresse der eigenen Seite voranstellen.

SCHRIFTEN
  Bodoni Moda und Instrument Sans stehen unter der SIL Open Font License 1.1.
  Die Lizenztexte liegen in fonts/ und müssen bei den Schriftdateien bleiben.
`);
write('README.txt', `POKER TRAINER – website folder (as of ${today})

START
  Double-click index.html. The page runs in the browser at once, without an internet connection too,
  on a computer as on a phone (it adapts to any screen width).

  If a device or an HTML reader can open a single file only (often the case on phones), take
  ${SINGLE}. That one file holds everything, the look, the typefaces
  and the program included; it does not need the rest of the folder and can be copied or passed
  on by itself. JavaScript has to be allowed.

PUTTING IT ONLINE
  Upload the whole "poker-trainer" folder to your web space as it is.
  The start page is index.html. There is no server part and no database:
  any web space that serves files will do. You may rename the folder and put it
  in a subdirectory; all references are relative.

WHAT IS IN THE FOLDER
  index.html          the page
  ${SINGLE}
                      the same page in one single file, everything built in
  css/style.css       the look; the colours are variables at the very top (light, then dark)
  css/fonts.css       loads the two typefaces from the fonts folder
  js/texts.js         every text, German and English (change wording here)
  js/data.js          the exactly counted frequencies and odds
  js/engine.js        cards, shuffling, the rules of the eight games, odds, computer players
  js/music.js         background music: writes every piece afresh; a saloon piano or a small band plays it
  js/app.js           the interface: table, coach, dialogs, back and forward
  js/look.js          light or dark: sets the chosen look before the page is drawn
  fonts/              the typefaces Bodoni Moda and Instrument Sans with their licence texts
  img/                the page's icon (favicon.svg, PNG sizes) and the preview picture (social.jpg)
  site.webmanifest    name and icons, in case someone adds the page to a home screen

GOOD TO KNOW
  - The opponents are computer players following fixed rules, at three strengths
    (Settings: Easy, Medium, Hard; Medium is the default). No AI is involved; everything runs in
    the visitor's browser. The version on claude.ai plays exactly the same way.
  - Only the "Ask the coach" box is missing here: it needs claude.ai.
  - The deck is shuffled afresh before every hand, with the browser's secure random numbers
    (crypto.getRandomValues). Every order of the cards is equally likely.
  - A new game opens with a short start card, and at the start of every hand the cards are dealt
    out visibly. A click or a key ends both; it can be switched off under "Settings". Visitors who
    asked their system for reduced motion see no flying cards.
  - Key terms are underlined in red; a click shows a short explanation. The words and their forms
    are in js/texts.js under "terms", the explanations in the glossary below them.
  - A click on your own cards opens "What is possible?": a colourful bouquet in which every hand
    they can still become has its own colour and is drawn as a fan of cards (what is there, what
    is still missing, exactly which cards fit), with its chance. Below it a picture of the whole
    deck with the cards that help, in the same colours. Every chance is given as a percentage and
    in words ("1 in 5"). The ten colours are at the top of css/style.css as --k0 (high card) to
    --k9 (royal flush), light and dark.
  - Beside every chance the page shows how to work it out in your head at the table: count the
    cards that fit, times 2 for every card still to come, and exactly as a rule of three (fitting
    cards divided by the cards you cannot see). Every hand of the bouquet carries that sum with
    its numbers and the exact figure beside it. The rules of every game end with the crib sheet
    "The sums in your head".
  - A tap on the numbers beside your own cards (their headings, the rows or "Why?") opens the
    sheet "How this sum works": the same sum with the cards of this very hand, factor under
    factor (outs times 2% per out and card times the cards still to come), and below it step by
    step: the outs as cards, what one of them is worth, how many cards are still to come, the
    rule of thumb and the exact figure with its counter-check.
  - Looking back: once a hand is over, a tap on the cards of an opponent who stayed to the end
    (or the button "Look back") opens a sheet: what they held, how their chance to win stood from
    the start through flop, turn and river, what they did in every round and why. Before that
    the opponents' cards stay face down.
  - Music and the opponents' remarks are off until the visitor switches them on. The music is
    not a recording: it is made in the browser (Web Audio); there are no sound files in the folder.
    By default a small band plays everything mixed; under "Settings" you can choose "Saloon piano
    on its own", "Western only" or a single style. Switched on, the music always opens with a
    boogie-woogie (except with a single style and with "Western only").
  - Light and dark: the page follows the visitor's device. The button with the moon at the top
    (D key) and "Appearance" in the settings fix it to light or dark; the browser remembers that.
    The colours of both looks are at the very top of css/style.css.
  - The page loads nothing from other servers (the fonts are in the folder too), sets no cookies and
    counts no visits. Language, settings and the training counter are stored only in the visitor's
    browser (localStorage, entry "pokertrainer1").
  - The game is played for play money. There are no real stakes and no payouts.
  - Some services expect a full address for the preview picture when links are shared.
    In that case put your site's address in front of the og:image value in index.html.

FONTS
  Bodoni Moda and Instrument Sans are under the SIL Open Font License 1.1.
  The licence texts are in fonts/ and must stay with the font files.
`);

/* ---- icons and the preview picture, drawn by a browser ---- */
(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ executablePath: require('./chrome.js'), args: ['--no-sandbox'] });
  for (const [name, size, file] of [['icon-512.png', 512, 'icon.svg'], ['icon-192.png', 192, 'icon.svg'], ['apple-touch-icon.png', 180, 'icon.svg']]) {
    const ctx = await browser.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 }), pg = await ctx.newPage();
    await pg.setContent('<body style="margin:0">' + fs.readFileSync(path.join(out, 'img', file), 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `) + '</body>');
    await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(out, 'img', name) }); await ctx.close();
  }
  // the preview picture: the page itself, a flop on the table
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 }), pg = await ctx.newPage();
  await pg.goto('file://' + path.join(out, 'index.html')); await pg.waitForTimeout(500);
  await pg.addStyleTag({ content: '.toolbar, .steps, .foot { display: none !important } .table { max-width: 760px !important; margin-top: 2px !important }' });
  await pg.evaluate(() => {
    SET.hint = false; SET.banter = 0; SET.n = 6; SET.deal = false; dealSkip(); cleanSet(); applyStatic();      // no start card and no deal here: the picture shows a hand in play
    const good = () => peek() === 'hero' && G.phase === 'betting' && G.board.length === 3 && liveCount(G) >= 3 && legal(G, 0).toCall > 0 && analyzeOuts(G.variant, G.players[0].cards, G.board).strong >= 9;
    search: for (let game = 0; game < 3000; game++) {             // early hands of fresh games, so that the stacks look like a real evening
      newGame(); stopTimer();
      for (let g = 0; g < 400 && G.handNo <= 6; g++) {
        const k = peek();
        if (good()) break search;
        if (k === 'over') { if (G.players[0].stack < G.bb * 40) break; nextHand(); }
        else if (k === 'hero') heroAct(legal(G, 0).toCall > 0 ? 'call' : 'check', true); else autoStep();
      }
    }
    stopTimer(); render(); layoutTable(); window.scrollTo(0, 0);
    try { localStorage.removeItem('pokertrainer1'); } catch (e) { /* nothing stored */ }
  });
  await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(out, 'img', 'social.jpg'), type: 'jpeg', quality: 84 }); await ctx.close();
  await browser.close();
  fs.rmSync(path.join(out, 'img', 'icon.svg'));
  const zip = path.join(root, 'poker-trainer-website.zip');
  fs.rmSync(zip, { force: true });
  execFileSync('zip', ['-r', '-q', '-X', zip, 'poker-trainer'], { cwd: path.join(root, 'site') });
  // the same folder once more as docs/: the repository serves it as a website from there (GitHub Pages)
  const docs = path.join(root, 'docs'); fs.rmSync(docs, { recursive: true, force: true }); fs.cpSync(out, docs, { recursive: true });
  const files = execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n');
  console.log('site: ' + files.filter(f => !f.endsWith('/')).length + ' files, zip ' + Math.round(fs.statSync(zip).size / 1024) + ' KB');
})().catch(e => { console.error(e); process.exit(1); });
