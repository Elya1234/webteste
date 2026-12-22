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
 */
declare(strict_types=1);

const DATA_DIR    = __DIR__ . '/data';
const LIVE_FILE   = DATA_DIR . '/private/site.live.php';
const AUTH_FILE   = DATA_DIR . '/private/auth.php';
const CONFIG_FILE = DATA_DIR . '/private/config.php';
const BLESS_FILE  = DATA_DIR . '/private/demandes.php';
const DONS_FILE   = DATA_DIR . '/private/dons.php';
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
function appendPrivate(string $file, array $entry, int $keep = 5000): void {
    $list = readPrivate($file) ?: [];
    array_unshift($list, $entry);
    writePrivate($file, array_slice($list, 0, $keep));
}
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
        appendPrivate(BLESS_FILE, $d);
        notify('Nouvelle demande de bénédiction — ' . $d['nom'],
            "Prénom : {$d['nom']}\nFils/fille de : {$d['mere']}\nDemande : {$d['type']}\nMessage : {$d['message']}\n" .
            "Téléphone : {$d['telephone']}\nE-mail : {$d['email']}\nÀ rappeler : " . ($d['rappel'] ? 'oui' : 'non') . "\n");
        reply([]);

    case 'demandes':
        requireAdmin();
        reply(['demandes' => readPrivate(BLESS_FILE) ?: []]);

    case 'demande-maj':
    case 'demande-suppr':
        requirePost(); requireAdmin();
        $id = (string) (body()['id'] ?? '');
        $list = readPrivate(BLESS_FILE) ?: [];
        $out = [];
        foreach ($list as $d) {
            if (($d['id'] ?? '') === $id) {
                if ($action === 'demande-suppr') continue;
                $d['traite'] = !empty(body()['traite']);
            }
            $out[] = $d;
        }
        writePrivate(BLESS_FILE, $out);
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
                'langue' => clean($b['langue'] ?? '', 2),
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
        $dons = readPrivate(DONS_FILE) ?: [];
        foreach ($dons as $d) if (($d['id'] ?? '') === $id) reply(['statut' => 'succeeded', 'deja' => true]);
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
        appendPrivate(DONS_FILE, $entry, 20000);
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

    case 'dons':
        requireAdmin();
        reply(['dons' => readPrivate(DONS_FILE) ?: []]);

    default:
        fail('Action inconnue', 404);
}
