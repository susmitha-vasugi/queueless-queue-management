<?php
declare(strict_types=1);

$requestUri = $_SERVER['REQUEST_URI'] ?? '/';
$acceptHeader = strtolower($_SERVER['HTTP_ACCEPT'] ?? '');

if (strpos($acceptHeader, 'application/json') !== false) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => true,
        'message' => 'Queueless PHP API server is running.',
        'api_base' => '/backend/api',
        'frontend_dev_url' => 'http://localhost:5173',
    ], JSON_UNESCAPED_SLASHES);
    exit;
}

header('Content-Type: text/html; charset=utf-8');
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Queueless Backend API</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 680px; padding: 0 1rem; color: #1e293b; line-height: 1.6; }
    code { background: #f1f5f9; padding: 0.15rem 0.4rem; border-radius: 4px; }
    a { color: #2563eb; }
    .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 1.25rem; background: #f8fafc; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Queueless PHP Backend</h1>
    <p>The PHP API server is running. Open the React frontend at <a href="http://localhost:5173">http://localhost:5173</a> (started via <code>npm run dev</code> in <code>frontend/</code>).</p>
    <p>API health check: <a href="/backend/api/public_display.php"><code>/backend/api/public_display.php</code></a></p>
  </div>
</body>
</html>
