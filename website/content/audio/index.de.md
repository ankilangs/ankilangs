---
title: "Audio mit al-tools machen"
description: "Schritt für Schritt: das fehlende Audio einer Sprache mit einer Google-Stimme machen und an app.ankilangs.org senden."
weight: 46
---

# Audio mit al-tools machen

`al-tools` ist ein Programm für die Kommandozeile. Mit `al-tools audio` spricht eine Google-Stimme alle Wörter, die noch kein Audio haben, und die Web-App bekommt die Dateien. Du musst
nichts kopieren.

```
app.ankilangs.org ── Wörter ohne Audio ──► al-tools ── Text ───► Google
        ▲                                   │  ▲                   │
        └──────────── Audiodateien ─────────┘  └───── Sprache ─────┘
```

**Ist das der richtige Weg für dich?**

- Du willst einige Wörter mit deiner eigenen Stimme aufnehmen: Mach das [in der Web-App](/app/listen#ein-wort-aufnehmen). Die gute Aufnahme eines Menschen ist immer besser, und du brauchst nichts von dieser Seite.
- Du bist Prüfer, und eine Aufnahme ist falsch: Markiere sie in der App. Ein Admin macht eine neue.
- Du bist [Admin](/app/admins), und viele Wörter brauchen Audio: Lies weiter.

## Was du brauchst

- Ein Konto als **Admin** in der Web-App. Nur Admins können einen Schlüssel machen.
- Einen Computer mit Linux oder macOS, oder Windows mit [WSL](https://learn.microsoft.com/de-de/windows/wsl/install)
- Ein Google-Konto mit einer Zahlungsmethode. Google verlangt sie auch, wenn du nichts bezahlst.

Die Schritte 1 bis 3 machst du nur einmal.

## Was kostet es?

Google zählt die Zeichen, die du sendest. Alle Wörter einer Sprache in unserer Liste haben zusammen nur etwa **4.000 bis 10.000 Zeichen**.

| Stimmen | Jeden Monat kostenlos | Sprachen |
|---|---|---|
| Standard | 4 Millionen Zeichen | Arabisch, Hindi, Kannada, Marathi, Niederländisch, Norwegisch, Portugiesisch, Russisch, Schwedisch, Tamil |
| Studio | 1 Million Zeichen | Deutsch, Englisch, Französisch, Spanisch |
| Journey | Steht nicht in der Preisliste | Italienisch |
| Gemini | Nichts ist kostenlos, jedes Wort kostet ein wenig | Albanisch, Farsi und alle Sprachen mit `--gemini` |

Für die meisten Sprachen bezahlst du also nichts. Das war der Stand im Dezember 2026: Sieh dir die [Preise von Google](https://cloud.google.com/text-to-speech/pricing) an, und fang mit
`--limit 5` an. Ein [Budget](https://docs.cloud.google.com/billing/docs/how-to/budgets) schickt dir eine E-Mail, wenn du mehr ausgibst, als du willst. Das normale Budget warnt nur, es stoppt die Kosten nicht.

## 1. al-tools installieren

1. Installiere [Git](https://git-scm.com/downloads) und [uv](https://docs.astral.sh/uv/getting-started/installation/). `uv` installiert Python und alles andere, was `al-tools` braucht.
2. Lade AnkiLangs herunter und wechsle in den Ordner:

   ```bash
   git clone https://github.com/ankilangs/ankilangs
   cd ankilangs
   ```

3. Probiere es aus. Du siehst eine Liste der Optionen:

   ```bash
   uv run al-tools audio --help
   ```

## 2. Google Cloud vorbereiten

1. Öffne die [Google Cloud Console](https://console.cloud.google.com/) und [erstelle ein Projekt](https://console.cloud.google.com/projectcreate). Merke dir seine **ID**, zum Beispiel `my-audio-123456`.
2. [Aktiviere die Abrechnung](https://console.cloud.google.com/billing) für das Projekt.
3. Aktiviere die [Cloud Text-to-Speech API](https://console.cloud.google.com/apis/library/texttospeech.googleapis.com) für das Projekt.
4. Installiere die [Google Cloud CLI](https://docs.cloud.google.com/sdk/docs/install).
5. Melde dich an. Beim zweiten Befehl öffnet sich der Browser. Schreibe deine eigene Projekt-ID:

   ```bash
   gcloud config set project my-audio-123456
   gcloud auth application-default login
   gcloud auth application-default set-quota-project my-audio-123456
   ```

**Nur für Albanisch, Farsi und `--gemini`:** Aktiviere auch die [Agent Platform API](https://console.cloud.google.com/apis/library/aiplatform.googleapis.com) und gib deinem Konto die Rolle
`roles/aiplatform.user`. Wem das Projekt gehört, der hat die nötigen Rechte schon.

## 3. Einen Schlüssel für die Web-App machen

![Die Stelle auf der Seite Accounts, an der du einen API-Schlüssel machst](key.png "Auf der Seite „Accounts“, unter der Liste der Personen")

1. Öffne in der Web-App **Accounts** und geh zu **Your API keys**.
2. Schreibe, wofür du den Schlüssel brauchst, zum Beispiel „audio, laptop“. Klicke auf **New key**.
3. Kopiere den Schlüssel jetzt. Die App zeigt ihn nicht noch einmal.
4. Gib ihn `al-tools`. Dieser Befehl wartet auf den Schlüssel. Füge ihn ein und drücke Enter. Du siehst ihn nicht, und er landet nicht im Verlauf deines Terminals:

   ```bash
   read -rs AL_API_KEY && export AL_API_KEY
   ```

Das gilt nur für dieses Terminalfenster: Wiederhole es in jedem neuen.

> [!WARNING]
> Mit dem Schlüssel kann jemand fast alles tun, was du in der App tun kannst. Gib ihn nicht weiter und speichere ihn nicht in einer Datei im Projekt. Du hast ihn verloren?
> Lösche ihn auf derselben Seite und mach einen neuen.

## 4. Das Audio machen

Mach zuerst nur ein paar Dateien. `-l` ist die Sprache:

```bash
uv run al-tools audio -l es_es --limit 5
```

Du siehst jedes Wort und warum es Audio braucht:

```
1 of 5: el invierno (missing)
2 of 5: la primavera (out of date)
3 of 5: la llave (marked)
…
Made 5 audio files. A reviewer can check them in the app now.
```

- **missing:** Das Wort hat kein Audio.
- **out of date:** Jemand hat den Text geändert, nachdem das Audio gemacht wurde.
- **marked:** Ein Prüfer sagt, dass das Audio falsch ist. Das neue Audio hat eine andere Stimme, falls es eine gibt.

Hör dir die neuen Dateien in der [Tabelle](/app/table) der App an. Sind sie gut? Dann mach alle anderen:

```bash
uv run al-tools audio -l es_es
```

Zwischen zwei Dateien liegt eine Sekunde, 300 Wörter brauchen also einige Minuten. Mit Strg+C kannst du jederzeit abbrechen. Jede Datei wird sofort gesendet, und beim nächsten Start geht es mit dem Rest weiter.

### Codes der Sprachen

| Code | Sprache | Code | Sprache |
|---|---|---|---|
| `ar_xa` | Arabisch | `mr_in` | Marathi |
| `de_de` | Deutsch | `nb_no` | Norwegisch |
| `en_us` | Englisch | `nl_nl` | Niederländisch |
| `es_es` | Spanisch | `pt_pt` | Portugiesisch |
| `fa_ir` | Farsi | `ru_ru` | Russisch |
| `fr_fr` | Französisch | `sq_al` | Albanisch |
| `hi_in` | Hindi | `sv_se` | Schwedisch |
| `it_it` | Italienisch | `ta_in` | Tamil |
| `kn_in` | Kannada | | |

Für Latein gibt es keine Stimme.

### Nur bestimmte Wörter

| Du willst | Befehl |
|---|---|
| Alles, was Prüfer als falsch markiert haben, in allen Sprachen | `uv run al-tools audio --marked` |
| Dasselbe in einer Sprache | `uv run al-tools audio -l de_de --marked` |
| Ein Wort, das Audio braucht | `uv run al-tools audio -l de_de --word "der Hund"` |
| Ein Wort, auch wenn sein Audio nicht markiert ist | `uv run al-tools audio -l de_de --word "der Hund" --force` |
| Zwei Wörter | `uv run al-tools audio -l de_de --word "der Hund" --word "die Katze"` |
| Eine andere Art von Stimme: Gemini | `uv run al-tools audio -l de_de --word "der Hund" --force --gemini` |

Schreibe das Wort genau wie in der App, mit Artikel. Nach `--force` müssen Prüfer das Audio neu prüfen.

## 5. Einen Menschen prüfen lassen

Google-Stimmen machen bei einzelnen Wörtern oft Fehler: eine falsche Betonung oder eine englische Aussprache. Deshalb gilt neues Audio immer als „nicht geprüft“. Prüfer hören es beim
[Anhören der Wörter](/app/listen), und wer ein Wort markiert hat, kann es noch einmal hören.

Die Dateien sind in der nächsten Version der Stapel. Du musst nichts an GitHub senden.

## Die Stimme spricht ein Wort falsch aus

Oft reicht eine andere Stimme: Nimm `--force` oder `--force --gemini`. Hilft das nicht, sag der Stimme, was sie sprechen soll. Der Text auf der Karte ändert sich nicht.

![Das Feld für den Text der Stimme](voice.png "Das Fenster „New audio“ eines Wortes")

1. Klicke in **Table** auf den Namen des Begriffs in der ersten Spalte.
2. Klicke beim Wort auf **New audio** und öffne **Audio from \`al-tools audio\`**.
3. Schreibe in **Text for the voice**, was die Stimme lesen soll:

   | Problem | Text für die Stimme |
   |---|---|
   | Falsche Betonung auf Russisch | Ein Akzent (U+0301) nach dem Vokal: `замо́к` (Schloss an der Tür), `за́мок` (Burg) |
   | Die Stimme liest eine Abkürzung oder ein Fremdwort falsch | Eine andere Schreibung, die richtig klingt |
   | Du brauchst eine Pause oder genaue Laute | [SSML](https://docs.cloud.google.com/text-to-speech/docs/ssml), und wähle **This text is SSML**. Gemini kann es nicht lesen |

4. Klicke auf **Remove the audio, so that \`al-tools audio\` makes it again**.
5. Starte `uv run al-tools audio -l ru_ru --word "замок"`.

Nichts hilft? Dann bitte einen Menschen, [das Wort aufzunehmen](/app/listen#ein-wort-aufnehmen).

## Ohne Risiko ausprobieren

Du kannst alles mit einer Kopie der App auf deinem eigenen Computer testen. Dafür brauchst du auch `make`, [Node.js](https://nodejs.org/) ab Version 22 und `ffmpeg`.

1. Starte im Ordner `ankilangs` den Befehl `make dev`. Öffne aus dem Text, der erscheint, den Link für „Ada“. In deiner Kopie bist du Admin.
2. [Mach dort einen Schlüssel](#3-einen-schlüssel-für-die-web-app-machen).
3. Wechsle in einem zweiten Terminal in denselben Ordner und benutze deine Kopie:

   ```bash
   read -rs AL_API_KEY && export AL_API_KEY
   export AL_APP_URL=http://localhost:8000
   uv run al-tools audio -l es_es --limit 3
   ```

Google zählt auch diese Zeichen. Schließe dieses Terminal, wenn du fertig bist, damit deine echte Arbeit nicht in der Kopie landet.

## Wenn etwas nicht funktioniert

Bei einer langen Fehlermeldung lies zuerst die letzte Zeile.

| Meldung | Was du tun kannst |
|---|---|
| `Set AL_API_KEY` | Der Schlüssel fehlt oder ist falsch. Mach in diesem Terminal noch einmal [Schritt 3](#3-einen-schlüssel-für-die-web-app-machen) |
| `No answer from https://…` | Prüfe deine Verbindung und die Adresse in `AL_APP_URL`, falls du eine gesetzt hast |
| `Your default credentials were not found` | Starte `gcloud auth application-default login` |
| `… API has not been used in project … or it is disabled` | Aktiviere die API ([Schritt 2](#2-google-cloud-vorbereiten)) und warte einige Minuten. Ist das Projekt in der Meldung deins? Wenn nicht, starte den letzten Befehl von Schritt 2 |
| `This API method requires billing to be enabled` | Aktiviere die Abrechnung für das Projekt |
| `Permission 'aiplatform.endpoints.predict' denied` | Dein Konto braucht die Rolle `roles/aiplatform.user` |
| `429` oder `Quota exceeded` | Du warst zu schnell. Warte eine Minute und nimm dann `--delay 5` |
| `No new audio needed for: …` | Das Wort hat gutes Audio. Markiere es in der App als falsch oder nimm `--force` |
| `Not in the app: …` | Schreibe das Wort genau wie in der App, mit Artikel |
| `There are no voices for la_la` | Für diese Sprache gibt es keine Stimme. Ein Mensch muss die Wörter aufnehmen |
| `Gemini cannot read SSML` | Nimm dieses Wort ohne `--gemini` |

Du kommst nicht weiter? [Öffne ein Issue](https://github.com/ankilangs/ankilangs/issues/new/choose) oder schreib an [info@ankilangs.org](mailto:info@ankilangs.org). Schick nie deinen Schlüssel mit.
