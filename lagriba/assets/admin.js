/* Lagriba — administration trilingue : l'interface et le contenu existent en français, English et עברית. */
(function () {
  "use strict";
  var S = window.LagribaStore, U = S.util, esc = U.esc, LANGS = U.LANGS;
  var $ = function (id) { return document.getElementById(id); };
  var site = null, current = "general", dirty = false, saving = false, setupMode = false;
  var ui = "fr", clang = "fr"; // langue de l'interface, langue du contenu modifié
  try { ui = localStorage.getItem("lagriba.adminLang") || ((navigator.language || "").slice(0, 2) === "he" ? "he" : (navigator.language || "").slice(0, 2) === "en" ? "en" : "fr"); } catch (e) { /* privé */ }
  if (LANGS.indexOf(ui) < 0) ui = "fr";
  clang = ui;
  var LNAME = { fr: "Français", en: "English", he: "עברית" }, LSHORT = { fr: "FR", en: "EN", he: "עב" };

  /* ---------- traductions de l'interface (clé = texte français) ---------- */
  var DICT = {
    en: {
      "Espace administrateur": "Administrator area", "Mot de passe": "Password", "Confirmer le mot de passe": "Confirm password", "Se connecter": "Sign in",
      "Créer le mot de passe": "Create password", "← Retour au site": "← Back to the site",
      "Première connexion : choisissez le mot de passe administrateur (8 caractères minimum).": "First sign-in: choose the administrator password (at least 8 characters).",
      "Les deux mots de passe sont différents.": "The two passwords do not match.",
      "Votre session a expiré. Reconnectez-vous, vos modifications seront gardées.": "Your session has expired. Sign in again; your changes are kept.",
      "Administration": "Administration", "Voir le site ↗": "View site ↗", "Se déconnecter": "Sign out", "Aperçu": "Preview", "Enregistrer": "Save",
      "Enregistrement…": "Saving…", "Tout est enregistré": "All changes saved", "Modifications non enregistrées": "Unsaved changes", "Échec de l'enregistrement": "Save failed",
      "Enregistré ✓ Le site est à jour": "Saved ✓ The site is up to date", "Langue de l'interface": "Interface language", "Contenu en": "Content in",
      "textes à traduire": "texts to translate", "Tout est traduit": "Everything is translated",
      "Connecté au serveur : les modifications enregistrées sont visibles par tous les visiteurs.": "Connected to the server: saved changes are visible to every visitor.",
      "Mode démonstration : les modifications sont gardées dans ce navigateur. Mettez le site sur un hébergement PHP pour les publier.": "Demo mode: changes are kept in this browser. Put the site on PHP hosting to publish them.",
      "Général": "General", "Tirelire & dons": "Box & gifts", "Catalogue": "Gallery", "Informations": "Information", "RIB": "Bank details", "Contact": "Contact", "Sécurité & sauvegarde": "Security & backup",
      "Identité": "Identity", "Le nom et les textes qui accueillent les visiteurs.": "The name and the texts that welcome visitors.",
      "Nom du site": "Site name", "Surtitre": "Overline", "Petit texte au-dessus du nom (par exemple « בית הכנסת »).": "Small text above the name (e.g. “בית הכנסת”).",
      "Slogan": "Tagline", "Présentation courte": "Short introduction", "Langue affichée par défaut": "Default language",
      "Utilisée quand la langue du visiteur n'est ni le français, ni l'anglais, ni l'hébreu.": "Used when the visitor's language is not French, English or Hebrew.",
      "Images": "Images", "Le logo apparaît en haut de la tirelire ; l'image de fond en haut de la partie informations.": "The logo appears above the box; the background image at the top of the information side.",
      "Logo": "Logo", "Image de fond": "Background image", "Aucune": "None", "Choisir une image": "Choose an image", "Retirer": "Remove",
      "Carré, au moins 200 × 200 px. Sans logo, l'étoile dorée est affichée.": "Square, at least 200 × 200 px. Without a logo, the golden star is shown.",
      "Paysage, 1920 × 1080 px conseillé. Sans image, un fond bleu nuit est affiché.": "Landscape, 1920 × 1080 px recommended. Without an image, a midnight-blue background is shown.",
      "Couleur d'accent": "Accent colour", "La couleur des détails dorés du site.": "The colour of the site's golden details.", "Couleur personnalisée": "Custom colour",
      "Montants des pièces": "Coin amounts", "Chaque montant devient une pièce à toucher. Les centimes sont en cuivre, 1 € et 2 € en bimétal, les autres en or.": "Each amount becomes a coin to tap. Cents are copper, €1 and €2 bimetallic, the others gold.",
      "Ex. 0,20 ou 36": "e.g. 0.20 or 36", "Ajouter": "Add", "Proposer « Autre montant »": "Offer “Other amount”", "Montant invalide": "Invalid amount",
      "Motifs de don": "Gift purposes", "Le donateur choisit un motif ; il est repris dans la référence du virement.": "The donor picks a purpose; it is added to the transfer reference.",
      "+ Ajouter un motif": "+ Add a purpose", "Textes": "Texts", "Titre": "Title", "Texte du bouton": "Button text", "Sous-titre": "Subtitle", "Message de remerciement": "Thank-you message",
      "Paiement par carte": "Card payment", "Collez le lien de votre page de paiement (Stripe, HelloAsso, PayPal, SumUp, Lydia…). Sans lien, seul le virement est proposé.": "Paste the link to your payment page (Stripe, HelloAsso, PayPal, SumUp, Lydia…). Without a link, only bank transfer is offered.",
      "Lien de paiement": "Payment link", "Si votre service accepte le montant dans le lien, écrivez {montant} (ex. 12.50) ou {montant_centimes} (ex. 1250) : il sera remplacé automatiquement. {motif}, {dedicace} et {langue} fonctionnent aussi.": "If your provider accepts the amount in the link, write {montant} (e.g. 12.50) or {montant_centimes} (e.g. 1250): it is replaced automatically. {motif}, {dedicace} and {langue} work too.",
      "Déduction fiscale": "Tax relief", "Affiche le coût réel du don après réduction d'impôt.": "Shows the real cost of the gift after tax relief.", "Afficher le coût après déduction": "Show the cost after relief", "Taux de réduction (%)": "Relief rate (%)",
      "Ajouter des photos et des vidéos": "Add photos and videos", "Glissez vos fichiers ici, ou touchez pour les choisir. Plusieurs fichiers à la fois, c'est possible.": "Drop your files here, or tap to choose them. Several files at once is fine.",
      "Déposer photos et vidéos": "Drop photos and videos", "Ou collez un lien YouTube / Vimeo": "Or paste a YouTube / Vimeo link", "Ajouter la vidéo": "Add video",
      "Médias": "Media", "Modifiez le titre, le texte et la catégorie. Les flèches changent l'ordre d'affichage.": "Edit the title, text and category. The arrows change the display order.",
      "Aucun média pour l'instant.": "No media yet.", "Exemple": "Example", "Photo": "Photo", "Vidéo": "Video", "Vidéo en ligne": "Online video",
      "Emplacement vide — remplacez avec ⇄": "Empty slot — replace with ⇄", "Remplacer le fichier": "Replace file", "Avant": "Earlier", "Après": "Later", "Supprimer": "Delete",
      "Texte (facultatif)": "Text (optional)", "Sans catégorie": "No category", "Catégories": "Categories", "Les filtres affichés au-dessus du catalogue.": "The filters shown above the gallery.",
      "+ Ajouter une catégorie": "+ Add a category", "Titre de la rubrique": "Section title", "Nouvelle vidéo": "New video",
      "Lien YouTube ou Vimeo non reconnu": "YouTube or Vimeo link not recognised", "Vidéo ajoutée — pensez à lui donner un titre": "Video added — remember to give it a title",
      "Envoi de l'image…": "Uploading image…", "Image mise à jour ✓": "Image updated ✓", "Envoi du fichier…": "Uploading file…", "Fichier remplacé ✓": "File replaced ✓",
      "Fichier ajouté ✓": "File added ✓", "fichiers ajoutés ✓": "files added ✓", "format non accepté": "format not accepted", "Média supprimé": "Media deleted",
      "Supprimer ce média du catalogue ?": "Delete this media from the gallery?",
      "Annonce": "Announcement", "Le bandeau sous l'image principale. Laissez vide pour le masquer.": "The banner below the main image. Leave empty to hide it.", "Texte de l'annonce": "Announcement text",
      "Présentation": "Introduction", "Séparez les paragraphes par une ligne vide.": "Separate paragraphs with an empty line.", "Texte": "Text",
      "Horaires": "Times", "Offices, cours, permanences…": "Services, classes, office hours…", "Libellé": "Label", "Horaire": "Time", "+ Ajouter une ligne": "+ Add a line", "Monter": "Move up", "Descendre": "Move down",
      "Coordonnées bancaires": "Bank details", "Affichées dans la rubrique « Coordonnées bancaires » et dans la fenêtre de virement.": "Shown in the “Bank details” section and in the transfer window.",
      "Titulaire du compte": "Account holder", "BIC / SWIFT": "BIC / SWIFT", "Banque": "Bank", "Référence à indiquer": "Payment reference",
      "Le motif et la dédicace choisis par le donateur s'y ajoutent.": "The donor's purpose and dedication are added to it.", "✓ IBAN valide": "✓ Valid IBAN", "⚠ IBAN incorrect : vérifiez les chiffres": "⚠ Invalid IBAN: check the digits",
      "Les informations vides ne sont pas affichées.": "Empty fields are not shown.", "Adresse": "Address", "Téléphone": "Phone", "E-mail": "Email",
      "Lien de carte (facultatif)": "Map link (optional)", "Sans lien, l'adresse ouvre Google Maps.": "Without a link, the address opens Google Maps.",
      "Au moins 8 caractères.": "At least 8 characters.", "Mot de passe actuel": "Current password", "Nouveau mot de passe": "New password", "Changer le mot de passe": "Change password", "Mot de passe changé ✓": "Password changed ✓",
      "Sauvegarde": "Backup", "Téléchargez une copie du contenu (textes, montants, RIB, liste des médias) pour la garder ou la remettre plus tard.": "Download a copy of the content (texts, amounts, bank details, media list) to keep it or restore it later.",
      " En mode démonstration, les fichiers envoyés restent dans ce navigateur et ne sont pas inclus.": " In demo mode, uploaded files stay in this browser and are not included.",
      "Télécharger la sauvegarde": "Download backup", "Restaurer une sauvegarde": "Restore a backup", "Ce fichier n'est pas une sauvegarde Lagriba": "This file is not a Lagriba backup",
      "Sauvegarde chargée — cliquez sur Enregistrer pour la publier": "Backup loaded — click Save to publish it", "Fichier illisible": "Unreadable file",
      "Revenir au départ": "Start over", "Efface toutes les modifications et remet le contenu d'origine. Les fichiers déjà envoyés ne sont pas supprimés.": "Erases every change and restores the original content. Files already uploaded are not deleted.",
      "Tout remettre à zéro": "Reset everything", "Remettre tout le contenu d'origine ? Cette action efface vos modifications.": "Restore all the original content? This erases your changes.",
      "Des modifications ne sont pas enregistrées. Se déconnecter quand même ?": "Some changes are not saved. Sign out anyway?",
      "Impossible de charger l'administration : ": "Unable to load the administration: ", "Menu": "Menu", "Nouvelle catégorie": "New category",
      "Nos actions": "Our projects",
      "Bénédictions": "Blessings",
      "Paiement & dons": "Payment & gifts",
      "Projets": "Projects",
      "Chaque projet devient une carte avec un bouton « Je soutiens » : le don est alors fléché vers ce projet.": "Each project becomes a card with a “Support this” button: the gift is then earmarked for that project.",
      "+ Ajouter un projet": "+ Add a project",
      "Photo du projet": "Project photo",
      "Objectif (€)": "Goal (€)",
      "Déjà collecté (€)": "Already raised (€)",
      "0 = pas de barre de progression. Les dons par carte s'ajoutent automatiquement.": "0 = no progress bar. Card gifts are added automatically.",
      "Supprimer ce projet ?": "Delete this project?",
      "Titre de la rubrique": "Section title",
      "Demandes reçues": "Requests received",
      "Les demandes envoyées par les visiteurs. Cochez « traitée » une fois la bénédiction transmise.": "Requests sent by visitors. Tick “handled” once the blessing has been passed on.",
      "Aucune demande pour l'instant.": "No requests yet.",
      "Chargement…": "Loading…",
      "traitée": "handled",
      "À rappeler": "Call back",
      "Supprimer cette demande ?": "Delete this request?",
      "Fils / fille de": "Son / daughter of",
      "Formulaire": "Form",
      "Afficher le formulaire de bénédiction": "Show the blessing form",
      "Photo d'illustration": "Illustration photo",
      "Types de demande": "Request types",
      "+ Ajouter un type": "+ Add a type",
      "Notification par e-mail": "Email notification",
      "Recevez un e-mail à chaque nouvelle demande et à chaque don en ligne. Cette adresse n'est jamais affichée sur le site.": "Receive an email for every new request and every online gift. This address is never shown on the site.",
      "E-mail de notification": "Notification email",
      "Enregistrer l'adresse": "Save address",
      "Adresse enregistrée ✓": "Address saved ✓",
      "Disponible une fois le site installé sur l'hébergement PHP.": "Available once the site is installed on PHP hosting.",
      "Paiement direct sur le site": "Direct payment on the site",
      "Carte bancaire, Apple Pay et Google Pay sans quitter le site, grâce à Stripe. Créez un compte gratuit sur stripe.com (au nom de l'association), puis collez vos deux clés ci-dessous.": "Card, Apple Pay and Google Pay without leaving the site, through Stripe. Create a free account on stripe.com (in the association's name), then paste your two keys below.",
      "Activer le paiement direct": "Enable direct payment",
      "Clé publique (pk_live_…)": "Publishable key (pk_live_…)",
      "Clé secrète (sk_live_…)": "Secret key (sk_live_…)",
      "La clé secrète reste sur le serveur, elle n'est jamais publiée.": "The secret key stays on the server; it is never published.",
      "Enregistrer la clé secrète": "Save secret key",
      "Clé secrète enregistrée ✓": "Secret key saved ✓",
      "Clé secrète configurée": "Secret key configured",
      "mode test": "test mode",
      "mode réel": "live mode",
      "Aucune clé secrète": "No secret key",
      "Apple Pay : dans Stripe, ouvrez Paramètres → Moyens de paiement → Domaines, et ajoutez l'adresse de votre site. Google Pay fonctionne tout seul.": "Apple Pay: in Stripe, open Settings → Payment methods → Domains and add your site's address. Google Pay works on its own.",
      "Montant minimum par carte (€)": "Minimum card amount (€)",
      "Proposer un reçu fiscal (Cerfa)": "Offer a tax receipt (Cerfa)",
      "Le donateur peut demander un reçu : nom, e-mail et adresse sont enregistrés avec le don.": "The donor can ask for a receipt: name, email and address are saved with the gift.",
      "Allodons": "Allodons",
      "Votre page Allodons, avec reçu Cerfa automatique. Laissez vide pour masquer ce choix.": "Your Allodons page, with automatic Cerfa receipt. Leave empty to hide this option.",
      "Lien Allodons": "Allodons link",
      "Autre lien de paiement": "Other payment link",
      "Virement": "Transfer",
      "Afficher le QR code de virement instantané": "Show the instant transfer QR code",
      "Le donateur scanne le code avec sa banque : IBAN, montant et référence sont pré-remplis.": "The donor scans the code with their bank: IBAN, amount and reference are pre-filled.",
      "Dons reçus en ligne": "Gifts received online",
      "Tirelires de chaque jour": "Daily tzedakah boxes",
      "Supprimer cette tirelire": "Delete this box", "Supprimer définitivement cette tirelire et tout son historique ?": "Permanently delete this box and its whole history?",
      "En direct": "Live", "Base de données": "Database", "tirelire(s)": "box(es)", "en cours :": "in progress:", "actualisé à": "updated at", "Dernières pièces déposées": "Latest coins dropped", "Quand": "When", "Jour": "Day", "Montant": "Amount", "retirée": "removed", "Toutes les tirelires": "All boxes", "Chercher : nom, téléphone, numéro…": "Search: name, phone, number…", "Téléphone": "Phone", "pièce du jour": "coin of the day", "en plus": "extra", "rattrapage": "catch-up", "Sans nom": "No name", "Ouverte le": "Opened on", "Total depuis le début": "Total since the start", "pièce(s)": "coin(s)", "Ouvrir sa tirelire comme le donateur": "Open the box as the donor sees it", "Tirelire": "Box", "Pièces": "Coins", "Total du jour": "Day total", "retirée le": "removed on", "Aucune pièce pour l'instant.": "No coins yet.",
      "Les tirelires personnelles des donateurs, enregistrées dans la base de données : chaque pièce, chaque jour. Cliquez sur une tirelire pour voir tout son historique. La page se met à jour toute seule.": "Donors' personal boxes, stored in the database: every coin, every day. Click a box to see its full history. This page updates by itself.",
      "Aucune tirelire pour l'instant.": "No boxes yet.",
      "Donateur": "Donor",
      "Pièce": "Coin",
      "Déposé": "Dropped",
      "Objectif": "Goal",
      "Jours": "Days",
      "État": "Status",
      "Dernière pièce": "Last coin",
      "en cours": "in progress",
      "réglée (carte)": "paid (card)",
      "déclarée réglée": "declared paid",
      "le": "on",
      "Rappel e-mail": "Email reminder",
      "Les paiements par carte, Apple Pay et Google Pay confirmés par Stripe.": "Card, Apple Pay and Google Pay payments confirmed by Stripe.",
      "Aucun don en ligne pour l'instant.": "No online gifts yet.",
      "Exporter (tableur)": "Export (spreadsheet)",
      "Reçu demandé": "Receipt requested",
      "Total": "Total",
      "Date": "Date",
      "Montant": "Amount",
      "Projet": "Project",
      "Donateur": "Donor",
      "Clé publique invalide (elle commence par pk_live_ ou pk_test_)": "Invalid publishable key (it starts with pk_live_ or pk_test_)"
    },
    he: {
      "Espace administrateur": "אזור ניהול", "Mot de passe": "סיסמה", "Confirmer le mot de passe": "אימות סיסמה", "Se connecter": "כניסה",
      "Créer le mot de passe": "יצירת סיסמה", "← Retour au site": "חזרה לאתר →",
      "Première connexion : choisissez le mot de passe administrateur (8 caractères minimum).": "כניסה ראשונה: בחרו סיסמת מנהל (8 תווים לפחות).",
      "Les deux mots de passe sont différents.": "הסיסמאות אינן תואמות.",
      "Votre session a expiré. Reconnectez-vous, vos modifications seront gardées.": "פג תוקף ההתחברות. היכנסו שוב, השינויים נשמרים.",
      "Administration": "ניהול", "Voir le site ↗": "צפייה באתר ↖", "Se déconnecter": "יציאה", "Aperçu": "תצוגה", "Enregistrer": "שמירה",
      "Enregistrement…": "שומר…", "Tout est enregistré": "הכול נשמר", "Modifications non enregistrées": "יש שינויים שלא נשמרו", "Échec de l'enregistrement": "השמירה נכשלה",
      "Enregistré ✓ Le site est à jour": "נשמר ✓ האתר מעודכן", "Langue de l'interface": "שפת הממשק", "Contenu en": "תוכן ב־",
      "textes à traduire": "טקסטים לתרגום", "Tout est traduit": "הכול מתורגם",
      "Connecté au serveur : les modifications enregistrées sont visibles par tous les visiteurs.": "מחובר לשרת: שינויים שנשמרו גלויים לכל המבקרים.",
      "Mode démonstration : les modifications sont gardées dans ce navigateur. Mettez le site sur un hébergement PHP pour les publier.": "מצב הדגמה: השינויים נשמרים בדפדפן זה בלבד. העלו את האתר לאחסון PHP כדי לפרסם אותם.",
      "Général": "כללי", "Tirelire & dons": "קופה ותרומות", "Catalogue": "גלריה", "Informations": "מידע", "RIB": "פרטי בנק", "Contact": "צור קשר", "Sécurité & sauvegarde": "אבטחה וגיבוי",
      "Identité": "זהות", "Le nom et les textes qui accueillent les visiteurs.": "השם והטקסטים שמקבלים את פני המבקרים.",
      "Nom du site": "שם האתר", "Surtitre": "כותרת עליונה", "Petit texte au-dessus du nom (par exemple « בית הכנסת »).": "טקסט קטן מעל השם (למשל „בית הכנסת”).",
      "Slogan": "סיסמה", "Présentation courte": "תיאור קצר", "Langue affichée par défaut": "שפת ברירת מחדל",
      "Utilisée quand la langue du visiteur n'est ni le français, ni l'anglais, ni l'hébreu.": "משמשת כאשר שפת המבקר אינה צרפתית, אנגלית או עברית.",
      "Images": "תמונות", "Le logo apparaît en haut de la tirelire ; l'image de fond en haut de la partie informations.": "הלוגו מופיע מעל הקופה; תמונת הרקע בראש צד המידע.",
      "Logo": "לוגו", "Image de fond": "תמונת רקע", "Aucune": "אין", "Choisir une image": "בחירת תמונה", "Retirer": "הסרה",
      "Carré, au moins 200 × 200 px. Sans logo, l'étoile dorée est affichée.": "ריבועי, לפחות 200 × 200 פיקסלים. ללא לוגו מוצג מגן הדוד המוזהב.",
      "Paysage, 1920 × 1080 px conseillé. Sans image, un fond bleu nuit est affiché.": "לרוחב, מומלץ 1920 × 1080 פיקסלים. ללא תמונה מוצג רקע כחול לילה.",
      "Couleur d'accent": "צבע הדגשה", "La couleur des détails dorés du site.": "צבע הפרטים המוזהבים באתר.", "Couleur personnalisée": "צבע מותאם",
      "Montants des pièces": "סכומי המטבעות", "Chaque montant devient une pièce à toucher. Les centimes sont en cuivre, 1 € et 2 € en bimétal, les autres en or.": "כל סכום הופך למטבע. סנטים בנחושת, 1 € ו־2 € דו־מתכתיים, והשאר בזהב.",
      "Ex. 0,20 ou 36": "למשל 0.20 או 36", "Ajouter": "הוספה", "Proposer « Autre montant »": "הצעת „סכום אחר”", "Montant invalide": "סכום לא תקין",
      "Motifs de don": "מטרות התרומה", "Le donateur choisit un motif ; il est repris dans la référence du virement.": "התורם בוחר מטרה; היא מתווספת לאסמכתת ההעברה.",
      "+ Ajouter un motif": "+ הוספת מטרה", "Textes": "טקסטים", "Titre": "כותרת", "Texte du bouton": "טקסט הכפתור", "Sous-titre": "כותרת משנה", "Message de remerciement": "הודעת תודה",
      "Paiement par carte": "תשלום בכרטיס", "Collez le lien de votre page de paiement (Stripe, HelloAsso, PayPal, SumUp, Lydia…). Sans lien, seul le virement est proposé.": "הדביקו את הקישור לדף התשלום שלכם (Stripe,‏ HelloAsso,‏ PayPal…). ללא קישור מוצעת העברה בנקאית בלבד.",
      "Lien de paiement": "קישור לתשלום", "Si votre service accepte le montant dans le lien, écrivez {montant} (ex. 12.50) ou {montant_centimes} (ex. 1250) : il sera remplacé automatiquement. {motif}, {dedicace} et {langue} fonctionnent aussi.": "אם השירות מקבל סכום בקישור, כתבו {montant} (למשל 12.50) או {montant_centimes} (למשל 1250): הוא יוחלף אוטומטית. גם {motif},‏ {dedicace} ו־{langue} נתמכים.",
      "Déduction fiscale": "זיכוי מס", "Affiche le coût réel du don après réduction d'impôt.": "מציג את העלות בפועל לאחר זיכוי המס.", "Afficher le coût après déduction": "הצגת העלות לאחר הזיכוי", "Taux de réduction (%)": "שיעור הזיכוי (%)",
      "Ajouter des photos et des vidéos": "הוספת תמונות וסרטונים", "Glissez vos fichiers ici, ou touchez pour les choisir. Plusieurs fichiers à la fois, c'est possible.": "גררו לכאן קבצים, או לחצו כדי לבחור. אפשר כמה קבצים בבת אחת.",
      "Déposer photos et vidéos": "שחררו תמונות וסרטונים", "Ou collez un lien YouTube / Vimeo": "או הדביקו קישור YouTube / Vimeo", "Ajouter la vidéo": "הוספת סרטון",
      "Médias": "מדיה", "Modifiez le titre, le texte et la catégorie. Les flèches changent l'ordre d'affichage.": "ערכו כותרת, טקסט וקטגוריה. החצים משנים את סדר התצוגה.",
      "Aucun média pour l'instant.": "אין מדיה עדיין.", "Exemple": "דוגמה", "Photo": "תמונה", "Vidéo": "סרטון", "Vidéo en ligne": "סרטון מקוון",
      "Emplacement vide — remplacez avec ⇄": "מקום ריק — החליפו עם ⇄", "Remplacer le fichier": "החלפת קובץ", "Avant": "קודם", "Après": "אחר כך", "Supprimer": "מחיקה",
      "Texte (facultatif)": "טקסט (לא חובה)", "Sans catégorie": "ללא קטגוריה", "Catégories": "קטגוריות", "Les filtres affichés au-dessus du catalogue.": "המסננים המוצגים מעל הגלריה.",
      "+ Ajouter une catégorie": "+ הוספת קטגוריה", "Titre de la rubrique": "כותרת המדור", "Nouvelle vidéo": "סרטון חדש",
      "Lien YouTube ou Vimeo non reconnu": "קישור YouTube או Vimeo לא זוהה", "Vidéo ajoutée — pensez à lui donner un titre": "הסרטון נוסף — אל תשכחו לתת לו כותרת",
      "Envoi de l'image…": "מעלה תמונה…", "Image mise à jour ✓": "התמונה עודכנה ✓", "Envoi du fichier…": "מעלה קובץ…", "Fichier remplacé ✓": "הקובץ הוחלף ✓",
      "Fichier ajouté ✓": "הקובץ נוסף ✓", "fichiers ajoutés ✓": "קבצים נוספו ✓", "format non accepté": "פורמט לא נתמך", "Média supprimé": "המדיה נמחקה",
      "Supprimer ce média du catalogue ?": "למחוק את המדיה מהגלריה?",
      "Annonce": "הודעה", "Le bandeau sous l'image principale. Laissez vide pour le masquer.": "הפס שמתחת לתמונה הראשית. השאירו ריק כדי להסתיר.", "Texte de l'annonce": "טקסט ההודעה",
      "Présentation": "הצגה", "Séparez les paragraphes par une ligne vide.": "הפרידו פסקאות בשורה ריקה.", "Texte": "טקסט",
      "Horaires": "זמנים", "Offices, cours, permanences…": "תפילות, שיעורים, שעות קבלה…", "Libellé": "תיאור", "Horaire": "שעה", "+ Ajouter une ligne": "+ הוספת שורה", "Monter": "למעלה", "Descendre": "למטה",
      "Coordonnées bancaires": "פרטי חשבון הבנק", "Affichées dans la rubrique « Coordonnées bancaires » et dans la fenêtre de virement.": "מוצגים במדור „פרטי בנק” ובחלון ההעברה.",
      "Titulaire du compte": "שם בעל החשבון", "BIC / SWIFT": "BIC / SWIFT", "Banque": "בנק", "Référence à indiquer": "אסמכתא לציון",
      "Le motif et la dédicace choisis par le donateur s'y ajoutent.": "המטרה וההקדשה שבחר התורם מתווספות אליה.", "✓ IBAN valide": "✓ IBAN תקין", "⚠ IBAN incorrect : vérifiez les chiffres": "⚠ IBAN שגוי: בדקו את הספרות",
      "Les informations vides ne sont pas affichées.": "שדות ריקים אינם מוצגים.", "Adresse": "כתובת", "Téléphone": "טלפון", "E-mail": "דוא״ל",
      "Lien de carte (facultatif)": "קישור למפה (לא חובה)", "Sans lien, l'adresse ouvre Google Maps.": "ללא קישור, הכתובת נפתחת ב־Google Maps.",
      "Au moins 8 caractères.": "8 תווים לפחות.", "Mot de passe actuel": "סיסמה נוכחית", "Nouveau mot de passe": "סיסמה חדשה", "Changer le mot de passe": "שינוי סיסמה", "Mot de passe changé ✓": "הסיסמה שונתה ✓",
      "Sauvegarde": "גיבוי", "Téléchargez une copie du contenu (textes, montants, RIB, liste des médias) pour la garder ou la remettre plus tard.": "הורידו עותק של התוכן (טקסטים, סכומים, פרטי בנק, רשימת מדיה) לשמירה או לשחזור מאוחר יותר.",
      " En mode démonstration, les fichiers envoyés restent dans ce navigateur et ne sont pas inclus.": " במצב הדגמה הקבצים שהועלו נשארים בדפדפן ואינם נכללים.",
      "Télécharger la sauvegarde": "הורדת גיבוי", "Restaurer une sauvegarde": "שחזור גיבוי", "Ce fichier n'est pas une sauvegarde Lagriba": "הקובץ אינו גיבוי של Lagriba",
      "Sauvegarde chargée — cliquez sur Enregistrer pour la publier": "הגיבוי נטען — לחצו על שמירה כדי לפרסם", "Fichier illisible": "קובץ לא קריא",
      "Revenir au départ": "חזרה להתחלה", "Efface toutes les modifications et remet le contenu d'origine. Les fichiers déjà envoyés ne sont pas supprimés.": "מוחק את כל השינויים ומחזיר את התוכן המקורי. קבצים שהועלו אינם נמחקים.",
      "Tout remettre à zéro": "איפוס הכול", "Remettre tout le contenu d'origine ? Cette action efface vos modifications.": "להחזיר את כל התוכן המקורי? פעולה זו מוחקת את השינויים.",
      "Des modifications ne sont pas enregistrées. Se déconnecter quand même ?": "יש שינויים שלא נשמרו. לצאת בכל זאת?",
      "Impossible de charger l'administration : ": "לא ניתן לטעון את הניהול: ", "Menu": "תפריט", "Nouvelle catégorie": "קטגוריה חדשה",
      "Nos actions": "הפעילות שלנו",
      "Bénédictions": "ברכות",
      "Paiement & dons": "תשלום ותרומות",
      "Projets": "פרויקטים",
      "Chaque projet devient une carte avec un bouton « Je soutiens » : le don est alors fléché vers ce projet.": "כל פרויקט הופך לכרטיס עם כפתור „אני תומך”: התרומה מיועדת אז לפרויקט זה.",
      "+ Ajouter un projet": "+ הוספת פרויקט",
      "Photo du projet": "תמונת הפרויקט",
      "Objectif (€)": "יעד (€)",
      "Déjà collecté (€)": "נאסף עד כה (€)",
      "0 = pas de barre de progression. Les dons par carte s'ajoutent automatiquement.": "0 = ללא פס התקדמות. תרומות בכרטיס מתווספות אוטומטית.",
      "Supprimer ce projet ?": "למחוק את הפרויקט?",
      "Demandes reçues": "בקשות שהתקבלו",
      "Les demandes envoyées par les visiteurs. Cochez « traitée » une fois la bénédiction transmise.": "בקשות שנשלחו על ידי מבקרים. סמנו „טופל” לאחר שהברכה הועברה.",
      "Aucune demande pour l'instant.": "אין בקשות עדיין.",
      "Chargement…": "טוען…",
      "traitée": "טופל",
      "À rappeler": "לחזור אליו",
      "Supprimer cette demande ?": "למחוק את הבקשה?",
      "Fils / fille de": "בן / בת",
      "Formulaire": "טופס",
      "Afficher le formulaire de bénédiction": "הצגת טופס הברכה",
      "Photo d'illustration": "תמונה",
      "Types de demande": "סוגי בקשה",
      "+ Ajouter un type": "+ הוספת סוג",
      "Notification par e-mail": "התראה בדוא״ל",
      "Recevez un e-mail à chaque nouvelle demande et à chaque don en ligne. Cette adresse n'est jamais affichée sur le site.": "קבלו דוא״ל על כל בקשה חדשה ועל כל תרומה מקוונת. הכתובת לעולם אינה מוצגת באתר.",
      "E-mail de notification": "דוא״ל להתראות",
      "Enregistrer l'adresse": "שמירת הכתובת",
      "Adresse enregistrée ✓": "הכתובת נשמרה ✓",
      "Disponible une fois le site installé sur l'hébergement PHP.": "זמין לאחר התקנת האתר באחסון PHP.",
      "Paiement direct sur le site": "תשלום ישיר באתר",
      "Carte bancaire, Apple Pay et Google Pay sans quitter le site, grâce à Stripe. Créez un compte gratuit sur stripe.com (au nom de l'association), puis collez vos deux clés ci-dessous.": "כרטיס אשראי, Apple Pay ו־Google Pay בלי לצאת מהאתר, באמצעות Stripe. פתחו חשבון חינמי ב־stripe.com (על שם העמותה) והדביקו את שני המפתחות למטה.",
      "Activer le paiement direct": "הפעלת תשלום ישיר",
      "Clé publique (pk_live_…)": "מפתח ציבורי (pk_live_…)",
      "Clé secrète (sk_live_…)": "מפתח סודי (sk_live_…)",
      "La clé secrète reste sur le serveur, elle n'est jamais publiée.": "המפתח הסודי נשאר בשרת ולעולם אינו מתפרסם.",
      "Enregistrer la clé secrète": "שמירת המפתח הסודי",
      "Clé secrète enregistrée ✓": "המפתח הסודי נשמר ✓",
      "Clé secrète configurée": "מפתח סודי מוגדר",
      "mode test": "מצב בדיקה",
      "mode réel": "מצב אמיתי",
      "Aucune clé secrète": "אין מפתח סודי",
      "Apple Pay : dans Stripe, ouvrez Paramètres → Moyens de paiement → Domaines, et ajoutez l'adresse de votre site. Google Pay fonctionne tout seul.": "Apple Pay: ב־Stripe פתחו הגדרות ← אמצעי תשלום ← דומיינים, והוסיפו את כתובת האתר. Google Pay עובד מעצמו.",
      "Montant minimum par carte (€)": "סכום מינימלי בכרטיס (€)",
      "Proposer un reçu fiscal (Cerfa)": "הצעת קבלה לצורכי מס (Cerfa)",
      "Le donateur peut demander un reçu : nom, e-mail et adresse sont enregistrés avec le don.": "התורם יכול לבקש קבלה: שם, דוא״ל וכתובת נשמרים עם התרומה.",
      "Allodons": "Allodons",
      "Votre page Allodons, avec reçu Cerfa automatique. Laissez vide pour masquer ce choix.": "דף ה־Allodons שלכם, עם קבלה אוטומטית. השאירו ריק כדי להסתיר.",
      "Lien Allodons": "קישור Allodons",
      "Autre lien de paiement": "קישור תשלום אחר",
      "Virement": "העברה",
      "Afficher le QR code de virement instantané": "הצגת קוד QR להעברה מיידית",
      "Le donateur scanne le code avec sa banque : IBAN, montant et référence sont pré-remplis.": "התורם סורק את הקוד באפליקציית הבנק: IBAN, סכום ואסמכתא ממולאים מראש.",
      "Dons reçus en ligne": "תרומות מקוונות שהתקבלו",
      "Tirelires de chaque jour": "קופות יומיות",
      "Supprimer cette tirelire": "מחיקת הקופה", "Supprimer définitivement cette tirelire et tout son historique ?": "למחוק לצמיתות את הקופה ואת כל ההיסטוריה שלה?",
      "En direct": "בזמן אמת", "Base de données": "מסד נתונים", "tirelire(s)": "קופות", "en cours :": "בתהליך:", "actualisé à": "עודכן ב־", "Dernières pièces déposées": "המטבעות האחרונים", "Quand": "מתי", "Jour": "יום", "Montant": "סכום", "retirée": "הוצא", "Toutes les tirelires": "כל הקופות", "Chercher : nom, téléphone, numéro…": "חיפוש: שם, טלפון, מספר…", "Téléphone": "טלפון", "pièce du jour": "מטבע יומי", "en plus": "נוסף", "rattrapage": "השלמה", "Sans nom": "ללא שם", "Ouverte le": "נפתחה ב־", "Total depuis le début": "סך הכול מההתחלה", "pièce(s)": "מטבעות", "Ouvrir sa tirelire comme le donateur": "פתיחת הקופה כפי שהתורם רואה", "Tirelire": "קופה", "Pièces": "מטבעות", "Total du jour": "סך היום", "retirée le": "הוצא ב־", "Aucune pièce pour l'instant.": "עדיין אין מטבעות.",
      "Les tirelires personnelles des donateurs, enregistrées dans la base de données : chaque pièce, chaque jour. Cliquez sur une tirelire pour voir tout son historique. La page se met à jour toute seule.": "הקופות האישיות של התורמים, שמורות במסד הנתונים: כל מטבע, כל יום. לחצו על קופה לכל ההיסטוריה שלה. הדף מתעדכן לבד.",
      "Aucune tirelire pour l'instant.": "עדיין אין קופות.",
      "Donateur": "תורם",
      "Pièce": "מטבע",
      "Déposé": "הוכנס",
      "Objectif": "יעד",
      "Jours": "ימים",
      "État": "מצב",
      "Dernière pièce": "מטבע אחרון",
      "en cours": "פעילה",
      "réglée (carte)": "שולמה (כרטיס)",
      "déclarée réglée": "דווחה כשולמה",
      "le": "ב־",
      "Rappel e-mail": "תזכורת במייל",
      "Les paiements par carte, Apple Pay et Google Pay confirmés par Stripe.": "תשלומים בכרטיס, Apple Pay ו־Google Pay שאושרו על ידי Stripe.",
      "Aucun don en ligne pour l'instant.": "אין תרומות מקוונות עדיין.",
      "Exporter (tableur)": "ייצוא (גיליון)",
      "Reçu demandé": "התבקשה קבלה",
      "Total": "סה״כ",
      "Date": "תאריך",
      "Montant": "סכום",
      "Projet": "פרויקט",
      "Donateur": "תורם",
      "Clé publique invalide (elle commence par pk_live_ ou pk_test_)": "מפתח ציבורי לא תקין (מתחיל ב־pk_live_ או pk_test_)"
    }
  };
  function T(s) { return ui === "fr" ? s : ((DICT[ui] && DICT[ui][s]) || s); }

  var ICO = {
    general: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l9 16H3z"/><path d="M12 21L3 5h18z"/></svg>',
    tirelire: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="9" width="16" height="12" rx="2"/><path d="M6 9l2-4h8l2 4M9 6h6"/><circle cx="12" cy="15" r="2"/></svg>',
    catalogue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>',
    infos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    rib: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/></svg>',
    contact: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    projets: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>',
    beracha: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v3M5.6 5.6l2.1 2.1M3 12h3M18.4 5.6l-2.1 2.1M21 12h-3"/><path d="M7 21a5 5 0 0 1 10 0"/><circle cx="12" cy="13" r="3"/></svg>',
    paiement: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
    reglages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    up: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>',
    prev: '<svg class="flip" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"/></svg>',
    next: '<svg class="flip" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>',
    del: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    x: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
    swap: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h13l-3-3M20 17H7l3 3"/></svg>'
  };
  var SECTIONS = [["general", "Général"], ["tirelire", "Tirelire & dons"], ["projets", "Nos actions"], ["beracha", "Bénédictions"], ["paiement", "Paiement & dons"], ["catalogue", "Catalogue"], ["infos", "Informations"], ["rib", "RIB"], ["contact", "Contact"], ["reglages", "Sécurité & sauvegarde"]];

  /* ---------- chemins dans les données ---------- */
  function getP(path) { return path.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, site); }
  function setP(path, v) {
    var ks = path.split("."), o = site;
    for (var i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null) o[ks[i]] = {};
      else if (typeof o[ks[i]] !== "object") o[ks[i]] = { fr: o[ks[i]] }; // ancien texte simple -> texte traduit
      o = o[ks[i]];
    }
    o[ks[ks.length - 1]] = v;
  }
  function trv(v, l) { return v && typeof v === "object" ? (v[l || clang] || "") : (l && l !== "fr" ? "" : (v || "")); }
  function fallback(v) { if (!v || typeof v !== "object") return v || ""; for (var i = 0; i < LANGS.length; i++) if (LANGS[i] !== clang && v[LANGS[i]]) return v[LANGS[i]]; return ""; }
  function isTr(o) { return o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length && Object.keys(o).every(function (k) { return LANGS.indexOf(k) >= 0; }); }
  function missing(l) {
    var n = 0;
    (function walk(o) {
      if (isTr(o)) { if (LANGS.some(function (k) { return o[k]; }) && !o[l]) n++; return; }
      if (o && typeof o === "object") Object.keys(o).forEach(function (k) { walk(o[k]); });
    })(site);
    return n;
  }

  /* ---------- gabarits ---------- */
  var langBadge = function () { return ' <em class="lb">' + LSHORT[clang] + "</em>"; };
  function input(path, o) {
    o = o || {};
    var real = o.tr ? path + "." + clang : path, v = getP(real); v = v == null ? "" : v;
    var ph = o.tr ? fallback(getP(path)) : (o.ph || "");
    var attrs = ' data-p="' + real + '"' + (o.num ? ' data-num="1"' : "") + (ph ? ' placeholder="' + esc(ph) + '"' : "") +
      (o.tr ? ' dir="' + (clang === "he" ? "rtl" : "ltr") + '" lang="' + clang + '"' : (o.ltr ? ' dir="ltr"' : ""));
    var cls = "in" + (o.cls ? " " + o.cls : "");
    return o.area ? '<textarea class="' + cls + '" rows="' + (o.rows || 4) + '"' + attrs + ">" + esc(v) + "</textarea>"
      : '<input class="' + cls + '" type="' + (o.type || "text") + '" value="' + esc(v) + '"' + attrs + (o.min != null ? ' min="' + o.min + '"' : "") + (o.max != null ? ' max="' + o.max + '"' : "") + ">";
  }
  function field(path, label, o) {
    o = o || {};
    return '<label class="f"' + (o.wide ? ' style="grid-column:1/-1"' : "") + "><span>" + esc(T(label)) + (o.tr ? langBadge() : "") + "</span>" + input(path, o) + (o.help ? "<small>" + o.help + "</small>" : "") + "</label>";
  }
  function toggle(path, label) {
    return '<label class="switch"><input type="checkbox" data-p="' + path + '" data-bool="1"' + (getP(path) ? " checked" : "") + "><i></i><span>" + esc(T(label)) + "</span></label>";
  }
  function panel(title, desc, body) { return '<section class="panel"><h2>' + esc(T(title)) + "</h2>" + (desc ? '<p class="desc">' + esc(T(desc)) + "</p>" : "") + body + "</section>"; }
  function tools(kind, i, n, extra) {
    return '<span class="tools">' + (extra || "") +
      '<button class="icon-btn" type="button" data-act="move" data-kind="' + kind + '" data-i="' + i + '" data-d="-1"' + (i === 0 ? " disabled" : "") + ' aria-label="' + T("Monter") + '">' + ICO.up + "</button>" +
      '<button class="icon-btn" type="button" data-act="move" data-kind="' + kind + '" data-i="' + i + '" data-d="1"' + (i === n - 1 ? " disabled" : "") + ' aria-label="' + T("Descendre") + '">' + ICO.down + "</button>" +
      '<button class="icon-btn danger" type="button" data-act="del" data-kind="' + kind + '" data-i="' + i + '" aria-label="' + T("Supprimer") + '">' + ICO.del + "</button></span>";
  }
  function imagePick(path, label, round, help) {
    return '<div class="f"><span>' + esc(T(label)) + '</span><div class="img-pick"><div class="img-prev' + (round ? " round" : "") + '" data-prev="' + path + '">' + T("Aucune") + '</div><div class="btns">' +
      '<label class="btn sm file-btn">' + T("Choisir une image") + '<input type="file" accept="image/*" data-img="' + path + '"></label>' +
      (getP(path) ? '<button class="btn sm danger" type="button" data-act="img-clear" data-path="' + path + '">' + T("Retirer") + "</button>" : "") +
      "</div></div>" + (help ? "<small>" + esc(T(help)) + "</small>" : "") + "</div>";
  }
  var LISTS = { motifs: "tirelire.motifs", categories: "catalogue.categories", horaires: "infos.horaires", medias: "catalogue.medias", projets: "projets.liste", btypes: "beracha.types" };

  /* ---------- pages ---------- */
  var PAGES = {
    general: function () {
      var presets = ["#c9a24b", "#b8860b", "#d4af37", "#a8a9ad", "#8c5a3c", "#3e7cb1"];
      return panel("Identité", "Le nom et les textes qui accueillent les visiteurs.",
        '<div class="grid2">' + field("general.nom", "Nom du site", { tr: true }) +
        field("general.surtitre", "Surtitre", { tr: true, help: esc(T("Petit texte au-dessus du nom (par exemple « בית הכנסת »).")) }) +
        field("general.slogan", "Slogan", { tr: true, wide: true }) + field("general.description", "Présentation courte", { tr: true, area: true, rows: 3, wide: true }) +
        '<label class="f"><span>' + T("Langue affichée par défaut") + '</span><select class="in" data-p="general.langueParDefaut">' + LANGS.map(function (l) {
          return '<option value="' + l + '"' + (site.general.langueParDefaut === l ? " selected" : "") + ">" + LNAME[l] + "</option>";
        }).join("") + "</select><small>" + esc(T("Utilisée quand la langue du visiteur n'est ni le français, ni l'anglais, ni l'hébreu.")) + "</small></label></div>") +
        panel("Images", "Le logo apparaît en haut de la tirelire ; l'image de fond en haut de la partie informations.",
          '<div class="grid2">' + imagePick("general.logo", "Logo", true, "Carré, au moins 200 × 200 px. Sans logo, l'étoile dorée est affichée.") +
          imagePick("general.fond", "Image de fond", false, "Paysage, 1920 × 1080 px conseillé. Sans image, un fond bleu nuit est affiché.") + "</div>") +
        panel("Couleur d'accent", "La couleur des détails dorés du site.",
          '<div class="swatches">' + presets.map(function (c) {
            return '<button type="button" class="sw' + (String(site.general.accent).toLowerCase() === c ? " on" : "") + '" style="background:' + c + '" data-act="accent" data-c="' + c + '" aria-label="' + c + '"></button>';
          }).join("") + '<input class="in" type="color" data-p="general.accent" value="' + esc(site.general.accent || "#c9a24b") + '" aria-label="' + T("Couleur personnalisée") + '"></div>');
    },

    tirelire: function () {
      var m = site.tirelire.motifs || [];
      return panel("Montants des pièces", "Chaque montant devient une pièce à toucher. Les centimes sont en cuivre, 1 € et 2 € en bimétal, les autres en or.",
        '<div class="tags" dir="ltr">' + (site.tirelire.montants || []).map(function (v, i) {
          return '<span class="tag coin-tag">' + esc(U.euro(v, ui)) + '<button type="button" data-act="amount-del" data-i="' + i + '" aria-label="' + T("Supprimer") + '">' + ICO.x + "</button></span>";
        }).join("") + "</div>" +
        '<form class="add-row" id="amountForm"><input class="in" inputmode="decimal" placeholder="' + esc(T("Ex. 0,20 ou 36")) + '"><button class="btn" type="submit">' + T("Ajouter") + "</button></form>" +
        '<div style="margin-top:14px">' + toggle("tirelire.autreMontant", "Proposer « Autre montant »") + "</div>") +
        panel("Motifs de don", "Le donateur choisit un motif ; il est repris dans la référence du virement.",
          '<div class="rows">' + m.map(function (x, i) {
            return '<div class="row one">' + input("tirelire.motifs." + i, { tr: true }) + tools("motifs", i, m.length) + "</div>";
          }).join("") + '</div><button class="btn" type="button" data-act="add" data-kind="motifs" style="margin-top:12px">' + T("+ Ajouter un motif") + "</button>") +
        panel("Textes", "",
          '<div class="grid2">' + field("tirelire.titre", "Titre", { tr: true }) + field("tirelire.texteBouton", "Texte du bouton", { tr: true }) +
          field("tirelire.sousTitre", "Sous-titre", { tr: true, wide: true }) + field("tirelire.merci", "Message de remerciement", { tr: true, area: true, rows: 2, wide: true }) + "</div>") +
        panel("Déduction fiscale", "Affiche le coût réel du don après réduction d'impôt.",
          '<div class="grid2" style="align-items:end">' + toggle("tirelire.deductionFiscale", "Afficher le coût après déduction") +
          field("tirelire.tauxDeduction", "Taux de réduction (%)", { type: "number", num: true, min: 0, max: 100 }) + "</div>");
    },

    projets: function () {
      var l = (site.projets && site.projets.liste) || [];
      return panel("Titre de la rubrique", "", '<div class="grid2">' + field("projets.titre", "Titre", { tr: true }) + field("projets.sousTitre", "Sous-titre", { tr: true }) + "</div>") +
        '<section class="panel"><h2>' + T("Projets") + " (" + l.length + ')</h2><p class="desc">' + esc(T("Chaque projet devient une carte avec un bouton « Je soutiens » : le don est alors fléché vers ce projet.")) + "</p>" +
        '<div class="proj-grid">' + l.map(function (x, i) {
          var p = "projets.liste." + i;
          return '<div class="proj-card"><div class="proj-head">' + imagePick(p + ".photo", "Photo du projet") + tools("projets", i, l.length) + "</div>" +
            field(p + ".titre", "Titre", { tr: true }) + field(p + ".texte", "Texte", { tr: true, area: true, rows: 3 }) +
            '<div class="grid2">' + field(p + ".objectif", "Objectif (€)", { type: "number", num: true, min: 0 }) + field(p + ".collecte", "Déjà collecté (€)", { type: "number", num: true, min: 0 }) + "</div>" +
            '<p class="help">' + esc(T("0 = pas de barre de progression. Les dons par carte s'ajoutent automatiquement.")) + "</p></div>";
        }).join("") + '</div><button class="btn" type="button" data-act="add" data-kind="projets" style="margin-top:14px">' + T("+ Ajouter un projet") + "</button></section>";
    },

    beracha: function () {
      var types = (site.beracha && site.beracha.types) || [];
      return '<section class="panel"><h2>' + T("Demandes reçues") + '</h2><p class="desc">' + esc(T("Les demandes envoyées par les visiteurs. Cochez « traitée » une fois la bénédiction transmise.")) + '</p><div id="demandesBox" class="desc">' + T("Chargement…") + "</div></section>" +
        panel("Formulaire", "", '<div style="margin-bottom:14px">' + toggle("beracha.actif", "Afficher le formulaire de bénédiction") + "</div>" +
          '<div class="grid2">' + field("beracha.titre", "Titre", { tr: true, wide: true }) + field("beracha.texte", "Texte", { tr: true, area: true, rows: 3, wide: true }) +
          field("beracha.merci", "Message de remerciement", { tr: true, area: true, rows: 2, wide: true }) + imagePick("beracha.photo", "Photo d'illustration") + "</div>") +
        panel("Types de demande", "", '<div class="rows">' + types.map(function (x, i) {
          return '<div class="row one">' + input("beracha.types." + i, { tr: true }) + tools("btypes", i, types.length) + "</div>";
        }).join("") + '</div><button class="btn" type="button" data-act="add" data-kind="btypes" style="margin-top:12px">' + T("+ Ajouter un type") + "</button>") +
        privatePanel("notif");
    },

    paiement: function () {
      var srv = S.mode() === "serveur";
      return panel("Paiement direct sur le site", "Carte bancaire, Apple Pay et Google Pay sans quitter le site, grâce à Stripe. Créez un compte gratuit sur stripe.com (au nom de l'association), puis collez vos deux clés ci-dessous.",
        '<div style="margin-bottom:14px">' + toggle("paiement.stripeActif", "Activer le paiement direct") + "</div>" +
        '<div class="grid2">' + field("paiement.clePublique", "Clé publique (pk_live_…)", { cls: "mono", ltr: true, ph: "pk_live_…", wide: true, help: '<span class="check" id="pkCheck"></span>' }) + "</div>" +
        privatePanel("stripe") +
        '<p class="help">' + esc(T("Apple Pay : dans Stripe, ouvrez Paramètres → Moyens de paiement → Domaines, et ajoutez l'adresse de votre site. Google Pay fonctionne tout seul.")) + "</p>" +
        '<div class="grid2" style="align-items:end;margin-top:14px">' + field("paiement.minimumCarte", "Montant minimum par carte (€)", { type: "number", num: true, min: 1 }) +
        '<div>' + toggle("paiement.recuFiscal", "Proposer un reçu fiscal (Cerfa)") + '<p class="help">' + esc(T("Le donateur peut demander un reçu : nom, e-mail et adresse sont enregistrés avec le don.")) + "</p></div></div>") +
        panel("Allodons", "Votre page Allodons, avec reçu Cerfa automatique. Laissez vide pour masquer ce choix.",
          field("paiement.allodons", "Lien Allodons", { type: "url", ltr: true, ph: "https://www.allodons.fr/…" }) +
          '<div style="margin-top:14px">' + field("tirelire.lienPaiement", "Autre lien de paiement", { type: "url", ph: "https://…", ltr: true }) + "</div>" +
          '<p class="help">' + esc(T("Si votre service accepte le montant dans le lien, écrivez {montant} (ex. 12.50) ou {montant_centimes} (ex. 1250) : il sera remplacé automatiquement. {motif}, {dedicace} et {langue} fonctionnent aussi.")).replace(/\{(\w+)\}/g, "<code>{$1}</code>") + "</p>") +
        panel("Virement", "Le donateur scanne le code avec sa banque : IBAN, montant et référence sont pré-remplis.", toggle("paiement.virementInstantane", "Afficher le QR code de virement instantané")) +
        '<section class="panel"><h2>' + T("Dons reçus en ligne") + '</h2><p class="desc">' + esc(T("Les paiements par carte, Apple Pay et Google Pay confirmés par Stripe.")) + '</p><div id="donsBox" class="desc">' + (srv ? T("Chargement…") : T("Disponible une fois le site installé sur l'hébergement PHP.")) + "</div></section>" +
        '<section class="panel"><h2>' + T("Tirelires de chaque jour") + '</h2><p class="desc">' + esc(T("Les tirelires personnelles des donateurs, enregistrées dans la base de données : chaque pièce, chaque jour. Cliquez sur une tirelire pour voir tout son historique. La page se met à jour toute seule.")) + '</p><div id="tlBox" class="desc">' + T("Chargement…") + "</div></section>";
    },

    catalogue: function () {
      var c = site.catalogue, medias = c.medias || [], cats = c.categories || [];
      return panel("Ajouter des photos et des vidéos", "Glissez vos fichiers ici, ou touchez pour les choisir. Plusieurs fichiers à la fois, c'est possible.",
        '<label class="drop" id="drop">' + ICO.upload + "<b>" + T("Déposer photos et vidéos") + "</b><small>JPG · PNG · WEBP · GIF · MP4 · WEBM · MOV</small>" +
        '<input type="file" id="fileIn" multiple accept="image/*,video/*"></label><div class="progress" id="progress"></div>' +
        '<form class="add-row" id="linkForm" style="margin-top:14px"><input class="in" type="url" dir="ltr" placeholder="' + esc(T("Ou collez un lien YouTube / Vimeo")) + '"><button class="btn" type="submit">' + T("Ajouter la vidéo") + "</button></form>") +
        '<section class="panel"><h2>' + T("Médias") + " (" + medias.length + ')</h2><p class="desc">' + esc(T("Modifiez le titre, le texte et la catégorie. Les flèches changent l'ordre d'affichage.")) + "</p>" +
        (medias.length ? '<div class="media-grid">' + medias.map(function (m, i) {
          var p = "catalogue.medias." + i, ext = U.youtube(m.src) || U.vimeo(m.src);
          return '<div class="media"><div class="media-thumb" data-thumb="' + esc(m.src) + '" data-type="' + m.type + '"></div><div class="media-body">' +
            '<div class="media-head"><span class="media-badge">' + T(!m.src ? "Exemple" : m.type === "video" ? (ext ? "Vidéo en ligne" : "Vidéo") : "Photo") + "</span><span class=\"tools\">" +
            '<button class="icon-btn" type="button" data-act="move" data-kind="medias" data-i="' + i + '" data-d="-1" aria-label="' + T("Avant") + '"' + (i === 0 ? " disabled" : "") + ">" + ICO.prev + "</button>" +
            '<button class="icon-btn" type="button" data-act="move" data-kind="medias" data-i="' + i + '" data-d="1" aria-label="' + T("Après") + '"' + (i === medias.length - 1 ? " disabled" : "") + ">" + ICO.next + "</button>" +
            (ext ? "" : '<label class="icon-btn file-btn" title="' + T("Remplacer le fichier") + '">' + ICO.swap + '<input type="file" accept="image/*,video/*" data-replace="' + i + '"></label>') +
            '<button class="icon-btn danger" type="button" data-act="del" data-kind="medias" data-i="' + i + '" aria-label="' + T("Supprimer") + '">' + ICO.del + "</button></span></div>" +
            input(p + ".titre", { tr: true }) + input(p + ".texte", { tr: true, area: true, rows: 2 }) +
            '<select class="in" data-p="' + p + '.categorie"><option value="">' + T("Sans catégorie") + "</option>" + cats.map(function (k) {
              return '<option value="' + esc(k.id) + '"' + (k.id === m.categorie ? " selected" : "") + ">" + esc(trv(k.nom) || fallback(k.nom)) + "</option>";
            }).join("") + "</select></div></div>";
        }).join("") + "</div>" : '<p class="desc">' + T("Aucun média pour l'instant.") + "</p>") + "</section>" +
        panel("Catégories", "Les filtres affichés au-dessus du catalogue.",
          '<div class="rows">' + cats.map(function (k, i) {
            return '<div class="row one">' + input("catalogue.categories." + i + ".nom", { tr: true }) + tools("categories", i, cats.length) + "</div>";
          }).join("") + '</div><button class="btn" type="button" data-act="add" data-kind="categories" style="margin-top:12px">' + T("+ Ajouter une catégorie") + "</button>") +
        panel("Titre de la rubrique", "", '<div class="grid2">' + field("catalogue.titre", "Titre", { tr: true }) + field("catalogue.sousTitre", "Sous-titre", { tr: true }) + "</div>");
    },

    infos: function () {
      var h = site.infos.horaires || [];
      return panel("Annonce", "Le bandeau sous l'image principale. Laissez vide pour le masquer.", field("infos.annonce", "Texte de l'annonce", { tr: true })) +
        panel("Présentation", "Séparez les paragraphes par une ligne vide.",
          '<div class="grid2">' + field("infos.aProposTitre", "Titre", { tr: true, wide: true }) + field("infos.aPropos", "Texte", { tr: true, area: true, rows: 8, wide: true }) + "</div>") +
        panel("Horaires", "Offices, cours, permanences…",
          '<div class="rows">' + h.map(function (r, i) {
            return '<div class="row">' + input("infos.horaires." + i + ".label", { tr: true }) + input("infos.horaires." + i + ".valeur", { tr: true }) + tools("horaires", i, h.length) + "</div>";
          }).join("") + '</div><button class="btn" type="button" data-act="add" data-kind="horaires" style="margin-top:12px">' + T("+ Ajouter une ligne") + "</button>");
    },

    rib: function () {
      return '<div class="grid2" style="align-items:start">' +
        panel("Coordonnées bancaires", "Affichées dans la rubrique « Coordonnées bancaires » et dans la fenêtre de virement.",
          '<div class="grid2">' + field("rib.titulaire", "Titulaire du compte", { wide: true }) +
          field("rib.iban", "IBAN", { cls: "mono", wide: true, ltr: true, help: '<span class="check" id="ibanCheck"></span>' }) +
          field("rib.bic", "BIC / SWIFT", { cls: "mono", ltr: true }) + field("rib.banque", "Banque") +
          field("rib.reference", "Référence à indiquer", { wide: true, help: esc(T("Le motif et la dédicace choisis par le donateur s'y ajoutent.")) }) + "</div>") +
        panel("Aperçu", "", '<div class="rib-prev" id="ribPrev"></div>') + "</div>";
    },

    contact: function () {
      return panel("Contact", "Les informations vides ne sont pas affichées.",
        '<div class="grid2">' + field("contact.adresse", "Adresse", { wide: true }) + field("contact.telephone", "Téléphone", { type: "tel", ltr: true }) +
        field("contact.email", "E-mail", { type: "email", ltr: true }) +
        field("contact.carte", "Lien de carte (facultatif)", { type: "url", wide: true, ltr: true, help: esc(T("Sans lien, l'adresse ouvre Google Maps.")) }) + "</div>");
    },

    reglages: function () {
      var srv = S.mode() === "serveur";
      return (srv ? panel("Mot de passe", "Au moins 8 caractères.",
        '<form id="pwForm" class="grid2" style="align-items:end"><label class="f"><span>' + T("Mot de passe actuel") + '</span><input class="in" type="password" id="pwOld" autocomplete="current-password" required></label>' +
        '<label class="f"><span>' + T("Nouveau mot de passe") + '</span><input class="in" type="password" id="pwNew" autocomplete="new-password" minlength="8" required></label>' +
        '<div><button class="btn dark" type="submit">' + T("Changer le mot de passe") + "</button></div></form>") : "") +
        '<section class="panel"><h2>' + T("Sauvegarde") + '</h2><p class="desc">' + esc(T("Téléchargez une copie du contenu (textes, montants, RIB, liste des médias) pour la garder ou la remettre plus tard.") + (srv ? "" : T(" En mode démonstration, les fichiers envoyés restent dans ce navigateur et ne sont pas inclus."))) + "</p>" +
        '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" type="button" data-act="export">' + T("Télécharger la sauvegarde") + "</button>" +
        '<label class="btn file-btn">' + T("Restaurer une sauvegarde") + '<input type="file" accept="application/json,.json" id="importIn"></label></div></section>' +
        panel("Revenir au départ", "Efface toutes les modifications et remet le contenu d'origine. Les fichiers déjà envoyés ne sont pas supprimés.",
          '<button class="btn danger" type="button" data-act="reset">' + T("Tout remettre à zéro") + "</button>");
    }
  };

  /* ---------- réglages privés (stockés sur le serveur, jamais dans le contenu public) ---------- */
  var priv = null;
  function privatePanel(kind) {
    var srv = S.mode() === "serveur";
    if (kind === "notif") {
      return panel("Notification par e-mail", "Recevez un e-mail à chaque nouvelle demande et à chaque don en ligne. Cette adresse n'est jamais affichée sur le site.",
        srv ? '<form class="add-row" id="notifForm"><input class="in" type="email" dir="ltr" id="notifIn" placeholder="' + esc(T("E-mail de notification")) + '" value="' + esc(priv ? priv.notifEmail : "") + '"><button class="btn" type="submit">' + T("Enregistrer l'adresse") + "</button></form>"
          : '<p class="help">' + esc(T("Disponible une fois le site installé sur l'hébergement PHP.")) + "</p>");
    }
    if (!srv) return '<p class="help">' + esc(T("Disponible une fois le site installé sur l'hébergement PHP.")) + "</p>";
    var st = priv && priv.stripe ? T("Clé secrète configurée") + " ••••" + esc(priv.stripeFin) + " · " + T(priv.stripeMode === "live" ? "mode réel" : "mode test") : T("Aucune clé secrète");
    return '<label class="f" style="margin-top:14px"><span>' + T("Clé secrète (sk_live_…)") + '</span><form class="add-row" id="skForm"><input class="in mono" type="password" dir="ltr" id="skIn" autocomplete="off" placeholder="sk_live_…"><button class="btn" type="submit">' + T("Enregistrer la clé secrète") + "</button></form>" +
      '<small><span class="check ' + (priv && priv.stripe ? "ok" : "") + '" id="skState">' + st + "</span> — " + esc(T("La clé secrète reste sur le serveur, elle n'est jamais publiée.")) + "</small></label>";
  }
  function loadPrivate() {
    if (S.mode() !== "serveur" || priv) return;
    S.config.get().then(function (c) { priv = c; if (current === "beracha" || current === "paiement") render(true); }).catch(function () {});
  }
  function fmtDate(iso) { try { return new Date(iso).toLocaleString(U.LOCALE[ui], { dateStyle: "short", timeStyle: "short" }); } catch (e) { return iso; } }
  var demandes = [];
  function loadDemandes() {
    S.bless.list().then(function (l) { demandes = l || []; drawDemandes(); renderNav(); }).catch(function (e) { var b = $("demandesBox"); if (b) b.textContent = e.message; });
  }
  function drawDemandes() {
    var box = $("demandesBox"); if (!box) return;
    if (!demandes.length) { box.textContent = T("Aucune demande pour l'instant."); return; }
    box.className = "dem-list";
    box.innerHTML = demandes.map(function (d) {
      return '<div class="dem' + (d.traite ? " done" : "") + '"><div class="dem-top"><b>' + esc(d.nom) + "</b>" + (d.mere ? " <span>" + T("Fils / fille de") + " " + esc(d.mere) + "</span>" : "") +
        (d.type ? '<em class="tag">' + esc(d.type) + "</em>" : "") + (d.rappel ? '<em class="tag call">☎ ' + T("À rappeler") + "</em>" : "") + '<small>' + esc(fmtDate(d.date)) + "</small></div>" +
        (d.message ? "<p>" + esc(d.message) + "</p>" : "") +
        '<div class="dem-foot">' + (d.telephone ? '<a href="tel:' + esc(d.telephone.replace(/[^\d+]/g, "")) + '" dir="ltr">' + esc(d.telephone) + "</a>" : "") +
        (d.email ? '<a href="mailto:' + esc(d.email) + '" dir="ltr">' + esc(d.email) + "</a>" : "") +
        '<label class="switch sm"><input type="checkbox" data-dem="' + esc(d.id) + '"' + (d.traite ? " checked" : "") + "><i></i><span>" + T("traitée") + "</span></label>" +
        '<button class="icon-btn danger" type="button" data-act="dem-del" data-id="' + esc(d.id) + '" aria-label="' + T("Supprimer") + '">' + ICO.del + "</button></div></div>";
    }).join("");
  }
  var dons = [];
  function loadDons() {
    if (S.mode() !== "serveur") return;
    S.pay.dons().then(function (l) { dons = l || []; drawDons(); }).catch(function (e) { var b = $("donsBox"); if (b) b.textContent = e.message; });
  }
  function drawDons() {
    var box = $("donsBox"); if (!box) return;
    if (!dons.length) { box.textContent = T("Aucun don en ligne pour l'instant."); return; }
    var sum = dons.reduce(function (a, d) { return a + (Number(d.montant) || 0); }, 0);
    box.className = "";
    box.innerHTML = '<div class="dons-head"><b>' + T("Total") + " : " + esc(U.euro(sum, ui)) + " · " + dons.length + '</b><button class="btn sm" type="button" data-act="dons-csv">' + T("Exporter (tableur)") + "</button></div>" +
      '<div class="table-wrap"><table class="dons"><thead><tr><th>' + T("Date") + "</th><th>" + T("Montant") + "</th><th>" + T("Projet") + "</th><th>" + T("Donateur") + "</th><th>" + T("Reçu demandé") + "</th></tr></thead><tbody>" +
      dons.map(function (d) {
        return "<tr><td>" + esc(fmtDate(d.date)) + '</td><td dir="ltr"><b>' + esc(U.euro(d.montant, ui)) + "</b></td><td>" + esc([d.projet, d.motif].filter(Boolean).join(" · ")) + (d.dedicace ? "<br><small>" + esc(d.dedicace) + "</small>" : "") +
          "</td><td>" + esc(d.nom || "") + (d.email ? '<br><small dir="ltr">' + esc(d.email) + "</small>" : "") + (d.adresse ? "<br><small>" + esc(d.adresse) + "</small>" : "") + "</td><td>" + (d.recu ? "✓" : "") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function donsCsv() {
    var cols = ["date", "montant", "moyen", "projet", "motif", "dedicace", "recu", "nom", "email", "adresse", "id"];
    var q = function (v) { v = v == null ? "" : String(v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [cols.join(";")].concat(dons.map(function (d) { return cols.map(function (c) { return q(c === "montant" ? String(d.montant).replace(".", ",") : c === "recu" ? (d.recu ? "oui" : "non") : d[c]); }).join(";"); }));
    var blob = new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "dons-" + new Date().toISOString().slice(0, 10) + ".csv"; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  var tlTimer = null, tlOpen = "", tlQuery = "";
  function loadTl() {
    clearTimeout(tlTimer);
    var box = $("tlBox"); if (!box) return;
    Promise.all([S.tl.list(), S.tl.feed ? S.tl.feed().catch(function () { return []; }) : Promise.resolve([])]).then(function (r) {
      var l = r[0] || [], feed = r[1] || [];
      box = $("tlBox"); if (!box) return;
      box.className = "";
      var sum = function (x) { return x.total != null ? x.total : (x.pieces || []).reduce(function (a, p) { return a + p.m; }, 0); };
      var state = function (x) { return x.etat !== "payee" ? T("en cours") : (x.paiement && x.paiement.verifie ? T("réglée (carte)") : T("déclarée réglée")) + (x.paiement ? " " + T("le") + " " + fmtDate(x.paiement.date) : ""); };
      var all = l.reduce(function (a, x) { return a + sum(x); }, 0);
      var now = new Date().toLocaleTimeString(ui === "he" ? "he-IL" : ui === "en" ? "en-GB" : "fr-FR");
      var h = '<div class="tl-live"><span class="dot"></span><b>' + esc(T("En direct")) + "</b> · " + esc(T("Base de données")) + " <b>" + esc(l.base || "—") + "</b> ✓ · " +
        l.length + " " + esc(T("tirelire(s)")) + " · " + esc(T("en cours :")) + ' <b dir="ltr">' + esc(U.euro(all, ui)) + "</b> · <small>" + esc(T("actualisé à")) + " " + esc(now) + "</small></div>";
      if (feed.length) {
        h += "<h3 class=\"tl-h\">" + esc(T("Dernières pièces déposées")) + '</h3><div class="table-wrap"><table class="dons"><thead><tr><th>' + T("Quand") + "</th><th>N°</th><th>" + T("Donateur") + "</th><th>" + T("Jour") + "</th><th>" + T("Montant") + "</th></tr></thead><tbody>" +
          feed.slice(0, 12).map(function (p) {
            return '<tr class="' + (p.retire ? "out" : "") + '"><td><small>' + esc(fmtDate(p.cree)) + '</small></td><td dir="ltr">' + esc(p.num) + (p.cycle > 1 ? " · " + p.cycle : "") + "</td><td>" + esc(p.nom || "—") + (p.telephone ? ' <small dir="ltr">' + esc(p.telephone) + "</small>" : "") +
              "</td><td>" + esc(p.jour) + '</td><td dir="ltr"><b>' + esc(U.euro(p.montant, ui)) + "</b>" + (p.retire ? " <small>(" + esc(T("retirée")) + ")</small>" : "") + "</td></tr>";
          }).join("") + "</tbody></table></div>";
      }
      if (!l.length) { box.innerHTML = h + '<p class="desc">' + esc(T("Aucune tirelire pour l'instant.")) + "</p>"; schedule(); return; }
      var q = tlQuery.toLowerCase().replace(/\s/g, "");
      var shown = l.filter(function (x) { return !q || ((x.nom || "") + (x.telephone || "").replace(/\s/g, "") + x.id + (x.email || "")).toLowerCase().indexOf(q) >= 0; });
      h += '<h3 class="tl-h">' + esc(T("Toutes les tirelires")) + '</h3><input class="tl-search" id="tlSearch" placeholder="' + esc(T("Chercher : nom, téléphone, numéro…")) + '" value="' + esc(tlQuery) + '">' +
        '<div class="table-wrap"><table class="dons tl-table"><thead><tr><th>N°</th><th>' + T("Donateur") + "</th><th>" + T("Téléphone") + "</th><th>" + T("Pièce") + "</th><th>" + T("Déposé") + "</th><th>" + T("Objectif") + "</th><th>" + T("Jours") + "</th><th>" + T("État") + "</th></tr></thead><tbody>" +
        shown.map(function (x) {
          var goal = x.mode === "date" ? (x.dateFin || "") : U.euro(x.objectif || 0, ui);
          return '<tr class="tl-row-click" data-t="' + esc(x.t || "") + '"><td dir="ltr"><b>' + esc(x.id) + (x.cycle > 1 ? " · " + x.cycle : "") + "</b></td><td>" + esc(x.nom || "—") + (x.email ? '<br><small dir="ltr">' + esc(x.email) + "</small>" : "") +
            '</td><td dir="ltr">' + esc(x.telephone || "—") + (x.protegee ? " 🔒" : "") + '</td><td dir="ltr">' + esc(U.euro(x.piece || 0, ui)) + '</td><td dir="ltr"><b>' + esc(U.euro(sum(x), ui)) + "</b></td><td>" + esc(goal) + "</td><td>" + esc(String(x.jours != null ? x.jours : "")) +
            (x.dernier ? "<br><small>" + esc(x.dernier) + "</small>" : "") + "</td><td>" + esc(state(x)) + "</td></tr>" +
            (tlOpen && tlOpen === x.t ? '<tr class="tl-detail-row"><td colspan="8"><div id="tlDetail">' + esc(T("Chargement…")) + "</div></td></tr>" : "");
        }).join("") + "</tbody></table></div>";
      var focus = document.activeElement && document.activeElement.id === "tlSearch", pos = focus ? document.activeElement.selectionStart : 0;
      box.innerHTML = h;
      var si = $("tlSearch");
      si.addEventListener("input", function () { tlQuery = si.value; loadTl(); });
      if (focus) { si.focus(); si.setSelectionRange(pos, pos); }
      box.querySelectorAll(".tl-row-click").forEach(function (tr) {
        tr.addEventListener("click", function () { var t = tr.getAttribute("data-t"); tlOpen = tlOpen === t ? "" : t; loadTl(); });
      });
      if (tlOpen) loadTlDetail(tlOpen);
      schedule();
    }).catch(function (e) { var b = $("tlBox"); if (b) b.textContent = e.message; schedule(); });
    function schedule() { tlTimer = setTimeout(function () { if ($("tlBox") && !document.hidden && !($("tlSearch") && document.activeElement === $("tlSearch"))) loadTl(); else schedule(); }, 20000); }
  }
  function loadTlDetail(t) {
    S.tl.detail(t).then(function (r) {
      var el = $("tlDetail"); if (!el) return;
      var x = r.tirelire, pcs = r.pieces || [], kept = pcs.filter(function (p) { return !p.retire; });
      var tot = kept.reduce(function (a, p) { return a + p.montant; }, 0);
      var kl = { jour: T("pièce du jour"), plus: T("en plus"), rattrapage: T("rattrapage") };
      var byDay = {};
      pcs.forEach(function (p) { var k = p.cycle + "|" + p.jour; (byDay[k] = byDay[k] || []).push(p); });
      el.innerHTML = '<div class="tl-det"><div class="tl-det-head"><div><b>' + esc(x.nom || T("Sans nom")) + " · N° " + esc(x.id) + "</b><br><small>" + esc(T("Ouverte le")) + " " + esc(fmtDate(x.cree)) + (x.telephone ? ' · <span dir="ltr">' + esc(x.telephone) + "</span>" : "") + (x.email ? ' · <span dir="ltr">' + esc(x.email) + "</span>" : "") + "</small></div>" +
        '<div class="tl-det-tot"><small>' + esc(T("Total depuis le début")) + '</small><b dir="ltr">' + esc(U.euro(tot, ui)) + "</b><small>" + kept.length + " " + esc(T("pièce(s)")) + "</small></div></div>" +
        '<p class="desc"><a href="' + esc(r.lien) + '" target="_blank" rel="noopener">' + esc(T("Ouvrir sa tirelire comme le donateur")) + '</a> · <button type="button" class="btn-link danger" id="tlDel">' + esc(T("Supprimer cette tirelire")) + "</button></p>" +
        (pcs.length ? '<div class="table-wrap"><table class="dons"><thead><tr><th>' + T("Tirelire") + "</th><th>" + T("Jour") + "</th><th>" + T("Pièces") + "</th><th>" + T("Total du jour") + "</th></tr></thead><tbody>" +
          Object.keys(byDay).map(function (k) {
            var list = byDay[k], d = k.split("|");
            return "<tr><td>" + esc(x.id) + (d[0] > 1 ? " · " + d[0] : "") + "</td><td>" + esc(d[1]) + "</td><td>" + list.map(function (p) {
              return '<span class="tl-pc' + (p.retire ? " out" : "") + '" title="' + esc(fmtDate(p.cree)) + '">' + esc(U.euro(p.montant, ui)) + " <small>" + esc(kl[p.type] || p.type) + (p.retire ? " · " + esc(T("retirée le")) + " " + esc(fmtDate(p.retire)) : "") + "</small></span>";
            }).join(" ") + '</td><td dir="ltr"><b>' + esc(U.euro(list.filter(function (p) { return !p.retire; }).reduce(function (a, p) { return a + p.montant; }, 0), ui)) + "</b></td></tr>";
          }).join("") + "</tbody></table></div>" : '<p class="desc">' + esc(T("Aucune pièce pour l'instant.")) + "</p>") + "</div>";
      $("tlDel").addEventListener("click", function () {
        if (!confirm(T("Supprimer définitivement cette tirelire et tout son historique ?"))) return;
        S.tl.remove(t).then(function () { tlOpen = ""; loadTl(); }).catch(function (e) { alert(e.message); });
      });
    }).catch(function (e) { var el = $("tlDetail"); if (el) el.textContent = e.message; });
  }
  function pkCheck() {
    var c = $("pkCheck"); if (!c) return;
    var v = String(site.paiement && site.paiement.clePublique || "");
    var ok = /^pk_(live|test)_[A-Za-z0-9]{10,}$/.test(v);
    c.className = "check " + (v ? (ok ? "ok" : "ko") : "");
    c.textContent = v ? (ok ? "✓ " + T(v.indexOf("_live_") > 0 ? "mode réel" : "mode test") : T("Clé publique invalide (elle commence par pk_live_ ou pk_test_)")) : "";
  }

  /* ---------- affichage ---------- */
  function applyUiLang() {
    document.documentElement.lang = ui;
    document.documentElement.dir = ui === "he" ? "rtl" : "ltr";
    document.querySelectorAll("[data-t]").forEach(function (el) { el.textContent = T(el.getAttribute("data-t")); });
    document.querySelectorAll("[data-t-ph]").forEach(function (el) { el.placeholder = T(el.getAttribute("data-t-ph")); });
    document.querySelectorAll("[data-t-aria]").forEach(function (el) { el.setAttribute("aria-label", T(el.getAttribute("data-t-aria"))); });
    document.querySelectorAll("[data-ui]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-ui") === ui)); });
    document.title = T("Administration") + " — Lagriba";
  }
  function renderLangBar() {
    $("clang").innerHTML = '<span class="clang-l">' + T("Contenu en") + "</span>" + LANGS.map(function (l) {
      var n = missing(l);
      return '<button type="button" data-clang="' + l + '" lang="' + l + '" aria-pressed="' + (l === clang) + '" title="' + esc(n ? n + " " + T("textes à traduire") : T("Tout est traduit")) + '">' +
        LSHORT[l] + (n ? '<i class="miss">' + n + "</i>" : "") + "</button>";
    }).join("");
  }
  function renderNav() {
    $("nav").innerHTML = SECTIONS.map(function (s) {
      var n = s[0] === "beracha" ? demandes.filter(function (d) { return !d.traite; }).length : 0;
      return '<button class="nav-btn" type="button" data-sec="' + s[0] + '"' + (s[0] === current ? ' aria-current="true"' : "") + ">" + ICO[s[0]] + T(s[1]) + (n ? '<i class="nav-badge">' + n + "</i>" : "") + "</button>";
    }).join("");
  }
  function render(keepScroll) {
    var y = window.scrollY;
    applyUiLang(); renderNav(); renderLangBar(); updateStatus();
    $("pageTitle").textContent = T(SECTIONS.filter(function (s) { return s[0] === current; })[0][1]);
    $("sideName").textContent = U.tr(site.general.nom, ui) || "Lagriba";
    $("modeInfo").textContent = T(S.mode() === "serveur"
      ? "Connecté au serveur : les modifications enregistrées sont visibles par tous les visiteurs."
      : "Mode démonstration : les modifications sont gardées dans ce navigateur. Mettez le site sur un hébergement PHP pour les publier.");
    var page = $("page");
    page.classList.remove("enter"); if (!keepScroll) { void page.offsetWidth; page.classList.add("enter"); }
    page.innerHTML = PAGES[current]();
    afterRender();
    window.scrollTo(0, keepScroll ? y : 0);
  }
  function afterRender() {
    document.querySelectorAll("[data-prev]").forEach(function (el) {
      var v = getP(el.getAttribute("data-prev")); if (!v) return;
      S.resolve(v).then(function (u) { if (u) { el.style.backgroundImage = "url('" + u.replace(/'/g, "%27") + "')"; el.textContent = ""; } });
    });
    document.querySelectorAll("[data-thumb]").forEach(function (el) {
      var src = el.getAttribute("data-thumb"), type = el.getAttribute("data-type"), yt = U.youtube(src);
      if (!src) { el.innerHTML = '<div class="thumb-empty">' + ICO.catalogue + "<span>" + esc(T("Emplacement vide — remplacez avec ⇄")) + "</span></div>"; return; }
      if (yt) { el.innerHTML = '<img alt="" src="https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg">'; return; }
      if (U.vimeo(src)) { el.innerHTML = '<div class="thumb-empty"><span>Vimeo</span></div>'; return; }
      S.resolve(src).then(function (u) {
        el.innerHTML = type === "video" ? '<video muted playsinline preload="metadata" src="' + esc(u) + '#t=0.5"></video>' : '<img alt="" loading="lazy" src="' + esc(u) + '">';
      });
    });
    if (current === "rib") ribPreview();
    if (current === "catalogue") bindDrop();
    if (current === "beracha") { if (demandes.length) drawDemandes(); loadDemandes(); }
    if (current === "paiement") { pkCheck(); loadDons(); loadTl(); }
    if (current === "beracha" || current === "paiement") loadPrivate();
    if (location.hash.slice(1) !== current) history.replaceState(null, "", "#" + current);
  }

  function ibanValid(iban) {
    var s = String(iban || "").replace(/\s/g, "").toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    var r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, function (c) { return c.charCodeAt(0) - 55; });
    var m = 0; for (var i = 0; i < r.length; i++) m = (m * 10 + Number(r[i])) % 97;
    return m === 1;
  }
  function ribPreview() {
    var r = site.rib;
    $("ribPrev").innerHTML = '<div class="l">' + esc(r.banque || T("Banque")) + '</div><div><div class="l">IBAN</div><div class="v mono" dir="ltr">' + esc(r.iban) + "</div></div>" +
      '<div style="display:flex;justify-content:space-between;gap:10px"><div><div class="l">' + T("Titulaire du compte") + '</div><div class="v">' + esc(r.titulaire) + '</div></div><div style="text-align:end"><div class="l">BIC</div><div class="v mono" dir="ltr">' + esc(r.bic) + "</div></div></div>";
    var ok = ibanValid(r.iban), c = $("ibanCheck");
    c.className = "check " + (ok ? "ok" : "ko");
    c.textContent = r.iban ? T(ok ? "✓ IBAN valide" : "⚠ IBAN incorrect : vérifiez les chiffres") : "";
  }

  /* ---------- enregistrement ---------- */
  function updateStatus() {
    var st = $("status");
    st.className = "status" + (dirty ? " dirty" : "");
    st.textContent = T(dirty ? "Modifications non enregistrées" : "Tout est enregistré");
    $("saveBtn").disabled = !dirty || saving;
  }
  function setDirty(v) { dirty = v; updateStatus(); }
  function save(quiet) {
    if (saving) return Promise.resolve();
    saving = true; $("saveBtn").disabled = true; $("saveBtn").textContent = T("Enregistrement…");
    return S.save(site).then(function () {
      setDirty(false);
      if (!quiet) toast(T("Enregistré ✓ Le site est à jour"));
    }).catch(function (e) {
      $("status").className = "status err"; $("status").textContent = T("Échec de l'enregistrement");
      toast(e.message, true);
      if (e.status === 401) showGate("login", T("Votre session a expiré. Reconnectez-vous, vos modifications seront gardées."));
    }).then(function () {
      saving = false; $("saveBtn").textContent = T("Enregistrer"); $("saveBtn").disabled = !dirty;
    });
  }

  var toastT;
  function toast(msg, err) {
    var el = $("toast"); el.textContent = msg; el.className = "toast show" + (err ? " err" : "");
    clearTimeout(toastT); toastT = setTimeout(function () { el.className = "toast"; }, 2800);
  }

  /* ---------- téléversements ---------- */
  function emptyTr(v) { var o = {}; LANGS.forEach(function (l) { o[l] = v || ""; }); return o; }
  function uploadFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    var prog = $("progress");
    var jobs = list.map(function (file) {
      var row = document.createElement("div"); row.className = "prog";
      row.innerHTML = "<span></span><i></i>"; row.firstChild.textContent = file.name;
      prog.appendChild(row);
      if (!/^(image|video)\//.test(file.type)) { row.classList.add("err"); row.firstChild.textContent = file.name + " : " + T("format non accepté"); return Promise.resolve(); }
      return S.upload(file, function (p) { row.style.setProperty("--p", Math.round(p * 100) + "%"); }).then(function (url) {
        var name = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/^\w/, function (c) { return c.toUpperCase(); });
        site.catalogue.medias = site.catalogue.medias || [];
        site.catalogue.medias.push({
          id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: /^video\//.test(file.type) ? "video" : "image", src: url,
          categorie: ((site.catalogue.categories || [])[0] || {}).id || "", titre: emptyTr(name), texte: emptyTr("")
        });
        row.remove();
      }).catch(function (e) { row.classList.add("err"); row.firstChild.textContent = file.name + " : " + e.message; });
    });
    Promise.all(jobs).then(function () {
      setDirty(true);
      return save(true).then(function () { render(true); toast(list.length > 1 ? list.length + " " + T("fichiers ajoutés ✓") : T("Fichier ajouté ✓")); });
    });
  }
  function bindDrop() {
    var d = $("drop");
    ["dragenter", "dragover"].forEach(function (ev) { d.addEventListener(ev, function (e) { e.preventDefault(); d.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { d.addEventListener(ev, function (e) { e.preventDefault(); d.classList.remove("over"); }); });
    d.addEventListener("drop", function (e) { uploadFiles(e.dataTransfer.files); });
    $("fileIn").addEventListener("change", function () { uploadFiles(this.files); this.value = ""; });
  }

  /* ---------- événements ---------- */
  var missT;
  function onInput(e) {
    var el = e.target, p = el.getAttribute && el.getAttribute("data-p");
    if (!p) return;
    var v = el.getAttribute("data-bool") ? el.checked : el.value;
    if (el.getAttribute("data-num")) v = v === "" ? 0 : Number(String(v).replace(",", "."));
    setP(p, v);
    setDirty(true);
    if (p.indexOf("general.nom") === 0) $("sideName").textContent = U.tr(site.general.nom, ui) || "Lagriba";
    if (p.indexOf("rib.") === 0 && current === "rib") ribPreview();
    if (p === "paiement.clePublique") pkCheck();
    if (p === "general.accent") document.querySelectorAll(".sw").forEach(function (s) { s.classList.toggle("on", s.getAttribute("data-c") === v); });
    clearTimeout(missT); missT = setTimeout(renderLangBar, 400);
  }

  function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var x = arr[i]; arr[i] = arr[j]; arr[j] = x; }

  function onClick(e) {
    var uiBtn = e.target.closest("[data-ui]");
    if (uiBtn) {
      ui = uiBtn.getAttribute("data-ui");
      try { localStorage.setItem("lagriba.adminLang", ui); } catch (er) { /* privé */ }
      if ($("app").hidden) { applyUiLang(); showGate(setupMode ? "setup" : "login"); } else render(true);
      return;
    }
    var cl = e.target.closest("[data-clang]");
    if (cl) { clang = cl.getAttribute("data-clang"); render(true); return; }
    var nav = e.target.closest("[data-sec]");
    if (nav) { current = nav.getAttribute("data-sec"); $("side").classList.remove("open"); render(); return; }
    var b = e.target.closest("[data-act]"); if (!b) return;
    var a = b.getAttribute("data-act"), i = Number(b.getAttribute("data-i")), kind = b.getAttribute("data-kind"), list = kind ? getP(LISTS[kind]) : null;
    if (a === "amount-del") { site.tirelire.montants.splice(i, 1); setDirty(true); render(true); }
    else if (a === "accent") { site.general.accent = b.getAttribute("data-c"); setDirty(true); render(true); }
    else if (a === "img-clear") {
      var pth = b.getAttribute("data-path"), old = getP(pth);
      setP(pth, ""); setDirty(true);
      save(true).then(function () { S.removeMedia(old); render(true); });
    }
    else if (a === "move") { move(list, i, Number(b.getAttribute("data-d"))); setDirty(true); render(true); }
    else if (a === "del") {
      if (kind === "medias") {
        var m = list[i];
        if (!confirm(T("Supprimer ce média du catalogue ?") + "\n" + (U.tr(m.titre, clang) || ""))) return;
        list.splice(i, 1); setDirty(true);
        save(true).then(function () { S.removeMedia(m.src); render(true); toast(T("Média supprimé")); });
        return;
      }
      if (kind === "projets" && !confirm(T("Supprimer ce projet ?") + "\n" + (U.tr(list[i].titre, clang) || ""))) return;
      list.splice(i, 1); setDirty(true); render(true);
    }
    else if (a === "dem-del") {
      if (!confirm(T("Supprimer cette demande ?"))) return;
      var id = b.getAttribute("data-id");
      S.bless.remove(id).then(function () { demandes = demandes.filter(function (d) { return d.id !== id; }); drawDemandes(); renderNav(); }).catch(function (er) { toast(er.message, true); });
    }
    else if (a === "dons-csv") donsCsv();
    else if (a === "add") {
      if (!list) { setP(LISTS[kind], []); list = getP(LISTS[kind]); }
      if (kind === "motifs") list.push(emptyTr(""));
      else if (kind === "categories") list.push({ id: "c" + Date.now().toString(36), nom: emptyTr("") });
      else if (kind === "horaires") list.push({ label: emptyTr(""), valeur: emptyTr("") });
      else if (kind === "projets") list.push({ id: "p" + Date.now().toString(36), photo: "", titre: emptyTr(""), texte: emptyTr(""), objectif: 0, collecte: 0 });
      else if (kind === "btypes") list.push(emptyTr(""));
      setDirty(true); render(true);
      var rows = document.querySelectorAll(".rows .row"); if (rows.length) rows[rows.length - 1].querySelector(".in").focus();
    }
    else if (a === "export") {
      var blob = new Blob([JSON.stringify(site, null, 2)], { type: "application/json" });
      var link = document.createElement("a"); link.href = URL.createObjectURL(blob);
      link.download = "lagriba-sauvegarde-" + new Date().toISOString().slice(0, 10) + ".json"; link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    }
    else if (a === "reset") {
      if (!confirm(T("Remettre tout le contenu d'origine ? Cette action efface vos modifications."))) return;
      S.reset().then(function () { dirty = false; location.reload(); }).catch(function (er) { toast(er.message, true); });
    }
  }

  function onSubmit(e) {
    var f = e.target;
    if (f.id === "amountForm") {
      e.preventDefault();
      var inp = f.querySelector("input"), v = Math.round(parseFloat(inp.value.replace(/\s|€/g, "").replace(",", ".")) * 100) / 100;
      if (!(v > 0)) { toast(T("Montant invalide"), true); return; }
      var l = site.tirelire.montants = site.tirelire.montants || [];
      if (l.indexOf(v) < 0) l.push(v);
      l.sort(function (x, y) { return x - y; });
      setDirty(true); render(true); $("amountForm").querySelector("input").focus();
      return;
    }
    if (f.id === "linkForm") {
      e.preventDefault();
      var url = f.querySelector("input").value.trim();
      if (!U.youtube(url) && !U.vimeo(url)) { toast(T("Lien YouTube ou Vimeo non reconnu"), true); return; }
      site.catalogue.medias.push({ id: "v" + Date.now().toString(36), type: "video", src: url, categorie: ((site.catalogue.categories || [])[0] || {}).id || "", titre: emptyTr(""), texte: emptyTr("") });
      setDirty(true); render(true); toast(T("Vidéo ajoutée — pensez à lui donner un titre"));
      return;
    }
    if (f.id === "skForm" || f.id === "notifForm") {
      e.preventDefault();
      var data = f.id === "skForm" ? { stripeSecret: $("skIn").value.trim() } : { notifEmail: $("notifIn").value.trim() };
      S.config.save(data).then(function () {
        priv = null; toast(T(f.id === "skForm" ? "Clé secrète enregistrée ✓" : "Adresse enregistrée ✓")); loadPrivate();
      }).catch(function (er) { toast(er.message, true); if (er.status === 401) showGate("login", T("Votre session a expiré. Reconnectez-vous, vos modifications seront gardées.")); });
      return;
    }
    if (f.id === "pwForm") {
      e.preventDefault();
      S.auth.change($("pwOld").value, $("pwNew").value).then(function () { f.reset(); toast(T("Mot de passe changé ✓")); }).catch(function (er) { toast(er.message, true); });
    }
  }

  function onChange(e) {
    var el = e.target;
    var imgPath = el.getAttribute && el.getAttribute("data-img");
    if (imgPath && el.files[0]) {
      var old = getP(imgPath);
      toast(T("Envoi de l'image…"));
      S.upload(el.files[0]).then(function (url) {
        setP(imgPath, url); setDirty(true);
        return save(true).then(function () { S.removeMedia(old); render(true); toast(T("Image mise à jour ✓")); });
      }).catch(function (er) { toast(er.message, true); });
      return;
    }
    var rep = el.getAttribute && el.getAttribute("data-replace");
    if (rep != null && el.files[0]) {
      var m = site.catalogue.medias[Number(rep)], prev = m.src, file = el.files[0];
      toast(T("Envoi du fichier…"));
      S.upload(file).then(function (url) {
        m.src = url; m.type = /^video\//.test(file.type) ? "video" : "image"; setDirty(true);
        return save(true).then(function () { S.removeMedia(prev); render(true); toast(T("Fichier remplacé ✓")); });
      }).catch(function (er) { toast(er.message, true); });
      return;
    }
    var dem = el.getAttribute && el.getAttribute("data-dem");
    if (dem) {
      var on = el.checked;
      S.bless.update(dem, on).then(function () { demandes.forEach(function (d) { if (d.id === dem) d.traite = on; }); drawDemandes(); renderNav(); }).catch(function (er) { toast(er.message, true); });
      return;
    }
    if (el.id === "importIn" && el.files[0]) {
      el.files[0].text().then(function (txt) {
        var d = JSON.parse(txt);
        if (!d || !d.general || !d.tirelire) throw new Error(T("Ce fichier n'est pas une sauvegarde Lagriba"));
        site = d; setDirty(true); render(); toast(T("Sauvegarde chargée — cliquez sur Enregistrer pour la publier"));
      }).catch(function (er) { toast(er.message || T("Fichier illisible"), true); });
      el.value = "";
    }
    if (el.getAttribute && el.getAttribute("data-p") === "rib.iban") {
      var s = el.value.replace(/\s/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim();
      el.value = s; setP("rib.iban", s); ribPreview();
    }
  }

  /* ---------- connexion ---------- */
  function showGate(kind, msg) {
    setupMode = kind === "setup";
    applyUiLang();
    $("gate").hidden = false; $("app").hidden = true;
    $("gatePass2").hidden = !setupMode; $("gatePass2").required = setupMode;
    $("gatePass").autocomplete = setupMode ? "new-password" : "current-password";
    $("gateMsg").textContent = msg || T(setupMode ? "Première connexion : choisissez le mot de passe administrateur (8 caractères minimum)." : "Espace administrateur");
    $("gateBtn").textContent = T(setupMode ? "Créer le mot de passe" : "Se connecter");
    $("gateErr").textContent = "";
    setTimeout(function () { $("gatePass").focus(); }, 50);
  }
  function openApp() {
    $("gate").hidden = true; $("app").hidden = false;
    var h = location.hash.slice(1); if (PAGES[h]) current = h;
    try { localStorage.setItem("lagriba.admin", "1"); } catch (er) { /* privé */ }
    S.bless.list().then(function (l) { demandes = l || []; renderNav(); }).catch(function () {});
    $("logoutBtn").hidden = S.mode() !== "serveur";
    render();
  }

  $("gateForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var p = $("gatePass").value;
    if (setupMode && p !== $("gatePass2").value) { $("gateErr").textContent = T("Les deux mots de passe sont différents."); return; }
    $("gateBtn").disabled = true;
    (setupMode ? S.auth.setup(p) : S.auth.login(p)).then(function () {
      $("gatePass").value = ""; $("gatePass2").value = "";
      openApp(); if (dirty) save();
    }).catch(function (er) { $("gateErr").textContent = er.message; })
      .then(function () { $("gateBtn").disabled = false; });
  });

  document.addEventListener("input", onInput);
  document.addEventListener("click", onClick);
  document.addEventListener("submit", onSubmit);
  document.addEventListener("change", onChange);
  $("saveBtn").addEventListener("click", function () { save(); });
  $("menuBtn").addEventListener("click", function () { $("side").classList.toggle("open"); });
  $("logoutBtn").addEventListener("click", function () {
    if (dirty && !confirm(T("Des modifications ne sont pas enregistrées. Se déconnecter quand même ?"))) return;
    try { localStorage.removeItem("lagriba.admin"); } catch (er) { /* privé */ }
    S.auth.logout().then(function () { dirty = false; location.reload(); });
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && !$("app").hidden) { e.preventDefault(); if (dirty) save(); }
  });
  window.addEventListener("hashchange", function () { var h = location.hash.slice(1); if (PAGES[h] && h !== current && !$("app").hidden) { current = h; render(); } });
  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  applyUiLang();
  S.load().then(function (data) {
    site = data;
    var k; try { k = localStorage.getItem("lagriba.cle"); } catch (e) { /* privé */ }
    var q = (location.search.match(/[?&]modifier=([\w-]{20,})/) || [])[1];
    if (q) { k = q; try { localStorage.setItem("lagriba.cle", q); } catch (e) { /* privé */ } history.replaceState(null, "", location.pathname + location.hash); }
    return (k ? S.auth.cle(k).catch(function () {}) : Promise.resolve()).then(function () { return S.auth.status(); });
  }).then(function (st) {
    if (st.connecte) openApp(); else showGate(st.configure ? "login" : "setup");
  }).catch(function (e) {
    document.body.innerHTML = '<p style="padding:30px;font-family:sans-serif">' + esc(T("Impossible de charger l'administration : ") + e.message) + "</p>";
  });
})();
