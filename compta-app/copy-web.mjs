// Copie le site ../compta dans www/ : l'application embarque exactement le même site (fonctionne hors connexion).
import fs from 'fs';
import path from 'path';
const SRC = path.resolve(import.meta.dirname, '../compta');
const OUT = path.resolve(import.meta.dirname, 'www');
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true, filter: s => !/(\/api|README\.md|\/sw\.js)$/.test(s) });
// Comptes en ligne : valeurs données par la fabrication automatique (variables GitHub), sinon celles du site
const api = process.env.COMPTA_API_URL; // par défaut : https://compta.corpushovdjo.com/api/
if (api) fs.writeFileSync(path.join(OUT, 'js/cloud-config.js'), `window.COMPTA_CLOUD = ${JSON.stringify({ api })};
`);
console.log('Site copié dans', OUT);
