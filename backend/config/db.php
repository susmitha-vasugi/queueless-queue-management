<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

$dsn = sprintf(
'mysql:host=%s;port=%s;dbname=%s;charset=%s',
DB_HOST,
DB_PORT,
DB_NAME,
DB_CHARSET
);

try {
$pdo = new PDO($dsn, DB_USER, DB_PASS, [
PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
PDO::ATTR_EMULATE_PREPARES => false,
]);
} catch (PDOException $exception) {
database_error_response(
    $exception,
    'Unable to connect to the database. Verify QUEUELESS_DB_HOST, QUEUELESS_DB_PORT, QUEUELESS_DB_NAME, QUEUELESS_DB_USER, and QUEUELESS_DB_PASS.'
);
}