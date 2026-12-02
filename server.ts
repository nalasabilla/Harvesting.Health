import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  db,
  hashPassword,
  verifyPassword,
  createSession,
  sanitizeUser,
  getTodayDateStr,
} from './server/db.ts';
import {
  buildMergedChecklist,
  getOrCreateUserSchedule,
} from './server/scheduleHelper.ts';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '6mb' }));

function getAuthUser(req: express.Request) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) return null;
  const session = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?')
    .get(token) as { user_id: number; expires_at: string } | undefined;
  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id);
  return user || null;
}

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const user = getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' });
    return;
  }
  (req as any).currentUser = user;
  next();
}

// ---------- AUTH & ACCOUNT MANAGEMENT ----------

app.post('/api/auth/register', (req, res) => {
  try {
    const rawUsername = String(req.body.username || '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '');
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = ['member', 'petugas', 'ahli_gizi'].includes(req.body.role)
      ? req.body.role
      : 'member';
    const specialization =
      role === 'ahli_gizi'
        ? String(req.body.specialization || 'Nutrisi Holistik & Gaya Hidup').trim()
        : null;

    if (!/^[a-z0-9_.]{3,24}$/.test(rawUsername)) {
      res.status(400).json({
        error:
          'Username unik harus 3-24 karakter (huruf kecil, angka, titik, atau garis bawah).',
      });
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Alamat email aktif tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
      .get(rawUsername, email);
    if (existing) {
      res.status(409).json({
        error: 'Username atau email sudah terdaftar. Gunakan identitas unik lainnya.',
      });
      return;
    }

    const aliasSuffix = crypto.randomInt(100, 999);
    const communityAlias =
      role === 'member'
        ? `Penanam #${aliasSuffix}`
        : role === 'petugas'
          ? `Petugas @${rawUsername}`
          : `Ahli Gizi @${rawUsername}`;

    const passwordHash = hashPassword(password);
    const onboardingCompleted = role === 'member' ? 0 : 1;

    const registerTx = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO users (
            username, email, password_hash, role, community_alias,
            onboarding_completed, specialization, commitment_deposit, health_bar, streak_days
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          rawUsername,
          email,
          passwordHash,
          role,
          communityAlias,
          onboardingCompleted,
          specialization,
          250000,
          100,
          0
        );

      const newUserId = Number(info.lastInsertRowid);

      db.prepare(
        `INSERT INTO notifications (user_id, notif_type, title, message)
         VALUES (?, 'system', ?, ?)`
      ).run(
        newUserId,
        'Akun Berhasil Terdaftar',
        role === 'member'
          ? `Selamat datang @${rawUsername}. Selesaikan kuesioner onboarding untuk menghitung target harian Anda.`
          : `Akun ${role === 'petugas' ? 'Petugas Verifikasi' : 'Ahli Gizi'} @${rawUsername} siap digunakan.`
      );

      return newUserId;
    });

    const userId = registerTx();
    const token = createSession(userId);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);

    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal mendaftarkan akun.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const identifier = String(req.body.identifier || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
  const password = String(req.body.password || '');

  const user = db
    .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
    .get(identifier, identifier) as any;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Username/email atau kata sandi salah.' });
    return;
  }

  const token = createSession(user.id);
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  res.json({ user: sanitizeUser(user) });
});

app.get('/api/auth/check-username', (req, res) => {
  const username = String(req.query.username || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
  if (!username) {
    res.json({ available: false });
    return;
  }
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  res.json({ available: !existing });
});

// ---------- ONBOARDING QUESTIONNAIRE ----------

app.post('/api/onboarding', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const focusPillar = ['diet', 'exercise', 'sleep', 'water'].includes(req.body.focus_pillar)
    ? req.body.focus_pillar
    : 'diet';
  const activityLevel = ['ringan', 'sedang', 'aktif'].includes(req.body.activity_level)
    ? req.body.activity_level
    : 'sedang';
  const weightKg = Number(req.body.weight_kg) || 60;
  const heightCm = Number(req.body.height_cm) || 165;
  const currentSleep = Number(req.body.current_sleep_hours) || 6.5;
  const currentWater = Number(req.body.current_water_liters) || 1.5;
  const rawPenalty = req.body.penalty_rate;
  const parsedPenalty = rawPenalty === undefined || rawPenalty === null ? 25000 : Number(rawPenalty);
  const penaltyRate = parsedPenalty <= 0 ? 0 : Math.max(5000, Math.min(200000, parsedPenalty));

  const rawDeposit = req.body.commitment_deposit;
  const parsedDeposit =
    rawDeposit === undefined || rawDeposit === null
      ? penaltyRate === 0
        ? 0
        : 250000
      : Number(rawDeposit);
  const commitmentDeposit =
    penaltyRate === 0 && parsedDeposit <= 0
      ? 0
      : Math.max(0, Math.min(5000000, parsedDeposit));
  const communityAlias =
    String(req.body.community_alias || '').trim() || user.community_alias;

  // Automatic personalized target calculation from questionnaire profile
  const targetDietMeals = focusPillar === 'diet' ? 3 : 3;
  const targetExerciseMins =
    activityLevel === 'ringan' ? 25 : activityLevel === 'sedang' ? 35 : 45;
  const targetSleepHours = currentSleep < 7 ? 7.5 : 8.0;
  const weightWaterRec = Math.round(((weightKg * 0.033) + (activityLevel === 'aktif' ? 0.3 : 0)) * 10) / 10;
  const targetWaterLiters = Math.max(
    1.8,
    Math.min(3.5, Math.max(weightWaterRec, currentWater >= 2.0 ? 2.5 : 2.0))
  );

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE users SET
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
      WHERE id = ?`
    ).run(
      focusPillar,
      activityLevel,
      weightKg,
      heightCm,
      targetDietMeals,
      targetExerciseMins,
      targetSleepHours,
      targetWaterLiters,
      penaltyRate,
      commitmentDeposit,
      communityAlias,
      user.id
    );

    db.prepare(
      `INSERT INTO commitment_transactions (user_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after)
       VALUES (?, 'deposit', ?, ?, 0, ?, ?)`
    ).run(
      user.id,
      commitmentDeposit,
      `Setoran komitmen mandiri awal (Denda per pelanggaran: Rp ${penaltyRate.toLocaleString('id-ID')})`,
      user.streak_days,
      user.streak_days
    );

    db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'system', 'Target Harian Otomatis Siap', ?)`
    ).run(
      user.id,
      `Rekomendasi harian: ${targetDietMeals}x makan seimbang, ${targetExerciseMins} mnt olahraga, ${targetSleepHours} jam tidur, dan ${targetWaterLiters} L air putih.`
    );
  });

  tx();
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  res.json({ user: sanitizeUser(updated) });
});

// ---------- DAILY TRACKER & COMMITMENT TRANSACTIONS ----------

app.get('/api/dashboard', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const today = getTodayDateStr();

  const todayReports = db
    .prepare(
      `SELECT * FROM daily_reports
       WHERE user_id = ? AND report_date = ?
       ORDER BY created_at DESC`
    )
    .all(user.id, today);

  const recentReports = db
    .prepare(
      `SELECT r.*, u.username as verifier_username
       FROM daily_reports r
       LEFT JOIN users u ON r.verified_by = u.id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC
       LIMIT 20`
    )
    .all(user.id);

  const notifications = db
    .prepare(
      `SELECT * FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .all(user.id);

  const transactions = db
    .prepare(
      `SELECT * FROM commitment_transactions
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .all(user.id);

  const mutualCountRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM follows f1
       INNER JOIN follows f2 ON f1.follower_id = f2.following_id AND f1.following_id = f2.follower_id
       WHERE f1.follower_id = ?`
    )
    .get(user.id) as { cnt: number };

  const schedule = getOrCreateUserSchedule(user.id);
  const todayChecklist = buildMergedChecklist(user.id, today, schedule);

  res.json({
    user: sanitizeUser(user),
    today,
    todayReports,
    recentReports,
    notifications,
    transactions,
    mutualCount: mutualCountRow?.cnt || 0,
    schedule,
    todayChecklist,
  });
});

// ---------- EDITABLE POSTER SCHEDULE & TIME-SLOTTED CHECKLIST ----------

app.get('/api/schedule', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const requestedUserId = req.query.user_id ? Number(req.query.user_id) : user.id;
  const targetUserId =
    requestedUserId !== user.id && user.role === 'petugas' ? requestedUserId : user.id;
  const dateStr = String(req.query.date || getTodayDateStr()).slice(0, 10);

  const schedule = getOrCreateUserSchedule(targetUserId);
  const checklist = buildMergedChecklist(targetUserId, dateStr, schedule);
  res.json({ schedule, checklist, date: dateStr });
});

app.post('/api/schedule', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const requestedUserId = req.body.target_user_id ? Number(req.body.target_user_id) : user.id;
  const isOfficerInit = requestedUserId !== user.id;

  if (isOfficerInit && user.role !== 'petugas') {
    res.status(403).json({ error: 'Hanya petugas yang dapat mengatur jadwal awal anggota.' });
    return;
  }

  const targetUserId = isOfficerInit ? requestedUserId : user.id;
  const current = getOrCreateUserSchedule(targetUserId);

  // Officer responsibility is only at the beginning; once user customizes, officer cannot overwrite
  if (isOfficerInit && current.customized_by_user) {
    res.status(403).json({
      error: 'Pengguna sudah menyesuaikan jadwalnya sendiri. Jadwal selanjutnya sepenuhnya menjadi hak pengguna.',
    });
    return;
  }

  const headerTag = String(req.body.header_tag ?? current.header_tag).trim() || current.header_tag;
  const title = String(req.body.title ?? current.title).trim() || current.title;
  const subtitle = String(req.body.subtitle ?? current.subtitle).trim() || current.subtitle;
  const motto = String(req.body.motto ?? current.motto).trim() || current.motto;
  const exercises = Array.isArray(req.body.exercises) ? req.body.exercises : current.exercises;
  const weeklyPlan = req.body.weekly_plan && Array.isArray(req.body.weekly_plan.days)
    ? req.body.weekly_plan
    : current.weekly_plan;
  const stretches = Array.isArray(req.body.stretches) ? req.body.stretches : current.stretches;
  const mealSlots = Array.isArray(req.body.meal_slots) ? req.body.meal_slots : current.meal_slots;
  const waterSlots = Array.isArray(req.body.water_slots) ? req.body.water_slots : current.water_slots;
  const sleepSlot = req.body.sleep_slot ? req.body.sleep_slot : current.sleep_slot;
  const lateNightTitle = String(req.body.late_night_title ?? current.late_night_title).trim() || current.late_night_title;
  const lateNightText = String(req.body.late_night_text ?? current.late_night_text).trim() || current.late_night_text;
  const stomachTipsTitle = String(req.body.stomach_tips_title ?? current.stomach_tips_title).trim() || current.stomach_tips_title;
  const stomachTips = Array.isArray(req.body.stomach_tips) ? req.body.stomach_tips : current.stomach_tips;

  const nextOfficerInit = isOfficerInit ? 1 : current.initialized_by_officer ? 1 : 0;
  const nextUserCustom = isOfficerInit ? (current.customized_by_user ? 1 : 0) : 1;

  db.prepare(
    `UPDATE user_schedules SET
      header_tag = ?,
      title = ?,
      subtitle = ?,
      motto = ?,
      exercises_json = ?,
      weekly_plan_json = ?,
      stretches_json = ?,
      meal_slots_json = ?,
      water_slots_json = ?,
      sleep_slot_json = ?,
      late_night_title = ?,
      late_night_text = ?,
      stomach_tips_title = ?,
      stomach_tips_json = ?,
      initialized_by_officer = ?,
      customized_by_user = ?,
      updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    headerTag,
    title,
    subtitle,
    motto,
    JSON.stringify(exercises),
    JSON.stringify(weeklyPlan),
    JSON.stringify(stretches),
    JSON.stringify(mealSlots),
    JSON.stringify(waterSlots),
    JSON.stringify(sleepSlot),
    lateNightTitle,
    lateNightText,
    stomachTipsTitle,
    JSON.stringify(stomachTips),
    nextOfficerInit,
    nextUserCustom,
    targetUserId
  );

  if (isOfficerInit) {
    db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'system', 'Jadwal Awal Rutinitas Disiapkan', ?)`
    ).run(
      targetUserId,
      `Petugas @${user.username} telah menyiapkan jadwal awal Anda. Anda bebas mengubah jadwal ini kapan saja di menu Jadwal.`
    );
  }

  const updatedSchedule = getOrCreateUserSchedule(targetUserId);
  const checklist = buildMergedChecklist(targetUserId, getTodayDateStr(), updatedSchedule);
  res.json({ schedule: updatedSchedule, checklist });
});

app.post('/api/checklists/toggle', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const checkDate = String(req.body.check_date || getTodayDateStr()).slice(0, 10);
  const slotKey = String(req.body.slot_key || '').trim();
  const pillar = ['diet', 'exercise', 'sleep', 'water'].includes(req.body.pillar)
    ? req.body.pillar
    : 'diet';
  const scheduledTime = String(req.body.scheduled_time || '').trim();
  const label = String(req.body.label || '').trim();
  const isChecked = req.body.is_checked ? 1 : 0;
  const optionalPhotoUrl = req.body.optional_photo_url ? String(req.body.optional_photo_url) : null;
  const note = String(req.body.note || '').trim();

  if (!slotKey || !label) {
    res.status(400).json({ error: 'Slot jadwal tidak valid.' });
    return;
  }

  const checkedAt = isChecked ? new Date().toISOString() : null;

  db.prepare(
    `INSERT INTO daily_checklists (
      user_id, check_date, slot_key, pillar, scheduled_time, label, is_checked, checked_at, optional_photo_url, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, check_date, slot_key) DO UPDATE SET
      pillar = excluded.pillar,
      scheduled_time = excluded.scheduled_time,
      label = excluded.label,
      is_checked = excluded.is_checked,
      checked_at = excluded.checked_at,
      optional_photo_url = COALESCE(excluded.optional_photo_url, daily_checklists.optional_photo_url),
      note = CASE WHEN excluded.note != '' THEN excluded.note ELSE daily_checklists.note END`
  ).run(
    user.id,
    checkDate,
    slotKey,
    pillar,
    scheduledTime,
    label,
    isChecked,
    checkedAt,
    optionalPhotoUrl,
    note
  );

  const schedule = getOrCreateUserSchedule(user.id);
  const checklist = buildMergedChecklist(user.id, checkDate, schedule);
  res.json({ checklist });
});

app.post('/api/checklists/submit-day', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const checkDate = String(req.body.check_date || getTodayDateStr()).slice(0, 10);
  const pillar = ['diet', 'exercise', 'sleep', 'water'].includes(req.body.pillar)
    ? req.body.pillar
    : null;
  const optionalPhotoUrl = req.body.optional_photo_url ? String(req.body.optional_photo_url) : null;
  const extraNote = String(req.body.note || '').trim();

  const schedule = getOrCreateUserSchedule(user.id);
  const checklist = buildMergedChecklist(user.id, checkDate, schedule);

  const pillarsToSubmit: ('diet' | 'exercise' | 'sleep' | 'water')[] = pillar
    ? [pillar]
    : ['diet', 'exercise', 'sleep', 'water'];

  const submitTx = db.transaction(() => {
    let createdCount = 0;

    for (const p of pillarsToSubmit) {
      const items = checklist.filter((c) => c.pillar === p);
      const checkedItems = items.filter((c) => c.is_checked);
      if (checkedItems.length === 0) continue;

      const timesList = checkedItems.map((c) => `${c.scheduled_time} (${c.label})`).join(', ');
      let title = '';
      let metricValue = checkedItems.length;
      let metricUnit = 'jadwal';

      if (p === 'diet') {
        title = `Checklist Makan Tepat Waktu (${checkedItems.length}/${items.length})`;
        metricValue = checkedItems.length;
        metricUnit = 'kali';
      } else if (p === 'water') {
        const totalLiters = Math.round(
          checkedItems.reduce((sum, item) => {
            const match = item.label.match(/\((\d+)\s*ml\)/i);
            return sum + (match ? Number(match[1]) / 1000 : 0.4);
          }, 0) * 100
        ) / 100;
        title = `Checklist Minum Air (${checkedItems.length}/${items.length} jadwal)`;
        metricValue = totalLiters;
        metricUnit = 'L';
      } else if (p === 'exercise') {
        title = `Checklist Latihan & Peregangan (${checkedItems.length}/${items.length})`;
        metricValue = checkedItems.length * 15;
        metricUnit = 'menit';
      } else {
        title = `Checklist Tidur Terjadwal (${schedule.sleep_slot.time})`;
        metricValue = user.target_sleep_hours || 7.5;
        metricUnit = 'jam';
      }

      const photoToUse =
        optionalPhotoUrl ||
        checkedItems.find((c) => c.optional_photo_url)?.optional_photo_url ||
        null;
      const noteText = `Centang jadwal: ${timesList}${extraNote ? ` · Catatan: ${extraNote}` : ''}`;

      const existing = db
        .prepare(
          `SELECT id FROM daily_reports
           WHERE user_id = ? AND report_date = ? AND pillar = ? AND status = 'pending'
           ORDER BY id DESC LIMIT 1`
        )
        .get(user.id, checkDate, p) as { id: number } | undefined;

      if (existing) {
        db.prepare(
          `UPDATE daily_reports
           SET title = ?, notes = ?, metric_value = ?, metric_unit = ?, photo_url = COALESCE(?, photo_url)
           WHERE id = ?`
        ).run(title, noteText, metricValue, metricUnit, photoToUse, existing.id);
      } else {
        db.prepare(
          `INSERT INTO daily_reports (
            user_id, report_date, pillar, title, notes, metric_value, metric_unit, photo_url, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
        ).run(user.id, checkDate, p, title, noteText, metricValue, metricUnit, photoToUse);
      }
      createdCount += 1;
    }

    if (createdCount === 0) {
      throw new Error('Centang minimal satu jadwal terlebih dahulu sebelum mengajukan verifikasi.');
    }

    db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'verification', 'Laporan Checklist Terkirim', ?)`
    ).run(
      user.id,
      `${createdCount} pilar checklist tanggal ${checkDate} telah diajukan untuk verifikasi petugas.`
    );

    const officers = db
      .prepare("SELECT id FROM users WHERE role = 'petugas'")
      .all() as { id: number }[];
    const insertOfficerNotif = db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'verification', 'Antrean Verifikasi Checklist', ?)`
    );
    for (const officer of officers) {
      insertOfficerNotif.run(
        officer.id,
        `@${user.username} mengajukan laporan checklist (${createdCount} pilar) tanggal ${checkDate}.`
      );
    }

    return createdCount;
  });

  try {
    const submittedCount = submitTx();
    res.json({ ok: true, submittedCount });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal mengajukan laporan checklist.' });
  }
});

app.post('/api/reports', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const pillar = ['diet', 'exercise', 'sleep', 'water'].includes(req.body.pillar)
    ? req.body.pillar
    : null;
  if (!pillar) {
    res.status(400).json({ error: 'Pilar kebiasaan tidak valid.' });
    return;
  }

  const defaultTitleMap: Record<string, string> = {
    diet: 'Catatan Makan',
    exercise: 'Story Olahraga',
    sleep: 'Catatan Tidur',
    water: 'Catatan Air Putih',
  };

  const title = String(req.body.title || '').trim() || defaultTitleMap[pillar];
  const notes = String(req.body.notes || '').trim();
  const rawMetric = Number(req.body.metric_value);
  const metricValue = !Number.isNaN(rawMetric) && rawMetric > 0 ? rawMetric : 1;
  const metricUnit = String(req.body.metric_unit || '').trim() || 'sesi';
  const photoUrl = req.body.photo_url ? String(req.body.photo_url) : null;
  const reportDate = String(req.body.report_date || getTodayDateStr()).slice(0, 10);

  if (!title && !notes && !photoUrl) {
    res.status(400).json({ error: 'Tambahkan foto atau catatan singkat.' });
    return;
  }

  const submitTx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO daily_reports (
          user_id, report_date, pillar, title, notes, metric_value, metric_unit, photo_url, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
      )
      .run(user.id, reportDate, pillar, title, notes, metricValue, metricUnit, photoUrl);

    const reportId = Number(info.lastInsertRowid);

    db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'verification', 'Laporan Harian Terkirim', ?)`
    ).run(
      user.id,
      `Laporan "${title}" (${metricValue} ${metricUnit}) menunggu verifikasi petugas.`
    );

    const officers = db
      .prepare("SELECT id FROM users WHERE role = 'petugas'")
      .all() as { id: number }[];
    const insertOfficerNotif = db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'verification', 'Antrean Verifikasi Baru', ?)`
    );
    for (const officer of officers) {
      insertOfficerNotif.run(
        officer.id,
        `@${user.username} mengajukan bukti harian: ${title} (${metricValue} ${metricUnit}).`
      );
    }

    return reportId;
  });

  const reportId = submitTx();
  const report = db.prepare('SELECT * FROM daily_reports WHERE id = ?').get(reportId);
  res.status(201).json({ report });
});

app.post('/api/reports/quick-water', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const today = getTodayDateStr();
  const addLiters = 0.25;

  const waterTx = db.transaction(() => {
    const existing = db
      .prepare(
        `SELECT * FROM daily_reports
         WHERE user_id = ? AND report_date = ? AND pillar = 'water'
         ORDER BY id DESC LIMIT 1`
      )
      .get(user.id, today) as any;

    if (existing) {
      const nextVal = Math.round((Number(existing.metric_value) + addLiters) * 100) / 100;
      db.prepare(
        `UPDATE daily_reports
         SET metric_value = ?, status = 'pending', title = ?
         WHERE id = ?`
      ).run(nextVal, `Asupan Air Harian (${nextVal} L)`, existing.id);
      return existing.id;
    } else {
      const info = db
        .prepare(
          `INSERT INTO daily_reports (user_id, report_date, pillar, title, notes, metric_value, metric_unit, status)
           VALUES (?, ?, 'water', ?, ?, ?, 'L', 'pending')`
        )
        .run(
          user.id,
          today,
          `Asupan Air Harian (${addLiters} L)`,
          'Catatan cepat hidrasi harian (+250 ml).',
          addLiters
        );
      return Number(info.lastInsertRowid);
    }
  });

  const reportId = waterTx();
  const report = db.prepare('SELECT * FROM daily_reports WHERE id = ?').get(reportId);
  res.json({ report });
});

// Atomic penalty transaction when user misses daily commitment target
app.post('/api/commitment/evaluate-penalty', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const reason =
    String(req.body.reason || '').trim() ||
    'Pelanggaran target komitmen harian (target harian tidak terpenuhi tepat waktu).';

  const penaltyTx = db.transaction(() => {
    const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as any;
    const fine = freshUser.penalty_rate;
    const nextPenaltyBalance = freshUser.penalty_balance + fine;
    const nextDeposit = Math.max(0, freshUser.commitment_deposit - fine);
    const healthDelta = -15;
    const nextHealthBar = Math.max(0, freshUser.health_bar + healthDelta);
    const streakBefore = freshUser.streak_days;
    const streakAfter = 0;

    db.prepare(
      `UPDATE users SET
        penalty_balance = ?,
        commitment_deposit = ?,
        health_bar = ?,
        streak_days = ?
       WHERE id = ?`
    ).run(nextPenaltyBalance, nextDeposit, nextHealthBar, streakAfter, user.id);

    db.prepare(
      `INSERT INTO commitment_transactions (
        user_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
      ) VALUES (?, 'penalty', ?, ?, ?, ?, ?)`
    ).run(user.id, fine, reason, healthDelta, streakBefore, streakAfter);

    db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'penalty', 'Denda Komitmen Diterapkan', ?)`
    ).run(
      user.id,
      `Denda virtual Rp ${fine.toLocaleString('id-ID')} dicatat, Streak direset ke 0 hari, dan Health Bar menjadi ${nextHealthBar}%.`
    );

    return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  });

  const updatedUser = penaltyTx();
  res.json({ user: sanitizeUser(updatedUser) });
});

app.post('/api/notifications/read', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.id);
  res.json({ ok: true });
});

// ---------- ANALYTICS DASHBOARD (4 CHARTS + EXPORT DATA) ----------

app.get('/api/analytics', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const period = ['harian', 'mingguan', 'bulanan'].includes(String(req.query.period))
    ? String(req.query.period)
    : 'mingguan';

  const daysLookback = period === 'harian' ? 1 : period === 'mingguan' ? 7 : 30;
  const startDate = new Date(Date.now() - (daysLookback - 1) * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const reports = db
    .prepare(
      `SELECT * FROM daily_reports
       WHERE user_id = ? AND report_date >= ?
       ORDER BY report_date ASC, created_at ASC`
    )
    .all(user.id, startDate) as any[];

  const transactions = db
    .prepare(
      `SELECT * FROM commitment_transactions
       WHERE user_id = ?
       ORDER BY created_at ASC`
    )
    .all(user.id) as any[];

  // Build day-by-day series for charts
  const seriesDays = period === 'harian' ? 1 : period === 'mingguan' ? 7 : 12;
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  const consistencyByPillar = {
    diet: { count: 0, verified: 0 },
    exercise: { count: 0, verified: 0 },
    sleep: { count: 0, verified: 0 },
    water: { count: 0, verified: 0 },
  };

  for (const r of reports) {
    const p = r.pillar as keyof typeof consistencyByPillar;
    if (consistencyByPillar[p]) {
      consistencyByPillar[p].count += 1;
      if (r.status === 'verified') consistencyByPillar[p].verified += 1;
    }
  }

  const sleepTrend: { label: string; hours: number; target: number }[] = [];
  const physicalTrend: { label: string; minutes: number; calories: number; steps: number }[] = [];
  const dailyConsistencyTrend: { label: string; score: number }[] = [];

  for (let i = seriesDays - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const dateKey = d.toISOString().slice(0, 10);
    const label =
      period === 'bulanan'
        ? `${d.getDate()}/${d.getMonth() + 1}`
        : `${dayNames[d.getDay()]} ${d.getDate()}`;

    const dayReports = reports.filter((r) => r.report_date === dateKey);
    const sleepRep = dayReports.find((r) => r.pillar === 'sleep');
    const exerciseRep = dayReports.find((r) => r.pillar === 'exercise');
    const pillarsCompleted = new Set(
      dayReports.filter((r) => r.status !== 'rejected').map((r) => r.pillar)
    ).size;

    const sleepHours = sleepRep ? Number(sleepRep.metric_value) : 0;
    const exMinutes = exerciseRep ? Number(exerciseRep.metric_value) : 0;
    const calories = Math.round(exMinutes * 8.2);
    const steps = Math.round(exMinutes * 145);

    sleepTrend.push({ label, hours: sleepHours, target: user.target_sleep_hours });
    physicalTrend.push({ label, minutes: exMinutes, calories, steps });
    dailyConsistencyTrend.push({
      label,
      score: Math.round((pillarsCompleted / 4) * 100),
    });
  }

  // Health-to-Wealth weekly/period comparison (4 buckets)
  const buckets = period === 'bulanan' ? 4 : 4;
  const healthToWealth: {
    label: string;
    disciplinePct: number;
    penaltyAmount: number;
    savingsAmount: number;
  }[] = [];

  for (let b = buckets - 1; b >= 0; b--) {
    const bucketEnd = new Date(Date.now() - b * 7 * 24 * 60 * 60 * 1000);
    const bucketStart = new Date(bucketEnd.getTime() - 6 * 24 * 60 * 60 * 1000);
    const startStr = bucketStart.toISOString().slice(0, 10);
    const endStr = bucketEnd.toISOString().slice(0, 10);

    const bucketReports = reports.filter(
      (r) => r.report_date >= startStr && r.report_date <= endStr
    );
    const verifiedOrPending = bucketReports.filter((r) => r.status !== 'rejected').length;
    const rejectedCount = bucketReports.filter((r) => r.status === 'rejected').length;

    const bucketPenalties = transactions
      .filter(
        (t) =>
          t.tx_type === 'penalty' &&
          t.created_at.slice(0, 10) >= startStr &&
          t.created_at.slice(0, 10) <= endStr
      )
      .reduce((acc, t) => acc + t.amount, 0);

    const bucketSavings = transactions
      .filter(
        (t) =>
          t.tx_type === 'reward' &&
          t.created_at.slice(0, 10) >= startStr &&
          t.created_at.slice(0, 10) <= endStr
      )
      .reduce((acc, t) => acc + t.amount, 0);

    const totalPossible = Math.max(1, verifiedOrPending + rejectedCount);
    const disciplinePct =
      bucketReports.length === 0
        ? b === 0
          ? user.health_bar
          : 0
        : Math.round((verifiedOrPending / totalPossible) * 100);

    healthToWealth.push({
      label: `Pekan ${buckets - b}`,
      disciplinePct,
      penaltyAmount: bucketPenalties,
      savingsAmount: bucketSavings,
    });
  }

  const totalReports = reports.length;
  const nonRejected = reports.filter((r) => r.status !== 'rejected').length;
  const overallConsistency =
    totalReports > 0 ? Math.round((nonRejected / (daysLookback * 4)) * 100) : 0;

  res.json({
    period,
    user: sanitizeUser(user),
    summary: {
      overallConsistency: Math.min(100, overallConsistency),
      totalReports,
      verifiedCount: reports.filter((r) => r.status === 'verified').length,
      rejectedCount: reports.filter((r) => r.status === 'rejected').length,
      avgSleepHours:
        sleepTrend.filter((s) => s.hours > 0).length > 0
          ? Number(
              (
                sleepTrend.reduce((a, b) => a + b.hours, 0) /
                sleepTrend.filter((s) => s.hours > 0).length
              ).toFixed(1)
            )
          : 0,
      avgActiveMins:
        physicalTrend.filter((p) => p.minutes > 0).length > 0
          ? Math.round(
              physicalTrend.reduce((a, b) => a + b.minutes, 0) /
                physicalTrend.filter((p) => p.minutes > 0).length
            )
          : 0,
    },
    consistencyByPillar: {
      diet: Math.min(100, Math.round((consistencyByPillar.diet.count / daysLookback) * 100)),
      exercise: Math.min(
        100,
        Math.round((consistencyByPillar.exercise.count / daysLookback) * 100)
      ),
      sleep: Math.min(100, Math.round((consistencyByPillar.sleep.count / daysLookback) * 100)),
      water: Math.min(100, Math.round((consistencyByPillar.water.count / daysLookback) * 100)),
    },
    dailyConsistencyTrend,
    sleepTrend,
    physicalTrend,
    healthToWealth,
    reports,
    transactions,
  });
});

// ---------- SEMI-ANONYMOUS COMMUNITY, MUTUAL FOLLOW & NUTRITIONIST CONSULTATIONS ----------

app.get('/api/community', requireAuth, (req, res) => {
  const user = (req as any).currentUser;

  const posts = db
    .prepare(
      `SELECT p.*,
        u.username as author_username,
        u.streak_days as author_streak,
        EXISTS(SELECT 1 FROM community_likes l WHERE l.post_id = p.id AND l.user_id = ?) as liked_by_me
       FROM community_posts p
       JOIN users u ON p.user_id = u.id
       ORDER BY p.created_at DESC
       LIMIT 40`
    )
    .all(user.id) as any[];

  const postIds = posts.map((p) => p.id);
  const commentsMap: Record<number, any[]> = {};
  if (postIds.length > 0) {
    const comments = db
      .prepare(
        `SELECT * FROM community_comments
         WHERE post_id IN (${postIds.map(() => '?').join(',')})
         ORDER BY created_at ASC`
      )
      .all(...postIds) as any[];
    for (const c of comments) {
      if (!commentsMap[c.post_id]) commentsMap[c.post_id] = [];
      commentsMap[c.post_id].push(c);
    }
  }

  const enrichedPosts = posts.map((p) => ({
    id: p.id,
    user_id: p.user_id,
    display_name: p.is_anonymous ? p.author_alias : `@${p.author_username}`,
    is_anonymous: Boolean(p.is_anonymous),
    author_streak: p.author_streak,
    pillar: p.pillar,
    title: p.title,
    content: p.content,
    photo_url: p.photo_url,
    likes_count: p.likes_count,
    liked_by_me: Boolean(p.liked_by_me),
    created_at: p.created_at,
    comments: commentsMap[p.id] || [],
  }));

  const members = db
    .prepare(
      `SELECT u.id, u.username, u.community_alias, u.streak_days, u.health_bar, u.focus_pillar,
        EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = u.id) as i_follow,
        EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = u.id AND f.following_id = ?) as follows_me
       FROM users u
       WHERE u.id != ? AND u.role = 'member'
       ORDER BY u.streak_days DESC, u.created_at DESC`
    )
    .all(user.id, user.id, user.id) as any[];

  const nutritionists = db
    .prepare(
      `SELECT id, username, community_alias, specialization, consultation_fee
       FROM users
       WHERE role = 'ahli_gizi'
       ORDER BY created_at DESC`
    )
    .all();

  const consultations = db
    .prepare(
      `SELECT c.*,
        n.username as nutritionist_username,
        n.specialization as nutritionist_specialization,
        cl.username as client_username
       FROM consultations c
       JOIN users n ON c.nutritionist_id = n.id
       JOIN users cl ON c.client_id = cl.id
       WHERE c.client_id = ? OR c.nutritionist_id = ?
       ORDER BY c.created_at DESC`
    )
    .all(user.id, user.id);

  res.json({
    posts: enrichedPosts,
    members: members.map((m) => ({
      ...m,
      i_follow: Boolean(m.i_follow),
      follows_me: Boolean(m.follows_me),
      is_mutual: Boolean(m.i_follow && m.follows_me),
    })),
    nutritionists,
    consultations,
  });
});

app.post('/api/community/posts', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const pillar = ['diet', 'exercise', 'sleep', 'water'].includes(req.body.pillar)
    ? req.body.pillar
    : 'diet';
  const title = String(req.body.title || '').trim();
  const content = String(req.body.content || '').trim();
  const isAnonymous = req.body.is_anonymous !== false ? 1 : 0;
  const photoUrl = req.body.photo_url ? String(req.body.photo_url) : null;

  if (!title || !content) {
    res.status(400).json({ error: 'Judul dan isi cerita komunitas harus diisi.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO community_posts (user_id, author_alias, is_anonymous, pillar, title, content, photo_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(user.id, user.community_alias, isAnonymous, pillar, title, content, photoUrl);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.post('/api/community/posts/:id/like', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const postId = Number(req.params.id);

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT 1 FROM community_likes WHERE post_id = ? AND user_id = ?')
      .get(postId, user.id);
    if (existing) {
      db.prepare('DELETE FROM community_likes WHERE post_id = ? AND user_id = ?').run(
        postId,
        user.id
      );
      db.prepare('UPDATE community_posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').run(
        postId
      );
      return false;
    } else {
      db.prepare('INSERT INTO community_likes (post_id, user_id) VALUES (?, ?)').run(
        postId,
        user.id
      );
      db.prepare('UPDATE community_posts SET likes_count = likes_count + 1 WHERE id = ?').run(
        postId
      );
      return true;
    }
  });

  const liked = tx();
  res.json({ liked });
});

app.post('/api/community/posts/:id/comments', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const postId = Number(req.params.id);
  const content = String(req.body.content || '').trim();
  if (!content) {
    res.status(400).json({ error: 'Komentar tidak boleh kosong.' });
    return;
  }
  const alias = req.body.is_anonymous !== false ? user.community_alias : `@${user.username}`;
  db.prepare(
    `INSERT INTO community_comments (post_id, user_id, author_alias, content)
     VALUES (?, ?, ?, ?)`
  ).run(postId, user.id, alias, content);
  res.status(201).json({ ok: true });
});

app.post('/api/community/follow', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const targetUserId = Number(req.body.target_user_id);
  if (!targetUserId || targetUserId === user.id) {
    res.status(400).json({ error: 'Pengguna tujuan tidak valid.' });
    return;
  }

  const existing = db
    .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
    .get(user.id, targetUserId);

  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(
      user.id,
      targetUserId
    );
    res.json({ following: false });
  } else {
    db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(
      user.id,
      targetUserId
    );
    db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'reminder', 'Pengikut Baru', ?)`
    ).run(
      targetUserId,
      `${user.community_alias} mulai mengikuti progres sehat Anda. Ikuti balik untuk menjadi mutual!`
    );
    res.json({ following: true });
  }
});

app.post('/api/community/remind', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const targetUserId = Number(req.body.target_user_id);
  const customMsg =
    String(req.body.message || '').trim() ||
    'Jangan lupa catat laporan 4 pilar sehatmu hari ini agar streak tetap terjaga!';

  const mutualCheck = db
    .prepare(
      `SELECT 1 FROM follows f1
       JOIN follows f2 ON f1.follower_id = f2.following_id AND f1.following_id = f2.follower_id
       WHERE f1.follower_id = ? AND f1.following_id = ?`
    )
    .get(user.id, targetUserId);

  if (!mutualCheck) {
    res.status(400).json({ error: 'Pengingat hanya dapat dikirim ke teman saling mengikuti (mutual).' });
    return;
  }

  db.prepare(
    `INSERT INTO notifications (user_id, notif_type, title, message)
     VALUES (?, 'reminder', ?, ?)`
  ).run(targetUserId, `Pengingat dari ${user.community_alias}`, customMsg);

  res.json({ ok: true });
});

// ---------- PAID NUTRITIONIST CONSULTATIONS ----------

app.post('/api/consultations', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const nutritionistId = Number(req.body.nutritionist_id);
  const topic = String(req.body.topic || '').trim();

  if (!nutritionistId || !topic) {
    res.status(400).json({ error: 'Pilih ahli gizi dan tuliskan topik konsultasi.' });
    return;
  }

  const nutritionist = db
    .prepare("SELECT * FROM users WHERE id = ? AND role = 'ahli_gizi'")
    .get(nutritionistId) as any;

  if (!nutritionist) {
    res.status(404).json({ error: 'Ahli gizi tidak ditemukan.' });
    return;
  }

  const fee = nutritionist.consultation_fee || 75000;

  const bookTx = db.transaction(() => {
    const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as any;
    const nextDeposit = Math.max(0, freshUser.commitment_deposit - fee);

    db.prepare('UPDATE users SET commitment_deposit = ? WHERE id = ?').run(nextDeposit, user.id);

    const info = db
      .prepare(
        `INSERT INTO consultations (client_id, nutritionist_id, topic, fee_paid, status)
         VALUES (?, ?, ?, ?, 'active')`
      )
      .run(user.id, nutritionist.id, topic, fee);

    const consultationId = Number(info.lastInsertRowid);

    db.prepare(
      `INSERT INTO commitment_transactions (
        user_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
      ) VALUES (?, 'consultation', ?, ?, 0, ?, ?)`
    ).run(
      user.id,
      fee,
      `Pembayaran sesi konsultasi ahli gizi (@${nutritionist.username}): ${topic}`,
      freshUser.streak_days,
      freshUser.streak_days
    );

    db.prepare(
      `INSERT INTO consultation_messages (consultation_id, sender_id, sender_label, content)
       VALUES (?, ?, ?, ?)`
    ).run(consultationId, user.id, `@${user.username}`, `Topik konsultasi: ${topic}`);

    db.prepare(
      `INSERT INTO notifications (user_id, notif_type, title, message)
       VALUES (?, 'consultation', 'Sesi Konsultasi Baru', ?)`
    ).run(
      nutritionist.id,
      `Klien @${user.username} memesan konsultasi berbayar (Rp ${fee.toLocaleString('id-ID')}): "${topic}".`
    );

    return consultationId;
  });

  const consultationId = bookTx();
  const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  res.status(201).json({ consultationId, user: sanitizeUser(updatedUser) });
});

app.get('/api/consultations/:id/messages', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const consultationId = Number(req.params.id);
  const c = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultationId) as any;
  if (!c || (c.client_id !== user.id && c.nutritionist_id !== user.id)) {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const messages = db
    .prepare('SELECT * FROM consultation_messages WHERE consultation_id = ? ORDER BY created_at ASC')
    .all(consultationId);
  res.json({ messages });
});

app.post('/api/consultations/:id/messages', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  const consultationId = Number(req.params.id);
  const content = String(req.body.content || '').trim();
  if (!content) {
    res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
    return;
  }
  const c = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultationId) as any;
  if (!c || (c.client_id !== user.id && c.nutritionist_id !== user.id)) {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }

  db.prepare(
    `INSERT INTO consultation_messages (consultation_id, sender_id, sender_label, content)
     VALUES (?, ?, ?, ?)`
  ).run(consultationId, user.id, `@${user.username}`, content);

  const recipientId = user.id === c.client_id ? c.nutritionist_id : c.client_id;
  db.prepare(
    `INSERT INTO notifications (user_id, notif_type, title, message)
     VALUES (?, 'consultation', ?, ?)`
  ).run(recipientId, `Pesan Konsultasi dari @${user.username}`, content);

  res.status(201).json({ ok: true });
});

// ---------- OFFICER VERIFICATION & NUTRITIONIST PORTAL ----------

app.get('/api/officer/overview', requireAuth, (req, res) => {
  const user = (req as any).currentUser;
  if (user.role !== 'petugas' && user.role !== 'ahli_gizi') {
    res.status(403).json({ error: 'Hanya Petugas Verifikasi atau Ahli Gizi yang dapat mengakses portal ini.' });
    return;
  }

  const queue = db
    .prepare(
      `SELECT r.*, u.username, u.health_bar, u.streak_days, u.penalty_rate
       FROM daily_reports r
       JOIN users u ON r.user_id = u.id
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT 50`
    )
    .all();

  const consultations = db
    .prepare(
      `SELECT c.*, cl.username as client_username, cl.health_bar, cl.streak_days, cl.focus_pillar
       FROM consultations c
       JOIN users cl ON c.client_id = cl.id
       WHERE c.nutritionist_id = ? OR ? = 'petugas'
       ORDER BY c.created_at DESC`
    )
    .all(user.id, user.role);

  const memberCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'member'").get() as { cnt: number }
  ).cnt;

  const membersForSchedule = db
    .prepare(
      `SELECT u.id, u.username, u.focus_pillar, u.onboarding_completed,
        COALESCE(s.initialized_by_officer, 0) as initialized_by_officer,
        COALESCE(s.customized_by_user, 0) as customized_by_user
       FROM users u
       LEFT JOIN user_schedules s ON u.id = s.user_id
       WHERE u.role = 'member'
       ORDER BY u.created_at DESC`
    )
    .all()
    .map((m: any) => ({
      ...m,
      onboarding_completed: Boolean(m.onboarding_completed),
      initialized_by_officer: Boolean(m.initialized_by_officer),
      customized_by_user: Boolean(m.customized_by_user),
    }));

  res.json({
    queue,
    consultations,
    membersForSchedule,
    stats: {
      pendingCount: queue.filter((q: any) => q.status === 'pending').length,
      verifiedCount: queue.filter((q: any) => q.status === 'verified').length,
      rejectedCount: queue.filter((q: any) => q.status === 'rejected').length,
      memberCount,
    },
  });
});

app.post('/api/officer/verify', requireAuth, (req, res) => {
  const officer = (req as any).currentUser;
  if (officer.role !== 'petugas') {
    res.status(403).json({ error: 'Hanya Petugas Verifikasi yang dapat memvalidasi laporan.' });
    return;
  }

  const reportId = Number(req.body.report_id);
  const decision = req.body.decision === 'approve' ? 'verified' : 'rejected';
  const note = String(req.body.note || '').trim();

  const verifyTx = db.transaction(() => {
    const report = db.prepare('SELECT * FROM daily_reports WHERE id = ?').get(reportId) as any;
    if (!report) throw new Error('Laporan tidak ditemukan.');
    if (report.status !== 'pending') throw new Error('Laporan sudah diverifikasi sebelumnya.');

    const member = db.prepare('SELECT * FROM users WHERE id = ?').get(report.user_id) as any;
    if (!member) throw new Error('Pengguna tidak ditemukan.');

    db.prepare(
      `UPDATE daily_reports
       SET status = ?, verified_by = ?, verified_note = ?, verified_at = datetime('now')
       WHERE id = ?`
    ).run(decision, officer.id, note || null, reportId);

    if (decision === 'verified') {
      const nextHealth = Math.min(100, member.health_bar + 5);
      const nextStreak = member.streak_days + 1;
      const rewardAmount = member.penalty_rate === 0 ? 0 : 15000;
      const nextSavings = member.healthy_savings + rewardAmount;

      db.prepare(
        `UPDATE users SET health_bar = ?, streak_days = ?, healthy_savings = ? WHERE id = ?`
      ).run(nextHealth, nextStreak, nextSavings, member.id);

      db.prepare(
        `INSERT INTO commitment_transactions (
          user_id, report_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
        ) VALUES (?, ?, 'reward', ?, ?, 5, ?, ?)`
      ).run(
        member.id,
        reportId,
        rewardAmount,
        `Verifikasi valid laporan "${report.title}" oleh @${officer.username}`,
        member.streak_days,
        nextStreak
      );

      db.prepare(
        `INSERT INTO notifications (user_id, notif_type, title, message)
         VALUES (?, 'verification', 'Laporan Terverifikasi Valid', ?)`
      ).run(
        member.id,
        `Laporan "${report.title}" telah diverifikasi oleh petugas. Streak naik menjadi ${nextStreak} hari & Health Bar ${nextHealth}%.`
      );
    } else {
      const fine = member.penalty_rate;
      const nextPenalty = member.penalty_balance + fine;
      const nextDeposit = Math.max(0, member.commitment_deposit - fine);
      const nextHealth = Math.max(0, member.health_bar - 15);

      db.prepare(
        `UPDATE users
         SET penalty_balance = ?, commitment_deposit = ?, health_bar = ?, streak_days = 0
         WHERE id = ?`
      ).run(nextPenalty, nextDeposit, nextHealth, member.id);

      db.prepare(
        `INSERT INTO commitment_transactions (
          user_id, report_id, tx_type, amount, description, health_bar_delta, streak_before, streak_after
        ) VALUES (?, ?, 'penalty', ?, ?, -15, ?, 0)`
      ).run(
        member.id,
        reportId,
        fine,
        `Laporan ditolak petugas (${note || 'Bukti tidak valid'}): Denda Rp ${fine.toLocaleString('id-ID')}`,
        member.streak_days
      );

      db.prepare(
        `INSERT INTO notifications (user_id, notif_type, title, message)
         VALUES (?, 'penalty', 'Laporan Ditolak — Denda Komitmen', ?)`
      ).run(
        member.id,
        `Laporan "${report.title}" ditolak (${note || 'tidak memenuhi kriteria'}). Denda Rp ${fine.toLocaleString('id-ID')} diterapkan, Streak direset ke 0.`
      );
    }
  });

  try {
    verifyTx();
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal memproses verifikasi.' });
  }
});

// ---------- VITE / STATIC SERVING ----------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Harvesting.Health server running on http://localhost:${PORT}`);
  });
}

startServer();
