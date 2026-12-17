<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('GET');
require_admin();

try {
    $statement = $pdo->query(
        "SELECT
            COUNT(*) AS total_tokens,
            COALESCE(SUM(status = 'waiting'), 0) AS waiting_visitors,
            COALESCE(SUM(status = 'completed'), 0) AS completed_tokens
         FROM queue_tokens
         WHERE queue_date = CURRENT_DATE()"
    );
    $stats = $statement->fetch();

    $averageWaitStatement = $pdo->query(
        "SELECT
            AVG(
                CASE
                    WHEN queue_date = CURRENT_DATE()
                    THEN TIMESTAMPDIFF(SECOND, created_at, called_at) / 60
                END
            ) AS today_average_minutes,
            AVG(TIMESTAMPDIFF(SECOND, created_at, called_at) / 60)
                AS last_7_days_average_minutes
         FROM queue_tokens
         WHERE queue_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 6 DAY)
           AND queue_date <= CURRENT_DATE()
           AND called_at IS NOT NULL"
    );
    $averageWaits = $averageWaitStatement->fetch();
    $averageWaitToday = $averageWaits['today_average_minutes'] === null
        ? null
        : round((float) $averageWaits['today_average_minutes'], 1);
    $averageWaitLast7Days = $averageWaits['last_7_days_average_minutes'] === null
        ? null
        : round((float) $averageWaits['last_7_days_average_minutes'], 1);

    $hourlyStatement = $pdo->query(
        "SELECT HOUR(created_at) AS hour, COUNT(*) AS token_count
         FROM queue_tokens
         WHERE queue_date = CURRENT_DATE()
         GROUP BY HOUR(created_at)"
    );
    $tokensPerHour = array_fill(0, 24, 0);
    foreach ($hourlyStatement->fetchAll() as $hourlyCount) {
        $tokensPerHour[(int) $hourlyCount['hour']] = (int) $hourlyCount['token_count'];
    }

    $servingStatement = $pdo->query(
        "SELECT t.*, s.service_name
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id
         WHERE t.queue_date = CURRENT_DATE() AND t.status = 'serving'
         ORDER BY t.called_at ASC, t.id ASC
         LIMIT 1"
    );
    $currentlyServing = $servingStatement->fetch();

    $activityStatement = $pdo->query(
        "SELECT
            id AS token_id,
            token_number,
            queue_date,
            service_id,
            visitor_name,
            'Registered' AS activity,
            'waiting' AS status,
            created_at AS occurred_at
         FROM queue_tokens
         WHERE queue_date = CURRENT_DATE()
         UNION ALL
         SELECT
            id AS token_id,
            token_number,
            queue_date,
            service_id,
            visitor_name,
            'Called to counter' AS activity,
            'serving' AS status,
            called_at AS occurred_at
         FROM queue_tokens
         WHERE queue_date = CURRENT_DATE() AND called_at IS NOT NULL
         UNION ALL
         SELECT
            id AS token_id,
            token_number,
            queue_date,
            service_id,
            visitor_name,
            'Service closed' AS activity,
            'completed' AS status,
            completed_at AS occurred_at
         FROM queue_tokens
         WHERE queue_date = CURRENT_DATE() AND completed_at IS NOT NULL
         UNION ALL
         SELECT
            id AS token_id,
            token_number,
            queue_date,
            service_id,
            visitor_name,
            'Skipped (no show)' AS activity,
            'skipped' AS status,
            skipped_at AS occurred_at
         FROM queue_tokens
         WHERE queue_date = CURRENT_DATE() AND skipped_at IS NOT NULL
         ORDER BY occurred_at DESC, token_id DESC
         LIMIT 10"
    );
    $recentActivity = array_map(
        static function (array $activity): array {
            return [
                'id' => (int) $activity['token_id'] . '-' . strtolower(str_replace(' ', '-', $activity['activity'])),
                'token_number' => format_token_number($activity),
                'visitor_name' => $activity['visitor_name'],
                'activity' => $activity['activity'],
                'status' => $activity['status'],
                'occurred_at' => $activity['occurred_at'],
            ];
        },
        $activityStatement->fetchAll()
    );

    json_response([
        'success' => true,
        'data' => [
            'total_tokens' => (int) $stats['total_tokens'],
            'waiting_visitors' => (int) $stats['waiting_visitors'],
            'completed_tokens' => (int) $stats['completed_tokens'],
            'average_wait_minutes' => $averageWaitToday,
            'average_wait_last_7_days_minutes' => $averageWaitLast7Days,
            'tokens_per_hour' => $tokensPerHour,
            'currently_serving' => $currentlyServing === false
                ? null
                : [
                    'token_number' => format_token_number($currentlyServing),
                    'visitor_name' => $currentlyServing['visitor_name'],
                ],
            'recent_activity' => $recentActivity,
        ],
    ]);
} catch (PDOException $exception) {
    database_error_response($exception);
}