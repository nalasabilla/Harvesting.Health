import { db } from './db.ts';

export function buildDefaultSchedule(userId: number) {
  return {
    user_id: userId,
    header_tag: 'HARVESTING.HEALTH · JADWAL PRIBADI',
    title: 'Rutinitas Sehat 4 Pilar',
    subtitle: 'Pola Makan · Olahraga · Hidrasi · Tidur',
    motto: 'Konsisten setiap hari.',
    exercises: [
      {
        id: 'wall_angel',
        name: 'Wall Angel',
        reps: '8–10x',
        description: 'Punggung menempel dinding, gerakkan lengan naik-turun.',
        diagram: 'wall_angel',
      },
      {
        id: 'chin_tuck',
        name: 'Chin Tuck',
        reps: '10x · 3 dtk',
        description: 'Tarik dagu lurus ke belakang, pandangan ke depan.',
        diagram: 'chin_tuck',
      },
      {
        id: 'squat',
        name: 'Squat',
        reps: '8–10x · 2 set',
        description: 'Kaki selebar bahu, punggung lurus, jeda 30 detik.',
        diagram: 'squat',
      },
      {
        id: 'plank',
        name: 'Plank',
        reps: '20 dtk · 2 set',
        description: 'Siku di lantai, tubuh sejajar dari kepala ke tumit.',
        diagram: 'plank',
      },
    ],
    weekly_plan: {
      days: [
        { day: 'Senin', activity: 'Istirahat' },
        { day: 'Selasa', activity: 'Wall angel + chin tuck' },
        { day: 'Rabu', activity: 'Squat + plank' },
        { day: 'Kamis', activity: 'Push up lutut + peregangan' },
        { day: 'Jumat', activity: 'Jalan cepat 15 menit' },
        { day: 'Sabtu', activity: 'Lompat tali + peregangan' },
        { day: 'Minggu', activity: 'Jogging santai 15–20 menit' },
      ],
      warmupNote: 'Pemanasan 2 mnt · Pendinginan 3 mnt',
      generalNote: 'Sesuaikan intensitas gerakan dengan kondisi tubuh.',
    },
    stretches: [
      { id: 'neck', title: 'Leher', detail: '20 dtk per sisi' },
      { id: 'chest', title: 'Dada & Bahu', detail: 'Dorong dada 20 dtk' },
      { id: 'back', title: 'Punggung', detail: 'Cat-cow 8x pelan' },
      { id: 'hamstring', title: 'Paha Belakang', detail: 'Tahan 20 dtk' },
    ],
    meal_slots: [
      { id: 'meal_1', time: '07.30', title: 'Sarapan', detail: '' },
      { id: 'meal_2', time: '10.30', title: 'Camilan Buah', detail: '' },
      { id: 'meal_3', time: '15.30', title: 'Camilan Sore', detail: '' },
      { id: 'meal_4', time: '18.30', title: 'Makan Malam', detail: '' },
    ],
    water_slots: [
      { id: 'w_1', time: '07.00', label: 'Minum Pagi', amountMl: 300 },
      { id: 'w_2', time: '10.00', label: 'Minum Siang Awal', amountMl: 400 },
      { id: 'w_3', time: '13.00', label: 'Minum Siang', amountMl: 400 },
      { id: 'w_4', time: '16.00', label: 'Minum Sore', amountMl: 450 },
      { id: 'w_5', time: '20.00', label: 'Minum Malam', amountMl: 450 },
    ],
    sleep_slot: {
      time: '22.00',
      label: 'Tidur malam tepat waktu',
      detail: '',
    },
    late_night_title: 'Catatan Tambahan',
    late_night_text: 'Porsi ringan jika lapar malam; hindari makanan pedas atau berminyak.',
    stomach_tips_title: 'Pengingat Utama',
    stomach_tips: [
      'Makan tepat waktu sesuai jadwal',
      'Minum air putih bertahap',
      'Tidak rebahan setelah makan',
      'Tidur cukup setiap malam',
    ],
    initialized_by_officer: false,
    customized_by_user: false,
  };
}

export function getOrCreateUserSchedule(userId: number) {
  const row = db
    .prepare('SELECT * FROM user_schedules WHERE user_id = ?')
    .get(userId) as any;

  if (!row) {
    const def = buildDefaultSchedule(userId);
    db.prepare(
      `INSERT INTO user_schedules (
        user_id, header_tag, title, subtitle, motto,
        exercises_json, weekly_plan_json, stretches_json,
        meal_slots_json, water_slots_json, sleep_slot_json,
        late_night_title, late_night_text, stomach_tips_title, stomach_tips_json,
        initialized_by_officer, customized_by_user
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`
    ).run(
      userId,
      def.header_tag,
      def.title,
      def.subtitle,
      def.motto,
      JSON.stringify(def.exercises),
      JSON.stringify(def.weekly_plan),
      JSON.stringify(def.stretches),
      JSON.stringify(def.meal_slots),
      JSON.stringify(def.water_slots),
      JSON.stringify(def.sleep_slot),
      def.late_night_title,
      def.late_night_text,
      def.stomach_tips_title,
      JSON.stringify(def.stomach_tips)
    );
    return def;
  }

  return {
    user_id: row.user_id,
    header_tag: row.header_tag,
    title: row.title,
    subtitle: row.subtitle,
    motto: row.motto,
    exercises: JSON.parse(row.exercises_json),
    weekly_plan: JSON.parse(row.weekly_plan_json),
    stretches: JSON.parse(row.stretches_json),
    meal_slots: JSON.parse(row.meal_slots_json),
    water_slots: JSON.parse(row.water_slots_json),
    sleep_slot: JSON.parse(row.sleep_slot_json),
    late_night_title: row.late_night_title,
    late_night_text: row.late_night_text,
    stomach_tips_title: row.stomach_tips_title,
    stomach_tips: JSON.parse(row.stomach_tips_json),
    initialized_by_officer: Boolean(row.initialized_by_officer),
    customized_by_user: Boolean(row.customized_by_user),
    updated_at: row.updated_at,
  };
}

export function buildMergedChecklist(
  userId: number,
  dateStr: string,
  schedule: ReturnType<typeof getOrCreateUserSchedule>
) {
  const savedRows = db
    .prepare('SELECT * FROM daily_checklists WHERE user_id = ? AND check_date = ?')
    .all(userId, dateStr) as any[];

  const savedMap = new Map<string, any>();
  for (const r of savedRows) {
    savedMap.set(r.slot_key, r);
  }

  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const parsedDate = new Date(`${dateStr}T12:00:00`);
  const todayDayName =
    dayNames[Number.isNaN(parsedDate.getTime()) ? new Date().getDay() : parsedDate.getDay()];
  const todayPlan =
    schedule.weekly_plan.days.find((d: any) => d.day === todayDayName) ||
    schedule.weekly_plan.days[0];

  const templates: {
    slot_key: string;
    pillar: 'diet' | 'exercise' | 'sleep' | 'water';
    scheduled_time: string;
    label: string;
    detail: string;
  }[] = [];

  for (const meal of schedule.meal_slots) {
    templates.push({
      slot_key: `meal_${meal.id}`,
      pillar: 'diet',
      scheduled_time: meal.time,
      label: meal.title,
      detail: '',
    });
  }

  for (const water of schedule.water_slots) {
    templates.push({
      slot_key: `water_${water.id}`,
      pillar: 'water',
      scheduled_time: water.time,
      label: `${water.amountMl} ml`,
      detail: '',
    });
  }

  templates.push({
    slot_key: 'exercise_daily',
    pillar: 'exercise',
    scheduled_time: todayPlan?.day || 'Hari Ini',
    label: todayPlan ? todayPlan.activity : 'Olahraga harian',
    detail: schedule.weekly_plan.warmupNote || '',
  });

  templates.push({
    slot_key: 'exercise_stretch',
    pillar: 'exercise',
    scheduled_time: 'Peregangan',
    label: 'Peregangan Dasar',
    detail: '',
  });

  templates.push({
    slot_key: 'sleep_night',
    pillar: 'sleep',
    scheduled_time: schedule.sleep_slot.time,
    label: schedule.sleep_slot.label,
    detail: '',
  });

  return templates.map((tpl) => {
    const existing = savedMap.get(tpl.slot_key);
    return {
      slot_key: tpl.slot_key,
      pillar: tpl.pillar,
      scheduled_time: tpl.scheduled_time,
      label: tpl.label,
      detail: tpl.detail,
      is_checked: existing ? Boolean(existing.is_checked) : false,
      checked_at: existing?.checked_at || null,
      optional_photo_url: existing?.optional_photo_url || null,
      note: existing?.note || '',
    };
  });
}
