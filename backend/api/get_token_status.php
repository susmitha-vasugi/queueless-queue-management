<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('GET');

try {
    if (isset($_GET['phone'])) {
        if (!is_string($_GET['phone'])) {
            json_response([
                'success' => false,
                'message' => 'Phone number must be a string.',
            ], 422);
        }

        $phoneDigits = preg_replace('/\D+/', '', trim($_GET['phone']));
        if ($phoneDigits === null || strlen($phoneDigits) < 10 || strlen($phoneDigits) > 15) {
            json_response([
                'success' => false,
                'message' => 'Enter a phone number containing 10 to 15 digits.',
            ], 422);
        }

        $normalizedMobile = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(t.mobile, '+', ''), ' ', ''), '-', ''), '(', ''), ')', ''), '.', '')";
        $mobileCondition = strlen($phoneDigits) === 10
            ? "RIGHT({$normalizedMobile}, 10) = :phone"
            : "{$normalizedMobile} = :phone";
        $statement = $pdo->prepare(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE {$mobileCondition}
             ORDER BY t.queue_date DESC, t.id DESC
             LIMIT 1"
        );
        $statement->execute(['phone' => $phoneDigits]);
        $token = $statement->fetch();
        $token = $token === false ? null : $token;
    } else {
        $identifierInput = $_GET['token_id']
            ?? $_GET['id']
            ?? $_GET['token_number']
            ?? null;
        if (!is_string($identifierInput) && !is_int($identifierInput)) {
            json_response([
                'success' => false,
                'message' => 'Provide a valid token number, phone number, or token ID.',
            ], 422);
        }
        $identifier = trim((string) $identifierInput);
        if ($identifier === '') {
            json_response([
                'success' => false,
                'message' => 'Provide a token number, phone number, or token ID.',
            ], 422);
        }
        $token = find_queue_token($pdo, $identifier);
    }

    if ($token === null) {
        json_response([
            'success' => false,
            'message' => 'Token not found.',
        ], 404);
    }

    $position = null;
    $estimatedWait = null;
    if ($token['status'] === 'waiting') {
        $waitEstimate = calculate_queue_wait_estimate(
            $pdo,
            (int) $token['id'],
            (string) $token['queue_date']
        );
        $position = $waitEstimate['queue_position'];
        $estimatedWait = $waitEstimate['estimated_wait_minutes'];
    } elseif ($token['status'] === 'serving') {
        $position = 0;
        $estimatedWait = 0;
    }

    json_response([
        'success' => true,
        'data' => [
            'id' => (int) $token['id'],
            'token_number' => format_token_number($token),
            'sequence_number' => (int) $token['token_number'],
            'visitor_name' => $token['visitor_name'],
            'mobile' => $token['mobile'],
            'service_id' => (int) $token['service_id'],
            'service' => $token['service_name'],
            'status' => $token['status'],
            'queue_position' => $position,
            'estimated_wait_minutes' => $estimatedWait,
            'queue_date' => $token['queue_date'],
            'created_at' => $token['created_at'],
            'called_at' => $token['called_at'],
            'completed_at' => $token['completed_at'],
            'skipped_at' => $token['skipped_at'],
        ],
    ]);
} catch (PDOException $exception) {
    database_error_response($exception);
}