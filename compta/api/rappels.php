<?php
/* =====================================================================
   Compta Facile — rappels par e-mail.
   Chaque matin, une tâche planifiée (api/cron.php) lit les échéances de
   chaque compte (calculées par l'application à chaque enregistrement) et
   envoie UN seul e-mail récapitulatif : 7 jours avant, la veille, puis en
   cas de retard. Chaque rappel n'est envoyé qu'une fois par étape.
   ===================================================================== */
declare(strict_types=1);
if (!defined('COMPTA')) { http_response_code(404); exit; }

function aujourdhuiParis(): DateTimeImmutable { return new DateTimeImmutable('today', new DateTimeZone('Europe/Paris')); }
function joursAvant(string $date, DateTimeImmutable $auj): ?int {
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', substr($date, 0, 10), new DateTimeZone('Europe/Paris'));
    return $d ? (int)$auj->diff($d)->format('%r%a') : null;
}
function dateFr(string $date): string {
    $m = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    $t = strtotime($date); return $t ? (int)date('j', $t) . ' ' . $m[(int)date('n', $t) - 1] . ' ' . date('Y', $t) : $date;
}
function h(string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }

/** Liste des rappels à envoyer maintenant pour un compte (sans rien enregistrer) */
function rappelsDus(int $uid, array $data, DateTimeImmutable $auj, bool $test = false): array {
    $envoyes = [];
    foreach (q('SELECT cle, etape FROM compta_rappels_envoyes WHERE utilisateur_id = ?', [$uid])->fetchAll() as $e) $envoyes[$e['cle'] . '#' . $e['etape']] = true;
    $out = [];
    foreach (($data['rappels'] ?? []) as $r) {
        if (!is_array($r) || empty($r['id']) || empty($r['date']) || empty($r['titre'])) continue;
        $cle = mb_substr((string)$r['id'], 0, 190);
        if (($r['type'] ?? '') === 'factures') { $etape = 'factures'; $j = 0; }
        else {
            $j = joursAvant((string)$r['date'], $auj); if ($j === null) continue;
            $etape = $j < -30 ? null : ($j < 0 ? 'retard' : ($j <= 1 ? 'veille' : ($j <= 7 ? 'semaine' : null)));
            if ($test && $etape === null && $j <= 30) $etape = 'bientot';
        }
        if ($etape === null) continue;
        if (!$test && (isset($envoyes["$cle#$etape"]) || ($etape === 'semaine' && isset($envoyes["$cle#veille"])))) continue;
        $out[] = ['cle' => $cle, 'etape' => $etape, 'jours' => $j, 'date' => (string)$r['date'], 'titre' => (string)$r['titre'],
                  'entreprise' => (string)($r['entreprise'] ?? ''), 'detail' => (string)($r['detail'] ?? ''), 'ou' => (string)($r['ou'] ?? ''),
                  'lien' => preg_match('~^#/[a-z0-9?=&_./-]*$~i', (string)($r['lien'] ?? '')) ? (string)$r['lien'] : '#/declarations'];
    }
    // accord bancaire qui se termine
    try {
        foreach (q('SELECT id, banque, valide_jusqua FROM compta_banque_liens WHERE utilisateur_id = ?', [$uid])->fetchAll() as $l) {
            $j = joursAvant(substr($l['valide_jusqua'], 0, 10), $auj);
            if ($j === null || $j > 7 || $j < -30) continue;
            $etape = $j < 0 ? 'banque-expire' : 'banque-bientot'; $cle = 'banque|' . $l['id'];
            if (!$test && isset($envoyes["$cle#$etape"])) continue;
            $out[] = ['cle' => $cle, 'etape' => $etape, 'jours' => $j, 'date' => substr($l['valide_jusqua'], 0, 10), 'entreprise' => '',
                      'titre' => ($j < 0 ? 'Reconnecter ' : 'Renouveler l\'accès à ') . $l['banque'], 'ou' => '', 'lien' => '#/banque',
                      'detail' => $j < 0 ? 'L\'accord donné à votre banque a expiré : les opérations n\'arrivent plus. Deux minutes suffisent pour le renouveler.' : 'L\'accord donné à votre banque se termine bientôt. Renouvelez-le pour que les opérations continuent d\'arriver toutes seules.'];
        }
    } catch (Throwable $e) { /* tables bancaires absentes : rien */ }
    usort($out, fn($a, $b) => [$a['jours'], $a['date']] <=> [$b['jours'], $b['date']]);
    return $out;
}

/** Construit et envoie l'e-mail récapitulatif */
function envoyerRappels(string $email, array $items, bool $test = false): bool {
    $site = rtrim(SITE_URL, '/');
    $groupes = [
        'retard' => ['⚠️ En retard', '#c0392b'],
        'veille' => ['⏰ Aujourd\'hui ou demain', '#d35400'],
        'semaine' => ['📅 Dans les 7 prochains jours', '#b7791f'],
        'bientot' => ['🗓️ Dans les 30 prochains jours', '#2c5282'],
        'factures' => ['💶 Clients à relancer', '#2c5282'],
        'banque-expire' => ['🏦 Banque', '#c0392b'],
        'banque-bientot' => ['🏦 Banque', '#2c5282'],
    ];
    $nRetard = count(array_filter($items, fn($i) => in_array($i['etape'], ['retard', 'banque-expire'], true)));
    $proche = array_filter($items, fn($i) => in_array($i['etape'], ['veille', 'semaine'], true));
    $sujet = $test ? 'Compta Facile : e-mail de test des rappels'
        : ($nRetard ? "Compta Facile : $nRetard chose" . ($nRetard > 1 ? 's' : '') . ' en retard'
        : ($proche ? 'Compta Facile : ' . reset($proche)['titre'] . (count($proche) > 1 ? ' (+' . (count($proche) - 1) . ')' : '')
        : 'Compta Facile : vos rappels'));

    $txt = "Bonjour,\r\n\r\n" . ($test ? "Voici un exemple des rappels que vous recevrez.\r\n\r\n" : "Voici ce qui demande votre attention :\r\n\r\n");
    $html = '<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:600px;margin:0 auto;color:#1a2433">'
        . '<div style="background:#14304f;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0"><b style="font-size:18px">€ Compta Facile</b><br><span style="opacity:.8;font-size:13px">' . ($test ? 'E-mail de test des rappels' : 'Vos rappels') . '</span></div>'
        . '<div style="background:#fff;border:1px solid #e3e8ef;border-top:0;padding:20px 22px;border-radius:0 0 12px 12px">';
    if (!$items) {
        $txt .= "Rien à signaler pour le moment : tout est à jour.\r\n";
        $html .= '<p>✅ Rien à signaler pour le moment : tout est à jour.</p><p style="color:#5b6b7f;font-size:14px">Vous recevrez un e-mail 7 jours avant chaque déclaration, la veille, puis en cas de retard.</p>';
    }
    $dernier = null;
    foreach ($items as $i) {
        [$titreGroupe, $couleur] = $groupes[$i['etape']] ?? ['Rappels', '#2c5282'];
        if ($titreGroupe !== $dernier) { $html .= '<h3 style="margin:18px 0 8px;font-size:15px;color:' . $couleur . '">' . h($titreGroupe) . '</h3>'; $txt .= "== $titreGroupe ==\r\n"; $dernier = $titreGroupe; }
        $quand = $i['etape'] === 'factures' ? '' : ($i['jours'] < 0 ? 'depuis le ' . dateFr($i['date']) . ' (' . -$i['jours'] . ' j)' : ($i['jours'] === 0 ? 'aujourd\'hui' : ($i['jours'] === 1 ? 'demain' : 'le ' . dateFr($i['date']) . ' (dans ' . $i['jours'] . ' jours)')));
        $lien = $site . '/' . $i['lien'];
        $txt .= '- ' . $i['titre'] . ($i['entreprise'] ? ' — ' . $i['entreprise'] : '') . ($quand ? ' — ' . $quand : '') . "\r\n" . ($i['detail'] ? '  ' . $i['detail'] . "\r\n" : '') . ($i['ou'] ? '  Où : ' . $i['ou'] . "\r\n" : '') . "  $lien\r\n\r\n";
        $html .= '<div style="border:1px solid #e3e8ef;border-left:4px solid ' . $couleur . ';border-radius:8px;padding:12px 14px;margin-bottom:10px">'
            . '<b>' . h($i['titre']) . '</b>' . ($i['entreprise'] ? ' <span style="color:#5b6b7f;font-size:13px">· ' . h($i['entreprise']) . '</span>' : '')
            . ($quand ? '<div style="font-size:13px;color:' . $couleur . ';margin-top:2px">' . h($quand) . '</div>' : '')
            . ($i['detail'] ? '<div style="font-size:13px;color:#5b6b7f;margin-top:6px">' . h($i['detail']) . '</div>' : '')
            . ($i['ou'] ? '<div style="font-size:13px;margin-top:4px">Où déclarer : ' . h($i['ou']) . '</div>' : '')
            . '<a href="' . h($lien) . '" style="display:inline-block;margin-top:10px;background:#1f5fa8;color:#fff;text-decoration:none;padding:8px 14px;border-radius:8px;font-size:14px;font-weight:600">Ouvrir dans Compta Facile →</a></div>';
    }
    $txt .= "\r\nLes montants sont déjà calculés dans Compta Facile : il ne reste qu'à les recopier sur le site officiel, puis cliquer « C'est fait ».\r\n\r\nPour ne plus recevoir ces rappels : $site/#/compte\r\n";
    $html .= '<p style="font-size:13px;color:#5b6b7f;margin-top:18px">Les montants sont déjà calculés dans Compta Facile : il ne reste qu\'à les recopier sur le site officiel, puis cliquer « C\'est fait ».</p>'
        . '<p style="font-size:12px;color:#8a97a8;border-top:1px solid #e3e8ef;padding-top:10px;margin-top:16px">Vous recevez cet e-mail car les rappels sont activés sur votre compte. <a href="' . h($site) . '/#/compte" style="color:#8a97a8">Ne plus recevoir de rappels</a></p></div></div>';

    $b = 'cf' . bin2hex(random_bytes(8));
    $ent = 'From: Compta Facile <' . MAIL_FROM . ">\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=\"$b\"\r\nList-Unsubscribe: <$site/#/compte>";
    $corps = "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($txt))
        . "--$b\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode('<!DOCTYPE html><html><body style="background:#f2f5f9;padding:16px">' . $html . '</body></html>')) . "--$b--\r\n";
    if (defined('MAIL_TEST_DIR')) { // tests locaux : l'e-mail est écrit dans un fichier
        file_put_contents(MAIL_TEST_DIR . '/' . date('His') . '-' . preg_replace('/[^a-z0-9]/i', '_', $email) . '.eml', "To: $email\r\nSubject: $sujet\r\n$ent\r\n\r\n$corps");
        return true;
    }
    return @mail($email, '=?UTF-8?B?' . base64_encode($sujet) . '?=', $corps, $ent, '-f' . MAIL_FROM);
}

function actionsRappels(string $r): void {
    switch ($r) {
    /* Tâche planifiée du matin (uniquement en ligne de commande) */
    case 'rappels_cron': {
        if (PHP_SAPI !== 'cli') erreur('Action inconnue.', 404);
        $auj = aujourdhuiParis(); $stats = ['comptes' => 0, 'emails' => 0, 'rappels' => 0, 'erreurs' => 0];
        $ids = q('SELECT e.utilisateur_id, u.email FROM compta_espaces e JOIN compta_utilisateurs u ON u.id = e.utilisateur_id')->fetchAll();
        foreach ($ids as $u) {
            $stats['comptes']++;
            try {
                $row = q('SELECT donnees FROM compta_espaces WHERE utilisateur_id = ?', [$u['utilisateur_id']])->fetch();
                $data = json_decode((string)($row['donnees'] ?? ''), true);
                if (!is_array($data) || (($data['prefs']['rappels'] ?? true) === false)) continue;
                $items = rappelsDus((int)$u['utilisateur_id'], $data, $auj);
                if (!$items) continue;
                if (envoyerRappels($u['email'], $items)) {
                    $stats['emails']++; $stats['rappels'] += count($items);
                    foreach ($items as $i) q('REPLACE INTO compta_rappels_envoyes (utilisateur_id, cle, etape, envoye_le) VALUES (?, ?, ?, ?)', [$u['utilisateur_id'], $i['cle'], $i['etape'], maintenant()]);
                } else $stats['erreurs']++;
            } catch (Throwable $e) { $stats['erreurs']++; error_log('[compta] rappels : ' . $e->getMessage()); }
        }
        q('DELETE FROM compta_rappels_envoyes WHERE envoye_le < ?', [gmdate('Y-m-d H:i:s', time() - 400 * 86400)]);
        q("REPLACE INTO compta_meta (cle, valeur) VALUES ('rappels_dernier', ?)", [maintenant()]);
        repondre(['ok' => true, 'jour' => $auj->format('Y-m-d')] + $stats);
    }

    /* Envoie tout de suite un e-mail d'essai à l'utilisateur connecté */
    case 'rappels_test': {
        $s = connecte(); $uid = (int)$s['id'];
        limiter('rappels-test:' . $uid, 5, 60); noterEssai('rappels-test:' . $uid);
        $row = q('SELECT donnees FROM compta_espaces WHERE utilisateur_id = ?', [$uid])->fetch();
        $data = json_decode((string)($row['donnees'] ?? ''), true) ?: [];
        $items = rappelsDus($uid, $data, aujourdhuiParis(), true);
        $u = q('SELECT email FROM compta_utilisateurs WHERE id = ?', [$uid])->fetch();
        if (!envoyerRappels($u['email'], $items, true)) erreur('L\'e-mail n\'a pas pu partir. Réessayez plus tard.', 502);
        $m = q("SELECT valeur FROM compta_meta WHERE cle = 'rappels_dernier'")->fetch();
        repondre(['ok' => true, 'email' => $u['email'], 'rappels' => count($items), 'dernier_passage' => $m ? iso($m['valeur']) : null]);
    }

    default:
        erreur('Action inconnue.', 404);
    }
}
