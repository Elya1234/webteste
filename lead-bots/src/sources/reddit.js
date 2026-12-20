// Robot Reddit via l'API officielle (application « script » gratuite, identifiants dans .env).
import { config, env } from '../config.js';
import { postToLead } from './post.js';

async function token() {
  const r = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${env.redditId}:${env.redditSecret}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': env.redditUA },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error(`Reddit auth ${r.status}`);
  return (await r.json()).access_token;
}

export async function* fetchReddit() {
  if (!env.redditId || !env.redditSecret) throw new Error('REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET manquants dans .env');
  const tk = await token();
  for (const sub of config.reddit.subreddits || []) {
    const qs = new URLSearchParams({ q: config.reddit.requete, restrict_sr: 'on', sort: 'new', t: 'month', limit: '50' });
    const r = await fetch(`https://oauth.reddit.com/r/${sub}/search?${qs}`, { headers: { Authorization: `Bearer ${tk}`, 'User-Agent': env.redditUA } });
    if (!r.ok) { console.warn(`[reddit] r/${sub} → ${r.status}`); continue; }
    for (const { data: p } of (await r.json()).data?.children || []) {
      yield postToLead({
        source: 'reddit', externalId: p.id, title: p.title, text: p.selftext,
        url: `https://www.reddit.com${p.permalink}`, author: p.author,
        published_at: new Date(p.created_utc * 1000).toISOString(), location: p.link_flair_text || null,
        extra: { subreddit: sub, comments: p.num_comments },
      });
    }
  }
}
