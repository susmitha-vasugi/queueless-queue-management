<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('GET');
require_admin();

function token_list_item(array $token): array
{
    return [
        'id' => (int) $token['id'],
        'token_number' => format_token_number($token),
        'sequence_number' => (int) $token['token_number'],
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

function token_management_date_is_valid(string $value): bool
{
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    return $date !== false && $date->format('Y-m-d') === $value;
}

try {
    if (isset($_GET['id'])) {
        $id = filter_var($_GET['id'], FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        if ($id === false) {
            json_response([
                'success' => false,
                'message' => 'id must be a positive integer.',
            ], 422);
        }

        $statement = $pdo->prepare(
            'SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.id = :id'
        );
        $statement->execute(['id' => $id]);
        $token = $statement->fetch();
        if ($token === false) {
            json_response([
                'success' => false,
                'message' => 'Token not found.',
            ], 404);
        }
        json_response([
            'success' => true,
            'data' => token_list_item($token),
        ]);
    }

    $page = filter_var($_GET['page'] ?? 1, FILTER_VALIDATE_INT, [
        'options' => ['min_range' => 1],
    ]);
    $perPage = filter_var($_GET['per_page'] ?? 25, FILTER_VALIDATE_INT, [
        'options' => ['min_range' => 1, 'max_range' => 100],
    ]);
    if ($page === false || $perPage === false) {
        json_response([
            'success' => false,
            'message' => 'page must be positive and per_page must be from 1 to 100.',
        ], 422);
    }

    $statusInput = $_GET['status'] ?? 'all';
    $searchInput = $_GET['search'] ?? '';
    $queueDateInput = $_GET['queue_date'] ?? 'all';
    $fromDate = $_GET['from_date'] ?? '';
    $toDate = $_GET['to_date'] ?? '';
    $fromTime = $_GET['from_time'] ?? '';
    $toTime = $_GET['to_time'] ?? '';
    if (
        !is_string($statusInput)
        || !is_string($searchInput)
        || !is_string($queueDateInput)
        || !is_string($fromDate)
        || !is_string($toDate)
        || !is_string($fromTime)
        || !is_string($toTime)
    ) {
        json_response([
            'success' => false,
            'message' => 'status, search, queue_date, and date/time filters must be strings.',
        ], 422);
    }
    $status = strtolower(trim($statusInput));
    $queueDate = strtolower(trim($queueDateInput));
    $validStatuses = ['all', 'waiting', 'serving', 'completed', 'skipped', 'cancelled'];
    if (!in_array($status, $validStatuses, true)) {
        json_response([
            'success' => false,
            'message' => 'status must be all, waiting, serving, completed, skipped, or cancelled.',
        ], 422);
    }
    if (!in_array($queueDate, ['all', 'today'], true)) {
        json_response([
            'success' => false,
            'message' => 'queue_date must be all or today.',
        ], 422);
    }
    if (
        ($fromDate !== '' && !token_management_date_is_valid($fromDate))
        || ($toDate !== '' && !token_management_date_is_valid($toDate))
    ) {
        json_response([
            'success' => false,
            'message' => 'from_date and to_date must be valid dates in YYYY-MM-DD format.',
        ], 422);
    }
    if (
        ($fromTime !== '' && !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', $fromTime))
        || ($toTime !== '' && !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', $toTime))
    ) {
        json_response([
            'success' => false,
            'message' => 'from_time and to_time must be valid times in HH:MM format.',
        ], 422);
    }
    if ($fromDate !== '' && $toDate !== '' && $fromDate > $toDate) {
        json_response([
            'success' => false,
            'message' => 'from_date must not be after to_date.',
        ], 422);
    }
    if ($fromTime !== '' && $toTime !== '' && $fromTime > $toTime) {
        json_response([
            'success' => false,
            'message' => 'from_time must not be after to_time.',
        ], 422);
    }

    $search = trim($searchInput);
    if (strlen($search) > 100) {
        json_response([
            'success' => false,
            'message' => 'search must not exceed 100 characters.',
        ], 422);
    }

    $conditions = [];
    $parameters = [];
    if ($status !== 'all') {
        $conditions[] = 't.status = :status';
        $parameters['status'] = $status;
    }
    if ($queueDate === 'today') {
        $conditions[] = 't.queue_date = CURRENT_DATE()';
    }
    if ($fromDate !== '') {
        $conditions[] = 'DATE(t.created_at) >= :from_date';
        $parameters['from_date'] = $fromDate;
    }
    if ($toDate !== '') {
        $conditions[] = 'DATE(t.created_at) <= :to_date';
        $parameters['to_date'] = $toDate;
    }
    if ($fromTime !== '') {
        $conditions[] = 'TIME(t.created_at) >= :from_time';
        $parameters['from_time'] = $fromTime . ':00';
    }
    if ($toTime !== '') {
        $conditions[] = 'TIME(t.created_at) <= :to_time';
        $parameters['to_time'] = $toTime . ':59';
    }
    if ($search !== '') {
        $conditions[] = '(t.visitor_name LIKE :search_name
                          OR t.mobile LIKE :search_mobile
                          OR s.service_name LIKE :search_service
                          OR CAST(t.token_number AS CHAR) LIKE :search_sequence
                          OR CAST(t.id AS CHAR) LIKE :search_id
                          OR CONCAT(
                              \'Q-\',
                              DATE_FORMAT(t.queue_date, \'%Y%m%d\'),
                              \'-S\',
                              t.service_id,
                              \'-\',
                              LPAD(t.token_number, 3, \'0\')
                          ) LIKE :search_code)';
        $searchPattern = '%' . $search . '%';
        $parameters['search_name'] = $searchPattern;
        $parameters['search_mobile'] = $searchPattern;
        $parameters['search_service'] = $searchPattern;
        $parameters['search_sequence'] = $searchPattern;
        $parameters['search_id'] = $searchPattern;
        $parameters['search_code'] = $searchPattern;
    }
    $where = $conditions === [] ? '' : ' WHERE ' . implode(' AND ', $conditions);

    $countStatement = $pdo->prepare(
        'SELECT COUNT(*)
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id' . $where
    );
    $countStatement->execute($parameters);
    $total = (int) $countStatement->fetchColumn();

    $offset = ($page - 1) * $perPage;
    $listStatement = $pdo->prepare(
        'SELECT t.*, s.service_name
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id'
         . $where
         . ' ORDER BY t.queue_date DESC, t.created_at DESC, t.id DESC
             LIMIT :limit OFFSET :offset'
    );
    foreach ($parameters as $key => $value) {
        $listStatement->bindValue(':' . $key, $value);
    }
    $listStatement->bindValue(':limit', $perPage, PDO::PARAM_INT);
    $listStatement->bindValue(':offset', $offset, PDO::PARAM_INT);
    $listStatement->execute();

    json_response([
        'success' => true,
        'data' => array_map('token_list_item', $listStatement->fetchAll()),
        'pagination' => [
            'page' => $page,
            'per_page' => $perPage,
            'total' => $total,
            'total_pages' => (int) ceil($total / $perPage),
        ],
    ]);
} catch (PDOException $exception) {
    database_error_response($exception);
}