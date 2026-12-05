# Gladys Cohere

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-cohere?sort=semver)](https://github.com/William-De71/gladys-cohere/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-cohere/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-cohere/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Cohere for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration that runs the assistant of Gladys on **Cohere**: the Command models of the Canadian AI company, built for tool use in 48 languages. Once selected in Settings → Artificial Intelligence, the model you chose answers the chat, controls your devices, creates scenes, answers the "ask the AI" scene action and writes the weekly digest — with the free trial key Cohere gives at sign-up, with or without a Gladys Plus account.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with Cohere. **Not tested with a real Cohere key yet**: the requests follow the official API reference of Cohere (Chat API v2), and the tests run against a fake API; only the answer to a wrong key was captured from the real API. Feedback welcome.

## Features

- **AI provider** (`type: "ai"`, Gladys 5.3+): every AI request of Gladys goes to Cohere — the chat with its tool calls, the intent router, the scene "ask the AI" action, the weekly digest.
- **Two models**: a chat model (Command A+ by default, reads the chat images) and a router model (Command R7B), among Command A+, Command A, Command A Reasoning, Command R, Command R7B or any other model id of Cohere.
- **Reasoning** of the chat model (off, short, medium, unlimited) through Cohere's `thinking` parameter, for the models that think.
- **Trial key friendly**: the calls of the month are counted against the 1,000 of a trial key, a scene trigger warns at 90 %, and a spent month is named as such, never retried in vain.
- **Scene action "translate a text"**: Command A Translate, Cohere's translation model, turns a text into one of 23 languages; the translation is an output for the next actions.
- **Scene triggers**: the assistant fails (key refused, billing, calls of the month spent, rate limit, model unavailable, API unreachable) and answers again — once per failure; the trial calls run low — once a month.
- **Dashboard widget**: calls of the month, requests and tokens of the day and of the month, tokens per day over 30 days, last answer and last error.
- **Test the connection** button; the configuration screen shows whether Cohere accepts the key and knows the models, without generating anything.
- English, French, German and Spanish.

## How it works

![Architecture: Gladys talks to the integration container, which talks to the Cohere API over HTTPS (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "AI request (OpenAI format) over WebSocket" --> I[gladys-cohere container]
  I -- "completion, scene events, widget" --> G
  I -- "HTTPS /v2/chat" --> C[Cohere api.cohere.com]
  I -- "HTTPS /v1/models (nothing generated)" --> C
  C -- "runs the model" --> M[Command A+, Command R7B…]
```

The whole agentic loop (prompts, tools, history, image resizing) stays in Gladys; the integration picks the model and translates each request and its answer between the OpenAI format of Gladys and the Chat API v2 of Cohere:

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

What the integration handles: tool calls and results always paired (the ids Gladys writes for calls without one, such as `unknown`, get stable ones; a lone call gets a placeholder result); tool names with a hyphen, which Cohere refuses, sent under a stable alias and mapped back; `tool_choice` in Cohere's terms (`REQUIRED`, `NONE`); the system texts gathered first; the thinking kept out of the answer; a generation stopped by Cohere (`finish_reason` `ERROR` or `TIMEOUT`) turned into a failure, never an empty turn; and the bounds Gladys puts on a completion. A per-minute 429 or a 5xx is retried while the time the core waits allows it (18 s for the router, 110 s for the chat); the spent calls of the month fail at once with their reason.

### Transport

`transports: ["cloud"]`: everything goes to `api.cohere.com` over HTTPS. **Cohere sees every chat message, the history, the tool definitions and results (the state of the devices the assistant reads) and the chat images**, and the answers drive your devices and scenes. Cohere keeps prompts and answers 30 days and may use them for training unless you turn it off (dashboard → Settings → Data Controls). Gladys never falls back to Gladys Plus when Cohere fails: the chat says what is wrong. `/data` only keeps the usage counters of the widget.

## Models

| Choice              | Model id                      | Use                                               | Thinking    |
| ------------------- | ----------------------------- | ------------------------------------------------- | ----------- |
| Command A+          | `command-a-plus-05-2026`      | Chat (default): the best with tools, reads images | off to full |
| Command A           | `command-a-03-2025`           | Chat, 256K context                                | none        |
| Command A Reasoning | `command-a-reasoning-08-2025` | Chat that thinks (complex scenes)                 | off to full |
| Command R           | `command-r-08-2024`           | Chat or router, cheaper                           | none        |
| Command R7B         | `command-r7b-12-2024`         | Router (default): the smallest and fastest        | none        |
| Other model         | your id                       | Any chat model of the Cohere docs that uses tools | as asked    |
| Command A Translate | `command-a-translate-08-2025` | The translation scene action only                 | none        |

Checked on 5 December 2026. Cohere ids carry their date and have no "latest" alias; "Other model" takes a successor. The status warns when a chosen model is not in the chat models of the key, or is deprecated.

## Scenes and widget

![The usage widget: calls of the month out of 1,000, requests and tokens of the day, tokens of the month, errors, tokens per day, models, last request and last error (generated illustration, not a screenshot)](docs/assets/widgets.en.png)

- **Action "Cohere: translate a text"**: fields `text` (scene variables allowed, 20,000 characters at most) and `language` (23 languages, English by default); output `translation`. The prompt is the one of the Cohere docs.
- **Trigger "Cohere: the assistant fails"**: variables `kind` (`auth`, `billing`, `quota`, `rate_limit`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; filter by kind. A refused request (HTTP 400, a model that cannot read an image) is about that request only and starts nothing.
- **Trigger "Cohere: the assistant answers again"**: variable `down_minutes`.
- **Trigger "Cohere: trial calls running low"**: once a month at 900 of the 1,000 calls of a trial key; variables `used`, `left`, `limit`, `percent`.
- **Widget "Cohere usage"**: counted by the integration from the `usage` of each answer (billed units); calls made outside Gladys with the same key are not in it. The Cohere dashboard stays the reference.

Examples:

- _Trial calls running low_ → send a Telegram message: "{{triggerEvent.data.left}} Cohere calls left this month".
- _A guest arrives_ → **translate** the welcome message into Spanish → speak `{{translation}}` on the speaker of the hall.
- _When the assistant fails_ (kind `quota`) → notify the administrator to switch to a production key.

## Requirements

- Gladys Assistant **5.3.0** or later (AI providers); older instances cannot install the integration.
- A Cohere account: the trial key is created at sign-up, on [dashboard.cohere.com/api-keys](https://dashboard.cohere.com/api-keys).

### Keys and limits

- **Trial key** (free): 1,000 calls a month, 20 a minute per chat model, not for production or commercial use. A chat turn makes at least two calls (router, then chat), more when tools are called.
- **Production key**: pay as you go, no monthly limit. Cohere says that newer models (Command A+, Command A Reasoning) keep trial limits on a production key until its sales team raises them.

## Installation

- **From the store**: Integrations → Cohere → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-cohere`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button       | Default     | Meaning                                                            |
| --------------------- | ----------- | ------------------------------------------------------------------ |
| Cohere API key        | —           | Required, a secret: never shown again, never logged                |
| Kind of key           | Trial       | Trial (1,000 calls a month, counted) or production                 |
| Chat model            | Command A+  | Chat, scene creation, weekly digest                                |
| Router model          | Command R7B | Sorts every message before the answer, within 20 s                 |
| Other model id        | —           | Used when a model is set to "Other model"                          |
| Reasoning             | Off         | Of the chat model, when it thinks; the router never thinks         |
| Maximum answer length | 4096 tokens | Without the thinking, which gets its own room                      |
| Test the connection   | —           | One short answer from each model, with its time and the calls left |

## Usage

1. In Gladys (Integrations → Cohere → Configuration): paste the API key, choose the models; press **Test the connection**.
2. Settings → **Artificial Intelligence**: choose **Cohere** as the provider.
3. Talk to Gladys in the chat; add the widget to a dashboard; use the triggers and the translation action in your scenes.

## Development

```bash
npm install
npm test                       # node --test, a fake Cohere API on 127.0.0.1, never the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ`. `DEBUG=gladys-integration-sdk` shows the SDK logs.

The tests cover the HTTP client (errors, retries, deadlines, pages of models), the model list, the conversion both ways (`validateAiCompletion` of the SDK, pairing, tool aliases), the chat handler (models per purpose, thinking, refused parameter, stopped generations), the translation, the triggers, the usage counters, the widget (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK. `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the models chosen, the kind of key (trial or production) and the message of **Test the connection**. Never paste your API key.

## Contributing

Issues and pull requests are welcome, especially from people with a Cohere key: a failing request (without the key) helps a lot. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The API key is a `secret` field: never logged, never written to `/data`, sent only to `api.cohere.com` over HTTPS.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (the configuration with its status), `ai-settings.png` (Cohere chosen in Settings → Artificial Intelligence), `chat.png` (a chat that switches a device on), `scene-translate.png` (the translation action in a scene).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). Cohere and Command are trademarks of Cohere Inc.; model names belong to their owners. This project is not affiliated with, endorsed or sponsored by Cohere. Thanks to the Gladys documentation and SDK, and to the Cohere documentation.
