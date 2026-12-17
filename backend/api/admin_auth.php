<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method(['GET', 'POST']);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$input = $method === 'POST' ? request_data() : [];
$actionInput = $input['action'] ?? 'login';
if (!is_string($actionInput)) {
    json_response([
        'success' => false,
        'message' => 'Action must be login, logout, or register.',
    ], 422);
}
$action = strtolower(trim($actionInput));
$rememberMe = false;
if ($action === 'login') {
    $rememberMeInput = $input['remember_me'] ?? false;
    if (!is_bool($rememberMeInput)) {
        json_response([
            'success' => false,
            'message' => 'Remember me must be true or false.',
        ], 422);
    }
    $rememberMe = $rememberMeInput;
}
start_admin_session($rememberMe);
if ($method === 'GET') {
    $authenticated = !empty($_SESSION['admin_user_id']);
    json_response([
        'success' => true,
        'authenticated' => $authenticated,
        'admin' => $authenticated
            ? [
                'id' => (int) $_SESSION['admin_user_id'],
                'username' => (string) $_SESSION['admin_username'],
            ]
            : null,
    ]);
}
if ($action === 'logout') {
    $cookieParams = session_get_cookie_params();
    $_SESSION = [];
    session_destroy();
    setcookie(session_name(), '', [
        'expires' => time() - 42000,
        'path' => $cookieParams['path'] ?: '/',
        'domain' => $cookieParams['domain'],
        'secure' => $cookieParams['secure'],
        'httponly' => $cookieParams['httponly'],
        'samesite' => $cookieParams['samesite'] ?? 'Lax',
    ]);
    
    json_response([
        'success' => true,
        'message' => 'Administrator logged out.',
    ]);
}
if ($action !== 'login' && $action !== 'register') {
    json_response([
        'success' => false,
        'message' => 'Action must be login, logout, or register.',
    ], 422);
}
if ($action === 'register') {
    require_admin();
}

$usernameInput = $input['username'] ?? null;
$passwordInput = $input['password'] ?? null;
if (!is_string($usernameInput) || !is_string($passwordInput)) {
    json_response([
        'success' => false,
        'message' => 'Username and password must be strings.',
    ], 422);
}
$username = trim($usernameInput);
$password = $passwordInput;
if ($username === '' || strlen($username) > 64 || $password === '') {
    json_response([
        'success' => false,
        'message' => 'Enter a valid username and password.',
    ], 422);
}

if ($action === 'register' && (strlen($password) < 8 || strlen($password) > 72)) {
    json_response([
        'success' => false,
        'message' => 'Password must be at least 8 characters and no more than 72 bytes.',
    ], 422);
}

try {
    if ($action === 'register') {
        $statement = $pdo->prepare(
            'INSERT INTO admin_users (username, password_hash)
             VALUES (:username, :password_hash)'
        );
        $statement->execute([
            'username' => $username,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
        ]);
        $adminId = (int) $pdo->lastInsertId();

        json_response([
            'success' => true,
            'message' => 'Account created successfully.',
            'admin' => [
                'id' => $adminId,
                'username' => $username,
            ],
        ], 201);
    }

    $statement = $pdo->prepare(
        'SELECT id, username, password_hash
         FROM admin_users
         WHERE username = :username
         LIMIT 1'
    );
    $statement->execute(['username' => $username]);
    $admin = $statement->fetch();

    if (
        $admin === false
        || !is_string($admin['password_hash'])
        || !password_verify($password, $admin['password_hash'])
    ) {
        json_response([
            'success' => false,
            'message' => 'Invalid username or password.',
        ], 401);
    }

    if (password_needs_rehash($admin['password_hash'], PASSWORD_DEFAULT)) {
        $rehashStatement = $pdo->prepare(
            'UPDATE admin_users
             SET password_hash = :password_hash
             WHERE id = :id'
        );
        $rehashStatement->execute([
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'id' => $admin['id'],
        ]);
    }

    session_regenerate_id(true);
    $_SESSION['admin_user_id'] = (int) $admin['id'];
    $_SESSION['admin_username'] = $admin['username'];
    $_SESSION['admin_remember_me'] = $rememberMe;

    json_response([
        'success' => true,
        'message' => 'Login successful.',
        'admin' => [
            'id' => (int) $admin['id'],
            'username' => $admin['username'],
        ],
    ]);
} catch (PDOException $exception) {
    if (
        $action === 'register'
        && $exception->getCode() === '23000'
        && (int) ($exception->errorInfo[1] ?? 0) === 1062
    ) {
        json_response([
            'success' => false,
            'message' => 'That User ID is already in use.',
        ], 409);
    }
    database_error_response($exception);
}