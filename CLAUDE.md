# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** that makes **Cohere** (the Command
models: Command A+, Command A, Command R7B…) the AI provider of a Gladys
instance: a Node.js service (Node 22+, ESM, no build step) in its own
sandboxed Docker container, talking to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js)
and to the official Cohere API (`https://api.cohere.com`, native Chat API v2,
not the OpenAI compatibility API) with the administrator's API key, a free
trial key included. Runtime dependency: the SDK only (plain `fetch`, no
Cohere client). `type: "ai"`, Gladys 5.3.0+, `transports: ["cloud"]`,
`categories: ["assistants"]`. Not affiliated with Cohere.

The contract (SDK README, "AI providers"): one OpenAI-compatible chat
completion in (`messages`, `tools`, `tool_choice`, `max_tokens`, `purpose`,
`categories`, no `model`), one OpenAI-compatible completion out. The agentic
loop (prompts, tools, history) runs in the core; this integration only picks
the model and translates the request and the answer. **Never tested with a
real Cohere key**: request and response shapes follow the API reference
(docs.cohere.com, `llms.txt` and the `.md` pages, read on 2026-12-05); only
the 401 of a wrong key and of a missing key were captured from the real API.

## Commands

```bash
npm install
npm test                                  # node --test; a fake Cohere API on 127.0.0.1
node --test test/chat.test.js             # one file
UPDATE_BASELINE=1 npm test                # rewrite test/fixtures/manifest.baseline.json (on purpose only)
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

## Architecture

```
index.js              SDK wiring only (new GladysIntegration + createApp)
src/app.js            every handler: onAiChat, translation scene action, test button,
                      widget, configuration, status following the requests, quota_low
src/chat.js           the AI provider: model per purpose, thinking per model, retry
                      without it when refused, images only to models that read them,
                      stopped generations (ERROR / TIMEOUT) as failures, usage, hooks
src/convert.js        OpenAI messages of the core <-> Cohere v2: system first, calls and
                      results paired (placeholder ids, lone calls, orphans, duplicates),
                      tool name aliases, tool_choice REQUIRED / NONE, text of the answer
                      without the thinking, billed units as usage
src/catalog.js        GET /v1/models?endpoint=chat (12 h): which ids exist, deprecated
src/cohere-api.js     fetch client: chat, models (pages); deadline, retries on per-minute
                      429 / 5xx / network with Retry-After; the monthly 429 of a trial key
                      (kind quota) never retried; keys masked
src/translate.js      scene action: Command A Translate, the prompt of the docs
src/events.js         triggers: error (once per failure kind), recovered, quota_low
src/usage.js          /data/usage.json: requests, tokens per local day, calls of the
                      month, month of the last quota warning
src/widgets.js        the usage widget (calls of the month, tokens, requests)
src/connection.js     status (GET /v1/models, nothing generated) and the test button
src/config.js         model presets (reasoning / images / max output), custom id, kind of
                      key, reasoning, max_tokens; thinkingFor(), outputBudget()
src/i18n.js           runtime texts, en / fr / de / es
src/time.js           local days and times (TZ of Gladys, Intl only)
test/helpers/fake-cohere.js      the fake API (chat, models, the captured 401)
.github/scripts/release.mjs     version, changelog, bump (tested in test/)
```

## Rules

- **Every key users store is forever**: the keys of `config_schema` and the
  values of the `key_type` / `model` / `fast_model` / `reasoning` selects,
  `actions`, the widget, the triggers (fields, options, variables), the scene
  action (fields, outputs, the `language` options). `test/structure.test.js` compares them
  to `test/fixtures/manifest.baseline.json`: never update it to make a test
  pass without a documented migration. A new scene action field is optional or
  has a default.
- **Model presets are Cohere model ids**: Cohere ids carry their date
  (`command-a-plus-05-2026`) and have no "latest" alias; Cohere deprecates
  and retires them with notice (docs: deprecations). When a preset is
  retired, add the successor, move the default, and let `normalizeConfig` map
  the old stored value to the default (document it in the changelog). "Other
  model" covers the rest. Command A Vision has no tools: never a preset.
- **Thinking**: Cohere's reasoning models (Command A+, Command A Reasoning)
  think by default, so `none` sends `{ type: "disabled" }`; models without
  reasoning get no `thinking`; the router never thinks. The thinking blocks
  of the answer never reach the core. `max_tokens` gets the thinking budget
  on top of the answer budget (16,000 when unlimited), bounded by the model.
- **Deadlines of the core**: the ack is awaited 20 s for
  `intent-classification`, 120 s otherwise; the handler gives up at 18 s and
  110 s. Retries (per-minute 429, 5xx, network) only while the deadline leaves
  room; a Retry-After longer than 8 s fails at once. A 429 that names the month
  (the 1,000 calls of a trial key) is kind `quota`, never retried.
- **Never fall back silently**: a failure throws (the core names it to the
  user); never answer from another provider or model, never return an empty
  turn.
- **Tool names**: Cohere accepts `^[A-Za-z_][A-Za-z0-9_]*$`, the core allows
  hyphens: such a name goes under a stable alias (`cohereToolName`, a hash
  suffix) and is mapped back in the answer. Never change the alias scheme
  lightly: a history holds aliases of the same request only, so it is safe,
  but tests pin it.
- **Calls and results stay paired**: placeholder ids of the core (`unknown`,
  `tool_call_unknown`) get a stable made-up id, results take the open calls in
  order, a call left alone gets `MISSING_OUTPUT`, an orphan result is dropped.
- **The completion is bounded like the core does** (`validateAiCompletion`):
  `content` a string or null, at most 20 tool calls, names
  `^[a-zA-Z0-9_-]{1,64}$`, `arguments` a JSON string, ids at most 128
  characters.
- **Translation**: Command A Translate, 8K tokens in: texts over 20,000
  characters are refused before the call. The prompt is the one of the docs.
  The text is never logged.
- **Scene events** once per transition: `error` when the failure kind changes,
  `recovered` at the first answer after, `quota_low` once a month at 90 % of
  the calls of a trial key (the month is kept in /data so a restart does not
  send it again). A refused request (`request` kind:
  HTTP 400, 422, 498, image to a text model) starts nothing
  and does not change the status.
- **The API key** is a `secret`: never logged, never in /data, never in an
  error message (`maskKeys` hides `Bearer …`; Cohere masks the key in its own 401).
- **The container rootfs is read-only.** Write only under `/data` (usage
  counters, written at most every 10 s and at shutdown).
- **Four languages.** Every user-facing text (manifest, `src/i18n.js`,
  `docs/*.md`, README) exists in en, fr, de, es; `test/i18n.test.js` checks it.
  German says "du", Spanish "usted". Tile labels stay within about 13
  characters (the dashboard truncates them).
- **Widget images.** After any change to a widget content, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **Logo**: the Cohere wordmark (Wikimedia Commons, public domain) names the
  service only; keep the "not affiliated" notices.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  Below 1.0.0 until the maintainer runs Release with `release-as: 1.0.0`.
- **Changelog.** Ne jamais éditer CHANGELOG.md à la main, il est généré à la
  release. Écris le titre de PR comme la ligne que l'utilisateur lira.
- **Commits and PR titles** follow Conventional Commits, in English.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network.

## Pitfalls

- A wrong key is a 401 `{"id", "message": "Incorrect API key provided: ****…"}`,
  a missing one 401 "no api key supplied" (captured 2026-12-05). Error bodies
  are `{ id, message }`, never `{ error }`. `GET /v1/models` proves the key
  without generating anything.
- A trial key: 1,000 calls a month (all endpoints, as far as the docs say),
  20 a minute per chat model, not for production or commercial use. Newer
  models keep these limits on a production key until Cohere's sales team
  raises them. The calls of the month in the widget are the count of Gladys
  (answered requests of the calendar month), not Cohere's.
- `finish_reason` is upper case (`COMPLETE`, `MAX_TOKENS`, `TOOL_CALL`,
  `STOP_SEQUENCE`, `ERROR`, `TIMEOUT`); `ERROR` and `TIMEOUT` come with HTTP 200.
- `tool_choice` takes `REQUIRED` / `NONE` only: no function by name (the tool
  alone is sent instead). Tool results are a JSON string or content blocks.
- `max_tokens` above the model limit is capped by Cohere per the reference,
  but an old error example says otherwise: the presets stay under the limit.
- `safety_mode` cannot be set with tools: never sent.
- `AbortSignal.timeout` does not keep the process alive: a test that waits on
  it needs its own timer.
- `node --test` also runs `test/helpers/`: nothing starts on import.
- The validator of the Gladys core creates `gladys-development.duckdb` in the
  current folder: run it from elsewhere.
