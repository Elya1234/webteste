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
