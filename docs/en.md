# Cohere

## Overview

This integration runs the assistant of Gladys on **Cohere**, a Canadian AI company whose **Command** models are built for tool use and many languages (48 for Command A+, all the official languages of the European Union among them). Once chosen in **Settings → Artificial Intelligence**, every AI request of Gladys goes to Cohere: the chat and the devices it controls, the scenes it creates, the "ask the AI" scene action and the weekly digest. It works with the **free trial key** Cohere gives at sign-up, with or without a Gladys Plus account.

It also adds a scene action that **translates a text** into one of 23 languages with Command A Translate, three scene triggers (the assistant fails, the assistant answers again, the trial calls of the month run low) and a dashboard widget with the **calls of the month**, the requests and the tokens.

Not affiliated with Cohere. Not tested with a real Cohere key yet: feedback is welcome.

## Requirements

- Gladys Assistant 5.3.0 or later.
- A Cohere account: sign up on [dashboard.cohere.com](https://dashboard.cohere.com/welcome/register); a trial key is created at once, on [dashboard.cohere.com/api-keys](https://dashboard.cohere.com/api-keys).
- **Trial key** (free): 1,000 calls a month and 20 calls a minute per model. Cohere reserves it for non-commercial use, which a home is. One chat message takes at least two calls (router, then chat) and one more per round of tool calls: count a few dozen messages a day.
- **Production key** (pay as you go, card needed): no monthly limit. Newer models such as Command A+ keep the limits of a trial key on a production key until Cohere's sales team raises them (docs: rate limits).
- What leaves your home: every chat message, the history, the tools Gladys offers and their results (the state of the devices the assistant reads) and the chat images go to Cohere over HTTPS. Cohere keeps prompts and answers 30 days; turn off the use of your data for training in **Settings → Data Controls** of the Cohere dashboard. The answers drive your devices and create scenes.

## Configuration

| Field or button                | Default     | Meaning                                                                            |
| ------------------------------ | ----------- | ---------------------------------------------------------------------------------- |
| Cohere API key                 | —           | Required. Never shown again, never logged                                          |
| Kind of key                    | Trial       | Trial: the widget counts the 1,000 calls of the month and a trigger warns at 90 %  |
| Chat model                     | Command A+  | Answers the chat, creates the scenes, writes the weekly digest                     |
| Router model                   | Command R7B | Sorts every message before the answer and must reply within 20 seconds             |
| Other model id                 | —           | Only for "Other model": the exact id from the Cohere docs (it must use tools)      |
| Reasoning of the chat model    | Off         | Command A+ and Command A Reasoning only: short, medium or unlimited thinking       |
| Maximum answer length (tokens) | 4096        | Without the thinking, which gets its own room; bounded by the model                |
| Test the connection            | —           | A one-word answer from each model with its time (each test is a call of the month) |

The status of the configuration screen says whether Cohere accepts the key and lists both models, without generating anything, and warns when a model is deprecated.

## Usage

1. Integrations → **Cohere** → Configuration: paste the API key, keep the default models, press **Test the connection**.
2. Settings → **Artificial Intelligence**: choose **Cohere**.
3. Talk to Gladys in the chat: "turn on the living room", "what is the temperature in the bedroom?", "create a scene that closes the shutters at sunset".

### Choosing the models

- **Command A+** (chat default): Cohere's newest model (May 2026), the best with tools, reads the chat images, can think before answering; 128K tokens of context.
- **Command A**: the previous flagship, 256K tokens of context, no images, no thinking.
- **Command A Reasoning**: thinks before answering (scenes with many conditions), no images.
- **Command R**: older and cheaper on a production key.
- **Command R7B** (router default): the smallest and fastest, made for the router.
- **Other model**: any chat model id of [docs.cohere.com/v2/docs/models](https://docs.cohere.com/v2/docs/models) that uses tools (not Command A Vision, which has no tools).

Cohere's reasoning models think by default: with "Off", the integration turns the thinking off, which suits voice. The router never thinks.

### Dashboard widget

The **Cohere usage** widget shows the calls of the month (out of 1,000 with a trial key, green, orange from 90 %, red when spent), the requests, tokens and errors of the day, the tokens of the month, the tokens per day over 30 days, whether Cohere answers, the models, the last request and the last error. Calls made outside Gladys with the same key are not counted: the Cohere dashboard stays the reference.

![The usage widget: calls of the month out of 1,000, requests and tokens of the day, tokens of the month, errors, tokens per day, models, last request and last error (generated illustration, not a screenshot)](https://raw.githubusercontent.com/William-De71/gladys-cohere/main/docs/assets/widgets.en.png)

### Scenes

- **Action "Cohere: translate a text"**: Command A Translate turns a text (scene variables allowed, 20,000 characters at most) into one of 23 languages. Output: the translation. Each translation is a call of the month.
- **Trigger "Cohere: the assistant fails"**: once per failure (key refused, billing, calls of the month spent, rate limit, model unavailable, API unreachable, too slow, Cohere error), with the kind, the message, the request and the model.
- **Trigger "Cohere: the assistant answers again"**: the first answer after a failure, with the minutes of failure.
- **Trigger "Cohere: trial calls running low"**: once a month, when a trial key reaches 900 of its 1,000 calls (count of Gladys), with the calls used and left.

Examples: when the trial calls run low, send a Telegram message to the administrator; when a guest arrives, translate the welcome message into their language and speak it on the speaker of the hall; when the assistant fails because the calls of the month are spent, send a notification.

## Troubleshooting

- **"Cohere refused the API key"**: copy the key again from dashboard.cohere.com/api-keys; a deleted or expired key gives the same message.
- **"The 1,000 calls of the month of the trial key are spent"**: wait for next month, or create a production key and set "Kind of key" to Production.
- **"Cohere rate limit reached"**: 20 calls a minute per model with a trial key; wait a minute. A chat with many tool calls can reach it.
- **"Cohere asks for a payment method"**: add or update the payment method in Billing on the Cohere dashboard, or raise the billing limit of the key.
- **"… is not a chat model of this Cohere key"**: the id is wrong or the model was retired: choose another one.
- **"cannot read images"**: choose Command A+ as the chat model.
- **"The answer was cut at max_tokens"**: raise the maximum answer length.
- Logs: Settings → System, the logs of the integration. Never share your API key.
