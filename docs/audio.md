# Make audio with al-tools

For admins of the web app. A Google voice says all words of a language that have no audio, and the app gets the files. For a few words, a
[recording in the app](https://ankilangs.org/app/listen/#record-a-word) is better.

You need Linux, macOS or [WSL](https://learn.microsoft.com/windows/wsl/install), and a Google account with a payment method. Most languages cost
nothing: one has only 4,000 to 10,000 characters, and [Google](https://cloud.google.com/text-to-speech/pricing) gives 1 to 4 million free each
month. Not free: Albanian, Farsi and all with `--gemini`.

## Prepare (only once)

1. Install [Git](https://git-scm.com/downloads), [uv](https://docs.astral.sh/uv/getting-started/installation/) and the
   [Google Cloud CLI](https://docs.cloud.google.com/sdk/docs/install). Then:

   ```bash
   git clone https://github.com/ankilangs/ankilangs
   cd ankilangs
   ```

2. [Create a Google Cloud project](https://console.cloud.google.com/projectcreate), [activate billing](https://console.cloud.google.com/billing) and
   the [Text-to-Speech API](https://console.cloud.google.com/apis/library/texttospeech.googleapis.com). For Albanian, Farsi and `--gemini`, also
   activate the [Agent Platform API](https://console.cloud.google.com/apis/library/aiplatform.googleapis.com), and give your account the role
   `roles/aiplatform.user`.

3. Sign in, with the ID of your project:

   ```bash
   gcloud config set project my-audio-123456
   gcloud auth application-default login
   gcloud auth application-default set-quota-project my-audio-123456
   ```

4. In the app, make a key: your profile (the icon at the top right), **New key**. **Reviewer** with the languages of the audio is enough. The app shows the key only once.
   What it does has your name, so do not share it or save it in the project.

## Make the audio

In each new terminal, enter the key first. You do not see it:

```bash
read -rs AL_API_KEY && export AL_API_KEY
```

Make a few files, listen to them in the table of the app, then make the others:

```bash
uv run al-tools audio -l es_es --limit 5
uv run al-tools audio -l es_es
```

You can stop with Ctrl+C at any time: the next start goes on with the rest. The codes of the languages are the file names in
[src/data/words](../src/data/words). There is no voice for Latin.

| You want | Options |
|---|---|
| Only what reviewers marked as wrong, in all languages | `--marked` |
| One word that needs audio, written as in the app | `-l de_de --word "der Hund"` |
| Another voice for a word, also if nobody marked it | `-l de_de --word "der Hund" --force` |
| A Gemini voice | `--gemini` |

New audio is "not checked" until a reviewer hears it. It is in the next version of the decks.

## The voice says a word wrong

Try another voice with `--force`, or `--force --gemini`. If this does not help, tell the voice what to say:

1. In the **Table**, open the concept, click **New audio** at the word and open **Audio from `al-tools audio`**.
2. Write into **Text for the voice** what the voice must read. For a wrong stress in Russian, put an accent (U+0301) after the vowel: `замо́к`.
   Another spelling or [SSML](https://docs.cloud.google.com/text-to-speech/docs/ssml) is also possible.
3. Click **Remove the audio, so that `al-tools audio` makes it again**, and run the command again.

## Problems

| Message | What to do |
|---|---|
| `Set AL_API_KEY` | Enter the key again in this terminal, or make a new one if it is too old |
| `this is not a language of the API key` | Make a key with this language |
| `Your default credentials were not found` | `gcloud auth application-default login` |
| `… API has not been used in project …` | Activate the API and wait some minutes. If it is not your project, do `set-quota-project` again |
| `Permission 'aiplatform.endpoints.predict' denied` | Your account needs the role `roles/aiplatform.user` |
| `429` or `Quota exceeded` | Wait a minute, then use `--delay 5` |

To try everything without risk, use the app on your own computer (`make dev`) and `export AL_APP_URL=http://localhost:8000`.
