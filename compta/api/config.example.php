<?php
/* Copier ce fichier en config.php (sur le serveur seulement, jamais dans Git)
   et remplir les informations de la base MySQL créée dans hPanel. */
if (!defined('COMPTA')) { http_response_code(404); exit; }
const DB_HOST = '127.0.0.1';          // sur Hostinger : 127.0.0.1 (ou localhost)
const DB_NAME = 'u000000000_compta';
const DB_USER = 'u000000000_compta';
const DB_PASS = 'mot-de-passe';
const SITE_URL = 'https://compta.corpushovdjo.com';
const MAIL_FROM = 'noreply@corpushovdjo.com';
const ORIGINES = ['https://compta.corpushovdjo.com']; // autres sites autorisés à appeler l'API
// Secret du serveur (64 caractères au hasard) : chiffre les clés bancaires enregistrées dans la base.
// Générez-le une fois, par ex. : php -r "echo bin2hex(random_bytes(32));"  — ne le changez plus ensuite.
const APP_SECRET = 'remplacez-par-64-caracteres-hexadecimaux-aleatoires-0000000000000000';
