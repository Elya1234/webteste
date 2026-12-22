# Lagriba — tirelire de la synagogue

Site en **trois langues : français, English, עברית** (l'hébreu s'affiche de droite à gauche). Le visiteur change de langue
en haut de la tirelire ; son choix est retenu. L'administration est elle aussi en trois langues, et chaque texte du site
se saisit dans les trois langues (sélecteur « Contenu en » en haut de l'administration, avec le nombre de textes à traduire).

Site d'une page en deux parties :

- **à gauche, la Tirelire** : le visiteur touche des pièces (0,20 €, 0,50 €, 1 €, 2 €, 5 €, 10 €, 18 €, 30 €, 50 €, 100 €…),
  elles tombent dans la boîte de tsedaka et le total s'additionne. Il choisit un motif, ajoute une dédicace, puis paie
  par carte (lien de paiement) ou par virement (RIB avec boutons « Copier » et référence préremplie) ;
- **à droite, les informations** : **Nos actions** (Talmud Torah, gan, école de filles, kollel, construction de la
  synagogue, Sefer Torah, entretien, aide aux familles — chaque carte a sa photo et un bouton « Je soutiens » qui fléche
  le don vers ce projet), présentation, horaires, catalogue photos et vidéos (filtres, visionneuse), formulaire
  **« Demander une bénédiction »** (prénoms, demande, coordonnées, rappel par téléphone), coordonnées bancaires, contact.

`admin.html` : l'administration. On y change **tout** : textes, montants des pièces, motifs, lien de paiement,
déduction fiscale, logo, image de fond, couleur, photos et vidéos (glisser-déposer, liens YouTube/Vimeo, ordre,
catégories), horaires, RIB (avec vérification de l'IBAN), contact, mot de passe, sauvegarde.

## Mise en ligne (hébergement PHP, ex. Hostinger)

1. Envoyer tout le dossier `lagriba/` dans `public_html` (ou un sous-dossier).
2. Ouvrir `https://votre-site/admin.html` **tout de suite** : la première visite crée le mot de passe administrateur.
3. Modifier, puis « Enregistrer » : les visiteurs voient les changements immédiatement.

Les photos et vidéos des institutions sont dans `assets/photos/` et `assets/videos/` (réduites, sans données GPS).
Tout se remplace depuis l'administration. Quand l'administrateur est connecté, un bouton doré **« Modifier le site »**
apparaît sur le site public : il ouvre directement la rubrique que l'on regarde.

Les dossiers `data/private/` (contenu et mot de passe chiffré) et `uploads/` (photos, vidéos) doivent être
modifiables par PHP. Vidéos lourdes : la limite d'envoi dépend de l'hébergeur (réglage `upload_max_filesize`) ;
pour les longues vidéos, mieux vaut un lien YouTube.

## Sans serveur PHP (aperçu)

Ouvert localement ou sur un hébergement sans PHP, le site fonctionne en **mode démonstration** : l'administration
est ouverte sans mot de passe et les modifications (photos et vidéos comprises) restent dans le navigateur.

Essai local : `cd lagriba && php -S localhost:8000` puis http://localhost:8000.

## Modifier directement sur le site (sans mot de passe)

L'administrateur ouvre le site avec son **lien de modification secret** : `https://adresse-du-site/?modifier=CLÉ`.
La clé est dans `data/private/auth.php` (`{"cle": "…"}`, au moins 20 caractères). Le lien est mémorisé sur l'appareil :
ensuite, un bouton doré « Modifier le site » apparaît sur ce téléphone ou cet ordinateur.

En mode modification, on voit le site exactement comme les visiteurs :
- cliquer sur n'importe quel texte pour l'écrire (dans la langue choisie dans la barre du bas) ;
- « Changer la photo » sur chaque image (fond, logo, projets, bénédiction) ;
- sur chaque projet, photo du catalogue, pièce, motif ou horaire : ✎ modifier, ‹ › déplacer, 🗑 supprimer ;
- « + Ajouter… » sous chaque liste (projets, photos et vidéos, pièces, motifs, types de bénédiction, horaires).

Tout s'enregistre automatiquement. Les demandes de bénédiction, les dons et les clés de paiement restent dans
`admin.html` (lien « Dons, demandes & paiement » dans la barre).

## Ma tirelire de chaque jour

Dans la tirelire, l'onglet « Ma tirelire de chaque jour » permet à chaque donateur d'ouvrir **sa propre tirelire** :
il choisit sa pièce du jour (0,20 €, 0,50 €…), quand la remettre (un montant à atteindre ou une date) et pour quel projet.
Chaque jour, il y dépose sa pièce (une pièce déposée ne s'enlève plus, sauf avec « Corriger »). Les jours oubliés
peuvent être rattrapés. Une fois pleine, « Payer la totalité » ouvre la même fenêtre de paiement que les dons
(Apple Pay / carte si Stripe est activé, Allodons, virement instantané).

- La tirelire est gardée sur le serveur (`data/private/tirelires.php`) et s'ouvre par un lien secret
  (`?tirelire=…`, bouton « Autre appareil ») ; l'appareil s'en souvient.
- Rappel quotidien : ajout au calendrier du téléphone (fonctionne sans internet), ou e-mail chaque jour à l'heure choisie.
  L'e-mail est envoyé par `rappels.php`, lancé chaque heure par une tâche planifiée de l'hébergement :
  `php /home/…/public_html/rappels.php`.
- Administration › Paiement & dons › « Tirelires de chaque jour » : liste des tirelires, montants, état du règlement.

## Paiement direct : carte, Apple Pay, Google Pay (Stripe)

Le donateur paie **sans quitter le site**, dans la fenêtre de don.

1. Créer un compte gratuit sur https://stripe.com au nom de l'association (IBAN de l'association pour recevoir les fonds).
2. Stripe › Développeurs › Clés API : copier la **clé publique** (`pk_live_…`) et la **clé secrète** (`sk_live_…`).
3. Administration › Paiement & dons : coller la clé publique, enregistrer la clé secrète (elle reste sur le serveur,
   dans `data/private/config.php`, et n'est jamais envoyée aux visiteurs), cocher « Activer le paiement direct », Enregistrer.
4. **Apple Pay** : Stripe › Paramètres › Moyens de paiement › Domaines : ajouter le domaine du site. Google Pay et
   Link fonctionnent sans réglage. Le site doit être en **https**.

Les dons payés apparaissent dans Administration › Paiement & dons (export tableur pour les reçus) ; la barre de progression
du projet choisi avance toute seule. Option « reçu fiscal (Cerfa) » : nom, e-mail et adresse sont enregistrés avec le don.

Essai sans argent réel : utiliser les clés `pk_test_…` / `sk_test_…` et la carte 4242 4242 4242 4242.

## Allodons

Le lien Allodons de l'association (reçu Cerfa automatique) est proposé dans la fenêtre de don. Allodons n'autorise pas
l'affichage de sa page à l'intérieur d'un autre site : le bouton l'ouvre dans un nouvel onglet.

## Virement instantané

La fenêtre de don affiche un **QR code SEPA** : le donateur le scanne avec l'application de sa banque, et l'IBAN, le montant
et la référence (projet, motif, dédicace) sont préremplis. Il choisit « virement instantané » pour un transfert en quelques secondes.

## Bénédictions et notifications

Les demandes arrivent dans Administration › Bénédictions (badge rouge = demandes non traitées, bouton « traitée »).
L'e-mail de notification (rubrique Bénédictions) reçoit chaque nouvelle demande et chaque don en ligne ; il n'est jamais
affiché sur le site. Les demandes sont gardées dans `data/private/demandes.php`, protégé.

## Autre lien de paiement

Administration › Paiement & dons › « Autre lien de paiement » (HelloAsso, PayPal, SumUp…).

`{montant}` dans le lien est remplacé par le total de la tirelire (ex. `12.50`),
`{montant_centimes}` par `1250`.
