# Änderungen

## 4.0.1 · 17. Dezember 2026

Nachbesserung für mittlere Fensterbreiten und niedrige Fenster, also für den Trainer neben einem Chat oder in einem verkleinerten Fenster. Am Spiel selbst ändert sich nichts.

### Behoben

- **Zahlen an den Karten ragten aus dem Fenster.** Zwischen etwa 600 und 720 px Breite stand das Schild mit Faustregel und exakter Chance über den rechten Rand hinaus; ein Teil der Zahlen war abgeschnitten, und die Seite ließ sich seitlich verschieben. Jetzt liegt das Schild flach unter den Karten, sobald daneben kein Platz ist.
- **Namensschild abgeschnitten.** In Spielen mit vier oder fünf eigenen Karten (Irish, Omaha, Five Card Draw) ragte das eigene Namensschild zwischen 600 und 840 px und noch einmal zwischen 1080 und 1240 px links heraus.
- **Kopfzeile und Werkzeugleiste** brachen zwischen etwa 660 und 1060 px in ungeordnete zweite Zeilen um. Die Kopfzeile bleibt jetzt ab 641 px einzeilig (zuerst wird die Spielangabe gekürzt), die Werkzeugleiste ab 701 px; darunter haben beide zwei geordnete Zeilen.
- **„Showdown“** brach in der Leiste der Schritte zwischen 660 und 720 px mitten im Wort um.
- **Niedrige Fenster:** Die Leiste mit den Knöpfen verdeckte die eigenen Karten und die Zahlen daneben. Der Tisch richtet sich jetzt bei jeder Breite nach der Höhe des Fensters. Reicht die Höhe auch für einen kleinen Tisch nicht, liegen Karten und Zahlen wie auf dem Telefon im Feld mit den Knöpfen; Tisch, Karten, Zahlen und Knöpfe sind dann zusammen zu sehen.
- **Telefon:** Das Feld mit den Knöpfen verdeckt den Tisch nicht mehr, wenn die Höhe reicht. Auf sehr schmalen Telefonen (320 bis 350 px) ragt in Spielen mit fünf Karten nichts mehr heraus.

### Geändert

- Die Telefon-Anordnung gilt jetzt bis 640 px Breite (bisher bis 591 px), genau wie die übrigen Regeln für das Telefon.
- Der Hinweis beim ersten Besuch sagt nicht mehr „hier rechts“: Der Coach steht nur in breiten Fenstern rechts, sonst unter dem Tisch.

### Geprüft und nicht geprüft

Neu ist eine Prüfung über alle Breiten (`node test/widths.js`): 20 Hände aus allen acht Spielen, deutsch und englisch, jede Fensterbreite von 320 bis 1400 px in Schritten von 10 px in einem hohen und in einem niedrigen Fenster, dazu 14 Fenstergrößen von 660 × 720 bis 1680 × 940 px und sechs frisch geöffnete Fenster. Sie verlangt, dass nichts aus dem Fenster ragt, abgeschnitten ist oder etwas anderes verdeckt und dass Karten, Zahlen und Knöpfe zusammen zu sehen sind. Auf Fassung 4.0.0 meldete sie die oben genannten Fehler, auf 4.0.1 keinen; ebenso ohne Doctype und im Website-Ordner. Mit den 15 px breiten Rollbalken eines Desktop-Browsers bleibt ab 400 px Breite alles in Ordnung; darunter, wo es solche Rollbalken nicht gibt, wird es zu eng.

Nicht geprüft: echte Telefone, Tablets und Safari. Die Musik ist weiterhin nach Messwerten abgestimmt, nicht nach Gehör.

## 4.0.0 · 17. Dezember 2026

Die erste Fassung im Repository.

### Neu

- **Zahlen an den eigenen Karten:** die Faustregel (Outs × 2 je Karte, also × 4 nach dem Flop und × 6 für den Flop) und daneben die exakte Wahrscheinlichkeit, dazu die Gewinnchance.
- **„Was kann daraus werden?“** im Coach: jede noch mögliche Hand als Bild, mit den Karten, die schon da sind, und gestrichelt den Karten, die noch fehlen. Daneben steht, wie oft man am Ende genau damit dasteht.
- **Fachbegriffe** werden erklärt, wo sie stehen: Chen-Punkte mit ihrer Rechnung, Kurzschreibweise wie A6o, Position, Fold, Call und Raise. Ein Fragezeichen öffnet den Glossareintrag.
- **Neustart-Knopf:** dasselbe Spiel von vorn, alle mit ihrem Startgeld.
- **Mischen:** vor jeder Hand neu, mit den sicheren Zufallszahlen des Browsers. Nach „Zurück“ bis ans Ende einer Hand bringt „Nächste Hand“ jetzt immer neue Karten.
- **Musik:** aus, bis man sie einschaltet (Note oben rechts oder Taste M). Keine Aufnahme: Die Stücke werden jedes Mal neu geschrieben, als Ragtime, Swing, Lounge, Bossa nova, Tango, Boogie-Woogie oder Walzer.
- **Sprüche der Gegner:** aus, bis man sie einschaltet (Sprechblase oben rechts).

### Geändert

- Auf breiten Bildschirmen blättert die Spalte des Coachs für sich; Tisch, Karten und Knöpfe bleiben stehen.
- Die Seite sieht mit und ohne Doctype gleich aus (Tabellen übernehmen Farbe und Schrift ihrer Umgebung).

### Geprüft und nicht geprüft

Geprüft: Spiellogik, alle acht Spiele im Browser, Bedienung, Telefonbreite, Deutsch und Englisch, der Website-Ordner offline; das Austeilen gegen ein faires Deck über 3.000.000 Hände (Paar 5,883 %, fair 5,882 %; zwei Asse 0,448 %, fair 0,452 %).

Nicht geprüft: Die Musik ist nach Messwerten abgestimmt, nicht nach Gehör. Echte Telefone und Safari wurden nicht ausprobiert.

### Frühere Fassungen (vor dem Repository)

- **3:** fünf weitere Spiele, Zurück, Vor und „Diese Hand von vorn“, Joker, Warnung vor klaren Fehlern, Regeln, sortierbare Tabelle der Hände und Chancen, Spielstärke der Gegner, Website-Ordner.
- **2:** Deutsch und Englisch, neues Aussehen, Sprüche der Gegner.
- **1:** Tisch für vier bis acht Spieler, Texas Hold'em, Omaha und Five Card Draw, Coach mit Faustregel und exakten Chancen, Abfrage-Modus, Aufgaben.
