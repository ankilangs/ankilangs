---
title: "Para administradores"
description: "Invitar a revisores, leer sus cambios y comentarios y encontrar tareas pendientes en app.ankilangs.org."
weight: 60
bookHidden: true
old_addresses:
  - /es/audio/
---

# Para administradores

Los administradores ayudan a los revisores y deciden lo que un revisor no puede decidir. Sus páginas solo están en inglés. Lo mejor es poner también la app en inglés: así todo se ve como aquí.

Cómo tener la app en tu propio servidor se explica (en inglés) en [Host the web app](https://github.com/ankilangs/ankilangs/blob/main/docs/webapp-hosting.md).

## Invitar a un revisor

![El formulario para invitar a un revisor](invite.png)

1. Abre **Accounts** y haz clic en **Invite a reviewer**.
2. Escribe el nombre y elige los idiomas que esa persona **sabe muy bien**. Podrá cambiar y confirmar todas las palabras de esos idiomas.
3. Haz clic en **Create the login link** y copia el enlace. La app no lo muestra otra vez.
4. Envíaselo a esa persona y a nadie más. Funciona durante 14 días.

Mucha gente no sabe para qué sirve la app y piensa en Anki. Por eso, añade unas palabras, por ejemplo:

> ¡Hola! Este es tu enlace para revisar las palabras en español de AnkiLangs: *enlace*
>
> No es para aprender: oyes palabras que ya sabes y tocas las que están mal. Así, quienes aprenden tienen mejores tarjetas en Anki. Más información:
> https://ankilangs.org/es/app/

¿El enlace se perdió o es demasiado antiguo? **New login link** crea uno nuevo. **Cancel access** cierra la sesión de esa persona en todos sus dispositivos; sus cambios se quedan.

## Leer los cambios

![La lista de cambios](changes.png)

**Changes** muestra quién cambió qué. Una corrección de un revisor cuenta enseguida como revisada, así que esta es la segunda mirada. Escucha las grabaciones nuevas y compara el texto anterior con el nuevo.

- **Undo** anula un cambio.
- Haz clic en el nombre de una persona para ver solo sus cambios. Ahí, **Undo all** los anula todos.
- Los cambios de una persona sin una pausa larga van juntos. Sus revisiones ocupan una sola línea, para que veas las correcciones. Haz clic en la línea para abrirla.
- Con las listas de arriba ves solo un idioma, solo las correcciones, solo las marcas y los comentarios o solo el trabajo de los agentes.
- Con atajos: `J` y `K` mueven, `Espacio` reproduce el audio, `O` abre la tarjeta, `X` deshace el cambio tras una pregunta y `C` marca como leído todo hasta aquí.
- **Mark all as read** oculta los cambios que ya has visto. No se borra nada.

## Encontrar tareas pendientes

![La tabla con la lista de tareas de los comentarios](todo.png)

El filtro de **Table** tiene listas de tareas. Las más importantes:

| Lista | Qué hay que hacer |
|---|---|
| Comments | Un revisor escribió algo. Léelo en la ventana del concepto y ciérralo |
| Audio marked by a reviewer, Audio out of date, Audio missing | [Crear audio nuevo](https://github.com/ankilangs/ankilangs/blob/main/docs/audio.md) o grabarlo |
| Text marked by a reviewer | Corregir el texto o preguntar al revisor |
| Hints missing | Dos tarjetas tienen la misma pregunta. Escribe una pista |
| Words missing | Un idioma todavía no tiene palabra para un concepto |

**Next** salta a la siguiente palabra pendiente de la lista.

## Cambiar un concepto

Haz clic en el nombre de un concepto en la primera columna. La ventana muestra sus palabras en todos los idiomas, las pistas y los mazos. También puedes:

- separarlo con **Split**, si tiene dos significados que necesitan dos tarjetas
- unirlo a otro con **Merge**, si los dos significan lo mismo

En ambos casos, quienes aprenden conservan su progreso.

## Crear un mazo nuevo

1. Abre **Decks** y haz clic en **New deck**.
2. Elige el idioma que hablan quienes aprenden y el idioma que aprenden.
3. Haz clic en **Create the deck**. El mazo tiene las 625 palabras, con todas las palabras y el audio que ya hay en la app.

El próximo pull request con datos nuevos contiene los archivos del mazo y su página en el sitio web. Lee los textos antes de aceptarlo.

## Leer los comentarios del público

**Feedback** tiene los mensajes de personas sin cuenta. Corrige la tarjeta, responde si dejaron una dirección y borra el mensaje.

## Crear una clave de API

`al-tools` necesita una clave para enviar audio a la app. Se crea en tu perfil: haz clic en el icono de arriba a la derecha. Mira [Crear audio con al-tools](https://github.com/ankilangs/ankilangs/blob/main/docs/audio.md).

Para un agente con una tarea pequeña, crea una clave con el rol **Reviewer**, solo los idiomas necesarios y una fecha de fin. Con ella no puede hacer el trabajo de un administrador.
