# Lagriba — tirelire de la synagogue

Site en **trois langues : français, English, עברית** (l'hébreu s'affiche de droite à gauche). Le visiteur change de langue
en haut de la tirelire ; son choix est retenu. L'administration est elle aussi en trois langues, et chaque texte du site
se saisit dans les trois langues (sélecteur « Contenu en » en haut de l'administration, avec le nombre de textes à traduire).

Site d'une page en deux parties :

- **à gauche, la Tirelire** : le visiteur touche des pièces (0,20 €, 0,50 €, 1 €, 2 €, 5 €, 10 €, 18 €, 30 €, 50 €, 100 €…),
  elles tombent dans la boîte de tsedaka et le total s'additionne. Il choisit un motif, ajoute une dédicace, puis paie
  par carte (lien de paiement) ou par virement (RIB avec boutons « Copier » et référence préremplie) ;
- **à droite, les informations** : présentation, horaires, catalogue photos et vidéos (filtres, visionneuse),
  coordonnées bancaires, contact.

`admin.html` : l'administration. On y change **tout** : textes, montants des pièces, motifs, lien de paiement,
déduction fiscale, logo, image de fond, couleur, photos et vidéos (glisser-déposer, liens YouTube/Vimeo, ordre,
catégories), horaires, RIB (avec vérification de l'IBAN), contact, mot de passe, sauvegarde.

## Mise en ligne (hébergement PHP, ex. Hostinger)

1. Envoyer tout le dossier `lagriba/` dans `public_html` (ou un sous-dossier).
2. Ouvrir `https://votre-site/admin.html` **tout de suite** : la première visite crée le mot de passe administrateur.
3. Modifier, puis « Enregistrer » : les visiteurs voient les changements immédiatement.

Aucune image n'est fournie : les emplacements du catalogue sont des exemples vides à remplacer depuis l'administration (bouton ⇄), et l'image de fond se choisit dans Général.

Les dossiers `data/private/` (contenu et mot de passe chiffré) et `uploads/` (photos, vidéos) doivent être
modifiables par PHP. Vidéos lourdes : la limite d'envoi dépend de l'hébergeur (réglage `upload_max_filesize`) ;
pour les longues vidéos, mieux vaut un lien YouTube.

## Sans serveur PHP (aperçu)

Ouvert localement ou sur un hébergement sans PHP, le site fonctionne en **mode démonstration** : l'administration
est ouverte sans mot de passe et les modifications (photos et vidéos comprises) restent dans le navigateur.

Essai local : `cd lagriba && php -S localhost:8000` puis http://localhost:8000.

## Paiement par carte

Créer une page de paiement chez Stripe (Payment Links), HelloAsso, PayPal, SumUp… et coller le lien dans
Administration › Tirelire & dons. `{montant}` dans le lien est remplacé par le total de la tirelire (ex. `12.50`),
`{montant_centimes}` par `1250`.
