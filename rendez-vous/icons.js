/* Icônes automatiques : on regarde les mots d'une tâche, d'une étape ou d'un rendez-vous
   et on choisit une image qui la représente, pour comprendre sans lire. */
(() => {
  'use strict';
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // Du plus précis au plus général : la première règle qui correspond gagne.
  const RULES = [
    ['🦷', 'dentist|dents?|orthodont'],
    ['👁️', 'ophtalm|lunette|opticien|lentille'],
    ['🩺', 'medecin|docteur|generaliste|consultation|kine|osteo|specialiste|cardio|dermato|gyneco|pediatr|radio|irm|scanner medical|analyse|prise de sang|labo'],
    ['💊', 'pharmac|medicament|ordonnance|traitement'],
    ['🏥', 'hopital|clinique|urgence|operation'],
    ['💇', 'coiff|cheveux|barbier'],
    ['💅', 'manucure|esthetic|ongles'],
    ['🏋️', 'sport|salle de sport|muscu|gym|entrainement|footing|courir|course a pied|jogging'],
    ['⚽', 'foot|match|stade'],
    ['🏊', 'piscine|nager|natation'],
    ['🔧', 'repar|garage|mecani|vidange|pneu|controle technique|panne|depann|bricol|outil'],
    ['🚗', 'voiture|auto|vehicule|conduire|permis|parking|garer|deposer la voiture|recuperer la voiture'],
    ['⛽', 'essence|carburant|station|plein'],
    ['🚆', 'train|sncf|gare|metro|rer|tram'],
    ['🚌', 'bus|car |navette'],
    ['✈️', 'avion|vol |aeroport|billet d.avion'],
    ['🧳', 'valise|voyage|vacances|bagage|hotel|reserver un sejour'],
    ['🏦', 'banque|banquier|pret|credit|virement|compte bancaire|rib|cheque'],
    ['💶', 'payer|paiement|retirer|argent|euro|€|facture|devis|prix|budget|rembours|acompte|cash|espece|tarif|cout'],
    ['🧾', 'impot|taxe|declaration|urssaf|comptab'],
    ['🏛️', 'mairie|prefecture|administration|caf(?![a-z])|cpam|secu|pole emploi|france travail|ambassade|tribunal|notaire|avocat'],
    ['☕', 'cafe|petit dej'],
    ['🍽️', 'restaurant|resto|dejeuner|diner|repas'],
    ['🪪', 'carte d.identite|passeport|titre de sejour|piece d.identite|carte vitale|carte grise'],
    ['📝', 'signer|signature|contrat|formulaire|remplir|inscri|dossier|candidature'],
    ['📄', 'papier|document|attestation|justificatif|photocop|certificat|courrier|lettre'],
    ['🖨️', 'imprim'],
    ['📸', 'scann|photo'],
    ['📞', 'appel|telephon|rappeler|joindre|tel '],
    ['✉️', 'mail|e-mail|courriel|envoyer|ecrire|repondre|message|sms|whatsapp'],
    ['📣', 'prevenir|informer|annoncer|avertir|dire a|demander a'],
    ['🤝', 'reunion|rendez-vous|rdv|rencontr|entretien|client|fournisseur|partenaire|negoci'],
    ['💼', 'travail|boulot|bureau|patron|chef|collegue|projet|mission|chantier'],
    ['💻', 'ordinateur|site|internet|en ligne|logiciel|appli|application|compte|mot de passe|connexion|wifi'],
    ['📱', 'portable|smartphone|telephone portable|forfait'],
    ['🛒', 'courses|supermarche|acheter|achat|commander|commande|magasin|marche'],
    ['📦', 'colis|livraison|poste|carton|demenag|emball'],
    ['🔌', 'electric|prise|courant|lumiere|ampoule|edf'],
    ['🚿', 'plomb|fuite|eau|robinet|chauffe-eau|douche'],
    ['🏠', 'maison|appartement|logement|loyer|proprietaire|agence|visite|bail|assurance habitation'],
    ['🧹', 'menage|nettoy|ranger|rangement|aspirateur|laver|lessive|linge'],
    ['🍳', 'cuisine|repas|diner|dejeuner|petit-dej|recette|manger|restaurant'],
    ['🎂', 'anniversaire|fete|cadeau'],
    ['👨‍👩‍👧', 'famille|enfant|parents|maman|papa|frere|soeur|fils|fille|mari|femme'],
    ['🏫', 'ecole|college|lycee|creche|nounou|cours|prof|devoirs|universite|formation|examen'],
    ['🐶', 'chien|chat|veto|veterinaire|animal'],
    ['🕍', 'synagogue|office|priere|chabbat|shabbat|fete juive|kippour|pessah|souccot'],
    ['📚', 'lire|livre|etudier|apprendre|reviser'],
    ['🗓️', 'planifier|organiser|prevoir|calendrier|agenda|date'],
    ['🔍', 'chercher|trouver|comparer|verifier|regarder'],
    ['✅', 'finir|terminer|valider|confirmer'],
  ].map(([ic, re]) => [ic, new RegExp('(^|[^a-z])(' + re + ')')]);

  // Quand le texte commence par une action, c'est l'action qu'on montre (« Appeler le garage » → 📞)
  const VERBS = [
    ['📞', 'appeler|telephoner|rappeler|joindre'],
    ['✉️', 'ecrire|envoyer|repondre|mailer'],
    ['🛒', 'acheter|commander'],
    ['💶', 'payer|retirer|rembourser|regler|verser'],
    ['📣', 'prevenir|informer|annoncer|avertir|demander'],
    ['📸', 'scanner|photographier'],
    ['🖨️', 'imprimer|photocopier'],
    ['📝', 'signer|remplir|inscrire|noter'],
    ['🧹', 'nettoyer|ranger|laver'],
    ['🔍', 'chercher|verifier|comparer|trouver|regarder'],
    ['🗓️', 'reserver|planifier|prendre rendez-vous|prendre rdv|fixer'],
    ['🍳', 'cuisiner|preparer le repas'],
    ['📚', 'lire|etudier|reviser|apprendre'],
  ].map(([ic, re]) => [ic, new RegExp('^\\s*(' + re + ')')]);

  window.iconFor = (text, fallback = '📌') => {
    const t = ' ' + norm(text) + ' ';
    for (const [ic, re] of VERBS) if (re.test(t)) return ic;
    for (const [ic, re] of RULES) if (re.test(t)) return ic;
    return fallback;
  };
  // Une icône donnée par l'assistant : seulement un vrai emoji court
  window.cleanIcon = v => {
    const s = String(v || '').trim();
    return s && s.length <= 8 && !/[A-Za-z0-9<>&"'\s]/.test(s) ? s : '';
  };
})();
