<?php
/* Lagriba — rappel quotidien par e-mail des tirelires personnelles.
 * Lancé chaque heure par une tâche planifiée de l'hébergement :  php /chemin/vers/rappels.php
 * Envoie le rappel à l'heure choisie par chaque donateur (dans son fuseau horaire),
 * seulement s'il n'a pas encore déposé sa pièce du jour. Ne s'ouvre pas depuis un navigateur. */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

const TL_FILE = __DIR__ . '/data/private/tirelires.php';
const CONF = __DIR__ . '/data/private/config.php';

function readPrivate(string $f) {
    if (!is_file($f)) return null;
    $raw = (string) file_get_contents($f);
    $p = strpos($raw, "\n");
    return $p === false ? null : json_decode(substr($raw, $p + 1), true);
}

$conf = readPrivate(CONF) ?: [];
$base = rtrim((string) ($conf['siteUrl'] ?? ''), '/');
if ($base === '') { fwrite(STDERR, "siteUrl manquant dans config.php\n"); exit(1); }
$host = parse_url($base, PHP_URL_HOST) ?: 'localhost';

$TXT = [
    'fr' => ['s' => 'Votre pièce du jour pour la tirelire', 'b' => "Bonjour %s,\n\nJour %d : il est temps de déposer votre pièce du jour (%s) dans votre tirelire.\nVotre tirelire contient déjà %s%s.\n\nDéposer ma pièce : %s\n\nTizkou lemitsvot !\n", 'of' => ' sur %s'],
    'en' => ['s' => 'Your coin of the day for the tzedakah box', 'b' => "Hello %s,\n\nDay %d: time to drop your coin of the day (%s) in your tzedakah box.\nYour box already holds %s%s.\n\nDrop my coin: %s\n\nTizku lemitzvot!\n", 'of' => ' of %s'],
    'he' => ['s' => 'המטבע היומי שלך לקופת הצדקה', 'b' => "שלום %s,\n\nיום %d: הגיע הזמן להכניס את המטבע היומי (%s) לקופה שלך.\nבקופה כבר %s%s.\n\nלהכנסת המטבע: %s\n\nתזכו למצוות!\n", 'of' => ' מתוך %s'],
];
$euro = function (float $n): string { return number_format($n, 2, ',', ' ') . ' €'; };

$lock = fopen(TL_FILE . '.lock', 'c');
flock($lock, LOCK_EX);
$all = readPrivate(TL_FILE) ?: [];
$sent = 0;
foreach ($all as $t => &$tl) {
    if (empty($tl['email']) || ($tl['etat'] ?? '') !== 'ouverte') continue;
    try { $now = new DateTime('now', new DateTimeZone($tl['tz'] ?? 'Europe/Paris')); } catch (Exception $e) { continue; }
    $today = $now->format('Y-m-d');
    if (($tl['relance'] ?? '') === $today) continue;
    if ((int) $now->format('G') !== (int) substr((string) ($tl['heure'] ?? '08:00'), 0, 2)) continue;
    $days = array_column($tl['pieces'] ?? [], 'j');
    if (in_array($today, $days, true)) continue;
    if (($tl['mode'] ?? '') === 'date' && !empty($tl['dateFin']) && $today > $tl['dateFin']) continue;
    $L = $TXT[$tl['langue'] ?? 'fr'] ?? $TXT['fr'];
    $sum = (float) array_sum(array_column($tl['pieces'] ?? [], 'm'));
    $day = (int) floor((strtotime($today) - strtotime((string) $tl['debut'])) / 86400) + 1;
    $goal = ($tl['mode'] ?? '') === 'montant' && !empty($tl['objectif']) ? sprintf($L['of'], $euro((float) $tl['objectif'])) : '';
    $body = sprintf($L['b'], $tl['nom'] ?: '', max(1, $day), $euro((float) $tl['piece']), $euro($sum), $goal, $base . '/?tirelire=' . $t . '&lang=' . ($tl['langue'] ?? 'fr'));
    $headers = "From: Lagriba <no-reply@$host>\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit";
    if (@mail($tl['email'], mb_encode_mimeheader($L['s'], 'UTF-8'), $body, $headers)) { $tl['relance'] = $today; $sent++; }
}
unset($tl);
if ($sent) {
    $json = json_encode($all, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    file_put_contents(TL_FILE . '.tmp', "<?php http_response_code(404); exit; ?>\n" . $json, LOCK_EX);
    rename(TL_FILE . '.tmp', TL_FILE);
}
flock($lock, LOCK_UN);
echo "Rappels envoyés : $sent\n";
