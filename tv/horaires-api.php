<?php
/*
 * Feuille des horaires déposée depuis l'administration (PDF lu dans le téléphone).
 * GET            : { ok, schedule, updated }   (?what=stamp : { ok, updated } seulement)
 * POST text/plain: { code, schedule: { source, days: [...] } }
 * Le code administrateur est vérifié par la base Google (même code pour tout).
 */
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');

$FILE = __DIR__ . '/horaires-admin.json';
$GOOGLE = 'https://script.google.com/macros/s/AKfycbxfsUIHwUQCGC3oQvioq3IJFXLBZQHobTr0K2SOBB-LliZ7ZisnSNGuMlHQnEep_Lswdw/exec';

function out($o) { echo json_encode($o, JSON_UNESCAPED_UNICODE); exit; }

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') exit;

if ($method !== 'POST') {
  $s = is_file($FILE) ? json_decode((string) file_get_contents($FILE), true) : null;
  $updated = is_array($s) ? ($s['updated'] ?? '') : '';
  if (($_GET['what'] ?? '') === 'stamp') out(['ok' => true, 'updated' => $updated]);
  out(['ok' => true, 'schedule' => is_array($s) ? ($s['schedule'] ?? null) : null, 'updated' => $updated]);
}

$raw = (string) file_get_contents('php://input');
if (strlen($raw) > 400000) out(['ok' => false, 'error' => 'Feuille des horaires trop longue.']);
$b = json_decode($raw, true);
if (!is_array($b) || !isset($b['schedule']['days']) || !is_array($b['schedule']['days'])) out(['ok' => false, 'error' => 'Requête invalide']);

// vérification du code par la base Google (le 302 de Google est suivi en GET, comme il faut)
$chk = null;
for ($try = 0; $try < 3 && !is_array($chk); $try++) {
  if ($try) sleep(2);
  $ch = curl_init($GOOGLE);
  curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => json_encode(['action' => 'check', 'code' => (string) ($b['code'] ?? '')]),
    CURLOPT_HTTPHEADER => ['Content-Type: text/plain'],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_TIMEOUT => 25,
  ]);
  $res = curl_exec($ch);
  curl_close($ch);
  $chk = json_decode((string) $res, true);
}
if (!is_array($chk)) out(['ok' => false, 'error' => 'Vérification du code impossible, réessayez.']);
if (empty($chk['ok'])) out(['ok' => false, 'error' => $chk['error'] ?? 'Code incorrect.']);

// on ne garde que des jours bien formés
$days = [];
foreach ($b['schedule']['days'] as $d) {
  if (is_array($d) && isset($d['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $d['date'])) $days[] = $d;
  if (count($days) >= 500) break;
}
if (!$days) out(['ok' => false, 'error' => 'Aucun jour dans la feuille.']);
usort($days, function ($x, $y) { return strcmp($x['date'], $y['date']); });

$updated = gmdate('Y-m-d\TH:i:s\Z');
$data = ['updated' => $updated, 'schedule' => ['source' => (string) ($b['schedule']['source'] ?? ''), 'days' => $days]];
$tmp = $FILE . '.tmp';
if (file_put_contents($tmp, json_encode($data, JSON_UNESCAPED_UNICODE), LOCK_EX) === false || !rename($tmp, $FILE)) {
  out(['ok' => false, 'error' => 'Enregistrement impossible sur le serveur.']);
}
out(['ok' => true, 'updated' => $updated]);
