# Cohere

## Présentation

Cette intégration fait tourner l’assistant de Gladys sur **Cohere**, une société canadienne d’IA dont les modèles **Command** sont faits pour appeler des outils, dans de nombreuses langues (48 pour Command A+, dont toutes les langues officielles de l’Union européenne). Une fois choisie dans **Paramètres → Intelligence artificielle**, toutes les requêtes d’IA de Gladys partent vers Cohere : le chat et les appareils qu’il pilote, les scènes qu’il crée, l’action de scène « demander à l’IA » et le résumé hebdomadaire. Elle fonctionne avec la **clé d’essai gratuite** que Cohere donne à l’inscription, avec ou sans compte Gladys Plus.

Elle ajoute aussi une action de scène qui **traduit un texte** dans l’une de 23 langues avec Command A Translate, trois déclencheurs de scène (l’assistant est en erreur, l’assistant répond de nouveau, les appels d’essai du mois sont bientôt épuisés) et un widget de tableau de bord avec les **appels du mois**, les requêtes et les jetons.

Sans lien avec Cohere. Pas encore testée avec une vraie clé Cohere : les retours sont bienvenus.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Un compte Cohere : inscrivez-vous sur [dashboard.cohere.com](https://dashboard.cohere.com/welcome/register) ; une clé d’essai est créée aussitôt, sur [dashboard.cohere.com/api-keys](https://dashboard.cohere.com/api-keys).
- **Clé d’essai** (gratuite) : 1 000 appels par mois et 20 appels par minute et par modèle. Cohere la réserve à un usage non commercial, ce qu’est une maison. Un message du chat prend au moins deux appels (routeur, puis chat) et un de plus par tour d’appels d’outils : comptez quelques dizaines de messages par jour.
- **Clé de production** (paiement à l’usage, carte demandée) : pas de limite mensuelle. Les modèles récents comme Command A+ gardent les limites d’une clé d’essai sur une clé de production tant que l’équipe commerciale de Cohere ne les relève pas (doc : rate limits).
- Ce qui sort de chez vous : chaque message du chat, l’historique, les outils que Gladys propose et leurs résultats (l’état des appareils que l’assistant consulte) et les images du chat partent vers Cohere en HTTPS. Cohere garde les requêtes et les réponses 30 jours ; désactivez l’usage de vos données pour l’entraînement dans **Settings → Data Controls** du tableau de bord de Cohere. Les réponses pilotent vos appareils et créent des scènes.

## Configuration

| Champ ou bouton                          | Défaut      | Rôle                                                                                    |
| ---------------------------------------- | ----------- | --------------------------------------------------------------------------------------- |
| Clé d’API Cohere                         | —           | Obligatoire. Plus jamais affichée, jamais journalisée                                   |
| Type de clé                              | Essai       | Essai : le widget compte les 1 000 appels du mois et un déclencheur prévient à 90 %     |
| Modèle du chat                           | Command A+  | Répond au chat, crée les scènes, rédige le résumé hebdomadaire                          |
| Modèle du routeur                        | Command R7B | Trie chaque message avant la réponse et doit répondre en moins de 20 secondes           |
| Identifiant de l’autre modèle            | —           | Seulement pour « Autre modèle » : l’identifiant exact de la doc de Cohere (outils !)    |
| Réflexion du modèle du chat              | Désactivée  | Command A+ et Command A Reasoning seulement : réflexion courte, moyenne ou illimitée    |
| Longueur maximale d’une réponse (jetons) | 4096        | Sans la réflexion, qui a sa propre place ; bornée par le modèle                         |
| Tester la connexion                      | —           | Une réponse d’un mot de chaque modèle avec son temps (chaque test est un appel du mois) |

Le statut de l’écran de configuration indique si Cohere accepte la clé et liste les deux modèles, sans rien générer, et prévient quand un modèle est déprécié.

## Utilisation

1. Intégrations → **Cohere** → Configuration : collez la clé d’API, gardez les modèles par défaut, appuyez sur **Tester la connexion**.
2. Paramètres → **Intelligence artificielle** : choisissez **Cohere**.
3. Parlez à Gladys dans le chat : « allume le salon », « quelle température dans la chambre ? », « crée une scène qui ferme les volets au coucher du soleil ».

### Choisir les modèles

- **Command A+** (défaut du chat) : le modèle le plus récent de Cohere (mai 2026), le meilleur avec les outils, lit les images du chat, peut réfléchir avant de répondre ; 128 000 jetons de contexte.
- **Command A** : le précédent modèle phare, 256 000 jetons de contexte, sans images ni réflexion.
- **Command A Reasoning** : réfléchit avant de répondre (scènes avec beaucoup de conditions), sans images.
- **Command R** : plus ancien et moins cher avec une clé de production.
- **Command R7B** (défaut du routeur) : le plus petit et le plus rapide, fait pour le routeur.
- **Autre modèle** : tout identifiant de modèle de chat de [docs.cohere.com/v2/docs/models](https://docs.cohere.com/v2/docs/models) qui sait appeler des outils (pas Command A Vision, qui n’en a pas).

Les modèles de réflexion de Cohere réfléchissent par défaut : avec « Désactivée », l’intégration coupe la réflexion, ce qui convient à la voix. Le routeur ne réfléchit jamais.

### Widget du tableau de bord

Le widget **Conso Cohere** affiche les appels du mois (sur 1 000 avec une clé d’essai, en vert, en orange à partir de 90 %, en rouge une fois épuisés), les requêtes, les jetons et les erreurs du jour, les jetons du mois, les jetons par jour sur 30 jours, si Cohere répond, les modèles, la dernière requête et la dernière erreur. Les appels faits en dehors de Gladys avec la même clé ne sont pas comptés : le tableau de bord de Cohere reste la référence.

![Le widget de consommation : appels du mois sur 1 000, requêtes et jetons du jour, jetons du mois, erreurs, jetons par jour, modèles, dernière requête et dernière erreur (illustration générée, pas une capture d’écran)](https://raw.githubusercontent.com/William-De71/gladys-cohere/main/docs/assets/widgets.fr.png)

### Scènes

- **Action « Cohere : traduire un texte »** : Command A Translate traduit un texte (variables de scène acceptées, 20 000 caractères au plus) dans l’une de 23 langues. Sortie : la traduction. Chaque traduction est un appel du mois.
- **Déclencheur « Cohere : l’assistant est en erreur »** : une fois par panne (clé refusée, facturation, appels du mois épuisés, limite par minute, modèle indisponible, API injoignable, trop lent, erreur de Cohere), avec le type, le message, la requête et le modèle.
- **Déclencheur « Cohere : l’assistant répond de nouveau »** : la première réponse après une panne, avec les minutes de panne.
- **Déclencheur « Cohere : appels d’essai bientôt épuisés »** : une fois par mois, quand une clé d’essai atteint 900 de ses 1 000 appels (décompte de Gladys), avec les appels utilisés et restants.

Exemples : quand les appels d’essai sont bientôt épuisés, envoyer un message Telegram à l’administrateur ; quand un invité arrive, traduire le message d’accueil dans sa langue et l’annoncer sur l’enceinte de l’entrée ; quand l’assistant est en erreur parce que les appels du mois sont épuisés, envoyer une notification.

## Dépannage

- **« Cohere a refusé la clé d’API »** : recopiez la clé depuis dashboard.cohere.com/api-keys ; une clé supprimée ou expirée donne le même message.
- **« Les 1 000 appels du mois de la clé d’essai sont épuisés »** : attendez le mois prochain, ou créez une clé de production et réglez « Type de clé » sur Production.
- **« Limite de Cohere atteinte »** : 20 appels par minute et par modèle avec une clé d’essai ; patientez une minute. Un chat avec beaucoup d’appels d’outils peut l’atteindre.
- **« Cohere demande un moyen de paiement »** : ajoutez ou mettez à jour le moyen de paiement dans Billing sur le tableau de bord de Cohere, ou relevez la limite de facturation de la clé.
- **« … n’est pas un modèle de chat de cette clé Cohere »** : l’identifiant est faux ou le modèle a été retiré : choisissez-en un autre.
- **« cannot read images »** : choisissez Command A+ comme modèle du chat.
- **« The answer was cut at max_tokens »** : augmentez la longueur maximale d’une réponse.
- Journaux : Paramètres → Système, les journaux de l’intégration. Ne partagez jamais votre clé d’API.
