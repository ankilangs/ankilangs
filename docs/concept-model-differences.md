# Differences of the Decks with the Concept Model

Written by `al-tools report-differences`. It compares each note that is built from the CSV
files today with the note from the card rules ([ADR-007](adr-007-concept-model.md)). All
GUIDs stay. A difference that no rule explains is an error.

| Rule | Cards | Why |
|---|---|---|
| Merged | 153 | Two concepts with the same words in both languages are one note, without a hint (rule 2). Learners keep the old second note, it only gets no updates. |
| New hint | 43 | The card had no hint, but another card has the same question (rule 5). The text is the explanation of the concept. |
| Hint in another language | 20 | The hint was in English in a deck for speakers of another language. Now it is the explanation in their language. |
| Audio | 255 | The same word had two recordings, the first one stays. |

## Import

### Same text, different IPA (11)

Each is two or more words now. Most are only two spellings of the same sound. An admin can connect their concepts to one word.

- de_de: die Erde
- de_de: der Boden
- es_es: el suelo
- es_es: el cerdo
- fa_ir: نه
- fr_fr: le billet
- pt_pt: mau
- pt_pt: o chão
- pt_pt: o quarto
- sq_al: ora
- sq_al: mëngjesi

### Texts with several words (70)

Not split by the import. An admin splits them with the to-do list.

- de_de: der Schauspieler / die Schauspielerin
- de_de: der Erwachsene / die Erwachsene
- de_de: der Künstler / die Künstlerin
- de_de: der Autor / die Autorin
- de_de: der Arzt / die Ärztin
- de_de: der Freund / die Freundin
- de_de: der Anwalt / die Anwältin
- de_de: der Manager / die Managerin
- de_de: der Nachbar / die Nachbarin
- de_de: der Patient / die Patientin
- de_de: der Spieler / die Spielerin
- de_de: die Tasche; die Hosentasche
- de_de: der Präsident / die Präsidentin
- de_de: der Priester / die Priesterin
- de_de: der Reporter / die Reporterin
- de_de: der Sekretär / die Sekretärin
- de_de: der Soldat / die Soldatin
- de_de: der Student / die Studentin
- de_de: der Lehrer / die Lehrerin
- de_de: die Fahrkarte / die Eintrittskarte
- de_de: der Kellner / die Kellnerin
- en_us: big / large
- en_us: small / little
- en_us: to mix / to stir
- en_us: to speak / to say
- es_es: primero / primera
- es_es: eso / esto
- es_es: el barco; el bote
- es_es: la tarde / la noche
- es_es: el barco; el buque
- es_es: el billete / la entrada
- es_es: el pueblo; la ciudad pequeña
- es_es: tercero / tercera
- es_es: hablar / decir
- fr_fr: l'acteur / l'actrice
- fr_fr: l'auteur / l'autrice
- fr_fr: le médecin / la médecin
- fr_fr: le fan / la fan
- fr_fr: l'ami / l'amie
- fr_fr: l'avocat / l'avocate
- fr_fr: le directeur / la directrice
- fr_fr: le voisin / la voisine
- fr_fr: le patient / la patiente
- fr_fr: le joueur / la joueuse
- fr_fr: le président / la présidente
- fr_fr: le journaliste / la journaliste
- fr_fr: le secrétaire / la secrétaire
- fr_fr: le soldat / la soldate
- fr_fr: l'étudiant / l'étudiante
- fr_fr: le professeur / la professeure
- fr_fr: le serveur / la serveuse
- it_it: l'attore / l'attrice
- it_it: l'autore / l'autrice
- it_it: il bambino / la bambina
- it_it: il paese; la nazione
- it_it: il dottore / la dottoressa
- it_it: il tifoso / la tifosa
- it_it: l'amico / l'amica
- it_it: il direttore / la direttrice
- it_it: il vicino / la vicina
- it_it: il paziente / la paziente
- it_it: il giocatore / la giocatrice
- it_it: il presidente / la presidente
- it_it: il giornalista / la giornalista
- it_it: il segretario / la segretaria
- it_it: il soldato / la soldata
- it_it: lo studente / la studentessa
- it_it: la cittadina; il paese
- it_it: il cameriere / la cameriera
- pt_pt: o ator / a atriz

### Hints in another language (28)

English hints in decks for speakers of another language. They are not used as an explanation. They stay on the card only if there is no explanation.

- de_to_la_625: female: gender
- de_to_la_625: heaven: religious place
- de_to_la_625: high: elevation
- de_to_la_625: hot: very hot
- de_to_la_625: loud: high volume
- de_to_la_625: short [opposite of "long"]: not long
- de_to_la_625: short [opposite of "tall"]: not tall
- de_to_la_625: sport: athletic activity
- de_to_la_625: tall: height of person
- de_to_la_625: the afternoon: time of day
- de_to_la_625: the bedroom: for sleeping
- de_to_la_625: the boat: smaller vessel
- de_to_la_625: the card: playing or credit
- de_to_la_625: the day: 24 hours
- de_to_la_625: the foot: body part
- de_to_la_625: the foot [measurement]: unit of measurement
- de_to_la_625: the ground: earth surface
- de_to_la_625: the hand: body part
- de_to_la_625: the instrument: musical
- de_to_la_625: the paper: for writing
- de_to_la_625: the ship: larger vessel
- de_to_la_625: the south: direction
- de_to_la_625: the tool: for work
- de_to_la_625: the woman: adult female
- de_to_la_625: to hear: passive
- de_to_la_625: to listen: active
- de_to_la_625: warm: moderately hot
- es_to_de_625: they: plural

## de_to_en_625 (13)

**Merged** (6)

- alt ↔ old: old [opposite of "new"], old [opposite of "young"]
- alt ↔ old: nicht neu → (none) (Pronunciation)
- alt ↔ old: nicht neu → (none) (Listening)
- alt ↔ old: nicht neu → (none) (Reading)
- der Fuß ↔ the foot: the foot, the foot [measurement]
- der Fuß ↔ the foot: Körperteil → (none) (Pronunciation)

**Audio** (7)

- leicht ↔ light: [sound:al_en_us_light_opposite_of_heavy.mp3] → [sound:al_en_us_light_opposite_of_dark.mp3]
- das Rennen ↔ race: [sound:al_en_us_race_sport.mp3] → [sound:al_en_us_race_ethnicity.mp3]
- der Sex ↔ sex: [sound:al_en_us_sex_the_act.mp3] → [sound:al_en_us_sex_gender.mp3]
- klein ↔ short: [sound:al_en_us_short_opposite_of_tall.mp3] → [sound:al_en_us_short_opposite_of_long.mp3]
- die Rückseite ↔ the back: [sound:al_en_us_the_back_location.mp3] → [sound:al_en_us_the_back_anatomy.mp3]
- der Fan ↔ the fan: [sound:al_en_us_the_fan_person.mp3] → [sound:al_en_us_the_fan_appliance.mp3]
- du ↔ you: [sound:al_en_us_you_singular.mp3] → [sound:al_en_us_you_plural_y_all.mp3]

**Old notes** (2)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:alt" "Target Text:old" "Pronunciation Hint:_*"`
- `"Source Text:der Fuß" "Target Text:the foot" "Pronunciation Hint:_*"`

## de_to_es_625 (12)

**Merged** (12)

- der Himmel ↔ el cielo: heaven, the sky
- der Himmel ↔ el cielo: religiöser Ort → (none) (Pronunciation)
- der Himmel ↔ el cielo: religiöser Ort → (none) (Listening)
- der Himmel ↔ el cielo: religiöser Ort → (none) (Reading)
- der Fuß ↔ el pie: the foot, the foot [measurement]
- der Fuß ↔ el pie: Körperteil → (none) (Pronunciation)
- der Fuß ↔ el pie: Körperteil → (none) (Listening)
- der Fuß ↔ el pie: Körperteil → (none) (Reading)
- tragen ↔ llevar: to carry, to wear
- tragen ↔ llevar: etwas transportieren → (none) (Pronunciation)
- tragen ↔ llevar: etwas transportieren → (none) (Listening)
- tragen ↔ llevar: etwas transportieren → (none) (Reading)

**Old notes** (3)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:der Himmel" "Target Text:el cielo" "Pronunciation Hint:_*"`
- `"Source Text:der Fuß" "Target Text:el pie" "Pronunciation Hint:_*"`
- `"Source Text:tragen" "Target Text:llevar" "Pronunciation Hint:_*"`

## de_to_fr_625 (32)

**Merged** (24)

- groß ↔ grand: big / large, tall
- groß ↔ grand: allgemeine Größe → (none) (Pronunciation)
- groß ↔ grand: allgemeine Größe → (none) (Listening)
- groß ↔ grand: allgemeine Größe → (none) (Reading)
- alt ↔ vieux: old [opposite of "new"], old [opposite of "young"]
- alt ↔ vieux: nicht neu → (none) (Pronunciation)
- alt ↔ vieux: nicht neu → (none) (Listening)
- alt ↔ vieux: nicht neu → (none) (Reading)
- klein ↔ petit: short [opposite of "tall"], small / little
- klein ↔ petit: Körpergröße → (none) (Pronunciation)
- klein ↔ petit: Körpergröße → (none) (Listening)
- klein ↔ petit: Körpergröße → (none) (Reading)
- die Karte ↔ la carte: the card, the map
- die Karte ↔ la carte: Spielkarte → (none) (Pronunciation)
- die Karte ↔ la carte: Spielkarte → (none) (Listening)
- die Karte ↔ la carte: Spielkarte → (none) (Reading)
- der Fuß ↔ le pied: the foot, the foot [measurement]
- der Fuß ↔ le pied: Körperteil → (none) (Pronunciation)
- der Fuß ↔ le pied: Körperteil → (none) (Listening)
- der Fuß ↔ le pied: Körperteil → (none) (Reading)
- tragen ↔ porter: to carry, to wear
- tragen ↔ porter: etwas transportieren → (none) (Pronunciation)
- tragen ↔ porter: etwas transportieren → (none) (Listening)
- tragen ↔ porter: etwas transportieren → (none) (Reading)

**Audio** (8)

- es ↔ il: [sound:al_fr_fr_it.mp3] → [sound:al_fr_fr_he.mp3]
- der Sex ↔ le sexe: [sound:al_fr_fr_sex_the_act.mp3] → [sound:al_fr_fr_sex_gender.mp3]
- das Silber ↔ l'argent: [sound:al_fr_fr_silver.mp3] → [sound:al_fr_fr_money.mp3]
- stark ↔ fort: [sound:al_fr_fr_strong.mp3] → [sound:al_fr_fr_loud.mp3]
- der Boden ↔ le sol: [sound:al_fr_fr_the_ground.mp3] → [sound:al_fr_fr_the_floor.mp3]
- schießen ↔ tirer: [sound:al_fr_fr_to_shoot_a_gun.mp3] → [sound:al_fr_fr_to_pull.mp3]
- warm ↔ chaud: [sound:al_fr_fr_warm.mp3] → [sound:al_fr_fr_hot.mp3]
- die Hochzeit ↔ le mariage: [sound:al_fr_fr_wedding.mp3] → [sound:al_fr_fr_marriage.mp3]

**Old notes** (6)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:groß" "Target Text:grand" "Pronunciation Hint:_*"`
- `"Source Text:alt" "Target Text:vieux" "Pronunciation Hint:_*"`
- `"Source Text:klein" "Target Text:petit" "Pronunciation Hint:_*"`
- `"Source Text:die Karte" "Target Text:la carte" "Pronunciation Hint:_*"`
- `"Source Text:der Fuß" "Target Text:le pied" "Pronunciation Hint:_*"`
- `"Source Text:tragen" "Target Text:porter" "Pronunciation Hint:_*"`

## de_to_la_625 (28)

**Merged** (8)

- der Himmel ↔ caelum: heaven, the sky
- der Himmel ↔ caelum: religiöser Ort → (none) (Pronunciation)
- der Himmel ↔ caelum: religious place → (none) (Listening)
- der Himmel ↔ caelum: religious place → (none) (Reading)
- der Fuß ↔ pēs: the foot, the foot [measurement]
- der Fuß ↔ pēs: Körperteil → (none) (Pronunciation)
- der Fuß ↔ pēs: body part → (none) (Listening)
- der Fuß ↔ pēs: body part → (none) (Reading)

**Hint in another language** (20)

- hoch ↔ altus: elevation → Höhe/Elevation (Listening)
- hoch ↔ altus: elevation → Höhe/Elevation (Reading)
- heiß ↔ calidus: very hot → sehr heiß (Listening)
- heiß ↔ calidus: very hot → sehr heiß (Reading)
- laut ↔ clārus: high volume → Lautstärke (Listening)
- laut ↔ clārus: high volume → Lautstärke (Reading)
- kurz ↔ brevis: not long → Länge (Listening)
- kurz ↔ brevis: not long → Länge (Reading)
- klein ↔ brevis: not tall → Körpergröße (Listening)
- klein ↔ brevis: not tall → Körpergröße (Reading)
- groß ↔ altus: height of person → Körpergröße (Listening)
- groß ↔ altus: height of person → Körpergröße (Reading)
- die Karte ↔ charta: playing or credit → Spielkarte (Listening)
- die Karte ↔ charta: playing or credit → Spielkarte (Reading)
- der Boden ↔ fundus: earth surface → Erdboden (Listening)
- der Boden ↔ fundus: earth surface → Erdboden (Reading)
- die Frau ↔ fēmina: adult female → erwachsene Frau (Listening)
- die Frau ↔ fēmina: adult female → erwachsene Frau (Reading)
- warm ↔ calidus: moderately hot → mäßig warm (Listening)
- warm ↔ calidus: moderately hot → mäßig warm (Reading)

**Old notes** (2)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:der Himmel" "Target Text:caelum" "Pronunciation Hint:_*"`
- `"Source Text:der Fuß" "Target Text:pēs" "Pronunciation Hint:_*"`

## en_to_de_625 (19)

**Merged** (7)

- old ↔ alt: old [opposite of "new"], old [opposite of "young"]
- old ↔ alt: not recently made → (none) (Pronunciation)
- old ↔ alt: not new → (none) (Listening)
- old ↔ alt: not new → (none) (Reading)
- the foot ↔ der Fuß: the foot, the foot [measurement]
- the foot ↔ der Fuß: body part → (none) (Listening)
- the foot ↔ der Fuß: body part → (none) (Reading)

**New hint** (2)

- soil/earth ↔ die Erde: (none) → dirt (Reading)
- the fan ↔ der Fan: (none) → admirer (Pronunciation)

**Audio** (10)

- small / little ↔ klein: [sound:al_de_de_small_little.mp3] → [sound:al_de_de_short_opposite_of_tall.mp3]
- tall ↔ groß: [sound:al_de_de_tall.mp3] → [sound:al_de_de_big_large.mp3]
- the map ↔ die Karte: [sound:al_de_de_the_map.mp3] → [sound:al_de_de_the_card.mp3]
- the paint ↔ die Farbe: [sound:al_de_de_the_paint.mp3] → [sound:al_de_de_the_color.mp3]
- the side ↔ die Seite: [sound:al_de_de_the_side.mp3] → [sound:al_de_de_the_page.mp3]
- the sky ↔ der Himmel: [sound:al_de_de_the_sky.mp3] → [sound:al_de_de_heaven.mp3]
- they ↔ sie: [sound:al_de_de_they.mp3] → [sound:al_de_de_she.mp3]
- tight ↔ eng: [sound:al_de_de_tight.mp3] → [sound:al_de_de_narrow.mp3]
- to walk ↔ gehen: [sound:al_de_de_to_walk.mp3] → [sound:al_de_de_to_go.mp3]
- to wear ↔ tragen: [sound:al_de_de_to_wear.mp3] → [sound:al_de_de_to_carry.mp3]

**Old notes** (2)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:old" "Target Text:alt" "Pronunciation Hint:_*"`
- `"Source Text:the foot" "Target Text:der Fuß" "Pronunciation Hint:_*"`

## en_to_es_625 (6)

**Merged** (3)

- the foot ↔ el pie: the foot, the foot [measurement]
- the foot ↔ el pie: body part → (none) (Listening)
- the foot ↔ el pie: body part → (none) (Reading)

**New hint** (3)

- Earth ↔ la Tierra: (none) → planet (Listening)
- soil/earth ↔ la tierra: (none) → dirt (Listening)
- the fan ↔ el aficionado / la aficionada: (none) → admirer (Pronunciation)

**Old notes** (1)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:the foot" "Target Text:el pie" "Pronunciation Hint:_*"`

## en_to_fr_625 (27)

**Merged** (11)

- old ↔ vieux: old [opposite of "new"], old [opposite of "young"]
- old ↔ vieux: not recently made → (none) (Pronunciation)
- old ↔ vieux: not new → (none) (Listening)
- old ↔ vieux: not new → (none) (Reading)
- sex ↔ le sexe: sex [gender], sex [the act]
- sex ↔ le sexe: male or female → (none) (Pronunciation)
- sex ↔ le sexe: male or female → (none) (Listening)
- sex ↔ le sexe: male or female → (none) (Reading)
- the foot ↔ le pied: the foot, the foot [measurement]
- the foot ↔ le pied: body part → (none) (Listening)
- the foot ↔ le pied: body part → (none) (Reading)

**New hint** (5)

- Earth ↔ la Terre: (none) → planet (Listening)
- soil/earth ↔ la terre: (none) → dirt (Listening)
- the fan ↔ le fan / la fan: (none) → admirer (Pronunciation)
- the sea ↔ la mer: (none) → smaller, near coast (Listening)
- they ↔ ils: (none) → plural (Listening)

**Audio** (11)

- it ↔ il: [sound:al_fr_fr_it.mp3] → [sound:al_fr_fr_he.mp3]
- silver ↔ l'argent: [sound:al_fr_fr_silver.mp3] → [sound:al_fr_fr_money.mp3]
- small / little ↔ petit: [sound:al_fr_fr_small_little.mp3] → [sound:al_fr_fr_short_opposite_of_tall.mp3]
- strong ↔ fort: [sound:al_fr_fr_strong.mp3] → [sound:al_fr_fr_loud.mp3]
- tall ↔ grand: [sound:al_fr_fr_tall.mp3] → [sound:al_fr_fr_big_large.mp3]
- the ground ↔ le sol: [sound:al_fr_fr_the_ground.mp3] → [sound:al_fr_fr_the_floor.mp3]
- the map ↔ la carte: [sound:al_fr_fr_the_map.mp3] → [sound:al_fr_fr_the_card.mp3]
- to shoot ↔ tirer: [sound:al_fr_fr_to_shoot_a_gun.mp3] → [sound:al_fr_fr_to_pull.mp3]
- to wear ↔ porter: [sound:al_fr_fr_to_wear.mp3] → [sound:al_fr_fr_to_carry.mp3]
- warm ↔ chaud: [sound:al_fr_fr_warm.mp3] → [sound:al_fr_fr_hot.mp3]
- wedding ↔ le mariage: [sound:al_fr_fr_wedding.mp3] → [sound:al_fr_fr_marriage.mp3]

**Old notes** (3)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:old" "Target Text:vieux" "Pronunciation Hint:_*"`
- `"Source Text:sex" "Target Text:le sexe" "Pronunciation Hint:_*"`
- `"Source Text:the foot" "Target Text:le pied" "Pronunciation Hint:_*"`

## en_to_it_625 (21)

**Merged** (7)

- sex ↔ il sesso: sex [gender], sex [the act]
- sex ↔ il sesso: male or female → (none) (Pronunciation)
- sex ↔ il sesso: male or female → (none) (Listening)
- sex ↔ il sesso: male or female → (none) (Reading)
- the foot ↔ il piede: the foot, the foot [measurement]
- the foot ↔ il piede: body part → (none) (Listening)
- the foot ↔ il piede: body part → (none) (Reading)

**New hint** (3)

- Earth ↔ la Terra: (none) → planet (Listening)
- soil/earth ↔ la terra: (none) → dirt (Listening)
- the fan ↔ il tifoso / la tifosa: (none) → admirer (Pronunciation)

**Audio** (11)

- mean ↔ cattivo: [sound:al_it_it_mean.mp3] → [sound:al_it_it_bad.mp3]
- short ↔ basso: [sound:al_it_it_short_opposite_of_tall.mp3] → [sound:al_it_it_low.mp3]
- strong ↔ forte: [sound:al_it_it_strong.mp3] → [sound:al_it_it_loud.mp3]
- tall ↔ alto: [sound:al_it_it_tall.mp3] → [sound:al_it_it_high.mp3]
- the paper ↔ la carta: [sound:al_it_it_the_paper.mp3] → [sound:al_it_it_the_card.mp3]
- the pork ↔ il maiale: [sound:al_it_it_the_pork.mp3] → [sound:al_it_it_the_pig.mp3]
- the tool ↔ lo strumento: [sound:al_it_it_the_tool.mp3] → [sound:al_it_it_the_instrument.mp3]
- tight ↔ stretto: [sound:al_it_it_tight.mp3] → [sound:al_it_it_narrow.mp3]
- warm ↔ caldo: [sound:al_it_it_warm.mp3] → [sound:al_it_it_hot.mp3]
- wedding ↔ il matrimonio: [sound:al_it_it_wedding.mp3] → [sound:al_it_it_marriage.mp3]
- wide ↔ largo: [sound:al_it_it_wide.mp3] → [sound:al_it_it_loose.mp3]

**Old notes** (2)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:sex" "Target Text:il sesso" "Pronunciation Hint:_*"`
- `"Source Text:the foot" "Target Text:il piede" "Pronunciation Hint:_*"`

## en_to_pt_625 (23)

**Merged** (11)

- old ↔ velho: old [opposite of "new"], old [opposite of "young"]
- old ↔ velho: not recently made → (none) (Pronunciation)
- old ↔ velho: not new → (none) (Listening)
- old ↔ velho: not new → (none) (Reading)
- sex ↔ o sexo: sex [gender], sex [the act]
- sex ↔ o sexo: male or female → (none) (Pronunciation)
- sex ↔ o sexo: male or female → (none) (Listening)
- sex ↔ o sexo: male or female → (none) (Reading)
- the foot ↔ o pé: the foot, the foot [measurement]
- the foot ↔ o pé: body part → (none) (Listening)
- the foot ↔ o pé: body part → (none) (Reading)

**New hint** (1)

- the fan ↔ o fã / a fã: (none) → admirer (Pronunciation)

**Audio** (11)

- loud ↔ alto: [sound:al_pt_pt_loud.mp3] → [sound:al_pt_pt_high.mp3]
- low ↔ baixo: [sound:al_pt_pt_low.mp3] → [sound:al_pt_pt_down.mp3]
- short ↔ baixo: [sound:al_pt_pt_short_opposite_of_tall.mp3] → [sound:al_pt_pt_down.mp3]
- tall ↔ alto: [sound:al_pt_pt_tall.mp3] → [sound:al_pt_pt_high.mp3]
- the evening ↔ a tarde: [sound:al_pt_pt_the_evening.mp3] → [sound:al_pt_pt_the_afternoon.mp3]
- the note ↔ a nota: [sound:al_pt_pt_the_note.mp3] → [sound:al_pt_pt_the_bill_bank_note.mp3]
- the sky ↔ o céu: [sound:al_pt_pt_the_sky.mp3] → [sound:al_pt_pt_heaven.mp3]
- to listen ↔ ouvir: [sound:al_pt_pt_to_listen.mp3] → [sound:al_pt_pt_to_hear.mp3]
- to watch ↔ ver: [sound:al_pt_pt_to_watch.mp3] → [sound:al_pt_pt_to_see.mp3]
- warm ↔ quente: [sound:al_pt_pt_warm.mp3] → [sound:al_pt_pt_hot.mp3]
- wedding ↔ o casamento: [sound:al_pt_pt_wedding.mp3] → [sound:al_pt_pt_marriage.mp3]

**Old notes** (3)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:old" "Target Text:velho" "Pronunciation Hint:_*"`
- `"Source Text:sex" "Target Text:o sexo" "Pronunciation Hint:_*"`
- `"Source Text:the foot" "Target Text:o pé" "Pronunciation Hint:_*"`

## en_to_sq_625 (23)

**Merged** (2)

- short ↔ i shkurtër: short [opposite of "long"], short [opposite of "tall"]
- short ↔ i shkurtër: length → (none) (Pronunciation)

**New hint** (4)

- Earth ↔ Toka: (none) → planet (Listening)
- the fan ↔ tifozi: (none) → admirer (Pronunciation)
- the foot ↔ këmba: (none) → body part (Pronunciation)
- the ground ↔ toka: (none) → outside (Listening)

**Audio** (17)

- strong ↔ i fortë: [sound:al_sq_al_strong.mp3] → [sound:al_sq_al_hard.mp3]
- tall ↔ i gjatë: [sound:al_sq_al_tall.mp3] → [sound:al_sq_al_long.mp3]
- the girl ↔ vajza: [sound:al_sq_al_the_girl.mp3] → [sound:al_sq_al_the_daughter.mp3]
- the grass ↔ bari: [sound:al_sq_al_the_grass.mp3] → [sound:al_sq_al_the_bar.mp3]
- the leg ↔ këmba: [sound:al_sq_al_the_leg.mp3] → [sound:al_sq_al_the_foot.mp3]
- the orange ↔ portokalli: [sound:al_sq_al_the_orange.mp3] → [sound:al_sq_al_orange.mp3]
- the paper ↔ letra: [sound:al_sq_al_the_paper.mp3] → [sound:al_sq_al_the_letter.mp3]
- the skirt ↔ fundi: [sound:al_sq_al_the_skirt.mp3] → [sound:al_sq_al_the_bottom.mp3]
- the son ↔ djali: [sound:al_sq_al_the_son.mp3] → [sound:al_sq_al_the_boy.mp3]
- the wing ↔ krahu: [sound:al_sq_al_the_wing.mp3] → [sound:al_sq_al_the_arm.mp3]
- the woman ↔ gruaja: [sound:al_sq_al_the_woman.mp3] → [sound:al_sq_al_the_wife.mp3]
- tight ↔ i ngushtë: [sound:al_sq_al_tight.mp3] → [sound:al_sq_al_narrow.mp3]
- to jump ↔ të kërcesh: [sound:al_sq_al_to_jump.mp3] → [sound:al_sq_al_to_dance.mp3]
- to listen ↔ të dëgjosh: [sound:al_sq_al_to_listen.mp3] → [sound:al_sq_al_to_hear.mp3]
- to teach ↔ të mësosh: [sound:al_sq_al_to_teach.mp3] → [sound:al_sq_al_to_learn.mp3]
- wine ↔ vera: [sound:al_sq_al_wine.mp3] → [sound:al_sq_al_the_summer.mp3]
- young ↔ i ri: [sound:al_sq_al_young.mp3] → [sound:al_sq_al_new.mp3]

**Old notes** (1)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:short" "Target Text:i shkurtër" "Pronunciation Hint:_*"`

## en_to_fa_625 (20)

**New hint** (2)

- the fan ↔ طرفدار: (none) → admirer (Pronunciation)
- the foot ↔ پا: (none) → body part (Pronunciation)

**Audio** (18)

- long ↔ بلند: [sound:al_fa_ir_long.mp3] → [sound:al_fa_ir_high.mp3]
- loud ↔ بلند: [sound:al_fa_ir_loud.mp3] → [sound:al_fa_ir_high.mp3]
- low ↔ پایین: [sound:al_fa_ir_low.mp3] → [sound:al_fa_ir_down.mp3]
- she ↔ او: [sound:al_fa_ir_she.mp3] → [sound:al_fa_ir_he.mp3]
- sport ↔ ورزش: [sound:al_fa_ir_sport.mp3] → [sound:al_fa_ir_exercise.mp3]
- the bottom ↔ پایین: [sound:al_fa_ir_the_bottom.mp3] → [sound:al_fa_ir_down.mp3]
- the girl ↔ دختر: [sound:al_fa_ir_the_girl.mp3] → [sound:al_fa_ir_the_daughter.mp3]
- the ground ↔ زمین: [sound:al_fa_ir_the_ground.mp3] → [sound:al_fa_ir_earth.mp3]
- the hour ↔ ساعت: [sound:al_fa_ir_the_hour.mp3] → [sound:al_fa_ir_the_clock.mp3]
- the leg ↔ پا: [sound:al_fa_ir_the_leg.mp3] → [sound:al_fa_ir_the_foot.mp3]
- the moon ↔ ماه: [sound:al_fa_ir_the_moon.mp3] → [sound:al_fa_ir_the_month.mp3]
- the paint ↔ رنگ: [sound:al_fa_ir_the_paint.mp3] → [sound:al_fa_ir_the_color.mp3]
- the roof ↔ سقف: [sound:al_fa_ir_the_roof.mp3] → [sound:al_fa_ir_the_ceiling.mp3]
- the shirt ↔ پیراهن: [sound:al_fa_ir_the_shirt.mp3] → [sound:al_fa_ir_the_dress.mp3]
- the son ↔ پسر: [sound:al_fa_ir_the_son.mp3] → [sound:al_fa_ir_the_boy.mp3]
- the voice ↔ صدا: [sound:al_fa_ir_the_voice.mp3] → [sound:al_fa_ir_the_sound.mp3]
- to pull ↔ کشیدن: [sound:al_fa_ir_to_pull.mp3] → [sound:al_fa_ir_to_draw.mp3]
- up ↔ بالا: [sound:al_fa_ir_up.mp3] → [sound:al_fa_ir_the_top.mp3]

## es_to_de_625 (22)

**Merged** (12)

- el cielo ↔ der Himmel: heaven, the sky
- el cielo ↔ der Himmel: lugar religioso → (none) (Pronunciation)
- el cielo ↔ der Himmel: lugar religioso → (none) (Listening)
- el cielo ↔ der Himmel: lugar religioso → (none) (Reading)
- el pie ↔ der Fuß: the foot, the foot [measurement]
- el pie ↔ der Fuß: parte del cuerpo → (none) (Pronunciation)
- el pie ↔ der Fuß: parte del cuerpo → (none) (Listening)
- el pie ↔ der Fuß: parte del cuerpo → (none) (Reading)
- llevar ↔ tragen: to carry, to wear
- llevar ↔ tragen: transportar → (none) (Pronunciation)
- llevar ↔ tragen: transportar → (none) (Listening)
- llevar ↔ tragen: transportar → (none) (Reading)

**New hint** (1)

- la tierra ↔ die Erde: (none) → el material (Reading)

**Audio** (9)

- mayor ↔ alt: [sound:al_de_de_old_opposite_of_young.mp3] → [sound:al_de_de_old_opposite_of_new.mp3]
- pequeño ↔ klein: [sound:al_de_de_small_little.mp3] → [sound:al_de_de_short_opposite_of_tall.mp3]
- alto ↔ groß: [sound:al_de_de_tall.mp3] → [sound:al_de_de_big_large.mp3]
- el mapa ↔ die Karte: [sound:al_de_de_the_map.mp3] → [sound:al_de_de_the_card.mp3]
- la pintura ↔ die Farbe: [sound:al_de_de_the_paint.mp3] → [sound:al_de_de_the_color.mp3]
- el lado ↔ die Seite: [sound:al_de_de_the_side.mp3] → [sound:al_de_de_the_page.mp3]
- ellos / ellas ↔ sie: [sound:al_de_de_they.mp3] → [sound:al_de_de_she.mp3]
- apretado ↔ eng: [sound:al_de_de_tight.mp3] → [sound:al_de_de_narrow.mp3]
- caminar ↔ gehen: [sound:al_de_de_to_walk.mp3] → [sound:al_de_de_to_go.mp3]

**Old notes** (3)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:el cielo" "Target Text:der Himmel" "Pronunciation Hint:_*"`
- `"Source Text:el pie" "Target Text:der Fuß" "Pronunciation Hint:_*"`
- `"Source Text:llevar" "Target Text:tragen" "Pronunciation Hint:_*"`

## es_to_en_625 (10)

**Merged** (2)

- el pie ↔ the foot: the foot, the foot [measurement]
- el pie ↔ the foot: parte del cuerpo → (none) (Pronunciation)

**Audio** (8)

- ligero ↔ light: [sound:al_en_us_light_opposite_of_heavy.mp3] → [sound:al_en_us_light_opposite_of_dark.mp3]
- mayor ↔ old: [sound:al_en_us_old_opposite_of_young.mp3] → [sound:al_en_us_old_opposite_of_new.mp3]
- la carrera ↔ race: [sound:al_en_us_race_sport.mp3] → [sound:al_en_us_race_ethnicity.mp3]
- el sexo ↔ sex: [sound:al_en_us_sex_the_act.mp3] → [sound:al_en_us_sex_gender.mp3]
- bajo ↔ short: [sound:al_en_us_short_opposite_of_tall.mp3] → [sound:al_en_us_short_opposite_of_long.mp3]
- la parte trasera ↔ the back: [sound:al_en_us_the_back_location.mp3] → [sound:al_en_us_the_back_anatomy.mp3]
- el aficionado / la aficionada ↔ the fan: [sound:al_en_us_the_fan_person.mp3] → [sound:al_en_us_the_fan_appliance.mp3]
- tú ↔ you: [sound:al_en_us_you_singular.mp3] → [sound:al_en_us_you_plural_y_all.mp3]

**Old notes** (1)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:el pie" "Target Text:the foot" "Pronunciation Hint:_*"`

## en_to_hi_625 (24)

**New hint** (2)

- you ↔ आप लोग: (none) → multiple people (Pronunciation)
- you ↔ आप: (none) → one person (Pronunciation)

**Audio** (22)

- cool ↔ ठंडा: [sound:al_hi_in_cool.mp3] → [sound:al_hi_in_cold.mp3]
- loud ↔ तेज़: [sound:al_hi_in_loud.mp3] → [sound:al_hi_in_fast.mp3]
- nice ↔ अच्छा: [sound:al_hi_in_nice.mp3] → [sound:al_hi_in_good.mp3]
- she ↔ वह: [sound:al_hi_in_she.mp3] → [sound:al_hi_in_he.mp3]
- small / little ↔ छोटा: [sound:al_hi_in_small_little.mp3] → [sound:al_hi_in_short_opposite_of_long.mp3]
- soil/earth ↔ मिट्टी: [sound:al_hi_in_soil_earth_ground.mp3] → [sound:al_hi_in_clay.mp3]
- tall ↔ लंबा: [sound:al_hi_in_tall.mp3] → [sound:al_hi_in_long.mp3]
- the game ↔ खेल: [sound:al_hi_in_the_game.mp3] → [sound:al_hi_in_sport.mp3]
- the note ↔ नोट: [sound:al_hi_in_the_note.mp3] → [sound:al_hi_in_the_bill_bank_note.mp3]
- the paint ↔ रंग: [sound:al_hi_in_the_paint.mp3] → [sound:al_hi_in_the_color.mp3]
- the roof ↔ छत: [sound:al_hi_in_the_roof.mp3] → [sound:al_hi_in_the_ceiling.mp3]
- the room ↔ कमरा: [sound:al_hi_in_the_room.mp3] → [sound:al_hi_in_the_bedroom.mp3]
- the snow ↔ बर्फ़: [sound:al_hi_in_the_snow.mp3] → [sound:al_hi_in_the_ice.mp3]
- the Summer ↔ गर्मी: [sound:al_hi_in_the_summer.mp3] → [sound:al_hi_in_the_heat.mp3]
- the voice ↔ आवाज़: [sound:al_hi_in_the_voice.mp3] → [sound:al_hi_in_the_sound.mp3]
- the wind ↔ हवा: [sound:al_hi_in_the_wind.mp3] → [sound:al_hi_in_the_air.mp3]
- to eat ↔ खाना: [sound:al_hi_in_to_eat.mp3] → [sound:al_hi_in_food.mp3]
- to listen ↔ सुनना: [sound:al_hi_in_to_listen.mp3] → [sound:al_hi_in_to_hear.mp3]
- to sing ↔ गाना: [sound:al_hi_in_to_sing.mp3] → [sound:al_hi_in_the_song.mp3]
- to sleep ↔ सोना: [sound:al_hi_in_to_sleep.mp3] → [sound:al_hi_in_gold.mp3]
- to watch ↔ देखना: [sound:al_hi_in_to_watch.mp3] → [sound:al_hi_in_to_see.mp3]
- up ↔ ऊपर: [sound:al_hi_in_up.mp3] → [sound:al_hi_in_the_top.mp3]

## en_to_kn_625 (17)

**New hint** (2)

- you ↔ ನೀವು: (none) → multiple people (Pronunciation)
- you ↔ ನೀನು: (none) → one person (Pronunciation)

**Audio** (15)

- cool ↔ ತಂಪಾದ: [sound:al_kn_in_cool.mp3] → [sound:al_kn_in_cold.mp3]
- nice ↔ ಒಳ್ಳೆಯ: [sound:al_kn_in_nice.mp3] → [sound:al_kn_in_good.mp3]
- small / little ↔ ಚಿಕ್ಕ: [sound:al_kn_in_small_little.mp3] → [sound:al_kn_in_short_opposite_of_long.mp3]
- the child ↔ ಮಗು: [sound:al_kn_in_the_child.mp3] → [sound:al_kn_in_the_baby.mp3]
- the ground ↔ ನೆಲ: [sound:al_kn_in_the_ground.mp3] → [sound:al_kn_in_the_floor.mp3]
- the light ↔ ಬೆಳಕು: [sound:al_kn_in_the_light.mp3] → [sound:al_kn_in_light_opposite_of_dark.mp3]
- the man ↔ ಪುರುಷ: [sound:al_kn_in_the_man.mp3] → [sound:al_kn_in_male.mp3]
- the orange ↔ ಕಿತ್ತಳೆ: [sound:al_kn_in_the_orange.mp3] → [sound:al_kn_in_orange.mp3]
- the paint ↔ ಬಣ್ಣ: [sound:al_kn_in_the_paint.mp3] → [sound:al_kn_in_the_color.mp3]
- the patient ↔ ರೋಗಿ: [sound:al_kn_in_the_patient.mp3] → [sound:al_kn_in_sick.mp3]
- the stain ↔ ಕಲೆ: [sound:al_kn_in_the_stain.mp3] → [sound:al_kn_in_art.mp3]
- the voice ↔ ಧ್ವನಿ: [sound:al_kn_in_the_voice.mp3] → [sound:al_kn_in_the_sound.mp3]
- the wind ↔ ಗಾಳಿ: [sound:al_kn_in_the_wind.mp3] → [sound:al_kn_in_the_air.mp3]
- to sing ↔ ಹಾಡು: [sound:al_kn_in_to_sing.mp3] → [sound:al_kn_in_the_song.mp3]
- wedding ↔ ಮದುವೆ: [sound:al_kn_in_wedding.mp3] → [sound:al_kn_in_marriage.mp3]

## en_to_nl_625 (27)

**Merged** (16)

- light ↔ licht: light [opposite of "dark"], light [opposite of "heavy"]
- light ↔ licht: brightness → (none) (Pronunciation)
- light ↔ licht: brightness → (none) (Listening)
- light ↔ licht: brightness → (none) (Reading)
- old ↔ oud: old [opposite of "new"], old [opposite of "young"]
- old ↔ oud: not recently made → (none) (Pronunciation)
- old ↔ oud: not new → (none) (Listening)
- old ↔ oud: not new → (none) (Reading)
- short ↔ kort: short [opposite of "long"], short [opposite of "tall"]
- short ↔ kort: length → (none) (Pronunciation)
- short ↔ kort: length → (none) (Listening)
- short ↔ kort: length → (none) (Reading)
- the foot ↔ de voet: the foot, the foot [measurement]
- the foot ↔ de voet: body part → (none) (Pronunciation)
- the foot ↔ de voet: body part → (none) (Listening)
- the foot ↔ de voet: body part → (none) (Reading)

**New hint** (2)

- you ↔ jullie: (none) → multiple people (Pronunciation)
- you ↔ jij: (none) → one person (Pronunciation)

**Audio** (9)

- death ↔ dood: [sound:al_nl_nl_death.mp3] → [sound:al_nl_nl_dead.mp3]
- tall ↔ lang: [sound:al_nl_nl_tall.mp3] → [sound:al_nl_nl_long.mp3]
- the map ↔ de kaart: [sound:al_nl_nl_the_map.mp3] → [sound:al_nl_nl_the_card.mp3]
- the sky ↔ de lucht: [sound:al_nl_nl_the_sky.mp3] → [sound:al_nl_nl_the_air.mp3]
- the tire ↔ de band: [sound:al_nl_nl_the_tire.mp3] → [sound:al_nl_nl_the_band_music.mp3]
- the woman ↔ de vrouw: [sound:al_nl_nl_the_woman.mp3] → [sound:al_nl_nl_the_wife.mp3]
- the yard ↔ de tuin: [sound:al_nl_nl_the_yard.mp3] → [sound:al_nl_nl_the_garden.mp3]
- they ↔ zij: [sound:al_nl_nl_they.mp3] → [sound:al_nl_nl_she.mp3]
- to wear ↔ dragen: [sound:al_nl_nl_to_wear.mp3] → [sound:al_nl_nl_to_carry.mp3]

**Old notes** (4)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:light" "Target Text:licht" "Pronunciation Hint:_*"`
- `"Source Text:old" "Target Text:oud" "Pronunciation Hint:_*"`
- `"Source Text:short" "Target Text:kort" "Pronunciation Hint:_*"`
- `"Source Text:the foot" "Target Text:de voet" "Pronunciation Hint:_*"`

## en_to_ta_625 (27)

**New hint** (2)

- the human ↔ மனிதன்: (none) → species (Listening)
- the human ↔ மனிதன்: (none) → species (Reading)

**Audio** (25)

- nice ↔ நல்ல: [sound:al_ta_in_nice.mp3] → [sound:al_ta_in_good.mp3]
- short ↔ குறுகிய: [sound:al_ta_in_short_opposite_of_long.mp3] → [sound:al_ta_in_narrow.mp3]
- silver ↔ வெள்ளி: [sound:al_ta_in_silver.mp3] → [sound:al_ta_in_friday.mp3]
- tall ↔ உயரமான: [sound:al_ta_in_tall.mp3] → [sound:al_ta_in_high.mp3]
- the child ↔ குழந்தை: [sound:al_ta_in_the_child.mp3] → [sound:al_ta_in_the_baby.mp3]
- the dress ↔ ஆடை: [sound:al_ta_in_the_dress.mp3] → [sound:al_ta_in_the_clothing.mp3]
- the game ↔ விளையாட்டு: [sound:al_ta_in_the_game.mp3] → [sound:al_ta_in_sport.mp3]
- the girl ↔ பெண்: [sound:al_ta_in_the_girl.mp3] → [sound:al_ta_in_female.mp3]
- the hand ↔ கை: [sound:al_ta_in_the_hand.mp3] → [sound:al_ta_in_the_arm.mp3]
- the light ↔ விளக்கு: [sound:al_ta_in_the_light.mp3] → [sound:al_ta_in_the_lamp.mp3]
- the man ↔ மனிதன்: [sound:al_ta_in_the_man.mp3] → [sound:al_ta_in_the_human.mp3]
- the orange ↔ ஆரஞ்சு: [sound:al_ta_in_the_orange.mp3] → [sound:al_ta_in_orange.mp3]
- the river ↔ ஆறு: [sound:al_ta_in_the_river.mp3] → [sound:al_ta_in_six_6.mp3]
- the roof ↔ கூரை: [sound:al_ta_in_the_roof.mp3] → [sound:al_ta_in_the_ceiling.mp3]
- the sea ↔ கடல்: [sound:al_ta_in_the_sea.mp3] → [sound:al_ta_in_the_ocean.mp3]
- the side ↔ பக்கம்: [sound:al_ta_in_the_side.mp3] → [sound:al_ta_in_the_page.mp3]
- the tool ↔ கருவி: [sound:al_ta_in_the_tool.mp3] → [sound:al_ta_in_the_instrument.mp3]
- the town ↔ நகரம்: [sound:al_ta_in_the_town.mp3] → [sound:al_ta_in_the_city.mp3]
- the wind ↔ காற்று: [sound:al_ta_in_the_wind.mp3] → [sound:al_ta_in_the_air.mp3]
- the woman ↔ பெண்: [sound:al_ta_in_the_woman.mp3] → [sound:al_ta_in_female.mp3]
- to listen ↔ கேட்க: [sound:al_ta_in_to_listen.mp3] → [sound:al_ta_in_to_hear.mp3]
- to watch ↔ பார்க்க: [sound:al_ta_in_to_watch.mp3] → [sound:al_ta_in_to_see.mp3]
- warm ↔ சூடான: [sound:al_ta_in_warm.mp3] → [sound:al_ta_in_hot.mp3]
- wedding ↔ திருமணம்: [sound:al_ta_in_wedding.mp3] → [sound:al_ta_in_marriage.mp3]
- wood ↔ மரம்: [sound:al_ta_in_wood.mp3] → [sound:al_ta_in_the_tree.mp3]

## en_to_nb_625 (26)

**Merged** (8)

- old ↔ gammel: old [opposite of "new"], old [opposite of "young"]
- old ↔ gammel: not recently made → (none) (Pronunciation)
- old ↔ gammel: not new → (none) (Listening)
- old ↔ gammel: not new → (none) (Reading)
- the foot ↔ foten: the foot, the foot [measurement]
- the foot ↔ foten: body part → (none) (Pronunciation)
- the foot ↔ foten: body part → (none) (Listening)
- the foot ↔ foten: body part → (none) (Reading)

**New hint** (4)

- sex ↔ sex: (none) → intercourse (Listening)
- six ↔ seks: (none) → number (Listening)
- you ↔ dere: (none) → multiple people (Pronunciation)
- you ↔ du: (none) → one person (Pronunciation)

**Audio** (14)

- death ↔ død: [sound:al_nb_no_death.mp3] → [sound:al_nb_no_dead.mp3]
- loud ↔ høy: [sound:al_nb_no_loud.mp3] → [sound:al_nb_no_high.mp3]
- short ↔ lav: [sound:al_nb_no_short_opposite_of_tall.mp3] → [sound:al_nb_no_low.mp3]
- tall ↔ høy: [sound:al_nb_no_tall.mp3] → [sound:al_nb_no_high.mp3]
- the hill ↔ bakken: [sound:al_nb_no_the_hill.mp3] → [sound:al_nb_no_the_ground.mp3]
- the leg ↔ beinet: [sound:al_nb_no_the_leg.mp3] → [sound:al_nb_no_the_bone.mp3]
- the man ↔ mannen: [sound:al_nb_no_the_man.mp3] → [sound:al_nb_no_the_husband.mp3]
- the roof ↔ taket: [sound:al_nb_no_the_roof.mp3] → [sound:al_nb_no_the_ceiling.mp3]
- the sea ↔ havet: [sound:al_nb_no_the_sea.mp3] → [sound:al_nb_no_the_ocean.mp3]
- the side ↔ siden: [sound:al_nb_no_the_side.mp3] → [sound:al_nb_no_the_page.mp3]
- the town ↔ byen: [sound:al_nb_no_the_town.mp3] → [sound:al_nb_no_the_city.mp3]
- the yard ↔ gården: [sound:al_nb_no_the_yard.mp3] → [sound:al_nb_no_the_farm.mp3]
- to walk ↔ gå: [sound:al_nb_no_to_walk.mp3] → [sound:al_nb_no_to_go.mp3]
- wood ↔ tre: [sound:al_nb_no_wood.mp3] → [sound:al_nb_no_three_3.mp3]

**Old notes** (2)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:old" "Target Text:gammel" "Pronunciation Hint:_*"`
- `"Source Text:the foot" "Target Text:foten" "Pronunciation Hint:_*"`

## en_to_mr_625 (26)

**New hint** (2)

- you ↔ तुम्ही: (none) → multiple people (Pronunciation)
- you ↔ तू: (none) → one person (Pronunciation)

**Audio** (24)

- loud ↔ मोठा: [sound:al_mr_in_loud.mp3] → [sound:al_mr_in_big_large.mp3]
- small / little ↔ लहान: [sound:al_mr_in_small_little.mp3] → [sound:al_mr_in_short_opposite_of_long.mp3]
- soil/earth ↔ माती: [sound:al_mr_in_soil_earth_ground.mp3] → [sound:al_mr_in_clay.mp3]
- tall ↔ उंच: [sound:al_mr_in_tall.mp3] → [sound:al_mr_in_high.mp3]
- the finger ↔ बोट: [sound:al_mr_in_the_finger.mp3] → [sound:al_mr_in_the_boat.mp3]
- the girl ↔ मुलगी: [sound:al_mr_in_the_girl.mp3] → [sound:al_mr_in_the_daughter.mp3]
- the hand ↔ हात: [sound:al_mr_in_the_hand.mp3] → [sound:al_mr_in_the_arm.mp3]
- the leg ↔ पाय: [sound:al_mr_in_the_leg.mp3] → [sound:al_mr_in_the_foot.mp3]
- the page ↔ पान: [sound:al_mr_in_the_page.mp3] → [sound:al_mr_in_the_leaf.mp3]
- the paint ↔ रंग: [sound:al_mr_in_the_paint.mp3] → [sound:al_mr_in_the_color.mp3]
- the snow ↔ बर्फ: [sound:al_mr_in_the_snow.mp3] → [sound:al_mr_in_the_ice.mp3]
- the son ↔ मुलगा: [sound:al_mr_in_the_son.mp3] → [sound:al_mr_in_the_boy.mp3]
- the tool ↔ साधन: [sound:al_mr_in_the_tool.mp3] → [sound:al_mr_in_the_instrument.mp3]
- the voice ↔ आवाज: [sound:al_mr_in_the_voice.mp3] → [sound:al_mr_in_the_sound.mp3]
- the woman ↔ स्त्री: [sound:al_mr_in_the_woman.mp3] → [sound:al_mr_in_female.mp3]
- they ↔ ते: [sound:al_mr_in_they.mp3] → [sound:al_mr_in_it.mp3]
- to kill ↔ मारणे: [sound:al_mr_in_to_kill.mp3] → [sound:al_mr_in_to_beat.mp3]
- to listen ↔ ऐकणे: [sound:al_mr_in_to_listen.mp3] → [sound:al_mr_in_to_hear.mp3]
- to pass by ↔ जाणे: [sound:al_mr_in_to_pass_by.mp3] → [sound:al_mr_in_to_go.mp3]
- to sing ↔ गाणे: [sound:al_mr_in_to_sing.mp3] → [sound:al_mr_in_the_song.mp3]
- to sleep ↔ झोपणे: [sound:al_mr_in_to_sleep.mp3] → [sound:al_mr_in_to_lie_down.mp3]
- to smile ↔ हसणे: [sound:al_mr_in_to_smile.mp3] → [sound:al_mr_in_to_laugh.mp3]
- to watch ↔ पाहणे: [sound:al_mr_in_to_watch.mp3] → [sound:al_mr_in_to_see.mp3]
- up ↔ वर: [sound:al_mr_in_up.mp3] → [sound:al_mr_in_the_top.mp3]

## en_to_sv_625 (28)

**Merged** (12)

- old ↔ gammal: old [opposite of "new"], old [opposite of "young"]
- old ↔ gammal: not recently made → (none) (Pronunciation)
- old ↔ gammal: not new → (none) (Listening)
- old ↔ gammal: not new → (none) (Reading)
- short ↔ kort: short [opposite of "long"], short [opposite of "tall"]
- short ↔ kort: length → (none) (Pronunciation)
- short ↔ kort: not long → (none) (Listening)
- short ↔ kort: not long → (none) (Reading)
- the foot ↔ foten: the foot, the foot [measurement]
- the foot ↔ foten: body part → (none) (Pronunciation)
- the foot ↔ foten: body part → (none) (Listening)
- the foot ↔ foten: body part → (none) (Reading)

**New hint** (3)

- light ↔ ljus: (none) → brightness (Listening)
- you ↔ ni: (none) → multiple people (Pronunciation)
- you ↔ du: (none) → one person (Pronunciation)

**Audio** (13)

- death ↔ död: [sound:al_sv_se_death.mp3] → [sound:al_sv_se_dead.mp3]
- loud ↔ hög: [sound:al_sv_se_loud.mp3] → [sound:al_sv_se_high.mp3]
- six ↔ sex: [sound:al_sv_se_six_6.mp3] → [sound:al_sv_se_sex_the_act.mp3]
- tall ↔ lång: [sound:al_sv_se_tall.mp3] → [sound:al_sv_se_long.mp3]
- the leg ↔ benet: [sound:al_sv_se_the_leg.mp3] → [sound:al_sv_se_the_bone.mp3]
- the paint ↔ färgen: [sound:al_sv_se_the_paint.mp3] → [sound:al_sv_se_the_color.mp3]
- the roof ↔ taket: [sound:al_sv_se_the_roof.mp3] → [sound:al_sv_se_the_ceiling.mp3]
- the side ↔ sidan: [sound:al_sv_se_the_side.mp3] → [sound:al_sv_se_the_page.mp3]
- the town ↔ staden: [sound:al_sv_se_the_town.mp3] → [sound:al_sv_se_the_city.mp3]
- the yard ↔ gården: [sound:al_sv_se_the_yard.mp3] → [sound:al_sv_se_the_farm.mp3]
- to touch ↔ röra: [sound:al_sv_se_to_touch.mp3] → [sound:al_sv_se_to_mix_to_stir.mp3]
- to walk ↔ gå: [sound:al_sv_se_to_walk.mp3] → [sound:al_sv_se_to_go.mp3]
- to wear ↔ bära: [sound:al_sv_se_to_wear.mp3] → [sound:al_sv_se_to_carry.mp3]

**Old notes** (3)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:old" "Target Text:gammal" "Pronunciation Hint:_*"`
- `"Source Text:short" "Target Text:kort" "Pronunciation Hint:_*"`
- `"Source Text:the foot" "Target Text:foten" "Pronunciation Hint:_*"`

## en_to_ru_625 (16)

**New hint** (3)

- Earth ↔ Земля: (none) → planet (Listening)
- you ↔ вы: (none) → multiple people (Pronunciation)
- you ↔ ты: (none) → one person (Pronunciation)

**Audio** (13)

- short ↔ низкий: [sound:al_ru_ru_short_opposite_of_tall.mp3] → [sound:al_ru_ru_low.mp3]
- tall ↔ высокий: [sound:al_ru_ru_tall.mp3] → [sound:al_ru_ru_high.mp3]
- the child ↔ ребёнок: [sound:al_ru_ru_the_child.mp3] → [sound:al_ru_ru_the_baby.mp3]
- the day ↔ день: [sound:al_ru_ru_the_day.mp3] → [sound:al_ru_ru_the_afternoon.mp3]
- the floor ↔ пол: [sound:al_ru_ru_the_floor.mp3] → [sound:al_ru_ru_sex_gender.mp3]
- the ground ↔ земля: [sound:al_ru_ru_the_ground.mp3] → [sound:al_ru_ru_soil_earth_ground.mp3]
- the hand ↔ рука: [sound:al_ru_ru_the_hand.mp3] → [sound:al_ru_ru_the_arm.mp3]
- the map ↔ карта: [sound:al_ru_ru_the_map.mp3] → [sound:al_ru_ru_the_card.mp3]
- the person ↔ человек: [sound:al_ru_ru_the_person.mp3] → [sound:al_ru_ru_the_human.mp3]
- the tool ↔ инструмент: [sound:al_ru_ru_the_tool.mp3] → [sound:al_ru_ru_the_instrument.mp3]
- the town ↔ город: [sound:al_ru_ru_the_town.mp3] → [sound:al_ru_ru_the_city.mp3]
- the world ↔ мир: [sound:al_ru_ru_the_world.mp3] → [sound:al_ru_ru_peace.mp3]
- wood ↔ дерево: [sound:al_ru_ru_wood.mp3] → [sound:al_ru_ru_the_tree.mp3]

## en_to_ar_625 (24)

**Merged** (12)

- sex ↔ الْجِنْس: sex [gender], sex [the act]
- sex ↔ الْجِنْس: male or female → (none) (Pronunciation)
- sex ↔ الْجِنْس: male or female → (none) (Listening)
- sex ↔ الْجِنْس: male or female → (none) (Reading)
- short ↔ قَصِير: short [opposite of "long"], short [opposite of "tall"]
- short ↔ قَصِير: length → (none) (Pronunciation)
- short ↔ قَصِير: not long → (none) (Listening)
- short ↔ قَصِير: not long → (none) (Reading)
- the foot ↔ الْقَدَم: the foot, the foot [measurement]
- the foot ↔ الْقَدَم: body part → (none) (Pronunciation)
- the foot ↔ الْقَدَم: body part → (none) (Listening)
- the foot ↔ الْقَدَم: body part → (none) (Reading)

**New hint** (2)

- you ↔ أَنْتُم: (none) → multiple people (Pronunciation)
- you ↔ أَنْتَ: (none) → one person (Pronunciation)

**Audio** (10)

- cool ↔ بَارِد: [sound:al_ar_xa_cool.mp3] → [sound:al_ar_xa_cold.mp3]
- it ↔ هُوَ: [sound:al_ar_xa_it.mp3] → [sound:al_ar_xa_he.mp3]
- loud ↔ عَالٍ: [sound:al_ar_xa_loud.mp3] → [sound:al_ar_xa_high.mp3]
- tall ↔ طَوِيل: [sound:al_ar_xa_tall.mp3] → [sound:al_ar_xa_long.mp3]
- the hour ↔ السَّاعَة: [sound:al_ar_xa_the_hour.mp3] → [sound:al_ar_xa_the_clock.mp3]
- the park ↔ الْحَدِيقَة: [sound:al_ar_xa_the_park.mp3] → [sound:al_ar_xa_the_garden.mp3]
- the snow ↔ الثَّلْج: [sound:al_ar_xa_the_snow.mp3] → [sound:al_ar_xa_the_ice.mp3]
- the voice ↔ الصَّوْت: [sound:al_ar_xa_the_voice.mp3] → [sound:al_ar_xa_the_sound.mp3]
- tight ↔ ضَيِّق: [sound:al_ar_xa_tight.mp3] → [sound:al_ar_xa_narrow.mp3]
- to push ↔ يَدْفَع: [sound:al_ar_xa_to_push.mp3] → [sound:al_ar_xa_to_pay.mp3]

**Old notes** (3)

Learners keep them after the update. Search in the Anki browser:

- `"Source Text:sex" "Target Text:الْجِنْس" "Pronunciation Hint:_*"`
- `"Source Text:short" "Target Text:قَصِير" "Pronunciation Hint:_*"`
- `"Source Text:the foot" "Target Text:الْقَدَم" "Pronunciation Hint:_*"`
