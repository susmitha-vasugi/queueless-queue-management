<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('POST');
$input = request_data();

try {
    // Registration and token creation are one transaction because visitor details
    // are stored directly with their token in this project's schema.
    $token = create_queue_token($pdo, $input);
    json_response([
        'success' => true,
        'message' => 'Queue token generated.',
        'data' => $token,
    ], 201);
} catch (PDOException $exception) {
    database_error_response($exception);
}