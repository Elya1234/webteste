<?php
// Crée un rendez-vous pour le calendrier de l'iPhone (fichier .ics) avec ses alarmes.
// Rien n'est enregistré sur le serveur : tout vient de l'adresse et repart aussitôt.

function p($k, $max = 300) {
    $v = isset($_GET[$k]) ? (string)$_GET[$k] : '';
    $v = preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/u', '', $v);
    return mb_substr($v, 0, $max, 'UTF-8');
}
function esc($s) {
    return str_replace(["\\", ";", ",", "\r\n", "\n", "\r"], ["\\\\", "\\;", "\\,", "\\n", "\\n", "\\n"], $s);
}
function fold($line) { // lignes de 75 octets max (norme iCalendar)
    $out = ''; $cur = '';
    foreach (preg_split('//u', $line, -1, PREG_SPLIT_NO_EMPTY) as $ch) {
        if (strlen($cur . $ch) > 74) { $out .= $cur . "\r\n "; $cur = ''; }
        $cur .= $ch;
    }
    return $out . $cur . "\r\n";
}

$start = p('s', 16);          // début en UTC : 20261216T130000Z
if (!preg_match('/^\d{8}T\d{6}Z$/', $start)) { http_response_code(400); exit('Date invalide'); }
$dur = max(5, min(1440, (int)(p('d', 5) ?: 60)));
$t = DateTime::createFromFormat('Ymd\THis\Z', $start, new DateTimeZone('UTC'));
if (!$t) { http_response_code(400); exit('Date invalide'); }
$end = (clone $t)->modify("+$dur minutes")->format('Ymd\THis\Z');
$title = p('t', 120) ?: 'Rendez-vous';
$uid = preg_replace('/[^a-zA-Z0-9-]/', '', p('u', 40)) ?: bin2hex(random_bytes(8));
$alarms = array_slice(array_filter(array_map('intval', explode(',', p('a', 40))), fn($m) => $m >= 0 && $m <= 10080), 0, 3);

$ics = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Mon cahier//FR\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\n";
$ics .= "BEGIN:VEVENT\r\n";
$ics .= "UID:$uid@mon-cahier\r\n";
$ics .= 'DTSTAMP:' . gmdate('Ymd\THis\Z') . "\r\n";
$ics .= "DTSTART:$start\r\nDTEND:$end\r\n";
$ics .= fold('SUMMARY:' . esc($title));
if (p('l') !== '') $ics .= fold('LOCATION:' . esc(p('l', 200)));
if (p('n') !== '') $ics .= fold('DESCRIPTION:' . esc(p('n', 1000)));
foreach ($alarms as $m) {
    $ics .= "BEGIN:VALARM\r\nACTION:DISPLAY\r\n";
    $ics .= fold('DESCRIPTION:' . esc($title));
    $ics .= ($m === 0 ? "TRIGGER:PT0M" : "TRIGGER:-PT{$m}M") . "\r\nEND:VALARM\r\n";
}
$ics .= "END:VEVENT\r\nEND:VCALENDAR\r\n";

header('Content-Type: text/calendar; charset=utf-8');
header('Content-Disposition: attachment; filename="rendez-vous.ics"');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
echo $ics;
