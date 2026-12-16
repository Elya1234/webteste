# Mes Rendez-vous

Petite application (page web installable sur le téléphone) pour noter ses rendez-vous et recevoir un rappel avant.

## Ce qu'elle fait
- **Ajout rapide en écrivant normalement** : « demain 14h30 dentiste avec Dr Cohen », « lundi 9h réunion banque », « le 25/12 18h dîner famille », « 3 janvier 10h15 coiffeur ».
- Pour chaque rendez-vous : quoi, date, heure, durée, avec qui, où, catégorie (couleur), **notes** (ce qu'il faut apporter, préparer…).
- **Rappel** : à l'heure, 10 min, 30 min, 1 h, 2 h avant ou la veille — notification + sonnerie + fenêtre « Me rappeler dans 10 min ».
- Vue « À venir » (classée par jour), la semaine en haut avec des points de couleur, « Passés », recherche.
- Résumé du jour : combien de rendez-vous aujourd'hui et le prochain (« dans 25 min »).
- Cocher un rendez-vous comme fait.
- **📅 Agenda du téléphone** : met le rendez-vous (avec son rappel) dans l'agenda du téléphone.
- Sauvegarder / restaurer ses rendez-vous dans un fichier.
- Fonctionne sans internet ; les données restent dans l'appareil.

## ✅ Tâches découpées en petites étapes
- Écrivez une grande tâche et ses détails, puis touchez **✨ Découper en petites étapes** (version claude.ai) :
  l'assistant propose 3 à 8 étapes, de la plus simple à la plus difficile (🟢 🟡 🔴, avec le temps estimé),
  et un conseil « par quoi commencer ».
- Partout (aussi sur Hostinger) : niveau de difficulté par étape et bouton **↕️ Le plus simple d'abord**.
- **Tableau de bord** : sur l'écran principal, « 👉 Mes prochaines étapes » montre l'étape à faire maintenant
  pour chaque tâche ; on la coche d'un geste et la suivante apparaît.

## 📝 Détails des tâches (anciennement « pense-bêtes »)
Deuxième onglet en haut de l'appli. Pour chaque pense-bête :
- un **sujet** (ex. « Réparation de la voiture ») ;
- **la liste de ce qu'il faut faire**, une chose par ligne, qu'on coche au fur et à mesure ;
- **pourquoi / détails** : qui prévenir, pourquoi, combien de temps ça prend, combien ça coûte… ;
- une **date limite** (optionnelle) : l'appli affiche « Encore 3 jours », « Limite demain », « En retard de 2 jours » ;
- un **rappel chaque jour** à l'heure choisie (9h par défaut) qui montre **ce qu'il reste à faire**,
  tant que tout n'est pas coché. On peut cocher directement dans le rappel, ou « Me rappeler dans 1 h ».
- Création rapide : « Réparer la voiture avant jeudi » remplit le sujet et la date limite.
- Quand tout est coché, le pense-bête passe dans « Terminés ».

## Important pour les rappels
Une page web ne peut sonner que si elle est ouverte (ou en arrière-plan récent).
Pour être sûr d'être prévenu même téléphone verrouillé, ouvrez le rendez-vous et touchez **📅 Agenda du téléphone** :
le rappel est alors aussi géré par l'agenda du téléphone.

## L'installer sur le téléphone
1. Ouvrir la page dans le navigateur (Chrome sur Android, Safari sur iPhone).
2. Android : menu ⋮ › « Ajouter à l'écran d'accueil ». iPhone : bouton Partager › « Sur l'écran d'accueil ».
3. Toucher « Activer les rappels » et accepter les notifications.

## 🗓️ Le planning

L'appli s'ouvre sur le planning : tout au même endroit, jour par jour.
- les rendez-vous à leur heure, avec un trait rouge pour « maintenant » ;
- en haut, les tâches à finir ce jour-là ou en retard, avec l'étape à faire ;
- les **moments libres** entre les rendez-vous : aujourd'hui, l'appli y range les prochaines étapes des tâches
  qui rentrent dans le temps libre (les plus urgentes d'abord), à cocher d'un geste ✓ ;
- la bande des jours (‹ ›) pour voir les semaines suivantes, 🔊 pour écouter sa journée.

## 🧭 Le conseiller

En haut de l'écran, le conseiller regarde les rendez-vous et les tâches et dit, en 3 lignes maximum :
- **Il manque** : adresse ou heure d'un rendez-vous proche, étapes d'une tâche, date limite ;
- **Vous pouvez** : se préparer avant un rendez-vous proche, commencer une tâche dont la limite approche, faire une petite étape rapide quand on est libre ;
- **À éviter** : deux rendez-vous en même temps, une journée déjà trop chargée, commencer par l'étape la plus difficile ;
- **Urgent** : une tâche en retard, avec la seule chose à faire maintenant.

Il marche sans IA et sans clé. On touche une ligne pour ouvrir la chose, ✕ la cache pour aujourd'hui, 🔊 lit les conseils à voix haute.
Sur claude.ai, « ✨ Avis de Claude » ajoute des conseils personnalisés écrits par Claude.

## Assistant IA sur Hostinger

Sur Hostinger, le découpage en étapes passe par `ia.php`, qui appelle Claude (API Anthropic).

- **Réglage (une fois par appareil)** : touchez ✨ « Découper en petites étapes » ou « ⚙️ Assistant IA » en bas de la page.
  Entrez le code d'accès et, la première fois seulement, votre clé API (créée sur console.anthropic.com ; c'est payant, à l'usage).
- La clé est enregistrée **sur le serveur** dans `.ia-config.php`, jamais dans le téléphone ni dans ce dépôt.
  Ce fichier (avec le code d'accès) n'est pas dans le ZIP : il est créé sur le serveur.
- `.htaccess` interdit la lecture des fichiers `.ia-*`. Limites : 40 découpages par jour, 15 par heure et par appareil,
  8 mauvais codes par heure.
- Pour changer de code : modifiez `"code"` dans `.ia-config.php` avec le gestionnaire de fichiers Hostinger.

## ⭐ Mes tâches détaillées (version 13)

Sur l'accueil, toutes les tâches sont affichées en entier, sans rien à ouvrir :
- **Par quoi commencer** : la tâche recommandée est en haut (déjà commencée, en retard, prévue aujourd'hui, ou la plus rapide), avec la raison.
- **Combien de temps** : estimation totale, puis ce qu'il reste une fois commencée.
- **Commencée le…** : la date s'enregistre au bouton « ▶️ Commencer » ou à la première étape cochée.
- **Quand ?** : choisissez un jour et une heure, ou touchez « 🗓️ Organiser ma semaine » pour tout ranger (10h et 15h, en évitant les rendez-vous). Un rappel « ⏰ C'est le moment » sonne à l'heure prévue, et la tâche apparaît dans le planning du jour.
- **Appli** : un bouton ouvre la bonne appli (AliExpress, Doctolib, MDPH en ligne, CAF, Ameli…). « ✎ autre appli » permet de choisir, ou de coller un autre lien ; le choix est retenu pour les tâches du même genre.

## 🧭 Chemin des tâches et page détaillée (version 16)

- L'accueil montre toutes les tâches en **chemin** numéroté (1 → 2 → 3…), dans l'ordre conseillé. Touchez une tâche pour ouvrir sa **page** : quand, temps, minuteur étape par étape, étapes, appli, conseils pour aller plus vite, et « 💬 Demander à Claude » (version claude.ai) qui connaît toutes vos tâches.
- **Minuteur** : le temps réel est comparé au temps prévu ; après quelques étapes, les estimations s'ajustent à votre rythme.
- **＋ Ajouter une tâche** : des modèles tout prêts (rendez-vous médecin, commande, devis, dossier, facture…) ou un titre libre avec des étapes proposées.
- **✅ C'est fait** termine la tâche ; **✕** sur une ligne du planning l'enlève de l'agenda sans l'effacer.
- « Organiser ma semaine » ne place rien le samedi ni le dimanche.

## 🎙️ Assistant vocal (version 17)

Le bouton rond 🎙️ (en bas à gauche) ouvre l'assistant et écoute tout de suite. Il répond à voix haute (🔊 Voix : oui/non) et agit dans l'appli :
« Qu'est-ce que je fais maintenant ? », « Montre mon planning de demain », « Organise ma semaine », « Ouvre la commande Itali » sont traités instantanément.
Le reste part à Claude (version claude.ai), qui connaît vos tâches et rendez-vous et peut : ajouter / ouvrir / planifier / cocher / terminer une tâche, lancer le minuteur, préparer un rendez-vous, et montrer un bouton vers la bonne page (Doctolib, Google Maps, service-public…).
La dictée utilise la capacité « dictation » de claude.ai (Chrome, appli bureau), sinon la reconnaissance vocale du navigateur, sinon le micro du clavier.

## ☀️ Ma journée (version 18)

En haut de l'accueil : la date, 3 chiffres (rendez-vous, tâches prévues, temps de travail) et la liste horaire du jour (RDV et tâches mélangés).
« ▶ Écouter ma journée » lit tout, la ligne en cours s'allume. Une barre « Lecture » permet de choisir la vitesse (1×, 1,2×, 1,5× — 1,2× par défaut) et d'arrêter.
Nouveau style plus sobre : cartes blanches, une couleur principale, onglets en bouton segmenté.

## 🧭 Navigation en bas, style pro (version 19)

- **Barre de navigation en bas** : Accueil, Agenda, Micro (au centre), Tâches, Ajouter.
- « Ajouter » ouvre un petit menu : *Nouvelle tâche* ou *Nouveau rendez-vous*.
- Icônes dessinées (SVG) à la place des emojis dans les menus et boutons.
- L'accueil ne répète plus la journée : « Ma journée » en haut, puis la semaine.
- Chaque onglet a un seul rôle : Agenda = rendez-vous, Tâches = tâches.
- Cartes plus sobres (fond blanc, sans dégradés), minuteur sombre.

## 📋 Liste des tâches par jour (version 20)

- L'onglet **Tâches** est une liste compacte, rangée par jour : En retard, Aujourd'hui, Demain, Cette semaine, Plus tard, À planifier.
- Chaque ligne montre la prochaine étape, l'heure prévue, le temps restant et l'avancement ; le rond ✓ coche l'étape sans ouvrir la tâche.
- Toucher une ligne ouvre la page complète de la tâche.
- L'accueil montre les 5 premières tâches, puis « Voir les autres tâches ».
- « Ma journée » dit bonjour selon l'heure et indique ce qui reste à venir.

## ✨ Page de tâche épurée (version 21)

- Icônes dessinées à la place des emojis : Retour, Arrêter, date, durée, minuteur (Lancer / Pause / Étape faite), Modifier, C'est fait.
- Sections claires : « Les étapes » (avec 1/4), « Pour aller plus vite », « Demander à Claude ».
- Difficulté écrite en mots (facile, moyen, difficile) au lieu de pastilles de couleur.
- Gros bouton vert « C'est fait » ; petite animation pendant que Claude réfléchit.
- Onglet Tâches : plus de long texte d'aide en haut.

## 🗓️ Agenda clair (version 22)

- Rendez-vous rangés par jour dans une liste nette (comme les tâches) : heure de début et de fin, barre de couleur de la catégorie, titre.
- Personne, lieu et rappel affichés avec de petites icônes.
- Rond ✓ à droite pour marquer comme fait ; toucher la ligne ouvre le rendez-vous.
- Recherche avec une vraie loupe ; mode sombre vérifié.

## 📥 Récupérer mes tâches (version 23)

- Sur un téléphone où l'appli est vide, l'accueil affiche un bouton « Récupérer mes tâches » qui ouvre directement le fichier de sauvegarde.

## 🎙️ Enregistrer un projet (version 24)

- À côté de « Écouter ma journée », un bouton « Enregistrer un projet » (aussi dans le menu Ajouter).
- On écrit ou on dicte tout le détail (but, personnes, dates, prix…) ; le brouillon est gardé si on ferme.
- « Écouter » relit ce qu'on a écrit.
- À l'enregistrement, le texte est gardé en entier ; Claude (quand il est là) donne un nom, découpe en étapes, propose un conseil et repère la date limite. Sans Claude, l'appli utilise un modèle d'étapes.
- La page du projet affiche « Détail du projet » avec un bouton Écouter.

## ✏️ Modifications d'un projet (version 25)

- Dans la page d'un projet (ou d'une tâche), une section « Modifications » : une case à remplir (ou à dicter) et un bouton « Enregistrer la modification ».
- Chaque modification est gardée avec sa date et son heure, la plus récente en haut ; on peut en effacer une (avec Annuler).
- Le bouton Écouter du projet lit aussi les modifications, et Claude en tient compte quand on lui pose une question.

## 🔔 Rappels faciles à fermer (version 26)

- Le rappel tient toujours dans l'écran : la liste défile, les boutons restent visibles en bas.
- Une croix ✕ en haut, toucher à côté ou OK le ferme ; « Tout fermer » quand plusieurs rappels attendent.
- À l'ouverture, plus d'alertes « C'est le moment » pour les heures déjà passées depuis plus d'une heure (la tâche reste dans « Ma journée »).

## 💾 Enregistrement sûr (version 27)

- Version Claude : fusion à trois entre cet appareil, l'espace en ligne et le dernier état confirmé. Ce que vous faites (même avant que l'espace réponde, ou s'il refuse un moment) n'est plus jamais écrasé ; les envois ratés sont réessayés.
- Si l'espace en ligne ne répond pas, un bandeau le dit clairement en haut.
- Petit indicateur sous la date : « Enregistré », « Enregistrement… » ou « Pas encore enregistré en ligne ».
- Les tâches prévues un jour passé et pas finies sont reportées toutes seules au prochain créneau libre : plus de « en retard » partout (seule une date limite dépassée compte comme retard).
- Bouton vert « Terminée » en haut de la page d'une tâche.

## Version 28 — Les tâches finies vont en bas

- Chaque ligne de tâche a un bouton « Fini » : la tâche entière est terminée et quitte la liste active (avec « Annuler » dans le message).
- Les tâches terminées sont rangées en bas, dans « Terminées » (les 5 dernières, puis « Tout voir »), avec « Remettre » pour en rouvrir une.
- L'accueil affiche « N tâches terminées — voir ».
- Dans l'Agenda, les rendez-vous faits vont dans « Faits », en bas.

## Version 29 — Plus simple, une seule alarme par chose

- Accueil court : « Ma journée » (rendez-vous et tâches du jour, chacun avec un bouton « Fait »), puis « Ensuite » (3 tâches) et « Toutes mes tâches ». Le conseiller, la semaine et les chiffres sont retirés de l'accueil.
- Plus de rappel groupé « Votre journée » chaque jour, ni de message « tâches reportées » à chaque ouverture : une tâche sonne une seule fois, à l'heure choisie.
- Le formulaire de tâche a « 🔔 Alarme le … à … » (vide = pas d'alarme).
- Effacer : une poubelle sur chaque tâche terminée, « Tout effacer » pour les tâches terminées et pour les rendez-vous faits (avec « Annuler »).
- Agenda et Tâches sans le gros résumé en haut.

## Version 30 — Rappels rapides

- En haut de l'accueil, « 🔔 Rappel rapide » : on écrit (ou dicte) un message, puis on touche « 5 min », « 15 min », « 30 min », « 1 h », « 2 h », « Ce soir 19h », « Demain 9h » ou « Choisir… ». On peut en mettre plusieurs à la suite. Entrée = dans 15 min.
- À l'heure dite : alarme avec le message en gros, sonnerie, notification et lecture à voix haute. « OK » l'enlève ; « Encore dans 10 min » le redit plus tard.
- La liste des rappels à venir est sous la case, chacun avec ✕ pour l'effacer (« Annuler » possible).
- Aussi dans le menu « Ajouter » → « Rappel rapide ». Les rappels sont enregistrés comme les rendez-vous (même sauvegarde), mais ne s'affichent pas dans l'Agenda.

## Version 31 — Simple

L'écran a été refait de zéro, en très simple (`index.html`, `simple.js`, `simple.css`). Les données ne changent pas (`rdv.items.v1`, `rdv.memos.v1`, et la même sauvegarde en ligne avec `cloud.js`).

- Trois onglets : **Aujourd'hui** (tout ce qui est prévu aujourd'hui, dans l'ordre, puis Demain), **Agenda** (rendez-vous et rappels à venir, par jour), **Tâches** (en cours, puis « Terminées » repliées).
- Un seul bouton **+** : on choisit Rappel, Tâche ou Rendez-vous, on écrit (ou dicte) « Quoi ? », on touche « Quand ? », puis Enregistrer.
- Un rond à droite de chaque ligne = c'est fait (avec « Annuler »). Toucher une ligne = la modifier ou la supprimer.
- Une alarme par chose : message en gros, sonnerie, notification, lecture à voix haute ; « OK » ou « Encore dans 10 min ». Pas d'alarme en retard quand l'appli était fermée.
- L'ancienne version complète reste accessible à l'adresse `complet.html`.

## Version 32 — Simple, avec les icônes

- Chaque ligne a une image qui dit de quoi il s'agit (🦷 dentiste, 📞 appeler, 🛒 commande…), choisie d'après les mots (`icons.js`).
- Le type est écrit avec son icône : 🔔 Rappel, ✅ Tâche, 📅 Rendez-vous ; mêmes icônes dans la fenêtre « + » (✏️ Quoi ?, 🕐 Quand ?, 📍 Où ?, ⏰ Alarme, 📝 Notes).
