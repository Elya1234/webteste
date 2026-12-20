// Charge .env (sans dépendance) et config.json.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const envFile = join(ROOT, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const cfgFile = existsSync(join(ROOT, 'config.json')) ? join(ROOT, 'config.json') : join(ROOT, 'config.example.json');
export const config = JSON.parse(readFileSync(cfgFile, 'utf8'));

export const env = {
  port: Number(process.env.PORT || 8787),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  ingestToken: process.env.INGEST_TOKEN || '',
  siteOrigin: process.env.SITE_ORIGIN || '*',
  geminiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-flash-latest',
  redditId: process.env.REDDIT_CLIENT_ID || '',
  redditSecret: process.env.REDDIT_CLIENT_SECRET || '',
  redditUA: process.env.REDDIT_USER_AGENT || 'hy-lead-bots/1.0',
  serpapiKey: process.env.SERPAPI_KEY || '',
  braveKey: process.env.BRAVE_API_KEY || '',
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/$/, ''),
  dbPath: process.env.DB_PATH || join(ROOT, 'data', 'leads.db'),
};

/** Libellé lisible de la zone surveillée, utilisé dans les requêtes de recherche. */
export function zoneLabel() {
  const z = config.zones || {};
  return [...(z.departements || []).map(d => `(${d})`), ...(z.codesPostaux || [])].join(' ') || 'France';
}
