<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('POST');
$input = request_data();

$tokenId = filter_var($input['token_id'] ?? null, FILTER_VALIDATE_INT, [
    'options' => ['min_range' => 1],
]);
$mobileInput = $input['mobile'] ?? null;
if ($tokenId === false || !is_string($mobileInput) || !is_valid_mobile(trim($mobileInput))) {
    json_response([
        'success' => false,
        'message' => 'A valid token_id and mobile number are required.',
    ], 422);
}
$mobile = trim($mobileInput);
$mobileDigits = preg_replace('/\D+/', '', $mobile);

try {
    $pdo->beginTransaction();
    $statement = $pdo->prepare(
        'SELECT t.*, s.service_name
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id
         WHERE t.id = :id AND t.queue_date = CURRENT_DATE()
         FOR UPDATE'
    );
    $statement->execute(['id' => $tokenId]);
    $token = $statement->fetch();

    $storedMobileDigits = $token === false
        ? ''
        : preg_replace('/\D+/', '', (string) $token['mobile']);
    if (
        $token === false
        || $mobileDigits === null
        || $storedMobileDigits === null
        || !hash_equals($storedMobileDigits, $mobileDigits)
    ) {
        $pdo->rollBack();
        json_response([
            'success' => false,
            'message' => 'Token not found or mobile number does not match.',
        ], 404);
    }

    if ($token['status'] !== 'waiting') {
        $pdo->rollBack();
        json_response([
            'success' => false,
            'message' => 'Only waiting tokens can be cancelled.',
        ], 409);
    }

    $update = $pdo->prepare(
        "UPDATE queue_tokens SET status = 'cancelled' WHERE id = :id AND status = 'waiting'"
    );
    $update->execute(['id' => $tokenId]);
    if ($update->rowCount() !== 1) {
        $pdo->rollBack();
        json_response([
            'success' => false,
            'message' => 'The token status changed before it could be cancelled. Refresh and try again.',
        ], 409);
    }
    $pdo->commit();

    json_response([
        'success' => true,
        'message' => 'Token cancelled.',
        'data' => [
            'id' => (int) $token['id'],
            'token_number' => format_token_number($token),
            'visitor_name' => $token['visitor_name'],
            'service_id' => (int) $token['service_id'],
            'service' => $token['service_name'],
            'status' => 'cancelled',
            'created_at' => $token['created_at'],
        ],
    ]);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    database_error_response($exception);
}
