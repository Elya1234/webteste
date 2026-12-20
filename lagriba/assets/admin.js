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
      "Impossible de charger l'administration : ": "Unable to load the administration: ", "Menu": "Menu", "Nouvelle catégorie": "New category"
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
      "Impossible de charger l'administration : ": "לא ניתן לטעון את הניהול: ", "Menu": "תפריט", "Nouvelle catégorie": "קטגוריה חדשה"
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
  var SECTIONS = [["general", "Général"], ["tirelire", "Tirelire & dons"], ["catalogue", "Catalogue"], ["infos", "Informations"], ["rib", "RIB"], ["contact", "Contact"], ["reglages", "Sécurité & sauvegarde"]];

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
  var LISTS = { motifs: "tirelire.motifs", categories: "catalogue.categories", horaires: "infos.horaires", medias: "catalogue.medias" };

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
        panel("Paiement par carte", "Collez le lien de votre page de paiement (Stripe, HelloAsso, PayPal, SumUp, Lydia…). Sans lien, seul le virement est proposé.",
          field("tirelire.lienPaiement", "Lien de paiement", { type: "url", ph: "https://…", ltr: true }) +
          '<p class="help">' + esc(T("Si votre service accepte le montant dans le lien, écrivez {montant} (ex. 12.50) ou {montant_centimes} (ex. 1250) : il sera remplacé automatiquement. {motif}, {dedicace} et {langue} fonctionnent aussi.")).replace(/\{(\w+)\}/g, "<code>{$1}</code>") + "</p>") +
        panel("Déduction fiscale", "Affiche le coût réel du don après réduction d'impôt.",
          '<div class="grid2" style="align-items:end">' + toggle("tirelire.deductionFiscale", "Afficher le coût après déduction") +
          field("tirelire.tauxDeduction", "Taux de réduction (%)", { type: "number", num: true, min: 0, max: 100 }) + "</div>");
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
      return '<button class="nav-btn" type="button" data-sec="' + s[0] + '"' + (s[0] === current ? ' aria-current="true"' : "") + ">" + ICO[s[0]] + T(s[1]) + "</button>";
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
      list.splice(i, 1); setDirty(true); render(true);
    }
    else if (a === "add") {
      if (!list) { setP(LISTS[kind], []); list = getP(LISTS[kind]); }
      if (kind === "motifs") list.push(emptyTr(""));
      else if (kind === "categories") list.push({ id: "c" + Date.now().toString(36), nom: emptyTr("") });
      else if (kind === "horaires") list.push({ label: emptyTr(""), valeur: emptyTr("") });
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
    S.auth.logout().then(function () { dirty = false; location.reload(); });
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && !$("app").hidden) { e.preventDefault(); if (dirty) save(); }
  });
  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  applyUiLang();
  S.load().then(function (data) {
    site = data;
    return S.auth.status();
  }).then(function (st) {
    if (st.connecte) openApp(); else showGate(st.configure ? "login" : "setup");
  }).catch(function (e) {
    document.body.innerHTML = '<p style="padding:30px;font-family:sans-serif">' + esc(T("Impossible de charger l'administration : ") + e.message) + "</p>";
  });
})();
