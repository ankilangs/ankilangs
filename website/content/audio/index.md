---
title: "Make Audio with al-tools"
description: "Step by step: make the missing audio of a language with a Google voice and send it to app.ankilangs.org."
weight: 46
---

# Make Audio with al-tools

`al-tools` is a program for the command line. With `al-tools audio`, a Google voice says all words that still have no audio, and the web app gets the files. You do not have to copy
anything.

```
app.ankilangs.org ── words without audio ─► al-tools ── text ───► Google
        ▲                                    │  ▲                   │
        └─────────── audio files ────────────┘  └───── speech ──────┘
```

**Is this the right way for you?**

- You want to record some words with your own voice: do it [in the web app](/app/listen#record-a-word). A good human recording is always better, and you need nothing on this page.
- You are a reviewer and a recording is wrong: mark it in the app. An admin makes a new one.
- You are an [admin](/app/admins) and many words need audio: read on.

## What you need

- An account as an **admin** in the web app. Only admins can make a key.
- A computer with Linux or macOS, or Windows with [WSL](https://learn.microsoft.com/windows/wsl/install)
- A Google account with a payment method. Google wants it also if you pay nothing.

You do the steps 1 to 3 only once.

## What does it cost?

Google counts the characters that you send. All words of one language in our list are only about **4,000 to 10,000 characters**.

| Voices | Free each month | Languages |
|---|---|---|
| Standard | 4 million characters | Arabic, Dutch, Hindi, Kannada, Marathi, Norwegian, Portuguese, Russian, Swedish, Tamil |
| Studio | 1 million characters | English, French, German, Spanish |
| Journey | Not in the price list | Italian |
| Gemini | Nothing is free, you pay a little for each word | Albanian, Farsi, and all languages with `--gemini` |

So for most languages, you pay nothing. This was right in December 2026: look at the [prices of Google](https://cloud.google.com/text-to-speech/pricing), and start with
`--limit 5`. A [budget](https://docs.cloud.google.com/billing/docs/how-to/budgets) sends you an e-mail when you spend more than you want. The usual budget only warns you: it does not stop the costs.

## 1. Install al-tools

1. Install [Git](https://git-scm.com/downloads) and [uv](https://docs.astral.sh/uv/getting-started/installation/). `uv` installs Python and everything else that `al-tools` needs.
2. Download AnkiLangs and go into the folder:

   ```bash
   git clone https://github.com/ankilangs/ankilangs
   cd ankilangs
   ```

3. Test it. You see a list of options:

   ```bash
   uv run al-tools audio --help
   ```

## 2. Prepare Google Cloud

1. Open the [Google Cloud Console](https://console.cloud.google.com/), and [create a project](https://console.cloud.google.com/projectcreate). Remember its **ID**, for example `my-audio-123456`.
2. [Activate billing](https://console.cloud.google.com/billing) for the project.
3. Activate the [Cloud Text-to-Speech API](https://console.cloud.google.com/apis/library/texttospeech.googleapis.com) for the project.
4. Install the [Google Cloud CLI](https://docs.cloud.google.com/sdk/docs/install).
5. Sign in. The browser opens for the second command. Write your own project ID:

   ```bash
   gcloud config set project my-audio-123456
   gcloud auth application-default login
   gcloud auth application-default set-quota-project my-audio-123456
   ```

**Only for Albanian, Farsi and `--gemini`:** also activate the [Agent Platform API](https://console.cloud.google.com/apis/library/aiplatform.googleapis.com), and give your account the role
`roles/aiplatform.user`. The owner of a project already has the necessary rights.

## 3. Make a key for the web app

![The place on the page Accounts where you make an API key](key.png "On the page “Accounts”, below the list of people.")

1. In the web app, open **Accounts** and go to **Your API keys**.
2. Write for what you need the key, for example "audio, laptop". Click **New key**.
3. Copy the key now. The app does not show it again.
4. Give it to `al-tools`. This command waits for the key. Paste it and press Enter. You do not see it, and it is not saved in the history of your terminal:

   ```bash
   read -rs AL_API_KEY && export AL_API_KEY
   ```

This is only for the current terminal window: repeat it in each new one.

> [!WARNING]
> With the key, a person can do almost everything that you can do in the app. Do not share it, and do not save it in a file in the project. You lost it?
> Delete it on the same page and make a new one.

## 4. Make the audio

First, make only a few files. `-l` is the language:

```bash
uv run al-tools audio -l es_es --limit 5
```

You see each word, and why it needs audio:

```
1 of 5: el invierno (missing)
2 of 5: la primavera (out of date)
3 of 5: la llave (marked)
…
Made 5 audio files. A reviewer can check them in the app now.
```

- **missing:** the word has no audio.
- **out of date:** somebody changed the text after the audio was made.
- **marked:** a reviewer said that the audio is wrong. The new audio has another voice, if there is one.

Listen to the new files in the [table](/app/table) of the app. Are they good? Then make all the others:

```bash
uv run al-tools audio -l es_es
```

There is one second between two files, so 300 words need some minutes. You can stop with Ctrl+C at any time. Each file is sent at once, and the next start goes on with the rest.

### Codes of the languages

| Code | Language | Code | Language |
|---|---|---|---|
| `ar_xa` | Arabic | `mr_in` | Marathi |
| `de_de` | German | `nb_no` | Norwegian |
| `en_us` | English | `nl_nl` | Dutch |
| `es_es` | Spanish | `pt_pt` | Portuguese |
| `fa_ir` | Farsi | `ru_ru` | Russian |
| `fr_fr` | French | `sq_al` | Albanian |
| `hi_in` | Hindi | `sv_se` | Swedish |
| `it_it` | Italian | `ta_in` | Tamil |
| `kn_in` | Kannada | | |

There is no voice for Latin.

### Only some words

| You want | Command |
|---|---|
| Everything that reviewers marked as wrong, in all languages | `uv run al-tools audio --marked` |
| The same in one language | `uv run al-tools audio -l de_de --marked` |
| One word that needs audio | `uv run al-tools audio -l de_de --word "der Hund"` |
| One word, also if its audio is not marked | `uv run al-tools audio -l de_de --word "der Hund" --force` |
| Two words | `uv run al-tools audio -l de_de --word "der Hund" --word "die Katze"` |
| Another kind of voice: Gemini | `uv run al-tools audio -l de_de --word "der Hund" --force --gemini` |

Write the word exactly as in the app, with its article. After `--force`, reviewers must check the audio again.

## 5. Let a person check it

A voice of Google often makes mistakes with single words: a wrong stress, or an English pronunciation. So new audio is always "not checked". Reviewers hear it in the
[review](/app/listen), and people who marked a word can hear it again.

The files are in the next version of the decks. You do not have to send anything to GitHub.

## The voice says a word wrong

Often, another voice is enough: use `--force`, or `--force --gemini`. If this does not help, tell the voice what to say. The text on the card does not change.

![The field for the text of the voice](voice.png "The window “New audio” of a word")

1. In the **Table**, click the name of the concept in the first column.
2. At the word, click **New audio**, and open **Audio from \`al-tools audio\`**.
3. Write into **Text for the voice** what the voice must read:

   | Problem | Text for the voice |
   |---|---|
   | Wrong stress in Russian | An accent (U+0301) after the vowel: `замо́к` (lock), `за́мок` (castle) |
   | The voice reads an abbreviation or a foreign word wrong | Another spelling that sounds right |
   | You need a pause or exact sounds | [SSML](https://docs.cloud.google.com/text-to-speech/docs/ssml), and select **This text is SSML**. Gemini cannot read it |

4. Click **Remove the audio, so that \`al-tools audio\` makes it again**.
5. Run `uv run al-tools audio -l ru_ru --word "замок"`.

Nothing helps? Then ask a person to [record the word](/app/listen#record-a-word).

## Try it without risk

You can test everything with a copy of the app on your own computer. For this, you also need `make`, [Node.js](https://nodejs.org/) 22 or later, and `ffmpeg`.

1. In the folder `ankilangs`, run `make dev`. Open the link for "Ada" in the text that you see. In your copy, you are an admin.
2. [Make a key](#3-make-a-key-for-the-web-app) there.
3. In a second terminal, go to the same folder and use your copy:

   ```bash
   read -rs AL_API_KEY && export AL_API_KEY
   export AL_APP_URL=http://localhost:8000
   uv run al-tools audio -l es_es --limit 3
   ```

Google counts these characters too. When you are ready, close this terminal, so that you do not send real work to your copy.

## If something does not work

If there is a long error message, read its last line first.

| Message | What to do |
|---|---|
| `Set AL_API_KEY` | The key is missing or wrong. Do [step 3](#3-make-a-key-for-the-web-app) again in this terminal |
| `No answer from https://…` | Check your connection, and the address in `AL_APP_URL` if you set one |
| `Your default credentials were not found` | Run `gcloud auth application-default login` |
| `… API has not been used in project … or it is disabled` | Activate the API ([step 2](#2-prepare-google-cloud)) and wait some minutes. Is the project in the message yours? If not, run the last command of step 2 |
| `This API method requires billing to be enabled` | Activate billing for the project |
| `Permission 'aiplatform.endpoints.predict' denied` | Your account needs the role `roles/aiplatform.user` |
| `429` or `Quota exceeded` | You were too fast. Wait a minute, then use `--delay 5` |
| `No new audio needed for: …` | The word has good audio. Mark it as wrong in the app, or use `--force` |
| `Not in the app: …` | Write the word exactly as in the app, with its article |
| `There are no voices for la_la` | There is no voice for this language. A person must record the words |
| `Gemini cannot read SSML` | Use this word without `--gemini` |

You cannot solve it? [Open an issue](https://github.com/ankilangs/ankilangs/issues/new/choose) or write to [info@ankilangs.org](mailto:info@ankilangs.org). Never send your key.
