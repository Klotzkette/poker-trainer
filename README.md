# Poker Trainer

Ein Übungstisch für Poker im Browser: Du spielst gegen vier bis sieben Computergegner um Spielgeld in Euro, und ein Coach rechnet mit. Deutsch und Englisch. Kein Server, keine Anmeldung, keine echten Einsätze.

![Der Tisch am Flop](docs/img/social.jpg)

**Stand:** Version 4.0.1. Das Repository ist privat und nicht veröffentlicht; GitHub Pages ist nicht eingeschaltet.

## Starten

`docs/index.html` im Browser öffnen. Die Seite läuft sofort, auch ohne Internet. `sh build.sh site` packt denselben Ordner als `poker-trainer-website.zip`, zum Weitergeben oder als Anhang für ein Release. Was sich von Fassung zu Fassung ändert, steht in `CHANGELOG.md`.

## Was die Seite kann

- **Acht Spiele:** Texas Hold'em, Limit Hold'em, Short Deck, Crazy Pineapple, Irish Poker, Omaha, Omaha mit fünf Karten, Five Card Draw. Vier bis acht Spieler, Blinds und Startgeld einstellbar.
- **Zahlen an den eigenen Karten:** die Faustregel, die man am Tisch im Kopf rechnet (Outs × 2 je Karte, also × 4 nach dem Flop und × 6 für den Flop selbst), und daneben die exakte Wahrscheinlichkeit; dazu die simulierte Gewinnchance.
- **„Was kann daraus werden?“:** jede Hand, die mit den eigenen Karten noch möglich ist, als Bild: Karten, die schon da sind, und gestrichelt die Karten, die noch fehlen. Daneben steht, wie oft man am Ende genau damit dasteht (ab dem Flop exakt ausgezählt).
- **Coach:** Outs, Trefferchance, Pot Odds, ein Tipp mit Begründung, Warnung vor klaren Fehlern. Im Abfrage-Modus fragt er erst und zeigt dann.
- **Fachbegriffe werden erklärt, wo sie stehen;** ein Fragezeichen öffnet den Eintrag im Glossar.
- **Zurück, Vor, diese Hand noch einmal** (mit denselben Karten), ein Joker, und **Neustart**.
- **Regeln, Rangfolge, eine sortierbare Tabelle der Hände und Chancen, Glossar, Aufgaben.**
- **Gegner:** Computerspieler mit festen Regeln und drei Spielstärken, keine KI. Ihre Sprüche sind aus, bis man sie einschaltet.
- **Musik:** aus, bis man sie einschaltet. Sie ist keine Aufnahme: Kleine Synthesizer im Klang der Computerspiele um 1988 spielen Stücke, die jedes Mal neu geschrieben werden (Ragtime, Swing, Lounge, Bossa nova, Tango, Boogie-Woogie, Walzer).

## Mischen

Vor jeder Hand wird das ganze Deck neu gemischt (Fisher-Yates), mit den sicheren Zufallszahlen des Browsers (`crypto.getRandomValues`); Zahlen, die niedrige Ergebnisse bevorzugen würden, werden verworfen. Jede Reihenfolge der Karten ist gleich wahrscheinlich, und keine Hand hängt von der vorigen ab. Nur „Zurück“ und „Diese Hand von vorn“ spielen absichtlich mit denselben Karten weiter.

`npm run shuffle` teilt mit dem echten Spielcode Millionen Hände aus und vergleicht sie mit einem fairen Deck. Letzter Lauf, 3.000.000 Hände zu sechst:

| | gezählt | faires Deck |
|---|---|---|
| Paar auf der Hand | 5,883 % | 5,882 % |
| zwei Asse (einmal in 221 Händen) | 0,448 % | 0,452 % |
| zwei Karten einer Farbe | 23,58 % | 23,53 % |
| höchste Karte, je Platz | 16,64 bis 16,70 % | 16,67 % |

Die beiden Zufallsziehungen, die über die ersten zwei Karten entscheiden, 300 Millionen Mal (`node tools/shuffletop.js`): Paar 5,88245 % gegenüber 5,88235 %.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/engine.js` | Karten, Mischen, Handbewertung, Wahrscheinlichkeiten, Spielablauf, Computergegner. Berührt die Seite nicht. |
| `src/music.js` | Hintergrundmusik: schreibt die Stücke und spielt sie mit Web Audio. |
| `src/ui.js` | die Seite: Tisch, Coach, Dialoge, Zurück und Vor |
| `src/i18n.js` | alle Texte, deutsch und englisch |
| `src/data.js` | exakt ausgezählte Häufigkeiten für die Tabellen |
| `src/head.html`, `src/body.html` | Aussehen und Gerüst der Seite |
| `vendor/fonts/` | Bodoni Moda und Instrument Sans mit ihren Lizenztexten (SIL Open Font License 1.1) |
| `docs/` | die fertige Website, so wie sie im ZIP liegt |
| `poker-trainer.html` | dieselbe Seite als eine einzige Datei, für claude.ai |
| `tools/`, `test/` | Bauen und Prüfen |

## Bauen und prüfen

Nötig sind Node.js 22 und, für die Prüfungen im Browser und für die Symbole der Website, Playwright mit Chrome oder Chromium (`npm install`; `CHROME=/pfad/zu/chrome` wählt einen bestimmten Browser).

```sh
sh build.sh          # poker-trainer.html
sh build.sh site     # dazu site/, docs/ und poker-trainer-website.zip
npm test             # Spiellogik, Bilder der möglichen Hände, Musik (ohne Browser)
npm run test:browser # die Seite im Browser: alle acht Spiele, Bedienung, jede Fensterbreite, Ton, Website-Ordner
```

Die Prüfung im Browser läuft mit und ohne Doctype (`QUIRKS=1 node test/smoke.js`, `node test/modes.js`), weil nicht jeder Betrachter die Seite im selben Modus zeigt.

`node test/widths.js` geht jede Fensterbreite von 320 bis 1400 px durch, in allen acht Spielen, deutsch und englisch: Nichts darf aus dem Fenster ragen, abgeschnitten sein oder etwas anderes verdecken, und die eigenen Karten, die Zahlen daneben und die Knöpfe müssen zusammen zu sehen sein. `BARS=1` rechnet die 15 px breiten Rollbalken eines Desktop-Browsers ein.

## Gut zu wissen

- Die Seite lädt nichts von fremden Servern, setzt keine Cookies und zählt keine Besuche. Sprache, Einstellungen und der Trainingszähler liegen nur im Browser des Besuchers (`localStorage`, Eintrag `pokertrainer1`).
- Die Musik ist nach Messwerten abgestimmt (Lautstärke, Tonhöhe, keine Übersteuerung), nicht nach Gehör.
- Die Fragebox „Frag den Coach“ gibt es nur in der Fassung auf claude.ai.
- Für die Schriften gilt die SIL Open Font License 1.1; die Lizenztexte müssen bei den Schriftdateien bleiben. Für den übrigen Inhalt ist keine Lizenz vergeben.

---

## In English

A practice table for poker in the browser: you play against four to seven computer opponents for play money while a coach does the sums. German and English, no server, no sign-up, no real stakes. The repository is private and nothing is published; GitHub Pages is off.

Open `docs/index.html` to play. Beside your cards you always see the rule of thumb (outs × 2 for every card to come) and the exact probability; the coach pictures every hand your cards can still become, with the cards already there and the cards still missing. Eight games, step back and forward, replay, restart, rules, a sortable table of hands and odds, a glossary, drills. Remarks from the opponents and the synthesized background music stay off until switched on. The deck is shuffled afresh for every hand with the browser's secure random numbers; `npm run shuffle` checks the deal against a fair deck.

Build with `sh build.sh site`, test with `npm test` and `npm run test:browser` (Node.js 22, Playwright with Chrome or Chromium).
