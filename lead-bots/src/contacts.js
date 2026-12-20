// Repère les coordonnées qu'une personne a ELLE-MÊME publiées dans sa demande (ex. « contactez-moi au 06… »).
// On ne cherche jamais de coordonnées ailleurs : pas d'annuaire, pas de recoupement.
export function extractContacts(text) {
  const t = String(text || '');
  const phones = [...new Set((t.match(/(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}/g) || []).map(p => p.replace(/[\s.-]/g, '').replace(/^\+33/, '0')))];
  const emails = [...new Set((t.match(/[\w.+-]+@[\w-]+\.[\w.-]{2,}/g) || []).map(e => e.toLowerCase()))]
    .filter(e => !/\.(png|jpe?g|gif|webp)$|example|exemple|sentry|wixpress|noreply|no-reply/.test(e));
  if (!phones.length && !emails.length) return null;
  return { telephones: phones.slice(0, 3), emails: emails.slice(0, 3), origine: 'publiées par l’auteur dans sa demande' };
}
