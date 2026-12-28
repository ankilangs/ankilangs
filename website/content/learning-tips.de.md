---
title: "Lerntipps"
description: "Tipps, um mit Anki eine Sprache zu lernen: Gewohnheiten, Stapeloptionen und die vier Arten von Karten."
weight: 30
---

# Lerntipps

## Tipps zum Lernen

- **Lerne regelmäßig**: Jeden Tag ein bisschen ist besser als selten und lange
- **Sprich laut**: Sag die Antwort bei Aussprache-Karten immer laut
- **Benutze das Audio**: Hör bei allen Karten mit Audio genau auf die Aussprache
- **Lass dir Zeit**: Versuche, dich zu erinnern, bevor du die Antwort zeigst
- **Sei ehrlich**: Wähle „Nochmal“, wenn dir die Antwort nicht schnell eingefallen ist


## Die Stapeloptionen anpassen

Lerne nicht zu viele neue Karten pro Tag, sonst wird es schnell zu viel. Der Standardwert von 20 bei **Neue Karten/Tag** ist ein guter Anfang.

Wir empfehlen dir sehr, das **Zurückstellen** verwandter Karten (englisch: burying) einzuschalten. Sonst fragt Anki dich vielleicht nach dem *Lesen* eines Wortes, das du gerade erst bei der
*Aussprache* hattest. Das ist zu leicht und schadet auf Dauer: Einige Wochen später fehlt dir dieser Zusammenhang, und du weißt das Wort nicht. Auch im echten Leben fehlt er dir,
wenn du ein Wort liest.

![Die Optionen zum Zurückstellen in den Stapeloptionen von Anki](../screenshots/options_burying.png)

Auch **FSRS** (Free Spaced Repetition Scheduler) solltest du einschalten, weil es bessere Abstände zwischen den Wiederholungen berechnet.

Lege am besten keine feste Reihenfolge der Karten fest: In der echten Welt musst du dich auch ohne Zusammenhang an Wörter erinnern. Stelle die Sammelreihenfolge neuer Karten
(**New card gather order**) auf „Deck, then random notes“ und die Sortierreihenfolge neuer Karten (**New card sort order**) auf „Random“.

Mehr über die Einstellungen steht in der [Dokumentation von Anki](https://docs.ankiweb.net/) (auf Englisch).


## Die wichtigsten Wörter zuerst lernen

In den Stapeln mit 625 Wörtern hat jedes Wort ein Schlagwort, das sagt, wie bald man es am Anfang braucht:

| Schlagwort | Bedeutung | Wörter |
|---|---|---|
| `AnkiLangs::Priority::1_Essential` | Sich vorstellen, fragen, essen, einkaufen und den Weg finden | etwa 165 |
| `AnkiLangs::Priority::2_Useful` | Alltag | etwa 290 |
| `AnkiLangs::Priority::3_Later` | Kannst du zuletzt lernen | etwa 175 |

**So lernst du die wichtigsten Wörter zuerst:**

1. Klicke auf „Kartenverwaltung“ (Browse) und suche nach `tag:AnkiLangs::Priority::1* is:new`
2. Wähle alle Karten aus (Strg+A / Cmd+A)
3. Wähle im Menü „Karten“ (Cards) den Befehl zum Ändern der Position („Reposition...“). Startposition: 0, Schritt: 1, und schalte „Shift position of existing cards“ ein
4. Stelle in den Stapeloptionen **New card gather order** auf „Ascending position“. **New card sort order** bleibt auf „Random“

Später kannst du dasselbe mit `2*` machen. Wenn du eine Gruppe gar nicht lernen willst, suche zum Beispiel nach
`tag:AnkiLangs::Priority::3*` und setze die Karten aus (siehe [unten](#schreibung-oder-lesen-überspringen)).

**Hinweis**: Wenn du unseren Notizen eigene Schlagwörter gibst, entfernt sie eine Aktualisierung. Benutze stattdessen Markierungen (Flags, Strg+1 bis Strg+7).


## Arten von Karten

Die meisten AnkiLangs-Stapel haben vier Arten von Karten, die sich ergänzen:

### Aussprache
Du siehst das Wort in deiner Sprache und sagst es laut in der neuen Sprache. Achte auf die richtige Aussprache.

Beispiel: Du sprichst Deutsch und lernst Spanisch. Du siehst „das Auge“, denkst ein paar Sekunden nach und sagst laut „el ojo“, mit richtiger spanischer Aussprache.

### Hören
Du hörst das Wort in der neuen Sprache und erinnerst dich an die Bedeutung. Das trainiert dein Hörverstehen.

Beispiel: Du hörst „el ojo“, ohne einen Text zu sehen, und nach ein paar Sekunden fällt dir ein, dass es „das Auge“ bedeutet.

### Lesen
Du siehst das Wort in der neuen Sprache und erinnerst dich an die Bedeutung. Das trainiert dein Leseverstehen.

Beispiel: Du liest „el ojo“, und nach ein paar Sekunden fällt dir ein, dass es „das Auge“ bedeutet.

### Schreibung
Du siehst das Wort in deiner Sprache, hörst es in der neuen Sprache und buchstabierst es. Du kannst es auf Papier schreiben, nur im Kopf buchstabieren oder in den Handy-Apps von Anki die
Zeichenfläche benutzen.

Beispiel: Du liest „das Auge“ und hörst gleichzeitig „el ojo“. Nach ein paar Sekunden weißt du, wie man es schreibt: e-l-LEERZEICHEN-o-j-o.


## Schreibung oder Lesen überspringen

Nicht alle wollen alle vier Arten von Karten üben. Du kannst Arten aussetzen, die dich nicht interessieren. Vielleicht willst du vor allem sprechen und verstehen, oder du kennst die Schrift der
neuen Sprache noch nicht. Das alles kannst du später noch lernen!

**So setzt du eine Art von Karten aus:**

1. Öffne deinen Stapel in Anki
2. Klicke auf „Kartenverwaltung“ (Browse)
3. Wähle links den Stapel aus
4. Suche nach der Art der Karte (zum Beispiel `card:Spelling` oder `card:Reading`)
5. Wähle alle Karten aus (Strg+A / Cmd+A)
6. Klicke mit der rechten Maustaste und wähle das Aussetzen (Toggle Suspend), oder drücke Strg+J / Cmd+J

![Die Kartenverwaltung von Anki mit ausgewählten Spelling-Karten und dem Menü mit Toggle Suspend](../screenshots/suspend_card_types.png)

**Hinweis**: Du kannst die Karten später jederzeit wieder einschalten. Ausgesetzte Karten ändern nichts an deinem Fortschritt bei den anderen Arten.


## Stapel mit Minimalpaaren

Für Stapel mit Minimalpaaren gilt besonders:

- **Hör genau hin**: Achte auf die kleinen Unterschiede zwischen den Lauten
- **Sprich laut nach**: Sprich nach der Antwort beide Wörter
- **Spiel das Audio mehrmals ab**: so oft, wie du es brauchst
- **Übe regelmäßig**: Jeden Tag kurz ist besser als selten und lange
