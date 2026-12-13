<?php
/* =====================================================================
   Compta Facile — connexion bancaire (Enable Banking, accès DSP2 agréé)
   et connexion d'un nouvel appareil par code.

   Chaque utilisateur branche SA propre application Enable Banking
   (identifiant + clé privée). La clé est chiffrée dans la base avec le
   secret du serveur (APP_SECRET dans config.php) : elle n'est jamais
   renvoyée au navigateur. Les identifiants bancaires, eux, ne passent
   jamais par ce serveur : l'utilisateur s'authentifie sur le site de sa
   banque, qui renvoie seulement une autorisation de lecture.
   ===================================================================== */
declare(strict_types=1);
if (!defined('COMPTA')) { http_response_code(404); exit; }

const EB_DUREE_MAX = 180 * 86400;   // durée maximale d'une autorisation bancaire
const EB_PAGES_MAX = 30;            // pages de transactions lues au plus par compte

function ebApi(): string { return defined('EB_API') ? rtrim(EB_API, '/') : 'https://api.enablebanking.com'; }
function urlRetourBanque(): string { return rtrim(SITE_URL, '/') . '/api/retour.php'; }

/* ---------- Chiffrement de la clé privée ---------- */
function secretServeur(): string {
    if (defined('APP_SECRET') && strlen(APP_SECRET) >= 32) return hash('sha256', APP_SECRET, true);
    return hash('sha256', 'compta-facile|' . DB_NAME . '|' . DB_PASS, true); // à défaut, dérivé de la configuration
}
function chiffrer(string $clair): string {
    $iv = random_bytes(12); $tag = '';
    $ct = openssl_encrypt($clair, 'aes-256-gcm', secretServeur(), OPENSSL_RAW_DATA, $iv, $tag);
    return base64_encode($iv . $tag . $ct);
}
function dechiffrer(string $b64): ?string {
    $b = base64_decode($b64, true); if ($b === false || strlen($b) < 29) return null;
    $r = openssl_decrypt(substr($b, 28), 'aes-256-gcm', secretServeur(), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16));
    return $r === false ? null : $r;
}

/* ---------- Appels à Enable Banking ---------- */
function b64url(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function jwtBanque(string $appId, string $pem): string {
    $iat = time();
    $h = b64url(json_encode(['typ' => 'JWT', 'alg' => 'RS256', 'kid' => $appId]));
    $c = b64url(json_encode(['iss' => 'enablebanking.com', 'aud' => 'api.enablebanking.com', 'iat' => $iat, 'exp' => $iat + 3600]));
    $k = openssl_pkey_get_private($pem);
    if (!$k) erreur('La clé privée Enable Banking est illisible.', 400);
    $sig = '';
    if (!openssl_sign("$h.$c", $sig, $k, OPENSSL_ALGO_SHA256)) erreur('Signature impossible avec cette clé.', 400);
    return "$h.$c." . b64url($sig);
}
/** @return array{0:int,1:array} code HTTP et réponse JSON */
function eb(string $methode, string $chemin, string $appId, string $pem, ?array $corps = null): array {
    $ch = curl_init(ebApi() . $chemin);
    $hdr = ['Authorization: Bearer ' . jwtBanque($appId, $pem), 'Accept: application/json'];
    if ($corps !== null) { $hdr[] = 'Content-Type: application/json'; curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($corps, JSON_UNESCAPED_SLASHES)); }
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $methode, CURLOPT_HTTPHEADER => $hdr, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 40, CURLOPT_CONNECTTIMEOUT => 10]);
    $rep = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($rep === false) { error_log('[compta] Enable Banking injoignable : ' . $err); erreur('Le service bancaire ne répond pas. Réessayez dans un instant.', 502); }
    $j = json_decode((string)$rep, true);
    return [$code, is_array($j) ? $j : []];
}
function messageEb(array $j): string {
    $m = $j['message'] ?? ($j['detail'] ?? ($j['error'] ?? ''));
    if (is_array($m)) $m = json_encode($m, JSON_UNESCAPED_UNICODE);
    return mb_substr((string)$m, 0, 300);
}
/** Identifiants Enable Banking de l'utilisateur (ou erreur) */
function clesBanque(int $uid): array {
    $c = q('SELECT app_id, cle_chiffree FROM compta_banque_cles WHERE utilisateur_id = ?', [$uid])->fetch();
    if (!$c) erreur('La connexion bancaire n\'est pas encore activée sur votre compte.', 409, ['a_configurer' => true]);
    $pem = dechiffrer($c['cle_chiffree']);
    if ($pem === null) erreur('Clé bancaire illisible : réenregistrez votre fichier de clé.', 409, ['a_configurer' => true]);
    return [$c['app_id'], $pem];
}
/** Normalise les comptes renvoyés par une session */
function comptesSession(array $s): array {
    $out = [];
    foreach (($s['accounts'] ?? []) as $a) {
        if (is_string($a)) { $out[] = ['uid' => $a, 'iban' => null, 'nom' => null, 'devise' => null]; continue; }
        if (!is_array($a) || empty($a['uid'])) continue;
        $out[] = [
            'uid' => (string)$a['uid'],
            'iban' => $a['account_id']['iban'] ?? null,
            'nom' => $a['name'] ?? ($a['details'] ?? ($a['product'] ?? null)),
            'devise' => $a['currency'] ?? null,
        ];
        $out[count($out) - 1]['cle'] = cleCompte($out[count($out) - 1]);
    }
    return $out;
}
/** Clé stable d'un compte : l'IBAN (l'identifiant technique change à chaque renouvellement de l'accord) */
function cleCompte(array $c): string {
    $iban = strtoupper(preg_replace('/\s+/', '', (string)($c['iban'] ?? '')));
    return $iban !== '' ? $iban : (string)$c['uid'];
}
/** Transforme une transaction Enable Banking en ligne simple */
function ligneTransaction(array $t, string $uidCompte): ?array {
    if (($t['status'] ?? 'BOOK') !== 'BOOK') return null; // les opérations en attente arriveront une fois comptabilisées
    $mt = (float)($t['transaction_amount']['amount'] ?? 0);
    if ($mt == 0.0) return null;
    $credit = ($t['credit_debit_indicator'] ?? 'DBIT') === 'CRDT';
    $date = dt($t['booking_date'] ?? null) ?? dt($t['value_date'] ?? null) ?? dt($t['transaction_date'] ?? null);
    if (!$date) return null;
    $info = $t['remittance_information'] ?? [];
    $libelle = trim(preg_replace('/\s+/', ' ', is_array($info) ? implode(' ', array_filter($info, 'is_string')) : (string)$info));
    $tiers = $credit ? ($t['debtor']['name'] ?? '') : ($t['creditor']['name'] ?? '');
    if ($libelle === '') $libelle = $tiers ?: (string)($t['bank_transaction_code']['description'] ?? 'Opération bancaire');
    $id = $t['entry_reference'] ?? ($t['transaction_id'] ?? null);
    if (!$id) $id = substr(sha1($uidCompte . '|' . $date . '|' . $mt . '|' . ($credit ? 'C' : 'D') . '|' . $libelle), 0, 24);
    return [
        'id' => mb_substr($uidCompte . ':' . $id, 0, 160),
        'compte' => $uidCompte,
        'date' => $date,
        'montant' => round($credit ? abs($mt) : -abs($mt), 2),
        'libelle' => mb_substr($libelle, 0, 250),
        'tiers' => mb_substr((string)$tiers, 0, 120),
        'code' => (string)($t['bank_transaction_code']['description'] ?? ($t['bank_transaction_code']['code'] ?? '')),
    ];
}

/* ---------- Actions ---------- */
function actionsBanque(string $r): void {
    switch ($r) {

    /* État de la connexion bancaire du compte */
    case 'banque_etat': {
        $s = connecte(); $uid = (int)$s['id'];
        $c = q('SELECT app_id, app_nom, cree_le FROM compta_banque_cles WHERE utilisateur_id = ?', [$uid])->fetch();
        $liens = q('SELECT id, banque, pays, type_psu, comptes, valide_jusqua, derniere_synchro, cree_le FROM compta_banque_liens WHERE utilisateur_id = ? ORDER BY id', [$uid])->fetchAll();
        repondre([
            'configure' => (bool)$c,
            'application' => $c ? ['id' => $c['app_id'], 'nom' => $c['app_nom'], 'depuis' => iso($c['cree_le'])] : null,
            'url_retour' => urlRetourBanque(),
            'liens' => array_map(fn($l) => [
                'id' => (int)$l['id'], 'banque' => $l['banque'], 'pays' => $l['pays'], 'type' => $l['type_psu'],
                'comptes' => array_map(fn($c) => $c + ['cle' => cleCompte($c)], json_decode($l['comptes'] ?: '[]', true) ?: []),
                'valide_jusqua' => iso($l['valide_jusqua']), 'derniere_synchro' => iso($l['derniere_synchro']), 'cree_le' => iso($l['cree_le']),
                'expire' => strtotime($l['valide_jusqua'] . ' UTC') < time(),
            ], $liens),
        ]);
    }

    /* Enregistre l'application Enable Banking de l'utilisateur (identifiant + clé privée) */
    case 'banque_config': {
        $s = connecte(); $uid = (int)$s['id']; $d = entree();
        limiter('banque-config:' . $uid, 10, 15); noterEssai('banque-config:' . $uid);
        $app = strtolower(trim((string)($d['app_id'] ?? '')));
        $pem = trim((string)($d['cle'] ?? ''));
        if (!preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/', $app)) erreur('Identifiant d\'application invalide : c\'est le nom du fichier .pem (ex. aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee).');
        if (!str_contains($pem, 'PRIVATE KEY') || strlen($pem) > 10000 || !openssl_pkey_get_private($pem)) erreur('Ce fichier n\'est pas une clé privée valide. Choisissez le fichier .pem téléchargé lors de la création de l\'application.');
        [$code, $j] = eb('GET', '/application', $app, $pem);
        if ($code === 401 || $code === 403) erreur('Enable Banking refuse cette clé : vérifiez que le fichier correspond bien à cette application.', 400);
        if ($code !== 200) erreur('Enable Banking a répondu : ' . (messageEb($j) ?: "erreur $code"), 400);
        $nom = txt($j['name'] ?? null, 190);
        q('REPLACE INTO compta_banque_cles (utilisateur_id, app_id, cle_chiffree, app_nom, cree_le) VALUES (?, ?, ?, ?, ?)', [$uid, $app, chiffrer($pem), $nom, maintenant()]);
        $redir = $j['redirect_urls'] ?? [];
        repondre(['ok' => true, 'application' => ['id' => $app, 'nom' => $nom, 'environnement' => $j['environment'] ?? null, 'actif' => $j['active'] ?? null],
                  'url_retour_ok' => is_array($redir) ? in_array(urlRetourBanque(), $redir, true) : null, 'url_retour' => urlRetourBanque()]);
    }

    case 'banque_oublier_config': {
        $s = connecte(); $uid = (int)$s['id'];
        q('DELETE FROM compta_banque_liens WHERE utilisateur_id = ?', [$uid]);
        q('DELETE FROM compta_banque_cles WHERE utilisateur_id = ?', [$uid]);
        repondre(['ok' => true]);
    }

    /* Liste des banques d'un pays */
    case 'banque_liste': {
        $s = connecte(); [$app, $pem] = clesBanque((int)$s['id']);
        $pays = strtoupper(substr((string)($_GET['pays'] ?? 'FR'), 0, 2));
        if (!preg_match('/^[A-Z]{2}$/', $pays)) $pays = 'FR';
        [$code, $j] = eb('GET', '/aspsps?country=' . $pays, $app, $pem);
        if ($code !== 200) erreur('Liste des banques indisponible : ' . (messageEb($j) ?: "erreur $code"), 502);
        $out = [];
        foreach (($j['aspsps'] ?? []) as $a) {
            $out[] = ['nom' => (string)($a['name'] ?? ''), 'pays' => (string)($a['country'] ?? $pays), 'logo' => (string)($a['logo'] ?? ''),
                      'types' => $a['psu_types'] ?? ['personal'], 'duree' => (int)($a['maximum_consent_validity'] ?? 0), 'beta' => (bool)($a['beta'] ?? false)];
        }
        usort($out, fn($x, $y) => strcasecmp($x['nom'], $y['nom']));
        repondre(['banques' => $out]);
    }

    /* Démarre l'autorisation : renvoie l'adresse du site de la banque */
    case 'banque_lier': {
        $s = connecte(); $uid = (int)$s['id']; [$app, $pem] = clesBanque($uid); $d = entree();
        limiter('banque-lier:' . $uid, 20, 60); noterEssai('banque-lier:' . $uid);
        $banque = txt($d['banque'] ?? null, 190); $pays = strtoupper((string)($d['pays'] ?? 'FR'));
        $type = ($d['type'] ?? 'business') === 'personal' ? 'personal' : 'business';
        if (!$banque || !preg_match('/^[A-Z]{2}$/', $pays)) erreur('Choisissez une banque.');
        $duree = (int)($d['duree'] ?? 0); $duree = $duree > 0 ? min($duree, EB_DUREE_MAX) : 90 * 86400;
        $etat = jeton();
        q('DELETE FROM compta_banque_attentes WHERE cree_le < ?', [gmdate('Y-m-d H:i:s', time() - 3600)]);
        q('INSERT INTO compta_banque_attentes (etat_hash, utilisateur_id, banque, pays, type_psu, cree_le) VALUES (?, ?, ?, ?, ?, ?)', [hash('sha256', $etat), $uid, $banque, $pays, $type, maintenant()]);
        [$code, $j] = eb('POST', '/auth', $app, $pem, [
            'access' => ['valid_until' => gmdate('Y-m-d\TH:i:s\Z', time() + $duree - 300)],
            'aspsp' => ['name' => $banque, 'country' => $pays],
            'state' => $etat,
            'redirect_url' => urlRetourBanque(),
            'psu_type' => $type,
        ]);
        if ($code !== 200 || empty($j['url'])) {
            $m = messageEb($j);
            if (stripos($m, 'redirect') !== false) erreur('Adresse de retour non autorisée : ajoutez ' . urlRetourBanque() . ' dans les « Redirect URLs » de votre application Enable Banking.', 400);
            erreur('La banque n\'a pas pu être contactée : ' . ($m ?: "erreur $code"), 502);
        }
        repondre(['url' => $j['url']]);
    }

    /* Retour du site de la banque (navigateur) : on crée la session puis on revient dans l'application */
    case 'banque_retour': {
        $aller = function (string $q): void {
            header('Content-Type: text/html; charset=utf-8');
            header('Location: ' . rtrim(SITE_URL, '/') . '/#/banque?' . $q, true, 302);
            exit;
        };
        $etat = (string)($_GET['state'] ?? '');
        $att = $etat !== '' ? q('SELECT * FROM compta_banque_attentes WHERE etat_hash = ? AND cree_le > ?', [hash('sha256', $etat), gmdate('Y-m-d H:i:s', time() - 3600)])->fetch() : null;
        if (!$att) $aller('lien=erreur&msg=' . rawurlencode('Autorisation expirée ou inconnue : recommencez la connexion.'));
        q('DELETE FROM compta_banque_attentes WHERE etat_hash = ?', [$att['etat_hash']]);
        if (!empty($_GET['error'])) $aller('lien=erreur&msg=' . rawurlencode('La banque a refusé ou vous avez annulé : ' . mb_substr((string)($_GET['error_description'] ?? $_GET['error']), 0, 200)));
        $codeAuth = (string)($_GET['code'] ?? '');
        if ($codeAuth === '') $aller('lien=erreur&msg=' . rawurlencode('Réponse de la banque incomplète.'));
        $uid = (int)$att['utilisateur_id'];
        $c = q('SELECT app_id, cle_chiffree FROM compta_banque_cles WHERE utilisateur_id = ?', [$uid])->fetch();
        $pem = $c ? dechiffrer($c['cle_chiffree']) : null;
        if (!$pem) $aller('lien=erreur&msg=' . rawurlencode('Connexion bancaire non activée.'));
        [$code, $j] = eb('POST', '/sessions', $c['app_id'], $pem, ['code' => $codeAuth]);
        if ($code !== 200 || empty($j['session_id'])) $aller('lien=erreur&msg=' . rawurlencode('Session bancaire refusée : ' . (messageEb($j) ?: "erreur $code")));
        $comptes = comptesSession($j);
        if (!$comptes) $aller('lien=erreur&msg=' . rawurlencode('Aucun compte partagé par la banque.'));
        $jusqua = $j['access']['valid_until'] ?? null;
        $jusqua = $jusqua ? gmdate('Y-m-d H:i:s', strtotime((string)$jusqua)) : gmdate('Y-m-d H:i:s', time() + 90 * 86400);
        q('INSERT INTO compta_banque_liens (utilisateur_id, session_id, banque, pays, type_psu, comptes, valide_jusqua, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [$uid, (string)$j['session_id'], $att['banque'], $att['pays'], $att['type_psu'], json_encode($comptes, JSON_UNESCAPED_UNICODE), $jusqua, maintenant()]);
        $aller('lien=ok&id=' . (int)db()->lastInsertId() . '&n=' . count($comptes));
    }

    /* Lit les nouvelles transactions et les soldes de tous les comptes reliés */
    case 'banque_synchro': {
        $s = connecte(); $uid = (int)$s['id']; [$app, $pem] = clesBanque($uid); $d = entree();
        limiter('banque-synchro:' . $uid, 60, 60); noterEssai('banque-synchro:' . $uid);
        $seul = isset($d['lien']) ? (int)$d['lien'] : null;
        $depuisDemande = dt($d['depuis'] ?? null);
        $liens = q('SELECT * FROM compta_banque_liens WHERE utilisateur_id = ?' . ($seul ? ' AND id = ' . $seul : ''), [$uid])->fetchAll();
        $tx = []; $soldes = []; $erreurs = [];
        foreach ($liens as $l) {
            if (strtotime($l['valide_jusqua'] . ' UTC') < time()) { $erreurs[] = ['lien' => (int)$l['id'], 'banque' => $l['banque'], 'expire' => true, 'message' => 'Autorisation expirée : reconnectez ' . $l['banque'] . '.']; continue; }
            $depuis = $depuisDemande ?: ($l['derniere_synchro'] ? gmdate('Y-m-d', strtotime($l['derniere_synchro'] . ' UTC') - 10 * 86400) : gmdate('Y-m-d', time() - 365 * 86400));
            $okLien = true;
            foreach ((json_decode($l['comptes'] ?: '[]', true) ?: []) as $cpt) {
                $uidC = (string)$cpt['uid']; $cleC = cleCompte($cpt); $cle = null;
                for ($p = 0; $p < EB_PAGES_MAX; $p++) {
                    $qs = '?date_from=' . $depuis . ($cle ? '&continuation_key=' . rawurlencode($cle) : '');
                    [$code, $j] = eb('GET', '/accounts/' . rawurlencode($uidC) . '/transactions' . $qs, $app, $pem);
                    if ($code !== 200) {
                        $expire = in_array($code, [401, 403], true) || stripos(messageEb($j), 'expired') !== false;
                        $erreurs[] = ['lien' => (int)$l['id'], 'banque' => $l['banque'], 'compte' => $cleC, 'expire' => $expire, 'message' => $expire ? 'Autorisation expirée : reconnectez ' . $l['banque'] . '.' : ('Lecture impossible (' . (messageEb($j) ?: "erreur $code") . ').')];
                        if ($expire) q('UPDATE compta_banque_liens SET valide_jusqua = ? WHERE id = ?', [maintenant(), $l['id']]);
                        $okLien = false; break;
                    }
                    foreach (($j['transactions'] ?? []) as $t) { if (is_array($t) && ($x = ligneTransaction($t, $cleC))) $tx[] = $x; }
                    $cle = $j['continuation_key'] ?? null;
                    if (!$cle) break;
                }
                [$code, $j] = eb('GET', '/accounts/' . rawurlencode($uidC) . '/balances', $app, $pem);
                if ($code === 200) {
                    $bal = null;
                    foreach (['CLBD', 'ITBD', 'XPCD', 'ITAV', 'CLAV', 'OPBD'] as $type) {
                        foreach (($j['balances'] ?? []) as $b) if (($b['balance_type'] ?? '') === $type) { $bal = $b; break 2; }
                    }
                    $bal = $bal ?: (($j['balances'] ?? [])[0] ?? null);
                    if ($bal) $soldes[] = ['compte' => $cleC, 'iban' => $cpt['iban'] ?? null, 'nom' => $cpt['nom'] ?? null, 'banque' => $l['banque'],
                        'solde' => round((float)($bal['balance_amount']['amount'] ?? 0), 2), 'date' => dt($bal['reference_date'] ?? null) ?? gmdate('Y-m-d')];
                }
            }
            if ($okLien) q('UPDATE compta_banque_liens SET derniere_synchro = ? WHERE id = ?', [maintenant(), $l['id']]);
        }
        repondre(['transactions' => $tx, 'soldes' => $soldes, 'erreurs' => $erreurs, 'liens' => count($liens)]);
    }

    /* Déconnecte une banque */
    case 'banque_delier': {
        $s = connecte(); $uid = (int)$s['id']; $d = entree();
        $l = q('SELECT * FROM compta_banque_liens WHERE id = ? AND utilisateur_id = ?', [(int)($d['id'] ?? 0), $uid])->fetch();
        if (!$l) erreur('Banque introuvable.', 404);
        $c = q('SELECT app_id, cle_chiffree FROM compta_banque_cles WHERE utilisateur_id = ?', [$uid])->fetch();
        $pem = $c ? dechiffrer($c['cle_chiffree']) : null;
        if ($pem) { try { eb('DELETE', '/sessions/' . rawurlencode($l['session_id']), $c['app_id'], $pem); } catch (Throwable $e) { /* la banque oubliera l'accès à son expiration */ } }
        q('DELETE FROM compta_banque_liens WHERE id = ?', [$l['id']]);
        repondre(['ok' => true]);
    }

    /* ---------- Connexion d'un nouvel appareil par code ---------- */
    case 'code_appareil': {
        $s = connecte(); $uid = (int)$s['id'];
        limiter('code-appareil:' . $uid, 10, 15); noterEssai('code-appareil:' . $uid);
        $alpha = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; $code = '';
        for ($i = 0; $i < 8; $i++) $code .= $alpha[random_int(0, strlen($alpha) - 1)];
        q('DELETE FROM compta_codes_appareil WHERE expire_le < ? OR utilisateur_id = ?', [maintenant(), $uid]);
        q('INSERT INTO compta_codes_appareil (code_hash, utilisateur_id, expire_le) VALUES (?, ?, ?)', [hash('sha256', $code), $uid, gmdate('Y-m-d H:i:s', time() + 600)]);
        repondre(['code' => substr($code, 0, 4) . '-' . substr($code, 4), 'expire_le' => iso(gmdate('Y-m-d H:i:s', time() + 600))]);
    }

    case 'connexion_code': {
        $d = entree();
        limiter('connexion-code:' . ip(), 10, 15);
        $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)($d['code'] ?? '')));
        $c = strlen($code) === 8 ? q('SELECT utilisateur_id FROM compta_codes_appareil WHERE code_hash = ? AND expire_le > ?', [hash('sha256', $code), maintenant()])->fetch() : null;
        if (!$c) { noterEssai('connexion-code:' . ip()); erreur('Code incorrect ou expiré : affichez un nouveau code sur l\'autre appareil.', 401); }
        q('DELETE FROM compta_codes_appareil WHERE code_hash = ?', [hash('sha256', $code)]); // un code ne sert qu'une fois
        repondre(ouvrirSession((int)$c['utilisateur_id'], (string)($d['appareil'] ?? '')));
    }

    default:
        erreur('Action inconnue.', 404);
    }
}
