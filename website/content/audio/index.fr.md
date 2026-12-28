---
title: "Créer l’audio avec al-tools"
description: "Pas à pas : créer l’audio qui manque à une langue avec une voix de Google et l’envoyer à app.ankilangs.org."
weight: 46
---

# Créer l’audio avec al-tools

`al-tools` est un programme pour la ligne de commande. Avec `al-tools audio`, une voix de Google dit tous les mots qui n’ont pas encore d’audio, et l’application web reçoit les fichiers.
Vous n’avez rien à copier.

```
app.ankilangs.org ── mots sans audio ──► al-tools ── texte ──► Google
        ▲                                 │  ▲                   │
        └───────── fichiers audio ────────┘  └────── voix ───────┘
```

**Est-ce ce qu’il vous faut ?**

- Vous voulez enregistrer quelques mots avec votre propre voix : faites-le [dans l’application web](/app/listen#enregistrer-un-mot). Un bon enregistrement humain est toujours meilleur, et vous n’avez besoin de rien sur cette page.
- Vous êtes relecteur et un audio est faux : marquez-le dans l’application. Un administrateur en crée un nouveau.
- Vous êtes [administrateur](/app/admins) et beaucoup de mots ont besoin d’un audio : continuez à lire.

## Ce qu’il vous faut

- Un compte d’**administrateur** dans l’application web. Seuls les administrateurs peuvent créer une clé.
- Un ordinateur avec Linux ou macOS, ou Windows avec [WSL](https://learn.microsoft.com/fr-fr/windows/wsl/install)
- Un compte Google avec un moyen de paiement. Google le demande même si vous ne payez rien.

Les étapes 1 à 3 ne sont à faire qu’une fois.

## Combien cela coûte-t-il ?

Google compte les caractères que vous envoyez. Tous les mots d’une langue de notre liste ne font ensemble que **4 000 à 10 000 caractères** environ.

| Voix | Gratuit chaque mois | Langues |
|---|---|---|
| Standard | 4 millions de caractères | Arabe, hindi, kannada, marathi, néerlandais, norvégien, portugais, russe, suédois, tamoul |
| Studio | 1 million de caractères | Allemand, anglais, espagnol, français |
| Journey | Absent de la liste des prix | Italien |
| Gemini | Rien n’est gratuit, chaque mot coûte un peu | Albanais, farsi et toutes les langues avec `--gemini` |

Pour la plupart des langues, vous ne payez donc rien. C’était ainsi en décembre 2026 : regardez les [prix de Google](https://cloud.google.com/text-to-speech/pricing) et commencez avec
`--limit 5`. Un [budget](https://docs.cloud.google.com/billing/docs/how-to/budgets) vous envoie un e-mail quand vous dépensez plus que prévu. Le budget normal avertit seulement, il n’arrête pas les dépenses.

## 1. Installer al-tools

1. Installez [Git](https://git-scm.com/downloads) et [uv](https://docs.astral.sh/uv/getting-started/installation/). `uv` installe Python et tout ce dont `al-tools` a besoin.
2. Téléchargez AnkiLangs et allez dans le dossier :

   ```bash
   git clone https://github.com/ankilangs/ankilangs
   cd ankilangs
   ```

3. Essayez-le. Vous voyez une liste d’options :

   ```bash
   uv run al-tools audio --help
   ```

## 2. Préparer Google Cloud

1. Ouvrez la [console Google Cloud](https://console.cloud.google.com/) et [créez un projet](https://console.cloud.google.com/projectcreate). Notez son **ID**, par exemple `my-audio-123456`.
2. [Activez la facturation](https://console.cloud.google.com/billing) du projet.
3. Activez la [Cloud Text-to-Speech API](https://console.cloud.google.com/apis/library/texttospeech.googleapis.com) pour le projet.
4. Installez la [Google Cloud CLI](https://docs.cloud.google.com/sdk/docs/install).
5. Connectez-vous. La deuxième commande ouvre le navigateur. Écrivez l’ID de votre projet :

   ```bash
   gcloud config set project my-audio-123456
   gcloud auth application-default login
   gcloud auth application-default set-quota-project my-audio-123456
   ```

**Seulement pour l’albanais, le farsi et `--gemini` :** activez aussi l’[Agent Platform API](https://console.cloud.google.com/apis/library/aiplatform.googleapis.com) et donnez à votre compte le rôle
`roles/aiplatform.user`. Le propriétaire du projet a déjà les droits nécessaires.

## 3. Créer une clé pour l’application web

![L’endroit de la page Accounts où l’on crée une clé d’API](key.png "Sur la page « Accounts », sous la liste des personnes")

1. Dans l’application web, ouvrez **Accounts** et allez à **Your API keys**.
2. Écrivez à quoi sert la clé, par exemple « audio, laptop ». Cliquez sur **New key**.
3. Copiez la clé maintenant. L’application ne la montre pas une deuxième fois.
4. Donnez-la à `al-tools`. Cette commande attend la clé. Collez-la et appuyez sur Entrée. Vous ne la voyez pas, et elle ne reste pas dans l’historique de votre terminal :

   ```bash
   read -rs AL_API_KEY && export AL_API_KEY
   ```

Cela ne vaut que pour cette fenêtre de terminal : recommencez dans chaque nouvelle fenêtre.

> [!WARNING]
> Avec la clé, on peut faire presque tout ce que vous pouvez faire dans l’application. Ne la partagez pas et ne l’enregistrez pas dans un fichier du projet. Vous l’avez perdue ? Supprimez-la sur la même page et créez-en une autre.

## 4. Créer l’audio

Créez d’abord seulement quelques fichiers. `-l` est la langue :

```bash
uv run al-tools audio -l es_es --limit 5
```

Vous voyez chaque mot et pourquoi il a besoin d’un audio :

```
1 of 5: el invierno (missing)
2 of 5: la primavera (out of date)
3 of 5: la llave (marked)
…
Made 5 audio files. A reviewer can check them in the app now.
```

- **missing :** le mot n’a pas d’audio.
- **out of date :** quelqu’un a modifié le texte après la création de l’audio.
- **marked :** un relecteur dit que l’audio est faux. Le nouvel audio a une autre voix, s’il y en a une.

Écoutez les nouveaux fichiers dans le [tableau](/app/table) de l’application. Ils sont bons ? Créez alors tous les autres :

```bash
uv run al-tools audio -l es_es
```

Il y a une seconde entre deux fichiers, donc 300 mots prennent quelques minutes. Vous pouvez arrêter quand vous voulez avec Ctrl+C. Chaque fichier est envoyé aussitôt, et la prochaine fois on continue avec le reste.

### Codes des langues

| Code | Langue | Code | Langue |
|---|---|---|---|
| `ar_xa` | Arabe | `mr_in` | Marathi |
| `de_de` | Allemand | `nb_no` | Norvégien |
| `en_us` | Anglais | `nl_nl` | Néerlandais |
| `es_es` | Espagnol | `pt_pt` | Portugais |
| `fa_ir` | Farsi | `ru_ru` | Russe |
| `fr_fr` | Français | `sq_al` | Albanais |
| `hi_in` | Hindi | `sv_se` | Suédois |
| `it_it` | Italien | `ta_in` | Tamoul |
| `kn_in` | Kannada | | |

Il n’y a pas de voix pour le latin.

### Seulement certains mots

| Vous voulez | Commande |
|---|---|
| Tout ce que les relecteurs ont marqué comme faux, dans toutes les langues | `uv run al-tools audio --marked` |
| La même chose dans une langue | `uv run al-tools audio -l fr_fr --marked` |
| Un mot qui a besoin d’un audio | `uv run al-tools audio -l fr_fr --word "le chien"` |
| Un mot, même si son audio n’est pas marqué | `uv run al-tools audio -l fr_fr --word "le chien" --force` |
| Deux mots | `uv run al-tools audio -l fr_fr --word "le chien" --word "le chat"` |
| Une autre sorte de voix : Gemini | `uv run al-tools audio -l fr_fr --word "le chien" --force --gemini` |

Écrivez le mot exactement comme dans l’application, avec son article. Après `--force`, les relecteurs doivent vérifier l’audio à nouveau.

## 5. Faire vérifier par une personne

Les voix de Google se trompent souvent sur des mots isolés : un mauvais accent ou une prononciation anglaise. Un nouvel audio compte donc toujours comme « non vérifié ». Les relecteurs l’entendent quand ils
[écoutent les mots](/app/listen), et celui qui a marqué un mot peut le réécouter.

Les fichiers sont dans la prochaine version des paquets. Vous n’avez rien à envoyer à GitHub.

## La voix prononce mal un mot

Souvent, une autre voix suffit : utilisez `--force` ou `--force --gemini`. Si cela n’aide pas, dites à la voix ce qu’elle doit dire. Le texte de la carte ne change pas.

![Le champ pour le texte de la voix](voice.png "La fenêtre « New audio » d’un mot")

1. Dans **Table**, cliquez sur le nom du concept, dans la première colonne.
2. À côté du mot, cliquez sur **New audio** et ouvrez **Audio from \`al-tools audio\`**.
3. Écrivez dans **Text for the voice** ce que la voix doit lire :

   | Problème | Texte pour la voix |
   |---|---|
   | Mauvais accent tonique en russe | Un accent (U+0301) après la voyelle : `замо́к` (serrure), `за́мок` (château) |
   | La voix lit mal une abréviation ou un mot étranger | Une autre orthographe qui sonne juste |
   | Il faut une pause ou des sons exacts | [SSML](https://docs.cloud.google.com/text-to-speech/docs/ssml), et choisissez **This text is SSML**. Gemini ne peut pas le lire |

4. Cliquez sur **Remove the audio, so that \`al-tools audio\` makes it again**.
5. Lancez `uv run al-tools audio -l ru_ru --word "замок"`.

Rien n’aide ? Demandez à une personne d’[enregistrer le mot](/app/listen#enregistrer-un-mot).

## Essayer sans risque

Vous pouvez tout tester avec une copie de l’application sur votre propre ordinateur. Il vous faut aussi `make`, [Node.js](https://nodejs.org/) 22 ou plus récent et `ffmpeg`.

1. Dans le dossier `ankilangs`, lancez `make dev`. Dans le texte qui apparaît, ouvrez le lien pour « Ada ». Dans votre copie, vous êtes administrateur.
2. [Créez-y une clé](#3-créer-une-clé-pour-lapplication-web).
3. Dans un deuxième terminal, allez dans le même dossier et utilisez votre copie :

   ```bash
   read -rs AL_API_KEY && export AL_API_KEY
   export AL_APP_URL=http://localhost:8000
   uv run al-tools audio -l es_es --limit 3
   ```

Google compte aussi ces caractères. Fermez ce terminal quand vous avez fini, pour que votre vrai travail n’aille pas dans la copie.

## Si quelque chose ne marche pas

Si le message d’erreur est long, lisez d’abord la dernière ligne.

| Message | Que faire |
|---|---|
| `Set AL_API_KEY` | La clé manque ou est fausse. Refaites l’[étape 3](#3-créer-une-clé-pour-lapplication-web) dans ce terminal |
| `No answer from https://…` | Vérifiez votre connexion, et l’adresse dans `AL_APP_URL` si vous en avez mis une |
| `Your default credentials were not found` | Lancez `gcloud auth application-default login` |
| `… API has not been used in project … or it is disabled` | Activez l’API ([étape 2](#2-préparer-google-cloud)) et attendez quelques minutes. Le projet du message est-il le vôtre ? Sinon, lancez la dernière commande de l’étape 2 |
| `This API method requires billing to be enabled` | Activez la facturation du projet |
| `Permission 'aiplatform.endpoints.predict' denied` | Votre compte a besoin du rôle `roles/aiplatform.user` |
| `429` ou `Quota exceeded` | Vous êtes allé trop vite. Attendez une minute et utilisez `--delay 5` |
| `No new audio needed for: …` | Le mot a un bon audio. Marquez-le comme faux dans l’application ou utilisez `--force` |
| `Not in the app: …` | Écrivez le mot exactement comme dans l’application, avec son article |
| `There are no voices for la_la` | Il n’y a pas de voix pour cette langue. Une personne doit enregistrer les mots |
| `Gemini cannot read SSML` | Utilisez ce mot sans `--gemini` |

Vous êtes bloqué ? [Ouvrez une issue](https://github.com/ankilangs/ankilangs/issues/new/choose) ou écrivez à [info@ankilangs.org](mailto:info@ankilangs.org). N’envoyez jamais votre clé.
