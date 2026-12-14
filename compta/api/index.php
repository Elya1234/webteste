<?php
/* =====================================================================
   Compta Facile — serveur de données (PHP + MySQL, hébergement Hostinger).

   Ce que fait ce fichier :
   - comptes utilisateurs (e-mail + mot de passe, mots de passe chiffrés) ;
   - enregistrement de toutes les données de chaque compte ;
   - historique de chaque version (on peut revenir en arrière : rien n'est perdu) ;
   - justificatifs (photos, PDF) rangés à part, jamais effacés ;
   - tables lisibles (entreprises, opérations, factures, immobilisations,
     déclarations) pour consulter les données directement dans phpMyAdmin.

   Appel : api/?r=<action>  (JSON en entrée et en sortie)
   ===================================================================== */
declare(strict_types=1);

const COMPTA = true;
const SCHEMA_VERSION = 4;
const TAILLE_MAX = 80 * 1024 * 1024;      // 80 Mo de données par envoi
const SESSION_JOURS = 180;                // durée d'une connexion
const HISTO_RECENT = 60;                  // versions récentes gardées en entier
const HISTO_JOURS = 730;                  // puis une version par jour pendant 2 ans

$cfgFile = __DIR__ . '/config.php';
if (!is_file($cfgFile)) repondre(['erreur' => 'Serveur non configuré (fichier api/config.php manquant).'], 503);
require $cfgFile;
require __DIR__ . '/banque.php';
require __DIR__ . '/rappels.php';
require __DIR__ . '/securite.php';

/* ---------------- En-têtes, CORS (application mobile) ---------------- */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
$autorisees = array_merge(['capacitor://localhost', 'https://localhost', 'http://localhost', 'ionic://localhost'], defined('ORIGINES') ? ORIGINES : []);
if ($origine && in_array($origine, $autorisees, true)) {
    header('Access-Control-Allow-Origin: ' . $origine);
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type, X-Compta-Token');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Max-Age: 86400');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }

/* ---------------- Outils ---------------- */
function repondre(array $d, int $code = 200): void {
    http_response_code($code);
    if (!headers_sent()) header('Content-Type: application/json; charset=utf-8');
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function erreur(string $msg, int $code = 400, array $plus = []): void { repondre(['erreur' => $msg] + $plus, $code); }

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    try {
        $pdo = new PDO('mysql:host=' . DB_HOST . ';port=' . (defined('DB_PORT') ? DB_PORT : 3306) . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $pdo->exec("SET SESSION sql_mode='STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ENGINE_SUBSTITUTION'");
    } catch (Throwable $e) {
        erreur('Base de données indisponible pour le moment. Vos données restent sur votre appareil.', 503);
    }
    migrer($pdo);
    return $pdo;
}

function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }
function entree(): array {
    static $d = null;
    if ($d !== null) return $d;
    $brut = file_get_contents('php://input') ?: '';
    if (strlen($brut) > TAILLE_MAX) erreur('Données trop volumineuses.', 413);
    $d = $brut === '' ? [] : json_decode($brut, true);
    if (!is_array($d)) erreur('Requête illisible.');
    return $d;
}
function ip(): string { return substr($_SERVER['REMOTE_ADDR'] ?? '?', 0, 45); }
function maintenant(): string { return gmdate('Y-m-d H:i:s'); }
function txt($v, int $max = 255): ?string { if ($v === null || is_array($v)) return null; $s = trim((string)$v); return $s === '' ? null : mb_substr($s, 0, $max); }
function dt($v): ?string { $s = is_string($v) ? substr($v, 0, 10) : ''; return preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) ? $s : null; }
function nb($v): float { return is_numeric($v) ? round((float)$v, 2) : 0.0; }
function iso(?string $d): ?string { return $d ? str_replace(' ', 'T', $d) . 'Z' : null; }
function jeton(): string { return bin2hex(random_bytes(32)); }

/* ---------------- Structure de la base (créée automatiquement) ---------------- */
function migrer(PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS compta_meta (cle VARCHAR(50) PRIMARY KEY, valeur VARCHAR(255) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $v = (int)($pdo->query("SELECT valeur FROM compta_meta WHERE cle='schema'")->fetchColumn() ?: 0);
    if ($v >= SCHEMA_VERSION) return;
    $T = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $sql = [
        // Comptes
        "CREATE TABLE IF NOT EXISTS compta_utilisateurs (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            email VARCHAR(190) NOT NULL UNIQUE,
            mot_de_passe VARCHAR(255) NOT NULL,
            cree_le DATETIME NOT NULL,
            derniere_connexion DATETIME NULL
        ) $T COMMENT='Comptes utilisateurs (mots de passe chiffrés)'",
        "CREATE TABLE IF NOT EXISTS compta_sessions (
            jeton_hash CHAR(64) PRIMARY KEY,
            utilisateur_id INT UNSIGNED NOT NULL,
            appareil VARCHAR(100) NULL,
            cree_le DATETIME NOT NULL,
            vu_le DATETIME NOT NULL,
            expire_le DATETIME NOT NULL,
            INDEX (utilisateur_id),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Connexions ouvertes (une par appareil)'",
        "CREATE TABLE IF NOT EXISTS compta_reinitialisations (
            jeton_hash CHAR(64) PRIMARY KEY,
            utilisateur_id INT UNSIGNED NOT NULL,
            expire_le DATETIME NOT NULL,
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Liens « mot de passe oublié »'",
        "CREATE TABLE IF NOT EXISTS compta_tentatives (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            cle VARCHAR(200) NOT NULL,
            le DATETIME NOT NULL,
            INDEX (cle, le)
        ) $T COMMENT='Protection contre les essais de mots de passe'",
        // Données complètes (source de vérité)
        "CREATE TABLE IF NOT EXISTS compta_espaces (
            utilisateur_id INT UNSIGNED PRIMARY KEY,
            version INT UNSIGNED NOT NULL DEFAULT 0,
            donnees LONGTEXT NOT NULL,
            taille INT UNSIGNED NOT NULL DEFAULT 0,
            appareil VARCHAR(100) NULL,
            modifie_le DATETIME NOT NULL,
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Toutes les données de chaque compte (dernière version)'",
        "CREATE TABLE IF NOT EXISTS compta_historique (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            utilisateur_id INT UNSIGNED NOT NULL,
            version INT UNSIGNED NOT NULL,
            donnees_gz LONGBLOB NOT NULL,
            resume VARCHAR(255) NULL,
            appareil VARCHAR(100) NULL,
            cree_le DATETIME NOT NULL,
            INDEX (utilisateur_id, cree_le),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Toutes les versions précédentes (compressées) pour revenir en arrière'",
        "CREATE TABLE IF NOT EXISTS compta_justificatifs (
            utilisateur_id INT UNSIGNED NOT NULL,
            empreinte CHAR(64) NOT NULL,
            nom VARCHAR(255) NULL,
            type_mime VARCHAR(100) NULL,
            taille INT UNSIGNED NOT NULL,
            contenu LONGTEXT NOT NULL,
            cree_le DATETIME NOT NULL,
            PRIMARY KEY (utilisateur_id, empreinte),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Justificatifs (photos, PDF), jamais effacés'",
        // Tables lisibles (reconstruites à chaque enregistrement)
        "CREATE TABLE IF NOT EXISTS compta_entreprises (
            utilisateur_id INT UNSIGNED NOT NULL,
            id VARCHAR(40) NOT NULL,
            nom VARCHAR(255) NULL, forme VARCHAR(30) NULL, activite VARCHAR(40) NULL,
            siren VARCHAR(20) NULL, regime_tva VARCHAR(20) NULL, impot VARCHAR(5) NULL,
            exercice_debut DATE NULL, exercice_fin DATE NULL,
            ville VARCHAR(100) NULL, email VARCHAR(190) NULL,
            nb_operations INT UNSIGNED NOT NULL DEFAULT 0, nb_factures INT UNSIGNED NOT NULL DEFAULT 0,
            infos LONGTEXT NULL,
            PRIMARY KEY (utilisateur_id, id),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Vos entreprises'",
        "CREATE TABLE IF NOT EXISTS compta_operations (
            utilisateur_id INT UNSIGNED NOT NULL,
            entreprise_id VARCHAR(40) NOT NULL,
            id VARCHAR(40) NOT NULL,
            date DATE NULL, type VARCHAR(20) NULL, libelle VARCHAR(255) NULL, tiers VARCHAR(190) NULL,
            categorie VARCHAR(40) NULL, montant_ttc DECIMAL(14,2) NOT NULL DEFAULT 0, taux_tva DECIMAL(5,2) NULL,
            paiement VARCHAR(30) NULL, reference VARCHAR(100) NULL, facture_id VARCHAR(40) NULL,
            justificatif VARCHAR(255) NULL,
            PRIMARY KEY (utilisateur_id, entreprise_id, id),
            INDEX (utilisateur_id, date),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Recettes et dépenses'",
        "CREATE TABLE IF NOT EXISTS compta_factures (
            utilisateur_id INT UNSIGNED NOT NULL,
            entreprise_id VARCHAR(40) NOT NULL,
            id VARCHAR(40) NOT NULL,
            document VARCHAR(20) NULL, numero VARCHAR(50) NULL, date DATE NULL, echeance DATE NULL,
            statut VARCHAR(20) NULL, client VARCHAR(255) NULL,
            total_ht DECIMAL(14,2) NOT NULL DEFAULT 0, total_tva DECIMAL(14,2) NOT NULL DEFAULT 0, total_ttc DECIMAL(14,2) NOT NULL DEFAULT 0,
            PRIMARY KEY (utilisateur_id, entreprise_id, id),
            INDEX (utilisateur_id, date),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Factures, devis et avoirs'",
        "CREATE TABLE IF NOT EXISTS compta_immobilisations (
            utilisateur_id INT UNSIGNED NOT NULL,
            entreprise_id VARCHAR(40) NOT NULL,
            id VARCHAR(50) NOT NULL,
            libelle VARCHAR(255) NULL, categorie VARCHAR(40) NULL, date_service DATE NULL,
            valeur DECIMAL(14,2) NOT NULL DEFAULT 0, duree_ans DECIMAL(5,2) NULL, origine VARCHAR(20) NULL,
            PRIMARY KEY (utilisateur_id, entreprise_id, id),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Matériel et biens amortis'",
        "CREATE TABLE IF NOT EXISTS compta_declarations (
            utilisateur_id INT UNSIGNED NOT NULL,
            entreprise_id VARCHAR(40) NOT NULL,
            type VARCHAR(60) NOT NULL, debut DATE NOT NULL, fin DATE NOT NULL,
            titre VARCHAR(255) NULL, declaree_le DATE NULL, montant DECIMAL(14,2) NULL, reference VARCHAR(100) NULL, note TEXT NULL,
            PRIMARY KEY (utilisateur_id, entreprise_id, type, debut, fin),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Déclarations faites (TVA, URSSAF, impôts…)'",
        // Connexion bancaire (version 2)
        "CREATE TABLE IF NOT EXISTS compta_banque_cles (
            utilisateur_id INT UNSIGNED NOT NULL PRIMARY KEY,
            app_id VARCHAR(64) NOT NULL, cle_chiffree TEXT NOT NULL, app_nom VARCHAR(190) NULL, cree_le DATETIME NOT NULL,
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Application Enable Banking de chaque compte (clé chiffrée)'",
        "CREATE TABLE IF NOT EXISTS compta_banque_liens (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            utilisateur_id INT UNSIGNED NOT NULL,
            session_id VARCHAR(100) NOT NULL, banque VARCHAR(190) NOT NULL, pays CHAR(2) NOT NULL, type_psu VARCHAR(10) NOT NULL,
            comptes TEXT NOT NULL, valide_jusqua DATETIME NOT NULL, derniere_synchro DATETIME NULL, cree_le DATETIME NOT NULL,
            INDEX (utilisateur_id),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Banques reliées (autorisation de lecture des comptes)'",
        "CREATE TABLE IF NOT EXISTS compta_banque_attentes (
            etat_hash CHAR(64) NOT NULL PRIMARY KEY,
            utilisateur_id INT UNSIGNED NOT NULL, banque VARCHAR(190) NOT NULL, pays CHAR(2) NOT NULL, type_psu VARCHAR(10) NOT NULL, cree_le DATETIME NOT NULL,
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Autorisations bancaires en cours'",
        "CREATE TABLE IF NOT EXISTS compta_codes_appareil (
            code_hash CHAR(64) NOT NULL PRIMARY KEY,
            utilisateur_id INT UNSIGNED NOT NULL, expire_le DATETIME NOT NULL,
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Codes de connexion d\'un nouvel appareil (10 minutes)'",
        "CREATE TABLE IF NOT EXISTS compta_rappels_envoyes (
            utilisateur_id INT UNSIGNED NOT NULL,
            cle VARCHAR(190) NOT NULL, etape VARCHAR(20) NOT NULL, envoye_le DATETIME NOT NULL,
            PRIMARY KEY (utilisateur_id, cle, etape), INDEX (envoye_le),
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Rappels par e-mail déjà envoyés (un seul par étape)'",
        "CREATE TABLE IF NOT EXISTS compta_double_auth (
            utilisateur_id INT UNSIGNED NOT NULL PRIMARY KEY,
            secret_chiffre TEXT NOT NULL, attente_chiffre TEXT NULL,
            actif TINYINT(1) NOT NULL DEFAULT 0, dernier_pas BIGINT NOT NULL DEFAULT 0,
            codes_secours TEXT NOT NULL, active_le DATETIME NULL,
            FOREIGN KEY (utilisateur_id) REFERENCES compta_utilisateurs(id) ON DELETE CASCADE
        ) $T COMMENT='Double authentification (secret chiffré, codes de secours hachés)'",
    ];
    foreach ($sql as $s) $pdo->exec($s);
    $pdo->prepare("REPLACE INTO compta_meta (cle, valeur) VALUES ('schema', ?)")->execute([(string)SCHEMA_VERSION]);
}

/* ---------------- Sécurité : limiter les essais ---------------- */
function limiter(string $cle, int $max, int $minutes): void {
    q('DELETE FROM compta_tentatives WHERE le < ?', [gmdate('Y-m-d H:i:s', time() - 86400)]);
    $n = (int)q('SELECT COUNT(*) FROM compta_tentatives WHERE cle = ? AND le > ?', [$cle, gmdate('Y-m-d H:i:s', time() - $minutes * 60)])->fetchColumn();
    if ($n >= $max) erreur("Trop d'essais. Réessayez dans $minutes minutes.", 429);
}
function noterEssai(string $cle): void { q('INSERT INTO compta_tentatives (cle, le) VALUES (?, ?)', [$cle, maintenant()]); }

/* ---------------- Sessions ---------------- */
function ouvrirSession(int $uid, string $appareil): array {
    $j = jeton();
    q('INSERT INTO compta_sessions (jeton_hash, utilisateur_id, appareil, cree_le, vu_le, expire_le) VALUES (?, ?, ?, ?, ?, ?)',
      [hash('sha256', $j), $uid, txt($appareil, 100), maintenant(), maintenant(), gmdate('Y-m-d H:i:s', time() + SESSION_JOURS * 86400)]);
    q('UPDATE compta_utilisateurs SET derniere_connexion = ? WHERE id = ?', [maintenant(), $uid]);
    $u = q('SELECT id, email, cree_le FROM compta_utilisateurs WHERE id = ?', [$uid])->fetch();
    return ['jeton' => $j, 'utilisateur' => utilisateurPublic($u)];
}
function utilisateurPublic(array $u): array { return ['id' => (string)$u['id'], 'email' => $u['email'], 'cree_le' => $u['cree_le']]; }
function connecte(): array {
    $j = $_SERVER['HTTP_X_COMPTA_TOKEN'] ?? '';
    if (!preg_match('/^[a-f0-9]{64}$/', $j)) erreur('Non connecté.', 401);
    $s = q('SELECT s.jeton_hash, s.vu_le, u.id, u.email, u.cree_le FROM compta_sessions s JOIN compta_utilisateurs u ON u.id = s.utilisateur_id WHERE s.jeton_hash = ? AND s.expire_le > ?', [hash('sha256', $j), maintenant()])->fetch();
    if (!$s) erreur('Session expirée : reconnectez-vous.', 401);
    if (strtotime($s['vu_le'] . ' UTC') < time() - 3600) q('UPDATE compta_sessions SET vu_le = ?, expire_le = ? WHERE jeton_hash = ?', [maintenant(), gmdate('Y-m-d H:i:s', time() + SESSION_JOURS * 86400), $s['jeton_hash']]);
    return $s;
}
function emailValide(string $e): string {
    $e = mb_strtolower(trim($e));
    if (!filter_var($e, FILTER_VALIDATE_EMAIL) || strlen($e) > 190) erreur('Adresse e-mail invalide.');
    return $e;
}
function motDePasseValide(string $p): string {
    if (mb_strlen($p) < 8) erreur('Mot de passe trop court (8 caractères minimum).');
    if (strlen($p) > 200) erreur('Mot de passe trop long.');
    return $p;
}

/* ---------------- Justificatifs : rangés à part, jamais perdus ---------------- */
/* Remplace chaque justificatif (image / PDF) par une référence et le range dans compta_justificatifs. */
function extraireJustificatifs(array &$data, int $uid): array {
    $connus = []; $manquants = [];
    foreach (($data['companies'] ?? []) as $cid => $c) {
        if (!is_array($c) || !isset($c['operations']) || !is_array($c['operations'])) continue;
        foreach ($c['operations'] as $k => $op) {
            $j = $op['justif'] ?? null;
            if (!is_array($j) || !isset($j['data']) || !is_string($j['data'])) continue;
            $d = $j['data'];
            if (strncmp($d, 'ref:', 4) === 0) {
                $h = substr($d, 4);
                if (!preg_match('/^[a-f0-9]{64}$/', $h)) { $manquants[] = $h; continue; }
                $connus[$h] = true;
                continue;
            }
            $h = hash('sha256', $d);
            if (!isset($connus[$h])) {
                $mime = preg_match('#^data:([\w./+-]+);#', $d, $m) ? $m[1] : null;
                q('INSERT IGNORE INTO compta_justificatifs (utilisateur_id, empreinte, nom, type_mime, taille, contenu, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?)',
                  [$uid, $h, txt($j['name'] ?? null), $mime, strlen($d), $d, maintenant()]);
                $connus[$h] = true;
            }
            $data['companies'][$cid]['operations'][$k]['justif']['data'] = 'ref:' . $h;
        }
    }
    if ($connus) {
        // vérifie que les références envoyées existent bien
        $liste = array_keys($connus);
        foreach (array_chunk($liste, 500) as $lot) {
            $in = implode(',', array_fill(0, count($lot), '?'));
            $ok = q("SELECT empreinte FROM compta_justificatifs WHERE utilisateur_id = ? AND empreinte IN ($in)", array_merge([$uid], $lot))->fetchAll(PDO::FETCH_COLUMN);
            $manquants = array_merge($manquants, array_values(array_diff($lot, $ok)));
        }
    }
    return ['empreintes' => array_keys($connus), 'manquants' => array_values(array_unique($manquants))];
}
/* Remet le contenu des justificatifs dans les données envoyées à l'appareil. */
function injecterJustificatifs(array &$data, int $uid): void {
    $refs = [];
    foreach (($data['companies'] ?? []) as $c) foreach ((is_array($c) ? ($c['operations'] ?? []) : []) as $op) {
        $d = $op['justif']['data'] ?? null;
        if (is_string($d) && strncmp($d, 'ref:', 4) === 0) $refs[substr($d, 4)] = null;
    }
    if (!$refs) return;
    foreach (array_chunk(array_keys($refs), 200) as $lot) {
        $in = implode(',', array_fill(0, count($lot), '?'));
        foreach (q("SELECT empreinte, contenu FROM compta_justificatifs WHERE utilisateur_id = ? AND empreinte IN ($in)", array_merge([$uid], $lot)) as $r) $refs[$r['empreinte']] = $r['contenu'];
    }
    foreach ($data['companies'] as $cid => $c) foreach ((is_array($c) ? ($c['operations'] ?? []) : []) as $k => $op) {
        $d = $op['justif']['data'] ?? null;
        if (is_string($d) && strncmp($d, 'ref:', 4) === 0 && isset($refs[substr($d, 4)])) $data['companies'][$cid]['operations'][$k]['justif']['data'] = $refs[substr($d, 4)];
    }
}

/* ---------------- Tables lisibles ---------------- */
function inserer(string $table, array $cols, array $lignes): void {
    if (!$lignes) return;
    foreach (array_chunk($lignes, 300) as $lot) {
        $ph = '(' . implode(',', array_fill(0, count($cols), '?')) . ')';
        $vals = []; foreach ($lot as $l) foreach ($l as $v) $vals[] = $v;
        q("INSERT INTO $table (" . implode(',', $cols) . ') VALUES ' . implode(',', array_fill(0, count($lot), $ph)), $vals);
    }
}
function reconstruireTables(int $uid, array $data): void {
    foreach (['compta_entreprises', 'compta_operations', 'compta_factures', 'compta_immobilisations', 'compta_declarations'] as $t) q("DELETE FROM $t WHERE utilisateur_id = ?", [$uid]);
    $E = []; $O = []; $F = []; $I = []; $D = [];
    foreach (($data['companies'] ?? []) as $cid => $c) {
        if (!is_array($c)) continue;
        $cid = mb_substr((string)($c['id'] ?? $cid), 0, 40);
        $i = is_array($c['info'] ?? null) ? $c['info'] : [];
        $ops = is_array($c['operations'] ?? null) ? $c['operations'] : [];
        $facts = is_array($c['factures'] ?? null) ? $c['factures'] : [];
        $infos = $i; unset($infos['logo']);
        $E[] = [$uid, $cid, txt($i['nom'] ?? null), txt($i['forme'] ?? null, 30), txt($i['activite'] ?? null, 40), txt($i['siren'] ?? null, 20), txt($i['regimeTva'] ?? null, 20), txt($i['impot'] ?? null, 5),
                dt($i['exerciceDebut'] ?? null), dt($i['exerciceFin'] ?? null), txt($i['ville'] ?? null, 100), txt($i['email'] ?? null, 190), count($ops), count($facts), json_encode($infos, JSON_UNESCAPED_UNICODE)];
        $vus = [];
        foreach ($ops as $o) {
            if (!is_array($o) || empty($o['id'])) continue;
            $id = mb_substr((string)$o['id'], 0, 40); if (isset($vus[$id])) continue; $vus[$id] = 1;
            $O[] = [$uid, $cid, $id, dt($o['date'] ?? null), txt($o['type'] ?? null, 20), txt($o['libelle'] ?? null), txt($o['tiers'] ?? null, 190), txt($o['cat'] ?? null, 40),
                    nb($o['ttc'] ?? 0), is_numeric($o['tauxTva'] ?? null) ? (float)$o['tauxTva'] : null, txt($o['paiement'] ?? null, 30), txt($o['ref'] ?? null, 100), txt($o['factureId'] ?? null, 40),
                    is_array($o['justif'] ?? null) ? txt($o['justif']['name'] ?? 'oui') : null];
            if (!empty($o['dateService']) || (isset($o['cat']) && str_starts_with((string)$o['cat'], 'immo'))) {
                $I[] = [$uid, $cid, mb_substr('op-' . $id, 0, 50), txt($o['libelle'] ?? null), txt($o['cat'] ?? null, 40), dt($o['dateService'] ?? $o['date'] ?? null), nb($o['ttc'] ?? 0), is_numeric($o['duree'] ?? null) ? (float)$o['duree'] : null, 'operation'];
            }
        }
        $sansTva = ($i['regimeTva'] ?? '') === 'franchise';
        $vus = [];
        foreach ($facts as $f) {
            if (!is_array($f) || empty($f['id'])) continue;
            $id = mb_substr((string)$f['id'], 0, 40); if (isset($vus[$id])) continue; $vus[$id] = 1;
            $ht = 0.0; $parTaux = [];
            foreach ((is_array($f['lignes'] ?? null) ? $f['lignes'] : []) as $l) {
                $b = round(nb($l['qte'] ?? 0) * nb($l['pu'] ?? 0) * (1 - nb($l['remise'] ?? 0) / 100), 2);
                $t = $sansTva ? 0 : (float)($l['tva'] ?? 0);
                $parTaux[(string)$t] = ($parTaux[(string)$t] ?? 0) + $b; $ht += $b;
            }
            $tva = 0.0; foreach ($parTaux as $t => $b) $tva += round($b * (float)$t / 100, 2);
            $s = !empty($f['avoir']) || ($f['doc'] ?? '') === 'avoir' ? -1 : 1;
            $client = is_array($f['client'] ?? null) ? ($f['client']['nom'] ?? null) : ($f['client'] ?? null);
            $F[] = [$uid, $cid, $id, txt($f['doc'] ?? 'facture', 20), txt($f['numero'] ?? null, 50), dt($f['date'] ?? null), dt($f['echeance'] ?? null), txt($f['statut'] ?? null, 20), txt($client),
                    round($s * $ht, 2), round($s * $tva, 2), round($s * ($ht + $tva), 2)];
        }
        foreach ((is_array($c['immos'] ?? null) ? $c['immos'] : []) as $im) {
            if (!is_array($im) || empty($im['id'])) continue;
            $I[] = [$uid, $cid, mb_substr((string)$im['id'], 0, 50), txt($im['libelle'] ?? null), txt($im['cat'] ?? null, 40), dt($im['date'] ?? null), nb($im['base'] ?? 0), is_numeric($im['duree'] ?? null) ? (float)$im['duree'] : null, 'manuel'];
        }
        $vus = [];
        foreach ((is_array($c['declarations'] ?? null) ? $c['declarations'] : []) as $d) {
            if (!is_array($d) || !dt($d['debut'] ?? null) || !dt($d['fin'] ?? null) || empty($d['type'])) continue;
            $k = $d['type'] . $d['debut'] . $d['fin']; if (isset($vus[$k])) continue; $vus[$k] = 1;
            $m = $d['montant'] ?? $d['aPayer'] ?? (isset($d['credit']) ? -nb($d['credit']) : null);
            $D[] = [$uid, $cid, txt($d['type'], 60), dt($d['debut']), dt($d['fin']), txt($d['titre'] ?? null), dt($d['le'] ?? null), is_numeric($m) ? nb($m) : null, txt($d['reference'] ?? null, 100), txt($d['note'] ?? null, 5000)];
        }
    }
    inserer('compta_entreprises', ['utilisateur_id', 'id', 'nom', 'forme', 'activite', 'siren', 'regime_tva', 'impot', 'exercice_debut', 'exercice_fin', 'ville', 'email', 'nb_operations', 'nb_factures', 'infos'], $E);
    inserer('compta_operations', ['utilisateur_id', 'entreprise_id', 'id', 'date', 'type', 'libelle', 'tiers', 'categorie', 'montant_ttc', 'taux_tva', 'paiement', 'reference', 'facture_id', 'justificatif'], $O);
    inserer('compta_factures', ['utilisateur_id', 'entreprise_id', 'id', 'document', 'numero', 'date', 'echeance', 'statut', 'client', 'total_ht', 'total_tva', 'total_ttc'], $F);
    inserer('compta_immobilisations', ['utilisateur_id', 'entreprise_id', 'id', 'libelle', 'categorie', 'date_service', 'valeur', 'duree_ans', 'origine'], $I);
    inserer('compta_declarations', ['utilisateur_id', 'entreprise_id', 'type', 'debut', 'fin', 'titre', 'declaree_le', 'montant', 'reference', 'note'], $D);
}
function resume(array $data): string {
    $n = 0; $o = 0; $f = 0; $noms = [];
    foreach (($data['companies'] ?? []) as $c) { if (!is_array($c)) continue; $n++; $o += count($c['operations'] ?? []); $f += count($c['factures'] ?? []); $noms[] = $c['info']['nom'] ?? '?'; }
    return mb_substr("$n entreprise(s) · $o opération(s) · $f facture(s) · " . implode(', ', $noms), 0, 255);
}
/* Garde toutes les versions récentes, puis une par jour pendant 2 ans */
function nettoyerHistorique(int $uid): void {
    $ids = q('SELECT id, DATE(cree_le) AS j FROM compta_historique WHERE utilisateur_id = ? ORDER BY id DESC', [$uid])->fetchAll();
    $suppr = []; $jours = [];
    foreach ($ids as $k => $r) {
        if ($k < HISTO_RECENT) { $jours[$r['j']] = true; continue; }
        if (isset($jours[$r['j']]) || strtotime($r['j']) < time() - HISTO_JOURS * 86400) $suppr[] = (int)$r['id'];
        else $jours[$r['j']] = true;
    }
    foreach (array_chunk($suppr, 500) as $lot) q('DELETE FROM compta_historique WHERE utilisateur_id = ? AND id IN (' . implode(',', $lot) . ')', [$uid]);
}

/* =====================================================================
   Actions
   ===================================================================== */
$r = $_GET['r'] ?? '';
$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$ecriture = ['inscription', 'connexion', 'deconnexion', 'oubli', 'reinitialiser', 'mot_de_passe', 'enregistrer', 'supprimer_compte', 'deconnecter_tout',
    'banque_config', 'banque_oublier_config', 'banque_lier', 'banque_synchro', 'banque_delier', 'code_appareil', 'connexion_code', 'rappels_test', 'securite_preparer', 'securite_activer', 'securite_desactiver'];
if (in_array($r, $ecriture, true) && $methode !== 'POST') erreur('Méthode non autorisée.', 405);

try {
    switch ($r) {
    case 'etat':
        db();
        repondre(['ok' => true, 'base' => 'MySQL', 'schema' => SCHEMA_VERSION, 'heure' => gmdate('c')]);

    case 'inscription': {
        $d = entree(); $email = emailValide((string)($d['email'] ?? '')); $pwd = motDePasseValide((string)($d['mot_de_passe'] ?? ''));
        limiter('inscription:' . ip(), 10, 60);
        noterEssai('inscription:' . ip());
        if (q('SELECT id FROM compta_utilisateurs WHERE email = ?', [$email])->fetch()) erreur('Un compte existe déjà avec cet e-mail : connectez-vous.', 409);
        q('INSERT INTO compta_utilisateurs (email, mot_de_passe, cree_le) VALUES (?, ?, ?)', [$email, password_hash($pwd, PASSWORD_DEFAULT), maintenant()]);
        repondre(ouvrirSession((int)db()->lastInsertId(), (string)($d['appareil'] ?? '')));
    }

    case 'connexion': {
        $d = entree(); $email = mb_strtolower(trim((string)($d['email'] ?? ''))); $pwd = (string)($d['mot_de_passe'] ?? '');
        limiter('connexion:' . $email, 8, 15);
        limiter('connexion-ip:' . ip(), 40, 15);
        $u = q('SELECT id, mot_de_passe FROM compta_utilisateurs WHERE email = ?', [$email])->fetch();
        if (!$u || !password_verify($pwd, $u['mot_de_passe'])) { noterEssai('connexion:' . $email); noterEssai('connexion-ip:' . ip()); erreur('E-mail ou mot de passe incorrect.', 401); }
        exigerDeuxiemeFacteur((int)$u['id'], $d);
        if (password_needs_rehash($u['mot_de_passe'], PASSWORD_DEFAULT)) q('UPDATE compta_utilisateurs SET mot_de_passe = ? WHERE id = ?', [password_hash($pwd, PASSWORD_DEFAULT), $u['id']]);
        repondre(ouvrirSession((int)$u['id'], (string)($d['appareil'] ?? '')));
    }

    case 'moi': {
        $s = connecte();
        repondre(['utilisateur' => utilisateurPublic($s)]);
    }

    case 'deconnexion': {
        $s = connecte();
        q('DELETE FROM compta_sessions WHERE jeton_hash = ?', [$s['jeton_hash']]);
        repondre(['ok' => true]);
    }

    case 'deconnecter_tout': {
        $s = connecte();
        q('DELETE FROM compta_sessions WHERE utilisateur_id = ? AND jeton_hash <> ?', [$s['id'], $s['jeton_hash']]);
        repondre(['ok' => true]);
    }

    case 'sessions': {
        $s = connecte();
        $l = q('SELECT jeton_hash, appareil, cree_le, vu_le FROM compta_sessions WHERE utilisateur_id = ? AND expire_le > ? ORDER BY vu_le DESC', [$s['id'], maintenant()])->fetchAll();
        repondre(['sessions' => array_map(fn($x) => ['appareil' => $x['appareil'], 'cree_le' => iso($x['cree_le']), 'vu_le' => iso($x['vu_le']), 'celle_ci' => $x['jeton_hash'] === $s['jeton_hash']], $l)]);
    }

    case 'mot_de_passe': {
        $s = connecte(); $d = entree();
        $u = q('SELECT mot_de_passe FROM compta_utilisateurs WHERE id = ?', [$s['id']])->fetch();
        limiter('mdp:' . $s['id'], 8, 15);
        if (!password_verify((string)($d['actuel'] ?? ''), $u['mot_de_passe'])) { noterEssai('mdp:' . $s['id']); erreur('Mot de passe actuel incorrect.', 403); }
        q('UPDATE compta_utilisateurs SET mot_de_passe = ? WHERE id = ?', [password_hash(motDePasseValide((string)($d['nouveau'] ?? '')), PASSWORD_DEFAULT), $s['id']]);
        q('DELETE FROM compta_sessions WHERE utilisateur_id = ? AND jeton_hash <> ?', [$s['id'], $s['jeton_hash']]);
        repondre(['ok' => true]);
    }

    case 'oubli': {
        $d = entree(); $email = mb_strtolower(trim((string)($d['email'] ?? '')));
        limiter('oubli:' . ip(), 5, 60);
        noterEssai('oubli:' . ip());
        $u = q('SELECT id FROM compta_utilisateurs WHERE email = ?', [$email])->fetch();
        if ($u) {
            $j = jeton();
            q('DELETE FROM compta_reinitialisations WHERE utilisateur_id = ? OR expire_le < ?', [$u['id'], maintenant()]);
            q('INSERT INTO compta_reinitialisations (jeton_hash, utilisateur_id, expire_le) VALUES (?, ?, ?)', [hash('sha256', $j), $u['id'], gmdate('Y-m-d H:i:s', time() + 3600)]);
            $lien = rtrim(SITE_URL, '/') . '/#/compte?reset=' . $j;
            $corps = "Bonjour,\r\n\r\nPour choisir un nouveau mot de passe Compta Facile, ouvrez ce lien (valable 1 heure) :\r\n\r\n$lien\r\n\r\nSi vous n'avez rien demandé, ignorez ce message : votre mot de passe ne change pas.\r\n";
            $ent = 'From: Compta Facile <' . MAIL_FROM . ">\r\nContent-Type: text/plain; charset=UTF-8\r\nMIME-Version: 1.0";
            @mail($email, '=?UTF-8?B?' . base64_encode('Compta Facile : nouveau mot de passe') . '?=', $corps, $ent, '-f' . MAIL_FROM);
        }
        repondre(['ok' => true]); // même réponse que le compte existe ou non
    }

    case 'reinitialiser': {
        $d = entree(); $j = (string)($d['jeton'] ?? '');
        limiter('reinit:' . ip(), 10, 60);
        $l = preg_match('/^[a-f0-9]{64}$/', $j) ? q('SELECT utilisateur_id FROM compta_reinitialisations WHERE jeton_hash = ? AND expire_le > ?', [hash('sha256', $j), maintenant()])->fetch() : null;
        if (!$l) { noterEssai('reinit:' . ip()); erreur('Lien expiré ou déjà utilisé : demandez-en un nouveau.', 400); }
        $uid = (int)$l['utilisateur_id'];
        exigerDeuxiemeFacteur($uid, $d);
        q('UPDATE compta_utilisateurs SET mot_de_passe = ? WHERE id = ?', [password_hash(motDePasseValide((string)($d['mot_de_passe'] ?? '')), PASSWORD_DEFAULT), $uid]);
        q('DELETE FROM compta_reinitialisations WHERE utilisateur_id = ?', [$uid]);
        q('DELETE FROM compta_sessions WHERE utilisateur_id = ?', [$uid]);
        repondre(ouvrirSession($uid, (string)($d['appareil'] ?? '')));
    }

    case 'donnees': {
        $s = connecte(); $uid = (int)$s['id'];
        $e = q('SELECT version, donnees, appareil, modifie_le FROM compta_espaces WHERE utilisateur_id = ?', [$uid])->fetch();
        if (!$e) repondre(['espace' => null]);
        $data = json_decode($e['donnees'], true) ?: [];
        injecterJustificatifs($data, $uid);
        repondre(['espace' => ['version' => (int)$e['version'], 'data' => $data, 'appareil' => $e['appareil'], 'modifie_le' => iso($e['modifie_le'])]]);
    }

    case 'version': {
        $s = connecte();
        $v = q('SELECT version, appareil, modifie_le FROM compta_espaces WHERE utilisateur_id = ?', [$s['id']])->fetch();
        repondre(['version' => $v ? (int)$v['version'] : 0, 'appareil' => $v['appareil'] ?? null, 'modifie_le' => $v ? iso($v['modifie_le']) : null]);
    }

    case 'enregistrer': {
        $s = connecte(); $uid = (int)$s['id']; $d = entree();
        $data = $d['data'] ?? null; $vClient = (int)($d['version'] ?? 0); $appareil = txt($d['appareil'] ?? null, 100);
        if (!is_array($data) || !isset($data['companies']) || !is_array($data['companies'])) erreur('Données incomplètes : rien n\'a été modifié.');
        $pdo = db();
        $pdo->beginTransaction();
        $cur = q('SELECT version FROM compta_espaces WHERE utilisateur_id = ? FOR UPDATE', [$uid])->fetch();
        $vServeur = $cur ? (int)$cur['version'] : 0;
        if ($vServeur !== $vClient) { $pdo->rollBack(); repondre(['conflit' => true, 'version' => $vServeur]); }
        $j = extraireJustificatifs($data, $uid);
        if ($j['manquants']) { $pdo->rollBack(); repondre(['justificatifs_manquants' => $j['manquants']], 409); }
        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $v = $vServeur + 1;
        if ($cur) q('UPDATE compta_espaces SET version = ?, donnees = ?, taille = ?, appareil = ?, modifie_le = ? WHERE utilisateur_id = ?', [$v, $json, strlen($json), $appareil, maintenant(), $uid]);
        else q('INSERT INTO compta_espaces (utilisateur_id, version, donnees, taille, appareil, modifie_le) VALUES (?, ?, ?, ?, ?, ?)', [$uid, $v, $json, strlen($json), $appareil, maintenant()]);
        q('INSERT INTO compta_historique (utilisateur_id, version, donnees_gz, resume, appareil, cree_le) VALUES (?, ?, ?, ?, ?, ?)', [$uid, $v, gzcompress($json, 6), resume($data), $appareil, maintenant()]);
        reconstruireTables($uid, $data);
        $pdo->commit();
        if (random_int(1, 10) === 1 || $v % 10 === 0) nettoyerHistorique($uid);
        repondre(['version' => $v, 'justificatifs' => $j['empreintes']]);
    }

    case 'historique': {
        $s = connecte();
        $l = q('SELECT id, version, resume, appareil, cree_le, LENGTH(donnees_gz) AS taille FROM compta_historique WHERE utilisateur_id = ? ORDER BY id DESC LIMIT 400', [$s['id']])->fetchAll();
        repondre(['versions' => array_map(fn($x) => ['id' => (int)$x['id'], 'version' => (int)$x['version'], 'resume' => $x['resume'], 'appareil' => $x['appareil'], 'le' => iso($x['cree_le']), 'taille' => (int)$x['taille']], $l)]);
    }

    case 'historique_version': {
        $s = connecte(); $uid = (int)$s['id'];
        $h = q('SELECT version, donnees_gz, cree_le FROM compta_historique WHERE utilisateur_id = ? AND id = ?', [$uid, (int)($_GET['id'] ?? 0)])->fetch();
        if (!$h) erreur('Version introuvable.', 404);
        $data = json_decode((string)gzuncompress($h['donnees_gz']), true) ?: [];
        injecterJustificatifs($data, $uid);
        repondre(['version' => (int)$h['version'], 'le' => iso($h['cree_le']), 'data' => $data]);
    }

    case 'statistiques': {
        $s = connecte(); $uid = (int)$s['id'];
        $n = fn(string $t) => (int)q("SELECT COUNT(*) FROM $t WHERE utilisateur_id = ?", [$uid])->fetchColumn();
        $e = q('SELECT version, taille, modifie_le, appareil FROM compta_espaces WHERE utilisateur_id = ?', [$uid])->fetch();
        $j = q('SELECT COUNT(*) AS n, COALESCE(SUM(taille),0) AS t FROM compta_justificatifs WHERE utilisateur_id = ?', [$uid])->fetch();
        $h = q('SELECT COUNT(*) AS n, MIN(cree_le) AS premier FROM compta_historique WHERE utilisateur_id = ?', [$uid])->fetch();
        $parEnt = q('SELECT e.id, e.nom, e.forme, e.nb_operations, e.nb_factures,
                (SELECT COUNT(*) FROM compta_declarations d WHERE d.utilisateur_id = e.utilisateur_id AND d.entreprise_id = e.id) AS nb_declarations,
                (SELECT COUNT(*) FROM compta_immobilisations i WHERE i.utilisateur_id = e.utilisateur_id AND i.entreprise_id = e.id) AS nb_immos,
                (SELECT COUNT(*) FROM compta_operations o WHERE o.utilisateur_id = e.utilisateur_id AND o.entreprise_id = e.id AND o.justificatif IS NOT NULL) AS nb_justifs
            FROM compta_entreprises e WHERE e.utilisateur_id = ? ORDER BY e.nom', [$uid])->fetchAll();
        repondre([
            'version' => $e ? (int)$e['version'] : 0, 'taille' => $e ? (int)$e['taille'] : 0, 'modifie_le' => $e ? iso($e['modifie_le']) : null, 'appareil' => $e['appareil'] ?? null,
            'tables' => ['entreprises' => $n('compta_entreprises'), 'operations' => $n('compta_operations'), 'factures' => $n('compta_factures'), 'immobilisations' => $n('compta_immobilisations'), 'declarations' => $n('compta_declarations')],
            'justificatifs' => ['nombre' => (int)$j['n'], 'taille' => (int)$j['t']],
            'historique' => ['versions' => (int)$h['n'], 'depuis' => $h['premier'] ? iso($h['premier']) : null],
            'entreprises' => $parEnt,
        ]);
    }

    case 'supprimer_compte': {
        $s = connecte(); $d = entree();
        $u = q('SELECT mot_de_passe FROM compta_utilisateurs WHERE id = ?', [$s['id']])->fetch();
        limiter('suppr:' . $s['id'], 5, 15);
        if (!password_verify((string)($d['mot_de_passe'] ?? ''), $u['mot_de_passe'])) { noterEssai('suppr:' . $s['id']); erreur('Mot de passe incorrect.', 403); }
        q('DELETE FROM compta_utilisateurs WHERE id = ?', [$s['id']]); // tout le reste est supprimé en cascade
        repondre(['ok' => true]);
    }

    default:
        if (str_starts_with($r, 'rappels_')) actionsRappels($r);
        if (str_starts_with($r, 'securite_')) actionsSecurite($r);
        actionsBanque($r); // connexion bancaire et connexion par code (api/banque.php)
    }
} catch (Throwable $e) {
    if (db()->inTransaction()) db()->rollBack();
    error_log('[compta] ' . $e->getMessage());
    erreur('Erreur du serveur : réessayez dans un instant. Vos données restent sur votre appareil.', 500);
}
