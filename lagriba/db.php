<?php
/* Lagriba — base de données.
 * MySQL (Hostinger) quand config.php contient "db": {"host","name","user","pass"} ;
 * sinon une base SQLite dans data/private/lagriba.sqlite (même fonctionnement).
 *
 * Tables :
 *  tirelires  une ligne par tirelire personnelle (lien secret, numéro, donateur, téléphone, état, contenu)
 *  pieces     le journal de TOUTES les pièces déposées, jour par jour. On n'y efface jamais rien :
 *             une correction marque la pièce « retirée » avec la date, elle reste visible.
 *  registres  dons en ligne et demandes de bénédiction
 * Ne s'ouvre pas depuis un navigateur. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) { http_response_code(404); exit; }

const DB_DIR = __DIR__ . '/data/private';

function dbConfig(): array {
    $f = DB_DIR . '/config.php';
    if (!is_file($f)) return [];
    $raw = (string) file_get_contents($f);
    $p = strpos($raw, "\n");
    $c = $p === false ? null : json_decode(substr($raw, $p + 1), true);
    return is_array($c['db'] ?? null) ? $c['db'] : [];
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = dbConfig();
    $opt = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];
    if (!empty($c['name']) && !empty($c['user'])) {
        $pdo = new PDO('mysql:host=' . ($c['host'] ?? '127.0.0.1') . ';port=' . (int) ($c['port'] ?? 3306) . ';dbname=' . $c['name'] . ';charset=utf8mb4',
            (string) $c['user'], (string) ($c['pass'] ?? ''), $opt);
    } else {
        if (!is_dir(DB_DIR)) mkdir(DB_DIR, 0750, true);
        $pdo = new PDO('sqlite:' . DB_DIR . '/lagriba.sqlite', null, null, $opt);
        $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=8000; PRAGMA foreign_keys=ON;');
    }
    dbInit($pdo);
    return $pdo;
}
function dbIsMysql(): bool { return db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql'; }

function dbInit(PDO $pdo): void {
    $my = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $txt = $my ? 'MEDIUMTEXT' : 'TEXT';
    $ai = $my ? 'BIGINT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $my ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS tirelires (
        token VARCHAR(32) NOT NULL PRIMARY KEY, num VARCHAR(8) NOT NULL, cree VARCHAR(32) NOT NULL, maj VARCHAR(32) NOT NULL,
        nom VARCHAR(80) NOT NULL DEFAULT '', telephone VARCHAR(32) NOT NULL DEFAULT '', tel9 VARCHAR(12) NOT NULL DEFAULT '',
        code_hash VARCHAR(255) NOT NULL DEFAULT '', etat VARCHAR(16) NOT NULL DEFAULT 'ouverte', data $txt NOT NULL)$end");
    $pdo->exec("CREATE TABLE IF NOT EXISTS pieces (
        id $ai, token VARCHAR(32) NOT NULL, num VARCHAR(8) NOT NULL, cycle INT NOT NULL DEFAULT 1, jour VARCHAR(10) NOT NULL,
        montant DECIMAL(10,2) NOT NULL, type VARCHAR(16) NOT NULL DEFAULT 'jour', cree VARCHAR(32) NOT NULL, retire VARCHAR(32) NULL)$end");
    $pdo->exec("CREATE TABLE IF NOT EXISTS registres (
        kind VARCHAR(16) NOT NULL, id VARCHAR(64) NOT NULL, date VARCHAR(32) NOT NULL, data $txt NOT NULL, PRIMARY KEY (kind, id))$end");
    foreach ([['pieces', 'pieces_token', 'token'], ['tirelires', 'tirelires_tel9', 'tel9'], ['registres', 'registres_date', 'kind, date']] as $ix) {
        try { $pdo->exec("CREATE INDEX {$ix[1]} ON {$ix[0]} ({$ix[2]})"); } catch (PDOException $e) { /* déjà là */ }
    }
    dbImportFiles($pdo);
}

/* transaction ; $fn reçoit le PDO. SQLite : BEGIN IMMEDIATE pour réserver l'écriture. */
function dbTx(callable $fn) {
    $pdo = db();
    if (dbIsMysql()) $pdo->beginTransaction(); else $pdo->exec('BEGIN IMMEDIATE');
    try {
        $r = $fn($pdo);
        if (dbIsMysql()) $pdo->commit(); else $pdo->exec('COMMIT');
        return $r;
    } catch (Throwable $e) {
        try { if (dbIsMysql()) $pdo->rollBack(); else $pdo->exec('ROLLBACK'); } catch (Throwable $x) { /* déjà annulée */ }
        throw $e;
    }
}
function dbNow(): string { return date('c'); }
function jsonOut($v): string { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); }

/* ---------- tirelires ---------- */
function tel9(string $tel): string { $d = preg_replace('/\D/', '', $tel); return strlen($d) >= 6 ? substr($d, -9) : ''; }

function tlLoad(string $token, bool $lock = false): ?array {
    $st = db()->prepare('SELECT * FROM tirelires WHERE token = ?' . ($lock && dbIsMysql() ? ' FOR UPDATE' : ''));
    $st->execute([$token]);
    $r = $st->fetch();
    if (!$r) return null;
    $tl = json_decode((string) $r['data'], true) ?: [];
    $tl['telephone'] = $r['telephone'];
    $tl['protegee'] = $r['code_hash'] !== '';
    return $tl;
}
/* $codeHash : null = inchangé */
function tlStore(string $token, array $tl, bool $new, ?string $codeHash = null): void {
    $tel = (string) ($tl['telephone'] ?? '');
    unset($tl['protegee']);
    $data = jsonOut($tl);
    if ($new) {
        db()->prepare('INSERT INTO tirelires (token, num, cree, maj, nom, telephone, tel9, code_hash, etat, data) VALUES (?,?,?,?,?,?,?,?,?,?)')
            ->execute([$token, $tl['id'], $tl['cree'], dbNow(), (string) ($tl['nom'] ?? ''), $tel, tel9($tel), (string) $codeHash, (string) ($tl['etat'] ?? 'ouverte'), $data]);
        return;
    }
    $sql = 'UPDATE tirelires SET maj = ?, nom = ?, telephone = ?, tel9 = ?, etat = ?, data = ?' . ($codeHash !== null ? ', code_hash = ?' : '') . ' WHERE token = ?';
    $args = [dbNow(), (string) ($tl['nom'] ?? ''), $tel, tel9($tel), (string) ($tl['etat'] ?? 'ouverte'), $data];
    if ($codeHash !== null) $args[] = $codeHash;
    $args[] = $token;
    db()->prepare($sql)->execute($args);
}
function tlRows(string $where = '1=1', array $args = []): array {
    $st = db()->prepare("SELECT * FROM tirelires WHERE $where ORDER BY cree DESC");
    $st->execute($args);
    $out = [];
    foreach ($st->fetchAll() as $r) {
        $tl = json_decode((string) $r['data'], true) ?: [];
        $tl['telephone'] = $r['telephone']; $tl['protegee'] = $r['code_hash'] !== ''; $tl['_token'] = $r['token']; $tl['_hash'] = $r['code_hash'];
        $out[] = $tl;
    }
    return $out;
}
function tlCount(): int { return (int) db()->query('SELECT COUNT(*) FROM tirelires')->fetchColumn(); }

/* ---------- journal des pièces ---------- */
function pieceAdd(string $token, array $tl, array $p): int {
    db()->prepare('INSERT INTO pieces (token, num, cycle, jour, montant, type, cree) VALUES (?,?,?,?,?,?,?)')
        ->execute([$token, $tl['id'], (int) ($tl['cycle'] ?? 1), $p['j'], $p['m'], $p['k'], $p['t']]);
    return (int) db()->lastInsertId();
}
function pieceRetire(string $token, int $id): void {
    db()->prepare('UPDATE pieces SET retire = ? WHERE id = ? AND token = ? AND retire IS NULL')->execute([dbNow(), $id, $token]);
}
function piecesOf(string $token): array {
    $st = db()->prepare('SELECT id, cycle, jour, montant, type, cree, retire FROM pieces WHERE token = ? ORDER BY jour DESC, id DESC');
    $st->execute([$token]);
    return array_map('pieceRow', $st->fetchAll());
}
function piecesRecent(int $limit = 60): array {
    $st = db()->query('SELECT p.id, p.num, p.cycle, p.jour, p.montant, p.type, p.cree, p.retire, t.nom, t.telephone FROM pieces p LEFT JOIN tirelires t ON t.token = p.token ORDER BY p.id DESC LIMIT ' . max(1, min(500, $limit)));
    return array_map('pieceRow', $st->fetchAll());
}
function pieceRow(array $r): array {
    $r['id'] = (int) $r['id']; $r['cycle'] = (int) $r['cycle']; $r['montant'] = round((float) $r['montant'], 2);
    return $r;
}

/* ---------- dons et demandes ---------- */
function regAdd(string $kind, array $e): void {
    db()->prepare('INSERT INTO registres (kind, id, date, data) VALUES (?,?,?,?)')->execute([$kind, (string) $e['id'], (string) ($e['date'] ?? dbNow()), jsonOut($e)]);
}
function regGet(string $kind, string $id): ?array {
    $st = db()->prepare('SELECT data FROM registres WHERE kind = ? AND id = ?');
    $st->execute([$kind, $id]);
    $d = $st->fetchColumn();
    return $d === false ? null : (json_decode((string) $d, true) ?: []);
}
function regList(string $kind, int $limit = 5000): array {
    $st = db()->prepare('SELECT data FROM registres WHERE kind = ? ORDER BY date DESC LIMIT ' . max(1, min(50000, $limit)));
    $st->execute([$kind]);
    return array_map(function ($d) { return json_decode((string) $d, true) ?: []; }, $st->fetchAll(PDO::FETCH_COLUMN));
}
function regUpdate(string $kind, array $e): void {
    db()->prepare('UPDATE registres SET data = ? WHERE kind = ? AND id = ?')->execute([jsonOut($e), $kind, (string) $e['id']]);
}
function regDelete(string $kind, string $id): void {
    db()->prepare('DELETE FROM registres WHERE kind = ? AND id = ?')->execute([$kind, $id]);
}

/* ---------- reprise des anciens fichiers (une seule fois) ---------- */
function dbReadFile(string $f) {
    if (!is_file($f)) return null;
    $raw = (string) file_get_contents($f);
    $p = strpos($raw, "\n");
    return $p === false ? null : json_decode(substr($raw, $p + 1), true);
}
function dbImportFiles(PDO $pdo): void {
    $files = ['tirelires' => DB_DIR . '/tirelires.php', 'don' => DB_DIR . '/dons.php', 'demande' => DB_DIR . '/demandes.php'];
    foreach ($files as $kind => $f) {
        if (!is_file($f)) continue;
        $data = dbReadFile($f) ?: [];
        if ($kind === 'tirelires') {
            foreach ($data as $token => $tl) {
                $ex = $pdo->prepare('SELECT 1 FROM tirelires WHERE token = ?'); $ex->execute([$token]);
                if ($ex->fetchColumn()) continue;
                foreach ($tl['pieces'] ?? [] as $i => $p) {
                    $pdo->prepare('INSERT INTO pieces (token, num, cycle, jour, montant, type, cree) VALUES (?,?,?,?,?,?,?)')
                        ->execute([$token, $tl['id'], (int) ($tl['cycle'] ?? 1), $p['j'], $p['m'], $p['k'] ?? 'plus', $p['t'] ?? dbNow()]);
                    $tl['pieces'][$i]['id'] = (int) $pdo->lastInsertId();
                }
                $pdo->prepare('INSERT INTO tirelires (token, num, cree, maj, nom, telephone, tel9, code_hash, etat, data) VALUES (?,?,?,?,?,?,?,?,?,?)')
                    ->execute([$token, $tl['id'], $tl['cree'] ?? dbNow(), dbNow(), (string) ($tl['nom'] ?? ''), '', '', '', (string) ($tl['etat'] ?? 'ouverte'), jsonOut($tl)]);
            }
        } else {
            foreach ($data as $e) {
                if (empty($e['id'])) continue;
                $ex = $pdo->prepare('SELECT 1 FROM registres WHERE kind = ? AND id = ?'); $ex->execute([$kind, $e['id']]);
                if (!$ex->fetchColumn()) $pdo->prepare('INSERT INTO registres (kind, id, date, data) VALUES (?,?,?,?)')->execute([$kind, $e['id'], $e['date'] ?? dbNow(), jsonOut($e)]);
            }
        }
        @rename($f, substr($f, 0, -4) . '.importe-' . date('Ymd-His') . '.php');
    }
}
