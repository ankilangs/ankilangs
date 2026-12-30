---
title: "Pour les administrateurs"
description: "Inviter des relecteurs, lire leurs modifications et leurs commentaires, et trouver les tâches ouvertes sur app.ankilangs.org."
weight: 60
bookHidden: true
old_addresses:
  - /fr/audio/
---

# Pour les administrateurs

Les administrateurs s’occupent des relecteurs et décident ce qu’un relecteur ne peut pas décider. Leurs pages n’existent qu’en anglais. Le mieux est de mettre aussi l’application en anglais : tout ressemble alors à ce que vous voyez ici.

Pour installer l’application sur votre propre serveur, voyez (en anglais) [Host the web app](https://github.com/ankilangs/ankilangs/blob/main/docs/webapp-hosting.md).

## Inviter un relecteur

![Le formulaire pour inviter un relecteur](invite.png)

1. Ouvrez **Accounts** et cliquez sur **Invite a reviewer**.
2. Écrivez le nom et choisissez les langues que cette personne **connaît très bien**. Elle pourra modifier et confirmer tous les mots de ces langues.
3. Cliquez sur **Create the login link** et copiez le lien. L’application ne le montre pas une deuxième fois.
4. Envoyez-le à cette personne, et à personne d’autre. Il fonctionne pendant 14 jours.

Beaucoup de gens ne savent pas à quoi sert l’application et pensent à Anki. Ajoutez donc quelques mots, par exemple :

> Bonjour ! Voici votre lien pour vérifier les mots français d’AnkiLangs : *lien*
>
> Ce n’est pas pour apprendre : vous entendez des mots que vous connaissez, et vous touchez ceux qui sont faux. Ainsi, ceux qui apprennent ont de meilleures cartes dans Anki. En savoir plus :
> https://ankilangs.org/fr/app/

Le lien est perdu ou trop vieux ? **New login link** en crée un nouveau. **Cancel access** déconnecte la personne de tous ses appareils ; ses modifications restent.

## Lire les modifications

![La liste des modifications](changes.png)

**Changes** montre qui a modifié quoi. La correction d’un relecteur compte aussitôt comme vérifiée : c’est donc ici le deuxième regard. Écoutez les nouveaux enregistrements et comparez l’ancien texte avec le nouveau.

- **Undo** annule une modification.
- Cliquez sur le nom d’une personne pour ne voir que ses modifications. **Undo all** y annule tout.
- Les modifications d’une personne sans longue pause sont ensemble. Ses vérifications tiennent en une ligne, pour que vous voyiez les corrections. Cliquez sur la ligne pour l’ouvrir.
- Les listes du haut ne montrent qu’une langue, que les corrections, que les marques et commentaires ou que le travail des agents.
- Avec les raccourcis : `J` et `K` déplacent, `Espace` joue l’audio, `O` ouvre la carte, `X` annule la modification après une question et `C` marque tout comme lu jusqu’ici.
- **Mark all as read** cache les modifications que vous avez vues. Rien n’est supprimé.

## Trouver les tâches ouvertes

![Le tableau avec la liste des commentaires à traiter](todo.png)

Le filtre de **Table** a des listes de tâches. Les plus importantes :

| Liste | À faire |
|---|---|
| Comments | Un relecteur a écrit quelque chose. Lisez-le dans la fenêtre du concept et fermez-le |
| Audio marked by a reviewer, Audio out of date, Audio missing | [Créer un nouvel audio](https://github.com/ankilangs/ankilangs/blob/main/docs/audio.md) ou l’enregistrer |
| Text marked by a reviewer | Corriger le texte ou demander au relecteur |
| Hints missing | Deux cartes ont la même question. Écrivez un indice |
| Words missing | Une langue n’a pas encore de mot pour un concept |

**Next** passe au prochain mot ouvert de la liste.

## Modifier un concept

Cliquez sur le nom d’un concept dans la première colonne. La fenêtre montre ses mots dans toutes les langues, les indices et les paquets. Vous pouvez aussi :

- le séparer avec **Split**, s’il a deux sens qui demandent deux cartes
- le fusionner avec un autre avec **Merge**, si les deux veulent dire la même chose

Dans les deux cas, ceux qui apprennent gardent leurs progrès.

## Créer un nouveau paquet

1. Ouvrez **Decks** et cliquez sur **New deck**.
2. Choisissez la langue que parlent les apprenants et la langue qu’ils apprennent.
3. Cliquez sur **Create the deck**. Le paquet contient les 625 mots, avec tous les mots et l’audio que l’application a déjà.

La prochaine pull request avec de nouvelles données contient les fichiers du paquet et sa page sur le site. Lisez les textes avant de l’accepter.

## Lire les commentaires du public

**Feedback** a les messages des personnes sans compte. Corrigez la carte, répondez si elles ont laissé une adresse, et supprimez le message.

## Créer une clé d’API

`al-tools` a besoin d’une clé pour envoyer l’audio à l’application. Vous la créez dans votre profil : cliquez sur l’icône en haut à droite. Voyez [Créer l’audio avec al-tools](https://github.com/ankilangs/ankilangs/blob/main/docs/audio.md).

Pour un agent avec une petite tâche, créez une clé avec le rôle **Reviewer**, seulement les langues nécessaires et une date de fin. Elle ne permet pas le travail d’un administrateur.
