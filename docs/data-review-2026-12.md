# Data review, December 2026

One pass over all 629 concepts in 18 languages. Reviewed by an AI, not by native speakers. So only clear errors were
corrected, and doubtful cases are listed for a reviewer.

## Corrected

| Language | Word | Before | Now |
|---|---|---|---|
| Spanish | first | primero | primero / primera |
| Spanish | third | tercero | tercero / tercera |
| Spanish | the front | el frente | la parte delantera 🔊 |
| Italian | dark blue | azzurro scuro | blu scuro 🔊 |
| Portuguese | the square | a praça | o quadrado 🔊 |
| Dutch | medicine | geneeskunde | geneesmiddel 🔊 |
| Dutch | seventy-one | eenzeventig | eenenzeventig 🔊 |
| Swedish | the adult | vuxna | den vuxna 🔊 |
| Swedish | the kilogram | kilogramet | kilogrammet |
| Swedish | the square | torget | kvadraten 🔊 |
| Swedish | female | kvinna | kvinnlig 🔊 |
| Swedish | male | man | manlig 🔊 |
| Swedish | the season | säsongen | årstiden 🔊 |
| Swedish | the pencil | pennan | blyertspennan 🔊 |
| Swedish | short [opposite of "tall"] | låg | kort 🔊 |
| Norwegian | the lip | lep pen | leppen 🔊 |
| Norwegian | the square | torget | kvadratet 🔊 |
| Norwegian | female | kvinne | kvinnelig 🔊 |
| Norwegian | male | mann | mannlig 🔊 |
| Norwegian | the season | sesongen | årstiden 🔊 |
| Norwegian | the front | fronten | forsiden 🔊 |
| Norwegian | the suit | drakten | dressen 🔊 |
| Russian | the dream | мечта | сон 🔊 |
| Russian | dinner | обед | ужин 🔊 |
| Russian | the inside | внутренность | внутренняя часть 🔊 |
| Russian | the outside | снаружи | наружная часть 🔊 |
| Russian | the season | сезон | время года 🔊 |
| Latin | the gasoline | petrol | benzīnum |
| Latin | plastic | māteria plasticus | māteria plastica |
| Latin | the paint | pictrīna | pigmentum |
| Latin | the court | aula | tribūnal |
| Latin | the needle | ācus | acus |
| Latin | the edge | acies | aciēs |
| Latin | the president | praesidens | praesidēns |
| Latin | the cat | feles | fēlēs |
| Latin | the mouse | mus | mūs |
| Latin | the pig | sus | sūs |
| Latin | the west | occidens | occidēns |
| Latin | diamond | adamas | adamās |
| Latin | race [human group] | gens | gēns |
| Latin | the train | hamaxostichum | hamaxostichus |
| Arabic | to lose | يَخْسَر | يَفْقِد 🔊 |
| Arabic | the pound | الْجُنَيْه | الرِّطْل 🔊 |
| Arabic | the season | الْمَوْسِم | الْفَصْل 🔊 |
| Persian | the square | میدان | مربع 🔊 |
| Persian | the ring | حلقه | انگشتر 🔊 |
| Hindi | mean | मतलब | निर्दयी 🔊 |
| Hindi | to lose | हारना | खोना 🔊 |
| Hindi | to carry | लाना | ढोना 🔊 |
| Hindi | the pool | तालाब | स्विमिंग पूल 🔊 |
| Marathi | the pool | तलाव | जलतरण तलाव 🔊 |
| Tamil | mean | சராசரி | இரக்கமற்ற 🔊 |
| Tamil | the hill | மலை | குன்று 🔊 |
| Tamil | the pool | குளம் | நீச்சல் குளம் 🔊 |
| Tamil | the program | திட்டம் | நிகழ்ச்சி 🔊 |
| Tamil | the adult | பெரியவர்கள் | பெரியவர் 🔊 |
| Kannada | mean | ಕೀಳರಿಮೆ | ನಿರ್ದಯ 🔊 |
| Kannada | the pool | ಕೊಳ | ಈಜುಕೊಳ 🔊 |
| Kannada | ugly | ಕೊಳಕು | ಕುರೂಪ 🔊 |
| Albanian | red | kuq | i kuq 🔊 |
| Albanian | straight | drejtë | i drejtë 🔊 |

Also: IPA of 9 other words (missing article, wrong stress sign, wrong consonants), and the IPA letter `ɡ` instead of the Latin
`g` in 61 words. Reading and listening hints that existed only because of a wrong word were removed.

**Recordings:** the words marked with 🔊 have no audio now, because the old recording says the wrong word. Make the new
ones with:

```bash
for l in es_es it_it pt_pt nl_nl sv_se nb_no ru_ru ar_xa fa_ir hi_in mr_in ta_in kn_in sq_al; do uv run al-tools audio -l $l; done; just sqlite2csv
```

## To decide by a native speaker

| Language | Word | Now | Question |
|---|---|---|---|
| All | the drug | medicine or illegal drug | The languages do not agree. The description says "medicine", most languages have "die Droge". Split, or decide for one? |
| All | to call | to summon or to phone | German, Swedish, Norwegian, Russian, Arabic and Albanian have "to phone", the others "to summon". Split? |
| All | light, dark | noun or adjective | Hindi, Marathi, Kannada and Tamil have a noun (उजाला, ಬೆಳಕು, ஒளி) |
| German | the bottom | der Boden | Better "die Unterseite"? "Der Boden" is also "the ground" |
| Italian | light blue | azzurro chiaro | Better only "azzurro" or "celeste"? |
| Italian | male, female | maschio, femmina | Better the adjectives "maschile, femminile"? |
| Italian | loose | largo | Also "wide". Better "allentato"? |
| Portuguese | the evening | a tarde | Also "the afternoon". Better "a noite"? |
| Portuguese | to lie down, to sit | deitar, sentar | With "-se"? |
| Portuguese | the card | o cartão | A playing card is "a carta" |
| Dutch | the gun | het geweer | It is a rifle. Better "het pistool" or "het vuurwapen"? |
| Swedish, Norwegian | the fan (person) | fansen | It is the plural |
| Russian | the shoes | туфли | Only one kind of shoe. Better "обувь" or "ботинки"? |
| Russian | the pattern | шаблон | "узор" for a design |
| Russian | to marry | жениться | Only for men |
| Latin | the tire, the child, the bottom, the screen | autocinēticō, līberī, īmus, obex | No noun in the nominative singular, or doubtful |
| Arabic | hard | صَعْب | It means "difficult". Better "صُلْب"? |
| Persian | the evening, the parent | عصر, والدین | "Late afternoon", and plural "parents" |
| Tamil | the mother | தாய்/அம்மா | Two words in one text |
| Tamil | the man, wine | மனிதன், மது | "Human being" and "alcohol" |
| Albanian | rain, salt, sweat, wood | shiu, kripë, djersë, dru | Definite and indefinite forms are mixed |
| Albanian | the months | Prill, … | Lower case is usual |
| Albanian | the foot (measurement) | tridhjetë centimetra | "Thirty centimeters" is no translation |
