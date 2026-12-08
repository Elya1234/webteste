<?php
// Mes Rendez-vous — assistant IA pour la version Hostinger.
// Découpe une grande tâche en petites étapes avec Claude (API Anthropic).
//
// La clé API n'est jamais dans le code : elle est enregistrée sur le serveur
// dans .ia-config.php (interdit en lecture par .htaccess), via le réglage de l'appli.
// Chaque appel demande le code d'accès, lui aussi rangé dans .ia-config.php.

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const CONFIG_FILE = __DIR__ . '/.ia-config.php';
const USAGE_FILE  = __DIR__ . '/.ia-usage.php';
const MODEL       = 'claude-opus-5-5';
const MAX_PER_DAY  = 40;   // appels IA par jour, en tout
const MAX_PER_HOUR = 15;   // appels IA par heure et par adresse
const MAX_BAD_CODE = 8;    // mauvais codes par heure et par adresse

function out($data, $status = 200) { http_response_code($status); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function fail($code, $status) { out(['ok' => false, 'error' => $code], $status); }

function config() {
  // Fichier PHP qui s'arrête tout de suite s'il est ouvert, suivi des réglages en JSON
  // (lu comme du texte : pas de cache PHP, donc une clé enregistrée sert tout de suite).
  $raw = is_file(CONFIG_FILE) ? file_get_contents(CONFIG_FILE) : '';
  $c = json_decode(preg_replace('/^<\?php exit; \?>/', '', (string)$raw), true);
  return is_array($c) ? $c : [];
}
function save_config($c) {
  $tmp = CONFIG_FILE . '.tmp';
  file_put_contents($tmp, '<?php exit; ?>' . json_encode($c), LOCK_EX);
  @chmod($tmp, 0600);
  rename($tmp, CONFIG_FILE);
}

// Compteurs (fichier PHP pour qu'il ne soit jamais lisible tel quel)
function with_usage($fn) {
  $fh = fopen(USAGE_FILE, 'c+');
  if (!$fh) return $fn([])[1];
  flock($fh, LOCK_EX);
  $raw = stream_get_contents($fh);
  $u = json_decode(preg_replace('/^<\?php exit; \?>/', '', $raw ?: ''), true) ?: [];
  $res = $fn($u);
  [$u, $ret] = $res;
  // nettoyage des vieilles entrées
  $hour = gmdate('YmdH');
  foreach (['ip', 'bad'] as $k) foreach (($u[$k] ?? []) as $key => $_) if (substr($key, 0, 10) !== $hour) unset($u[$k][$key]);
  ftruncate($fh, 0); rewind($fh);
  fwrite($fh, '<?php exit; ?>' . json_encode($u));
  flock($fh, LOCK_UN); fclose($fh);
  return $ret;
}
function ip_key() { return gmdate('YmdH') . '|' . substr(hash('sha256', $_SERVER['REMOTE_ADDR'] ?? ''), 0, 16); }

function check_code($given) {
  $c = config();
  $k = ip_key();
  $blocked = with_usage(function ($u) use ($k) { return [$u, ($u['bad'][$k] ?? 0) >= MAX_BAD_CODE]; });
  if ($blocked) fail('too_many_tries', 429);
  if (empty($c['code']) || !is_string($given) || !hash_equals($c['code'], $given)) {
    with_usage(function ($u) use ($k) { $u['bad'][$k] = ($u['bad'][$k] ?? 0) + 1; return [$u, null]; });
    fail('bad_code', 403);
  }
  return $c;
}

function anthropic($method, $path, $key, $body = null) {
  $ch = curl_init((getenv('IA_TEST_API') ?: 'https://api.anthropic.com') . $path);
  $headers = [
    'x-api-key: ' . $key,
    'anthropic-version: 2026-10-21',
    'content-type: application/json',
  ];
  if ($body !== null) {
    $headers[] = 'anthropic-beta: server-side-fallback-2026-07-01';
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
  }
  curl_setopt_array($ch, [
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_HTTPHEADER => $headers,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT => 120,
  ]);
  $raw = curl_exec($ch);
  $status = $raw === false ? 0 : curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  return [$status, $raw === false ? null : json_decode($raw, true)];
}

$action = $_GET['action'] ?? '';
if ($action === 'status') {
  $c = config();
  out(['ok' => true, 'ready' => !empty($c['code']), 'configured' => !empty($c['key'])]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('method', 405);
$in = json_decode(file_get_contents('php://input', false, null, 0, 20000), true);
if (!is_array($in)) fail('bad_request', 400);

// ---------- Réglage : enregistrer la clé API ----------
if ($action === 'setup') {
  $c = check_code($in['code'] ?? '');
  $key = trim((string)($in['key'] ?? ''));
  if ($key === '') out(['ok' => true, 'configured' => !empty($c['key'])]); // simple vérification du code
  if (!preg_match('/^sk-ant-[A-Za-z0-9_\-]{20,200}$/', $key)) fail('bad_key', 400);
  [$st] = anthropic('GET', '/v1/models/' . MODEL, $key);
  if ($st === 401 || $st === 403) fail('bad_key', 400);
  if ($st !== 200) fail('api_unreachable', 502);
  $c['key'] = $key;
  save_config($c);
  out(['ok' => true, 'configured' => true]);
}

// ---------- Découper une tâche ----------
if ($action === 'split') {
  $c = check_code($in['code'] ?? '');
  if (empty($c['key'])) fail('no_key', 409);

  $ok = with_usage(function ($u) {
    $day = gmdate('Ymd'); $k = ip_key();
    if (($u['day'] ?? '') !== $day) { $u['day'] = $day; $u['n'] = 0; }
    if ($u['n'] >= MAX_PER_DAY || ($u['ip'][$k] ?? 0) >= MAX_PER_HOUR) return [$u, false];
    $u['n']++; $u['ip'][$k] = ($u['ip'][$k] ?? 0) + 1;
    return [$u, true];
  });
  if (!$ok) fail('rate_limited', 429);

  $s = function ($v, $max) { return mb_substr(trim(preg_replace('/\s+/u', ' ', (string)$v)), 0, $max); };
  $list = function ($v) use ($s) { return array_values(array_filter(array_map(function ($x) use ($s) { return $s($x, 140); }, array_slice(is_array($v) ? $v : [], 0, 20)))); };
  $title = $s($in['title'] ?? '', 200);
  if ($title === '') fail('bad_request', 400);
  $notes = $s($in['notes'] ?? '', 2000);
  $deadline = preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['deadline'] ?? '') ? $in['deadline'] : '';
  $today = preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['today'] ?? '') ? $in['today'] : gmdate('Y-m-d');
  $existing = $list($in['existing'] ?? []);
  $done = $list($in['done'] ?? []);

  $prompt = "Tu aides une personne à s'organiser. Elle a une grande tâche à faire et ne sait pas par quoi commencer.\n"
    . "Tâche : $title\n"
    . "Détails : " . ($notes ?: 'aucun') . "\n"
    . "Date limite : " . ($deadline ?: 'aucune') . " (nous sommes le $today)\n"
    . "Étapes déjà notées : " . ($existing ? implode(' ; ', $existing) : 'aucune') . "\n"
    . "Étapes déjà faites : " . ($done ? implode(' ; ', $done) : 'aucune') . "\n\n"
    . "Découpe ce qu'il reste à faire en 3 à 8 petites étapes concrètes, chacune faisable en une seule fois.\n"
    . "Range-les en commençant par la plus simple et la plus rapide, pour se lancer facilement, tout en gardant l'ordre logique (une étape qui dépend d'une autre vient après).\n"
    . "Reprends les étapes déjà notées si elles sont utiles, sans répéter celles déjà faites.\n"
    . "Écris en français simple, chaque étape commence par un verbe (Appeler, Écrire, Acheter…), 80 caractères maximum.\n"
    . "\"icone\" = UN seul emoji qui représente la chose concrète (l'objet, le lieu ou l'action : 📞 appeler, 💶 payer, 🚗 voiture, 🏦 banque, 📄 papiers…) pour comprendre sans lire.\n"
    . "\"conseil\" = une ou deux phrases : par quoi commencer et pourquoi.\n"
    . "\"min\" = minutes estimées, \"niveau\" = 1 facile, 2 moyen, 3 difficile.";

  $schema = [
    'type' => 'object',
    'additionalProperties' => false,
    'required' => ['icone', 'conseil', 'etapes'],
    'properties' => [
      'icone' => ['type' => 'string'],
      'conseil' => ['type' => 'string'],
      'etapes' => ['type' => 'array', 'items' => [
        'type' => 'object',
        'additionalProperties' => false,
        'required' => ['icone', 't', 'min', 'niveau'],
        'properties' => [
          'icone' => ['type' => 'string'],
          't' => ['type' => 'string'],
          'min' => ['type' => 'integer'],
          'niveau' => ['type' => 'integer', 'enum' => [1, 2, 3]],
        ],
      ]],
    ],
  ];

  [$st, $res] = anthropic('POST', '/v1/messages', $c['key'], [
    'model' => MODEL,
    'max_tokens' => 8000,
    'output_config' => ['effort' => 'low', 'format' => ['type' => 'json_schema', 'schema' => $schema]],
    'fallbacks' => 'default',
    'messages' => [['role' => 'user', 'content' => $prompt]],
  ]);
  if ($st === 401 || $st === 403) fail('bad_key', 502);
  if ($st === 429 || $st === 529) fail('rate_limited', 429);
  if ($st === 400 && (($res['error']['message'] ?? '') !== '') && stripos($res['error']['message'], 'credit') !== false) fail('no_credit', 402);
  if ($st !== 200 || !is_array($res)) fail('api_error', 502);
  if (($res['stop_reason'] ?? '') === 'refusal') fail('refused', 422);
  $text = '';
  foreach ($res['content'] ?? [] as $b) if (($b['type'] ?? '') === 'text') $text .= $b['text'];
  $data = json_decode($text, true);
  if (!is_array($data)) fail('api_error', 502);
  out(['ok' => true, 'result' => $data]);
}

fail('unknown_action', 404);
