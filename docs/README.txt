POKER TRAINER – website folder (as of 2026-12-22)

START
  Double-click index.html. The page runs in the browser at once, without an internet connection too,
  on a computer as on a phone (it adapts to any screen width).

  If a device or an HTML reader can open a single file only (often the case on phones), take
  poker-trainer-single-file.html. That one file holds everything, the look, the typefaces
  and the program included; it does not need the rest of the folder and can be copied or passed
  on by itself. JavaScript has to be allowed.

PUTTING IT ONLINE
  Upload the whole "poker-trainer" folder to your web space as it is.
  The start page is index.html. There is no server part and no database:
  any web space that serves files will do. You may rename the folder and put it
  in a subdirectory; all references are relative.

WHAT IS IN THE FOLDER
  index.html          the page
  poker-trainer-single-file.html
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
