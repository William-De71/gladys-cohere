# Gladys Cohere

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-cohere?sort=semver)](https://github.com/William-De71/gladys-cohere/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-cohere/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-cohere/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Cohere pour Gladys Assistant](cover.jpg)

Intégration externe de [Gladys Assistant](https://gladysassistant.com) qui fait tourner l’assistant de Gladys sur **Cohere** : les modèles Command de la société canadienne d’IA, faits pour appeler des outils en 48 langues. Une fois choisie dans Paramètres → Intelligence artificielle, le modèle de votre choix répond au chat, pilote vos appareils, crée des scènes, répond à l’action de scène « demander à l’IA » et rédige le résumé hebdomadaire — avec la clé d’essai gratuite que Cohere donne à l’inscription, avec ou sans compte Gladys Plus.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sans lien avec Cohere. **Pas encore testée avec une vraie clé Cohere** : les requêtes suivent la référence officielle de l’API de Cohere (Chat API v2), et les tests tournent contre une fausse API ; seule la réponse à une fausse clé a été relevée sur la vraie API. Les retours sont bienvenus.

## Fonctionnalités

- **Fournisseur d’IA** (`type: "ai"`, Gladys 5.3+) : toutes les requêtes d’IA de Gladys vont à Cohere — le chat et ses appels d’outils, le routeur d’intentions, l’action de scène « demander à l’IA », le résumé hebdomadaire.
- **Deux modèles** : un modèle de chat (Command A+ par défaut, lit les images du chat) et un modèle de routeur (Command R7B), parmi Command A+, Command A, Command A Reasoning, Command R, Command R7B ou tout autre identifiant de modèle Cohere.
- **Réflexion** du modèle de chat (désactivée, courte, moyenne, illimitée) par le paramètre `thinking` de Cohere, pour les modèles qui réfléchissent.
- **Pensée pour la clé d’essai** : les appels du mois sont comptés sur les 1 000 d’une clé d’essai, un déclencheur de scène prévient à 90 %, et un mois épuisé est nommé comme tel, sans nouvel essai inutile.
- **Action de scène « traduire un texte »** : Command A Translate, le modèle de traduction de Cohere, traduit un texte dans l’une de 23 langues ; la traduction est une sortie pour les actions suivantes.
- **Déclencheurs de scène** : l’assistant est en erreur (clé refusée, facturation, appels du mois épuisés, limite par minute, modèle indisponible, API injoignable) et répond de nouveau — une fois par panne ; les appels d’essai sont bientôt épuisés — une fois par mois.
- **Widget de tableau de bord** : appels du mois, requêtes et jetons du jour et du mois, jetons par jour sur 30 jours, dernière réponse et dernière erreur.
- Bouton **Tester la connexion** ; l’écran de configuration indique si Cohere accepte la clé et connaît les modèles, sans rien générer.
- Anglais, français, allemand et espagnol.

## Fonctionnement

![Architecture : Gladys parle au conteneur de l’intégration, qui parle à l’API de Cohere en HTTPS (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "AI request (OpenAI format) over WebSocket" --> I[gladys-cohere container]
  I -- "completion, scene events, widget" --> G
  I -- "HTTPS /v2/chat" --> C[Cohere api.cohere.com]
  I -- "HTTPS /v1/models (nothing generated)" --> C
  C -- "runs the model" --> M[Command A+, Command R7B…]
```

Toute la boucle agentique (prompts, outils, historique, redimensionnement des images) reste dans Gladys ; l’intégration choisit le modèle et traduit chaque requête et sa réponse entre le format OpenAI de Gladys et la Chat API v2 de Cohere :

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

Ce que l’intégration prend en charge : les appels d’outils et leurs résultats toujours appariés (les identifiants que Gladys écrit pour un appel qui n’en a pas, comme `unknown`, en reçoivent un stable ; un appel resté seul reçoit un résultat de remplacement) ; les noms d’outils avec un tiret, que Cohere refuse, envoyés sous un alias stable puis rétablis ; `tool_choice` dans les termes de Cohere (`REQUIRED`, `NONE`) ; les textes système regroupés en tête ; la réflexion tenue hors de la réponse ; une génération arrêtée par Cohere (`finish_reason` `ERROR` ou `TIMEOUT`) transformée en échec, jamais en tour vide ; et les limites que Gladys impose à une réponse. Un 429 de la limite par minute ou un 5xx est retenté tant que le temps d’attente du cœur le permet (18 s pour le routeur, 110 s pour le chat) ; les appels du mois épuisés échouent aussitôt avec leur raison.

### Transport

`transports: ["cloud"]` : tout part vers `api.cohere.com` en HTTPS. **Cohere voit chaque message du chat, l’historique, les définitions et les résultats des outils (l’état des appareils que l’assistant consulte) et les images du chat**, et les réponses pilotent vos appareils et vos scènes. Cohere garde les requêtes et les réponses 30 jours et peut s’en servir pour l’entraînement si vous ne le désactivez pas (tableau de bord → Settings → Data Controls). Gladys ne se replie jamais sur Gladys Plus quand Cohere échoue : le chat dit ce qui ne va pas. `/data` ne garde que les compteurs du widget.

## Modèles

| Choix               | Identifiant                   | Usage                                                       | Réflexion       |
| ------------------- | ----------------------------- | ----------------------------------------------------------- | --------------- |
| Command A+          | `command-a-plus-05-2026`      | Chat (défaut) : le meilleur avec les outils, lit images     | coupée à totale |
| Command A           | `command-a-03-2025`           | Chat, contexte de 256 000 jetons                            | aucune          |
| Command A Reasoning | `command-a-reasoning-08-2025` | Chat qui réfléchit (scènes complexes)                       | coupée à totale |
| Command R           | `command-r-08-2024`           | Chat ou routeur, moins cher                                 | aucune          |
| Command R7B         | `command-r7b-12-2024`         | Routeur (défaut) : le plus petit et le plus rapide          | aucune          |
| Autre modèle        | votre identifiant             | Tout modèle de chat de la doc Cohere qui appelle des outils | selon le cas    |
| Command A Translate | `command-a-translate-08-2025` | L’action de scène de traduction seulement                   | aucune          |

Vérifié le 5 décembre 2026. Les identifiants Cohere portent leur date et n’ont pas d’alias « latest » ; « Autre modèle » accueille un successeur. Le statut prévient quand un modèle choisi n’est pas dans les modèles de chat de la clé, ou qu’il est déprécié.

## Scènes et widget

![Le widget de consommation : appels du mois sur 1 000, requêtes et jetons du jour, jetons du mois, erreurs, jetons par jour, modèles, dernière requête et dernière erreur (illustration générée, pas une capture d’écran)](docs/assets/widgets.fr.png)

- **Action « Cohere : traduire un texte »** : champs `text` (variables de scène acceptées, 20 000 caractères au plus) et `language` (23 langues, anglais par défaut) ; sortie `translation`. Le prompt est celui de la doc de Cohere.
- **Déclencheur « Cohere : l’assistant est en erreur »** : variables `kind` (`auth`, `billing`, `quota`, `rate_limit`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model` ; filtre par type. Une requête refusée (HTTP 400, un modèle qui ne lit pas les images) ne concerne que cette requête et ne déclenche rien.
- **Déclencheur « Cohere : l’assistant répond de nouveau »** : variable `down_minutes`.
- **Déclencheur « Cohere : appels d’essai bientôt épuisés »** : une fois par mois à 900 des 1 000 appels d’une clé d’essai ; variables `used`, `left`, `limit`, `percent`.
- **Widget « Conso Cohere »** : compté par l’intégration à partir de l’`usage` de chaque réponse (unités facturées) ; les appels faits en dehors de Gladys avec la même clé n’y sont pas. Le tableau de bord de Cohere reste la référence.

Exemples :

- _Appels d’essai bientôt épuisés_ → envoyer un message Telegram : « Il reste {{triggerEvent.data.left}} appels Cohere ce mois-ci ».
- _Un invité arrive_ → **traduire** le message d’accueil en espagnol → annoncer `{{translation}}` sur l’enceinte de l’entrée.
- _Quand l’assistant est en erreur_ (type `quota`) → prévenir l’administrateur de passer à une clé de production.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (fournisseurs d’IA) ; les instances plus anciennes ne peuvent pas installer l’intégration.
- Un compte Cohere : la clé d’essai est créée à l’inscription, sur [dashboard.cohere.com/api-keys](https://dashboard.cohere.com/api-keys).

### Clés et limites

- **Clé d’essai** (gratuite) : 1 000 appels par mois, 20 par minute et par modèle de chat, pas pour un usage de production ou commercial. Un tour de chat fait au moins deux appels (routeur, puis chat), plus quand des outils sont appelés.
- **Clé de production** : paiement à l’usage, pas de limite mensuelle. Cohere indique que les modèles récents (Command A+, Command A Reasoning) gardent les limites d’essai sur une clé de production tant que son équipe commerciale ne les relève pas.

## Installation

- **Depuis le store** : Intégrations → Cohere → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-cohere`.
- **Mode développeur** : lancez `npm start` avec les variables fournies par Gladys (voir Développement).

## Configuration

| Champ ou bouton               | Défaut      | Rôle                                                                       |
| ----------------------------- | ----------- | -------------------------------------------------------------------------- |
| Clé d’API Cohere              | —           | Obligatoire, secrète : plus jamais affichée, jamais journalisée            |
| Type de clé                   | Essai       | Essai (1 000 appels par mois, comptés) ou production                       |
| Modèle du chat                | Command A+  | Chat, création de scènes, résumé hebdomadaire                              |
| Modèle du routeur             | Command R7B | Trie chaque message avant la réponse, en moins de 20 s                     |
| Identifiant de l’autre modèle | —           | Utilisé quand un modèle est réglé sur « Autre modèle »                     |
| Réflexion                     | Désactivée  | Du modèle de chat, quand il réfléchit ; le routeur ne réfléchit jamais     |
| Longueur maximale             | 4096 jetons | Sans la réflexion, qui a sa propre place                                   |
| Tester la connexion           | —           | Une réponse courte de chaque modèle, avec son temps et les appels restants |

## Utilisation

1. Dans Gladys (Intégrations → Cohere → Configuration) : collez la clé d’API, choisissez les modèles ; appuyez sur **Tester la connexion**.
2. Paramètres → **Intelligence artificielle** : choisissez **Cohere** comme fournisseur.
3. Parlez à Gladys dans le chat ; ajoutez le widget à un tableau de bord ; utilisez les déclencheurs et l’action de traduction dans vos scènes.

## Développement

```bash
npm install
npm test                       # node --test, a fake Cohere API on 127.0.0.1, never the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (fournies par Gladys en mode développeur), et l’intégration lit `TZ`. `DEBUG=gladys-integration-sdk` affiche les journaux du SDK.

Les tests couvrent le client HTTP (erreurs, nouveaux essais, délais, pages de modèles), la liste des modèles, la conversion dans les deux sens (`validateAiCompletion` du SDK, appariement, alias d’outils), le gestionnaire du chat (modèles par usage, réflexion, paramètre refusé, générations arrêtées), la traduction, les déclencheurs, les compteurs, le widget (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration contre le faux Gladys du SDK. `test/structure.test.js` fige chaque clé que les utilisateurs enregistrent.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version à partir des [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure tant qu’on est sous 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit de squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). Ne modifiez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` affiche la version et les notes sans rien publier.
- **Branche protégée** : des rulesets exigent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run lancé depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le package `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez un problème avec les versions de Gladys et de l’intégration, les modèles choisis, le type de clé (essai ou production) et le message de **Tester la connexion**. Ne collez jamais votre clé d’API.

## Contribuer

Les issues et les pull requests sont bienvenues, surtout de la part de personnes qui ont une clé Cohere : une requête en échec (sans la clé) aide beaucoup. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et ne changez aucune clé enregistrée (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. La clé d’API est un champ `secret` : jamais journalisée, jamais écrite dans `/data`, envoyée seulement à `api.cohere.com` en HTTPS.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (la configuration avec son statut), `ai-settings.png` (Cohere choisi dans Paramètres → Intelligence artificielle), `chat.png` (un chat qui allume un appareil), `scene-translate.png` (l’action de traduction dans une scène).

## Licence

[Apache License 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Cohere et Command sont des marques de Cohere Inc. ; les noms des modèles appartiennent à leurs propriétaires. Ce projet n’est ni affilié à Cohere, ni approuvé ou parrainé par Cohere. Merci à la documentation et au SDK de Gladys, et à la documentation de Cohere.
