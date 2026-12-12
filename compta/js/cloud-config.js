/* Connexion au service de comptes en ligne (Supabase).
   Laissez vide pour un site 100 % local (sans comptes).
   Pour activer : créez un projet sur supabase.com, exécutez supabase/schema.sql,
   puis collez ici l'URL du projet et la clé « anon / publishable » (Project Settings → API).
   Cette clé est faite pour être publique : la sécurité est assurée par les règles du fichier schema.sql. */
window.COMPTA_CLOUD = {
  url: '',
  anonKey: '',
};
