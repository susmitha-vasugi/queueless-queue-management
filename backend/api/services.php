<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('GET');

try {
    $statement = $pdo->query(
        'SELECT id, service_name
         FROM services
         WHERE is_active = 1
         ORDER BY service_name ASC'
    );

    $services = array_map(
        static fn (array $service): array => [
            'id' => (int) $service['id'],
            'service_name' => $service['service_name'],
        ],
        $statement->fetchAll()
    );

    json_response([
        'success' => true,
        'data' => $services,
    ]);
} catch (PDOException $exception) {
    database_error_response($exception);
}
