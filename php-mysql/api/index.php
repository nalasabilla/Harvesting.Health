<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

try {
    $pdo = getPDO();
} catch (Throwable $e) {
    jsonResponse([
        'error' => 'Koneksi MySQL gagal. Pastikan MySQL aktif dan database harvesting_health sudah diimpor.',
    ], 500);
}

$method = $_SERVER['REQUEST_METHOD'];
$route = trim((string)($_GET['route'] ?? ''), '/');
if ($route === '') {
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    if (preg_match('#/api/(.*)$#', $uriPath, $m)) {
        $route = trim($m[1], '/');
    }
}

$body = getJsonInput();

// ---------- AUTH & ACCOUNT MANAGEMENT ----------

if ($method === 'POST' && $route === 'auth/register') {
    $rawUsername = preg_replace('/^@+/', '', strtolower(trim((string)($body['username'] ?? ''))));
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');
    $role = in_array($body['role'] ?? '', ['member', 'petugas', 'ahli_gizi'], true)
        ? $body['role']
        : 'member';
    $specialization = $role === 'ahli_gizi'
        ? trim((string)($body['specialization'] ?? 'Nutrisi Holistik & Gaya Hidup'))
        : null;

    if (!preg_match('/^[a-z0-9_.]{3,24}$/', $rawUsername)) {
        jsonResponse([
            'error' => 'Username unik harus 3-24 karakter (huruf kecil, angka, titik, atau garis bawah).',
        ], 400);
    }
    if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(['error' => 'Alamat email aktif tidak valid.'], 400);
    }
    if (strlen($password) < 6) {
        jsonResponse(['error' => 'Kata sandi minimal 6 karakter.'], 400);
    }

    $chk = $pdo->prepare('SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1');
    $chk->execute([$rawUsername, $email]);
    if ($chk->fetch()) {
        jsonResponse([
            'error' => 'Username atau email sudah terdaftar. Gunakan identitas unik lainnya.',
        ], 409);
    }

    $aliasSuffix = random_int(100, 999);
    $communityAlias = $role === 'member'
        ? "Penanam #{$aliasSuffix}"
        : ($role === 'petugas' ? "Petugas @{$rawUsername}" : "Ahli Gizi @{$rawUsername}");

    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    $onboardingCompleted = $role === 'member' ? 0 : 1;

    try {
        $pdo->beginTransaction();

        $ins = $pdo->prepare(
            'INSERT INTO users (
                username, email, password_hash, role, community_alias,
                onboarding_completed, specialization, commitment_deposit, health_bar, streak_days
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([
            $rawUsername,
            $email,
            $passwordHash,
            $role,
            $communityAlias,
            $onboardingCompleted,
            $specialization,
            250000,
            100,
            0,
        ]);

        $newUserId = (int)$pdo->lastInsertId();

        $notifMsg = $role === 'member'
            ? "Selamat datang @{$rawUsername}. Selesaikan kuesioner onboarding untuk menghitung target harian Anda."
            : 'Akun ' . ($role === 'petugas' ? 'Petugas Verifikasi' : 'Ahli Gizi') . " @{$rawUsername} siap digunakan.";

        $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message) VALUES (?, "system", ?, ?)'
        )->execute([$newUserId, 'Akun Berhasil Terdaftar', $notifMsg]);

        $pdo->commit();

        $token = createSessionToken($pdo, $newUserId);
        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ?');
        $uStmt->execute([$newUserId]);
        $user = $uStmt->fetch();

        jsonResponse(['token' => $token, 'user' => sanitizeUser($user)], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal mendaftarkan akun: ' . $e->getMessage()], 500);
    }
}

if ($method === 'POST' && $route === 'auth/login') {
    $identifier = preg_replace('/^@+/', '', strtolower(trim((string)($body['identifier'] ?? ''))));
    $password = (string)($body['password'] ?? '');

    $stmt = $pdo->prepare('SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1');
    $stmt->execute([$identifier, $identifier]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, (string)$user['password_hash'])) {
        jsonResponse(['error' => 'Username/email atau kata sandi salah.'], 401);
    }

    $token = createSessionToken($pdo, (int)$user['id']);
    jsonResponse(['token' => $token, 'user' => sanitizeUser($user)]);
}

if ($method === 'POST' && $route === 'auth/logout') {
    $token = getBearerToken();
    if ($token) {
        $pdo->prepare('DELETE FROM sessions WHERE token = ?')->execute([$token]);
    }
    jsonResponse(['ok' => true]);
}

if ($method === 'GET' && $route === 'auth/me') {
    $user = requireAuth($pdo);
    jsonResponse(['user' => sanitizeUser($user)]);
}

if ($method === 'GET' && $route === 'auth/check-username') {
    $username = preg_replace('/^@+/', '', strtolower(trim((string)($_GET['username'] ?? ''))));
    if ($username === '') {
        jsonResponse(['available' => false]);
    }
    $stmt = $pdo->prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
    $stmt->execute([$username]);
    jsonResponse(['available' => !$stmt->fetch()]);
}

// ---------- ONBOARDING QUESTIONNAIRE ----------

if ($method === 'POST' && $route === 'onboarding') {
    $user = requireAuth($pdo);
    $focusPillar = in_array($body['focus_pillar'] ?? '', ['diet', 'exercise', 'sleep', 'water'], true)
        ? $body['focus_pillar']
        : 'diet';
    $activityLevel = in_array($body['activity_level'] ?? '', ['ringan', 'sedang', 'aktif'], true)
        ? $body['activity_level']
        : 'sedang';
    $weightKg = (float)($body['weight_kg'] ?? 60) ?: 60.0;
    $heightCm = (float)($body['height_cm'] ?? 165) ?: 165.0;
    $currentSleep = (float)($body['current_sleep_hours'] ?? 6.5) ?: 6.5;
    $currentWater = (float)($body['current_water_liters'] ?? 1.5) ?: 1.5;
    $rawPenalty = $body['penalty_rate'] ?? 25000;
    $parsedPenalty = (int)$rawPenalty;
    $penaltyRate = $parsedPenalty <= 0 ? 0 : max(5000, min(200000, $parsedPenalty));

    $rawDeposit = $body['commitment_deposit'] ?? ($penaltyRate === 0 ? 0 : 250000);
    $parsedDeposit = (int)$rawDeposit;
    $commitmentDeposit = ($penaltyRate === 0 && $parsedDeposit <= 0)
        ? 0
        : max(0, min(5000000, $parsedDeposit));
    $communityAlias = trim((string)($body['community_alias'] ?? '')) ?: (string)$user['community_alias'];

    $targetDietMeals = 3;
    $targetExerciseMins = $activityLevel === 'ringan' ? 25 : ($activityLevel === 'sedang' ? 35 : 45);
    $targetSleepHours = $currentSleep < 7 ? 7.5 : 8.0;
    $weightWaterRec = round(($weightKg * 0.033) + ($activityLevel === 'aktif' ? 0.3 : 0), 1);
    $targetWaterLiters = max(1.8, min(3.5, max($weightWaterRec, $currentWater >= 2.0 ? 2.5 : 2.0)));

    try {
        $pdo->beginTransaction();

        $pdo->prepare(
            'UPDATE users SET
                onboarding_completed = 1,
                focus_pillar = ?,
                activity_level = ?,
                weight_kg = ?,
                height_cm = ?,
                target_diet_meals = ?,
                target_exercise_mins = ?,
                target_sleep_hours = ?,
                target_water_liters = ?,
                penalty_rate = ?,
                commitment_deposit = ?,
                community_alias = ?
             WHERE id = ?'
        )->execute([
            $focusPillar,
            $activityLevel,
            $weightKg,
            $heightCm,
            $targetDietMeals,
            $targetExerciseMins,
            $targetSleepHours,
            $targetWaterLiters,
            $penaltyRate,
            $commitmentDeposit,
            $communityAlias,
            (int)$user['id'],
        ]);

        $pdo->prepare(
            'INSERT INTO commitment_transactions (
                user_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
            ) VALUES (?, "deposit", ?, ?, 0, ?, ?)'
        )->execute([
            (int)$user['id'],
            $commitmentDeposit,
            'Setoran komitmen mandiri awal (Denda per pelanggaran: Rp ' . number_format($penaltyRate, 0, ',', '.') . ')',
            (int)$user['streak_days'],
            (int)$user['streak_days'],
        ]);

        $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "system", "Target Harian Otomatis Siap", ?)'
        )->execute([
            (int)$user['id'],
            "Rekomendasi harian: {$targetDietMeals}x makan seimbang, {$targetExerciseMins} mnt olahraga, {$targetSleepHours} jam tidur, dan {$targetWaterLiters} L air putih.",
        ]);

        $pdo->commit();

        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ?');
        $uStmt->execute([(int)$user['id']]);
        jsonResponse(['user' => sanitizeUser($uStmt->fetch())]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal menyimpan onboarding: ' . $e->getMessage()], 500);
    }
}

// ---------- SCHEDULE & CHECKLIST HELPERS ----------

function buildDefaultSchedulePhp(int $userId): array {
    return [
        'user_id' => $userId,
        'header_tag' => 'HARVESTING.HEALTH · JADWAL PRIBADI',
        'title' => 'Rutinitas Sehat 4 Pilar',
        'subtitle' => 'Pola Makan · Olahraga · Hidrasi · Tidur',
        'motto' => 'Konsisten setiap hari.',
        'exercises' => [
            ['id' => 'wall_angel', 'name' => 'Wall Angel', 'reps' => '8–10x', 'description' => 'Punggung menempel dinding, gerakkan lengan naik-turun.', 'diagram' => 'wall_angel'],
            ['id' => 'chin_tuck', 'name' => 'Chin Tuck', 'reps' => '10x · 3 dtk', 'description' => 'Tarik dagu lurus ke belakang, pandangan ke depan.', 'diagram' => 'chin_tuck'],
            ['id' => 'squat', 'name' => 'Squat', 'reps' => '8–10x · 2 set', 'description' => 'Kaki selebar bahu, punggung lurus, jeda 30 detik.', 'diagram' => 'squat'],
            ['id' => 'plank', 'name' => 'Plank', 'reps' => '20 dtk · 2 set', 'description' => 'Siku di lantai, tubuh sejajar dari kepala ke tumit.', 'diagram' => 'plank'],
        ],
        'weekly_plan' => [
            'days' => [
                ['day' => 'Senin', 'activity' => 'Istirahat'],
                ['day' => 'Selasa', 'activity' => 'Wall angel + chin tuck'],
                ['day' => 'Rabu', 'activity' => 'Squat + plank'],
                ['day' => 'Kamis', 'activity' => 'Push up lutut + peregangan'],
                ['day' => 'Jumat', 'activity' => 'Jalan cepat 15 menit'],
                ['day' => 'Sabtu', 'activity' => 'Lompat tali + peregangan'],
                ['day' => 'Minggu', 'activity' => 'Jogging santai 15–20 menit'],
            ],
            'warmupNote' => 'Pemanasan 2 mnt · Pendinginan 3 mnt',
            'generalNote' => 'Sesuaikan intensitas gerakan dengan kondisi tubuh.',
        ],
        'stretches' => [
            ['id' => 'neck', 'title' => 'Leher', 'detail' => '20 dtk per sisi'],
            ['id' => 'chest', 'title' => 'Dada & Bahu', 'detail' => 'Dorong dada 20 dtk'],
            ['id' => 'back', 'title' => 'Punggung', 'detail' => 'Cat-cow 8x pelan'],
            ['id' => 'hamstring', 'title' => 'Paha Belakang', 'detail' => 'Tahan 20 dtk'],
        ],
        'meal_slots' => [
            ['id' => 'meal_1', 'time' => '07.30', 'title' => 'Sarapan', 'detail' => ''],
            ['id' => 'meal_2', 'time' => '10.30', 'title' => 'Camilan Buah', 'detail' => ''],
            ['id' => 'meal_3', 'time' => '15.30', 'title' => 'Camilan Sore', 'detail' => ''],
            ['id' => 'meal_4', 'time' => '18.30', 'title' => 'Makan Malam', 'detail' => ''],
        ],
        'water_slots' => [
            ['id' => 'w_1', 'time' => '07.00', 'label' => 'Minum Pagi', 'amountMl' => 300],
            ['id' => 'w_2', 'time' => '10.00', 'label' => 'Minum Siang Awal', 'amountMl' => 400],
            ['id' => 'w_3', 'time' => '13.00', 'label' => 'Minum Siang', 'amountMl' => 400],
            ['id' => 'w_4', 'time' => '16.00', 'label' => 'Minum Sore', 'amountMl' => 450],
            ['id' => 'w_5', 'time' => '20.00', 'label' => 'Minum Malam', 'amountMl' => 450],
        ],
        'sleep_slot' => [
            'time' => '22.00',
            'label' => 'Tidur malam tepat waktu',
            'detail' => '',
        ],
        'late_night_title' => 'Catatan Tambahan',
        'late_night_text' => 'Porsi ringan jika lapar malam; hindari makanan pedas atau berminyak.',
        'stomach_tips_title' => 'Pengingat Utama',
        'stomach_tips' => [
            'Makan tepat waktu sesuai jadwal',
            'Minum air putih bertahap',
            'Tidak rebahan setelah makan',
            'Tidur cukup setiap malam',
        ],
        'initialized_by_officer' => false,
        'customized_by_user' => false,
    ];
}

function getOrCreateUserSchedulePhp(PDO $pdo, int $userId): array {
    $stmt = $pdo->prepare('SELECT * FROM user_schedules WHERE user_id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $row = $stmt->fetch();

    if (!$row) {
        $def = buildDefaultSchedulePhp($userId);
        $ins = $pdo->prepare(
            'INSERT INTO user_schedules (
                user_id, header_tag, title, subtitle, motto,
                exercises_json, weekly_plan_json, stretches_json,
                meal_slots_json, water_slots_json, sleep_slot_json,
                late_night_title, late_night_text, stomach_tips_title, stomach_tips_json,
                initialized_by_officer, customized_by_user
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)'
        );
        $ins->execute([
            $userId,
            $def['header_tag'],
            $def['title'],
            $def['subtitle'],
            $def['motto'],
            json_encode($def['exercises'], JSON_UNESCAPED_UNICODE),
            json_encode($def['weekly_plan'], JSON_UNESCAPED_UNICODE),
            json_encode($def['stretches'], JSON_UNESCAPED_UNICODE),
            json_encode($def['meal_slots'], JSON_UNESCAPED_UNICODE),
            json_encode($def['water_slots'], JSON_UNESCAPED_UNICODE),
            json_encode($def['sleep_slot'], JSON_UNESCAPED_UNICODE),
            $def['late_night_title'],
            $def['late_night_text'],
            $def['stomach_tips_title'],
            json_encode($def['stomach_tips'], JSON_UNESCAPED_UNICODE),
        ]);
        return $def;
    }

    return [
        'user_id' => (int)$row['user_id'],
        'header_tag' => $row['header_tag'],
        'title' => $row['title'],
        'subtitle' => $row['subtitle'],
        'motto' => $row['motto'],
        'exercises' => json_decode((string)$row['exercises_json'], true) ?: [],
        'weekly_plan' => json_decode((string)$row['weekly_plan_json'], true) ?: ['days' => [], 'warmupNote' => '', 'generalNote' => ''],
        'stretches' => json_decode((string)$row['stretches_json'], true) ?: [],
        'meal_slots' => json_decode((string)$row['meal_slots_json'], true) ?: [],
        'water_slots' => json_decode((string)$row['water_slots_json'], true) ?: [],
        'sleep_slot' => json_decode((string)$row['sleep_slot_json'], true) ?: ['time' => '22.00', 'label' => 'Tidur', 'detail' => ''],
        'late_night_title' => $row['late_night_title'],
        'late_night_text' => $row['late_night_text'],
        'stomach_tips_title' => $row['stomach_tips_title'],
        'stomach_tips' => json_decode((string)$row['stomach_tips_json'], true) ?: [],
        'initialized_by_officer' => (bool)$row['initialized_by_officer'],
        'customized_by_user' => (bool)$row['customized_by_user'],
        'updated_at' => $row['updated_at'],
    ];
}

function buildMergedChecklistPhp(PDO $pdo, int $userId, string $dateStr, array $schedule): array {
    $stmt = $pdo->prepare('SELECT * FROM daily_checklists WHERE user_id = ? AND check_date = ?');
    $stmt->execute([$userId, $dateStr]);
    $savedMap = [];
    foreach ($stmt->fetchAll() as $r) {
        $savedMap[$r['slot_key']] = $r;
    }

    $dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    $ts = strtotime($dateStr . ' 12:00:00') ?: time();
    $todayDayName = $dayNames[(int)date('w', $ts)];
    $days = $schedule['weekly_plan']['days'] ?? [];
    $todayPlan = $days[0] ?? ['day' => $todayDayName, 'activity' => 'Aktivitas sehat'];
    foreach ($days as $d) {
        if (($d['day'] ?? '') === $todayDayName) {
            $todayPlan = $d;
            break;
        }
    }

    $templates = [];
    foreach ($schedule['meal_slots'] as $meal) {
        $templates[] = [
            'slot_key' => 'meal_' . $meal['id'],
            'pillar' => 'diet',
            'scheduled_time' => $meal['time'],
            'label' => $meal['title'],
            'detail' => '',
        ];
    }
    foreach ($schedule['water_slots'] as $water) {
        $templates[] = [
            'slot_key' => 'water_' . $water['id'],
            'pillar' => 'water',
            'scheduled_time' => $water['time'],
            'label' => $water['amountMl'] . ' ml',
            'detail' => '',
        ];
    }
    $templates[] = [
        'slot_key' => 'exercise_daily',
        'pillar' => 'exercise',
        'scheduled_time' => $todayPlan['day'],
        'label' => $todayPlan['activity'],
        'detail' => $schedule['weekly_plan']['warmupNote'] ?? '',
    ];
    $templates[] = [
        'slot_key' => 'exercise_stretch',
        'pillar' => 'exercise',
        'scheduled_time' => 'Peregangan',
        'label' => 'Peregangan Dasar',
        'detail' => '',
    ];
    $templates[] = [
        'slot_key' => 'sleep_night',
        'pillar' => 'sleep',
        'scheduled_time' => $schedule['sleep_slot']['time'] ?? '22.00',
        'label' => $schedule['sleep_slot']['label'] ?? 'Tidur malam tepat waktu',
        'detail' => '',
    ];

    return array_map(static function ($tpl) use ($savedMap) {
        $existing = $savedMap[$tpl['slot_key']] ?? null;
        return [
            'slot_key' => $tpl['slot_key'],
            'pillar' => $tpl['pillar'],
            'scheduled_time' => $tpl['scheduled_time'],
            'label' => $tpl['label'],
            'detail' => $tpl['detail'],
            'is_checked' => $existing ? (bool)$existing['is_checked'] : false,
            'checked_at' => $existing['checked_at'] ?? null,
            'optional_photo_url' => $existing['optional_photo_url'] ?? null,
            'note' => $existing['note'] ?? '',
        ];
    }, $templates);
}

// ---------- DAILY TRACKER & ATOMIC COMMITMENTS ----------

if ($method === 'GET' && $route === 'dashboard') {
    $user = requireAuth($pdo);
    $today = date('Y-m-d');
    $uid = (int)$user['id'];

    $tStmt = $pdo->prepare(
        'SELECT * FROM daily_reports WHERE user_id = ? AND report_date = ? ORDER BY created_at DESC'
    );
    $tStmt->execute([$uid, $today]);
    $todayReports = $tStmt->fetchAll();

    $rStmt = $pdo->prepare(
        'SELECT r.*, u.username AS verifier_username
         FROM daily_reports r
         LEFT JOIN users u ON r.verified_by = u.id
         WHERE r.user_id = ?
         ORDER BY r.created_at DESC
         LIMIT 20'
    );
    $rStmt->execute([$uid]);
    $recentReports = $rStmt->fetchAll();

    $nStmt = $pdo->prepare(
        'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
    );
    $nStmt->execute([$uid]);
    $notifications = $nStmt->fetchAll();

    $txStmt = $pdo->prepare(
        'SELECT * FROM commitment_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
    );
    $txStmt->execute([$uid]);
    $transactions = $txStmt->fetchAll();

    $mStmt = $pdo->prepare(
        'SELECT COUNT(*) AS cnt FROM follows f1
         INNER JOIN follows f2 ON f1.follower_id = f2.following_id AND f1.following_id = f2.follower_id
         WHERE f1.follower_id = ?'
    );
    $mStmt->execute([$uid]);
    $mutualRow = $mStmt->fetch();

    $schedule = getOrCreateUserSchedulePhp($pdo, $uid);
    $todayChecklist = buildMergedChecklistPhp($pdo, $uid, $today, $schedule);

    jsonResponse([
        'user' => sanitizeUser($user),
        'today' => $today,
        'todayReports' => $todayReports,
        'recentReports' => $recentReports,
        'notifications' => $notifications,
        'transactions' => $transactions,
        'mutualCount' => (int)($mutualRow['cnt'] ?? 0),
        'schedule' => $schedule,
        'todayChecklist' => $todayChecklist,
    ]);
}

if ($method === 'GET' && $route === 'schedule') {
    $user = requireAuth($pdo);
    $requestedId = isset($_GET['user_id']) ? (int)$_GET['user_id'] : (int)$user['id'];
    $targetId = ($requestedId !== (int)$user['id'] && $user['role'] === 'petugas') ? $requestedId : (int)$user['id'];
    $dateStr = substr((string)($_GET['date'] ?? date('Y-m-d')), 0, 10);

    $schedule = getOrCreateUserSchedulePhp($pdo, $targetId);
    $checklist = buildMergedChecklistPhp($pdo, $targetId, $dateStr, $schedule);
    jsonResponse(['schedule' => $schedule, 'checklist' => $checklist, 'date' => $dateStr]);
}

if ($method === 'POST' && $route === 'schedule') {
    $user = requireAuth($pdo);
    $requestedId = !empty($body['target_user_id']) ? (int)$body['target_user_id'] : (int)$user['id'];
    $isOfficerInit = $requestedId !== (int)$user['id'];

    if ($isOfficerInit && $user['role'] !== 'petugas') {
        jsonResponse(['error' => 'Hanya petugas yang dapat mengatur jadwal awal anggota.'], 403);
    }

    $targetId = $isOfficerInit ? $requestedId : (int)$user['id'];
    $current = getOrCreateUserSchedulePhp($pdo, $targetId);

    if ($isOfficerInit && !empty($current['customized_by_user'])) {
        jsonResponse(['error' => 'Pengguna sudah menyesuaikan jadwalnya sendiri. Jadwal selanjutnya sepenuhnya menjadi hak pengguna.'], 403);
    }

    $headerTag = trim((string)($body['header_tag'] ?? $current['header_tag'])) ?: $current['header_tag'];
    $title = trim((string)($body['title'] ?? $current['title'])) ?: $current['title'];
    $subtitle = trim((string)($body['subtitle'] ?? $current['subtitle'])) ?: $current['subtitle'];
    $motto = trim((string)($body['motto'] ?? $current['motto'])) ?: $current['motto'];
    $exercises = is_array($body['exercises'] ?? null) ? $body['exercises'] : $current['exercises'];
    $weeklyPlan = (is_array($body['weekly_plan'] ?? null) && is_array($body['weekly_plan']['days'] ?? null))
        ? $body['weekly_plan']
        : $current['weekly_plan'];
    $stretches = is_array($body['stretches'] ?? null) ? $body['stretches'] : $current['stretches'];
    $mealSlots = is_array($body['meal_slots'] ?? null) ? $body['meal_slots'] : $current['meal_slots'];
    $waterSlots = is_array($body['water_slots'] ?? null) ? $body['water_slots'] : $current['water_slots'];
    $sleepSlot = is_array($body['sleep_slot'] ?? null) ? $body['sleep_slot'] : $current['sleep_slot'];
    $lateNightTitle = trim((string)($body['late_night_title'] ?? $current['late_night_title'])) ?: $current['late_night_title'];
    $lateNightText = trim((string)($body['late_night_text'] ?? $current['late_night_text'])) ?: $current['late_night_text'];
    $stomachTipsTitle = trim((string)($body['stomach_tips_title'] ?? $current['stomach_tips_title'])) ?: $current['stomach_tips_title'];
    $stomachTips = is_array($body['stomach_tips'] ?? null) ? $body['stomach_tips'] : $current['stomach_tips'];

    $nextOfficerInit = $isOfficerInit ? 1 : (!empty($current['initialized_by_officer']) ? 1 : 0);
    $nextUserCustom = $isOfficerInit ? (!empty($current['customized_by_user']) ? 1 : 0) : 1;

    $pdo->prepare(
        'UPDATE user_schedules SET
            header_tag = ?, title = ?, subtitle = ?, motto = ?,
            exercises_json = ?, weekly_plan_json = ?, stretches_json = ?,
            meal_slots_json = ?, water_slots_json = ?, sleep_slot_json = ?,
            late_night_title = ?, late_night_text = ?, stomach_tips_title = ?, stomach_tips_json = ?,
            initialized_by_officer = ?, customized_by_user = ?
         WHERE user_id = ?'
    )->execute([
        $headerTag,
        $title,
        $subtitle,
        $motto,
        json_encode($exercises, JSON_UNESCAPED_UNICODE),
        json_encode($weeklyPlan, JSON_UNESCAPED_UNICODE),
        json_encode($stretches, JSON_UNESCAPED_UNICODE),
        json_encode($mealSlots, JSON_UNESCAPED_UNICODE),
        json_encode($waterSlots, JSON_UNESCAPED_UNICODE),
        json_encode($sleepSlot, JSON_UNESCAPED_UNICODE),
        $lateNightTitle,
        $lateNightText,
        $stomachTipsTitle,
        json_encode($stomachTips, JSON_UNESCAPED_UNICODE),
        $nextOfficerInit,
        $nextUserCustom,
        $targetId,
    ]);

    if ($isOfficerInit) {
        $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "system", "Jadwal Awal Rutinitas Disiapkan", ?)'
        )->execute([
            $targetId,
            "Petugas @{$user['username']} telah menyiapkan jadwal awal Anda. Anda bebas mengubah jadwal ini kapan saja di menu Jadwal.",
        ]);
    }

    $updatedSchedule = getOrCreateUserSchedulePhp($pdo, $targetId);
    $checklist = buildMergedChecklistPhp($pdo, $targetId, date('Y-m-d'), $updatedSchedule);
    jsonResponse(['schedule' => $updatedSchedule, 'checklist' => $checklist]);
}

if ($method === 'POST' && $route === 'checklists/toggle') {
    $user = requireAuth($pdo);
    $checkDate = substr((string)($body['check_date'] ?? date('Y-m-d')), 0, 10);
    $slotKey = trim((string)($body['slot_key'] ?? ''));
    $pillar = in_array($body['pillar'] ?? '', ['diet', 'exercise', 'sleep', 'water'], true)
        ? $body['pillar']
        : 'diet';
    $scheduledTime = trim((string)($body['scheduled_time'] ?? ''));
    $label = trim((string)($body['label'] ?? ''));
    $isChecked = !empty($body['is_checked']) ? 1 : 0;
    $optionalPhotoUrl = !empty($body['optional_photo_url']) ? (string)$body['optional_photo_url'] : null;
    $note = trim((string)($body['note'] ?? ''));

    if ($slotKey === '' || $label === '') {
        jsonResponse(['error' => 'Slot jadwal tidak valid.'], 400);
    }

    $checkedAt = $isChecked ? date('Y-m-d H:i:s') : null;

    $pdo->prepare(
        'INSERT INTO daily_checklists (
            user_id, check_date, slot_key, pillar, scheduled_time, label, is_checked, checked_at, optional_photo_url, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            pillar = VALUES(pillar),
            scheduled_time = VALUES(scheduled_time),
            label = VALUES(label),
            is_checked = VALUES(is_checked),
            checked_at = VALUES(checked_at),
            optional_photo_url = COALESCE(VALUES(optional_photo_url), optional_photo_url),
            note = IF(VALUES(note) != "", VALUES(note), note)'
    )->execute([
        (int)$user['id'],
        $checkDate,
        $slotKey,
        $pillar,
        $scheduledTime,
        $label,
        $isChecked,
        $checkedAt,
        $optionalPhotoUrl,
        $note,
    ]);

    $schedule = getOrCreateUserSchedulePhp($pdo, (int)$user['id']);
    $checklist = buildMergedChecklistPhp($pdo, (int)$user['id'], $checkDate, $schedule);
    jsonResponse(['checklist' => $checklist]);
}

if ($method === 'POST' && $route === 'checklists/submit-day') {
    $user = requireAuth($pdo);
    $checkDate = substr((string)($body['check_date'] ?? date('Y-m-d')), 0, 10);
    $pillar = in_array($body['pillar'] ?? '', ['diet', 'exercise', 'sleep', 'water'], true)
        ? $body['pillar']
        : null;
    $optionalPhotoUrl = !empty($body['optional_photo_url']) ? (string)$body['optional_photo_url'] : null;
    $extraNote = trim((string)($body['note'] ?? ''));

    $schedule = getOrCreateUserSchedulePhp($pdo, (int)$user['id']);
    $checklist = buildMergedChecklistPhp($pdo, (int)$user['id'], $checkDate, $schedule);
    $pillarsToSubmit = $pillar ? [$pillar] : ['diet', 'exercise', 'sleep', 'water'];

    try {
        $pdo->beginTransaction();
        $createdCount = 0;

        foreach ($pillarsToSubmit as $p) {
            $items = array_values(array_filter($checklist, static fn($c) => $c['pillar'] === $p));
            $checkedItems = array_values(array_filter($items, static fn($c) => !empty($c['is_checked'])));
            if (count($checkedItems) === 0) {
                continue;
            }

            $timesList = implode(', ', array_map(static fn($c) => $c['scheduled_time'] . ' (' . $c['label'] . ')', $checkedItems));
            $title = '';
            $metricValue = count($checkedItems);
            $metricUnit = 'jadwal';

            if ($p === 'diet') {
                $title = 'Checklist Makan Tepat Waktu (' . count($checkedItems) . '/' . count($items) . ')';
                $metricValue = count($checkedItems);
                $metricUnit = 'kali';
            } elseif ($p === 'water') {
                $totalLiters = 0.0;
                foreach ($checkedItems as $item) {
                    if (preg_match('/\((\d+)\s*ml\)/i', (string)$item['label'], $m)) {
                        $totalLiters += ((int)$m[1]) / 1000.0;
                    } else {
                        $totalLiters += 0.4;
                    }
                }
                $title = 'Checklist Minum Air (' . count($checkedItems) . '/' . count($items) . ' jadwal)';
                $metricValue = round($totalLiters, 2);
                $metricUnit = 'L';
            } elseif ($p === 'exercise') {
                $title = 'Checklist Latihan & Peregangan (' . count($checkedItems) . '/' . count($items) . ')';
                $metricValue = count($checkedItems) * 15;
                $metricUnit = 'menit';
            } else {
                $title = 'Checklist Tidur Terjadwal (' . ($schedule['sleep_slot']['time'] ?? '22.00') . ')';
                $metricValue = (float)($user['target_sleep_hours'] ?: 7.5);
                $metricUnit = 'jam';
            }

            $photoToUse = $optionalPhotoUrl;
            if (!$photoToUse) {
                foreach ($checkedItems as $ci) {
                    if (!empty($ci['optional_photo_url'])) {
                        $photoToUse = $ci['optional_photo_url'];
                        break;
                    }
                }
            }
            $noteText = 'Centang jadwal: ' . $timesList . ($extraNote !== '' ? ' · Catatan: ' . $extraNote : '');

            $findStmt = $pdo->prepare(
                'SELECT id FROM daily_reports WHERE user_id = ? AND report_date = ? AND pillar = ? AND status = "pending" ORDER BY id DESC LIMIT 1'
            );
            $findStmt->execute([(int)$user['id'], $checkDate, $p]);
            $existing = $findStmt->fetch();

            if ($existing) {
                $pdo->prepare(
                    'UPDATE daily_reports SET title = ?, notes = ?, metric_value = ?, metric_unit = ?, photo_url = COALESCE(?, photo_url) WHERE id = ?'
                )->execute([$title, $noteText, $metricValue, $metricUnit, $photoToUse, (int)$existing['id']]);
            } else {
                $pdo->prepare(
                    'INSERT INTO daily_reports (
                        user_id, report_date, pillar, title, notes, metric_value, metric_unit, photo_url, status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, "pending")'
                )->execute([(int)$user['id'], $checkDate, $p, $title, $noteText, $metricValue, $metricUnit, $photoToUse]);
            }
            $createdCount++;
        }

        if ($createdCount === 0) {
            throw new RuntimeException('Centang minimal satu jadwal terlebih dahulu sebelum mengajukan verifikasi.');
        }

        $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "verification", "Laporan Checklist Terkirim", ?)'
        )->execute([
            (int)$user['id'],
            "{$createdCount} pilar checklist tanggal {$checkDate} telah diajukan untuk verifikasi petugas.",
        ]);

        $officers = $pdo->query('SELECT id FROM users WHERE role = "petugas"')->fetchAll();
        $oStmt = $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "verification", "Antrean Verifikasi Checklist", ?)'
        );
        foreach ($officers as $officer) {
            $oStmt->execute([
                (int)$officer['id'],
                "@{$user['username']} mengajukan laporan checklist ({$createdCount} pilar) tanggal {$checkDate}.",
            ]);
        }

        $pdo->commit();
        jsonResponse(['ok' => true, 'submittedCount' => $createdCount]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => $e->getMessage() ?: 'Gagal mengajukan laporan checklist.'], 400);
    }
}

if ($method === 'POST' && $route === 'reports') {
    $user = requireAuth($pdo);
    $pillar = in_array($body['pillar'] ?? '', ['diet', 'exercise', 'sleep', 'water'], true)
        ? $body['pillar']
        : null;
    if (!$pillar) {
        jsonResponse(['error' => 'Pilar kebiasaan tidak valid.'], 400);
    }

    $defaultTitleMap = [
        'diet' => 'Catatan Makan',
        'exercise' => 'Story Olahraga',
        'sleep' => 'Catatan Tidur',
        'water' => 'Catatan Air Putih',
    ];
    $title = trim((string)($body['title'] ?? '')) ?: $defaultTitleMap[$pillar];
    $notes = trim((string)($body['notes'] ?? ''));
    $rawMetric = (float)($body['metric_value'] ?? 0);
    $metricValue = $rawMetric > 0 ? $rawMetric : 1.0;
    $metricUnit = trim((string)($body['metric_unit'] ?? '')) ?: 'sesi';
    $photoUrl = !empty($body['photo_url']) ? (string)$body['photo_url'] : null;
    $reportDate = substr((string)($body['report_date'] ?? date('Y-m-d')), 0, 10);

    if ($title === '' && $notes === '' && !$photoUrl) {
        jsonResponse(['error' => 'Tambahkan foto atau catatan singkat.'], 400);
    }

    try {
        $pdo->beginTransaction();

        $ins = $pdo->prepare(
            'INSERT INTO daily_reports (
                user_id, report_date, pillar, title, notes, metric_value, metric_unit, photo_url, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, "pending")'
        );
        $ins->execute([(int)$user['id'], $reportDate, $pillar, $title, $notes, $metricValue, $metricUnit, $photoUrl]);
        $reportId = (int)$pdo->lastInsertId();

        $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "verification", "Laporan Harian Terkirim", ?)'
        )->execute([
            (int)$user['id'],
            "Laporan \"{$title}\" ({$metricValue} {$metricUnit}) menunggu verifikasi petugas.",
        ]);

        $officers = $pdo->query('SELECT id FROM users WHERE role = "petugas"')->fetchAll();
        $oStmt = $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "verification", "Antrean Verifikasi Baru", ?)'
        );
        foreach ($officers as $officer) {
            $oStmt->execute([
                (int)$officer['id'],
                "@{$user['username']} mengajukan bukti harian: {$title} ({$metricValue} {$metricUnit}).",
            ]);
        }

        $pdo->commit();

        $rStmt = $pdo->prepare('SELECT * FROM daily_reports WHERE id = ?');
        $rStmt->execute([$reportId]);
        jsonResponse(['report' => $rStmt->fetch()], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal menyimpan laporan.'], 500);
    }
}

if ($method === 'POST' && $route === 'reports/quick-water') {
    $user = requireAuth($pdo);
    $today = date('Y-m-d');
    $addLiters = 0.25;

    try {
        $pdo->beginTransaction();

        $find = $pdo->prepare(
            'SELECT * FROM daily_reports WHERE user_id = ? AND report_date = ? AND pillar = "water" ORDER BY id DESC LIMIT 1'
        );
        $find->execute([(int)$user['id'], $today]);
        $existing = $find->fetch();

        if ($existing) {
            $nextVal = round(((float)$existing['metric_value']) + $addLiters, 2);
            $pdo->prepare(
                'UPDATE daily_reports SET metric_value = ?, status = "pending", title = ? WHERE id = ?'
            )->execute([$nextVal, "Asupan Air Harian ({$nextVal} L)", (int)$existing['id']]);
            $reportId = (int)$existing['id'];
        } else {
            $pdo->prepare(
                'INSERT INTO daily_reports (user_id, report_date, pillar, title, notes, metric_value, metric_unit, status)
                 VALUES (?, ?, "water", ?, ?, ?, "L", "pending")'
            )->execute([
                (int)$user['id'],
                $today,
                "Asupan Air Harian ({$addLiters} L)",
                'Catatan cepat hidrasi harian (+250 ml).',
                $addLiters,
            ]);
            $reportId = (int)$pdo->lastInsertId();
        }

        $pdo->commit();

        $rStmt = $pdo->prepare('SELECT * FROM daily_reports WHERE id = ?');
        $rStmt->execute([$reportId]);
        jsonResponse(['report' => $rStmt->fetch()]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal mencatat asupan air.'], 500);
    }
}

if ($method === 'POST' && $route === 'commitment/evaluate-penalty') {
    $user = requireAuth($pdo);
    $reason = trim((string)($body['reason'] ?? ''))
        ?: 'Pelanggaran target komitmen harian (target harian tidak terpenuhi tepat waktu).';

    try {
        $pdo->beginTransaction();

        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? FOR UPDATE');
        $uStmt->execute([(int)$user['id']]);
        $freshUser = $uStmt->fetch();

        $fine = (int)$freshUser['penalty_rate'];
        $nextPenaltyBalance = (int)$freshUser['penalty_balance'] + $fine;
        $nextDeposit = max(0, (int)$freshUser['commitment_deposit'] - $fine);
        $healthDelta = -15;
        $nextHealthBar = max(0, (int)$freshUser['health_bar'] + $healthDelta);
        $streakBefore = (int)$freshUser['streak_days'];
        $streakAfter = 0;

        $pdo->prepare(
            'UPDATE users SET penalty_balance = ?, commitment_deposit = ?, health_bar = ?, streak_days = ? WHERE id = ?'
        )->execute([$nextPenaltyBalance, $nextDeposit, $nextHealthBar, $streakAfter, (int)$user['id']]);

        $pdo->prepare(
            'INSERT INTO commitment_transactions (
                user_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
            ) VALUES (?, "penalty", ?, ?, ?, ?, ?)'
        )->execute([(int)$user['id'], $fine, $reason, $healthDelta, $streakBefore, $streakAfter]);

        $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "penalty", "Denda Komitmen Diterapkan", ?)'
        )->execute([
            (int)$user['id'],
            'Denda virtual Rp ' . number_format($fine, 0, ',', '.') . " dicatat, Streak direset ke 0 hari, dan Health Bar menjadi {$nextHealthBar}%.",
        ]);

        $pdo->commit();

        $uFinal = $pdo->prepare('SELECT * FROM users WHERE id = ?');
        $uFinal->execute([(int)$user['id']]);
        jsonResponse(['user' => sanitizeUser($uFinal->fetch())]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal menerapkan transaksi denda atomik.'], 500);
    }
}

if ($method === 'POST' && $route === 'notifications/read') {
    $user = requireAuth($pdo);
    $pdo->prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?')->execute([(int)$user['id']]);
    jsonResponse(['ok' => true]);
}

// ---------- ANALYTICS DASHBOARD ----------

if ($method === 'GET' && $route === 'analytics') {
    $user = requireAuth($pdo);
    $period = in_array($_GET['period'] ?? '', ['harian', 'mingguan', 'bulanan'], true)
        ? $_GET['period']
        : 'mingguan';

    $daysLookback = $period === 'harian' ? 1 : ($period === 'mingguan' ? 7 : 30);
    $startDate = date('Y-m-d', time() - ($daysLookback - 1) * 86400);

    $rStmt = $pdo->prepare(
        'SELECT * FROM daily_reports WHERE user_id = ? AND report_date >= ? ORDER BY report_date ASC, created_at ASC'
    );
    $rStmt->execute([(int)$user['id'], $startDate]);
    $reports = $rStmt->fetchAll();

    $txStmt = $pdo->prepare(
        'SELECT * FROM commitment_transactions WHERE user_id = ? ORDER BY created_at ASC'
    );
    $txStmt->execute([(int)$user['id']]);
    $transactions = $txStmt->fetchAll();

    $seriesDays = $period === 'harian' ? 1 : ($period === 'mingguan' ? 7 : 12);
    $dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    $consistencyByPillar = [
        'diet' => ['count' => 0, 'verified' => 0],
        'exercise' => ['count' => 0, 'verified' => 0],
        'sleep' => ['count' => 0, 'verified' => 0],
        'water' => ['count' => 0, 'verified' => 0],
    ];

    foreach ($reports as $r) {
        $p = $r['pillar'];
        if (isset($consistencyByPillar[$p])) {
            $consistencyByPillar[$p]['count']++;
            if ($r['status'] === 'verified') {
                $consistencyByPillar[$p]['verified']++;
            }
        }
    }

    $sleepTrend = [];
    $physicalTrend = [];
    $dailyConsistencyTrend = [];

    for ($i = $seriesDays - 1; $i >= 0; $i--) {
        $ts = time() - $i * 86400;
        $dateKey = date('Y-m-d', $ts);
        $label = $period === 'bulanan'
            ? date('j/n', $ts)
            : $dayNames[(int)date('w', $ts)] . ' ' . date('j', $ts);

        $dayReports = array_filter($reports, static fn($r) => $r['report_date'] === $dateKey);
        $sleepHours = 0.0;
        $exMinutes = 0.0;
        $pillarsDone = [];

        foreach ($dayReports as $dr) {
            if ($dr['pillar'] === 'sleep') {
                $sleepHours = (float)$dr['metric_value'];
            }
            if ($dr['pillar'] === 'exercise') {
                $exMinutes = (float)$dr['metric_value'];
            }
            if ($dr['status'] !== 'rejected') {
                $pillarsDone[$dr['pillar']] = true;
            }
        }

        $sleepTrend[] = [
            'label' => $label,
            'hours' => $sleepHours,
            'target' => (float)$user['target_sleep_hours'],
        ];
        $physicalTrend[] = [
            'label' => $label,
            'minutes' => $exMinutes,
            'calories' => (int)round($exMinutes * 8.2),
            'steps' => (int)round($exMinutes * 145),
        ];
        $dailyConsistencyTrend[] = [
            'label' => $label,
            'score' => (int)round((count($pillarsDone) / 4) * 100),
        ];
    }

    $buckets = 4;
    $healthToWealth = [];
    for ($b = $buckets - 1; $b >= 0; $b--) {
        $bucketEnd = time() - $b * 7 * 86400;
        $bucketStart = $bucketEnd - 6 * 86400;
        $startStr = date('Y-m-d', $bucketStart);
        $endStr = date('Y-m-d', $bucketEnd);

        $bucketReports = array_filter(
            $reports,
            static fn($r) => $r['report_date'] >= $startStr && $r['report_date'] <= $endStr
        );
        $validCnt = count(array_filter($bucketReports, static fn($r) => $r['status'] !== 'rejected'));
        $rejCnt = count(array_filter($bucketReports, static fn($r) => $r['status'] === 'rejected'));

        $bucketPenalties = 0;
        $bucketSavings = 0;
        foreach ($transactions as $t) {
            $txDate = substr((string)$t['created_at'], 0, 10);
            if ($txDate >= $startStr && $txDate <= $endStr) {
                if ($t['tx_type'] === 'penalty') {
                    $bucketPenalties += (int)$t['amount'];
                } elseif ($t['tx_type'] === 'reward') {
                    $bucketSavings += (int)$t['amount'];
                }
            }
        }

        $totalPossible = max(1, $validCnt + $rejCnt);
        $disciplinePct = count($bucketReports) === 0
            ? ($b === 0 ? (int)$user['health_bar'] : 0)
            : (int)round(($validCnt / $totalPossible) * 100);

        $healthToWealth[] = [
            'label' => 'Pekan ' . ($buckets - $b),
            'disciplinePct' => $disciplinePct,
            'penaltyAmount' => $bucketPenalties,
            'savingsAmount' => $bucketSavings,
        ];
    }

    $totalReports = count($reports);
    $nonRejected = count(array_filter($reports, static fn($r) => $r['status'] !== 'rejected'));
    $overallConsistency = $totalReports > 0
        ? min(100, (int)round(($nonRejected / ($daysLookback * 4)) * 100))
        : 0;

    $sleepNonZero = array_values(array_filter($sleepTrend, static fn($s) => $s['hours'] > 0));
    $avgSleepHours = count($sleepNonZero) > 0
        ? round(array_sum(array_column($sleepNonZero, 'hours')) / count($sleepNonZero), 1)
        : 0;

    $physNonZero = array_values(array_filter($physicalTrend, static fn($p) => $p['minutes'] > 0));
    $avgActiveMins = count($physNonZero) > 0
        ? (int)round(array_sum(array_column($physNonZero, 'minutes')) / count($physNonZero))
        : 0;

    jsonResponse([
        'period' => $period,
        'user' => sanitizeUser($user),
        'summary' => [
            'overallConsistency' => $overallConsistency,
            'totalReports' => $totalReports,
            'verifiedCount' => count(array_filter($reports, static fn($r) => $r['status'] === 'verified')),
            'rejectedCount' => count(array_filter($reports, static fn($r) => $r['status'] === 'rejected')),
            'avgSleepHours' => $avgSleepHours,
            'avgActiveMins' => $avgActiveMins,
        ],
        'consistencyByPillar' => [
            'diet' => min(100, (int)round(($consistencyByPillar['diet']['count'] / $daysLookback) * 100)),
            'exercise' => min(100, (int)round(($consistencyByPillar['exercise']['count'] / $daysLookback) * 100)),
            'sleep' => min(100, (int)round(($consistencyByPillar['sleep']['count'] / $daysLookback) * 100)),
            'water' => min(100, (int)round(($consistencyByPillar['water']['count'] / $daysLookback) * 100)),
        ],
        'dailyConsistencyTrend' => $dailyConsistencyTrend,
        'sleepTrend' => $sleepTrend,
        'physicalTrend' => $physicalTrend,
        'healthToWealth' => $healthToWealth,
        'reports' => $reports,
        'transactions' => $transactions,
    ]);
}

// ---------- COMMUNITY, MUTUAL FOLLOW & NUTRITIONIST CONSULTATIONS ----------

if ($method === 'GET' && $route === 'community') {
    $user = requireAuth($pdo);
    $uid = (int)$user['id'];

    $pStmt = $pdo->prepare(
        'SELECT p.*, u.username AS author_username, u.streak_days AS author_streak,
         EXISTS(SELECT 1 FROM community_likes l WHERE l.post_id = p.id AND l.user_id = ?) AS liked_by_me
         FROM community_posts p
         JOIN users u ON p.user_id = u.id
         ORDER BY p.created_at DESC
         LIMIT 40'
    );
    $pStmt->execute([$uid]);
    $posts = $pStmt->fetchAll();

    $postIds = array_map(static fn($p) => (int)$p['id'], $posts);
    $commentsMap = [];
    if (count($postIds) > 0) {
        $placeholders = implode(',', array_fill(0, count($postIds), '?'));
        $cStmt = $pdo->prepare(
            "SELECT * FROM community_comments WHERE post_id IN ({$placeholders}) ORDER BY created_at ASC"
        );
        $cStmt->execute($postIds);
        foreach ($cStmt->fetchAll() as $c) {
            $commentsMap[(int)$c['post_id']][] = $c;
        }
    }

    $enrichedPosts = array_map(static function ($p) use ($commentsMap) {
        $isAnon = (bool)$p['is_anonymous'];
        return [
            'id' => (int)$p['id'],
            'user_id' => (int)$p['user_id'],
            'display_name' => $isAnon ? $p['author_alias'] : '@' . $p['author_username'],
            'is_anonymous' => $isAnon,
            'author_streak' => (int)$p['author_streak'],
            'pillar' => $p['pillar'],
            'title' => $p['title'],
            'content' => $p['content'],
            'photo_url' => $p['photo_url'],
            'likes_count' => (int)$p['likes_count'],
            'liked_by_me' => (bool)$p['liked_by_me'],
            'created_at' => $p['created_at'],
            'comments' => $commentsMap[(int)$p['id']] ?? [],
        ];
    }, $posts);

    $mStmt = $pdo->prepare(
        'SELECT u.id, u.username, u.community_alias, u.streak_days, u.health_bar, u.focus_pillar,
         EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = u.id) AS i_follow,
         EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = u.id AND f.following_id = ?) AS follows_me
         FROM users u
         WHERE u.id != ? AND u.role = "member"
         ORDER BY u.streak_days DESC, u.created_at DESC'
    );
    $mStmt->execute([$uid, $uid, $uid]);
    $members = array_map(static function ($m) {
        $iFollow = (bool)$m['i_follow'];
        $followsMe = (bool)$m['follows_me'];
        return [
            'id' => (int)$m['id'],
            'username' => $m['username'],
            'community_alias' => $m['community_alias'],
            'streak_days' => (int)$m['streak_days'],
            'health_bar' => (int)$m['health_bar'],
            'focus_pillar' => $m['focus_pillar'],
            'i_follow' => $iFollow,
            'follows_me' => $followsMe,
            'is_mutual' => $iFollow && $followsMe,
        ];
    }, $mStmt->fetchAll());

    $nutritionists = $pdo->query(
        'SELECT id, username, community_alias, specialization, consultation_fee
         FROM users WHERE role = "ahli_gizi" ORDER BY created_at DESC'
    )->fetchAll();

    $cStmt = $pdo->prepare(
        'SELECT c.*, n.username AS nutritionist_username, n.specialization AS nutritionist_specialization,
         cl.username AS client_username
         FROM consultations c
         JOIN users n ON c.nutritionist_id = n.id
         JOIN users cl ON c.client_id = cl.id
         WHERE c.client_id = ? OR c.nutritionist_id = ?
         ORDER BY c.created_at DESC'
    );
    $cStmt->execute([$uid, $uid]);
    $consultations = $cStmt->fetchAll();

    jsonResponse([
        'posts' => $enrichedPosts,
        'members' => $members,
        'nutritionists' => $nutritionists,
        'consultations' => $consultations,
    ]);
}

if ($method === 'POST' && $route === 'community/posts') {
    $user = requireAuth($pdo);
    $pillar = in_array($body['pillar'] ?? '', ['diet', 'exercise', 'sleep', 'water'], true)
        ? $body['pillar']
        : 'diet';
    $title = trim((string)($body['title'] ?? ''));
    $content = trim((string)($body['content'] ?? ''));
    $isAnonymous = ($body['is_anonymous'] ?? true) !== false ? 1 : 0;
    $photoUrl = !empty($body['photo_url']) ? (string)$body['photo_url'] : null;

    if ($title === '' || $content === '') {
        jsonResponse(['error' => 'Judul dan isi cerita komunitas harus diisi.'], 400);
    }

    $ins = $pdo->prepare(
        'INSERT INTO community_posts (user_id, author_alias, is_anonymous, pillar, title, content, photo_url)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $ins->execute([(int)$user['id'], $user['community_alias'], $isAnonymous, $pillar, $title, $content, $photoUrl]);
    jsonResponse(['id' => (int)$pdo->lastInsertId()], 201);
}

if ($method === 'POST' && preg_match('#^community/posts/(\d+)/like$#', $route, $m)) {
    $user = requireAuth($pdo);
    $postId = (int)$m[1];

    try {
        $pdo->beginTransaction();
        $chk = $pdo->prepare('SELECT 1 FROM community_likes WHERE post_id = ? AND user_id = ?');
        $chk->execute([$postId, (int)$user['id']]);
        if ($chk->fetch()) {
            $pdo->prepare('DELETE FROM community_likes WHERE post_id = ? AND user_id = ?')
                ->execute([$postId, (int)$user['id']]);
            $pdo->prepare('UPDATE community_posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = ?')
                ->execute([$postId]);
            $liked = false;
        } else {
            $pdo->prepare('INSERT INTO community_likes (post_id, user_id) VALUES (?, ?)')
                ->execute([$postId, (int)$user['id']]);
            $pdo->prepare('UPDATE community_posts SET likes_count = likes_count + 1 WHERE id = ?')
                ->execute([$postId]);
            $liked = true;
        }
        $pdo->commit();
        jsonResponse(['liked' => $liked]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal memproses dukungan.'], 500);
    }
}

if ($method === 'POST' && preg_match('#^community/posts/(\d+)/comments$#', $route, $m)) {
    $user = requireAuth($pdo);
    $postId = (int)$m[1];
    $content = trim((string)($body['content'] ?? ''));
    if ($content === '') {
        jsonResponse(['error' => 'Komentar tidak boleh kosong.'], 400);
    }
    $alias = ($body['is_anonymous'] ?? true) !== false
        ? $user['community_alias']
        : '@' . $user['username'];

    $pdo->prepare(
        'INSERT INTO community_comments (post_id, user_id, author_alias, content) VALUES (?, ?, ?, ?)'
    )->execute([$postId, (int)$user['id'], $alias, $content]);

    jsonResponse(['ok' => true], 201);
}

if ($method === 'POST' && $route === 'community/follow') {
    $user = requireAuth($pdo);
    $targetId = (int)($body['target_user_id'] ?? 0);
    if (!$targetId || $targetId === (int)$user['id']) {
        jsonResponse(['error' => 'Pengguna tujuan tidak valid.'], 400);
    }

    $chk = $pdo->prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?');
    $chk->execute([(int)$user['id'], $targetId]);
    if ($chk->fetch()) {
        $pdo->prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?')
            ->execute([(int)$user['id'], $targetId]);
        jsonResponse(['following' => false]);
    } else {
        $pdo->prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)')
            ->execute([(int)$user['id'], $targetId]);
        $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "reminder", "Pengikut Baru", ?)'
        )->execute([
            $targetId,
            "{$user['community_alias']} mulai mengikuti progres sehat Anda. Ikuti balik untuk menjadi mutual!",
        ]);
        jsonResponse(['following' => true]);
    }
}

if ($method === 'POST' && $route === 'community/remind') {
    $user = requireAuth($pdo);
    $targetId = (int)($body['target_user_id'] ?? 0);
    $msg = trim((string)($body['message'] ?? ''))
        ?: 'Jangan lupa catat laporan 4 pilar sehatmu hari ini agar streak tetap terjaga!';

    $chk = $pdo->prepare(
        'SELECT 1 FROM follows f1
         JOIN follows f2 ON f1.follower_id = f2.following_id AND f1.following_id = f2.follower_id
         WHERE f1.follower_id = ? AND f1.following_id = ?'
    );
    $chk->execute([(int)$user['id'], $targetId]);
    if (!$chk->fetch()) {
        jsonResponse(['error' => 'Pengingat hanya dapat dikirim ke teman saling mengikuti (mutual).'], 400);
    }

    $pdo->prepare(
        'INSERT INTO notifications (user_id, notif_type, title, message) VALUES (?, "reminder", ?, ?)'
    )->execute([$targetId, "Pengingat dari {$user['community_alias']}", $msg]);

    jsonResponse(['ok' => true]);
}

// ---------- CONSULTATIONS ----------

if ($method === 'POST' && $route === 'consultations') {
    $user = requireAuth($pdo);
    $nutritionistId = (int)($body['nutritionist_id'] ?? 0);
    $topic = trim((string)($body['topic'] ?? ''));

    if (!$nutritionistId || $topic === '') {
        jsonResponse(['error' => 'Pilih ahli gizi dan tuliskan topik konsultasi.'], 400);
    }

    $nStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? AND role = "ahli_gizi" LIMIT 1');
    $nStmt->execute([$nutritionistId]);
    $nutritionist = $nStmt->fetch();
    if (!$nutritionist) {
        jsonResponse(['error' => 'Ahli gizi tidak ditemukan.'], 404);
    }

    $fee = (int)($nutritionist['consultation_fee'] ?: 75000);

    try {
        $pdo->beginTransaction();

        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? FOR UPDATE');
        $uStmt->execute([(int)$user['id']]);
        $freshUser = $uStmt->fetch();
        $nextDeposit = max(0, (int)$freshUser['commitment_deposit'] - $fee);

        $pdo->prepare('UPDATE users SET commitment_deposit = ? WHERE id = ?')
            ->execute([$nextDeposit, (int)$user['id']]);

        $ins = $pdo->prepare(
            'INSERT INTO consultations (client_id, nutritionist_id, topic, fee_paid, status)
             VALUES (?, ?, ?, ?, "active")'
        );
        $ins->execute([(int)$user['id'], (int)$nutritionist['id'], $topic, $fee]);
        $consultationId = (int)$pdo->lastInsertId();

        $pdo->prepare(
            'INSERT INTO commitment_transactions (
                user_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
            ) VALUES (?, "consultation", ?, ?, 0, ?, ?)'
        )->execute([
            (int)$user['id'],
            $fee,
            "Pembayaran sesi konsultasi ahli gizi (@{$nutritionist['username']}): {$topic}",
            (int)$freshUser['streak_days'],
            (int)$freshUser['streak_days'],
        ]);

        $pdo->prepare(
            'INSERT INTO consultation_messages (consultation_id, sender_id, sender_label, content)
             VALUES (?, ?, ?, ?)'
        )->execute([$consultationId, (int)$user['id'], '@' . $user['username'], "Topik konsultasi: {$topic}"]);

        $pdo->prepare(
            'INSERT INTO notifications (user_id, notif_type, title, message)
             VALUES (?, "consultation", "Sesi Konsultasi Baru", ?)'
        )->execute([
            (int)$nutritionist['id'],
            "Klien @{$user['username']} memesan konsultasi berbayar (Rp " . number_format($fee, 0, ',', '.') . "): \"{$topic}\".",
        ]);

        $pdo->commit();

        $uFinal = $pdo->prepare('SELECT * FROM users WHERE id = ?');
        $uFinal->execute([(int)$user['id']]);
        jsonResponse(['consultationId' => $consultationId, 'user' => sanitizeUser($uFinal->fetch())], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal memesan konsultasi.'], 500);
    }
}

if ($method === 'GET' && preg_match('#^consultations/(\d+)/messages$#', $route, $m)) {
    $user = requireAuth($pdo);
    $cid = (int)$m[1];
    $cStmt = $pdo->prepare('SELECT * FROM consultations WHERE id = ? LIMIT 1');
    $cStmt->execute([$cid]);
    $c = $cStmt->fetch();
    if (!$c || ((int)$c['client_id'] !== (int)$user['id'] && (int)$c['nutritionist_id'] !== (int)$user['id'])) {
        jsonResponse(['error' => 'Akses ditolak.'], 403);
    }

    $mStmt = $pdo->prepare('SELECT * FROM consultation_messages WHERE consultation_id = ? ORDER BY created_at ASC');
    $mStmt->execute([$cid]);
    jsonResponse(['messages' => $mStmt->fetchAll()]);
}

if ($method === 'POST' && preg_match('#^consultations/(\d+)/messages$#', $route, $m)) {
    $user = requireAuth($pdo);
    $cid = (int)$m[1];
    $content = trim((string)($body['content'] ?? ''));
    if ($content === '') {
        jsonResponse(['error' => 'Pesan tidak boleh kosong.'], 400);
    }

    $cStmt = $pdo->prepare('SELECT * FROM consultations WHERE id = ? LIMIT 1');
    $cStmt->execute([$cid]);
    $c = $cStmt->fetch();
    if (!$c || ((int)$c['client_id'] !== (int)$user['id'] && (int)$c['nutritionist_id'] !== (int)$user['id'])) {
        jsonResponse(['error' => 'Akses ditolak.'], 403);
    }

    $pdo->prepare(
        'INSERT INTO consultation_messages (consultation_id, sender_id, sender_label, content)
         VALUES (?, ?, ?, ?)'
    )->execute([$cid, (int)$user['id'], '@' . $user['username'], $content]);

    $recipientId = (int)$user['id'] === (int)$c['client_id']
        ? (int)$c['nutritionist_id']
        : (int)$c['client_id'];

    $pdo->prepare(
        'INSERT INTO notifications (user_id, notif_type, title, message)
         VALUES (?, "consultation", ?, ?)'
    )->execute([$recipientId, "Pesan Konsultasi dari @{$user['username']}", $content]);

    jsonResponse(['ok' => true], 201);
}

// ---------- OFFICER VERIFICATION PORTAL ----------

if ($method === 'GET' && $route === 'officer/overview') {
    $user = requireAuth($pdo);
    if ($user['role'] !== 'petugas' && $user['role'] !== 'ahli_gizi') {
        jsonResponse(['error' => 'Hanya Petugas Verifikasi atau Ahli Gizi yang dapat mengakses portal ini.'], 403);
    }

    $queue = $pdo->query(
        'SELECT r.*, u.username, u.health_bar, u.streak_days, u.penalty_rate
         FROM daily_reports r
         JOIN users u ON r.user_id = u.id
         ORDER BY CASE WHEN r.status = "pending" THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 50'
    )->fetchAll();

    $cStmt = $pdo->prepare(
        'SELECT c.*, cl.username AS client_username, cl.health_bar, cl.streak_days, cl.focus_pillar
         FROM consultations c
         JOIN users cl ON c.client_id = cl.id
         WHERE c.nutritionist_id = ? OR ? = "petugas"
         ORDER BY c.created_at DESC'
    );
    $cStmt->execute([(int)$user['id'], $user['role']]);
    $consultations = $cStmt->fetchAll();

    $memberCount = (int)$pdo->query('SELECT COUNT(*) AS cnt FROM users WHERE role = "member"')->fetch()['cnt'];

    $membersForSchedule = array_map(static function ($m) {
        return [
            'id' => (int)$m['id'],
            'username' => $m['username'],
            'focus_pillar' => $m['focus_pillar'],
            'onboarding_completed' => (bool)$m['onboarding_completed'],
            'initialized_by_officer' => (bool)$m['initialized_by_officer'],
            'customized_by_user' => (bool)$m['customized_by_user'],
        ];
    }, $pdo->query(
        'SELECT u.id, u.username, u.focus_pillar, u.onboarding_completed,
         COALESCE(s.initialized_by_officer, 0) AS initialized_by_officer,
         COALESCE(s.customized_by_user, 0) AS customized_by_user
         FROM users u
         LEFT JOIN user_schedules s ON u.id = s.user_id
         WHERE u.role = "member"
         ORDER BY u.created_at DESC'
    )->fetchAll());

    jsonResponse([
        'queue' => $queue,
        'consultations' => $consultations,
        'membersForSchedule' => $membersForSchedule,
        'stats' => [
            'pendingCount' => count(array_filter($queue, static fn($q) => $q['status'] === 'pending')),
            'verifiedCount' => count(array_filter($queue, static fn($q) => $q['status'] === 'verified')),
            'rejectedCount' => count(array_filter($queue, static fn($q) => $q['status'] === 'rejected')),
            'memberCount' => $memberCount,
        ],
    ]);
}

if ($method === 'POST' && $route === 'officer/verify') {
    $officer = requireAuth($pdo);
    if ($officer['role'] !== 'petugas') {
        jsonResponse(['error' => 'Hanya Petugas Verifikasi yang dapat memvalidasi laporan.'], 403);
    }

    $reportId = (int)($body['report_id'] ?? 0);
    $decision = ($body['decision'] ?? '') === 'approve' ? 'verified' : 'rejected';
    $note = trim((string)($body['note'] ?? ''));

    try {
        $pdo->beginTransaction();

        $rStmt = $pdo->prepare('SELECT * FROM daily_reports WHERE id = ? FOR UPDATE');
        $rStmt->execute([$reportId]);
        $report = $rStmt->fetch();
        if (!$report) {
            throw new RuntimeException('Laporan tidak ditemukan.');
        }
        if ($report['status'] !== 'pending') {
            throw new RuntimeException('Laporan sudah diverifikasi sebelumnya.');
        }

        $mStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? FOR UPDATE');
        $mStmt->execute([(int)$report['user_id']]);
        $member = $mStmt->fetch();
        if (!$member) {
            throw new RuntimeException('Pengguna tidak ditemukan.');
        }

        $pdo->prepare(
            'UPDATE daily_reports SET status = ?, verified_by = ?, verified_note = ?, verified_at = NOW() WHERE id = ?'
        )->execute([$decision, (int)$officer['id'], $note !== '' ? $note : null, $reportId]);

        if ($decision === 'verified') {
            $nextHealth = min(100, (int)$member['health_bar'] + 5);
            $nextStreak = (int)$member['streak_days'] + 1;
            $rewardAmount = ((int)$member['penalty_rate'] === 0) ? 0 : 15000;
            $nextSavings = (int)$member['healthy_savings'] + $rewardAmount;

            $pdo->prepare('UPDATE users SET health_bar = ?, streak_days = ?, healthy_savings = ? WHERE id = ?')
                ->execute([$nextHealth, $nextStreak, $nextSavings, (int)$member['id']]);

            $pdo->prepare(
                'INSERT INTO commitment_transactions (
                    user_id, report_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
                ) VALUES (?, ?, "reward", ?, ?, 5, ?, ?)'
            )->execute([
                (int)$member['id'],
                $reportId,
                $rewardAmount,
                "Verifikasi valid laporan \"{$report['title']}\" oleh @{$officer['username']}",
                (int)$member['streak_days'],
                $nextStreak,
            ]);

            $pdo->prepare(
                'INSERT INTO notifications (user_id, notif_type, title, message)
                 VALUES (?, "verification", "Laporan Terverifikasi Valid", ?)'
            )->execute([
                (int)$member['id'],
                "Laporan \"{$report['title']}\" telah diverifikasi oleh petugas. Streak naik menjadi {$nextStreak} hari & Health Bar {$nextHealth}%.",
            ]);
        } else {
            $fine = (int)$member['penalty_rate'];
            $nextPenalty = (int)$member['penalty_balance'] + $fine;
            $nextDeposit = max(0, (int)$member['commitment_deposit'] - $fine);
            $nextHealth = max(0, (int)$member['health_bar'] - 15);

            $pdo->prepare(
                'UPDATE users SET penalty_balance = ?, commitment_deposit = ?, health_bar = ?, streak_days = 0 WHERE id = ?'
            )->execute([$nextPenalty, $nextDeposit, $nextHealth, (int)$member['id']]);

            $pdo->prepare(
                'INSERT INTO commitment_transactions (
                    user_id, report_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
                ) VALUES (?, ?, "penalty", ?, ?, -15, ?, 0)'
            )->execute([
                (int)$member['id'],
                $reportId,
                $fine,
                'Laporan ditolak petugas (' . ($note ?: 'Bukti tidak valid') . '): Denda Rp ' . number_format($fine, 0, ',', '.'),
                (int)$member['streak_days'],
            ]);

            $pdo->prepare(
                'INSERT INTO notifications (user_id, notif_type, title, message)
                 VALUES (?, "penalty", "Laporan Ditolak — Denda Komitmen", ?)'
            )->execute([
                (int)$member['id'],
                "Laporan \"{$report['title']}\" ditolak (" . ($note ?: 'tidak memenuhi kriteria') . '). Denda Rp ' . number_format($fine, 0, ',', '.') . ' diterapkan, Streak direset ke 0.',
            ]);
        }

        $pdo->commit();
        jsonResponse(['ok' => true]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => $e->getMessage() ?: 'Gagal memproses verifikasi.'], 400);
    }
}

jsonResponse(['error' => 'Endpoint API tidak ditemukan.'], 404);
