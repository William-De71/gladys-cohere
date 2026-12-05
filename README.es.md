# Gladys Cohere

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-cohere?sort=semver)](https://github.com/William-De71/gladys-cohere/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-cohere/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-cohere/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Cohere para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) que hace funcionar el asistente de Gladys con **Cohere**: los modelos Command de la empresa canadiense de IA, hechos para usar herramientas en 48 idiomas. Una vez seleccionada en Ajustes → Inteligencia artificial, el modelo elegido responde al chat, controla sus dispositivos, crea escenas, responde a la acción de escena «preguntar a la IA» y redacta el resumen semanal, con la clave de prueba gratuita que Cohere entrega al registrarse, con o sin cuenta Gladys Plus.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin relación con Cohere. **Aún no probada con una clave real de Cohere**: las solicitudes siguen la referencia oficial de la API de Cohere (Chat API v2) y las pruebas se ejecutan contra una API simulada; solo la respuesta a una clave errónea se capturó de la API real. Sus comentarios son bienvenidos.

## Funcionalidades

- **Proveedor de IA** (`type: "ai"`, Gladys 5.3+): todas las solicitudes de IA de Gladys van a Cohere: el chat con sus llamadas a herramientas, el enrutador de intenciones, la acción de escena «preguntar a la IA» y el resumen semanal.
- **Dos modelos**: un modelo del chat (Command A+ por defecto, lee las imágenes del chat) y un modelo del enrutador (Command R7B), entre Command A+, Command A, Command A Reasoning, Command R, Command R7B o cualquier otro identificador de modelo de Cohere.
- **Razonamiento** del modelo del chat (desactivado, corto, medio, ilimitado) mediante el parámetro `thinking` de Cohere, para los modelos que razonan.
- **Pensada para la clave de prueba**: las llamadas del mes se cuentan sobre las 1000 de una clave de prueba, un desencadenador de escena avisa al 90 % y un mes agotado se indica como tal, sin reintentos inútiles.
- **Acción de escena «traducir un texto»**: Command A Translate, el modelo de traducción de Cohere, traduce un texto a uno de 23 idiomas; la traducción es una salida para las acciones siguientes.
- **Desencadenadores de escena**: el asistente falla (clave rechazada, facturación, llamadas del mes agotadas, límite por minuto, modelo no disponible, API inaccesible) y vuelve a responder, una vez por fallo; las llamadas de prueba se agotan, una vez al mes.
- **Widget del panel**: llamadas del mes, solicitudes y tokens del día y del mes, tokens por día durante 30 días, última respuesta y último error.
- Botón **Probar la conexión**; la pantalla de configuración muestra si Cohere acepta la clave y conoce los modelos, sin generar nada.
- Inglés, francés, alemán y español.

## Funcionamiento

![Arquitectura: Gladys habla con el contenedor de la integración, que habla con la API de Cohere por HTTPS (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "AI request (OpenAI format) over WebSocket" --> I[gladys-cohere container]
  I -- "completion, scene events, widget" --> G
  I -- "HTTPS /v2/chat" --> C[Cohere api.cohere.com]
  I -- "HTTPS /v1/models (nothing generated)" --> C
  C -- "runs the model" --> M[Command A+, Command R7B…]
```

Todo el bucle agéntico (prompts, herramientas, historial, redimensionado de imágenes) se queda en Gladys; la integración elige el modelo y traduce cada solicitud y su respuesta entre el formato OpenAI de Gladys y la Chat API v2 de Cohere:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant C as Cohere
  U->>G: "Turn on the living room"
  G->>I: router request (purpose intent-classification)
  I->>C: command-r7b-12-2024
  C-->>I: "devices"
  I-->>G: completion
  G->>I: chat request with the device tools, tool_choice required
  I->>C: command-a-plus-05-2026, tool_choice REQUIRED, thinking disabled
  C-->>I: tool_plan + tool call device_set_value
  I-->>G: completion with tool_calls
  G->>G: runs the tool, adds the result
  G->>I: chat request with the tool result
  I->>C: same model, history
  C-->>I: "The living room is on." + billed units
  I-->>G: completion
  G->>U: "The living room is on."
```

Lo que gestiona la integración: llamadas a herramientas y resultados siempre emparejados (los identificadores que Gladys escribe para las llamadas que no tienen, como `unknown`, reciben uno estable; una llamada sola recibe un resultado de relleno); los nombres de herramientas con guion, que Cohere rechaza, se envían con un alias estable y se traducen de vuelta; `tool_choice` en los términos de Cohere (`REQUIRED`, `NONE`); los textos de sistema reunidos al principio; el razonamiento fuera de la respuesta; una generación detenida por Cohere (`finish_reason` `ERROR` o `TIMEOUT`) convertida en fallo, nunca en un turno vacío; y los límites que Gladys impone a una respuesta. Un 429 por minuto o un 5xx se reintenta mientras el tiempo de espera del núcleo lo permita (18 s para el enrutador, 110 s para el chat); las llamadas del mes agotadas fallan de inmediato con su motivo.

### Transporte

`transports: ["cloud"]`: todo va a `api.cohere.com` por HTTPS. **Cohere ve cada mensaje del chat, el historial, las definiciones y los resultados de las herramientas (el estado de los dispositivos que consulta el asistente) y las imágenes del chat**, y las respuestas controlan sus dispositivos y escenas. Cohere guarda las solicitudes y las respuestas 30 días y puede usarlas para el entrenamiento salvo que usted lo desactive (panel → Settings → Data Controls). Gladys nunca recurre a Gladys Plus cuando Cohere falla: el chat dice qué ocurre. `/data` solo guarda los contadores de consumo del widget.

## Modelos

| Opción              | Identificador del modelo      | Uso                                                                     | Razonamiento           |
| ------------------- | ----------------------------- | ----------------------------------------------------------------------- | ---------------------- |
| Command A+          | `command-a-plus-05-2026`      | Chat (por defecto): el mejor con herramientas, lee imágenes             | de desactivado a total |
| Command A           | `command-a-03-2025`           | Chat, 256K de contexto                                                  | ninguno                |
| Command A Reasoning | `command-a-reasoning-08-2025` | Chat que razona (escenas complejas)                                     | de desactivado a total |
| Command R           | `command-r-08-2024`           | Chat o enrutador, más barato                                            | ninguno                |
| Command R7B         | `command-r7b-12-2024`         | Enrutador (por defecto): el más pequeño y rápido                        | ninguno                |
| Otro modelo         | su identificador              | Cualquier modelo de chat de la documentación de Cohere con herramientas | según lo elegido       |
| Command A Translate | `command-a-translate-08-2025` | Solo la acción de escena de traducción                                  | ninguno                |

Comprobado el 5 de diciembre de 2026. Los identificadores de Cohere llevan su fecha y no tienen alias «latest»; «Otro modelo» admite un sucesor. El estado avisa cuando un modelo elegido no está entre los modelos de chat de la clave o está obsoleto.

## Escenas y widget

![El widget de consumo: llamadas del mes de 1000, solicitudes y tokens del día, tokens del mes, errores, tokens por día, modelos, última solicitud y último error (ilustración generada, no es una captura de pantalla)](docs/assets/widgets.es.png)

- **Acción «Cohere: traducir un texto»**: campos `text` (se admiten variables de escena, 20 000 caracteres como máximo) y `language` (23 idiomas, inglés por defecto); salida `translation`. El prompt es el de la documentación de Cohere.
- **Desencadenador «Cohere: el asistente falla»**: variables `kind` (`auth`, `billing`, `quota`, `rate_limit`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; filtro por tipo. Una solicitud rechazada (HTTP 400, un modelo que no puede leer una imagen) solo afecta a esa solicitud y no desencadena nada.
- **Desencadenador «Cohere: el asistente vuelve a responder»**: variable `down_minutes`.
- **Desencadenador «Cohere: llamadas de prueba casi agotadas»**: una vez al mes, a las 900 de las 1000 llamadas de una clave de prueba; variables `used`, `left`, `limit`, `percent`.
- **Widget «Consumo Cohere»**: contado por la integración a partir del `usage` de cada respuesta (unidades facturadas); las llamadas hechas fuera de Gladys con la misma clave no se incluyen. El panel de Cohere sigue siendo la referencia.

Ejemplos:

- _Llamadas de prueba casi agotadas_ → enviar un mensaje de Telegram: «Quedan {{triggerEvent.data.left}} llamadas de Cohere este mes».
- _Llega un invitado_ → **traducir** el mensaje de bienvenida al alemán → decir `{{translation}}` por el altavoz de la entrada.
- _Cuando el asistente falla_ (tipo `quota`) → avisar al administrador para que cambie a una clave de producción.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (proveedores de IA); las instancias anteriores no pueden instalar la integración.
- Una cuenta de Cohere: la clave de prueba se crea al registrarse, en [dashboard.cohere.com/api-keys](https://dashboard.cohere.com/api-keys).

### Claves y límites

- **Clave de prueba** (gratuita): 1000 llamadas al mes, 20 por minuto y modelo de chat, no apta para producción ni uso comercial. Un turno de chat hace al menos dos llamadas (enrutador y luego chat), más cuando se llaman herramientas.
- **Clave de producción**: pago por uso, sin límite mensual. Cohere indica que los modelos más recientes (Command A+, Command A Reasoning) mantienen los límites de prueba con una clave de producción hasta que su equipo comercial los aumente.

## Instalación

- **Desde la tienda**: Integraciones → Cohere → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-cohere`.
- **Modo desarrollador**: ejecute `npm start` con las variables que proporciona Gladys (vea Desarrollo).

## Configuración

| Campo o botón                    | Valor por defecto | Significado                                                                |
| -------------------------------- | ----------------- | -------------------------------------------------------------------------- |
| Clave de API de Cohere           | —                 | Obligatoria, un secreto: nunca se vuelve a mostrar ni se registra          |
| Tipo de clave                    | Prueba            | Prueba (1000 llamadas al mes, contadas) o producción                       |
| Modelo del chat                  | Command A+        | Chat, creación de escenas, resumen semanal                                 |
| Modelo del enrutador             | Command R7B       | Clasifica cada mensaje antes de la respuesta, en menos de 20 s             |
| Identificador del otro modelo    | —                 | Se usa cuando un modelo está en «Otro modelo»                              |
| Razonamiento                     | Desactivado       | Del modelo del chat, cuando razona; el enrutador nunca razona              |
| Longitud máxima de una respuesta | 4096 tokens       | Sin el razonamiento, que tiene su propio espacio                           |
| Probar la conexión               | —                 | Una respuesta corta de cada modelo, con su tiempo y las llamadas restantes |

## Uso

1. En Gladys (Integraciones → Cohere → Configuración): pegue la clave de API, elija los modelos y pulse **Probar la conexión**.
2. Ajustes → **Inteligencia artificial**: elija **Cohere** como proveedor.
3. Hable con Gladys en el chat; añada el widget a un panel; use los desencadenadores y la acción de traducción en sus escenas.

## Desarrollo

```bash
npm install
npm test                       # node --test, a fake Cohere API on 127.0.0.1, never the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (proporcionadas por Gladys en modo desarrollador), y la integración lee `TZ`. `DEBUG=gladys-integration-sdk` muestra los registros del SDK.

Las pruebas cubren el cliente HTTP (errores, reintentos, plazos, páginas de modelos), la lista de modelos, la conversión en ambos sentidos (`validateAiCompletion` del SDK, emparejamiento, alias de herramientas), el gestor del chat (modelos por propósito, razonamiento, parámetro rechazado, generaciones detenidas), la traducción, los desencadenadores, los contadores de consumo, el widget (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de release y toda la integración contra el Gladys simulado del SDK. `test/structure.test.js` congela cada clave que guardan los usuarios.

## Proceso de release

![Pipeline de release (ilustración)](docs/assets/release-pipeline.svg)

Cada merge en `main` ejecuta la CI y luego calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → minor, `fix` / `perf` → patch, `!` o `BREAKING CHANGE` → major (un minor por debajo de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` por sí solos no publican nada. Se genera la sección del changelog, se publica la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de release, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). No edite nunca `CHANGELOG.md` a mano.
- 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar.
- **Rama protegida**: los rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La release hace push con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no se inician con una etiqueta: la release los llama, o puede ejecutarlos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una release.
- Tras la primera release, haga público el paquete de `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Vea [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas indicando las versiones de Gladys y de la integración, los modelos elegidos, el tipo de clave (prueba o producción) y el mensaje de **Probar la conexión**. No pegue nunca su clave de API.

## Contribuir

Las issues y pull requests son bienvenidas, sobre todo de personas con una clave de Cohere: una solicitud que falla (sin la clave) ayuda mucho. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request y mantenga sin cambios cada clave guardada (vea [CLAUDE.md](CLAUDE.md)).

## Seguridad

Vea [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. La clave de API es un campo `secret`: nunca se registra, nunca se escribe en `/data` y solo se envía a `api.cohere.com` por HTTPS.

## Capturas próximamente

Las imágenes de arriba son ilustraciones, no capturas de pantalla. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (la configuración con su estado), `ai-settings.png` (Cohere elegido en Ajustes → Inteligencia artificial), `chat.png` (un chat que enciende un dispositivo), `scene-translate.png` (la acción de traducción en una escena).

## Licencia

[Apache License 2.0](LICENSE) — vea también [NOTICE](NOTICE). Cohere y Command son marcas de Cohere Inc.; los nombres de los modelos pertenecen a sus propietarios. Este proyecto no está afiliado, respaldado ni patrocinado por Cohere. Gracias a la documentación y al SDK de Gladys, y a la documentación de Cohere.
