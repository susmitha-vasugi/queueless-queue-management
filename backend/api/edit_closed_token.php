<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('PATCH');
require_admin();
$input = request_data();

$tokenIdInput = $input['token_id'] ?? $input['id'] ?? null;
if (!is_string($tokenIdInput) && !is_int($tokenIdInput)) {
    json_response([
        'success' => false,
        'message' => 'token_id must be a positive integer.',
    ], 422);
}
$tokenId = filter_var($tokenIdInput, FILTER_VALIDATE_INT, [
    'options' => ['min_range' => 1],
]);
$visitorNameInput = $input['visitor_name'] ?? $input['visitorName'] ?? null;
$mobileInput = $input['mobile'] ?? null;
if (!is_string($visitorNameInput) || !is_string($mobileInput)) {
    json_response([
        'success' => false,
        'message' => 'visitor_name and mobile must be strings.',
    ], 422);
}
$visitorName = trim($visitorNameInput);
$mobile = trim($mobileInput);
$nameLength = function_exists('mb_strlen') ? mb_strlen($visitorName) : strlen($visitorName);

if ($tokenId === false || $tokenId === null) {
    json_response([
        'success' => false,
        'message' => 'token_id must be a positive integer.',
    ], 422);
}
if ($nameLength < 2 || $nameLength > 100 || preg_match('/[\x00-\x1F\x7F]/', $visitorName)) {
    json_response([
        'success' => false,
        'message' => 'Visitor name must contain 2 to 100 characters.',
    ], 422);
}
if (!is_valid_mobile($mobile)) {
    json_response([
        'success' => false,
        'message' => 'Enter a valid mobile number containing 7 to 15 digits.',
    ], 422);
}

try {
    $pdo->beginTransaction();
    $statement = $pdo->prepare(
        'SELECT t.*, s.service_name
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id
         WHERE t.id = :id
         FOR UPDATE'
    );
    $statement->execute(['id' => $tokenId]);
    $token = $statement->fetch();

    if ($token === false) {
        $pdo->rollBack();
        json_response([
            'success' => false,
            'message' => 'Token not found.',
        ], 404);
    }
    if (!in_array($token['status'], ['completed', 'skipped'], true)) {
        $pdo->rollBack();
        json_response([
            'success' => false,
            'message' => 'Only completed or skipped tokens can be edited.',
        ], 409);
    }

    $serviceId = (int) $token['service_id'];
    $hasServiceInput = array_key_exists('service_id', $input) || array_key_exists('service', $input);
    if ($hasServiceInput) {
        $serviceId = resolve_service_id($pdo, $input);
        if ($serviceId === null) {
            $pdo->rollBack();
            json_response([
                'success' => false,
                'message' => 'Select an active service.',
            ], 422);
        }
    }

    $update = $pdo->prepare(
        'UPDATE queue_tokens
         SET visitor_name = :visitor_name,
             mobile = :mobile,
             service_id = :service_id
         WHERE id = :id AND status IN (\'completed\', \'skipped\')'
    );
    $update->execute([
        'visitor_name' => $visitorName,
        'mobile' => $mobile,
        'service_id' => $serviceId,
        'id' => $tokenId,
    ]);
    $pdo->commit();

    $resultStatement = $pdo->prepare(
        'SELECT t.*, s.service_name
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id
         WHERE t.id = :id'
    );
    $resultStatement->execute(['id' => $tokenId]);
    $updatedToken = $resultStatement->fetch();

    json_response([
        'success' => true,
        'message' => 'Closed token details updated.',
        'data' => [
            'id' => (int) $updatedToken['id'],
            'token_number' => format_token_number($updatedToken),
            'visitor_name' => $updatedToken['visitor_name'],
            'mobile' => $updatedToken['mobile'],
            'service_id' => (int) $updatedToken['service_id'],
            'service' => $updatedToken['service_name'],
            'status' => $updatedToken['status'],
        ],
    ]);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($exception->getCode() === '23000') {
        json_response([
            'success' => false,
            'message' => 'The service change conflicts with an existing token number.',
        ], 409);
    }
    database_error_response($exception);
}