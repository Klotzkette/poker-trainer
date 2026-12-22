# Änderungen

## 4.8.0 · 22. Dezember 2026

Ein Wunsch: Ist eine Hand vorbei, soll ein Klick auf die Karten eines Gegners zeigen, was er hatte, welche Chance er ganz am Anfang hatte, wie sie sich mit Flop, Turn und River geändert hat und was er damit gemacht hat, damit man die Spielweise der anderen versteht. Aber erst nach der Hand: Vorher bleiben die Karten der Gegner verdeckt. An den Regeln, am Mischen und an den Rechnungen ändert sich nichts, und die Gegner entscheiden wie bisher (siehe „Geprüft“).

### Neu

- **Rückblick auf die Hand.** Sobald eine Hand vorbei ist, sind am Tisch die Karten jedes Gegners, der bis zum Ende dabei war, ein Knopf; eine kleine Lupe markiert sie. Ein Tipp darauf öffnet das Blatt „Rückblick auf diese Hand“ für diesen Spieler.
  - **Oben: wer, womit, mit welchem Ergebnis.** Seine Karten groß, die Hand am Ende („Am Ende: Zwei Paare: Könige und Neunen“), was ihn die Hand gekostet oder ihm gebracht hat, und wie er spielt („geht fast immer mit und erhöht selten“).
  - **Gewinnchance im Verlauf.** Eine Tabelle mit einer Zeile für jeden, der bis zum Ende blieb, du eingeschlossen: Start, Flop, Turn, River, Ende (in Five Card Draw: vor und nach dem Tausch). Unter jeder Zahl ein Balken; ein Punkt markiert, wer in dem Moment die beste Hand unter diesen Spielern hatte; die letzte Zeile sagt, wie viele Spieler jeweils noch dabei waren. Gerechnet ist die Chance wie neben den eigenen Karten: die Karten des Spielers gegen zufällige Karten aller, die noch dabei waren. Mehr konnte am Tisch niemand wissen.
  - **Schritt für Schritt sein Weg durch die Hand.** Für jede Runde: seine Karten und was auf dem Tisch lag (die neuen Karten hervorgehoben); was das in dem Moment war, vor dem Flop mit der Einstufung der Starthand („J4o … Als Starthand schwach“), danach mit den Outs und ihrer Faustregel („Dazu 9 Outs (Flush), nach der Faustregel 9 × 4 − 1 = 35 % bis zum River“); wer in dem Moment vorn lag; die Gewinnchance mit dem Schnitt als Maßstab; und was er getan hat, jeder Zug mit seinem Grund.
  - **Die Gründe** stehen in ganzen Sätzen da: „Spielbare Karten, und niemand hatte erhöht: billig mitgegangen, um die nächsten Karten zu sehen (Limp).“ · „Mitgehen kostete 1,20 €, gespielt wurde dann um 6,00 €. Das lohnt sich ab 20 % Gewinnchance (1,20 € ÷ 6,00 €, die Pot Odds). Anna schätzte die eigene Chance höher.“ · „Schwache Hand und trotzdem gesetzt: ein Bluff. Er gewinnt nur, wenn alle anderen aussteigen.“ · „Noch keine starke Hand, aber ein Draw mit vielen Outs: gesetzt als Semi-Bluff.“ Sie sind nicht nachträglich erfunden: Die Computerspieler schreiben bei jeder Entscheidung mit, welche Zeile ihrer Regeln entschieden hat (24 Arten), und das Blatt gibt das wieder. Wo ein Spieler mitging, obwohl der Preis über seiner eigenen Schätzung lag, steht auch das da.
  - **Am Ende** der Showdown (was er zeigte, gegen wen er verlor oder was er gewann, die fünf Karten, die zählten, mit seinen eigenen markiert; gewinnt jemand einen Side Pot mit einer Hand, die nicht die beste war, steht dabei, warum), ein Satz für die nächste Hand („Bluffen lohnt sich gegen Ben kaum. Mit einer guten Hand darfst du dafür ruhig mehr setzen“), der Hinweis, dass die Computerspieler ihre Chance nur grob überschlagen, und die Glossareinträge zum Nachlesen.
  - **Andere Spieler** derselben Hand wählt man oben oder mit einem Klick auf ihre Zeile der Tabelle. Die eigene Zeile zeigt den eigenen Weg, ohne Gründe.
  - **Weitere Wege dorthin:** der Knopf „Rückblick“ neben „Nächste Hand“ (öffnet den Gegner mit der besten Hand), ein Link bei jedem Gegner in der Ergebnisliste des Coachs, und mit der Tastatur Enter auf den Karten.
  - **Auch ohne Showdown:** Gewinnt ein Gegner, weil alle anderen aussteigen, bleiben seine Karten am Tisch verdeckt, wie am echten Tisch. Im Trainer darf man trotzdem nachsehen; das Blatt sagt dazu, dass er nichts hätte zeigen müssen. Oft ist das die lehrreichste Hand: Man sieht, ob es ein Bluff war.
  - **Nie vor dem Ende.** Solange eine Hand läuft, gibt es keinen der Wege, und das Blatt lässt sich nicht aufrufen. Wer ausgestiegen ist, hat seine Karten abgegeben; sie bleiben weg.
  - In allen acht Spielen, deutsch und englisch. Bei Crazy Pineapple und Irish steht in der Runde des Flops, welche Karten er abwarf und welche zwei er behielt; in Five Card Draw, was er tauschte, was kam und nach welchem Plan.
- **Vier neue Glossareinträge** für die Wörter, die der Rückblick braucht: Semi-Bluff, Value Bet, Continuation Bet (C-Bet) und Steal. Sie sind im Text markiert und am Wort erklärt wie die übrigen Begriffe.

### Geändert

- **Die Computerspieler entscheiden wie bisher, schreiben aber mit.** Jeder Zug steht jetzt mit seinem Preis im Verlauf der Hand (was im Pot lag, was das Mitgehen kostete, was hineinging) und, bei einem Computerspieler, mit dem Grund. Die Karten, die ein Spieler zu Beginn bekam, bleiben bis zum Ende der Hand bekannt (für den Rückblick bei Spielen, in denen Karten abgeworfen oder getauscht werden). Nichts davon ist vor dem Ende der Hand zu sehen.
- Der kurze Hinweis für Besucher früherer Fassungen erscheint einmal neu und beginnt mit dem Rückblick.
- Wer seit 4.7 bewusst „Saloon-Klavier allein“ gewählt hat, behält es: Die einmalige Umstellung des alten Musikstandards auf die Band wird nicht wiederholt.

### Behoben

- **Auf kleinen Telefonen lief die Ergebnisliste des Coachs über den Rand** (am Ende einer Hand in Omaha, Omaha 5 und Five Card Draw). Neben vier oder fünf Karten bleibt dort kaum Platz für Text: Ein langes Wort der Hand, der Betrag oder der neue Link „Rückblick“ ragte aus der Liste, und die Seite ließ sich dann seitlich verschieben (bis etwa 20 px bei 320 px Fensterbreite). Für die Namen der Hände war das schon in 4.7 so; der neue Link hätte es häufiger gemacht. Jetzt stehen dort, wo neben den Karten zu wenig Platz ist, die Hand, der Betrag und der Link unter den Karten, jeweils in einer eigenen Zeile. Das gilt auf dem Telefon und, bei fünf Karten, auch in der Spalte neben dem Tisch; Maßstab ist die Breite der Liste, nicht die des Fensters. Bei zwei Karten (Texas Hold'em und die übrigen Spiele) bleibt die Liste, wie sie war. Ein Browser ohne Container-Abfragen (etwa Safari vor Version 16) zeigt die Liste wie bisher. Im Vergleich mit 4.7 an derselben Hand (81 Ansichten, alle Spieler am Showdown) war die Seite in 4.7 in drei Ansichten breiter als das Fenster (Five Card Draw bei 320 px, 6 bis 16 px), jetzt in keiner. Aufgefallen beim Nachmessen gegen 4.7 nach der ersten vollständigen Prüfung; danach lief die ganze Prüfung noch einmal.

### Geprüft

- **Die Gegner spielen wie in 4.7.** Die Engine von 4.7 und diese spielen dieselben vorgegebenen Spiele Karte für Karte, Zug für Zug und Stapel für Stapel gleich (288 Spiele, 19.620 Hände, alle acht Spiele); das Mitschreiben zieht keine Zufallszahl zusätzlich und keine in anderer Reihenfolge. Ein Fingerabdruck solcher Spiele ist als Prüfung festgehalten.
- **Die Geschichte der Hand stimmt mit ihrem Verlauf überein:** 3.720 Hände in allen acht Spielen (über 2.000 mit Showdown, über 1.400 ohne), rund 50.000 Züge. Geld, Karten, Runden und wer wann dabei war, gehen auf. Alle 24 Arten von Gründen kommen vor (über 15.000 Gründe); keiner steht an einem Zug, aus dem etwas anderes wurde, als gemeint war (etwa wenn für die Erhöhung die Chips nicht reichten). Die Chancen (über 22.000) sind bei derselben Hand jedes Mal dieselben und liegen höchstens 3 Punkte neben einer Simulation mit 60.000 Durchläufen.
- **Das Blatt im Wortlaut:** eine Hand, Zug für Zug gelegt (Tom A♥ K♥, Anna Q♠ Q♦, Ben A♣ 5♣, Fatma J♠ 4♦; auf dem Tisch K♦ 9♣ 6♣ 2♥ 3♠), deutsch und englisch: der Kopf, die Tabelle mit ihren Punkten, jeder Schritt mit Hand, Outs und Faustregel, jeder Zug mit seinem Grund, der Showdown mit den fünf Karten, der Satz für die nächste Hand. Dazu eine Hand Five Card Draw (vier Herz, eine Karte getauscht, Flush) und eine Hand Crazy Pineapple (drei Karten, eine abgeworfen), ebenfalls Zeile für Zeile.
- **Die Gründe passen zu dem, was darüber steht:** Eine Erhöhung mit Bube-Vier heißt „Schwache Karten, und trotzdem erhöht“, nicht „starke Karten“; eine Erhöhung, die nicht alle Chips war, heißt nicht „alles gesetzt“; ein Einsatz ohne fertige Hand, aber mit einem Draw aus acht und mehr Outs heißt Semi-Bluff; ein Einsatz am River, nach dem keine Karte mehr kommt, wird nicht mit „damit die anderen für die nächste Karte zahlen“ begründet. Wer mitging, obwohl der Preis über der eigenen Schätzung lag, bekommt das gesagt.
- **Nie vor dem Ende:** In jeder Runde der gelegten Hand, bis zum letzten Call, gibt es keinen Knopf am Sitz, keinen unter dem Tisch, keinen Link im Coach und keine offene Karte eines Gegners, und das Blatt lässt sich nicht aufrufen. Ein Schritt zurück nimmt die Wege wieder weg, ein Schritt vor bringt sie wieder. Auch wer die Karten der Gegner zum Lernen offen zeigen lässt, bekommt den Rückblick erst nach der Hand. Im Zufallslauf gab es vor dem Ende einer Hand nie einen Weg.
- **Zufallslauf gegen Engine und Verlauf:** 138 zufällig gespielte Hände in allen acht Spielen und beiden Sprachen, für jeden, der bis zum Ende blieb, ein Blatt (über 300): Karten, Tabelle, Punkte, jeder Schritt und jeder Zug stimmen; über 700 Gründe stehen dort, wo die Engine einen mitgeschrieben hat; über 750 Zeilen „Vorn lag …“ nennen den richtigen Spieler und die richtige Hand; die eigenen Züge haben keinen Grund; kein Text enthält `undefined` oder Klammern in Klammern; nichts ragt heraus.
- **Ohne Showdown:** Gewinnt ein Gegner, weil alle aussteigen, bleiben die Karten am Tisch verdeckt und sind trotzdem ein Knopf; das Blatt sagt, dass sie am echten Tisch verdeckt geblieben wären. Gewinnst du so, gibt es niemanden zum Nachsehen und keinen Weg.
- **Jeder Weg hin und zurück:** die Karten am Sitz (Klick, Enter), das Namensschild, der Knopf „Rückblick“, der Link im Coach; Escape, „Schließen“ und ein Klick neben das Blatt schließen es, und das Spiel geht weiter. Die Leertaste schließt das Blatt und startet nicht die nächste Hand. Ein Klick auf die eigenen Karten öffnet weiter „Was ist möglich?“. Ein markierter Begriff im Blatt wird am Wort erklärt, „mehr“ öffnet das Glossar darüber, Escape geht Schicht für Schicht zurück.
- **Zurück und anders weitergespielt:** Wer nach der Hand mit „Zurück“ zurückgeht und anders weiterspielt, bekommt im Rückblick die Hand, wie sie jetzt gespielt wurde. Das gilt auch, wenn am Ende dieselben Karten liegen, jeder gleich viel gesetzt hat und gleich viele Züge gemacht wurden (geprüft: 17 Schritte zurück; erst setzte Ben am Flop und der Turn wurde durchgecheckt, dann umgekehrt). Der Fall kam aus der Durchsicht des Pull Requests: Das Blatt zeigte dort noch den früheren Verlauf. Vor dem Zusammenführen behoben.
- **Side Pot:** Wer mit einer Hand Geld gewinnt, die nicht die beste ist, hat einen Side Pot gewonnen: Die beste Hand war mit weniger Chips All-in und spielte nicht darum. Das Blatt sagt das, nennt die bessere Hand und sagt, ob der Side Pot allein gewonnen oder geteilt wurde. Geprüft an einer gelegten Hand (du mit zwei Assen für 1,00 € All-in, zwei Spieler mit Königen teilen den Side Pot; mit Damen statt Königen gewinnt ihn einer allein, der andere verliert), deutsch und englisch, und im Zufallslauf: Dort sitzen in jeder dritten Hand zwei Gegner mit wenigen Chips am Tisch, damit Side Pots entstehen, und der Satz am Ende jedes Blatts wird gegen die Pots und die Hände gehalten. Auch dieser Fall kam aus der Durchsicht des Pull Requests: Das Blatt nannte die Könige „gleich gut wie die beste andere Hand“. Vor dem Zusammenführen behoben.
- **Sofort da, und jedes Mal gleich:** Die Zahlen des gezeigten Spielers stehen beim Öffnen da, die Zeilen der anderen folgen in einem Augenblick. Neu gerechnet, ergibt dieselbe Hand dieselben Zahlen.
- **Aussehen:** jede Fensterbreite von 320 bis 1400 px in Schritten von 20 für zwei Hände (110 Ansichten): Der Knopf steht neben „Nächste Hand“ in seiner Leiste, die Lupen sitzen auf dem Tisch, das Blatt steht im Fenster, seine Tabelle braucht kein Rollen, nichts ragt heraus; auf dem Telefon stehen Zug und Grund untereinander, ab 580 px nebeneinander. Jede Textart des Rückblicks steht hell wie dunkel mindestens 4,5 zu 1 gegen ihren Grund, Punkte und Balken 3 zu 1. Mit und ohne Doctype sieht es gleich aus (elf neue Ansichten im Pixelvergleich, jetzt 40).
- **Die Ergebnisliste des Coachs:** mit acht Spielern am Showdown, den längsten Namen von Händen und einem großen Betrag in jeder Zeile, in jeder Fensterbreite von 320 bis 1400 px in Schritten von 20 (Omaha deutsch und englisch, Omaha 5, Five Card Draw deutsch und englisch, Texas Hold'em; 330 Ansichten): Kein Wort, kein Betrag und kein Link ragt aus der Liste, der Link bleibt einzeilig, und die Seite ist nie breiter als das Fenster. Mit vier oder fünf Karten und wenig Platz stehen Hand, Betrag und Link unter den Karten, sonst daneben; mit zwei Karten immer daneben. Gegen die Fassung ohne die Korrektur schlägt die Prüfung fehl.
- **Hinweis und gespeicherte Wahl:** Ein erster Besuch und ein Besucher von 4.7 sehen den Hinweis einmal; wer seit 4.7 das Klavier allein gewählt hat, behält es; ein Besucher von 4.6 mit dem alten Standard wird weiter einmal umgestellt.
- **In der nachgestellten Ansicht von claude.ai,** hell und dunkel: Die Seite startet ohne Fehler; nach einer Hand mit Showdown sind die Karten der Gegner Knöpfe und der Knopf „Rückblick“ steht da; das Blatt öffnet sich im Fenster, die Zeile eines anderen Spielers zeigt dessen Weg, ein Begriff lässt sich antippen, Escape schließt; in der nächsten Hand gibt es keinen Weg und keine offene Karte.
- Alle bisherigen Prüfungen laufen weiter: Spiellogik, Chancen und Rechnungen, die Seite mit und ohne Doctype und als Website-Ordner, die Datei für sich, jede Fensterbreite in allen acht Spielen, Ton. Die bestehenden Prüfungen, die das absichtlich Geänderte betreffen (der Hinweis und seine Marke), sind daran angepasst. Die Tonprüfung misst die Helligkeit des Anschlags der Klaviere jetzt als Mittel aus 16 Anschlägen: Der Hammer ist aus Rauschen gemacht, und jeder Anschlag nimmt ein anderes, zufälliges Stück davon. Ein einzelner Anschlag des Saloon-Klaviers lag deshalb hoch oben in etwa einem von zehn Fällen knapp unter der Marke (10 % heller als das gewöhnliche Klavier; im Mittel sind es 13 bis 15 %), und in einem der vollständigen Durchläufe traf es einen. An der Musik selbst hat sich nichts geändert.
- **Aufgefallen und unverändert gelassen:** In einem niedrigen Fenster ist der Tisch klein. Dann kann am Ende einer Hand die Gewinnzeile auf dem Tisch unter den offenen Karten eines Eckplatzes verlaufen, wenn sie lang ist, und der Pot rückt unter das Namensschild des Platzes oben. Das war in 4.7 genauso: In 81 nachgemessenen Ansichten (neun Fenstergrößen, vier, sechs und acht Spieler, Texas Hold'em, Omaha und Five Card Draw, jeweils dieselbe Hand in beiden Fassungen, alle am Showdown) stehen offene Karten, Namensschilder, Pot, Tischkarten und Gewinnzeile auf den Zehntelpixel an denselben Stellen; neu ist nur die kleine Lupe an den Karten. Die ganze Zeile steht immer auch unter dem Tisch und im Coach. Den Tisch am Ende der Hand neu einzuteilen, ist eine eigene Aufgabe.
- **Nicht geprüft:** echte Telefone und Safari. Ob die Erklärungen so verstanden werden, wie sie gemeint sind, kann nur ein Mensch sagen.

## 4.7.0 · 21. Dezember 2026

Zwei Wünsche: Wer neben seinen Karten auf „Faustregel“ tippt, soll verstehen, wie die Prozentzahl zustande kommt, und zwar an den eigenen Karten; bisher erschien dort nur der allgemeine Eintrag aus dem Glossar. Und die Musik soll im Standard „Alles gemischt, mit Band“ spielen, weiterhin erst nach dem Einschalten. An den Regeln, am Mischen, an den Gegnern und an den Zahlen selbst ändert sich nichts.

### Neu

- **„So rechnest du das“: die Rechnung dieser Hand, Schritt für Schritt.** Ein Tipp auf die Zahlen neben den eigenen Karten öffnet ein Blatt, das genau diese Rechnung erklärt, mit den Karten und Zahlen dieser Hand.
  - **Oben steht die Rechnung wie auf Papier,** Faktor unter Faktor, jeder mit Namen und Herkunft. Mit 10♠ 8♥ vor dem Flop: 6 Outs (3 Zehnen und 3 Achten) × 2 % je Out und Karte (1 Karte von 50, die du nicht siehst) × 3 Karten (der Flop) = 36 %; darunter exakt 32,4 % und „etwa 1 von 3“. Damit erklärt sich auch die „6 × 6“ im Kasten: 6 Outs mal 2 × 3. Hat der Kasten zwei Zeilen (nächste Karte, bis zum River), stehen zwei Rechnungen da, bei 9 und mehr Outs mit dem Abzug als eigener Zeile. Darunter ein Satz zum Merken („Kurz gesagt: Outs × 6 …“).
  - **Dann fünf Schritte,** jeder eine Frage mit ihrer Antwort am Zeilenende:
    1. *Welche Karten helfen dir?* Die Outs als Karten gezeichnet, nach Art sortiert und zusammengezählt („3 + 3 = 6 Outs“, „9 Herz machen den Flush“); was nicht mitgezählt wird, steht dabei.
    2. *Was ist ein Out wert?* 52 (im Short Deck 36) minus das, was man sieht; eine Karte davon ist rund 2 % (3 %). Dazu das ganze Kartenspiel mit den umrandeten Outs und der Satz, dass die Karten der Gegner als unbekannt zählen: Für diese Rechnung ist es gleich, wie viele mitspielen.
    3. *Wie viele Karten kommen noch?* Als Plätze auf dem Tisch: die drei des Flops, Turn und River, oder die eine neue Karte beim Tausch.
    4. *Was sagt die Faustregel?* Ausgeschrieben (6 Outs × 2 % × 3 Karten) und so, wie man sie im Kopf sagt (Outs × 6).
    5. *Und exakt?* Eine Karte ist ein Dreisatz (9 ÷ 47). Mehrere Karten gehen über das Gegenteil: Wie oft kommt keines der Outs? 44/50 × 43/49 × 42/48 = 67,6 %, also 100 − 67,6 = 32,4 %. Dazu, warum die Faustregel etwas daneben liegt (sie zählt doppelt, oder ein Out ist genau genommen 2,13 % wert), und die Chance in Worten.
  - **Zum Merken** am Ende die drei Rechnungen: vor dem Flop Outs × 6, nach dem Flop × 4, für die nächste Karte × 2 (Short Deck: × 9, × 6, × 3). Die Zeile der aktuellen Hand ist markiert. Dabei steht, dass das die Chance zu treffen ist und noch nicht die Chance zu gewinnen.
  - **Wege dorthin:** die Überschriften des Kastens („6 Outs“, „Faustregel“, „Exakt“, „also etwa“; jede führt zu ihrem Teil des Blatts), die Zahlenzeilen, der Satz unter den Karten mit dem Wort „Warum?“ (jetzt ein Knopf), ein Link „Die Rechnung Schritt für Schritt“ unter den Zahlen im Coach, in „Was ist möglich?“ und im Pause-Dialog. Mit der Tastatur: Enter auf einer Überschrift oder auf „Warum?“.
  - Das Blatt gibt es in allen acht Spielen: vor dem Flop (auch mit einem Paar auf der Hand und, bei Crazy Pineapple und Irish, mit den besten zwei Karten), am Flop und am Turn, im Short Deck, in Omaha, und in Five Card Draw für eine neue Karte. Wo es keine Faustregel gibt (mehrere neue Karten), erfindet es keine, sondern sagt das und nennt die ausgezählte Zahl.
- **Die Musik spielt im Standard „Alles gemischt, mit Band“.** Alle zehn Stile, mit Klavier, Banjo, Mundharmonika, Bläsern und Schlagzeug. Sie bleibt aus, bis man sie einschaltet, und beginnt dann wie bisher mit einem Boogie-Woogie, jetzt von der Band gespielt. „Saloon-Klavier allein“, „Nur Western“ und jeder einzelne Stil stehen weiter in den Einstellungen.

### Geändert

- **Die Überschriften des Kastens** öffnen nicht mehr die kurze Erklärung aus dem Glossar, sondern das neue Blatt. Dieselben Wörter im Fließtext („Faustregel“ im Satz unter den Karten, „Outs“ im Coach) behalten ihre kurze Erklärung, ebenso markierte Wörter in den Zeilen („River“).
- **Glossar „Faustregel 2 und 4“ neu gefasst,** sodass die kurze Erklärung für sich steht: „Jedes Out ist rund 2 % wert, für jede Karte, die noch kommt. Also Outs × 2 für eine Karte, × 4 für zwei (Turn und River), × 6 für die drei des Flops. …“ Der alte Text nannte × 6 nur für das Short Deck, obwohl der Kasten vor dem Flop „× 6“ zeigt.
- **Gespeicherte Musikwahl:** Wer noch den bisherigen Standard gespeichert hat (Klavier allein), wird einmal auf die Band umgestellt; das lässt sich nicht von einer bewussten Wahl unterscheiden, deshalb steht es im Hinweis. Ein gewählter Stil, „Nur Western“, Lautstärke und alles Übrige bleiben. Wer danach „Saloon-Klavier allein“ wählt, behält es.
- In den Einstellungen steht „Alles gemischt, mit Band (Standard)“ jetzt an erster Stelle der Liste.
- Das Wort „Warum?“ unter den Karten ist etwas dunkler gesetzt (die Farbe der kleinen Überschriften), damit es auf dem Tischgrund gut lesbar bleibt.
- Der kurze Hinweis für Besucher früherer Fassungen erscheint einmal neu und nennt das Blatt und die Band.

### Behoben

- **Auf claude.ai folgten Rollbalken, Auswahllisten und Schieberegler nicht der eigenen Wahl der Darstellung** (seit 4.6.0). claude.ai schreibt seine Darstellung nicht nur als Attribut an die Seite, sondern auch als Stil (`color-scheme`). War dort „dunkel“ eingestellt und in der Seite „Hell“ gewählt, oder umgekehrt, zeigte die Seite ihre Farben richtig, die Rollbalken und Bedienelemente aber in der Darstellung von claude.ai. Jetzt entscheidet die eigene Wahl auch darüber. Aufgefallen beim Blick auf das neue Blatt in der nachgestellten Ansicht von claude.ai; die Prüfung der 18 Kombinationen stellt claude.ai jetzt so nach, wie es sich verhält, und hätte den Fehler damit gefunden.
- Ohne Doctype war die Zeile mit dem neuen Link im Coach einen Pixel niedriger als mit; aufgefallen im Pixelvergleich, vor der Auslieferung behoben.

### Geprüft

- **Das Blatt im Wortlaut,** in zwölf Lagen: 10♠ 8♥ vor dem Flop (deutsch und englisch), Flush-Draw am Flop und am Turn, 15 Outs mit Abzug, ein Paar auf der Hand, Short Deck am Flop und vor dem Flop, Irish mit den besten zwei Karten, Omaha am Flop, Five Card Draw mit einer und mit drei neuen Karten, vier Asse (nichts hilft). Geprüft sind die Rechnung oben Zeile für Zeile, die fünf Fragen mit ihren Antworten, die gezeichneten Karten, die Brüche und die Sätze dazu.
- **Jede Zahl gegen die Engine und gegen den Kasten:** über 800 ausgeteilte Hände mit einer Rechnung, in allen acht Spielen und beiden Sprachen. Das Blatt gibt es genau dort, wo der Kasten Zahlen zeigt. Seine Rechnungen sagen, was die Zeilen des Kastens sagen (Faustregel, exakte Zahl, Worte). Die gezeichneten Outs sind die der Engine. Geteilt wird durch 52 oder 36 minus das, was man sieht. Die Brüche ergeben multipliziert die exakte Chance, und was gedruckt ist, ergänzt sich zu 100.
- **Jeder Weg dorthin:** die vier Überschriften (jede an ihrer Stelle des Blatts), die Zeilen, „Warum?“ als Knopf und der ganze Satz, die Tastatur, der Link im Coach, in „Was ist möglich?“ (das Blatt öffnet sich darüber, Escape geht Schicht für Schicht zurück) und im Pause-Dialog. Markierte Wörter in den Zeilen und im Fließtext behalten ihre kurze Erklärung.
- **Wo es nichts zu rechnen gibt, gibt es keinen Weg:** vor einer Quiz-Antwort, am River, ohne Outs, in Omaha vor dem Flop, nach der Hand, während des Austeilens. Mit ausgeschaltetem Coach bleibt die Ecke leer; „Was ist möglich?“ führt weiter zum Blatt.
- **Aussehen:** das Blatt in jeder Fensterbreite von 320 bis 1400 px (drei Lagen) und an acht Breiten in fünf Lagen, deutsch und englisch, hell und dunkel: Es steht im Fenster, nichts ragt heraus oder ist abgeschnitten, die Seite dahinter rollt nicht seitlich. Jede Textart auf dem Blatt und der Knopf „Warum?“ stehen hell wie dunkel mindestens 4,5 zu 1 gegen ihren Grund. Mit und ohne Doctype sieht es gleich aus (vier neue Ansichten im Pixelvergleich).
- **Hell und dunkel:** alle 18 Kombinationen aus Gerät, claude.ai und eigener Wahl noch einmal, jetzt mit dem Stil, den claude.ai an die Seite schreibt: Die eigene Wahl gilt für die Farben und für Rollbalken und Bedienelemente. In der nachgestellten Ansicht von claude.ai bestätigt.
- **Musik:** Beim ersten Besuch ist sie aus, kein Tongerät ist angefasst, „Alles gemischt, mit Band“ ist gewählt und steht in der Liste vorn. Sechsmal eingeschaltet (Knopf, Taste M, Einstellungen): jedes Mal ein Boogie-Woogie mit Band, danach die übrigen Stile, jeder einmal. Wer den alten Standard gespeichert hatte, bekommt einmalig die Band; Tango, „Nur Western“, Lautstärke und Sprüche bleiben. „Saloon-Klavier allein“, danach gewählt, bleibt über den nächsten Besuch und spielt wie bisher. In der Engine 600 Mal je Programm; ein unbekannter Eintrag führt zum Standard.
- Alle bisherigen Prüfungen laufen weiter: Spiellogik, Chancen und Rechnungen, die Seite mit und ohne Doctype und als Website-Ordner, die Datei für sich, jede Fensterbreite in allen acht Spielen, Ton. Die bestehenden Prüfungen, die das absichtlich Geänderte betreffen (Überschriften des Kastens, Musikstandard, Hinweistext, Glossartext), sind daran angepasst.
- **Nicht geprüft:** echte Telefone und Safari; wie die Musik klingt. Ob die Erklärung so verstanden wird, wie sie gemeint ist, kann nur ein Mensch sagen.

## 4.6.0 · 21. Dezember 2026

Drei Wünsche: Die Musik soll nach dem Einschalten immer mit dem Boogie-Woogie anfangen, die Seite soll einen dunklen Modus bekommen, und der Trainer soll sich als ZIP herunterladen lassen, auch von GitHub, und nach dem Entpacken sofort laufen, am Computer, in einem HTML-Leseprogramm und auf dem Telefon. An den Regeln, am Mischen, an den Gegnern und an den Rechnungen ändert sich nichts.

### Neu

- **Hell und dunkel, zum Umschalten.** Die dunkle Darstellung gab es schon, aber nur von selbst: Die Seite richtete sich nach dem Gerät und, auf claude.ai, nach der dort gewählten Darstellung. Jetzt lässt sie sich wählen:
  - **Knopf „Dunkel“ mit dem Mond** oben neben Musik und Sprüchen, und die **Taste D**. Ein Klick zeigt die andere Darstellung. Ist man damit wieder bei dem, was das Gerät ohnehin zeigt, gilt wieder „Automatisch“.
  - **„Darstellung“ in den Einstellungen** (Automatisch, Hell, Dunkel), jetzt auch in der Fassung auf claude.ai; bisher gab es das nur im Website-Ordner.
  - **Die Wahl merkt sich der Browser.** Beim nächsten Besuch ist sie eingestellt, bevor die Seite gezeichnet wird; die andere Darstellung blitzt nicht erst auf (`src/look.js`, im Website-Ordner `js/look.js`).
  - Der Knopf steht in der Leiste oben, wo sie Platz für ihn hat: ab 409 px Fensterbreite. Auf kleineren Telefonen steht die Wahl in den Einstellungen. Zwischen 641 und 700 px rücken die drei Schalter und die Sprachwahl dafür etwas zusammen, damit der Name des Spiels nicht abgeschnitten wird.
- **Die Musik beginnt mit einem Boogie-Woogie.** Nach jedem Einschalten (Knopf, Taste M oder Einstellungen) ist das erste Stück ein Boogie-Woogie: im Standard für das Saloon-Klavier allein, bei „Alles gemischt“ mit Band. Danach kommen die übrigen Stile, jeder einmal und in zufälliger Reihenfolge, bevor wieder ein Boogie drankommt. Wer einen einzelnen Stil oder „Nur Western“ gewählt hat, hört wie bisher den zuerst. Jedes Stück wird weiterhin neu geschrieben: Es ist jedes Mal ein anderer Boogie.
- **Der Trainer zum Herunterladen.** `poker-trainer-website.zip` liegt jetzt im Repository und ist aus dem README verlinkt. Entpackt ergibt es einen Ordner `poker-trainer`; darin `index.html` öffnen, und die Seite läuft: ohne Internet, ohne Installation.
- **Die ganze Seite in einer Datei.** Im selben Ordner liegt `poker-trainer-single-file.html`: dieselbe Seite, aber Aussehen, Schriften und Programm sind eingebaut. Sie braucht keine zweite Datei und kein Netz. Das ist für Telefone und HTML-Leseprogramme, die nur eine einzelne Datei öffnen können und die Nachbardateien eines Ordners nicht nachladen, und zum Weitergeben. Die Urhebervermerke und der Lizenztext der beiden Schriften (SIL Open Font License 1.1) stehen am Ende der Datei.

### Geändert

- Die eigene Wahl der Seite steht in einem eigenen Attribut (`data-app-theme`). Das Attribut `data-theme`, das claude.ai von außen setzt, liest die Seite nur noch und fasst es nicht mehr an (der Website-Ordner hatte es bisher selbst gesetzt). Es gilt: erst die eigene Wahl, dann claude.ai, dann das Gerät.
- Der Website-Ordner hat zwei Dateien mehr: `js/look.js` und `poker-trainer-single-file.html`.
- Der kurze Hinweis für Besucher früherer Fassungen erscheint einmal neu und nennt die dunkle Darstellung und den Boogie-Woogie. Sprüche, Musikstil und alles Übrige bleiben, wie sie eingestellt waren.

### Behoben

- **Auf dem Telefon fiel die Startkarte aus.** Der Browser eines Telefons meldet beim Laden der Seite noch einmal seine Fenstergröße, obwohl sich nichts geändert hat. Die Seite nahm das als Größenänderung und brach Startkarte und Austeilen ab, bevor man sie sah. Jetzt endet das Austeilen nur noch, wenn sich die Größe wirklich ändert (etwa beim Drehen des Telefons).

### Geprüft

- **Alle 18 Kombinationen** aus Gerät (hell, dunkel), claude.ai (nichts gesagt, hell, dunkel) und eigener Wahl (automatisch, hell, dunkel): Es gilt die erwartete Darstellung, der Knopf zeigt sie an, und das Attribut von claude.ai bleibt unberührt. Auf welchem Weg „dunkel“ auch zustande kommt, jede der 108 Farben und Schriften der Seite hat denselben Wert; ebenso für „hell“.
- Schaltet das Gerät oder claude.ai um, während die Seite offen ist, folgt die Seite, und der Knopf zeigt es ohne Klick.
- Die Taste D lässt die Darstellung in Ruhe, während man in ein Feld tippt, mit gedrückter Strg-Taste und bei offenem Dialog. Während der Startkarte schaltet sie um, ohne das Austeilen zu beenden.
- Beim Laden steht die gemerkte Darstellung, bevor der Tisch gezeichnet wird und bevor das Skript der Seite läuft, auch entgegen dem Gerät. Ein unlesbarer oder unbekannter Eintrag führt ohne Fehler zu „Automatisch“.
- Die Leiste oben in jeder Fensterbreite von 320 bis 1440 px, deutsch und englisch, hell und dunkel: Der Knopf erscheint ab 409 px, mit seinem Wort ab 1121 px; die Leiste behält ihre Höhe, nichts ragt aus dem Fenster, und weder der Name der Seite noch der des Spiels wird seinetwegen abgeschnitten.
- Musik: Sechsmal eingeschaltet (mit Knopf, Taste und Einstellungen; nach einer ganzen Runde, mitten in einer, sofort wieder und nach einer Pause) ist das erste Stück jedes Mal ein Boogie-Woogie für das Klavier allein, und die drei anderen Stile folgen je einmal. In der Engine 600 Mal je Programm, gleich, was vorher lief; was auf den Boogie folgt, ist gleichmäßig aus den übrigen Stilen gezogen. „Nur Western“ und einzelne Stile beginnen mit ihrem eigenen.
- Die Datei `poker-trainer-single-file.html` allein in einem leeren Ordner, ohne Netz, auf einem nachgestellten Telefon: Es wird nichts außer der Datei selbst geladen, beide Schriften kommen aus der Datei, die Startkarte erscheint, alle acht Spiele laufen, die dunkle Darstellung und die Musik gehen. Sie enthält genau dieselben Stile, Skripte und dieselbe Seite wie der Ordner.
- Das ZIP entpackt sich in genau einen Ordner und enthält genau die Dateien von `docs/`.
- Ein nachgestelltes Telefon (mobiler Viewport, 390 px, Berührung): Startkarte und Austeilen laufen, obwohl der Browser beim Laden eine Größe meldet; nichts ragt seitlich heraus. Das Drehen des Telefons beendet das Austeilen und ordnet den Tisch neu.
- Alle bisherigen Prüfungen laufen weiter: Spiellogik, Chancen und Rechnungen, die Seite mit und ohne Doctype und als Website-Ordner, jede Fensterbreite in allen acht Spielen, Ton.
- **Nicht geprüft:** echte Telefone und Safari; einzelne HTML-Leseprogramme (manche führen kein JavaScript aus; dann läuft keine der beiden Fassungen); wie die Musik klingt.
- **Bekannte Grenze:** Auf dem Telefon ist die Seite für das Hochformat gebaut. Im Querformat ist ein Telefon für diesen Tisch niedrig: Das Feld mit den eigenen Karten liegt dann über dem unteren Teil des Tischs, und man muss ein Stück rollen, um den Tisch zu sehen.

## 4.5.0 · 21. Dezember 2026

Ein Wunsch: Wo immer eine Chance in Prozent steht, soll dabeistehen, wie man sie am Tisch im Kopf überschlägt, welche Zahlen man dafür einsetzt und worauf sie sich beziehen, und daneben die richtige Zahl. Denn am Tisch gibt es den Trainer nicht. An den Regeln, am Mischen, an den Gegnern und an der Musik ändert sich nichts.

### Neu

- **„Im Kopf“ unter jeder Hand des Straußes.** In der Ansicht „Was ist möglich?“ (Klick auf die eigenen Karten) trägt jede Kachel jetzt ihre Rechnung als kleine Tabelle: was gezählt wird, die Faustregel ausgeschrieben, daneben die exakte Zahl.
  - **Fehlt eine Karte:** „9 von 47 Karten passen. Turn: 9 × 2 = 18 %, exakt 19,1 %. Bis River: 9 × 4 − 1 = 35 %, exakt 35,0 %.“ Die 9 sind die Karten, die direkt darüber stehen, die 47 die Karten, die man nicht sieht.
  - **Müssen beide Karten passen,** sind es zwei Schritte: „erst 14 von 47: 14 × 2 = 28 %. Dann etwa 2 von 46: 2 × 2 = 4 %. Beide: 28 % von 4 % ≈ 1,1 %, exakt 1,2 %.“
  - **Die Hand, die man schon hält:** „23 von 47 Karten machen mehr daraus: 23 × 4 − 15 = 77 %, exakt 76,7 %. Es bleibt dabei: 100 − 76,7 = 23,3 %.“ Das ist die Zahl der Kachel. Macht keine einzelne Karte mehr daraus, wohl aber zwei zusammen (eine fertige Straße mit drei Karten einer Farbe), steht auch das da, mit der exakten Zahl; „Es bleibt dabei“ ohne Zahl steht nur, wo wirklich nichts mehr kommen kann.
  - **Wo die Zahl der Kachel von der Trefferchance abweicht, sagt ein Satz, warum.** Die Kachel zeigt, wie oft es am Ende genau bei dieser Hand bleibt. Ein Paar trifft man mit 14 Karten in 51 %, es bleibt aber nur in 33 % beim Paar, weil oft noch mehr daraus wird; umgekehrt kommen bei manchen Händen Wege über zwei Karten dazu, die erst zusammen passen.
- **Ein Kasten über dem Strauß: „So rechnest du das im Kopf“.** Er nennt die drei Zahlen jeder Rechnung mit den Werten des Augenblicks: Karten zählen, die passen (bringen sie einen nach vorn, heißen sie Outs); mal 2 für jede Karte, die noch kommt (nach dem Flop also × 4, am Turn × 2); und exakt als Dreisatz: passende Karten ÷ 47, „so viele Karten siehst du nicht: 52 − deine 2 − 3 auf dem Tisch“. In Short Deck steht dort × 3 und ÷ 31, in Omaha ÷ 45, nach einem Abwurf zählt die abgeworfene Karte mit.
- **Die feinere Faustregel für viele Outs.** Ab 9 Outs schätzt × 4 zu hoch (15 Outs: 60 % statt 54,1 %). Überall steht jetzt die Korrektur in der Rechnung: abziehen, was über 8 liegt, also 15 × 4 − 7 = 53 %. In Short Deck ist es ab 8 Outs das Doppelte dessen, was über 7 liegt (14 × 6 − 14 = 70 %, exakt 70,8 %). Wo auch das nicht mehr taugt (mehr als 24 Karten, in Short Deck mehr als 18), steht „zu viele Karten für die Regel“ statt einer Zahl über 100.
- **Beim Coach** steht unter jeder Zeile von „Was kann daraus werden?“ dieselbe Rechnung in einer Zeile („Im Kopf: 9 × 4 − 1 ≈ 35 % (exakt 35,0 %)“), und unter der Tabelle der Trefferchance, woher der Abzug kommt („hier 9 − 8 = 1“).
- **Die Gewinnchance.** Für sie gibt es keine Rechnung im Kopf, weil sie von den Karten der anderen abhängt, und das steht jetzt da. Dazu, was man stattdessen im Kopf hat: der Maßstab als Rechnung („Noch 3 Spieler sind dabei: 100 ÷ 3 = 33 %“), wo man dagegen steht („das 1,7-Fache“), und der Teil, den man selbst rechnen kann, die Trefferchance. An den eigenen Karten steht der Schnitt jetzt als „100 ÷ 3 = 33 %“.
- **Pot Odds im Kopf.** Neben dem exakten Preis steht die Rechnung („Im Pot liegt das 3-Fache deines Einsatzes: 1 ÷ (3 + 1) ≈ 25 %“) und wie viele Outs dieser Preis verlangt: Preis ÷ 2 für die nächste Karte, Preis ÷ 4 für beide, solange die einfache Regel so weit trägt.
- **Five Card Draw.** Bei einer neuen Karte dieselbe Rechnung (× 2, geteilt durch 47 = 52 − deine 5), beim Coach als eigene Spalte „Im Kopf“. Bei mehreren neuen Karten steht da, dass es keine Faustregel gibt.
- **Vor dem Flop** sagt der Kasten, dass es noch nichts zu zählen gibt, und nennt die eine Rechnung, die schon geht: ein Paar am Flop, 6 Karten × 6 = 36 %, exakt 32,4 %.
- **Spickzettel.** Die Regeln jedes Spiels enden mit „Rechnen im Kopf“ (zehn Zeilen, mit den Zahlen für 52 Karten und daneben denen für Short Deck). Im Glossar steht „Im Kopf rechnen“. Das Wort „Im Kopf“ ist überall ein Begriff zum Antippen.

### Geändert

- Die Faustregel ist überall ausgeschrieben und, wo nötig, mit dem Abzug: an den eigenen Karten, beim Coach, in der Abfrage, in den Aufgaben, im Pause-Dialog und bei „Hände & Chancen“. Die Abfrage lässt weiterhin auch die einfache Rechnung × 4 gelten.
- Kacheln mit Rechnung sind breiter: auf einem großen Bildschirm stehen drei statt vier in einer Reihe, auf dem Telefon ab dem Flop eine pro Reihe. Vor dem Flop, ohne Rechnungen, bleibt es bei vier und bei zwei.
- Die Zeile „Warum?“ nennt bei einer simulierten Gewinnchance jetzt auch den Schnitt als Rechnung. „Tausende Male“ heißt dort „viele Male“, weil es in Omaha Hunderte sind.
- Unter der Rangfolge und unter „Hände & Chancen“ steht, dass diese Häufigkeiten ausgezählt sind und es für sie keine Faustregel gibt.
- Der Hinweis für Besucher, die die Seite schon kennen, erscheint einmal neu.

### Behoben

- Auf den schmalsten Telefonen (320 px) war die Liste „Was kann daraus werden?“ beim Coach 18 px breiter als der Coach; die Prozentzahlen standen über seinen Rand hinaus. Das war schon in 4.4.0 so und ist beim Durchmessen aller Breiten aufgefallen.
- Eine Prüfung der Engine sollte Short Deck abdecken, nannte das Spiel aber mit einem Namen, den es nicht gibt, und prüfte deshalb Texas Hold'em zweimal. Jetzt prüft sie Short Deck; sie besteht.

### Geprüft

- **Die Zahlen jeder Rechnung sind die gezählten.** Die Engine liefert zu jeder möglichen Hand, was in die Rechnung gehört. Geprüft an 6.340 Zeilen in sechs Spielen und 706 in Five Card Draw, jede von Hand nachgezählt: wie viele einzelne Karten eine Hand machen, wie viele Kartenpaare, wie viele Karten mehr aus der gehaltenen Hand machen. Die exakte Zahl daneben ist die exakte.
- **Wie nah die Faustregel kommt.** Die Regel für zwei Karten mit Abzug liegt in Texas Hold'em nie mehr als 3,4 Punkte neben der exakten Trefferchance (bei den geprüften Händen höchstens 1,2), in Omaha mit fünf Karten höchstens 4,1, in Short Deck höchstens 2,8. Ohne Abzug wären es bis zu 19 Punkte. Die Rechnung für zwei Karten nacheinander schätzt eher zu knapp: Sie ergibt das 0,68- bis 0,97-Fache der exakten Zahl.
- **Im Browser, in allen acht Spielen, jeder Phase und beiden Sprachen:** Jede Rechnung auf jeder Kachel wird aus dem Text gelesen und geprüft, in jedem Lauf rund 800 Rechnungen in rund 320 Lagen: Die Zahlen darin sind die der Engine, die Rechnung stimmt als Rechnung (14 × 4 − 6 ist wirklich 50), die exakte Zahl stimmt, und bei der gehaltenen Hand ergeben „wird mehr“ und „bleibt“ zusammen 100. Der Kasten zählt die unbekannten Karten so, wie sie sind.
- **Lesbar in beiden Farbschemata:** die Aufschrift „Im Kopf“, die Rechnungen, die exakten Zahlen, die Sätze darunter und der Kasten, alle mit einem Kontrast von mindestens 4,5.
- **Jede Fensterbreite:** sieben Lagen, deutsch und englisch, von 320 bis 1440 px in Schritten von 20 px. Keine Rechnung ragt aus ihrer Kachel oder bricht in zwei Zeilen, nichts ragt aus der Ansicht. Dasselbe für den Coach in Schritten von 40 px.

## 4.4.0 · 21. Dezember 2026

Zwei Wünsche: Ein Klick auf die eigenen Karten soll alle Möglichkeiten in Karten zeigen, als bunter Strauß mit den Karten, die schon liegen, und denen, die noch nicht liegen. Und die Musik soll mehr nach Klavier klingen, klimperiger, und wirklich nach Saloon. An den Regeln, am Mischen, an den Zahlen und an den Gegnern ändert sich nichts.

### Neu

- **Der Strauß.** Die Ansicht „Was ist möglich?“ (Klick auf die eigenen Karten) zeigt die möglichen Hände jetzt als Kacheln über die ganze Breite statt als Liste:
  - **Jede Art von Hand hat ihre Farbe,** von High Card (grau) über Paar (orange), Zwei Paare (oliv), Drilling (grün), Straße (türkis), Flush (blau), Full House (indigo), Vierling (violett) und Straight Flush (magenta) bis Royal Flush (gold). Die stärkste Hand steht vorn.
  - **Die Hand ist als Fächer von Karten gezeichnet,** wie man Karten in der Hand hält: die eigenen mit Goldrand, die Karten vom Tisch, wie sie liegen, und gestrichelt in der Farbe der Kachel die, die noch fehlen.
  - **Welche Karten passen.** Fehlt einer Hand nur noch eine Karte, stehen unter dem Fächer genau die Karten, die sie machen: „Diese 9 passen: Q♥ J♥ 10♥ …“, „Nur diese Karte passt: 10♥“. Das ist die Liste der Engine, Karte für Karte.
  - Dazu wie bisher die Chance als Zahl, in Worten und als Balken, und was fehlt („1 Karte fehlt“, „2 Karten fehlen, beide müssen kommen“). Was man schon hält, ist abgehakt und umrahmt.
  - Die Kacheln einer Reihe teilen ihre Zeilen: Fächer, Kartenlisten und Balken stehen auf einer Höhe. Auf dem Telefon stehen zwei Kacheln nebeneinander, auf sehr schmalen Bildschirmen eine.
- **Dieselben Farben im Bild des Kartenspiels.** Die Karten, die als Nächstes helfen, sind dort in der Farbe der Hand umrandet, die sie machen: die neun Herz blau wie die Flush-Kachel. Auch die kurze Liste beim Coach und die Rangfolge am River benutzen diese Farben.
- **Das Schild an den Karten auf dem Telefon.** Dort hing bisher nur ein kleines rundes Zeichen an der Ecke. Jetzt liegt über dem unteren Rand der Karten ein Schild mit Worten: „Was geht?“ bei zwei oder drei Karten, „Was ist möglich?“ bei vier oder fünf. Rang und Farbe der Karten bleiben frei.
- **Das Saloon-Klavier.** Die Klaviere sind neu gebaut: nicht mehr ein Synthesizer-Ton, der ausklingt, sondern angeschlagene Saiten.
  - Jede Taste hat zwei oder drei Saiten. Beim Saloon-Klavier ist eine davon weit verstimmt, jede Taste um ihr eigenes Maß: Ein gehaltener Ton schwebt, und im Anschlag flattern die hohen Obertöne gegeneinander. Das ist der scheppernde Klang.
  - Die hohen Obertöne blitzen beim Anschlag auf und sind sofort weg, die tiefen bleiben; hohe Töne verklingen schneller als tiefe. Der Hammer ist zu hören, beim Saloon-Klavier hart und mit einem Tick.
  - Das Klavier steht in einem kleinen hölzernen Raum (kurzes Echo von der Wand, der Kasten eines aufrechten Klaviers), ohne den Chorus der Achtziger.
- **Klimpern.** Spielt das Klavier allein, hat die rechte Hand mehr zu tun: Oktaven über der Melodie, gebrochene Akkorde vor betonten Tönen, Triller auf langen Tönen, Tremolo zwischen den Oktaven, kleine Läufe am Ende einer Phrase und ein heller Schlusston. Die linke Hand springt zwischen Bass und kurzem Akkord.
- **Das Standardprogramm ist jetzt das Saloon-Klavier allein:** Saloon-Stücke, Ragtime, Boogie-Woogie und ein Cowboy-Walzer im Wechsel, alle auf demselben verstimmten Klavier. In den Einstellungen heißt das „Saloon-Klavier allein (Standard)“. Neu daneben: **„Alles gemischt, mit Band“** spielt wie bisher alle zehn Stile. „Nur Western“ und die einzelnen Stile bleiben. Die Zeile „Läuft gerade“ sagt dazu, wenn das Klavier allein spielt.

### Geändert

- Der Stil „Saloon-Piano“ ist immer das Klavier allein (bisher in etwa zwei von drei Stücken).
- Der Hinweis für Besucher, die die Seite schon kennen, erscheint einmal neu und nennt den Strauß und das Klavier. Die Musik bleibt aus, bis man sie einschaltet.
- Wo eine Kachel „Royal Flush“ heißt, heißt die Karte im Bild des Kartenspiels genauso und hat dieselbe Farbe (bisher dort „Straight Flush“).
- Der Satz unter der Tabelle der Chancen verweist auf den Strauß oben statt auf eine Liste.

### Behoben

- Auf den schmalsten Telefonen (320 px) ragte die Tabelle der Chancen in der Ansicht „Was ist möglich?“ auf Englisch drei Pixel über den Rand, wenn die Überschrift lang war („19 OUTS“). Das war schon in 4.3.0 so und ist beim Durchmessen aller Breiten aufgefallen.

### Geprüft

- Die Engine gibt zu jeder Hand, der eine Karte fehlt, die Karten, die sie machen. Geprüft in fünf Spielen an über 9.000 Zeilen und bei Five Card Draw: Jede aufgeführte Karte macht genau diese Hand, und jede Karte, die sie macht, ist aufgeführt.
- Die zehn Farben in beiden Farbschemata: keine zwei gleich; Name, kleine Schrift und Zahl sind auf jeder Kachel lesbar (Kontrast mindestens 4,5), ebenso die Nummer im Bild des Kartenspiels.
- Der Strauß in fünf Lagen, deutsch und englisch, in jeder Fensterbreite von 320 bis 1440 px in Schritten von 16 px: Nichts ragt aus der Ansicht, keine Karte aus ihrer Kachel, kein Fächer in die Schrift darüber.
- In allen acht Spielen, jeder Phase und beiden Sprachen stimmen Farbe, Fächer und Kartenliste jeder Kachel mit der Engine überein.
- Die Musik ist nach Messwerten abgestimmt, nicht nach Gehör (siehe README): 3.000 Stücke Note für Note, jedes Programm im Browser gespielt und gemessen. Das Klavier allein ist so laut wie die Stücke mit Band und übersteuert auch bei voller Lautstärke nicht. Die Prüfung übergibt dem Browser die Töne jetzt wie die Seite selbst erst kurz vor ihrem Einsatz. So gemessen rechnet der Prüfrechner ein Klavierstück rund 15- bis 25-mal so schnell, wie es spielt (die Stücke mit Band rund 30- bis 40-mal).

## 4.3.0 · 18. Dezember 2026

Zwei Wünsche: die Chancen verständlicher zeigen, und ein Klick auf die eigenen Karten zeigt, was daraus noch werden kann. An den Regeln, am Mischen und an der Musik ändert sich nichts. Die Gegner spielen wie bisher; bei Crazy Pineapple, Irish Poker und Five Card Draw rechnen sie, wie der Trainer jetzt auch, ohne die Karten, die sie selbst abgeworfen oder getauscht haben.

### Neu

- **„Was ist möglich?“: ein Klick auf die eigenen Karten.** An den Karten hängt jetzt ein kleiner Knopf „Was ist möglich?“. Ein Klick auf ihn oder auf die Karten selbst öffnet eine große Ansicht für genau diese Hand; das Spiel hält so lange an. Sie zeigt:
  - was du hältst, was in der Mitte liegt und wie viele Karten noch kommen (leere Plätze für die Karten, die fehlen);
  - **jede Hand, die daraus noch werden kann,** die stärkste oben, gezeichnet mit den Karten, die schon da sind, und gestrichelt denen, die fehlen. Rechts steht, wie oft du am Ende genau damit dastehst: als Prozentzahl, in Worten („etwa 1 von 3“) und als Balken;
  - **das ganze Kartenspiel als Bild,** Farbe für Farbe: deine Karten, die Karten in der Mitte und, farbig umrandet und nummeriert, die Karten, die dir als Nächstes helfen, getrennt nach dem, was sie machen (Flush, Straße, Drilling). Darunter die Summe: „9 von 47 Karten, die du nicht siehst, helfen dir“. So sieht man die Outs und auch die Zahl, durch die geteilt wird;
  - Faustregel, exakte Chance und die Chance in Worten nebeneinander, mit Balken und dem Satz, warum das so ist;
  - die Gewinnchance, mit dem Strich für den Durchschnitt.
- Vor dem Flop zeigt das Kartenbild die sechs Karten, die eine der beiden eigenen paaren. Liegen alle fünf Karten, zeigt die Ansicht stattdessen die Rangfolge mit der eigenen Hand an ihrem Platz, gezeichnet mit ihren fünf Karten. Bei Five Card Draw steht da, was du behältst und was du tauschst (der Vorschlag des Coachs oder, in der Tauschrunde, deine Auswahl), und was daraus wird.
- Die Ansicht antwortet auch, wenn der Coach ausgeschaltet ist. Nur eine offene Frage im Abfrage-Modus verrät sie nicht. Beim Coach führt der Link „Groß ansehen“ in der Liste „Was kann daraus werden?“ zu derselben Ansicht.
- **Chancen in Worten.** Neben jeder Prozentzahl steht dieselbe Chance jetzt auch als einfacher Bruch: 19,1 % ist „1 von 5“, 35 % „1 von 3“, 43 % „2 von 5“. Genommen wird der nächste einfache Bruch; zwischen 2 % und 98 % liegt er nie mehr als fünf Prozentpunkte daneben. Eine Chance von genau null heißt „nie“. Das steht an den eigenen Karten (neue Spalte „also etwa“), bei der Gewinnchance, beim Coach und in der neuen Ansicht. Der Begriff ist im Glossar erklärt.
- **„9 Outs“ über der Tabelle an den Karten.** Dort steht jetzt, mit wie vielen Outs die Faustregel rechnet, also woher die 9 in „9 × 2“ kommt.

### Geändert

- Die Gewinnchance an den Karten: „Gewinnchance 55 % etwa 1 von 2 Schnitt: 33 %“. Der Vergleichswert heißt dort kurz „Schnitt“; für wie viele Spieler er gilt, steht weiter beim Coach und im Hinweis, der beim Zeigen auf die Zeile erscheint.
- Wo neben den Karten wenig Platz ist, rückt die Tabelle enger zusammen und nimmt kurze Beschriftungen („Turn“, „bis River“, „etwa“), damit die Worte Platz haben. Reicht auch das nicht, liegt die Plakette unter den Karten, wo sie Platz für alles hat. Das ist jetzt schon der Fall, wenn rechts von den Karten weniger als 280 px frei sind (bisher 264): bei Fensterbreiten von 758 bis 790 px und von 1150 bis 1180 px. In niedrigen Fenstern dieser Breiten wird der Tisch dadurch kleiner (gemessen bei 1152 × 864: 519 statt 619 px breit).
- Auf dem Handy hat die Tabelle eine Kopfzeile statt der Beschriftung in jeder Zelle; so passt die Spalte mit den Worten daneben. Das Feld mit Karten und Knöpfen ist dadurch 13 px höher. Auf sehr schmalen Handys (unter 342 px Breite) fehlt die Spalte; die Worte stehen dann beim Coach und in der neuen Ansicht.
- Der Coach sagt unter der Trefferchance in einem Satz, was die Zahlen heißen („Also: mit der nächsten Karte etwa 1 von 5 Mal, bis zum River etwa 1 von 3 Mal“), und nennt die Gewinnchance in Worten. In der Liste „Was kann daraus werden?“ steht zu jeder Hand auch der Bruch.
- Der kurze Hinweis am Anfang erscheint einmal neu und nennt, was dazugekommen ist.

### Behoben

- **Karten, die weg sind, können nicht mehr kommen (Crazy Pineapple, Irish Poker, Five Card Draw).** Wer eine eigene Karte abwirft oder tauscht, weiß, dass sie nicht mehr kommt. Der Trainer hat das an drei Stellen nicht beachtet; alle drei Fehler sind älter als diese Fassung.
  - *Zwischen Flop und Abwurf* zählten die Outs die eigene Karte mit, die man gleich abwirft, und es wurde auch durch sie geteilt. Mit A♥ 9♥ 4♥ auf K♥ 7♥ 2♣ standen dort „9 Outs, 9 ÷ 47“, obwohl eines der neun Herz die eigene Karte ist, die weggeht. Richtig ist „8 Outs, 8 ÷ 46“ (17,4 % statt 19,1 % für die nächste Karte). Bei Irish Poker wird jetzt durch 45 geteilt. Aufgefallen ist das am neuen Kartenbild, das dieselbe Karte als „geht weg“ und als Out gezeigt hätte.
  - *Nach dem Abwurf* hatte das Spiel die Karte vergessen: Am Turn standen im selben Beispiel wieder 9 Outs da, geteilt durch 46. Das Spiel merkt sich jetzt für jeden Spieler, was er in dieser Hand abgeworfen oder getauscht hat. Am Turn steht „8 Outs, 8 ÷ 45“ (17,8 % statt 19,6 %). Die neue Ansicht sagt, welche Karte weg ist, und zeigt sie im Kartenbild als „abgeworfen“.
  - *Die Gewinnchance* wurde ausgespielt, als könnten die Gegner oder die Mitte diese Karten noch bekommen: bei der Wahl, welche zwei Karten man behält, und nach dem Abwurf oder dem Tausch. In der Rechnung bekommt sie jetzt niemand mehr.

- **„Was kann daraus werden?“: Kein Bild verlangt mehr eine Karte, die weg ist, und „Royal Flush“ steht nur noch da, wo es stimmt.** Die Liste zeichnet zu jeder Hand den kürzesten Weg dorthin. Sie wusste dabei nicht, welche Karten nicht mehr kommen können. Wer bei Five Card Draw A♥ K♥ Q♥ J♥ 10♥ hielt und das Ass zum Tauschen markierte, las oben „Royal Flush, 1 Karte fehlt: A♥, 2,1 %“. Das Ass kommt aber nicht zurück; die 2,1 % gehören zur 9♥, die den Straight Flush bis zum König macht. Dasselbe galt bei Crazy Pineapple und Irish Poker für Karten, die man abwirft (dort seit Version 4.0). Zwei Dinge sind geändert:
  - Die Zeichnung kennt die Karten, die weg sind, und verlangt keine davon. Geht ein Weg nur über eine solche Karte, nimmt sie den nächsten, der noch offen ist.
  - Die Zeile heißt nur dann „Royal Flush“, wenn exakt gezählt ist und kein anderer Straight Flush mehr kommen kann. Sonst heißt sie „Straight Flush“ und zeigt die Karten, die passen: mit K♥ Q♥ J♥ 10♥ „A♥ oder 9♥“. Das ändert auch die Liste vor dem Flop. Dort ist die Zahl eine Schätzung über alle Straight Flushes, und bei hohen Karten stand bisher „Royal Flush“ darüber, bei J♥ 10♥ zum Beispiel mit ≈ 0,2 %, obwohl der Royal Flush allein 0,05 % hat. Jetzt steht dort „Straight Flush“, und der Royal Flush ist das gezeichnete Beispiel („z. B.“).
  Den ersten Fall hat die automatische Durchsicht des Pull Requests gefunden, bevor die Fassung zusammengeführt war. Die übrigen kamen beim Nachprüfen dazu.

- **Five Card Draw, nach dem eigenen Tausch:** Das Spiel bleibt in der ersten Runde, bis alle getauscht haben. Wer selbst schon getauscht hatte, während andere noch an der Reihe waren, bekam an den Karten und beim Coach einen zweiten Tauschvorschlag für die neuen Karten, mit Chancen für einen Tausch, den es nicht gibt. Das war schon vor dieser Fassung so; die neue Ansicht hätte dasselbe groß gezeigt. Jetzt zählt, ob man selbst getauscht hat (auch „nichts tauschen“ ist ein Tausch). Danach zeigt die Ansicht die Rangfolge mit den eigenen fünf Karten und sagt „Dein Tausch ist vorbei“. Gefunden hat das die zweite Durchsicht des Pull Requests.

- **Geschätzte Listen sind vollständig.** Wo die Liste „Was kann daraus werden?“ schätzt statt zählt (vor dem Flop; bei Five Card Draw mit vier oder fünf neuen Karten), fehlte eine Hand, wenn keine der zufälligen Ziehungen sie getroffen hatte. Wer nur das A♥ behielt und vier Karten tauschte, sah meist keine Zeile „Straight Flush“, obwohl K♥ Q♥ J♥ 10♥ kommen können. Eine Schätzung, die nichts trifft, beweist aber nicht, dass etwas unmöglich ist. Jetzt bleibt jede Hand in der Liste, die noch kommen kann, mit „< 0,1 %“ und „seltener als 1 von 1.000“. Ist kein Weg mehr offen (im Beispiel: K♥ und 5♥ sind mitgetauscht), fehlt sie zu Recht. Bei Omaha vor dem Flop, wo genau zwei eigene Karten zählen, betrifft das Vierling und Straight Flush. Dort beginnt die Liste mit einem Paar auf der Hand jetzt beim Paar („hast du schon“) und nicht mehr bei „High Card“. Den ersten Fall hat die dritte Durchsicht des Pull Requests gefunden.

- **Handy und schmale Fenster, seit 4.1.0:** In der Leiste unter den Knöpfen, die zum Coach führt, fehlte das Etikett „Zum Coach ↓“. Es stand als dunkles Schild einige hundert Pixel weiter unten über dem Text des Coachs. Ursache: Es trug denselben Klassennamen wie die Startkarte „Jetzt geht’s los“, die mit 4.1.0 dazukam, und bekam deren Aussehen. Jetzt steht es wieder in der Leiste. Die Breitenprüfung sieht seither nach, ob es dort steht; an der Fassung 4.2.0 schlägt sie an.

### Geprüft und nicht geprüft

- `node test/poss.js` (neu, ohne Browser). Die Worte passen zur Zahl: 25 feste Werte von 0,01 % bis 99 %, darunter die Zahlen, die am Tisch am häufigsten vorkommen (9 Outs: 19,1 % ist „1 von 5“, bis zum River 35 % ist „1 von 3“); eine größere Chance wird nie als kleinerer Bruch gesagt; zwischen 2 % und 98 % liegt der Bruch höchstens fünf Prozentpunkte daneben. Outs mit Karten, die abgeworfen werden: 4.000 zufällige Lagen, 18.299 Outs angesehen, keine abgeworfene Karte darunter, und es fehlen genau die abgeworfenen. Die Karten für das Paar am Flop: 3.000 Lagen, auch mit 36 Karten. Five Card Draw: 700 zufällige Hände und Tauschwünsche, 2.569 Zeilen: Sie ergeben zusammen 100 %, genau eine ist „hast du schon“, kein Bild verlangt mehr Karten, als kommen, und gezeichnet sind nur Karten, die man behält. Bilder ohne die Karten, die weg sind: der Fall aus der Durchsicht und weitere von Hand, dazu 900 zufällige Hände bei Five Card Draw (4.697 Bilder) und 500 Lagen bei Crazy Pineapple und Irish Poker (2.738 Bilder). Jedes Bild lässt sich mit Karten vervollständigen, die noch kommen können; keines verlangt eine Karte, die weg ist; und „Royal Flush“ steht genau dort, wo jeder Straight Flush, der noch kommen kann, einer ist (über alle Möglichkeiten nachgezählt in 279 Zeilen, 27 davon Royal Flush). Wo geschätzt wird, heißt keine Zeile „Royal Flush“. Karten, die weg sind, bleiben weg: Outs und Chance am Turn nach dem Abwurf (8 von 45); die Gewinnchance (ein Blatt, das nur gegen die 10♠ verliert, gewinnt jedes Mal, wenn die 10♠ abgeworfen ist, und sonst in 95,6 % der Fälle); eine gespielte Hand in beiden Spielen; das Neumischen bei Five Card Draw, wenn das Deck ausgeht. Geschätzte Listen: Bei vier neuen Karten steht der Straight Flush mit dem Ass in jeder von zwölf Schätzungen in der Liste und fehlt, wenn König und Fünf mitgetauscht sind; bei fünf neuen Karten stehen alle neun Arten da.
- `node test/become.js` prüft die Antwort für Omaha vor dem Flop (können Vierling und Straight Flush überhaupt kommen?) gegen Ausprobieren: 36 Hände, jede Wahl von zwei eigenen Karten mit jeden drei der übrigen.
- `node test/test.js` spielt wie bisher tausende Hände in allen acht Spielen, auch mit unsinnigen Eingaben. Neu sieht es nach jedem Abwurf und jedem Tausch nach, dass die weggegebenen Karten gemerkt sind und keine davon im Deck, in der Mitte oder in einer Hand liegt.
- `PARTS=v43 node test/smoke.js` (neu, 42 Prüfungen im Browser). Die Plakette: Kopf „9 Outs“, die Worte, die Gewinnchance. In allen acht Spielen und beiden Sprachen 416 Spielstände, in denen jedes Wort an den Karten zu seiner Zahl passt. Die Wege in die Ansicht: Klick auf eine Karte, der Knopf, die Tastatur, der Link beim Coach; Escape und „Weiterspielen“ schließen sie, das Spiel hält an und läuft danach weiter. Die Ansicht selbst für einen Flush Draw, vor dem Flop, am River, bei Crazy Pineapple vor dem Abwurf und am Turn danach, bei Five Card Draw vor und in der Tauschrunde (dort auch die drei Fälle zum Straight Flush: das getauschte Ass, Ass oder Neun, nur die Zehn), mit vier und mit fünf Tauschkarten und nach dem eigenen Tausch, während andere noch tauschen, im Abfrage-Modus, mit ausgeschaltetem Coach, nach dem Aussteigen, bei Omaha vor dem Flop (dort rechnet sie nach und füllt sich von selbst), auf Englisch und im dunklen Farbschema mit Short Deck. In allen acht Spielen, in jeder Runde und in beiden Sprachen 480 Spielstände, in denen die Liste 100 % ergibt, Zahlen und Worte die der Rechnung sind, das Kartenbild genau die Outs zeigt, mit denen die Faustregel rechnet, durch genau die Karten geteilt wird, die man nicht sieht, jeder unterstrichene Begriff seine Erklärung hat (rund 9.900) und nichts übersteht. Während des Austeilens öffnet sich nichts. Neun Fenstergrößen vom kleinen Handy bis 1280 × 800.
- Die Breitenprüfung (`node test/widths.js`) sieht jetzt auch nach dem Knopf an den Karten (im Fenster, an den Karten, auf nichts Geschriebenem), nach der Spalte mit den Worten (steht die Plakette neben oder unter den Karten, muss sie vollständig sein) und nach dem Etikett der Leiste zum Coach. Sie hat an dieser Fassung mehrere Fehler gefunden, bevor sie fertig war, zuletzt diese beiden: Bei 650 px Breite hatte die Plakette unter den Karten keinen Platz für die Worte (dort stehen jetzt kurze Beschriftungen), und in einem niedrigen 650-px-Fenster mit Rollbalken ragte die Tabelle bei Five Card Draw 4 px aus dem Feld (ein Abstand zu viel neben der letzten Spalte).
- Danach die ganze Prüfung auf der fertigen Fassung, ohne Befund: `test.js`, `become.js`, `poss.js`, `music.js`; `smoke.js` mit Doctype, ohne Doctype und im Website-Ordner (je 137 Prüfungen); `sound.js`; `site.js`; `widths.js` in vier Läufen (5.714, 3.034, 2.154 und 1.394 Messungen). `modes.js` vergleicht 25 Ansichten mit und ohne Doctype, darunter vier der neuen Ansicht: Alle 25 sind Pixel für Pixel gleich.
- Zwei Prüfungen in `test/smoke.js` waren selbst wacklig und sind es nicht mehr. Die Prüfung des Mischens spielt eine Hand zu Ende und vergleicht dann zwei neue Decks. Sie fiel aus, wenn diese Hand den letzten Chip kostete (ohne Chips wird nicht neu gegeben) oder wenn ein Gegner zu Beginn der nächsten Hand nachkaufte (dann steht das im Protokoll vor der Zeile über das Mischen). Beides ist in den Läufen für diese Fassung je einmal vorgekommen; am Mischen war nichts falsch.
- Tischgröße gegen 4.2.0 in 22 Fenstergrößen von 360 × 740 bis 1920 × 1080: in 20 unverändert, bei 1200 × 800 drei Pixel schmaler (547 statt 550), bei 1152 × 864 deutlich kleiner (siehe oben).
- In der Ansicht von claude.ai, hier nachgebaut, hell und dunkel: Die Seite startet ohne Fehler, und die Ansicht öffnet sich.
- **Nicht geprüft:** ob die Darstellung für einen Menschen wirklich verständlicher ist. Geprüft ist, was sich messen lässt: dass jede Zahl stimmt, jedes Wort zu seiner Zahl passt und nichts übersteht. Ob „1 von 5“ und das Kartenbild beim Lernen helfen, zeigt erst der Gebrauch. Ebenfalls nicht geprüft: echte Telefone, Tablets, Safari und die Zeile von claude.ai über der Seite.

## 4.2.0 · 18. Dezember 2026

Die Musik: manchmal Western-Saloon, mehr Klavier, etwas mehr Klang der achtziger Jahre. Am Spiel selbst ändert sich nichts.

### Neu

- **Saloon-Piano.** Ein neuer Stil für das verstimmte Klavier aus dem Saloon: die linke Hand im Wechsel von Basston und Akkord, die rechte in Oktaven, mit Vorschlägen von der Taste einen Halbton tiefer und mit Tremolo auf langen Noten; der zweite Teil liegt eine Oktave höher. In sechs von zehn Stücken spielt das Klavier allein, sonst kommen Tuba oder Kontrabass, ein leises Schlagzeug und für den zweiten Teil manchmal ein Banjo dazu.
- **Western-Galopp.** Die Reitfigur (eine Achtel, zwei Sechzehntel) in Bass, Banjo oder Gitarre, dazu Hufschlag aus zwei Holzblöcken und ein Tamburin. Die Melodie spielen Trompete, Mundharmonika oder Geige, oder es wird gepfiffen; vorweg ein Hornsignal. Zwei von drei Stücken stehen in Dur, eines in Moll.
- **Cowboy-Walzer.** Ein langsamer Walzer mit Gitarre und Kontrabass; die Melodie hat meist die Mundharmonika, sonst Geige oder Pfeifen.
- **Neue Instrumente.** Das Saloon-Klavier hat je Taste zwei Saiten, die gegeneinander verstimmt sind, jede Taste um einen eigenen Betrag, und einen harten Hammer. Dazu ein Klavier für langsame Stücke, das nachklingt, Banjo, Mundharmonika (der Ton wird von unten erreicht), Pfeifen, Holzblöcke und Tamburin.
- **„Nur Western“** in den Einstellungen unter Stil: Saloon-Piano, Ragtime, Galopp und Cowboy-Walzer im Wechsel. Die drei neuen Stile lassen sich dort auch einzeln festlegen.
- `tools/render-music.js` spielt ein Stück in eine WAV-Datei, zum Anhören oder Ansehen außerhalb der Seite.

### Geändert

- **Mehr Klavier.** Ragtime spielt jetzt meist auf dem Saloon-Klavier, und in der Hälfte der Ragtimes ganz ohne andere Instrumente; auch dort gibt es Vorschläge und Tremolo. In Swing, Lounge, Bossa nova, Tango, Boogie-Woogie und Musette-Walzer führt öfter ein Klavier. Über alle Stile gerechnet führt ein Klavier jetzt in der Hälfte der Stücke (bisher in einem Viertel) und begleitet in sechs von zehn.
- **Etwas mehr Achtziger.** Melodie und Akkorde laufen durch einen Chorus, wie ihn Keyboards und Klangmodule der Zeit hatten: Der Klang wird breiter und schwebt leicht. Das E-Piano hat den glockigen Anschlag der FM-Pianos. In jedem dritten Lounge-Stück spielt die Begleitung die Akkorde Ton für Ton, wie ein Sequenzer. Die Melodie hat drei feste Lautstärken statt kleiner zufälliger Schwankungen. Die Pulswelle der Heimcomputer, bisher nur im Ragtime zu hören, übernimmt jetzt auch in Tango, Boogie-Woogie und Musette-Walzer hin und wieder einen Teil (in etwa jedem siebten Stück).
- In einem gemischten Programm sind Saloon- und Western-Stücke jetzt vier von zehn (Saloon-Piano, Ragtime, Galopp, Cowboy-Walzer je eines von zehn).
- Tango und Musette-Walzer behalten das Akkordeon als häufigste Stimme.

### Behoben

- „Nächstes Stück“ konnte denselben Stil zweimal hintereinander bringen, nämlich dann, wenn gerade eine Runde durch alle Stile zu Ende war. Jetzt kommt nie derselbe Stil zweimal in Folge, und jeder Stil der Auswahl ist einmal dran, bevor einer wiederkommt.

### Geprüft und nicht geprüft

- `node test/music.js`: 3000 Stücke, 300 je Stil, ohne Befund. Jedes Stück ist in sich stimmig (Längen, Lagen, jede Note gegen den Akkord ihres Takts). Neu geprüft: im Saloon-Piano und im Ragtime der Wechselbass in jedem Takt, die Vorschläge (immer einen Halbton unter der Note, die folgt) und das Tremolo; im Galopp die Reitfigur und der Hufschlag in jedem Takt; der Cowboy-Walzer im Dreiertakt und im richtigen Tempo; Pfeifen bleibt in der Lage, in der Menschen pfeifen; die Anteile oben; die Reihenfolge des Programms in 3000 Zügen je Auswahl (gemischt, „Nur Western“, ein Stil).
- `node test/sound.js`: Alle zehn Stile sind im Browser gespielt und gemessen, je drei Stücke: Lautstärke, keine Übersteuerung, keine Stille. Die Tonhöhe von 38 Einzeltönen stimmt, größte Abweichung 9,5 Cent. Gemessen ist auch, was die neuen Instrumente ausmacht: Die beiden Saiten des Saloon-Klaviers schweben hörbar gegeneinander, ohne sich auszulöschen (der Pegel fällt auf 0,23 bis 0,44, beim bisherigen Klavier auf 0,04), sein Anschlag ist 40 bis 50 % heller; das Klavier für langsame Stücke ist nach 0,4 Sekunden um 10 bis 13 dB gefallen statt um 19 bis 23 dB; das E-Piano ist im Anschlag mehr als doppelt so hell wie danach; Mundharmonika und Pfeifen beginnen rund 25 Cent unter dem Ton und kommen an.
- Der Chorus macht den Klang breiter: Was bei der Melodie allein nur auf einer Seite liegt, steigt von 7 % auf 26 % des Pegels. Höhen und Tiefen sind verteilt wie bisher (über 4 kHz unter 1 %).
- Die neuen Stile kosten den Rechner etwas mehr: 30 Sekunden Ragtime oder Galopp sind hier in 4,7 Sekunden berechnet, das bisher aufwendigste Stück in 3,3.
- Im Browser: Die neuen Stile stehen in den Einstellungen, jeder spielt und wird benannt, „Nur Western“ zieht seine vier Stile reihum, und ein gespeicherter Stil, den es nicht gibt, fällt auf das gemischte Programm zurück (`PARTS=v4 node test/smoke.js`). Danach ist die ganze Prüfung neu gelaufen.
- **Nicht geprüft: mit den Ohren.** Hier kann niemand zuhören. Ob das Saloon-Klavier so klingt, wie es gemeint ist, ob der Hufschlag gefällt oder stört und ob der Chorus zu viel oder zu wenig ist, zeigt erst das Anhören.

## 4.1.0 · 18. Dezember 2026

Drei Wünsche: ein kurzer Start mit sichtbarem Austeilen, Begriffe, die sich selbst erklären, und eine Begründung an den Wahrscheinlichkeiten. An den Regeln, am Mischen und an den Gegnern ändert sich nichts.

### Neu

- **„Jetzt geht’s los“.** Ein neues Spiel beginnt mit einer kurzen Karte über dem Tisch: Spiel, Spielerzahl, Blinds und ein Satz dazu, was jetzt passiert. Sie verschwindet nach gut zwei Sekunden von selbst; der Knopf „Karten geben“ (oder Enter) beendet sie sofort. Sie erscheint beim Öffnen der Seite, nach „Neustart“ und nach einem neuen Spiel aus den Einstellungen.
- **Austeilen.** Zu Beginn jeder Hand gibt die Hand eines Dealers die Karten aus der Tischmitte aus: reihum eine Karte für jeden, beginnend links vom Button, so oft, wie das Spiel eigene Karten hat (zwei bis fünf). Das dauert etwa eineinviertel Sekunden, auch mit vierzig Karten. Ein Klick auf den Tisch oder auf die eigene Ecke, eine Taste oder „Überspringen“ beendet es; die Taste spielt dabei keinen Zug. Solange Karten unterwegs sind, steht die Leiste der Schritte auf „Blinds“, und die Zahlen und der Coach bleiben verdeckt, damit nichts die Karten verrät. Gemischt und verteilt ist schon vorher, die Gegner warten nur.
- **Abschaltbar:** „Startkarte und Austeilen zeigen“ in den Einstellungen. Wer im System „weniger Bewegung“ eingestellt hat, sieht die Startkarte, aber keine fliegenden Karten.
- **Wichtige Begriffe sind rot unterstrichen,** überall, wo sie im Text stehen, deutsch und englisch: in der Leiste der Schritte, auf dem Tisch, an den eigenen Karten, im Coach, im Verlauf der Hand, in „Pause“, in den Regeln, der Rangfolge, bei „Hände & Chancen“, im Glossar und in den Aufgaben. Ein Klick (oder Enter) zeigt eine kurze Erklärung direkt am Wort, mit einem Link zum ganzen Eintrag. Bei Handnamen wie Paar, Straße oder Flush zeigt sie fünf Beispielkarten und sagt, was die Hand schlägt und wogegen sie verliert. Dabei gilt das Spiel, um das es an der Stelle geht: in den Regeln und in der Rangfolge das dort gewählte, bei „Hände & Chancen“ und in den Aufgaben Texas Hold'em, sonst das Spiel, das gerade läuft. Bei Flush und Full House steht dabei, dass die beiden in Short Deck die Plätze tauschen. Solange eine Erklärung offen ist, hält das Spiel an. Escape schließt sie.
- **„Warum?“ an den Wahrscheinlichkeiten.** Unter den eigenen Karten steht jetzt immer ein Satz dazu, warum Faustregel und exakte Zahl so sind: welche Karten noch fehlen („9 Herz machen den Flush (9 Outs)“, „nur 3 Asse und 3 Sechsen geben dir ein Paar“) und wie daraus die Rechnung wird („1 Out = 1 von 47 unbekannten Karten ≈ 2 %, bei 2 Karten × 4. Exakt je Karte: 9 ÷ 47“). Gibt es nichts zu rechnen (fertige Hand, River, Omaha vor dem Flop), steht dort, woher die Gewinnchance kommt. Auf dem Telefon steht nur, was fehlt; die Rechnung steht im Coach.

### Geändert

- Die Zeile „9 Outs: Flush (9)“ im Schild an den Karten ist entfallen. Dasselbe steht ausführlicher in der Warum-Zeile.
- Ein Begriff ist in einem Absatz einmal markiert, beim ersten Vorkommen. In Knöpfen wird nichts markiert. Wörter mit einer zweiten Bedeutung bleiben dort unmarkiert, zum Beispiel „Your turn“, „pause button“ und „ein paar“.
- Fragezeichen stehen nur noch dort, wo die Überschrift nicht selbst ein markierter Begriff ist. Sie öffnen dieselbe kurze Erklärung statt sofort das Glossar.
- Die Warum-Zeile hat zwei Zeilen Platz, auch wenn sie kürzer ist oder gerade nichts zu sagen hat. So bleibt die Ecke mit den eigenen Karten von Straße zu Straße gleich hoch. Der Tisch ist dafür in Fenstern von 720 bis 900 px Höhe schmaler als in 4.0.1, gemessen in einer Hand mit Flush-Draw: bei 1280 × 800 um 6 %, bei 1280 × 720 um 7 %, bei 1440 × 900 und 1600 × 900 um 9 %, bei 1536 × 864 um 10 %, bei 1366 × 768 und 1024 × 768 um 13 %. Ab 1680 × 1050, auf dem Tablet hochkant (820 × 1180) und auf dem Telefon (390 × 844) ist er so groß wie bisher.
- Erklärungen, deren Zahlen nur mit 52 Karten oder nur bei Texas Hold'em stimmen, sagen das jetzt und nennen daneben die Zahlen von Short Deck: 5 Outs statt 9 beim Flush Draw, Faustregel × 3 und × 6 statt × 2 und × 4. Das betrifft im Glossar die Einträge Outs, Faustregel, Exakte Wahrscheinlichkeit, Flush Draw, Backdoor und Mischen und in den Regeln, die unter jedem Spiel stehen, zwei Sätze (bisher stand unter den Regeln von Short Deck beides: × 3 und × 6 bei den Besonderheiten, × 2 und × 4 bei „Rechnen in Kürze“).
- Der Hinweis beim ersten Besuch erscheint einmal neu und nennt die Neuerungen.

### Behoben

- Nach „Neustart“ erschienen die Karten der ersten Hand ohne Einblendung.
- Im Dialog „Nachschlagen“ stand neben den Reitern ein kleiner Rollbalken, wenn der Browser Rollbalken immer zeigt (Windows, Linux, am Mac mit angeschlossener Maus): Die Zeile der Reiter lief um 1 px über. Die Marke des offenen Reiters liegt jetzt, wie gedacht, auf der Linie darunter.

### Geprüft und nicht geprüft

Neu sind 52 Prüfungen im Browser (`PARTS=v41 node test/smoke.js`):

- **Austeilen:** Jede Karte landet auf ihrem Platz (gemessen mit 12, 20 und 40 Karten und in Fenstern von 390 × 844 bis 1280 × 800 px, Abweichung unter 1 px), die Reihenfolge stimmt, das Spiel wartet so lange, eine Taste spielt keinen Zug, ein Dialog, eine neue Fenstergröße und „Zurück“ beenden es sauber, und ein Abend in Echtzeit mit eingeschaltetem Austeilen läuft ohne Rest.
- **Begriffe:** In allen acht Spielen, auf jeder Straße, in „Pause“, Regeln, Rangfolge, „Hände & Chancen“, Glossar, Joker und Aufgaben, deutsch und englisch (158 Ansichten), hat jede Markierung eine Erklärung, steht keine in einem Knopf und keine doppelt in einem Absatz, und der Text der Seite bleibt Zeichen für Zeichen derselbe. Die Erklärung liegt immer ganz im Fenster, auch in einem Dialog und auf dem Telefon. Die Erklärung einer Hand folgt dem Spiel, um das es an der Stelle geht: geprüft in den Regeln von Short Deck, während Hold'em läuft, und in den Aufgaben und bei „Hände & Chancen“, während Short Deck läuft. Diesen Fall hat die automatische Durchsicht des Pull Requests gefunden; die vier Prüfungen dazu schlagen auf der Fassung davor fehl. Eine fünfte verlangt, dass die Erklärungen mit Zahlen für 52 Karten das sagen und die Zahlen von Short Deck nennen, und rechnet diese Zahlen nach. Dazu kommt eine Prüfung, dass die Zeile der Reiter im Dialog „Nachschlagen“ nicht überläuft; mit den Rollbalken eines Desktop-Browsers sind außerdem alle Dialoge in vier Fenstergrößen darauf durchgesehen, dass nur rollt, was rollen soll. Die Wortlisten sind mit `node tools/termscan.js` gegen alle rund 1100 Texte je Sprache durchgesehen.
- **Warum-Zeile:** 20 Situationen aus fünf Spielen in beiden Sprachen wortgenau, dazu 280 zufällig ausgeteilte Flops und Turns, bei denen die genannten Karten zusammen die Outs ergeben und die Rechnung die des Schilds ist.

Die übrigen Prüfungen laufen mit abgeschaltetem Austeilen, weil sie tausende Hände ohne Wartezeit spielen: `npm test`, `node test/smoke.js` mit und ohne Doctype und gegen den entpackten Website-Ordner, `node test/modes.js`, `node test/sound.js`, `node test/site.js`, alle ohne Befund. `node test/widths.js` prüft jetzt auch die Warum-Zeile: 5714 Messungen von 320 bis 1400 px in Schritten von 10 px, 3034 ohne Doctype, 2154 im Website-Ordner, 1394 mit den 15 px breiten Rollbalken eines Desktop-Browsers (ab 400 px), alle ohne Befund. Außerdem ist nachgestellt und angesehen, wie die fertige Seite im Rahmen von claude.ai aussieht, hell und dunkel: Startkarte, Austeilen, Erklärung und Warum-Zeile. Das ist eine eigene Kontrolle und kein Beleg dafür, wie die Seite dort tatsächlich erscheint.

Nicht geprüft: echte Telefone, Tablets und Safari. Die Kopfzeile von claude.ai (Teilen, Kommentieren) lässt sich nur dort ansehen. Die Musik ist weiterhin nach Messwerten abgestimmt, nicht nach Gehör.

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
