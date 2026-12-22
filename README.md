# Poker Trainer

**Deutsch** · [English](#in-english)

Ein Übungstisch für Poker im Browser: Du spielst gegen vier bis sieben Computergegner um Spielgeld, und ein Coach rechnet mit. Deutsch und Englisch. Kein Server, keine Anmeldung, keine echten Einsätze.

**[Jetzt spielen: klotzkette.github.io/poker-trainer/](https://klotzkette.github.io/poker-trainer/)**

**[Herunterladen: poker-trainer-website.zip](https://github.com/Klotzkette/poker-trainer/raw/main/poker-trainer-website.zip)** · entpacken, im Ordner `poker-trainer` die Datei `index.html` öffnen: läuft sofort, auch ohne Internet und auf dem Telefon

![Der Tisch am Flop](docs/img/social.jpg)

## Noch nie Poker gespielt? Hier lernst du es.

Die Regeln sind schnell erklärt, und hier stehen sie auch: für acht Spiele, mit Rangfolge der Hände, Glossar und einem Coach, der jeden Zug begleitet. Aber die Regeln sind nicht der Punkt.

**Der Punkt beim Poker sind die Wahrscheinlichkeiten.** Ob sich ein Einsatz lohnt, hängt davon ab, wie oft die Karte noch kommt, die du brauchst, und was du dafür bezahlen musst. Am echten Tisch hast du keinen Taschenrechner, und selbst wenn: So schnell rechnet niemand damit. Im Kopf geht es, mit ein paar einfachen Faustregeln. Dafür musst du aber sehr schnell sehen, welche Möglichkeiten deine Karten noch haben, welche Karten dir helfen und wie viele davon es gibt.

Das hat man nach einer Weile raus. **Hier kannst du es vorher üben:**

- Neben jeder Chance steht, wie du sie im Kopf überschlägst, mit den Zahlen des Augenblicks: Karten zählen, die passen (die Outs), mal 2 für jede Karte, die noch kommt. Daneben steht die exakte Zahl, damit du siehst, wie nah die Faustregel kommt („9 × 4 − 1 = 35 %, exakt 35,0 %“).
- Ein Klick auf deine Karten zeigt alles, was aus ihnen noch werden kann, als bunten Strauß aus Karten: was schon liegt, was noch fehlt und genau welche Karten passen.
- Der Coach rechnet die Pot Odds mit dir („Im Pot liegt das 3-Fache deines Einsatzes: Du brauchst 1 von 4“), sagt, wie viele Outs dieser Preis verlangt, und warnt vor klaren Fehlern. Im Abfrage-Modus fragt er dich zuerst.
- Gespielt wird um Spielgeld gegen Computergegner in drei Spielstärken. Du kannst jeden Zug zurücknehmen und jede Hand mit denselben Karten noch einmal spielen.

Die Seite läuft im Browser, auch auf dem Telefon und ohne Internet. Sie lädt nichts von fremden Servern, setzt keine Cookies und zählt keine Besuche.

## Starten

Am einfachsten online: [https://klotzkette.github.io/poker-trainer/](https://klotzkette.github.io/poker-trainer/).

**Zum Mitnehmen:** [`poker-trainer-website.zip`](https://github.com/Klotzkette/poker-trainer/raw/main/poker-trainer-website.zip) herunterladen und entpacken. Heraus kommt ein Ordner `poker-trainer`; darin `index.html` doppelt anklicken, und die Seite läuft im Browser: ohne Internet, ohne Installation, am Computer wie auf dem Telefon (sie passt sich jeder Bildschirmbreite an).

Kann ein Gerät oder ein HTML-Leseprogramm nur eine einzelne Datei öffnen (auf Telefonen ist das oft so), nimmt man aus demselben Ordner `poker-trainer-single-file.html`: dieselbe Seite in einer einzigen Datei, mit allem darin, auch den Schriften. Sie braucht den Rest des Ordners nicht und lässt sich allein kopieren oder weitergeben.

Derselbe Ordner liegt hier im Repository als `docs/`. Die Datei `poker-trainer.html` im Hauptverzeichnis ist die Fassung für claude.ai. `sh build.sh site` baut Ordner und ZIP neu. Was sich von Fassung zu Fassung ändert, steht in [`CHANGELOG.md`](CHANGELOG.md).

## Was die Seite kann

- **Acht Spiele:** Texas Hold'em, Limit Hold'em, Short Deck, Crazy Pineapple, Irish Poker, Omaha, Omaha mit fünf Karten, Five Card Draw. Vier bis acht Spieler, Blinds und Startgeld einstellbar.
- **Start und Austeilen:** Ein neues Spiel beginnt mit einer kurzen Karte „Jetzt geht’s los“. Zu Beginn jeder Hand gibt die Hand eines Dealers die Karten sichtbar aus, reihum und beginnend links vom Button. Ein Klick oder eine Taste beendet beides; in den Einstellungen lässt es sich abschalten.
- **Im Kopf rechnen:** Am Tisch gibt es den Trainer nicht. Deshalb steht bei jeder Chance, wie man sie im Kopf überschlägt, mit welchen Zahlen, und was exakt herauskommt. Die Rechnung ist überall dieselbe: Karten zählen, die passen (die Outs), mal 2 für jede Karte, die noch kommt (nach dem Flop × 4, am Turn × 2; in Short Deck × 3 und × 6), und exakt als Dreisatz: passende Karten geteilt durch die Karten, die man nicht sieht (in Texas Hold'em nach dem Flop 47 = 52 − 2 eigene − 3 auf dem Tisch). Ab 9 Outs schätzt × 4 zu hoch; dann zieht man ab, was über 8 liegt (15 Outs: 60 − 7 = 53 %, exakt 54,1 %). Wo es keine Rechnung für den Kopf gibt (vor dem Flop, bei mehreren neuen Karten in Five Card Draw, bei der Gewinnchance), steht das da, zusammen mit dem, was man stattdessen im Kopf hat.
- **Zahlen an den eigenen Karten:** die Faustregel ausgeschrieben („9 × 2 = 18 %“, für beide Karten „9 × 4 − 1 = 35 %“, für den Flop selbst × 6), daneben die exakte Wahrscheinlichkeit und dieselbe Chance in Worten („1 von 5“); über der Tabelle steht, mit wie vielen Outs die Faustregel rechnet. Dazu die simulierte Gewinnchance, in Worten und neben dem Schnitt als Rechnung („100 ÷ 3 = 33 %“). **Darunter steht in einem Satz, warum:** welche Karten noch fehlen („9 Herz machen den Flush“) und wie daraus die Rechnung wird („1 Out = 1 von 47 unbekannten Karten ≈ 2 %“).
- **Ein Tipp auf diese Zahlen: „So rechnest du das“.** Die Überschriften des Kastens („6 Outs“, „Faustregel“, „Exakt“, „also etwa“), die Zahlenzeilen und das Wort „Warum?“ öffnen ein Blatt, das genau diese Rechnung erklärt, mit den Karten und Zahlen dieser Hand. Oben steht sie wie auf Papier, Faktor unter Faktor: mit 10♠ 8♥ vor dem Flop „6 Outs (3 Zehnen und 3 Achten) × 2 % je Out und Karte (1 Karte von 50, die du nicht siehst) × 3 Karten (der Flop) = 36 %“, darunter exakt 32,4 % und „etwa 1 von 3“. Darunter fünf Schritte, jeder eine Frage mit ihrer Antwort: Welche Karten helfen dir? (die Outs als Karten gezeichnet und zusammengezählt) · Was ist ein Out wert? (52 minus was man sieht; dazu das ganze Kartenspiel mit den umrandeten Outs) · Wie viele Karten kommen noch? · Was sagt die Faustregel? · Und exakt? (eine Karte: Dreisatz; mehrere: über das Gegenteil, „44⁄50 × 43⁄49 × 42⁄48 = 67,6 %, also 100 − 67,6 = 32,4 %“, und warum die Faustregel etwas daneben liegt). Am Ende stehen die drei Rechnungen zum Merken (vor dem Flop × 6, nach dem Flop × 4, nächste Karte × 2; in Short Deck × 9, × 6, × 3), die der Hand markiert. Derselbe Link steht unter den Zahlen im Coach, in „Was ist möglich?“ und im Pause-Dialog. Wo es keine Faustregel gibt (mehrere neue Karten in Five Card Draw), sagt das Blatt das und nennt die ausgezählte Zahl.
- **Rückblick nach der Hand: die Karten der anderen.** Während der Hand bleiben sie verdeckt. Ist die Hand vorbei, sind die Karten jedes Gegners, der bis zum Ende dabei war, ein Knopf (eine kleine Lupe markiert sie; daneben gibt es den Knopf „Rückblick“ unter dem Tisch und einen Link beim Coach). Das Blatt zeigt, **was er hatte** (seine Karten, die Hand am Ende, was sie ihn gekostet oder gebracht hat), **wie die Gewinnchance stand** (eine Tabelle für alle, die bis zum Ende blieben, du eingeschlossen: Start, Flop, Turn, River, Ende; ein Punkt markiert, wer in dem Moment die beste Hand hatte) und dann **Schritt für Schritt seinen Weg durch die Hand:** die Karten jeder Runde, die Hand in dem Moment mit ihren Outs und der Faustregel dazu, die Gewinnchance, was er getan hat und warum („Mitgehen kostete 1,20 €, gespielt wurde dann um 6,00 €. Das lohnt sich ab 20 % Gewinnchance“; „Schwache Hand und trotzdem gesetzt: ein Bluff“). Die Gründe erfindet die Seite nicht nachträglich: Die Computerspieler schreiben bei jeder Entscheidung mit, welche Zeile ihrer Regeln entschieden hat. Gerechnet ist die Chance wie neben den eigenen Karten, gegen zufällige Karten aller, die noch dabei waren; mehr konnte am Tisch niemand wissen. Auch wer gewinnt, weil alle aussteigen, lässt sich im Trainer nachsehen, obwohl er am echten Tisch nichts zeigen müsste. Am Ende steht ein Satz, wie man gegen diesen Spieler spielt.
- **Klick auf die eigenen Karten: „Was ist möglich?“** Eine große Ansicht für genau diese Hand. Oben steht, was man hält und wie viele Karten noch kommen. Darunter liegt **ein bunter Strauß:** Jede Hand, die daraus noch werden kann, ist eine Kachel in ihrer eigenen Farbe, die stärkste vorn. Die Hand ist als Fächer von Karten gezeichnet: die eigenen mit Goldrand, die Karten vom Tisch, wie sie liegen, und gestrichelt die, die noch fehlen. Dazu die Chance als Zahl, in Worten und als Balken. Fehlt nur eine Karte, stehen darunter die Karten, die passen („Diese 9 passen: …“). **Unter jeder Hand steht ihre Rechnung für den Kopf** als kleine Tabelle: „9 von 47 Karten passen. Turn: 9 × 2 = 18 %, exakt 19,1 %. Bis River: 9 × 4 − 1 = 35 %, exakt 35,0 %.“ Müssen beide Karten passen, sind es zwei Schritte („erst 14 von 47, dann etwa 2 von 46: 28 % von 4 % ≈ 1,1 %“); für die Hand, die man schon hält, steht da, wie viele Karten mehr daraus machen und wie oft es also dabei bleibt. Weicht die Zahl der Kachel von der Trefferchance ab, sagt ein Satz, warum. Über dem Strauß erklärt ein Kasten die drei Zahlen jeder Rechnung mit den Werten des Augenblicks. Unter dem Strauß folgt ein Bild des ganzen Kartenspiels, in dem die Karten umrandet sind, die als Nächstes helfen, in der Farbe der Hand, die sie machen („9 von 47“); daneben Faustregel und exakte Zahl und die Gewinnchance. Liegen alle Karten, zeigt die Ansicht stattdessen, wo die Hand in der Rangfolge steht. Das Spiel hält so lange an. An den Karten hängt ein Schild, das sagt, was ein Klick tut, auch auf dem Telefon („Was geht?“). In der Tauschrunde von Five Card Draw sind die Karten selbst die Knöpfe zum Tauschen; dort öffnet das runde Zeichen an ihrer Ecke die Ansicht. Karten, die man abgeworfen (Crazy Pineapple, Irish Poker) oder getauscht hat, merkt sich das Spiel: Sie sind keine Outs mehr und zählen nicht zu den unbekannten Karten.
- **„Was kann daraus werden?“** steht dieselbe Liste auch beim Coach, kleiner und in denselben Farben (ab dem Flop exakt ausgezählt, davor geschätzt), unter jeder Zeile die Rechnung für den Kopf in einer Zeile.
- **Coach:** Outs, Trefferchance, Pot Odds, ein Tipp mit Begründung, Warnung vor klaren Fehlern. Im Abfrage-Modus fragt er erst und zeigt dann. Bei den Pot Odds steht der Preis auch als Rechnung für den Kopf („Im Pot liegt das 3-Fache deines Einsatzes: 1 ÷ (3 + 1) = 25 %“) und wie viele Outs dieser Preis verlangt (Preis ÷ 2 für die nächste Karte). Bei der Gewinnchance steht, dass sie am Tisch niemand ausrechnet, der Maßstab als Rechnung (100 ÷ Spieler, die noch dabei sind) und der Teil, den man selbst rechnen kann: die Trefferchance.
- **Wichtige Begriffe sind rot unterstrichen,** wo immer sie im Text stehen, deutsch und englisch. Ein Klick zeigt eine kurze Erklärung direkt am Wort, bei Handnamen mit fünf Beispielkarten; von dort geht es zum ganzen Eintrag im Glossar. Das Spiel hält so lange an.
- **Zurück, Vor, diese Hand noch einmal** (mit denselben Karten), ein Joker, und **Neustart**.
- **Regeln, Rangfolge, eine sortierbare Tabelle der Hände und Chancen, Glossar, Aufgaben.** Die Regeln jedes Spiels enden mit dem Spickzettel „Rechnen im Kopf“.
- **Gegner:** Computerspieler mit festen Regeln und drei Spielstärken, keine KI. Ihre Sprüche sind aus, bis man sie einschaltet.
- **Musik:** aus, bis man sie einschaltet. Sie ist keine Aufnahme; jedes Stück wird im Browser neu geschrieben. Im Standard spielt **eine kleine Band alles gemischt** (zehn Stile: Ragtime, Saloon-Piano, Western-Galopp, Cowboy-Walzer, Swing, Lounge, Bossa nova, Tango, Boogie-Woogie und Musette-Walzer, mit Klavier, Banjo, Mundharmonika, Bläsern und Schlagzeug im Klang der Computerspiele um 1988). In den Einstellungen lässt sich stattdessen **„Saloon-Klavier allein“** wählen: verstimmt (bei jeder Taste sind die Saiten ein wenig auseinandergelaufen) und mit harten Hämmern; die linke Hand springt zwischen Bass und Akkord, die rechte klimpert in Oktaven, mit Vorschlägen, gebrochenen Akkorden, Trillern und Tremolo, und auf demselben Klavier kommen Ragtime, Boogie-Woogie und ein Cowboy-Walzer. Dazu gibt es „Nur Western“ und jeden Stil einzeln. **Nach dem Einschalten kommt zuerst immer ein Boogie-Woogie** (mit Band im Standard, für das Klavier allein bei „Saloon-Klavier allein“; wer einen einzelnen Stil oder „Nur Western“ gewählt hat, hört den zuerst), danach die übrigen Stile, jeder einmal, bevor wieder ein Boogie drankommt.
- **Hell und dunkel:** Die Seite richtet sich nach dem Gerät (auf claude.ai auch nach der dort gewählten Darstellung). Der Knopf mit dem Mond oben, die Taste D und „Darstellung“ in den Einstellungen (Automatisch, Hell, Dunkel) schalten um; die Wahl merkt sich der Browser, und beim nächsten Besuch ist sie schon da, bevor die Seite gezeichnet wird. Auf kleinen Telefonen (unter 409 px Breite) hat die Leiste oben keinen Platz für den Knopf; dort steht die Wahl in den Einstellungen.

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
| `src/look.js` | hell oder dunkel: stellt die gemerkte Darstellung ein, bevor die Seite gezeichnet wird |
| `vendor/fonts/` | Bodoni Moda und Instrument Sans mit ihren Lizenztexten (SIL Open Font License 1.1) |
| `docs/` | die fertige Website, so wie sie im ZIP liegt; darin auch `poker-trainer-single-file.html`, die ganze Seite in einer Datei |
| `poker-trainer-website.zip` | derselbe Ordner als ZIP zum Herunterladen: Oberordner `poker-trainer`, darin `index.html` |
| `poker-trainer.html` | dieselbe Seite als eine einzige Datei, für claude.ai |
| `tools/`, `test/` | Bauen und Prüfen |

## Bauen und prüfen

Nötig sind Node.js 22 und, für die Prüfungen im Browser und für die Symbole der Website, Playwright mit Chrome oder Chromium (`npm install`; `CHROME=/pfad/zu/chrome` wählt einen bestimmten Browser).

```sh
sh build.sh          # poker-trainer.html
sh build.sh site     # dazu site/, docs/ und poker-trainer-website.zip
npm test             # Spiellogik, Bilder der möglichen Hände, Chancen in Worten, Musik (ohne Browser)
npm run test:browser # die Seite im Browser: alle acht Spiele, Bedienung, jede Fensterbreite, Ton, Website-Ordner
```

Die Prüfung im Browser läuft mit und ohne Doctype (`QUIRKS=1 node test/smoke.js`, `node test/modes.js`), weil nicht jeder Betrachter die Seite im selben Modus zeigt. `PARTS=v48 node test/smoke.js` prüft allein, was mit 4.8 dazukam (der Rückblick: eine Zug für Zug ausgelegte Hand im Wortlaut, deutsch und englisch; kein Weg dorthin und keine offene Karte, solange die Hand läuft; ein unbesehen gewonnener Pot; in allen acht Spielen und beiden Sprachen jedes Blatt gegen die Engine und den Verlauf; jede Fensterbreite von 320 bis 1400 px, auch für die Ergebnisliste des Coachs neben vier oder fünf Karten; Lesbarkeit hell und dunkel), `PARTS=v47 node test/smoke.js`, was mit 4.7 dazukam (das Blatt „So rechnest du das“: Wortlaut und Zahlen in zwölf Lagen, jeder Weg dorthin, in allen acht Spielen und beiden Sprachen jede Zahl gegen die Engine und gegen den Kasten neben den Karten, jede Fensterbreite von 320 bis 1400 px, Lesbarkeit hell und dunkel; und die Band als Standard der Musik samt einmaliger Umstellung), `PARTS=v46 node test/smoke.js`, was mit 4.6 dazukam (der Schalter für hell und dunkel: alle 18 Kombinationen aus Gerät, claude.ai und eigener Wahl, für die Farben wie für Rollbalken und Bedienelemente, jede Farbe der Seite auf beiden Wegen gleich, kein Aufblitzen beim Laden, die Leiste oben in jeder Fensterbreite; und dass die Musik nach dem Einschalten mit einem Boogie-Woogie beginnt), `PARTS=v45 node test/smoke.js`, was mit 4.5 dazukam (die Rechnung für den Kopf: jede Zahl auf jeder Kachel gegen die Engine, in allen acht Spielen und beiden Sprachen; die Rechnung als Rechnung, also ob 14 × 4 − 6 wirklich 50 ist; Lesbarkeit in beiden Farbschemata; jede Fensterbreite), `PARTS=v44 node test/smoke.js`, was mit 4.4 dazukam (der Strauß: Farben und ihr Kontrast in beiden Farbschemata, Fächer, passende Karten, jede Fensterbreite von 320 bis 1440 px; das Schild an den Karten auf dem Telefon), `PARTS=v43 node test/smoke.js`, was mit 4.3 dazukam (die Chance in Worten und die Ansicht „Was ist möglich?“, in allen acht Spielen und beiden Sprachen), `PARTS=v41 node test/smoke.js`, was mit 4.1 dazukam: Startkarte und Austeilen (jede Karte landet auf ihrem Platz, das Spiel wartet so lange), die markierten Begriffe mit ihren Erklärungen und die Warum-Zeile. Alle übrigen Prüfungen schalten das Austeilen ab, weil sie tausende Hände ohne Wartezeit spielen.

`node test/widths.js` geht jede Fensterbreite von 320 bis 1400 px durch, in allen acht Spielen, deutsch und englisch: Nichts darf aus dem Fenster ragen, abgeschnitten sein oder etwas anderes verdecken, und die eigenen Karten, die Zahlen daneben, die Warum-Zeile und die Knöpfe müssen zusammen zu sehen sein. `BARS=1` rechnet die 15 px breiten Rollbalken eines Desktop-Browsers ein.

## Gut zu wissen

- Die Seite lädt nichts von fremden Servern, setzt keine Cookies und zählt keine Besuche. Sprache, Einstellungen und der Trainingszähler liegen nur im Browser des Besuchers (`localStorage`, Eintrag `pokertrainer1`).
- Die Musik ist nach Messwerten abgestimmt, nicht nach Gehör: Lautstärke, Tonhöhe, keine Übersteuerung; beim Klavier außerdem, dass ein gehaltener Ton des Saloon-Klaviers schwebt und der eines gestimmten Klaviers nicht, dass der Anschlag heller ist als der Nachklang, dass hohe Töne schneller verklingen als tiefe und dass der Hammer zu hören ist. `node tools/render-music.js saloon 11 60 probe.wav - piano` spielt ein Stück für das Klavier allein in eine WAV-Datei (ohne `- piano`: so, wie der Stil einzeln gewählt klingt).
- Die Fragebox „Frag den Coach“ gibt es nur in der Fassung auf claude.ai.

## Lizenz

Der Poker Trainer steht wahlweise unter der [MIT-Lizenz](LICENSE-MIT) oder der [Apache-Lizenz 2.0](LICENSE-APACHE); du kannst dir eine der beiden aussuchen.

Ausgenommen sind die Schriften Bodoni Moda und Instrument Sans in `vendor/fonts/` und `docs/fonts/` (sie sind auch in `docs/poker-trainer-single-file.html` eingebaut und stecken im ZIP): Für sie gilt die SIL Open Font License 1.1, und die Lizenztexte müssen bei den Schriftdateien bleiben.

Beiträge, die du absichtlich zur Aufnahme einreichst, stehen, sofern du nichts anderes sagst, unter denselben beiden Lizenzen, ohne weitere Bedingungen.

---

## In English

[Deutsch](#poker-trainer) · **English**

A practice table for poker in the browser: you play against four to seven computer opponents for play money while a coach does the sums with you. German and English, no server, no sign-up, no real stakes.

**[Play now: klotzkette.github.io/poker-trainer/](https://klotzkette.github.io/poker-trainer/)**

**[Download: poker-trainer-website.zip](https://github.com/Klotzkette/poker-trainer/raw/main/poker-trainer-website.zip)** · unzip it and open `index.html` in the folder `poker-trainer`: it runs at once, offline and on a phone too

### Never played poker? This is where you learn.

The rules are quickly explained, and they are all here: for eight games, with the ranking of hands, a glossary and a coach who goes along with every move. But the rules are not the point.

**The point of poker is the odds.** Whether a bet is worth it depends on how often the card you need will still come and what you have to pay for it. At a real table you have no calculator, and even if you had one, nobody could use it that fast. You can do it in your head, with a few simple rules of thumb. For that, though, you have to see very quickly what your cards can still become, which cards help you and how many of them there are.

You get the hang of it after a while. **Here you can practise it first:**

- Next to every chance stands the way to work it out in your head, with the numbers of the moment: count the cards that fit (your outs), times 2 for every card still to come. The exact figure stands beside it, so you see how close the rule of thumb gets (“9 × 4 − 1 = 35%, exact 35.0%”).
- A click on your cards shows everything they can still become, as a colourful bouquet of cards: what is already there, what is still missing and exactly which cards fit.
- The coach works out the pot odds with you (“The pot holds 3 times your call: you need 1 in 4”), says how many outs that price asks for and warns you about clear mistakes. In quiz mode he asks you first.
- You play for play money against computer opponents at three strengths. You can take back any move and replay any hand with the same cards.

The page runs in the browser, on a phone too and without an internet connection. It loads nothing from other servers, sets no cookies and counts no visits.

### What it does

Eight games: Texas Hold'em, Limit Hold'em, Short Deck, Crazy Pineapple, Irish Poker, Omaha, five-card Omaha and Five Card Draw, for four to eight players, with adjustable blinds and stacks. Every chance comes with its sum for the head: count the outs, × 4 after the flop (less what lies above 8 once you have 9 outs or more), × 2 on the turn (× 3 and × 6 in short deck), and exactly as fitting cards ÷ the cards you cannot see (47 after the flop in Texas Hold'em). Below your cards one sentence says why: which cards are still missing and how the sum goes. A tap on those numbers (their headings, the rows, or “Why?”) opens the sheet “How this sum works”: the same sum once more with the cards of this very hand, factor under factor (“6 outs × 2% per out and card × 3 cards = 36%, exact 32.4%”), then step by step: the outs drawn as cards, what one out is worth (one of the cards you cannot see, shown in a picture of the whole deck), how many cards are still to come, the rule of thumb, and the exact figure with its counter-check. Once a hand is over, a tap on the cards of an opponent who stayed to the end (or the button “Look back”) opens a sheet on that player: what they held, how the chance to win of everyone who stayed stood at the start, on the flop, the turn and the river, and step by step what that player did and why (“Calling cost €1.20 to play for €6.00. That pays from a 20% chance to win”); the computer players write down the reason with every decision. While a hand is running their cards stay face down. Where no such sum exists (before the flop, for the chance to win), the page says so and gives what you do have in your head: the average, 100 ÷ players still in, and the price of a call, 1 ÷ (pot ÷ call + 1). “What is possible?” shows every hand your cards can still become as a tile in its own colour, drawn as a fan of cards, with its chance as a number, in words and as a bar, and under every hand its sum (“9 of the 47 cards fit. Turn: 9 × 2 = 18%, exact 19.1%. By river: 9 × 4 − 1 = 35%, exact 35.0%”). Key terms are underlined in red; a click explains them at the word. Step back and forward, replay, restart, rules with a cheat sheet “Doing the sums in your head”, a sortable table of hands and odds, a glossary, drills. Opponents' remarks and the background music stay off until you switch them on. The music is written afresh for every piece; by default a small band plays everything mixed (ten styles, with the sound of computer games around 1988), and an out-of-tune saloon piano on its own is a choice in the settings. Switched on, it always opens with a boogie-woogie. The page follows your device's light or dark setting, and the button with the moon, the D key or “Appearance” in the settings fix it to one of them. The deck is shuffled afresh for every hand with the browser's secure random numbers; `npm run shuffle` checks the deal against a fair deck.

### Starting, building, testing

Play online at [https://klotzkette.github.io/poker-trainer/](https://klotzkette.github.io/poker-trainer/), or take it with you: download [`poker-trainer-website.zip`](https://github.com/Klotzkette/poker-trainer/raw/main/poker-trainer-website.zip), unzip it and open `index.html` in the folder `poker-trainer`; it runs in the browser without a network or an installation, on a computer as on a phone. If a device or an HTML reader can open a single file only, take `poker-trainer-single-file.html` from the same folder: the whole page in one file, typefaces included. The same folder is `docs/` in this repository; `poker-trainer.html` at the top is the version for claude.ai. Build with `sh build.sh site`, test with `npm test` and `npm run test:browser` (Node.js 22, Playwright with Chrome or Chromium). Changes from version to version are in [`CHANGELOG.md`](CHANGELOG.md) (in German).

### Licence

Poker Trainer is licensed under either of the [MIT License](LICENSE-MIT) or the [Apache License, Version 2.0](LICENSE-APACHE), at your option.

The exception is the typefaces Bodoni Moda and Instrument Sans in `vendor/fonts/` and `docs/fonts/` (they are also built into `docs/poker-trainer-single-file.html` and are part of the ZIP): they are under the SIL Open Font License 1.1, and their licence texts must stay with the font files.

Unless you explicitly state otherwise, any contribution intentionally submitted for inclusion in this work by you, as defined in the Apache-2.0 license, shall be dual licensed as above, without any additional terms or conditions.
