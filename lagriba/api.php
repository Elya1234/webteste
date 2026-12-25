<?php
/* Lagriba — petite API pour l'administration (PHP 7.4+, aucun module particulier).
 *
 *  GET  ?action=ping            le site sait qu'il tourne sur un serveur PHP
 *  GET  ?action=get             contenu publié du site
 *  GET  ?action=me              état de la connexion administrateur
 *  POST ?action=setup           crée le mot de passe (seulement s'il n'existe pas encore)
 *  POST ?action=cle             ouvre l'administration avec le lien secret (sans mot de passe)
 *  POST ?action=login|logout|password
 *  POST ?action=save            enregistre le contenu (connecté)
 *  POST ?action=reset           revient au contenu de départ (connecté)
 *  POST ?action=upload          envoie une photo / vidéo (connecté) -> uploads/
 *  POST ?action=delete          supprime un fichier de uploads/ (connecté)
 *  GET  ?action=config          réglages privés : clé secrète Stripe, e-mail de notification (connecté)
 *  POST ?action=config-save     enregistre ces réglages privés (connecté)
 *  POST ?action=bless           un visiteur demande une bénédiction (public, limité)
 *  GET  ?action=demandes        liste des demandes de bénédiction (connecté)
 *  POST ?action=demande-maj|demande-suppr   marquer traitée / supprimer (connecté)
 *  POST ?action=pay-intent      prépare un paiement Stripe (carte, Apple Pay, Google Pay) (public, limité)
 *  POST ?action=pay-done        vérifie le paiement auprès de Stripe et l'enregistre (public)
 *  GET  ?action=dons            liste des dons reçus en ligne (connecté)
 *
 *  Tirelire quotidienne personnelle (chaque visiteur a la sienne, ouverte par un lien secret « t ») :
 *  POST ?action=tl-create       crée une tirelire : pièce du jour, objectif (montant ou date), projet, rappel
 *  POST ?action=tl-get|tl-coin|tl-fix|tl-set|tl-paid|tl-new   lire, déposer, corriger, régler, déclarer payée, recommencer
 *  POST ?action=tl-find         retrouver ses tirelires depuis n'importe quel appareil : téléphone + code secret
 *  POST ?action=tl-journal      tout l'historique des pièces de sa tirelire (tous les jours, toutes les tirelires remplies)
 *  GET  ?action=tl-list         toutes les tirelires (connecté)
 *  GET  ?action=tl-detail&t=…   le journal complet d'une tirelire (connecté)
 *  GET  ?action=tl-feed         les dernières pièces déposées, en direct (connecté)
 *
 *  Tout est enregistré dans la base de données (db.php) : MySQL sur l'hébergeur, sinon SQLite.
 */
declare(strict_types=1);

const DATA_DIR    = __DIR__ . '/data';
const LIVE_FILE   = DATA_DIR . '/private/site.live.php';
const AUTH_FILE   = DATA_DIR . '/private/auth.php';
const CONFIG_FILE = DATA_DIR . '/private/config.php';
const BLESS_FILE  = DATA_DIR . '/private/demandes.php';
const DONS_FILE   = DATA_DIR . '/private/dons.php';
require __DIR__ . '/db.php';
const UPLOAD_DIR  = __DIR__ . '/uploads';
const MAX_UPLOAD  = 250 * 1024 * 1024; // 250 Mo (la limite PHP de l'hébergeur s'applique aussi)
const ALLOWED = [
    'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'image/avif' => 'avif',
    'video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov', 'video/ogg' => 'ogv',
];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

session_name('lagriba_admin');
session_set_cookie_params([
    'lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict',
    'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
]);
session_start();

function reply(array $data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data + ['ok' => $code < 400], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400): void { reply(['erreur' => $msg], $code); }

/* Les fichiers privés sont des .php qui ne renvoient rien s'ils sont ouverts depuis le navigateur. */
function readPrivate(string $file) {
    if (!is_file($file)) return null;
    $raw = file_get_contents($file);
    $pos = strpos($raw, "\n");
    return $pos === false ? null : json_decode(substr($raw, $pos + 1), true);
}
function writePrivate(string $file, $data): void {
    if (!is_dir(dirname($file))) mkdir(dirname($file), 0750, true);
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    $tmp = $file . '.tmp';
    if (file_put_contents($tmp, "<?php http_response_code(404); exit; ?>\n" . $json, LOCK_EX) === false || !rename($tmp, $file)) {
        fail("Impossible d'écrire sur le serveur (droits du dossier data/private).", 500);
    }
}
function body(): array {
    $j = json_decode((string) file_get_contents('php://input'), true);
    return is_array($j) ? $j : [];
}
function isAdmin(): bool { return !empty($_SESSION['admin']) && ($_SESSION['exp'] ?? 0) > time(); }
function requireAdmin(): void {
    if (!isAdmin()) fail('Session expirée : reconnectez-vous.', 401);
    $_SESSION['exp'] = max((int) ($_SESSION['exp'] ?? 0), time() + 4 * 3600);
}
function requirePost(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Méthode non autorisée', 405);
    // protection simple contre les requêtes venant d'un autre site
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = explode(':', (string) ($_SERVER['HTTP_HOST'] ?? ''))[0];
    if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== $host) fail('Origine refusée', 403);
}
function throttle(string $bucket = 'login', int $max = 10, int $window = 900): void {
    $f = sys_get_temp_dir() . '/lagriba_' . $bucket . '_' . md5($_SERVER['REMOTE_ADDR'] ?? '') . '.cnt';
    $d = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
    if (!$d || $d['t'] < time() - $window) $d = ['t' => time(), 'n' => 0];
    $d['n']++;
    file_put_contents($f, json_encode($d));
    if ($d['n'] > $max) fail('Trop de tentatives. Réessayez dans quelques minutes.', 429);
}
function clean($v, int $max): string {
    $v = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', (string) $v) ?? '');
    return mb_substr($v, 0, $max);
}
function config(): array { return readPrivate(CONFIG_FILE) ?: []; }

/* Appel à l'API Stripe avec la clé secrète, qui ne quitte jamais le serveur. */
function stripe(string $method, string $path, array $params = []): array {
    $key = (string) (config()['stripeSecret'] ?? '');
    if ($key === '') fail("Le paiement par carte n'est pas encore configuré.", 503);
    $url = 'https://api.stripe.com/v1/' . $path;
    $query = http_build_query($params);
    if ($method === 'GET' && $query !== '') { $url .= '?' . $query; $query = ''; }
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_USERPWD => $key . ':',
            CURLOPT_CUSTOMREQUEST => $method, CURLOPT_POSTFIELDS => $method === 'POST' ? $query : null,
        ]);
        $raw = curl_exec($c);
        $code = (int) curl_getinfo($c, CURLINFO_HTTP_CODE);
        curl_close($c);
    } else {
        $ctx = stream_context_create(['http' => [
            'method' => $method, 'ignore_errors' => true, 'timeout' => 25,
            'header' => "Authorization: Bearer $key\r\nContent-Type: application/x-www-form-urlencoded\r\n",
            'content' => $query,
        ]]);
        $raw = @file_get_contents($url, false, $ctx);
        $code = 0;
        foreach ($http_response_header ?? [] as $h) if (preg_match('#^HTTP/\S+ (\d{3})#', $h, $m)) $code = (int) $m[1];
    }
    $j = json_decode((string) $raw, true);
    if (!is_array($j)) fail('Stripe ne répond pas. Réessayez dans un instant.', 502);
    if ($code >= 400) fail('Paiement refusé : ' . ($j['error']['message'] ?? 'erreur Stripe'), 402);
    return $j;
}
function dbFail(Throwable $e): void {
    error_log('Lagriba base de données : ' . $e->getMessage());
    fail("La base de données ne répond pas. Réessayez dans un instant.", 503);
}
set_exception_handler(function (Throwable $e) { if ($e instanceof PDOException) dbFail($e); error_log((string) $e); fail('Erreur du serveur.', 500); });
function notify(string $subject, string $text): void {
    $to = (string) (config()['notifEmail'] ?? '');
    if (!filter_var($to, FILTER_VALIDATE_EMAIL) || !function_exists('mail')) return;
    $host = preg_replace('/[^a-z0-9.-]/i', '', explode(':', (string) ($_SERVER['HTTP_HOST'] ?? 'localhost'))[0]);
    $headers = "From: Lagriba <no-reply@$host>\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit";
    @mail($to, mb_encode_mimeheader($subject, 'UTF-8'), $text, $headers);
}
function checkPassword(string $p): void {
    if (mb_strlen($p) < 8) fail('Le mot de passe doit faire au moins 8 caractères.');
}

/* ---------- tirelires quotidiennes ---------- */
function tlDay($v): string { $v = (string) $v; return preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : date('Y-m-d'); }
function tlMoney($v, float $min = 0.01, float $max = 100000): float {
    $n = round((float) str_replace(',', '.', (string) $v), 2);
    if ($n < $min || $n > $max) fail('Montant invalide.');
    return $n;
}
function tlSettings(array $tl, array $b): array {
    if (isset($b['nom'])) $tl['nom'] = clean($b['nom'], 80);
    if (isset($b['piece'])) $tl['piece'] = tlMoney($b['piece'], 0.01, 1000);
    if (isset($b['mode'])) $tl['mode'] = $b['mode'] === 'date' ? 'date' : 'montant';
    if (isset($b['objectif'])) $tl['objectif'] = $b['objectif'] === '' || $b['objectif'] === null ? 0 : tlMoney($b['objectif'], 0, 1000000);
    if (array_key_exists('dateFin', $b)) $tl['dateFin'] = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $b['dateFin']) ? (string) $b['dateFin'] : '';
    if (isset($b['projet'])) $tl['projet'] = clean($b['projet'], 40);
    if (isset($b['heure'])) $tl['heure'] = preg_match('/^\d{2}:\d{2}$/', (string) $b['heure']) ? (string) $b['heure'] : '08:00';
    if (isset($b['tz'])) { $tz = (string) $b['tz']; $tl['tz'] = in_array($tz, timezone_identifiers_list(), true) ? $tz : 'Europe/Paris'; }
    if (array_key_exists('telephone', $b)) {
        $tel = clean($b['telephone'], 32);
        if ($tel !== '' && tel9($tel) === '') fail('Numéro de téléphone invalide.');
        $tl['telephone'] = $tel;
    }
    if (isset($b['langue'])) $tl['langue'] = in_array($b['langue'], ['fr', 'en', 'he'], true) ? $b['langue'] : 'fr';
    if (array_key_exists('email', $b)) {
        $e = clean($b['email'], 160);
        if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) fail('Adresse e-mail invalide.');
        $tl['email'] = $e;
    }
    if ($tl['mode'] === 'montant' && $tl['objectif'] <= 0) fail('Indiquez le montant à atteindre.');
    if ($tl['mode'] === 'date' && $tl['dateFin'] === '') fail('Indiquez la date à laquelle la tirelire sera remise.');
    return $tl;
}
function tlPublic(array $tl): array { unset($tl['relance'], $tl['_token'], $tl['_hash']); return $tl; }
/* code secret pour retrouver sa tirelire : 4 à 6 chiffres. null = pas de changement */
function tlCode(array $b): ?string {
    if (!isset($b['code']) || $b['code'] === '') return null;
    $c = (string) $b['code'];
    if (!preg_match('/^\d{4,6}$/', $c)) fail('Le code secret doit avoir de 4 à 6 chiffres.');
    return password_hash($c, PASSWORD_DEFAULT);
}
function tlToken(): string {
    $t = (string) (body()['t'] ?? '');
    if (!preg_match('/^[A-Za-z0-9]{24}$/', $t)) fail('Tirelire introuvable.', 404);
    return $t;
}
/* ouvre la tirelire du lien secret, applique $fn ($tl, $token), enregistre — le tout dans une transaction */
function tlUpdate(callable $fn, ?string $codeHash = null): void {
    $t = tlToken();
    $tl = dbTx(function () use ($t, $fn, $codeHash) {
        $tl = tlLoad($t, true);
        if (!$tl) fail('Tirelire introuvable.', 404);
        $tl = $fn($tl, $t);
        tlStore($t, $tl, false, $codeHash);
        return tlLoad($t);
    });
    reply(['tirelire' => tlPublic($tl)]);
}

$action = $_GET['action'] ?? '';

switch ($action) {
    case 'ping':
        reply(['lagriba' => true]);

    case 'get':
        reply(['site' => readPrivate(LIVE_FILE)]);

    case 'me':
        reply(['connecte' => isAdmin(), 'configure' => is_file(AUTH_FILE)]);

    case 'setup':
        requirePost();
        if (is_file(AUTH_FILE)) fail('Le mot de passe existe déjà.', 409);
        $p = (string) (body()['motDePasse'] ?? '');
        checkPassword($p);
        writePrivate(AUTH_FILE, ['hash' => password_hash($p, PASSWORD_DEFAULT)]);
        session_regenerate_id(true);
        $_SESSION['admin'] = true; $_SESSION['exp'] = time() + 4 * 3600;
        reply(['connecte' => true]);

    case 'cle':
        requirePost();
        throttle('cle', 30, 900);
        $auth = readPrivate(AUTH_FILE);
        $k = (string) (body()['cle'] ?? '');
        if (!$auth || empty($auth['cle']) || strlen($k) < 20 || !hash_equals((string) $auth['cle'], $k)) { usleep(400000); fail('Lien de modification invalide.', 401); }
        session_regenerate_id(true);
        $_SESSION['admin'] = true; $_SESSION['exp'] = time() + 30 * 24 * 3600;
        reply(['connecte' => true]);

    case 'login':
        requirePost();
        throttle('login', 10, 900);
        $auth = readPrivate(AUTH_FILE);
        if (!$auth) fail("Aucun mot de passe n'est encore créé.", 409);
        $p = (string) (body()['motDePasse'] ?? '');
        if (empty($auth['hash']) || !password_verify($p, (string) $auth['hash'])) { usleep(400000); fail('Mot de passe incorrect.', 401); }
        session_regenerate_id(true);
        $_SESSION['admin'] = true; $_SESSION['exp'] = time() + 4 * 3600;
        reply(['connecte' => true]);

    case 'logout':
        requirePost();
        $_SESSION = [];
        session_destroy();
        reply([]);

    case 'password':
        requirePost(); requireAdmin();
        $b = body();
        $auth = readPrivate(AUTH_FILE);
        if (!$auth || empty($auth['hash']) || !password_verify((string) ($b['ancien'] ?? ''), (string) $auth['hash'])) fail('Ancien mot de passe incorrect.', 401);
        checkPassword((string) ($b['nouveau'] ?? ''));
        writePrivate(AUTH_FILE, ['hash' => password_hash((string) $b['nouveau'], PASSWORD_DEFAULT)] + $auth);
        reply([]);

    case 'save':
        requirePost(); requireAdmin();
        $site = body()['site'] ?? null;
        if (!is_array($site)) fail('Contenu invalide.');
        if (strlen(json_encode($site)) > 2 * 1024 * 1024) fail('Contenu trop volumineux.');
        writePrivate(LIVE_FILE, $site);
        reply(['enregistre' => date('c')]);

    case 'reset':
        requirePost(); requireAdmin();
        if (is_file(LIVE_FILE)) unlink(LIVE_FILE);
        reply([]);

    case 'upload':
        requirePost(); requireAdmin();
        $f = $_FILES['fichier'] ?? null;
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            $err = $f['error'] ?? UPLOAD_ERR_NO_FILE;
            fail($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE
                ? "Fichier trop lourd pour l'hébergement (réglage upload_max_filesize)."
                : "Fichier non reçu.");
        }
        if ($f['size'] > MAX_UPLOAD) fail('Fichier trop lourd (250 Mo maximum).');
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) ?: '';
        if (!isset(ALLOWED[$mime])) fail('Format non accepté. Photos : JPG, PNG, WEBP, GIF, AVIF. Vidéos : MP4, WEBM, MOV.');
        if (!is_dir(UPLOAD_DIR)) mkdir(UPLOAD_DIR, 0755, true);
        $name = date('Ymd') . '-' . bin2hex(random_bytes(6)) . '.' . ALLOWED[$mime];
        if (!move_uploaded_file($f['tmp_name'], UPLOAD_DIR . '/' . $name)) fail("Impossible d'enregistrer le fichier (droits du dossier uploads).", 500);
        reply(['url' => 'uploads/' . $name, 'type' => strpos($mime, 'video/') === 0 ? 'video' : 'image']);

    case 'delete':
        requirePost(); requireAdmin();
        $url = (string) (body()['url'] ?? '');
        if (!preg_match('#^uploads/([\w-]+\.[a-z0-9]{2,5})$#', $url, $m)) fail('Adresse invalide.');
        $path = UPLOAD_DIR . '/' . $m[1];
        if (is_file($path)) unlink($path);
        reply([]);

    case 'config':
        requireAdmin();
        $c = config();
        $sk = (string) ($c['stripeSecret'] ?? '');
        reply(['stripe' => $sk !== '', 'stripeMode' => $sk === '' ? '' : (strpos($sk, '_live_') !== false ? 'live' : 'test'),
               'stripeFin' => $sk === '' ? '' : substr($sk, -4), 'notifEmail' => (string) ($c['notifEmail'] ?? '')]);

    case 'config-save':
        requirePost(); requireAdmin();
        $b = body(); $c = config();
        if (array_key_exists('stripeSecret', $b)) {
            $sk = trim((string) $b['stripeSecret']);
            if ($sk !== '' && !preg_match('/^(sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/', $sk)) fail('Clé secrète Stripe invalide (elle commence par sk_live_ ou sk_test_).');
            $c['stripeSecret'] = $sk;
        }
        if (array_key_exists('notifEmail', $b)) {
            $e = trim((string) $b['notifEmail']);
            if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) fail('Adresse e-mail invalide.');
            $c['notifEmail'] = $e;
        }
        writePrivate(CONFIG_FILE, $c);
        reply([]);

    case 'bless':
        requirePost();
        $b = body();
        if (!empty($b['site'])) reply([]); // piège à robots : on fait comme si tout allait bien
        throttle('bless', 8, 600);
        $d = [
            'id' => bin2hex(random_bytes(6)), 'date' => date('c'),
            'nom' => clean($b['nom'] ?? '', 120), 'mere' => clean($b['mere'] ?? '', 120),
            'type' => clean($b['type'] ?? '', 80), 'message' => clean($b['message'] ?? '', 2000),
            'telephone' => clean($b['telephone'] ?? '', 40), 'email' => clean($b['email'] ?? '', 160),
            'rappel' => !empty($b['rappel']), 'langue' => clean($b['langue'] ?? '', 2), 'traite' => false,
        ];
        if ($d['nom'] === '') fail('Indiquez au moins un prénom.');
        if ($d['rappel'] && $d['telephone'] === '') fail('Indiquez un numéro de téléphone pour être rappelé.');
        if ($d['email'] !== '' && !filter_var($d['email'], FILTER_VALIDATE_EMAIL)) fail('Adresse e-mail invalide.');
        if (empty($b['accord'])) fail('Merci d\'accepter la transmission de vos informations.');
        regAdd('demande', $d);
        notify('Nouvelle demande de bénédiction — ' . $d['nom'],
            "Prénom : {$d['nom']}\nFils/fille de : {$d['mere']}\nDemande : {$d['type']}\nMessage : {$d['message']}\n" .
            "Téléphone : {$d['telephone']}\nE-mail : {$d['email']}\nÀ rappeler : " . ($d['rappel'] ? 'oui' : 'non') . "\n");
        reply([]);

    case 'demandes':
        requireAdmin();
        reply(['demandes' => regList('demande')]);

    case 'demande-maj':
    case 'demande-suppr':
        requirePost(); requireAdmin();
        $id = (string) (body()['id'] ?? '');
        if ($action === 'demande-suppr') regDelete('demande', $id);
        else if ($d = regGet('demande', $id)) { $d['traite'] = !empty(body()['traite']); regUpdate('demande', $d); }
        reply([]);

    case 'pay-intent':
        requirePost();
        throttle('pay', 30, 600);
        $b = body();
        $cents = (int) round(((float) ($b['montant'] ?? 0)) * 100);
        if ($cents < 100) fail('Le paiement par carte commence à 1 €.');
        if ($cents > 10000000) fail('Montant trop élevé.');
        $pi = stripe('POST', 'payment_intents', [
            'amount' => $cents, 'currency' => 'eur',
            'automatic_payment_methods' => ['enabled' => 'true'],
            'description' => mb_substr('Don — ' . clean($b['projet'] ?? '', 80) . ' ' . clean($b['motif'] ?? '', 80), 0, 200),
            'metadata' => [
                'motif' => clean($b['motif'] ?? '', 200), 'projet' => clean($b['projetId'] ?? '', 40),
                'projet_nom' => clean($b['projet'] ?? '', 200), 'dedicace' => clean($b['dedicace'] ?? '', 400),
                'langue' => clean($b['langue'] ?? '', 2), 'tirelire' => preg_match('/^[A-Za-z0-9]{24}$/', (string) ($b['tirelire'] ?? '')) ? (string) $b['tirelire'] : '',
            ],
        ]);
        reply(['clientSecret' => $pi['client_secret'], 'id' => $pi['id']]);

    case 'pay-done':
        requirePost();
        throttle('paydone', 40, 600);
        $b = body();
        $id = (string) ($b['id'] ?? '');
        if (!preg_match('/^pi_[A-Za-z0-9]{8,}$/', $id)) fail('Paiement inconnu.');
        $pi = stripe('GET', 'payment_intents/' . $id);
        if (($pi['status'] ?? '') !== 'succeeded') reply(['statut' => $pi['status'] ?? 'inconnu']);
        if (regGet('don', $id)) reply(['statut' => 'succeeded', 'deja' => true]);
        $don = $b['donateur'] ?? [];
        $meta = $pi['metadata'] ?? [];
        $entry = [
            'id' => $id, 'date' => date('c', (int) ($pi['created'] ?? time())), 'montant' => ($pi['amount_received'] ?? $pi['amount']) / 100,
            'moyen' => (string) ($pi['payment_method_types'][0] ?? 'card'),
            'motif' => (string) ($meta['motif'] ?? ''), 'projet' => (string) ($meta['projet_nom'] ?? ''), 'dedicace' => (string) ($meta['dedicace'] ?? ''),
            'recu' => !empty($don['recu']),
            'nom' => clean($don['nom'] ?? '', 120), 'email' => clean($don['email'] ?? '', 160),
            'adresse' => clean($don['adresse'] ?? '', 300),
        ];
        $tk = (string) ($meta['tirelire'] ?? '');
        if ($tk !== '') {
            $entry['projet'] = trim('Tirelire quotidienne · ' . $entry['projet']);
            dbTx(function () use ($tk, $entry, $id) {
                $tl = tlLoad($tk, true);
                if ($tl && ($tl['etat'] ?? '') !== 'payee') {
                    $tl['etat'] = 'payee';
                    $tl['paiement'] = ['date' => date('c'), 'via' => 'carte', 'montant' => $entry['montant'], 'ref' => $id, 'verifie' => true];
                    tlStore($tk, $tl, false);
                }
            });
            $entry['tirelire'] = $tk;
        }
        regAdd('don', $entry);
        // la barre de progression du projet avance toute seule
        $pid = (string) ($meta['projet'] ?? '');
        if ($pid !== '') {
            $site = readPrivate(LIVE_FILE) ?: json_decode((string) file_get_contents(DATA_DIR . '/site.json'), true);
            foreach ($site['projets']['liste'] ?? [] as $i => $p) {
                if (($p['id'] ?? '') === $pid) $site['projets']['liste'][$i]['collecte'] = round(((float) ($p['collecte'] ?? 0)) + $entry['montant'], 2);
            }
            writePrivate(LIVE_FILE, $site);
        }
        notify('Nouveau don en ligne — ' . number_format($entry['montant'], 2, ',', ' ') . ' €',
            "Montant : {$entry['montant']} €\nProjet : {$entry['projet']}\nMotif : {$entry['motif']}\nDédicace : {$entry['dedicace']}\n" .
            "Reçu fiscal demandé : " . ($entry['recu'] ? 'oui' : 'non') . "\nNom : {$entry['nom']}\nE-mail : {$entry['email']}\nAdresse : {$entry['adresse']}\n");
        reply(['statut' => 'succeeded']);

    case 'tl-create':
        requirePost();
        throttle('tlcreate', 12, 3600);
        $b = body();
        $tl = tlSettings([
            'id' => strtoupper(substr(bin2hex(random_bytes(4)), 0, 6)), 'cree' => date('c'), 'debut' => tlDay($b['jour'] ?? ''),
            'nom' => '', 'piece' => 0.5, 'mode' => 'montant', 'objectif' => 0, 'dateFin' => '', 'projet' => '', 'heure' => '08:00',
            'tz' => 'Europe/Paris', 'langue' => 'fr', 'email' => '', 'telephone' => '', 'cycle' => 1, 'etat' => 'ouverte', 'pieces' => [], 'corrections' => [], 'historique' => [],
        ], $b);
        $hash = tlCode($b);
        if ($hash !== null && $tl['telephone'] === '') fail('Indiquez votre numéro de téléphone avec le code secret.');
        if ($hash === null && $tl['telephone'] !== '') fail('Choisissez un code secret de 4 chiffres pour protéger votre tirelire.');
        $t = '';
        $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
        for ($i = 0; $i < 24; $i++) $t .= $abc[random_int(0, strlen($abc) - 1)];
        $conf = config();
        if (empty($conf['siteUrl'])) {
            $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
            $conf['siteUrl'] = ($https ? 'https://' : 'http://') . preg_replace('/[^A-Za-z0-9.:-]/', '', (string) ($_SERVER['HTTP_HOST'] ?? '')) . rtrim(dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/')), '/\\');
            writePrivate(CONFIG_FILE, $conf);
        }
        if (tlCount() > 50000) fail('Trop de tirelires.', 503);
        dbTx(function () use ($t, $tl, $hash) { tlStore($t, $tl, true, $hash); });
        reply(['t' => $t, 'tirelire' => tlPublic(tlLoad($t))]);

    case 'tl-get':
        requirePost();
        throttle('tlget', 120, 600);
        tlUpdate(function ($tl) { return $tl; });

    case 'tl-coin':
        requirePost();
        throttle('tlcoin', 120, 600);
        tlUpdate(function ($tl, $t) {
            $b = body();
            if (($tl['etat'] ?? '') === 'payee') fail('Cette tirelire est déjà réglée : commencez-en une nouvelle.');
            if (count($tl['pieces']) >= 3000) fail('La tirelire est pleine.');
            $p = ['j' => tlDay($b['jour'] ?? ''), 'm' => tlMoney($b['montant'] ?? 0, 0.01, 5000),
                'k' => in_array($b['type'] ?? '', ['jour', 'plus', 'rattrapage'], true) ? $b['type'] : 'plus', 't' => date('c')];
            $p['id'] = pieceAdd($t, $tl, $p);   // inscrite pour toujours dans le journal
            $tl['pieces'][] = $p;
            return $tl;
        });

    case 'tl-fix':
        requirePost();
        tlUpdate(function ($tl, $t) {
            $i = (int) (body()['i'] ?? -1);
            if (($tl['etat'] ?? '') === 'payee') fail('Cette tirelire est déjà réglée.');
            if (!isset($tl['pieces'][$i])) fail('Pièce introuvable.');
            $p = array_splice($tl['pieces'], $i, 1)[0];
            if (!empty($p['id'])) pieceRetire($t, (int) $p['id']);  // reste visible dans le journal, marquée « retirée »
            $tl['corrections'][] = ['date' => date('c'), 'retire' => $p];
            return $tl;
        });

    case 'tl-set':
        requirePost();
        $b = body();
        $hash = tlCode($b);
        tlUpdate(function ($tl) use ($b, $hash) {
            $tl = tlSettings($tl, $b);
            if ($hash !== null && ($tl['telephone'] ?? '') === '') fail('Indiquez votre numéro de téléphone avec le code secret.');
            return $tl;
        }, $hash);

    case 'tl-find':
        requirePost();
        throttle('tlfind', 8, 900);
        $b = body();
        $k = tel9((string) ($b['telephone'] ?? ''));
        $code = (string) ($b['code'] ?? '');
        if ($k === '' || !preg_match('/^\d{4,6}$/', $code)) fail('Indiquez votre numéro de téléphone et votre code secret.');
        // au plus 10 essais par jour pour un même numéro, quel que soit l'appareil
        $f = sys_get_temp_dir() . '/lagriba_find_' . md5($k) . '.cnt';
        $n = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
        if (!$n || $n['t'] < time() - 86400) $n = ['t' => time(), 'n' => 0];
        if ($n['n'] >= 10) fail('Trop d\'essais pour ce numéro. Réessayez demain, ou demandez de l\'aide à la synagogue.', 429);
        $found = [];
        foreach (tlRows('tel9 = ?', [$k]) as $tl) {
            if ($tl['_hash'] !== '' && password_verify($code, $tl['_hash'])) {
                $found[] = ['t' => $tl['_token'], 'id' => $tl['id'], 'nom' => $tl['nom'] ?? '', 'cree' => $tl['cree'], 'etat' => $tl['etat'],
                    'total' => round(array_sum(array_column($tl['pieces'] ?? [], 'm')), 2), 'cycle' => $tl['cycle'] ?? 1];
            }
        }
        if (!$found) { $n['n']++; file_put_contents($f, json_encode($n)); fail('Aucune tirelire ne correspond à ce numéro et ce code.', 404); }
        reply(['tirelires' => $found]);

    case 'tl-journal':
        requirePost();
        throttle('tljournal', 120, 600);
        $t = tlToken();
        if (!tlLoad($t)) fail('Tirelire introuvable.', 404);
        reply(['pieces' => piecesOf($t)]);

    case 'tl-paid':
        requirePost();
        tlUpdate(function ($tl) {
            $via = body()['via'] ?? 'virement';
            $sum = array_sum(array_column($tl['pieces'], 'm'));
            $tl['etat'] = 'payee';
            $tl['paiement'] = ['date' => date('c'), 'via' => in_array($via, ['virement', 'allodons', 'autre'], true) ? $via : 'autre', 'montant' => round($sum, 2), 'verifie' => false];
            notify('Tirelire quotidienne réglée — ' . number_format($sum, 2, ',', ' ') . ' €',
                "Tirelire n° {$tl['id']} ({$tl['nom']})\nMontant : " . number_format($sum, 2, ',', ' ') . " €\nMoyen déclaré : {$tl['paiement']['via']}\n(à vérifier sur le compte bancaire)\n");
            return $tl;
        });

    case 'tl-new':
        requirePost();
        tlUpdate(function ($tl) {
            $sum = array_sum(array_column($tl['pieces'], 'm'));
            $tl['historique'][] = ['cycle' => $tl['cycle'], 'debut' => $tl['debut'], 'fin' => date('Y-m-d'), 'total' => round($sum, 2),
                'jours' => count(array_unique(array_column($tl['pieces'], 'j'))), 'paiement' => $tl['paiement'] ?? null];
            $tl['historique'] = array_slice($tl['historique'], -100);
            $tl['cycle']++; $tl['pieces'] = []; $tl['corrections'] = []; $tl['etat'] = 'ouverte'; unset($tl['paiement']);
            $tl['debut'] = tlDay(body()['jour'] ?? '');
            if ($tl['mode'] === 'date' && $tl['dateFin'] !== '' && $tl['dateFin'] <= $tl['debut']) $tl['dateFin'] = date('Y-m-d', strtotime($tl['debut'] . ' +30 days'));
            return $tl;
        });

    case 'tl-list':
        requireAdmin();
        $out = [];
        foreach (tlRows() as $tl) {
            $tl['t'] = $tl['_token'];
            unset($tl['_token'], $tl['_hash']);
            $tl['total'] = round(array_sum(array_column($tl['pieces'], 'm')), 2);
            $tl['jours'] = count(array_unique(array_column($tl['pieces'], 'j')));
            $tl['dernier'] = $tl['pieces'] ? end($tl['pieces'])['j'] : '';
            unset($tl['pieces'], $tl['corrections'], $tl['relance']);
            $out[] = $tl;
        }
        reply(['tirelires' => $out, 'base' => dbIsMysql() ? 'MySQL' : 'SQLite']);

    case 'tl-detail':
        requireAdmin();
        $t = (string) ($_GET['t'] ?? '');
        $tl = preg_match('/^[A-Za-z0-9]{24}$/', $t) ? tlLoad($t) : null;
        if (!$tl) fail('Tirelire introuvable.', 404);
        reply(['tirelire' => tlPublic($tl), 'pieces' => piecesOf($t), 'lien' => rtrim((string) (config()['siteUrl'] ?? ''), '/') . '/?tirelire=' . $t]);

    case 'tl-delete':
        requirePost(); requireAdmin();
        $t = (string) (body()['t'] ?? '');
        if (!preg_match('/^[A-Za-z0-9]{24}$/', $t)) fail('Tirelire introuvable.', 404);
        dbTx(function () use ($t) {
            db()->prepare('DELETE FROM pieces WHERE token = ?')->execute([$t]);
            db()->prepare('DELETE FROM tirelires WHERE token = ?')->execute([$t]);
        });
        reply([]);

    case 'tl-feed':
        requireAdmin();
        reply(['pieces' => piecesRecent((int) ($_GET['n'] ?? 60))]);

    case 'dons':
        requireAdmin();
        reply(['dons' => regList('don', 20000)]);

    default:
        fail('Action inconnue', 404);
}
