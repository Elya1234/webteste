// Lecteur de pages publiques : ouvre une page trouvée par les moteurs de recherche pour lire la demande en entier,
// sa date et les coordonnées publiées par l'auteur. Respecte robots.txt et ne touche pas aux sites qui l'interdisent.
const NE_PAS_OUVRIR = /(^|\.)(leboncoin\.fr|facebook\.com|instagram\.com|linkedin\.com|x\.com|twitter\.com|tiktok\.com|seloger\.com|pap\.fr|bienici\.com|logic-immo\.com)$/;
const UA = 'Mozilla/5.0 (compatible; hy-lead-bots/2; veille de demandes publiques)';
const robotsCache = new Map();

async function allowed(u) {
  const host = u.host;
  if (!robotsCache.has(host)) {
    let rules = [];
    try {
      const r = await fetch(`${u.protocol}//${host}/robots.txt`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        let apply = false;
        for (const line of (await r.text()).split(/\r?\n/)) {
          const [k, ...v] = line.split(':'); const key = k.trim().toLowerCase(), val = v.join(':').trim();
          if (key === 'user-agent') apply = val === '*' || /hy-lead-bots/i.test(val);
          else if (apply && (key === 'disallow' || key === 'allow') && val) rules.push({ allow: key === 'allow', val, re: toRe(val) });
        }
      }
    } catch {}
    robotsCache.set(host, rules);
  }
  // Règle la plus longue qui correspond = celle qui s'applique (comme Google)
  const path = u.pathname + u.search;
  const hit = robotsCache.get(host).filter(r => r.re.test(path)).sort((a, b) => b.val.length - a.val.length)[0];
  return !hit || hit.allow;
}
const toRe = rule => new RegExp('^' + rule.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));

const clean = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>|<header[\s\S]*?<\/header>/gi, ' ')
  .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0*39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

/** Renvoie { text, date } ou null si la page ne peut / ne doit pas être lue. */
export async function readPage(url) {
  let u; try { u = new URL(url); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || NE_PAS_OUVRIR.test(u.hostname.replace(/^www\./, ''))) return null;
  if (!(await allowed(u))) return null;
  try {
    const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('html')) return null;
    const html = (await r.text()).slice(0, 600000);
    const date = (html.match(/(?:article:published_time|datePublished|dateCreated)["']?\s*(?:content=|:)\s*["']([^"']{10,30})/i) || html.match(/<time[^>]+datetime=["']([^"']+)/i) || [])[1];
    const text = clean(html);
    // On garde le passage autour du sujet, pas toute la page
    const i = text.search(/pompe [àa] chaleur|\bPAC\b|chaudi[èe]re|fioul|chauffage/i);
    return { text: text.slice(Math.max(0, i - 600), Math.max(0, i - 600) + 3500), date: date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : null };
  } catch { return null; }
}
