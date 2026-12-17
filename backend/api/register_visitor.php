<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('POST');
$input = request_data();

try {
    // Visitor details and the first queue token are saved atomically in queue_tokens.
    $token = create_queue_token($pdo, $input);
    json_response([
        'success' => true,
        'message' => 'Visitor registered and token generated.',
        'data' => $token,
    ], 201);
} catch (PDOException $exception) {
    database_error_response($exception);
}