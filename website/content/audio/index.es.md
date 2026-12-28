---
title: "Crear audio con al-tools"
description: "Paso a paso: crear el audio que le falta a un idioma con una voz de Google y enviarlo a app.ankilangs.org."
weight: 46
---

# Crear audio con al-tools

`al-tools` es un programa para la línea de comandos. Con `al-tools audio`, una voz de Google dice todas las palabras que todavía no tienen audio, y la app web recibe los archivos.
No tienes que copiar nada.

```
app.ankilangs.org ── palabras sin audio ─► al-tools ── texto ──► Google
        ▲                                   │  ▲                   │
        └────────── archivos de audio ──────┘  └─────── voz ───────┘
```

**¿Es lo que necesitas?**

- Quieres grabar algunas palabras con tu propia voz: hazlo [en la app web](/app/listen#grabar-una-palabra). Una buena grabación de una persona siempre es mejor, y no necesitas nada de esta página.
- Eres revisor y un audio está mal: márcalo en la app. Un administrador crea uno nuevo.
- Eres [administrador](/app/admins) y muchas palabras necesitan audio: sigue leyendo.

## Qué necesitas

- Una cuenta de **administrador** en la app web. Solo los administradores pueden crear una clave.
- Un ordenador con Linux o macOS, o Windows con [WSL](https://learn.microsoft.com/es-es/windows/wsl/install)
- Una cuenta de Google con un método de pago. Google lo pide aunque no pagues nada.

Los pasos 1 a 3 solo se hacen una vez.

## ¿Cuánto cuesta?

Google cuenta los caracteres que envías. Todas las palabras de un idioma de nuestra lista suman solo entre **4.000 y 10.000 caracteres**.

| Voces | Gratis cada mes | Idiomas |
|---|---|---|
| Standard | 4 millones de caracteres | Árabe, canarés, hindi, maratí, neerlandés, noruego, portugués, ruso, sueco, tamil |
| Studio | 1 millón de caracteres | Alemán, español, francés, inglés |
| Journey | No está en la lista de precios | Italiano |
| Gemini | Nada es gratis, cada palabra cuesta un poco | Albanés, farsi y todos los idiomas con `--gemini` |

Así que en la mayoría de los idiomas no pagas nada. Esto era así en diciembre de 2026: mira los [precios de Google](https://cloud.google.com/text-to-speech/pricing) y empieza con
`--limit 5`. Un [presupuesto](https://docs.cloud.google.com/billing/docs/how-to/budgets) te envía un correo cuando gastas más de lo que quieres. El presupuesto normal solo avisa, no detiene los gastos.

## 1. Instalar al-tools

1. Instala [Git](https://git-scm.com/downloads) y [uv](https://docs.astral.sh/uv/getting-started/installation/). `uv` instala Python y todo lo demás que necesita `al-tools`.
2. Descarga AnkiLangs y entra en la carpeta:

   ```bash
   git clone https://github.com/ankilangs/ankilangs
   cd ankilangs
   ```

3. Pruébalo. Ves una lista de opciones:

   ```bash
   uv run al-tools audio --help
   ```

## 2. Preparar Google Cloud

1. Abre la [consola de Google Cloud](https://console.cloud.google.com/) y [crea un proyecto](https://console.cloud.google.com/projectcreate). Apunta su **ID**, por ejemplo `my-audio-123456`.
2. [Activa la facturación](https://console.cloud.google.com/billing) del proyecto.
3. Activa la [Cloud Text-to-Speech API](https://console.cloud.google.com/apis/library/texttospeech.googleapis.com) en el proyecto.
4. Instala la [Google Cloud CLI](https://docs.cloud.google.com/sdk/docs/install).
5. Inicia sesión. El segundo comando abre el navegador. Escribe el ID de tu proyecto:

   ```bash
   gcloud config set project my-audio-123456
   gcloud auth application-default login
   gcloud auth application-default set-quota-project my-audio-123456
   ```

**Solo para albanés, farsi y `--gemini`:** activa también la [Agent Platform API](https://console.cloud.google.com/apis/library/aiplatform.googleapis.com) y da a tu cuenta el rol
`roles/aiplatform.user`. Quien es propietario del proyecto ya tiene los permisos necesarios.

## 3. Crear una clave para la app web

![El lugar de la página Accounts donde se crea una clave de API](key.png "En la página «Accounts», debajo de la lista de personas")

1. En la app web, abre **Accounts** y ve a **Your API keys**.
2. Escribe para qué es la clave, por ejemplo «audio, laptop». Haz clic en **New key**.
3. Copia la clave ahora. La app no la muestra otra vez.
4. Dásela a `al-tools`. Este comando espera la clave. Pégala y pulsa Intro. No la verás, y no queda en el historial de tu terminal:

   ```bash
   read -rs AL_API_KEY && export AL_API_KEY
   ```

Solo vale para esta ventana del terminal: repítelo en cada ventana nueva.

> [!WARNING]
> Con la clave se puede hacer casi todo lo que tú puedes hacer en la app. No la compartas ni la guardes en un archivo del proyecto. ¿La has perdido? Bórrala en la misma página y crea otra.

## 4. Crear el audio

Crea primero solo unos pocos archivos. `-l` es el idioma:

```bash
uv run al-tools audio -l es_es --limit 5
```

Ves cada palabra y por qué necesita audio:

```
1 of 5: el invierno (missing)
2 of 5: la primavera (out of date)
3 of 5: la llave (marked)
…
Made 5 audio files. A reviewer can check them in the app now.
```

- **missing:** la palabra no tiene audio.
- **out of date:** alguien cambió el texto después de crear el audio.
- **marked:** un revisor dice que el audio está mal. El audio nuevo tiene otra voz, si hay otra.

Escucha los archivos nuevos en la [tabla](/app/table) de la app. ¿Están bien? Crea todos los demás:

```bash
uv run al-tools audio -l es_es
```

Hay una pausa de un segundo entre dos archivos, así que 300 palabras tardan unos minutos. Puedes parar cuando quieras con Ctrl+C. Cada archivo se envía enseguida, y la próxima vez se sigue con el resto.

### Códigos de los idiomas

| Código | Idioma | Código | Idioma |
|---|---|---|---|
| `ar_xa` | Árabe | `mr_in` | Maratí |
| `de_de` | Alemán | `nb_no` | Noruego |
| `en_us` | Inglés | `nl_nl` | Neerlandés |
| `es_es` | Español | `pt_pt` | Portugués |
| `fa_ir` | Farsi | `ru_ru` | Ruso |
| `fr_fr` | Francés | `sq_al` | Albanés |
| `hi_in` | Hindi | `sv_se` | Sueco |
| `it_it` | Italiano | `ta_in` | Tamil |
| `kn_in` | Canarés | | |

Para el latín no hay voz.

### Solo algunas palabras

| Quieres | Comando |
|---|---|
| Todo lo que los revisores marcaron como mal, en todos los idiomas | `uv run al-tools audio --marked` |
| Lo mismo en un idioma | `uv run al-tools audio -l es_es --marked` |
| Una palabra que necesita audio | `uv run al-tools audio -l es_es --word "el perro"` |
| Una palabra, aunque su audio no esté marcado | `uv run al-tools audio -l es_es --word "el perro" --force` |
| Dos palabras | `uv run al-tools audio -l es_es --word "el perro" --word "el gato"` |
| Otro tipo de voz: Gemini | `uv run al-tools audio -l es_es --word "el perro" --force --gemini` |

Escribe la palabra exactamente como en la app, con su artículo. Después de `--force`, los revisores tienen que revisar el audio otra vez.

## 5. Que lo revise una persona

Las voces de Google se equivocan a menudo con palabras sueltas: un acento en la sílaba equivocada o una pronunciación inglesa. Por eso el audio nuevo siempre cuenta como «no revisado». Los revisores lo oyen al
[escuchar las palabras](/app/listen), y quien marcó una palabra puede escucharla otra vez.

Los archivos están en la próxima versión de los mazos. No tienes que enviar nada a GitHub.

## La voz pronuncia mal una palabra

Muchas veces basta con otra voz: usa `--force` o `--force --gemini`. Si no ayuda, dile a la voz qué tiene que decir. El texto de la tarjeta no cambia.

![El campo para el texto de la voz](voice.png "La ventana «New audio» de una palabra")

1. En **Table**, haz clic en el nombre del concepto, en la primera columna.
2. Haz clic en **New audio** junto a la palabra y abre **Audio from \`al-tools audio\`**.
3. Escribe en **Text for the voice** lo que la voz tiene que leer:

   | Problema | Texto para la voz |
   |---|---|
   | Acento en la sílaba equivocada en ruso | Una tilde (U+0301) después de la vocal: `замо́к` (cerradura), `за́мок` (castillo) |
   | La voz lee mal una abreviatura o una palabra extranjera | Otra forma de escribirla que suene bien |
   | Necesitas una pausa o sonidos exactos | [SSML](https://docs.cloud.google.com/text-to-speech/docs/ssml), y elige **This text is SSML**. Gemini no lo puede leer |

4. Haz clic en **Remove the audio, so that \`al-tools audio\` makes it again**.
5. Ejecuta `uv run al-tools audio -l ru_ru --word "замок"`.

¿Nada ayuda? Pide a una persona que [grabe la palabra](/app/listen#grabar-una-palabra).

## Probar sin riesgo

Puedes probarlo todo con una copia de la app en tu propio ordenador. Para eso también necesitas `make`, [Node.js](https://nodejs.org/) 22 o posterior y `ffmpeg`.

1. En la carpeta `ankilangs`, ejecuta `make dev`. En el texto que aparece, abre el enlace de «Ada». En tu copia eres administrador.
2. [Crea allí una clave](#3-crear-una-clave-para-la-app-web).
3. En un segundo terminal, entra en la misma carpeta y usa tu copia:

   ```bash
   read -rs AL_API_KEY && export AL_API_KEY
   export AL_APP_URL=http://localhost:8000
   uv run al-tools audio -l es_es --limit 3
   ```

Google también cuenta estos caracteres. Cierra ese terminal cuando termines, para que tu trabajo de verdad no vaya a la copia.

## Si algo no funciona

Si el mensaje de error es largo, lee primero la última línea.

| Mensaje | Qué hacer |
|---|---|
| `Set AL_API_KEY` | Falta la clave o está mal. Repite el [paso 3](#3-crear-una-clave-para-la-app-web) en este terminal |
| `No answer from https://…` | Comprueba tu conexión, y la dirección en `AL_APP_URL` si pusiste una |
| `Your default credentials were not found` | Ejecuta `gcloud auth application-default login` |
| `… API has not been used in project … or it is disabled` | Activa la API ([paso 2](#2-preparar-google-cloud)) y espera unos minutos. ¿El proyecto del mensaje es el tuyo? Si no, ejecuta el último comando del paso 2 |
| `This API method requires billing to be enabled` | Activa la facturación del proyecto |
| `Permission 'aiplatform.endpoints.predict' denied` | Tu cuenta necesita el rol `roles/aiplatform.user` |
| `429` o `Quota exceeded` | Has ido demasiado rápido. Espera un minuto y usa `--delay 5` |
| `No new audio needed for: …` | La palabra tiene un audio bueno. Márcalo como mal en la app o usa `--force` |
| `Not in the app: …` | Escribe la palabra exactamente como en la app, con su artículo |
| `There are no voices for la_la` | No hay voz para ese idioma. Una persona tiene que grabar las palabras |
| `Gemini cannot read SSML` | Usa esa palabra sin `--gemini` |

¿No avanzas? [Abre un issue](https://github.com/ankilangs/ankilangs/issues/new/choose) o escribe a [info@ankilangs.org](mailto:info@ankilangs.org). Nunca envíes tu clave.
