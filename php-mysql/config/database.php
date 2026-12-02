<?php
declare(strict_types=1);

define('DB_HOST', getenv('HH_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('HH_DB_PORT') ?: '3306');
define('DB_NAME', getenv('HH_DB_NAME') ?: 'harvesting_health');
define('DB_USER', getenv('HH_DB_USER') ?: 'root');
define('DB_PASS', getenv('HH_DB_PASS') ?: '');

function getPDO(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        DB_HOST,
        DB_PORT,
        DB_NAME
    );

    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

function jsonResponse(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function getJsonInput(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function getBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if (!$header && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $k => $v) {
            if (strtolower((string)$k) === 'authorization') {
                $header = (string)$v;
                break;
            }
        }
    }

    if (preg_match('/Bearer\s+(.+)/i', $header, $matches)) {
        return trim($matches[1]);
    }
    return null;
}

function sanitizeUser(array $user): array
{
    unset($user['password_hash']);
    $user['id'] = (int)$user['id'];
    $user['onboarding_completed'] = (bool)$user['onboarding_completed'];
    $user['weight_kg'] = $user['weight_kg'] !== null ? (float)$user['weight_kg'] : null;
    $user['height_cm'] = $user['height_cm'] !== null ? (float)$user['height_cm'] : null;
    $user['target_diet_meals'] = (int)$user['target_diet_meals'];
    $user['target_exercise_mins'] = (int)$user['target_exercise_mins'];
    $user['target_sleep_hours'] = (float)$user['target_sleep_hours'];
    $user['target_water_liters'] = (float)$user['target_water_liters'];
    $user['penalty_rate'] = (int)$user['penalty_rate'];
    $user['commitment_deposit'] = (int)$user['commitment_deposit'];
    $user['penalty_balance'] = (int)$user['penalty_balance'];
    $user['healthy_savings'] = (int)$user['healthy_savings'];
    $user['health_bar'] = (int)$user['health_bar'];
    $user['streak_days'] = (int)$user['streak_days'];
    $user['consultation_fee'] = (int)$user['consultation_fee'];
    return $user;
}

function getAuthUser(PDO $pdo): ?array
{
    $token = getBearerToken();
    if (!$token) {
        return null;
    }

    $stmt = $pdo->prepare('SELECT user_id, expires_at FROM sessions WHERE token = ? LIMIT 1');
    $stmt->execute([$token]);
    $session = $stmt->fetch();

    if (!$session) {
        return null;
    }

    if (strtotime((string)$session['expires_at']) < time()) {
        $pdo->prepare('DELETE FROM sessions WHERE token = ?')->execute([$token]);
        return null;
    }

    $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uStmt->execute([(int)$session['user_id']]);
    $user = $uStmt->fetch();

    return $user ?: null;
}

function requireAuth(PDO $pdo): array
{
    $user = getAuthUser($pdo);
    if (!$user) {
        jsonResponse(['error' => 'Sesi tidak valid. Silakan masuk terlebih dahulu.'], 401);
    }
    return $user;
}

function createSessionToken(PDO $pdo, int $userId): string
{
    $token = bin2hex(random_bytes(32));
    $expiresAt = date('Y-m-d H:i:s', time() + 14 * 24 * 60 * 60);
    $stmt = $pdo->prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)');
    $stmt->execute([$token, $userId, $expiresAt]);
    return $token;
}
