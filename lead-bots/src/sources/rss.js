// Robot « écoute » : lit des flux RSS/Atom (alertes Google, forums, petites annonces qui proposent un flux…).
// Astuce : créez des alertes sur https://www.google.com/alerts (ex. « pompe à chaleur » Lyon devis),
// choisissez « Diffuser sur : Flux RSS » et collez l'adresse du flux dans config.json > rss.flux.
import { config } from '../config.js';
import { postToLead, hash } from './post.js';

const decode = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i')); return m ? m[1] : ''; };

export function parseFeed(xml) {
  const items = [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].map(m => m[0]);
  return items.map(it => {
    let link = decode(tag(it, 'link'));
    if (!link) { const m = it.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ''; }
    // Les alertes Google enveloppent le lien : https://www.google.com/url?...&url=VRAI_LIEN
    try { const u = new URL(link.replace(/&amp;/g, '&')); if (u.hostname.endsWith('google.com') && u.searchParams.get('url')) link = u.searchParams.get('url'); } catch {}
    const date = decode(tag(it, 'pubDate') || tag(it, 'updated') || tag(it, 'published') || tag(it, 'dc:date'));
    return {
      title: decode(tag(it, 'title')),
      text: decode(tag(it, 'description') || tag(it, 'content') || tag(it, 'summary') || tag(it, 'content:encoded')),
      url: link,
      author: decode(tag(it, 'author') || tag(it, 'dc:creator')),
      published_at: date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : null,
      guid: decode(tag(it, 'guid') || tag(it, 'id')),
    };
  });
}

export async function* fetchRss() {
  for (const feed of config.rss?.flux || []) {
    const url = typeof feed === 'string' ? feed : feed.url;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; hy-lead-bots/1.0; veille RSS)' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) { console.warn(`[rss] ${url} → ${r.status}`); continue; }
    for (const it of parseFeed(await r.text())) {
      yield postToLead({ source: 'rss', externalId: hash(it.guid || it.url), ...it, location: feed.zone, extra: { feed: url } });
    }
  }
}
