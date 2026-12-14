<?php
/* =====================================================================
   Compta Facile — double authentification (facultative).
   Code à 6 chiffres d'une application (Google Authenticator, Microsoft
   Authenticator, 1Password…), norme TOTP (RFC 6238), + 8 codes de secours.
   Le secret est chiffré dans la base avec le secret du serveur.
   ===================================================================== */
declare(strict_types=1);
if (!defined('COMPTA')) { http_response_code(404); exit; }

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(string $bin): string { $bits = ''; foreach (str_split($bin) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT); $o = ''; foreach (str_split($bits, 5) as $g) $o .= B32[bindec(str_pad($g, 5, '0'))]; return $o; }
function base32Dec(string $s): string { $bits = ''; foreach (str_split(strtoupper(preg_replace('/[^A-Za-z2-7]/', '', $s))) as $c) $bits .= str_pad(decbin(strpos(B32, $c)), 5, '0', STR_PAD_LEFT); $o = ''; foreach (str_split($bits, 8) as $g) if (strlen($g) === 8) $o .= chr(bindec($g)); return $o; }
function totp(string $secret, int $pas): string {
    $h = hash_hmac('sha1', pack('J', $pas), $secret, true);
    $o = ord($h[19]) & 0xf;
    $n = ((ord($h[$o]) & 0x7f) << 24) | (ord($h[$o + 1]) << 16) | (ord($h[$o + 2]) << 8) | ord($h[$o + 3]);
    return str_pad((string)($n % 1000000), 6, '0', STR_PAD_LEFT);
}
/** Vérifie un code (± 30 secondes pour l'horloge du téléphone) ; renvoie le pas utilisé */
function verifierTotp(string $secret, string $code): ?int {
    $code = preg_replace('/\D/', '', $code); if (strlen($code) !== 6) return null;
    $t = intdiv(time(), 30);
    for ($k = -1; $k <= 1; $k++) if (hash_equals(totp($secret, $t + $k), $code)) return $t + $k;
    return null;
}
function codeSecours(string $c): string { return hash('sha256', 'secours|' . strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $c))); }

/** À la connexion : si la double authentification est active, le code est exigé */
function exigerDeuxiemeFacteur(int $uid, array $d): void {
    $a = q('SELECT * FROM compta_double_auth WHERE utilisateur_id = ? AND actif = 1', [$uid])->fetch();
    if (!$a) return;
    $code = trim((string)($d['code'] ?? ''));
    if ($code === '') repondre(['deuxieme_facteur' => true]); // l'application demande le code puis renvoie la demande
    limiter('totp:' . $uid, 6, 15);
    $secret = dechiffrer($a['secret_chiffre']);
    $pas = $secret ? verifierTotp($secret, $code) : null;
    if ($pas !== null && $pas > (int)$a['dernier_pas']) { q('UPDATE compta_double_auth SET dernier_pas = ? WHERE utilisateur_id = ?', [$pas, $uid]); return; }
    // code de secours (à usage unique)
    $codes = json_decode((string)$a['codes_secours'], true) ?: [];
    $h = codeSecours($code);
    if (($i = array_search($h, $codes, true)) !== false) {
        unset($codes[$i]);
        q('UPDATE compta_double_auth SET codes_secours = ? WHERE utilisateur_id = ?', [json_encode(array_values($codes)), $uid]);
        return;
    }
    noterEssai('totp:' . $uid);
    erreur('Code incorrect. Vérifiez l\'heure de votre téléphone, ou utilisez un code de secours.', 401, ['deuxieme_facteur' => true]);
}

function actionsSecurite(string $r): void {
    switch ($r) {
    case 'securite_etat': {
        $s = connecte();
        $a = q('SELECT actif, active_le, codes_secours FROM compta_double_auth WHERE utilisateur_id = ?', [$s['id']])->fetch();
        repondre(['actif' => (bool)($a['actif'] ?? false), 'depuis' => $a && $a['actif'] ? iso($a['active_le']) : null, 'codes_restants' => $a && $a['actif'] ? count(json_decode((string)$a['codes_secours'], true) ?: []) : 0]);
    }
    /* 1) prépare un nouveau secret (pas encore actif) */
    case 'securite_preparer': {
        $s = connecte(); $uid = (int)$s['id'];
        limiter('totp-prep:' . $uid, 10, 15); noterEssai('totp-prep:' . $uid);
        $secret = random_bytes(20);
        q('INSERT INTO compta_double_auth (utilisateur_id, secret_chiffre, actif, dernier_pas, codes_secours) VALUES (?, ?, 0, 0, ?)
           ON DUPLICATE KEY UPDATE attente_chiffre = VALUES(secret_chiffre)', [$uid, chiffrer($secret), '[]']);
        // si une double authentification est déjà active, le nouveau secret attend la confirmation
        $a = q('SELECT actif FROM compta_double_auth WHERE utilisateur_id = ?', [$uid])->fetch();
        if (!$a['actif']) q('UPDATE compta_double_auth SET secret_chiffre = ?, attente_chiffre = NULL WHERE utilisateur_id = ?', [chiffrer($secret), $uid]);
        $cle = base32($secret);
        $u = q('SELECT email FROM compta_utilisateurs WHERE id = ?', [$uid])->fetch();
        $etiquette = rawurlencode('Compta Facile:' . $u['email']);
        repondre(['cle' => trim(chunk_split($cle, 4, ' ')), 'uri' => "otpauth://totp/$etiquette?secret=$cle&issuer=Compta%20Facile&algorithm=SHA1&digits=6&period=30"]);
    }
    /* 2) active après avoir vérifié un premier code : renvoie les codes de secours (une seule fois) */
    case 'securite_activer': {
        $s = connecte(); $uid = (int)$s['id']; $d = entree();
        limiter('totp:' . $uid, 6, 15);
        $a = q('SELECT * FROM compta_double_auth WHERE utilisateur_id = ?', [$uid])->fetch();
        if (!$a) erreur('Commencez par afficher le QR code.');
        $secret = dechiffrer($a['actif'] ? (string)$a['attente_chiffre'] : (string)$a['secret_chiffre']);
        $pas = $secret ? verifierTotp($secret, (string)($d['code'] ?? '')) : null;
        if ($pas === null) { noterEssai('totp:' . $uid); erreur('Code incorrect : tapez le code à 6 chiffres affiché en ce moment dans l\'application.', 400); }
        $codes = []; $hash = [];
        for ($i = 0; $i < 8; $i++) { $c = strtoupper(bin2hex(random_bytes(4))); $codes[] = substr($c, 0, 4) . '-' . substr($c, 4); $hash[] = codeSecours($c); }
        q('UPDATE compta_double_auth SET secret_chiffre = ?, attente_chiffre = NULL, actif = 1, dernier_pas = ?, codes_secours = ?, active_le = ? WHERE utilisateur_id = ?', [chiffrer($secret), $pas, json_encode($hash), maintenant(), $uid]);
        q('DELETE FROM compta_sessions WHERE utilisateur_id = ? AND jeton_hash <> ?', [$uid, $s['jeton_hash']]); // les autres appareils se reconnectent avec le code
        repondre(['ok' => true, 'codes_secours' => $codes]);
    }
    case 'securite_desactiver': {
        $s = connecte(); $uid = (int)$s['id']; $d = entree();
        limiter('mdp:' . $uid, 8, 15);
        $u = q('SELECT mot_de_passe FROM compta_utilisateurs WHERE id = ?', [$uid])->fetch();
        if (!password_verify((string)($d['mot_de_passe'] ?? ''), $u['mot_de_passe'])) { noterEssai('mdp:' . $uid); erreur('Mot de passe incorrect.', 403); }
        q('DELETE FROM compta_double_auth WHERE utilisateur_id = ?', [$uid]);
        repondre(['ok' => true]);
    }
    default:
        erreur('Action inconnue.', 404);
    }
}
