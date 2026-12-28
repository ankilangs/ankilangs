---
title: "Conseils pour apprendre"
description: "Conseils pour apprendre une langue avec Anki : habitudes, options du paquet et les quatre types de cartes."
weight: 30
---

# Conseils pour apprendre

## Conseils pour étudier

- **Étudiez régulièrement** : un peu chaque jour vaut mieux que longtemps de temps en temps
- **Parlez à voix haute** : pour les cartes de prononciation, dites toujours la réponse à voix haute
- **Utilisez l’audio** : écoutez bien la prononciation sur toutes les cartes avec audio
- **Prenez votre temps** : essayez de vous souvenir avant de montrer la réponse
- **Soyez honnête** : choisissez « À revoir » si la réponse n’est pas venue vite


## Régler les options du paquet

N’apprenez pas trop de nouvelles cartes par jour, sinon cela devient vite trop. La valeur normale de 20 pour **Nouvelles cartes/jour** est un bon début.

Nous vous conseillons vivement d’activer l’**enfouissement** des cartes liées (en anglais, burying). Sinon, Anki peut vous demander la *lecture* d’un mot que vous venez de voir en
*prononciation*. C’est trop facile et nuit à la longue : quelques semaines plus tard, vous n’avez plus ce contexte et vous ne savez pas le mot. Vous ne l’avez pas non plus dans la vie réelle, quand vous lisez un mot.

![Les options d’enfouissement dans les options de paquet d’Anki](../screenshots/options_burying.png)

Activez aussi **FSRS** (Free Spaced Repetition Scheduler), qui calcule mieux les intervalles entre les révisions.

Le mieux est de ne pas imposer un ordre des cartes : dans la vraie vie, il faut se souvenir des mots sans contexte. Réglez l’ordre de collecte des nouvelles cartes (**New card gather order**) sur
« Deck, then random notes » et leur ordre de tri (**New card sort order**) sur « Random ».

La [documentation d’Anki](https://docs.ankiweb.net/) (en anglais) en dit plus sur les réglages.


## Apprendre d’abord les mots les plus importants

Dans les paquets de 625 mots, chaque mot a une étiquette qui dit à quel moment un débutant en a besoin :

| Étiquette | Sens | Mots |
|---|---|---|
| `AnkiLangs::Priority::1_Essential` | Se présenter, demander, manger, faire des achats et s’orienter | environ 165 |
| `AnkiLangs::Priority::2_Useful` | Vie quotidienne | environ 290 |
| `AnkiLangs::Priority::3_Later` | Peut s’apprendre à la fin | environ 175 |

**Pour apprendre d’abord les plus importants :**

1. Cliquez sur « Parcourir » (Browse) et cherchez `tag:AnkiLangs::Priority::1* is:new`
2. Sélectionnez toutes les cartes (Ctrl+A / Cmd+A)
3. Dans le menu « Cartes » (Cards), choisissez de changer la position (« Reposition... »). Position de départ : 0, pas : 1, et activez « Shift position of existing cards »
4. Dans les options du paquet, réglez **New card gather order** sur « Ascending position ». Laissez **New card sort order** sur « Random »

Plus tard, vous pouvez faire la même chose avec `2*`. Si vous ne voulez pas étudier un groupe, cherchez par exemple
`tag:AnkiLangs::Priority::3*` et suspendez les cartes (voir [plus bas](#sauter-lorthographe-ou-la-lecture)).

**Remarque** : si vous ajoutez vos propres étiquettes à nos notes, une mise à jour les enlève. Utilisez plutôt des drapeaux de couleur (flags, Ctrl+1 à Ctrl+7).


## Types de cartes

La plupart des paquets AnkiLangs ont quatre types de cartes qui se complètent :

### Prononciation
Vous voyez le mot dans votre langue et vous le dites à voix haute dans la nouvelle langue. Soignez la prononciation.

Exemple : vous parlez français et vous apprenez l’espagnol. Vous voyez « l’œil », vous réfléchissez quelques secondes et vous dites à voix haute « el ojo », avec une bonne prononciation espagnole.

### Écoute
Vous entendez le mot dans la nouvelle langue et vous vous souvenez de son sens. Cela entraîne la compréhension orale.

Exemple : vous entendez « el ojo » sans voir de texte et, quelques secondes plus tard, vous vous souvenez que cela veut dire « l’œil ».

### Lecture
Vous voyez le mot dans la nouvelle langue et vous vous souvenez de son sens. Cela entraîne la compréhension écrite.

Exemple : vous lisez « el ojo » et, quelques secondes plus tard, vous vous souvenez que cela veut dire « l’œil ».

### Orthographe
Vous voyez le mot dans votre langue, vous l’entendez dans la nouvelle langue et vous l’épelez. Vous pouvez l’écrire sur du papier, l’épeler dans votre tête ou utiliser le tableau blanc des applications Anki pour téléphone.

Exemple : vous lisez « l’œil » et vous entendez en même temps « el ojo ». Quelques secondes plus tard, vous savez comment cela s’écrit : e-l-ESPACE-o-j-o.


## Sauter l’orthographe ou la lecture

Tout le monde ne veut pas travailler les quatre types. Vous pouvez suspendre ceux qui ne vous intéressent pas. Vous voulez peut-être surtout parler et comprendre, ou vous ne connaissez pas encore
l’écriture de la nouvelle langue. Vous pourrez apprendre tout cela plus tard !

**Pour suspendre un type de cartes :**

1. Ouvrez votre paquet dans Anki
2. Cliquez sur « Parcourir » (Browse)
3. Choisissez le paquet dans la barre de gauche
4. Cherchez le type de carte (par exemple `card:Spelling` ou `card:Reading`)
5. Sélectionnez toutes les cartes (Ctrl+A / Cmd+A)
6. Faites un clic droit et choisissez de suspendre (Toggle Suspend), ou appuyez sur Ctrl+J / Cmd+J

![Le navigateur de cartes d’Anki avec des cartes Spelling sélectionnées et le menu avec Toggle Suspend](../screenshots/suspend_card_types.png)

**Remarque** : vous pouvez réactiver les cartes quand vous voulez. Les cartes suspendues ne changent rien à vos progrès dans les autres types.


## Paquets de paires minimales

Pour les paquets de paires minimales :

- **Écoutez attentivement** : faites attention aux petites différences entre les sons
- **Répétez à voix haute** : après la réponse, dites les deux mots
- **Écoutez l’audio plusieurs fois** : autant qu’il le faut
- **Travaillez régulièrement** : un court moment chaque jour vaut mieux que longtemps de temps en temps
