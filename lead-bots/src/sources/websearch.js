// Robot « recherche partout » : interroge Google via Gemini (ancrage Google Search) avec vos requêtes.
// Nécessite GEMINI_API_KEY sur un compte Google avec facturation activée.
import { config, zoneLabel } from '../config.js';
import { aiEnabled, searchWeb } from '../ai.js';
import { postToLead, hash } from './post.js';

export async function* fetchWebsearch() {
  if (!aiEnabled()) throw new Error('GEMINI_API_KEY absente (ou IA en pause après une erreur)');
  for (const q of config.websearch.requetes || []) {
    for (const it of await searchWeb(q.replace('{zone}', zoneLabel()))) {
      if (!it?.url) continue;
      yield postToLead({ source: 'websearch', externalId: hash(it.url), title: it.titre, text: it.extrait, url: it.url,
        published_at: it.date && !Number.isNaN(Date.parse(it.date)) ? new Date(it.date).toISOString() : null,
        location: it.localisation, extra: { requete: q } });
    }
  }
}
