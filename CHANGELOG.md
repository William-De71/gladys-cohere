# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - unreleased

### Added

- **ai:** the Gladys AI provider on Cohere (Chat API v2), with the administrator's own API key, a free trial key included: the chat and its tool calls, the intent router, the scene "ask the AI" action and the weekly digest
- **models:** a chat model and a router model among Command A+ (reads images), Command A, Command A Reasoning, Command R, Command R7B or any other Cohere model id; thinking of the reasoning models off, short, medium or unlimited; tool names Cohere refuses sent under a stable alias
- **limits:** the calls of the month counted against the 1,000 of a trial key; the spent month named as such and never retried; per-minute limits retried while the core waits
- **scenes:** "translate a text" action with Command A Translate (23 languages); triggers when the assistant fails (key refused, billing, calls of the month spent, rate limit, model unavailable, API unreachable), when it answers again and when the trial calls of the month run low
- **widgets:** calls of the month, requests and tokens of the day and of the month, tokens per day over 30 days, last answer and last error
- **configuration:** "Test the connection" button; connection status checked without generating anything
- **i18n:** English, French, German and Spanish for the manifest, the runtime texts, the documentation and the README

[0.1.0]: https://github.com/William-De71/gladys-cohere/releases/tag/v0.1.0
