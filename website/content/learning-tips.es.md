---
title: "Consejos para aprender"
description: "Consejos para aprender un idioma con Anki: hábitos, opciones del mazo y los cuatro tipos de tarjeta."
weight: 30
---

# Consejos para aprender

## Consejos para estudiar

- **Estudia con regularidad**: un poco cada día es mejor que mucho de vez en cuando
- **Habla en voz alta**: en las tarjetas de pronunciación, di siempre la respuesta en voz alta
- **Usa el audio**: escucha con atención la pronunciación en todas las tarjetas con audio
- **Tómate tu tiempo**: intenta recordar antes de mostrar la respuesta
- **Sé sincero**: elige «Otra vez» si no recordaste la respuesta con rapidez


## Ajustar las opciones del mazo

No estudies demasiadas tarjetas nuevas al día, o pronto será demasiado. El valor normal de 20 en **Tarjetas nuevas/día** es un buen comienzo.

Te recomendamos mucho activar el **enterramiento** de tarjetas relacionadas (en inglés, burying). Si no, Anki puede preguntarte la *lectura* de una palabra que acabas de ver en la
*pronunciación*. Es demasiado fácil y a la larga perjudica: unas semanas después no tienes ese contexto y no sabes la palabra. Tampoco lo tienes en la vida real, cuando lees una palabra.

![Las opciones de enterramiento en las opciones de mazo de Anki](../screenshots/options_burying.png)

Activa también **FSRS** (Free Spaced Repetition Scheduler), porque calcula mejor cuándo repasar.

Lo mejor es no poner un orden fijo de las tarjetas: en el mundo real tienes que recordar las palabras sin contexto. Pon el orden de recogida (**New card gather order**) en «Deck, then random notes»
y el orden de las tarjetas nuevas (**New card sort order**) en «Random».

Encontrarás más sobre los ajustes en la [documentación de Anki](https://docs.ankiweb.net/) (en inglés).


## Aprender primero las palabras más importantes

En los mazos de 625 palabras, cada palabra tiene una etiqueta que dice lo pronto que la necesita un principiante:

| Etiqueta | Significado | Palabras |
|---|---|---|
| `AnkiLangs::Priority::1_Essential` | Presentarse, preguntar, comer, comprar y orientarse | unas 165 |
| `AnkiLangs::Priority::2_Useful` | Vida diaria | unas 290 |
| `AnkiLangs::Priority::3_Later` | Puedes aprenderlas al final | unas 175 |

**Para aprender primero las más importantes:**

1. Haz clic en «Explorar» (Browse) y busca `tag:AnkiLangs::Priority::1* is:new`
2. Selecciona todas las tarjetas (Ctrl+A / Cmd+A)
3. En el menú «Tarjetas» (Cards), elige cambiar la posición («Reposition...»). Posición inicial: 0, paso: 1, y activa «Shift position of existing cards»
4. En las opciones del mazo, pon **New card gather order** en «Ascending position». Deja **New card sort order** en «Random»

Más tarde puedes hacer lo mismo con `2*`. Si no quieres estudiar un grupo, busca por ejemplo
`tag:AnkiLangs::Priority::3*` y suspende las tarjetas (mira [abajo](#saltarse-la-ortografía-o-la-lectura)).

**Nota**: si pones tus propias etiquetas a nuestras notas, una actualización las quita. Usa marcas de color (flags, Ctrl+1 a Ctrl+7).


## Tipos de tarjeta

La mayoría de los mazos de AnkiLangs tiene cuatro tipos de tarjeta que se complementan:

### Pronunciación
Ves la palabra en tu idioma y la dices en voz alta en el idioma nuevo. Cuida la pronunciación.

Ejemplo: hablas español y aprendes inglés. Ves «el ojo», piensas unos segundos y dices en voz alta «the eye», con buena pronunciación inglesa.

### Escucha
Oyes la palabra en el idioma nuevo y recuerdas qué significa. Así entrenas la comprensión oral.

Ejemplo: oyes «the eye» sin ver ningún texto y, unos segundos después, recuerdas que significa «el ojo».

### Lectura
Ves la palabra en el idioma nuevo y recuerdas qué significa. Así entrenas la comprensión lectora.

Ejemplo: lees «the eye» y, unos segundos después, recuerdas que significa «el ojo».

### Ortografía
Ves la palabra en tu idioma, la oyes en el idioma nuevo y la deletreas. Puedes escribirla en papel, deletrearla solo en tu cabeza o usar la pizarra de las apps de Anki para el móvil.

Ejemplo: lees «el ojo» y a la vez oyes «the eye». Unos segundos después sabes cómo se escribe: t-h-e-ESPACIO-e-y-e.


## Saltarse la ortografía o la lectura

No todo el mundo quiere practicar los cuatro tipos. Puedes suspender los que no te interesen. Quizá quieres sobre todo hablar y entender, o todavía no conoces la escritura del idioma nuevo.
¡Todo eso lo puedes aprender más tarde!

**Para suspender un tipo de tarjeta:**

1. Abre tu mazo en Anki
2. Haz clic en «Explorar» (Browse)
3. Elige el mazo en la barra de la izquierda
4. Busca el tipo de tarjeta (por ejemplo `card:Spelling` o `card:Reading`)
5. Selecciona todas las tarjetas (Ctrl+A / Cmd+A)
6. Haz clic con el botón derecho y elige suspender (Toggle Suspend), o pulsa Ctrl+J / Cmd+J

![El explorador de Anki con tarjetas Spelling seleccionadas y el menú con Toggle Suspend](../screenshots/suspend_card_types.png)

**Nota**: puedes volver a activar las tarjetas cuando quieras. Las tarjetas suspendidas no cambian tu progreso en los demás tipos.


## Mazos de pares mínimos

En los mazos de pares mínimos es importante:

- **Escucha con atención**: fíjate en las pequeñas diferencias entre los sonidos
- **Repite en voz alta**: después de la respuesta, di las dos palabras
- **Escucha el audio varias veces**: las que necesites
- **Practica con regularidad**: un rato corto cada día es mejor que mucho de vez en cuando
