# Veille pompe à chaleur (lead-bots)

Des robots qui cherchent, jour et nuit, deux types de pistes, les notent de 0 à 100 et les affichent dans un tableau de bord :

1. **Demandes** : quelqu'un cherche une pompe à chaleur, un installateur, un devis, veut remplacer sa chaudière…
2. **Logements éligibles** : maisons et immeubles mal classés (DPE E, F, G) chauffés au fioul, au gaz, au GPL ou à l'électricité directe, souvent **en vente ou en location** (un DPE tout récent le signale), alors que personne n'a rien demandé.

Pour chaque piste, le système dit **pourquoi** elle est bien notée, **quelle PAC** conseiller (air-eau, air-air, collective), **quelles aides** sont probables, et **prépare le message** à envoyer par un canal autorisé.

## Les robots

| Robot | Ce qu'il fait | Ce qu'il faut |
|---|---|---|
| `dpe` | Lit la base officielle des DPE de l'ADEME (données ouvertes, mise à jour chaque jour) : adresse, étiquette, chauffage, surface, année. Repère maisons et immeubles éligibles dans votre zone. | Rien. Fonctionne tout de suite. |
| `rss` | Écoute des flux RSS : **alertes Google** (tout le web), forums, sites d'annonces qui proposent un flux. | Ajouter les adresses de flux dans `config.json`. |
| `reddit` | Cherche les messages récents sur r/france, r/immobilier, r/vosfinances… via l'API officielle. | Identifiants d'application Reddit (gratuits) dans `.env`. |
| `websearch` | Recherche Google via l'IA Gemini avec vos requêtes (« particulier cherche installateur PAC Lyon »…). | `GEMINI_API_KEY` avec facturation activée. |
| Formulaire du site | Chaque demande de rappel ou de devis faite sur le site Shopify arrive en tête de liste (note 100). | Remplir « Veille PAC » dans les paramètres du thème. |
| Marque-page | Sur Leboncoin, SeLoger, Facebook, un forum… un clic envoie l'annonce ou le message à la veille, qui le note. Les annonces immobilières sont reconnues (DPE, chauffage, surface, année). | Glisser le bouton « Marque-page » du tableau de bord dans vos favoris. |

**L'IA (Gemini) est facultative.** Sans elle, la notation se fait par règles (mots-clés d'intention, étiquette DPE, énergie, type de bâtiment…). Avec elle, chaque message est relu : vraie intention ou non, particulier ou pro, urgence, résumé, et une réponse publique est rédigée.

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

Autres commandes :
```bash
npm run run-once          # lance tous les robots une fois
npm run run-once -- dpe   # un seul robot
npm test
```

### Réglages (`config.json`)

- `zones.departements` / `zones.codesPostaux` : votre zone d'intervention.
- `dpe` : étiquettes, types de bâtiment, énergies, ancienneté du DPE (en jours).
- `rss.flux` : liste d'adresses, ou d'objets `{ "url": "...", "zone": "Lyon" }`.
- `intervallesMinutes` : fréquence de chaque robot.
- `scoreMinimum` : en dessous, la piste n'est pas gardée.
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
  analyze.js       notation : logements (DPE), messages, annonces immobilières
  ai.js            Gemini (facultatif) : qualification + recherche web
  outreach.js      canaux autorisés + messages (courrier, réponse publique, agence)
  db.js            SQLite intégré à Node
  sources/         dpe.js, rss.js, reddit.js, websearch.js, post.js
public/            tableau de bord (index.html) et page du marque-page (capture.html)
```
