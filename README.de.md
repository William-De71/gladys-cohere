# Gladys Cohere

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-cohere?sort=semver)](https://github.com/William-De71/gladys-cohere/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-cohere/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-cohere/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Cohere für Gladys Assistant](cover.jpg)

Externe Integration für [Gladys Assistant](https://gladysassistant.com), die den Assistenten von Gladys auf **Cohere** laufen lässt: die Command-Modelle des kanadischen KI-Unternehmens, gebaut für Werkzeugaufrufe in 48 Sprachen. Sobald sie unter Einstellungen → Künstliche Intelligenz gewählt ist, beantwortet das gewählte Modell den Chat, steuert deine Geräte, erstellt Szenen, beantwortet die Szenenaktion „KI fragen“ und schreibt den Wochenrückblick — mit dem kostenlosen Testschlüssel, den Cohere bei der Registrierung vergibt, mit oder ohne Gladys-Plus-Konto.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit Cohere verbunden. **Noch nicht mit einem echten Cohere-Schlüssel getestet**: Die Anfragen folgen der offiziellen API-Referenz von Cohere (Chat API v2), und die Tests laufen gegen eine nachgebaute API; nur die Antwort auf einen falschen Schlüssel wurde von der echten API aufgezeichnet. Rückmeldungen sind willkommen.

## Funktionen

- **KI-Anbieter** (`type: "ai"`, Gladys 5.3+): Alle KI-Anfragen von Gladys gehen an Cohere — der Chat mit seinen Werkzeugaufrufen, der Intent-Router, die Szenenaktion „KI fragen“, der Wochenrückblick.
- **Zwei Modelle**: ein Chat-Modell (standardmäßig Command A+, liest die Bilder des Chats) und ein Router-Modell (Command R7B), zur Wahl stehen Command A+, Command A, Command A Reasoning, Command R, Command R7B oder jede andere Modell-ID von Cohere.
- **Nachdenken** des Chat-Modells (aus, kurz, mittel, unbegrenzt) über den Cohere-Parameter `thinking`, für die Modelle, die nachdenken.
- **Für den Testschlüssel gemacht**: Die Aufrufe des Monats werden gegen die 1.000 eines Testschlüssels gezählt, ein Szenenauslöser warnt bei 90 %, und ein aufgebrauchter Monat wird als solcher benannt, nie vergeblich wiederholt.
- **Szenenaktion „einen Text übersetzen“**: Command A Translate, das Übersetzungsmodell von Cohere, übersetzt einen Text in eine von 23 Sprachen; die Übersetzung ist eine Ausgabe für die folgenden Aktionen.
- **Szenenauslöser**: Der Assistent hat einen Fehler (Schlüssel abgelehnt, Abrechnung, Monatsaufrufe verbraucht, Minutenlimit, Modell nicht verfügbar, API nicht erreichbar) und antwortet wieder — einmal pro Ausfall; die Testaufrufe gehen zur Neige — einmal im Monat.
- **Dashboard-Widget**: Aufrufe des Monats, Anfragen und Tokens des Tages und des Monats, Tokens pro Tag über 30 Tage, letzte Antwort und letzter Fehler.
- Schaltfläche **Verbindung testen**; der Konfigurationsbildschirm zeigt, ob Cohere den Schlüssel akzeptiert und die Modelle kennt, ohne etwas zu generieren.
- Englisch, Französisch, Deutsch und Spanisch.

## Funktionsweise

![Architektur: Gladys spricht mit dem Container der Integration, der per HTTPS mit der Cohere-API spricht (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "AI request (OpenAI format) over WebSocket" --> I[gladys-cohere container]
  I -- "completion, scene events, widget" --> G
  I -- "HTTPS /v2/chat" --> C[Cohere api.cohere.com]
  I -- "HTTPS /v1/models (nothing generated)" --> C
  C -- "runs the model" --> M[Command A+, Command R7B…]
```

Die gesamte agentische Schleife (Prompts, Werkzeuge, Verlauf, Verkleinern der Bilder) bleibt in Gladys; die Integration wählt das Modell und übersetzt jede Anfrage und ihre Antwort zwischen dem OpenAI-Format von Gladys und der Chat API v2 von Cohere:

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

Was die Integration übernimmt: Werkzeugaufrufe und Ergebnisse immer gepaart (die IDs, die Gladys für Aufrufe ohne eigene ID schreibt, etwa `unknown`, bekommen stabile; ein allein stehender Aufruf bekommt ein Platzhalter-Ergebnis); Werkzeugnamen mit Bindestrich, die Cohere ablehnt, werden unter einem stabilen Alias gesendet und zurückübersetzt; `tool_choice` in den Begriffen von Cohere (`REQUIRED`, `NONE`); die Systemtexte zuerst gesammelt; das Nachdenken aus der Antwort herausgehalten; eine von Cohere abgebrochene Generierung (`finish_reason` `ERROR` oder `TIMEOUT`) wird zum Fehler, nie zu einer leeren Runde; und die Grenzen, die Gladys einer Completion setzt. Ein 429 pro Minute oder ein 5xx wird wiederholt, solange die Wartezeit des Kerns es erlaubt (18 s für den Router, 110 s für den Chat); verbrauchte Monatsaufrufe scheitern sofort mit ihrem Grund.

### Transport

`transports: ["cloud"]`: Alles geht per HTTPS an `api.cohere.com`. **Cohere sieht jede Chat-Nachricht, den Verlauf, die Definitionen und Ergebnisse der Werkzeuge (den Zustand der Geräte, die der Assistent liest) und die Bilder des Chats**, und die Antworten steuern deine Geräte und Szenen. Cohere speichert Prompts und Antworten 30 Tage und darf sie für das Training nutzen, außer du schaltest es ab (Dashboard → Settings → Data Controls). Gladys weicht nie auf Gladys Plus aus, wenn Cohere ausfällt: Der Chat sagt, was nicht stimmt. `/data` enthält nur die Verbrauchszähler des Widgets.

## Modelle

| Wahl                | Modell-ID                     | Verwendung                                                | Nachdenken      |
| ------------------- | ----------------------------- | --------------------------------------------------------- | --------------- |
| Command A+          | `command-a-plus-05-2026`      | Chat (Standard): das beste mit Werkzeugen, liest Bilder   | aus bis voll    |
| Command A           | `command-a-03-2025`           | Chat, 256K Kontext                                        | keins           |
| Command A Reasoning | `command-a-reasoning-08-2025` | Chat, der nachdenkt (komplexe Szenen)                     | aus bis voll    |
| Command R           | `command-r-08-2024`           | Chat oder Router, günstiger                               | keins           |
| Command R7B         | `command-r7b-12-2024`         | Router (Standard): das kleinste und schnellste            | keins           |
| Anderes Modell      | deine ID                      | Jedes Chat-Modell der Cohere-Dokumentation mit Werkzeugen | wie eingestellt |
| Command A Translate | `command-a-translate-08-2025` | Nur die Szenenaktion zum Übersetzen                       | keins           |

Geprüft am 5. Dezember 2026. Die IDs von Cohere tragen ihr Datum und haben keinen „latest“-Alias; „Anderes Modell“ nimmt einen Nachfolger auf. Der Status warnt, wenn ein gewähltes Modell nicht unter den Chat-Modellen des Schlüssels ist oder veraltet ist.

## Szenen und Widget

![Das Verbrauchs-Widget: Aufrufe des Monats von 1.000, Anfragen und Tokens des Tages, Tokens des Monats, Fehler, Tokens pro Tag, Modelle, letzte Anfrage und letzter Fehler (generierte Illustration, kein Screenshot)](docs/assets/widgets.de.png)

- **Aktion „Cohere: einen Text übersetzen“**: Felder `text` (Szenenvariablen erlaubt, höchstens 20.000 Zeichen) und `language` (23 Sprachen, standardmäßig Englisch); Ausgabe `translation`. Der Prompt ist der aus der Cohere-Dokumentation.
- **Auslöser „Cohere: Der Assistent hat einen Fehler“**: Variablen `kind` (`auth`, `billing`, `quota`, `rate_limit`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; Filter nach Art. Eine abgelehnte Anfrage (HTTP 400, ein Modell, das kein Bild lesen kann) betrifft nur diese Anfrage und löst nichts aus.
- **Auslöser „Cohere: Der Assistent antwortet wieder“**: Variable `down_minutes`.
- **Auslöser „Cohere: Testaufrufe gehen zur Neige“**: einmal im Monat bei 900 der 1.000 Aufrufe eines Testschlüssels; Variablen `used`, `left`, `limit`, `percent`.
- **Widget „Cohere-Verbrauch“**: von der Integration aus dem `usage` jeder Antwort gezählt (abgerechnete Einheiten); Aufrufe außerhalb von Gladys mit demselben Schlüssel sind nicht enthalten. Maßgeblich bleibt das Cohere-Dashboard.

Beispiele:

- _Testaufrufe gehen zur Neige_ → eine Telegram-Nachricht senden: „{{triggerEvent.data.left}} Cohere-Aufrufe bleiben diesen Monat“.
- _Ein Gast kommt an_ → die Begrüßung ins Spanische **übersetzen** → `{{translation}}` über den Lautsprecher im Flur sprechen.
- _Wenn der Assistent einen Fehler hat_ (Art `quota`) → den Administrator benachrichtigen, damit er auf einen Produktionsschlüssel umsteigt.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (KI-Anbieter); ältere Instanzen können die Integration nicht installieren.
- Ein Cohere-Konto: Der Testschlüssel wird bei der Registrierung erstellt, auf [dashboard.cohere.com/api-keys](https://dashboard.cohere.com/api-keys).

### Schlüssel und Limits

- **Testschlüssel** (kostenlos): 1.000 Aufrufe pro Monat, 20 pro Minute und Chat-Modell, nicht für Produktion oder kommerzielle Nutzung. Eine Chat-Runde macht mindestens zwei Aufrufe (Router, dann Chat), mehr, wenn Werkzeuge aufgerufen werden.
- **Produktionsschlüssel**: Abrechnung nach Nutzung, kein Monatslimit. Laut Cohere behalten neuere Modelle (Command A+, Command A Reasoning) auch mit einem Produktionsschlüssel die Testlimits, bis das Vertriebsteam sie anhebt.

## Installation

- **Aus dem Store**: Integrationen → Cohere → Installieren.
- **Über die URL des Repositorys**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-cohere`.
- **Entwicklermodus**: `npm start` mit den Variablen starten, die Gladys vorgibt (siehe Entwicklung).

## Konfiguration

| Feld oder Schaltfläche | Standard    | Bedeutung                                                                        |
| ---------------------- | ----------- | -------------------------------------------------------------------------------- |
| Cohere-API-Schlüssel   | —           | Pflichtfeld, ein Geheimnis: nie wieder angezeigt, nie protokolliert              |
| Art des Schlüssels     | Test        | Test (1.000 Aufrufe pro Monat, gezählt) oder Produktion                          |
| Chat-Modell            | Command A+  | Chat, Erstellen von Szenen, Wochenrückblick                                      |
| Router-Modell          | Command R7B | Sortiert jede Nachricht vor der Antwort, innerhalb von 20 s                      |
| ID des anderen Modells | —           | Verwendet, wenn ein Modell auf „Anderes Modell“ steht                            |
| Nachdenken             | Aus         | Des Chat-Modells, wenn es nachdenkt; der Router denkt nie nach                   |
| Maximale Antwortlänge  | 4096 Tokens | Ohne das Nachdenken, das eigenen Platz bekommt                                   |
| Verbindung testen      | —           | Eine kurze Antwort jedes Modells, mit seiner Zeit und den verbleibenden Aufrufen |

## Verwendung

1. In Gladys (Integrationen → Cohere → Konfiguration): API-Schlüssel einfügen, die Modelle wählen; **Verbindung testen** drücken.
2. Einstellungen → **Künstliche Intelligenz**: **Cohere** als Anbieter wählen.
3. Mit Gladys im Chat sprechen; das Widget zu einem Dashboard hinzufügen; die Auslöser und die Übersetzungsaktion in deinen Szenen nutzen.

## Entwicklung

```bash
npm install
npm test                       # node --test, a fake Cohere API on 127.0.0.1, never the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus vorgegeben), und die Integration liest `TZ`. `DEBUG=gladys-integration-sdk` zeigt die Protokolle des SDK.

Die Tests decken den HTTP-Client ab (Fehler, Wiederholungen, Fristen, Seiten von Modellen), die Modellliste, die Umwandlung in beide Richtungen (`validateAiCompletion` des SDK, Paarung, Werkzeug-Aliase), den Chat-Handler (Modelle je Zweck, Nachdenken, abgelehnter Parameter, abgebrochene Generierungen), die Übersetzung, die Auslöser, die Verbrauchszähler, das Widget (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das nachgebaute Gladys des SDK. `test/structure.test.js` friert jeden Schlüssel ein, den Benutzer speichern.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` lässt die CI laufen und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor unter 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird generiert, der Tag gepusht, das Multi-Architektur-Image gebaut, dann bekommt `main` den Release-Commit, das GitHub Release wird erstellt, und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für die Benutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt die Version und die Notizen, ohne zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die Tags `v*`; nur der Maintainer und Deploy-Keys kommen durch. Das Release pusht mit dem Deploy-Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch bekommt ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder du startest sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Mache nach dem ersten Release das Paket auf `ghcr.io` öffentlich (Package settings → Change visibility), sonst kann Gladys es nicht herunterladen.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, den gewählten Modellen, der Art des Schlüssels (Test oder Produktion) und der Meldung von **Verbindung testen**. Füge niemals deinen API-Schlüssel ein.

## Mitwirken

Issues und Pull Requests sind willkommen, besonders von Leuten mit einem Cohere-Schlüssel: Eine fehlschlagende Anfrage (ohne den Schlüssel) hilft sehr. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und lass jeden gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Schwachstellen vertraulich. Der API-Schlüssel ist ein `secret`-Feld: nie protokolliert, nie nach `/data` geschrieben, nur per HTTPS an `api.cohere.com` gesendet.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (die Konfiguration mit ihrem Status), `ai-settings.png` (Cohere gewählt unter Einstellungen → Künstliche Intelligenz), `chat.png` (ein Chat, der ein Gerät einschaltet), `scene-translate.png` (die Übersetzungsaktion in einer Szene).

## Lizenz

[Apache License 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). Cohere und Command sind Marken von Cohere Inc.; die Modellnamen gehören ihren Inhabern. Dieses Projekt ist nicht mit Cohere verbunden und wird von Cohere weder unterstützt noch gesponsert. Danke an die Dokumentation und das SDK von Gladys sowie an die Dokumentation von Cohere.
