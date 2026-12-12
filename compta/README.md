# Compta Facile

Site de comptabilité « tout-en-un » pour micro-entreprises, entreprises individuelles et sociétés (EURL, SARL, SAS, SASU, SCI).
Vous saisissez ou importez vos opérations : le site trie, calcule et prépare toutes les déclarations.
Il ne reste qu'à recopier les montants sur impots.gouv.fr ou autoentrepreneur.urssaf.fr.

## Ouvrir le site
Ouvrez `compta/index.html` dans un navigateur (double-clic), ou publiez le dossier `compta/` sur n'importe quel hébergement statique
(Hostinger, GitHub Pages…). Aucun serveur ni base de données : les données restent dans le navigateur de l'utilisateur
(pensez aux sauvegardes, page « Export / sauvegarde »).

## Ce que fait le site
| Domaine | Fonctions |
|---|---|
| Démarrage | Assistant en 4 étapes (forme juridique, activité, TVA, exercice), exemple de démonstration, plusieurs entreprises |
| Saisie | Recettes / dépenses en TTC avec calcul HT/TVA, **catégorie proposée automatiquement**, justificatifs photo/PDF compressés, opérations répétées chaque mois, sélection multiple, rapprochement bancaire |
| Import bancaire | CSV (toutes banques, colonnes détectées) et OFX, détection des doublons, tri automatique, règles apprises |
| Factures | Factures, devis, avoirs, numérotation chronologique, mentions légales automatiques (franchise 293 B, pénalités, SIREN client, nature de l'opération), impression PDF, encaissement en un clic |
| Immobilisations | Amortissement linéaire au prorata temporis, plan d'amortissement |
| TVA | CA3 mensuelle/trimestrielle avec numéros de cases, CA12 annuelle + acomptes, exigibilité débits/encaissements, report du crédit, suivi des seuils de franchise |
| URSSAF (micro) | CA par catégorie, cotisations, CFP, versement libératoire, ACRE, plafonds, comparaison VL / barème |
| Impôts | IS (15 % / 25 %, acomptes), IR au barème avec quotient familial, estimation cotisations TNS |
| Comptabilité | Écritures en partie double générées automatiquement, journal, grand livre, balance, à-nouveaux |
| États | Compte de résultat (repères cases 2033-B), bilan, aide à la liasse fiscale, liste de clôture |
| Calendrier | Toutes les échéances selon le profil, export vers l'agenda (.ics) |
| Export | FEC officiel, CSV (opérations, journal, balance, factures), sauvegarde/restauration JSON, justificatifs |

## Organisation du code
- `js/config.js` : plan comptable, catégories, **taux 2026** (modifiables aussi dans Paramètres), règles de tri, glossaire
- `js/store.js` : données et sauvegarde locale
- `js/engine.js` : tous les calculs (écritures, TVA, URSSAF, amortissements, bilan, IS/IR, FEC, calendrier, alertes)
- `js/ui.js` : navigation, fenêtres, aide contextuelle
- `js/pages-*.js` : les pages

## À savoir
Les taux et seuils (cotisations micro, franchise de TVA, barème IR…) changent chaque année : vérifiez-les dans « Paramètres ».
Le site est une aide à la tenue de comptabilité ; les situations particulières (international, autoliquidation, stocks, salariés…)
peuvent demander des saisies complémentaires ou un conseil professionnel.

Étape suivante possible : transformer le site en application (Capacitor, comme le dossier `app/`), et ajouter une synchronisation en ligne.
