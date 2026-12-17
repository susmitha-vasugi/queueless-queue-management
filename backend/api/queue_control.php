<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method(['GET', 'POST', 'PATCH']);
require_admin();

function queue_token_summary(array $token): array
{
    return [
        'id' => (int) $token['id'],
        'token_number' => format_token_number($token),
        'visitor_name' => $token['visitor_name'],
        'mobile' => $token['mobile'],
        'service_id' => (int) $token['service_id'],
        'service' => $token['service_name'],
        'status' => $token['status'],
        'queue_date' => $token['queue_date'],
        'created_at' => $token['created_at'],
        'called_at' => $token['called_at'],
        'completed_at' => $token['completed_at'],
        'skipped_at' => $token['skipped_at'],
    ];
}

function mark_queue_token_serving(PDO $pdo, array &$token): void
{
    $updateToken = $pdo->prepare(
        "UPDATE queue_tokens
         SET status = 'serving', called_at = CURRENT_TIMESTAMP
         WHERE id = :id AND status = 'waiting'"
    );
    $updateToken->execute(['id' => $token['id']]);
    if ($updateToken->rowCount() !== 1) {
        throw new RuntimeException('The selected waiting token changed. Refresh and try again.');
    }

    $counter = $pdo->prepare(
        'INSERT INTO service_counters
            (service_id, counter_date, last_token_number, current_token_id)
         VALUES
            (:service_id, :counter_date, :last_token_number, :token_id)
         ON DUPLICATE KEY UPDATE current_token_id = VALUES(current_token_id)'
    );
    $counter->execute([
        'service_id' => $token['service_id'],
        'counter_date' => $token['queue_date'],
        'last_token_number' => $token['token_number'],
        'token_id' => $token['id'],
    ]);

    $token['status'] = 'serving';
    $token['called_at'] = date('Y-m-d H:i:s');
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $currentStatement = $pdo->query(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.queue_date = CURRENT_DATE() AND t.status = 'serving'
             ORDER BY t.called_at ASC, t.id ASC
             LIMIT 1"
        );
        $current = $currentStatement->fetch();

        $waitingStatement = $pdo->query(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.queue_date = CURRENT_DATE() AND t.status = 'waiting'
             ORDER BY t.created_at ASC, t.id ASC"
        );
        $waiting = $waitingStatement->fetchAll();

        $todayTokensStatement = $pdo->query(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.queue_date = CURRENT_DATE()
             ORDER BY CASE t.status
                 WHEN 'serving' THEN 0
                 WHEN 'waiting' THEN 1
                 WHEN 'completed' THEN 2
                 WHEN 'skipped' THEN 3
                 WHEN 'cancelled' THEN 4
                 ELSE 5
             END, t.created_at ASC, t.id ASC"
        );
        $todayTokens = $todayTokensStatement->fetchAll();

        json_response([
            'success' => true,
            'data' => [
                'currently_serving' => $current === false ? null : queue_token_summary($current),
                'waiting_tokens' => array_map('queue_token_summary', $waiting),
                'waiting_visitors' => count($waiting),
                'today_tokens' => array_map('queue_token_summary', $todayTokens),
            ],
        ]);
    }

    $input = request_data();
    $actionInput = $input['action'] ?? '';
    if (!is_string($actionInput)) {
        json_response([
            'success' => false,
            'message' => 'Action must be a string.',
        ], 422);
    }
    $action = strtolower(trim($actionInput));

    if ($method === 'POST') {
        if (!in_array($action, ['call_next', 'serve', 'call_token'], true)) {
            json_response([
                'success' => false,
                'message' => 'POST action must be call_next, serve, or call_token.',
            ], 422);
        }

        $tokenId = null;
        if (in_array($action, ['serve', 'call_token'], true)) {
            $tokenId = filter_var($input['token_id'] ?? null, FILTER_VALIDATE_INT, [
                'options' => ['min_range' => 1],
            ]);
            if ($tokenId === false) {
                json_response([
                    'success' => false,
                    'message' => 'token_id must be a positive integer.',
                ], 422);
            }
        }

        $pdo->beginTransaction();
        // Lock the service rows so concurrent call-next requests cannot serve two tokens.
        $pdo->query('SELECT id FROM services FOR UPDATE')->fetchAll();
        $currentStatement = $pdo->query(
            "SELECT id, service_id, queue_date
             FROM queue_tokens
             WHERE queue_date = CURRENT_DATE() AND status = 'serving'
             ORDER BY called_at ASC, id ASC
             LIMIT 1 FOR UPDATE"
        );
        $current = $currentStatement->fetch();
        if ($current !== false && $action !== 'call_token') {
            $pdo->rollBack();
            json_response([
                'success' => false,
                'message' => 'Complete or skip the current token before calling the next visitor.',
            ], 409);
        }

        if (in_array($action, ['serve', 'call_token'], true)) {
            $nextStatement = $pdo->prepare(
                "SELECT t.*, s.service_name
                 FROM queue_tokens t
                 JOIN services s ON s.id = t.service_id
                 WHERE t.id = :id
                   AND t.queue_date = CURRENT_DATE()
                   AND t.status = 'waiting'
                 FOR UPDATE"
            );
            $nextStatement->execute(['id' => $tokenId]);
        } else {
            $nextStatement = $pdo->query(
                "SELECT t.*, s.service_name
                 FROM queue_tokens t
                 JOIN services s ON s.id = t.service_id
                 WHERE t.queue_date = CURRENT_DATE() AND t.status = 'waiting'
                 ORDER BY t.created_at ASC, t.id ASC
                 LIMIT 1
                 FOR UPDATE"
            );
        }
        $next = $nextStatement->fetch();
        if ($next === false) {
            $pdo->rollBack();
            json_response([
                'success' => false,
                'message' => in_array($action, ['serve', 'call_token'], true)
                    ? 'The selected token is not waiting today.'
                    : 'There are no waiting tokens.',
            ], 404);
        }

        if ($action === 'call_token' && $current !== false) {
            $completeCurrent = $pdo->prepare(
                "UPDATE queue_tokens
                 SET status = 'completed', completed_at = CURRENT_TIMESTAMP
                 WHERE id = :id AND status = 'serving'"
            );
            $completeCurrent->execute(['id' => $current['id']]);
            if ($completeCurrent->rowCount() !== 1) {
                $pdo->rollBack();
                json_response([
                    'success' => false,
                    'message' => 'The active token changed while the queue was being updated. Refresh and try again.',
                ], 409);
            }

            $clearCounter = $pdo->prepare(
                'UPDATE service_counters
                 SET current_token_id = NULL
                 WHERE service_id = :service_id
                   AND counter_date = :counter_date
                   AND current_token_id = :token_id'
            );
            $clearCounter->execute([
                'service_id' => $current['service_id'],
                'counter_date' => $current['queue_date'],
                'token_id' => $current['id'],
            ]);
        }

        mark_queue_token_serving($pdo, $next);
        $pdo->commit();

        json_response([
            'success' => true,
            'message' => $action === 'call_token'
                ? 'Selected token is now being served.'
                : 'Token is now being served.',
            'data' => queue_token_summary($next),
        ]);
    }

    if (!in_array($action, ['complete', 'skip', 'close_and_advance', 'skip_waiting'], true)) {
        json_response([
            'success' => false,
            'message' => 'PATCH action must be complete, skip, close_and_advance, or skip_waiting.',
        ], 422);
    }

    $tokenId = $input['token_id'] ?? null;
    if ($tokenId !== null && $tokenId !== '') {
        $tokenId = filter_var($tokenId, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        if ($tokenId === false) {
            json_response([
                'success' => false,
                'message' => 'token_id must be a positive integer.',
            ], 422);
        }
    }
    if (
        in_array($action, ['close_and_advance', 'skip_waiting'], true)
        && ($tokenId === null || $tokenId === '')
    ) {
        json_response([
            'success' => false,
            'message' => 'token_id is required for this action.',
        ], 422);
    }

    $pdo->beginTransaction();
    if ($action === 'skip_waiting') {
        $currentStatement = $pdo->prepare(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.id = :id
               AND t.queue_date = CURRENT_DATE()
               AND t.status = 'waiting'
             FOR UPDATE"
        );
        $currentStatement->execute(['id' => $tokenId]);
    } elseif ($tokenId === null || $tokenId === '') {
        $currentStatement = $pdo->query(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.queue_date = CURRENT_DATE() AND t.status = 'serving'
             ORDER BY t.called_at ASC, t.id ASC
             LIMIT 1
             FOR UPDATE"
        );
    } else {
        $currentStatement = $pdo->prepare(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.id = :id
               AND t.queue_date = CURRENT_DATE()
               AND t.status = 'serving'
             FOR UPDATE"
        );
        $currentStatement->execute(['id' => $tokenId]);
    }
    $current = $currentStatement->fetch();
    if ($current === false) {
        $pdo->rollBack();
        json_response([
            'success' => false,
            'message' => $action === 'skip_waiting'
                ? 'The selected token is not waiting today.'
                : 'There is no matching token currently being served.',
        ], 404);
    }

    $isCompleting = in_array($action, ['complete', 'close_and_advance'], true);
    $newStatus = $isCompleting ? 'completed' : 'skipped';
    $timestampColumn = $isCompleting ? 'completed_at' : 'skipped_at';
    $expectedStatus = $action === 'skip_waiting' ? 'waiting' : 'serving';
    $update = $pdo->prepare(
        "UPDATE queue_tokens
         SET status = :status, {$timestampColumn} = CURRENT_TIMESTAMP
         WHERE id = :id AND status = :expected_status"
    );
    $update->execute([
        'status' => $newStatus,
        'id' => $current['id'],
        'expected_status' => $expectedStatus,
    ]);
    if ($expectedStatus === 'serving') {
        $clearCounter = $pdo->prepare(
            'UPDATE service_counters
             SET current_token_id = NULL
             WHERE service_id = :service_id
               AND counter_date = :counter_date
               AND current_token_id = :token_id'
        );
        $clearCounter->execute([
            'service_id' => $current['service_id'],
            'counter_date' => $current['queue_date'],
            'token_id' => $current['id'],
        ]);
    }

    $pdo->commit();

    $current['status'] = $newStatus;
    $current[$timestampColumn] = date('Y-m-d H:i:s');
    $response = [
        'success' => true,
        'message' => 'Token marked as ' . $newStatus . '.',
        'data' => queue_token_summary($current),
    ];
    json_response($response);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    database_error_response($exception);
} catch (RuntimeException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    json_response([
        'success' => false,
        'message' => $exception->getMessage(),
    ], 409);
}