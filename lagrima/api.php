<?php
/* Lagrima — petite API pour l'administration (PHP 7.4+, aucun module particulier).
 *
 *  GET  ?action=ping            le site sait qu'il tourne sur un serveur PHP
 *  GET  ?action=get             contenu publié du site
 *  GET  ?action=me              état de la connexion administrateur
 *  POST ?action=setup           crée le mot de passe (seulement s'il n'existe pas encore)
 *  POST ?action=login|logout|password
 *  POST ?action=save            enregistre le contenu (connecté)
 *  POST ?action=reset           revient au contenu de départ (connecté)
 *  POST ?action=upload          envoie une photo / vidéo (connecté) -> uploads/
 *  POST ?action=delete          supprime un fichier de uploads/ (connecté)
 */
declare(strict_types=1);

const DATA_DIR    = __DIR__ . '/data';
const LIVE_FILE   = DATA_DIR . '/private/site.live.php';
const AUTH_FILE   = DATA_DIR . '/private/auth.php';
const UPLOAD_DIR  = __DIR__ . '/uploads';
const MAX_UPLOAD  = 250 * 1024 * 1024; // 250 Mo (la limite PHP de l'hébergeur s'applique aussi)
const ALLOWED = [
    'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'image/avif' => 'avif',
    'video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov', 'video/ogg' => 'ogv',
];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

session_name('lagrima_admin');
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
    $_SESSION['exp'] = time() + 4 * 3600;
}
function requirePost(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Méthode non autorisée', 405);
    // protection simple contre les requêtes venant d'un autre site
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = explode(':', (string) ($_SERVER['HTTP_HOST'] ?? ''))[0];
    if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== $host) fail('Origine refusée', 403);
}
function throttle(): void {
    $f = sys_get_temp_dir() . '/lagrima_' . md5($_SERVER['REMOTE_ADDR'] ?? '') . '.cnt';
    $d = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
    if (!$d || $d['t'] < time() - 900) $d = ['t' => time(), 'n' => 0];
    $d['n']++;
    file_put_contents($f, json_encode($d));
    if ($d['n'] > 10) fail('Trop de tentatives. Réessayez dans 15 minutes.', 429);
}
function checkPassword(string $p): void {
    if (mb_strlen($p) < 8) fail('Le mot de passe doit faire au moins 8 caractères.');
}

$action = $_GET['action'] ?? '';

switch ($action) {
    case 'ping':
        reply(['lagrima' => true]);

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

    case 'login':
        requirePost();
        throttle();
        $auth = readPrivate(AUTH_FILE);
        if (!$auth) fail("Aucun mot de passe n'est encore créé.", 409);
        $p = (string) (body()['motDePasse'] ?? '');
        if (!password_verify($p, $auth['hash'])) { usleep(400000); fail('Mot de passe incorrect.', 401); }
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
        if (!$auth || !password_verify((string) ($b['ancien'] ?? ''), $auth['hash'])) fail('Ancien mot de passe incorrect.', 401);
        checkPassword((string) ($b['nouveau'] ?? ''));
        writePrivate(AUTH_FILE, ['hash' => password_hash((string) $b['nouveau'], PASSWORD_DEFAULT)]);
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

    default:
        fail('Action inconnue', 404);
}
