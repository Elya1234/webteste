# Veille pompe à chaleur (lead-bots)

Des robots qui cherchent, jour et nuit, deux types de pistes, les notent de 0 à 100 et les affichent dans un tableau de bord :

1. **Demandes** : quelqu'un cherche une pompe à chaleur, un installateur, un devis, veut remplacer sa chaudière…
2. **Logements éligibles** : maisons et immeubles mal classés (DPE E, F, G) chauffés au fioul, au gaz, au GPL ou à l'électricité directe, souvent **en vente ou en location** (un DPE tout récent le signale), alors que personne n'a rien demandé.

Pour chaque piste, le système dit **pourquoi** elle est bien notée, **quelle PAC** conseiller (air-eau, air-air, collective), **quelles aides** sont probables, et **prépare le message** à envoyer par un canal autorisé.

## Les robots (16)

### Bâtiments chauffés au gaz ou au fioul, sans pompe à chaleur (données officielles ADEME)

Chaque robot a deux passages : **récents** (les documents des 30 derniers jours, toutes les heures) et **tout le stock** depuis 2021 (parcouru page par page toutes les 10 minutes, repris là où il s'était arrêté, puis reparcouru chaque semaine).

| Robot | Ce qu'il trouve |
|---|---|
| `dpe-maisons` | Maisons individuelles dont le DPE indique un chauffage gaz / fioul / GPL |
| `dpe-immeubles` | Immeubles entiers (DPE d'immeuble), avec le nombre de logements et le n° de copropriété |
| `dpe-collectifs` | Appartements en **chauffage collectif** gaz / fioul : regroupés par adresse = un immeuble à équiper |
| `audits-vente` | **Maisons et immeubles EN VENTE** : l'audit énergétique est obligatoire pour vendre un bien mal classé |
| `dpe-tertiaire` | Bureaux, commerces, locaux d'activité chauffés au gaz / fioul (prospection entre professionnels) |
| `controle` | **Contrôleur** : revérifie chaque adresse dans TOUS les DPE et audits publiés. Si un document plus récent montre une PAC ou un autre chauffage, la fiche est écartée avec la preuve (n° et date du document) |

Contrôles faits sur chaque fiche : chauffage principal = gaz ou fioul ; aucune pompe à chaleur ni dans le générateur principal, ni dans l'appoint, ni dans une 2e installation (PAC hybride comprise). Une même adresse ne donne qu'une seule fiche : DPE, audit et DPE d'appartements y sont rassemblés.

Premier essai sur le Rhône (69) : **27 675 bâtiments gaz / fioul** en quelques minutes, dont **5 128 en vente** (audits). Le contrôleur en a écarté 54, où une pompe à chaleur avait été installée depuis.

### Chercheurs sur Internet (personnes intéressées, annonces)

| Robot | Ce qu'il fait | Ce qu'il faut |
|---|---|---|
| `google` | Pose sur **Google** des centaines de requêtes (7 modèles « demande » + 5 modèles « annonce » × les 25 plus grandes villes de chaque département = 300 requêtes pour le Rhône), 10 par passage, en tournant. Lit ensuite la page publique trouvée pour avoir la demande complète, sa date et les coordonnées que l'auteur a publiées. Les annonces Leboncoin / SeLoger sont gardées depuis le résumé Google, sans ouvrir ces sites. | Clé `SERPAPI_KEY` (serpapi.com) |
| `brave` | Même travail sur le moteur Brave, pour compléter Google | Clé `BRAVE_API_KEY` |
| `rss` | Écoute les **alertes Google** et les flux RSS de forums | Adresses de flux dans `config.json` |
| `reddit` | Messages récents de r/france, r/immobilier, r/vosfinances… | Identifiants Reddit (gratuits) |
| `websearch` | Recherche Google via l'IA Gemini | `GEMINI_API_KEY` avec facturation |
| Formulaire du site | Chaque demande de rappel ou de devis du site Shopify arrive en tête (note 100) | Paramètres du thème > Veille PAC |
| Marque-page | Un clic sur une annonce ou un message envoie la page à la veille | Bouton « Marque-page » du tableau de bord |

Les modèles de requêtes se modifient dans `config.json` > `recherche` (`{ville}` est remplacé par chaque ville).

### Coordonnées

- **Demandes faites sur votre site** : prénom, téléphone, email (la personne a donné son accord).
- **Demandes publiques** (forum, Reddit…) : le lien, le pseudo, la ville, et le téléphone ou l'email **si l'auteur les a lui-même écrits dans sa demande**. À utiliser seulement pour répondre à cette demande.
- **Bâtiments ADEME** : l'adresse exacte, l'étiquette DPE, le chauffage, la surface, le n° de copropriété pour les immeubles. Les DPE ne contiennent **aucun nom ni téléphone**. Retrouver le propriétaire pour l'appeler serait de toute façon interdit (démarchage téléphonique, voir plus bas) : le courrier « Aux occupants » est le bon canal.

### Rapport écrit

Chaque jour, le système écrit dans `lead-bots/rapports/` :
- `rapport-AAAA-MM-JJ.html` : ce que chaque robot a fait (passages, fiches analysées, pistes nouvelles, fiches écartées parce qu'une PAC est déjà là, requêtes Google, pages lues, problèmes), puis chaque piste avec son adresse, son lien, les coordonnées publiées, le résultat du contrôle, la note, la solution et le canal de contact autorisé ;
- `rapport-AAAA-MM-JJ.csv` : la même liste, à ouvrir dans Excel.

Le rapport est aussi visible à tout moment avec le bouton « Rapport écrit » du tableau de bord (`/rapport?jours=7` pour une semaine).

### Pourquoi Leboncoin et Facebook ne sont pas lus automatiquement

Leboncoin bloque les robots (vérifié : réponse 403 et protection anti-robots), et ses conditions d'utilisation comme celles de Facebook interdisent la collecte automatique. Les contourner exposerait l'entreprise à des poursuites et à des sanctions de la CNIL. Le système passe donc par des voies autorisées :
- les **alertes Google** (flux RSS) remontent les pages publiques indexées, forums compris ;
- le **marque-page** : c'est vous qui naviguez, le système analyse ;
- la **base DPE** couvre de toute façon les logements mis en vente ou en location, car chaque vente ou location exige un DPE.

## Installation

Il faut Node.js 22.13 ou plus récent, et rien d'autre (aucune dépendance à installer).

```bash
cd lead-bots
cp .env.example .env              # puis renseignez ADMIN_PASSWORD et INGEST_TOKEN
cp config.example.json config.json   # puis votre zone, votre nom, n° RGE, téléphone
npm start                         # tableau de bord : http://localhost:8787
```

### Faire tourner les robots en continu sur votre ordinateur

- **Windows** : double-cliquez sur `demarrer-windows.bat`. Laissez la fenêtre ouverte. En cas de coupure, la veille redémarre seule.
  Pour qu'elle démarre avec l'ordinateur : touche Windows + R, tapez `shell:startup`, puis placez-y un raccourci vers `demarrer-windows.bat`.
- **Mac / Linux** : `./demarrer.sh` (sur Mac, la mise en veille est bloquée tant qu'il tourne).
- Réglez l'ordinateur pour qu'il **ne se mette jamais en veille** (Paramètres > Alimentation). Sinon les robots s'arrêtent.
- Plus fiable : un petit serveur (VPS) qui tourne 24 h/24, avec la même commande.

Autres commandes :
```bash
npm run run-once          # lance tous les robots une fois
npm run run-once -- ademe        # tous les robots bâtiments
npm run run-once -- controle     # un seul robot
npm run run-once -- rapport      # écrit le rapport du jour
npm test
```

### Réglages (`config.json`)

- `zones.departements` / `zones.codesPostaux` : votre zone d'intervention.
- `ademe` : énergies visées, robots actifs, nombre de pages par passage.
- `controle` : nombre d'adresses revérifiées par passage, délai avant un nouveau contrôle.
- `recherche` : modèles de requêtes Google, nombre de villes, requêtes par passage.
- `rss.flux` : liste d'adresses, ou d'objets `{ "url": "...", "zone": "Lyon" }`.
- `intervallesMinutes` : fréquence de chaque robot.
- `scoreMinimum` : en dessous, une demande ou une annonce n'est pas gardée. Les bâtiments ADEME sont tous gardés, la note sert à les classer.
- `conservationJours` : les pistes jamais traitées sont effacées après ce délai (RGPD).

### Créer des alertes Google (écoute de tout le web)

1. Allez sur https://www.google.com/alerts
2. Tapez par exemple : `"pompe à chaleur" devis Lyon`, `"chaudière fioul" remplacer Rhône`, `"cherche chauffagiste" Villeurbanne`
3. Options : « Fréquence : au fur et à mesure », « Diffuser sur : Flux RSS »
4. Copiez l'adresse du flux dans `config.json` > `rss.flux`

### Brancher le site Shopify

Dans l'éditeur du thème : **Paramètres du thème > Veille PAC** :
- Adresse du serveur : l'adresse publique où tourne `npm start` (ex. `https://veille.votre-site.fr`)
- Jeton d'envoi : la valeur de `INGEST_TOKEN`

Mettez aussi l'adresse du site dans `SITE_ORIGIN` (fichier `.env`). Ensuite, chaque formulaire validé **avec la case de consentement cochée** est envoyé à la veille, en plus de l'email Shopify habituel (snippet `lead-listener.liquid`).

### Mise en ligne

Le serveur peut tourner sur n'importe quel VPS (Hostinger, OVH…) ou un petit serveur Node. Placez-le derrière HTTPS et mettez toujours un `ADMIN_PASSWORD`. Les données sont dans `data/leads.db` (SQLite) : sauvegardez ce fichier.

## Sûr, Secondaire, Impossible : le classement

Chaque piste reçoit une **probabilité d'accepter une pompe à chaleur** et un niveau, recalculé à chaque nouvelle information :

| Niveau | Quand | Exemples |
|---|---|---|
| ✅ **Sûr** | Probabilité ≥ 65 % (≥ 60 % quand la fiche client a au moins 3 réponses) | Demande directe sur le site ; maison en vente (audit) chauffée au fioul et classée F ou G avec une vieille chaudière ; personne très intéressée, propriétaire, chaudière de plus de 15 ans |
| 🟡 **Secondaire** | Tout le reste : possible, mais moins chaud ou plus long | Maison au gaz classée D ou E ; chaudière récente ; immeuble en copropriété (vote en assemblée générale) ; local professionnel ; locataire |
| ⛔ **Impossible** | Un vrai blocage | Pompe à chaleur déjà installée (trouvée par le contrôleur ou dite par la personne) ; chauffage urbain ; refus ; locataire dont le propriétaire refuse ; aucune place pour l'unité extérieure ; opposition au contact ; piste perdue |

Ce qui fait monter la probabilité : fioul ou GPL, étiquette F/G (les logements G sont interdits à la location depuis 2025, les F le seront en 2028), vente en cours avec audit, vieille chaudière ou panne, immeuble à propriétaire unique. **Les réponses que vous notez dans la fiche client pèsent le plus**, car c'est vous qui avez parlé à la personne.

Les bâtiments déjà équipés d'une pompe à chaleur sont écartés dès la collecte (environ 2 600 sur le Rhône) : ils n'encombrent pas la liste. Ceux que le contrôleur exclut ensuite apparaissent dans l'onglet « Impossibles », avec la preuve.

## La fiche client

À droite de chaque piste, une fiche à remplir et à enregistrer :
- **Coordonnées** : nom, téléphone, 2e téléphone, email, meilleur moment pour appeler, d'où vient le contact, et la case « d'accord pour être appelé ». Le bouton « Appeler » apparaît dès qu'un numéro est saisi.
- **Situation** : intérêt, propriétaire ou locataire, revenus (couleur MaPrimeRénov'), chauffage confirmé, âge de la chaudière, émetteurs, délai, place pour l'unité extérieure, financement, et un champ libre « sa situation en quelques mots ».
- **Suivi** : statut (nouveau, contacté, rendez-vous, devis envoyé, gagné, perdu), date de relance (onglet « 📅 À relancer »), et un **journal** daté de chaque échange.

Le bouton « + Ajouter une piste » sert aussi pour une personne rencontrée ou un appel reçu : nom, téléphone, adresse, ce que vous savez. Tout part dans l'export Excel et dans le rapport écrit.

## Contacter les pistes : ce que la loi permet

Le tableau de bord indique, pour chaque piste, les canaux autorisés (✔) et interdits (✘), et rédige le message.

| Situation | Autorisé | Interdit |
|---|---|---|
| Demande faite sur le site (consentement) | Appel, email, SMS | — |
| Message public (forum, Reddit…) | Une réponse publique utile sous le message | Appel, SMS, email non sollicités ; messages en série |
| Logement repéré par DPE | **Courrier postal « Aux occupants »**, boîtage | **Démarchage téléphonique** (interdit pour la rénovation énergétique depuis la loi du 24 juillet 2020), email / SMS sans consentement |
| Annonce immobilière | Proposer un partenariat à l'agence (« estimation PAC + aides » pour ses acquéreurs) | Message commercial par la messagerie de la plateforme |

Le courrier généré indique d'où vient l'adresse (base publique ADEME) et comment s'opposer (RGPD, art. 14 et 21). Le bouton **« Ne plus contacter »** ajoute l'adresse ou la personne à une liste d'opposition que les robots respectent ensuite.

Les aides affichées sont **indicatives** : les barèmes (MaPrimeRénov', CEE, TVA, éco-PTZ) changent, vérifiez-les avant tout chiffrage.

## Organisation du code

```
src/
  server.js        tableau de bord, API, réception du site, planification
  run.js           lance les robots, filtre (zone, note, opposition), enregistre
  analyze.js       notation : logements (DPE), messages, annonces ; détection des PAC
  report.js        rapport écrit quotidien (HTML + CSV)
  contacts.js      coordonnées publiées par l'auteur d'une demande
  ai.js            Gemini (facultatif) : qualification + recherche web
  outreach.js      canaux autorisés + messages (courrier, réponse publique, agence)
  db.js            SQLite intégré à Node
  sources/         ademe.js (5 robots bâtiments), controle.js, search.js (Google, Brave), reader.js,
                   rss.js, reddit.js, websearch.js, post.js
public/            tableau de bord (index.html) et page du marque-page (capture.html)
```

## Annonces de vente, numéros publiés, courriers

- **Robot « annonces »** : pour chaque maison ou immeuble qui a un audit de vente, il cherche l'annonce
  (Leboncoin, SeLoger, PAP, Bien'ici, Logic-Immo, ParuVendu…) via Google (SerpAPI) ou Brave, et la rattache
  quand la commune et la surface (à 2 m² près) correspondent. L'étiquette DPE et l'énergie renforcent la confiance.
  Il ne lit que le titre et l'extrait affichés par le moteur de recherche, jamais les pages des sites d'annonces.
  Il a besoin de `SERPAPI_KEY` ou de `BRAVE_API_KEY`. Sans clé, chaque fiche propose les boutons
  « Chercher l'annonce sur Leboncoin » / « sur tous les sites », et un champ « Lien de l'annonce » pour l'enregistrer.
- **☎ Avec numéro** : les pistes où la personne a publié elle-même un numéro (demande, annonce), ou dont le
  numéro a été saisi dans la fiche, passent en tête de toutes les listes et ont leur onglet.
  Rappel : appeler pour proposer une pompe à chaleur reste interdit sans demande de la personne (loi n° 2020-901).
- **Courriers à imprimer** (`/courriers`) : un courrier « Aux occupants » par piste affichée, prêt à imprimer.
  C'est le moyen autorisé de joindre le propriétaire d'un logement repéré dans les données ADEME.
  Le système ne cherche jamais le nom ou le téléphone d'un propriétaire dans des annuaires.
