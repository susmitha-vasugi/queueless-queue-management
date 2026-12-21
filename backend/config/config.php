<?php
declare(strict_types=1);

const ESTIMATED_SERVICE_MINUTES_PER_TOKEN = 5;

function load_queue_env_file(string $path): array
{
    if (!is_file($path)) {
        return [];
    }

    $lines = file($path, FILE_IGNORE_NEW_LINES);
    if ($lines === false) {
        throw new RuntimeException('Unable to read environment file: ' . $path);
    }

    $values = [];
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#') {
            continue;
        }
        if (strpos($line, 'export ') === 0) {
            $line = substr($line, 7);
        }

        $separator = strpos($line, '=');
        if ($separator === false) {
            continue;
        }

        $name = trim(substr($line, 0, $separator));
        if (!in_array($name, [
            'QUEUELESS_DB_HOST',
            'QUEUELESS_DB_PORT',
            'QUEUELESS_DB_NAME',
            'QUEUELESS_DB_USER',
            'QUEUELESS_DB_PASS',
            'QUEUELESS_ALLOWED_ORIGINS',
        ], true)) {
            continue;
        }

        $value = trim(substr($line, $separator + 1));
        if (
            strlen($value) >= 2
            && (($value[0] === '"' && substr($value, -1) === '"')
                || ($value[0] === "'" && substr($value, -1) === "'"))
        ) {
            $value = substr($value, 1, -1);
        }
        $values[$name] = $value;
    }

    return $values;
}

$projectRoot = dirname(__DIR__, 2);
$fileEnvironment = array_merge(
    load_queue_env_file($projectRoot . '/.env'),
    load_queue_env_file(dirname(__DIR__) . '/.env')
);
$environmentValue = static function (string $name) use ($fileEnvironment) {
    $value = getenv($name);
    if ($value !== false) {
        return $value;
    }
    if (isset($_ENV[$name])) {
        return (string) $_ENV[$name];
    }
    if (isset($_SERVER[$name])) {
        return (string) $_SERVER[$name];
    }
    return $fileEnvironment[$name] ?? false;
};

// Process environment values take precedence over backend/.env and project-root .env.
$databaseHost = $environmentValue('QUEUELESS_DB_HOST');
$databasePort = $environmentValue('QUEUELESS_DB_PORT');
$databaseName = $environmentValue('QUEUELESS_DB_NAME');
$databaseUser = $environmentValue('QUEUELESS_DB_USER');
$databasePassword = $environmentValue('QUEUELESS_DB_PASS');
define('DB_HOST', $databaseHost === false || $databaseHost === '' ? '127.0.0.1' : $databaseHost);
define('DB_PORT', $databasePort === false || $databasePort === '' ? 3306 : $databasePort);
define('DB_NAME', $databaseName === false || $databaseName === '' ? 'queueless_db' : $databaseName);
define('DB_USER', $databaseUser === false || $databaseUser === '' ? 'root' : $databaseUser);
define('DB_PASS', $databasePassword === false ? '' : $databasePassword);
define('DB_CHARSET', 'utf8mb4');

// Allow configured local origins and same-host development origins used by LAN devices.
$allowedOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:8000',
    'http://127.0.0.1:8000',
    'http://localhost:5500',
    'http://127.0.0.1:5500',
];
$configuredAllowedOrigins = $environmentValue('QUEUELESS_ALLOWED_ORIGINS');
if ($configuredAllowedOrigins !== false && trim($configuredAllowedOrigins) !== '') {
    foreach (explode(',', $configuredAllowedOrigins) as $configuredOrigin) {
        $configuredOrigin = trim($configuredOrigin);
        $configuredOriginParts = parse_url($configuredOrigin);
        if (
            !is_array($configuredOriginParts)
            || !in_array($configuredOriginParts['scheme'] ?? '', ['http', 'https'], true)
            || empty($configuredOriginParts['host'])
            || isset($configuredOriginParts['user'])
            || isset($configuredOriginParts['pass'])
            || isset($configuredOriginParts['path'])
            || isset($configuredOriginParts['query'])
            || isset($configuredOriginParts['fragment'])
        ) {
            throw new RuntimeException(
                'QUEUELESS_ALLOWED_ORIGINS must contain comma-separated origins without paths, such as https://app.example.com.'
            );
        }
        $allowedOrigins[] = $configuredOrigin;
    }
}
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
$originParts = parse_url($requestOrigin);
$requestHostParts = parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''));
$originHost = is_array($originParts) ? strtolower($originParts['host'] ?? '') : '';
$requestHost = is_array($requestHostParts) ? strtolower($requestHostParts['host'] ?? '') : '';
$originPort = is_array($originParts) ? (int) ($originParts['port'] ?? 0) : 0;
$sameHostDevelopmentOrigin = $originHost !== ''
    && $originHost === $requestHost
    && in_array($originParts['scheme'] ?? '', ['http', 'https'], true)
    && !isset($originParts['user'])
    && !isset($originParts['pass'])
    && !isset($originParts['path'])
    && !isset($originParts['query'])
    && !isset($originParts['fragment'])
    && in_array($originPort, [3000, 5173, 5500, 8000], true);
header('Vary: Origin');
if (in_array($requestOrigin, $allowedOrigins, true) || $sameHostDevelopmentOrigin) {
    header('Access-Control-Allow-Origin: ' . $requestOrigin);
    header('Access-Control-Allow-Credentials: true');
}
header('Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Requested-With');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function json_response(array $payload, int $statusCode = 200): void
{
    $payload = array_merge([
        'success' => $statusCode >= 200 && $statusCode < 300,
        'data' => null,
        'message' => '',
    ], $payload);

    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function require_method($allowedMethods): void
{
    $allowedMethods = (array) $allowedMethods;
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if (!in_array($method, $allowedMethods, true)) {
        header('Allow: ' . implode(', ', $allowedMethods));
        json_response([
            'success' => false,
            'message' => 'Method not allowed.',
        ], 405);
    }
}

function request_data(): array
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET') {
        return $_GET;
    }

    $contentType = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
    if (strpos($contentType, 'application/json') !== false) {
        $rawBody = file_get_contents('php://input');
        $jsonBody = $rawBody === false ? '' : $rawBody;
        $data = json_decode($jsonBody, true);
        if (
            json_last_error() !== JSON_ERROR_NONE
            || !is_array($data)
            || strpos(ltrim($jsonBody), '{') !== 0
        ) {
            json_response([
                'success' => false,
                'message' => 'The request body must be a valid JSON object.',
            ], 400);
        }
        return $data;
    }

    if ($method === 'POST' && !empty($_POST)) {
        return $_POST;
    }

    $rawBody = file_get_contents('php://input');
    $data = [];
    parse_str($rawBody === false ? '' : $rawBody, $data);
    return $data;
}

function start_admin_session(bool $rememberMe = false): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $rememberLifetime = 60 * 60 * 24 * 30;
    $secureCookie = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    $sameSite = $secureCookie ? 'None' : 'Lax';
    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', (string) $rememberLifetime);
    session_set_cookie_params([
        'lifetime' => $rememberMe ? $rememberLifetime : 0,
        'path' => '/',
        'secure' => $secureCookie,
        'httponly' => true,
        'samesite' => $sameSite,
    ]);
    session_start();

    if (!$rememberMe && !empty($_SESSION['admin_remember_me'])) {
        setcookie(session_name(), session_id(), [
            'expires' => time() + $rememberLifetime,
            'path' => '/',
            'secure' => $secureCookie,
            'httponly' => true,
            'samesite' => $sameSite,
        ]);
    }
}

function require_admin(): void
{
    start_admin_session();
    if (empty($_SESSION['admin_user_id'])) {
        json_response([
            'success' => false,
            'message' => 'Administrator login is required.',
        ], 401);
    }
}

function is_valid_mobile(string $mobile): bool
{
    $digits = preg_replace('/\D/', '', $mobile);
    return strlen($mobile) <= 25
        && preg_match('/^\+?[0-9\s().-]+$/', $mobile) === 1
        && $digits !== null
        && strlen($digits) >= 7
        && strlen($digits) <= 15;
}

function normalize_mobile_digits(string $mobile): string
{
    $digits = preg_replace('/\D+/', '', $mobile);
    if ($digits === null) {
        return '';
    }

    return strlen($digits) >= 10 ? substr($digits, -10) : $digits;
}

function resolve_service_id(PDO $pdo, array $input): ?int
{
    $serviceId = $input['service_id'] ?? null;
    if ($serviceId !== null && $serviceId !== '') {
        $validatedId = filter_var($serviceId, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        if ($validatedId === false) {
            return null;
        }

        $statement = $pdo->prepare(
            'SELECT id FROM services WHERE id = :id AND is_active = 1'
        );
        $statement->execute(['id' => $validatedId]);
        $foundId = $statement->fetchColumn();
        return $foundId === false ? null : (int) $foundId;
    }

    $serviceNameInput = $input['service'] ?? '';
    if (!is_string($serviceNameInput)) {
        return null;
    }
    $serviceName = trim($serviceNameInput);
    if ($serviceName === '') {
        return null;
    }

    $statement = $pdo->prepare(
        'SELECT id FROM services WHERE service_name = :name AND is_active = 1'
    );
    $statement->execute(['name' => $serviceName]);
    $foundId = $statement->fetchColumn();
    return $foundId === false ? null : (int) $foundId;
}

function create_queue_token(PDO $pdo, array $input): array
{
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

    $serviceId = resolve_service_id($pdo, $input);
    if ($serviceId === null) {
        json_response([
            'success' => false,
            'message' => 'Select an active service using service_id or service.',
        ], 422);
    }

    $serviceStatement = $pdo->prepare(
        'SELECT service_name FROM services WHERE id = :id'
    );
    $serviceStatement->execute(['id' => $serviceId]);
    $serviceName = $serviceStatement->fetchColumn();
    if ($serviceName === false) {
        json_response([
            'success' => false,
            'message' => 'The selected service was not found.',
        ], 422);
    }

    $pdo->beginTransaction();
    try {
        $queueDate = (string) $pdo->query('SELECT CURRENT_DATE()')->fetchColumn();
        $pdo->query('SELECT id FROM services FOR UPDATE')->fetchAll();

        $normalizedMobile = normalize_mobile_digits($mobile);
        $storedMobileDigits = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(t.mobile, '+', ''), ' ', ''), '-', ''), '(', ''), ')', ''), '.', '')";
        $mobileCondition = strlen($normalizedMobile) === 10
            ? "RIGHT({$storedMobileDigits}, 10) = :mobile"
            : "{$storedMobileDigits} = :mobile";
        $duplicateStatement = $pdo->prepare(
            "SELECT t.id, t.status, t.token_number, t.service_id, t.queue_date
             FROM queue_tokens t
             WHERE t.queue_date = :queue_date
               AND {$mobileCondition}
             ORDER BY t.created_at DESC, t.id DESC
             LIMIT 1
             FOR UPDATE"
        );
        $duplicateStatement->execute([
            'queue_date' => $queueDate,
            'mobile' => $normalizedMobile,
        ]);
        $existingToken = $duplicateStatement->fetch();
        if ($existingToken !== false) {
            $pdo->rollBack();
            $cancelled = $existingToken['status'] === 'cancelled';
            $tokenNumber = format_token_number($existingToken);
            json_response([
                'success' => false,
                'message' => $cancelled
                    ? "Cancelled Token {$tokenNumber} already exists for this phone number today. A new token cannot be generated today."
                    : "Token {$tokenNumber} has already been generated for this phone number today.",
            ], 409);
        }

        $createCounter = $pdo->prepare(
            'INSERT INTO service_counters (service_id, counter_date, last_token_number)
             VALUES (:service_id, :counter_date, 0)
             ON DUPLICATE KEY UPDATE updated_at = CURRENT_TIMESTAMP'
        );
        $createCounter->execute([
            'service_id' => $serviceId,
            'counter_date' => $queueDate,
        ]);

        $counterStatement = $pdo->prepare(
            'SELECT last_token_number
             FROM service_counters
             WHERE service_id = :service_id AND counter_date = :counter_date
             FOR UPDATE'
        );
        $counterStatement->execute([
            'service_id' => $serviceId,
            'counter_date' => $queueDate,
        ]);
        $tokenNumber = (int) $counterStatement->fetchColumn() + 1;

        $insertToken = $pdo->prepare(
            "INSERT INTO queue_tokens
                (service_id, queue_date, token_number, visitor_name, mobile, status)
             VALUES
                (:service_id, :queue_date, :token_number, :visitor_name, :mobile, 'waiting')"
        );
        $insertToken->execute([
            'service_id' => $serviceId,
            'queue_date' => $queueDate,
            'token_number' => $tokenNumber,
            'visitor_name' => $visitorName,
            'mobile' => $mobile,
        ]);
        $tokenId = (int) $pdo->lastInsertId();

        $updateCounter = $pdo->prepare(
            'UPDATE service_counters
             SET last_token_number = :token_number
             WHERE service_id = :service_id AND counter_date = :counter_date'
        );
        $updateCounter->execute([
            'token_number' => $tokenNumber,
            'service_id' => $serviceId,
            'counter_date' => $queueDate,
        ]);

        $waitEstimate = calculate_queue_wait_estimate($pdo, $tokenId, $queueDate);
        $pdo->commit();

        return [
            'id' => $tokenId,
            'token_number' => format_token_number([
                'queue_date' => $queueDate,
                'service_id' => $serviceId,
                'token_number' => $tokenNumber,
            ]),
            'sequence_number' => $tokenNumber,
            'service_id' => $serviceId,
            'service' => $serviceName,
            'visitor_name' => $visitorName,
            'mobile' => $mobile,
            'status' => 'waiting',
            'queue_position' => $waitEstimate['queue_position'],
            'estimated_wait_minutes' => $waitEstimate['estimated_wait_minutes'],
            'queue_date' => $queueDate,
        ];
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $exception;
    }
}

function calculate_queue_wait_estimate(PDO $pdo, int $tokenId, string $queueDate): array
{
    $today = (string) $pdo->query('SELECT CURRENT_DATE()')->fetchColumn();
    if ($queueDate !== $today) {
        return [
            'queue_position' => 0,
            'estimated_wait_minutes' => 0,
        ];
    }

    $aheadStatement = $pdo->prepare(
        "SELECT COUNT(*)
         FROM queue_tokens AS ahead
         JOIN queue_tokens AS target ON target.id = :token_id
         WHERE ahead.queue_date = :queue_date
           AND target.queue_date = :target_queue_date
           AND (
               ahead.status = 'serving'
               OR (
                   ahead.status = 'waiting'
                   AND (
                       ahead.created_at < target.created_at
                       OR (ahead.created_at = target.created_at AND ahead.id < target.id)
                   )
               )
           )"
    );
    $aheadStatement->execute([
        'token_id' => $tokenId,
        'queue_date' => $queueDate,
        'target_queue_date' => $queueDate,
    ]);
    $tokensAhead = (int) $aheadStatement->fetchColumn();

    return [
        'queue_position' => $tokensAhead + 1,
        'estimated_wait_minutes' => $tokensAhead * ESTIMATED_SERVICE_MINUTES_PER_TOKEN,
    ];
}

function format_token_number(array $token): string
{
    return 'Q-'
        . str_replace('-', '', (string) $token['queue_date'])
        . '-S' . (int) $token['service_id']
        . '-' . str_pad((string) $token['token_number'], 3, '0', STR_PAD_LEFT);
}

function find_queue_token(PDO $pdo, string $identifier): ?array
{
    if (ctype_digit($identifier) && (int) $identifier > 0) {
        $statement = $pdo->prepare(
            'SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.id = :id'
        );
        $statement->execute(['id' => $identifier]);
        $token = $statement->fetch();
        return $token === false ? null : $token;
    }

    if (!preg_match('/^Q-(\d{8})-S(\d+)-(\d+)$/', $identifier, $matches)) {
        return null;
    }

    $dateDigits = $matches[1];
    $queueDate = substr($dateDigits, 0, 4) . '-' . substr($dateDigits, 4, 2) . '-' . substr($dateDigits, 6, 2);
    if (!checkdate((int) substr($queueDate, 5, 2), (int) substr($queueDate, 8, 2), (int) substr($queueDate, 0, 4))) {
        return null;
    }

    $statement = $pdo->prepare(
        'SELECT t.*, s.service_name
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id
         WHERE t.queue_date = :queue_date
           AND t.service_id = :service_id
           AND t.token_number = :token_number'
    );
    $statement->execute([
        'queue_date' => $queueDate,
        'service_id' => (int) $matches[2],
        'token_number' => (int) $matches[3],
    ]);
    $token = $statement->fetch();
    return $token === false ? null : $token;
}

function database_error_response(
    PDOException $exception,
    string $message = 'A database error occurred. Check the server log for details.'
): void
{
    error_log('Queueless database error: ' . $exception->getMessage());
    json_response([
        'success' => false,
        'message' => $message,
    ], 500);
}