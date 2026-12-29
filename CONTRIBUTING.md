# How to contribute to AnkiLangs

Thank you for your interest in improving AnkiLangs! This guide is for non-technical contributors who want to help improve translations, audio, and other content.

If you're comfortable with technical tools and want to set up the full development environment, see the [technical documentation](docs/development.md).

## Quick Navigation

- [Corrections and Reviews](#corrections-and-reviews) - Fix mistakes, or review a whole language
- [New Decks](#new-decks) - Ask for a deck that we do not have yet
- [Contributing Audio](#contributing-audio) - Record or improve audio files
- [Learning Hints](docs/learning-hints.md) - Add hints for ambiguous words
- [Sending Your Changes](#send-a-pull-request) - How to submit your contributions

Nomenclature:
* **Source language:** The (native) language that the learner already speaks (fluently).
* **Target language:** The new language that the learner wants to learn.
* If you see "EN to FR" or "from EN to FR" then EN (English) is the source language and FR (French) is the target language.

## Corrections and Reviews

All words, IPA, hints and recordings are in a web app, [app.ankilangs.org](https://app.ankilangs.org), that works on a phone and on a computer. You listen to the words of
your language, mark what is wrong and correct it. You can stop at any time, a part of a language helps too.

**Write to [info@ankilangs.org](mailto:info@ankilangs.org)** and say which language you speak. We send you a link to sign in.
The [guide to the web app](https://ankilangs.org/app/) explains what it is for and how it works, with screenshots.

You found only one mistake? Then [report it in the app](https://ankilangs.org/app/report/), without an account.

Please do not change the files in `src/data/words/` and `src/data/decks/`: they are a copy, and the next update replaces them.

## New Decks

You want a deck for two languages that we do not have yet? [Open an issue](https://github.com/ankilangs/ankilangs/issues/new/choose) or write to
[info@ankilangs.org](mailto:info@ankilangs.org). An admin makes the deck in the web app, with all words that exist already. Then you can add and
check words and hints there.

Please do not send a pull request with a new deck: the app must have it first.

## Contributing Audio

In the app, you can record a word directly in the browser. For many words at once, please contact us: we can use a file sharing service.

### Audio Recording Guidelines

#### Physical Setup
- Use the best microphone available
- Find a quiet, noise-free environment

#### Recording
- Record a bit of silence at the beginning (helps remove background noise)
- Speak slowly but pronounce words naturally
- Leave breaks between words to help with audio editing

#### File Format
If possible, aim for:
- 44100 Hz sample rate
- 16 bit bit depth
- Format preference: FLAC > WAV > OGG Vorbis > MP3

## Send a Pull Request

For changes of the code, templates or documents, send a pull request (PR) as documented [here](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request-from-a-fork).

**Never used Git or GitHub?** No problem! Send your edited files via [email](mailto:info@ankilangs.org) instead.

## Licensing

Any content you contribute must be licensed under a compatible open source license, such as [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.en).

Requirements:
- You must be the original author, OR
- You must clearly state the original source and licensing terms

**Copyrighted content cannot be accepted.**

Not sure what this means? Check out https://choosealicense.com/

### Where to find pictures

The license of each picture must allow everybody to share and change it, also for money: public domain, CC0, CC BY or CC BY-SA.
Licenses with NC (not commercial) or ND (no changes) do not fit.

| Source | License |
|---|---|
| [Openverse](https://openverse.org/) | Searches many sites. Filter by license |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Different for each picture, mostly fine |
| [NASA](https://www.nasa.gov/nasa-brand-center/images-and-media/) | Mostly public domain. Not the logos |
| [The Met](https://www.metmuseum.org/art/collection) | CC0 if marked "Open Access" |
| [OpenMoji](https://openmoji.org/) | CC BY-SA 4.0. Simple drawings in one style |
| [Openclipart](https://openclipart.org/) | CC0 |

**Take care with Pixabay, Pexels and Unsplash:** free to use, but with their own licenses, which are not Creative Commons and
limit sharing of the pictures. Always read the license on the page of the picture, and send us that link together with the name
of the author and the license.
