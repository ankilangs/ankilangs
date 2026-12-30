---
title: "Für Admins"
description: "Prüfer einladen, ihre Änderungen und Kommentare lesen und offene Aufgaben auf app.ankilangs.org finden."
weight: 60
bookHidden: true
old_addresses:
  - /de/audio/
---

# Für Admins

Admins betreuen die Prüfer und entscheiden, was Prüfer nicht entscheiden können. Die Seiten für Admins gibt es nur auf Englisch. Stell die App am besten auch auf Englisch: Dann sieht alles so aus wie hier.

Wie du die App auf einem eigenen Server betreibst, steht (auf Englisch) in [Host the web app](https://github.com/ankilangs/ankilangs/blob/main/docs/webapp-hosting.md).

## Einen Prüfer einladen

![Das Formular, um einen Prüfer einzuladen](invite.png)

1. Öffne **Accounts** und klicke auf **Invite a reviewer**.
2. Schreibe den Namen und wähle die Sprachen, die diese Person **sehr gut kann**. Sie kann alle Wörter dieser Sprachen ändern und bestätigen.
3. Klicke auf **Create the login link** und kopiere den Link. Die App zeigt ihn nicht noch einmal.
4. Schicke ihn der Person, und nur ihr. Er funktioniert 14 Tage lang.

Viele wissen nicht, wofür die App da ist, und denken an Anki. Schreib deshalb ein paar Worte dazu, zum Beispiel:

> Hallo! Hier ist dein Link, um die deutschen Wörter von AnkiLangs zu prüfen: *Link*
>
> Das ist nicht zum Lernen: Du hörst Wörter, die du kennst, und tippst die an, die falsch sind. So bekommen Lernende bessere Karten in Anki. Mehr dazu:
> https://ankilangs.org/de/app/

Der Link ist verloren oder zu alt? **New login link** macht einen neuen. **Cancel access** meldet die Person auf allen Geräten ab, ihre Änderungen bleiben.

## Die Änderungen lesen

![Die Liste der Änderungen](changes.png)

**Changes** zeigt, wer was geändert hat. Eine Korrektur von einem Prüfer gilt sofort als geprüft. Dies ist also der zweite Blick darauf. Hör dir neue Aufnahmen an und vergleiche den alten Text mit dem neuen.

- **Undo** nimmt eine Änderung zurück.
- Klicke auf den Namen einer Person, um nur ihre Änderungen zu sehen. Dort nimmt **Undo all** alle zurück.
- Änderungen einer Person ohne lange Pause stehen zusammen. Ihre Prüfungen sind eine Zeile, damit du die Korrekturen siehst. Klicke auf die Zeile, um sie zu öffnen.
- Mit den Listen oben siehst du nur eine Sprache, nur Korrekturen, nur Markierungen und Kommentare oder nur die Arbeit von Agenten.
- Mit Tastenkürzeln: `J` und `K` bewegen, `Leertaste` spielt das Audio ab, `O` öffnet die Karte, `X` macht die Änderung nach einer Rückfrage rückgängig, und `C` markiert alles bis hier als gelesen.
- **Mark all as read** blendet aus, was du schon gesehen hast. Nichts wird gelöscht.

## Offene Aufgaben finden

![Die Tabelle mit der Aufgabenliste für Kommentare](todo.png)

Der Filter in **Table** hat Aufgabenlisten. Die wichtigsten:

| Liste | Was zu tun ist |
|---|---|
| Comments | Ein Prüfer hat etwas geschrieben. Lies es im Fenster des Begriffs und schließe es |
| Audio marked by a reviewer, Audio out of date, Audio missing | [Neues Audio machen](https://github.com/ankilangs/ankilangs/blob/main/docs/audio.md) oder aufnehmen |
| Text marked by a reviewer | Den Text korrigieren oder beim Prüfer nachfragen |
| Hints missing | Zwei Karten haben dieselbe Frage. Schreibe einen Hinweis |
| Words missing | Eine Sprache hat noch kein Wort für einen Begriff |

**Next** springt zum nächsten offenen Wort der Liste.

## Einen Begriff ändern

Klicke in der ersten Spalte auf den Namen eines Begriffs. Das Fenster zeigt seine Wörter in allen Sprachen, die Hinweise und die Stapel. Du kannst ihn auch:

- mit **Split** teilen, wenn er zwei Bedeutungen hat, die zwei Karten brauchen
- mit **Merge** mit einem anderen zusammenlegen, wenn beide dasselbe bedeuten

Die Lernenden behalten in beiden Fällen ihren Fortschritt.

## Einen neuen Stapel erstellen

1. Öffne **Decks** und klicke auf **New deck**.
2. Wähle die Sprache, die die Lernenden sprechen, und die Sprache, die sie lernen.
3. Klicke auf **Create the deck**. Der Stapel hat die 625 Wörter, mit allen Wörtern und Aufnahmen, die es in der App schon gibt.

Der nächste Pull Request mit neuen Daten enthält die Dateien des Stapels und seine Seite auf der Website. Lies die Texte, bevor du ihn übernimmst.

## Das Feedback lesen

**Feedback** hat die Nachrichten von Menschen ohne Konto. Korrigiere die Karte, antworte, wenn sie eine Adresse angegeben haben, und lösche die Nachricht.

## Einen API-Schlüssel machen

`al-tools` braucht einen Schlüssel, um Audio an die App zu senden. Du machst ihn in deinem Profil: Klicke auf das Symbol oben rechts. Siehe [Audio mit al-tools machen](https://github.com/ankilangs/ankilangs/blob/main/docs/audio.md).

Für einen Agenten mit einer kleinen Aufgabe machst du einen Schlüssel mit der Rolle **Reviewer**, nur den nötigen Sprachen und einem Enddatum. Admin-Aufgaben kann er damit nicht machen.
