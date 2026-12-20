// Analyse IA facultative avec Google Gemini. Si la clé manque ou si l'appel échoue,
// le système continue avec l'analyse par règles (analyze.js).
import { env, config } from './config.js';

const URL = m => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
let disabledUntil = 0; // coupe l'IA quelques minutes après une erreur (quota, facturation…)

export const aiEnabled = () => !!env.geminiKey && Date.now() > disabledUntil;

async function call(body) {
  const r = await fetch(URL(env.geminiModel), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.geminiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  const js = await r.json().catch(() => ({}));
  if (!r.ok) {
    disabledUntil = Date.now() + 15 * 60e3;
    throw new Error(`Gemini ${r.status}: ${js.error?.message || r.statusText}`);
  }
  return js;
}
const textOf = js => (js.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');

/** Qualifie un message public. Renvoie null si l'IA n'est pas disponible. */
export async function qualifyPost({ title, text, url }) {
  if (!aiEnabled()) return null;
  const prompt = `Tu aides ${config.entreprise?.nom || 'un installateur'} (installateur RGE de pompes à chaleur en France) à repérer des clients.
Analyse ce message public et réponds uniquement en JSON :
{"pertinent":bool,"intention":0-100,"auteur":"particulier|professionnel|inconnu","projet":"...","localisation":"ville ou département ou null","urgence":"faible|moyenne|forte","resume":"une phrase","reponse":"réponse publique courte, utile et honnête, sans pression commerciale, qui peut mentionner que nous sommes installateur RGE"}
Titre : ${title || ''}
Lien : ${url || ''}
Message : ${String(text || '').slice(0, 4000)}`;
  const js = await call({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } });
  try { return JSON.parse(textOf(js)); } catch { return null; }
}

/** Recherche web avec Google (ancrage Gemini) : renvoie des messages publics récents. */
export async function searchWeb(query) {
  if (!aiEnabled()) return [];
  const prompt = `Recherche sur le web des messages publics RÉCENTS (moins de 30 jours si possible) correspondant à : « ${query} ».
Uniquement des particuliers qui expriment un besoin (forums, Reddit, groupes publics, questions-réponses), pas des sites d'entreprises.
Réponds uniquement par un tableau JSON : [{"url":"...","titre":"...","date":"AAAA-MM-JJ ou null","localisation":"... ou null","extrait":"ce que la personne demande"}]`;
  const js = await call({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.1 } });
  const raw = textOf(js).replace(/^```(?:json)?|```$/gm, '').trim();
  const start = raw.indexOf('['), end = raw.lastIndexOf(']');
  try { return JSON.parse(raw.slice(start, end + 1)); } catch { return []; }
}
