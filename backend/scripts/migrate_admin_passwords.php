<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../config/db.php';

$columnsStatement = $pdo->query('SHOW COLUMNS FROM admin_users');
$columns = array_column($columnsStatement->fetchAll(), 'Field');
if (!in_array('id', $columns, true) || !in_array('username', $columns, true)) {
    fwrite(STDERR, "admin_users must contain id and username columns.\n");
    exit(1);
}

if (!in_array('password', $columns, true)) {
    if (in_array('password_hash', $columns, true)) {
        fwrite(STDOUT, 'Database ' . DB_NAME . " already uses password_hash; nothing to migrate.\n");
        exit(0);
    }

    fwrite(STDERR, "admin_users must contain either password or password_hash.\n");
    exit(1);
}

if (!in_array('password_hash', $columns, true)) {
    $pdo->exec(
        'ALTER TABLE admin_users
         ADD COLUMN password_hash VARCHAR(255) NULL'
    );
}

$rowsStatement = $pdo->query(
    'SELECT id, `password`, password_hash
     FROM admin_users'
);
$rows = $rowsStatement->fetchAll();
$updateStatement = $pdo->prepare(
    'UPDATE admin_users
     SET password_hash = :password_hash
     WHERE id = :id'
);

$pdo->beginTransaction();
$migratedCount = 0;
foreach ($rows as $row) {
    if (
        is_string($row['password_hash'])
        && password_get_info($row['password_hash'])['algoName'] !== 'unknown'
    ) {
        continue;
    }
    if (!is_string($row['password']) || $row['password'] === '') {
        $pdo->rollBack();
        fwrite(STDERR, 'Cannot migrate admin user ID ' . (int) $row['id'] . ": its password is empty or invalid.\n");
        exit(1);
    }

    $legacyPasswordInfo = password_get_info($row['password']);
    $storedHash = $legacyPasswordInfo['algoName'] === 'unknown'
        ? password_hash($row['password'], PASSWORD_DEFAULT)
        : $row['password'];
    $updateStatement->execute([
        'password_hash' => $storedHash,
        'id' => $row['id'],
    ]);
    $migratedCount++;
}
$pdo->commit();

$pdo->exec(
    'ALTER TABLE admin_users
     MODIFY password_hash VARCHAR(255) NOT NULL'
);
$pdo->exec('ALTER TABLE admin_users DROP COLUMN `password`');

fwrite(
    STDOUT,
    'Migrated ' . $migratedCount . ' admin account(s) in database ' . DB_NAME
        . '; plaintext password storage has been removed.' . PHP_EOL
);
