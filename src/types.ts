export type UserRole = 'member' | 'petugas' | 'ahli_gizi';
export type PillarType = 'diet' | 'exercise' | 'sleep' | 'water';
export type ReportStatus = 'pending' | 'verified' | 'rejected';
export type AnalyticsPeriod = 'harian' | 'mingguan' | 'bulanan';

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  community_alias: string;
  onboarding_completed: boolean;
  focus_pillar: PillarType;
  activity_level: 'ringan' | 'sedang' | 'aktif';
  weight_kg: number | null;
  height_cm: number | null;
  target_diet_meals: number;
  target_exercise_mins: number;
  target_sleep_hours: number;
  target_water_liters: number;
  penalty_rate: number;
  commitment_deposit: number;
  penalty_balance: number;
  healthy_savings: number;
  health_bar: number;
  streak_days: number;
  specialization: string | null;
  consultation_fee: number;
  created_at: string;
}

export interface DailyReport {
  id: number;
  user_id: number;
  username?: string;
  verifier_username?: string | null;
  report_date: string;
  pillar: PillarType;
  title: string;
  notes: string;
  metric_value: number;
  metric_unit: string;
  photo_url: string | null;
  status: ReportStatus;
  verified_by: number | null;
  verified_note: string | null;
  created_at: string;
  verified_at: string | null;
  health_bar?: number;
  streak_days?: number;
  penalty_rate?: number;
}

export interface CommitmentTransaction {
  id: number;
  user_id: number;
  report_id: number | null;
  tx_type: 'deposit' | 'penalty' | 'reward' | 'consultation';
  amount: number;
  description: string;
  health_bar_delta: number;
  streak_before: number;
  streak_after: number;
  created_at: string;
}

export interface AppNotification {
  id: number;
  user_id: number;
  notif_type: 'verification' | 'penalty' | 'reminder' | 'consultation' | 'system';
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface AnalyticsPayload {
  period: AnalyticsPeriod;
  user: UserProfile;
  summary: {
    overallConsistency: number;
    totalReports: number;
    verifiedCount: number;
    rejectedCount: number;
    avgSleepHours: number;
    avgActiveMins: number;
  };
  consistencyByPillar: {
    diet: number;
    exercise: number;
    sleep: number;
    water: number;
  };
  dailyConsistencyTrend: { label: string; score: number }[];
  sleepTrend: { label: string; hours: number; target: number }[];
  physicalTrend: { label: string; minutes: number; calories: number; steps: number }[];
  healthToWealth: {
    label: string;
    disciplinePct: number;
    penaltyAmount: number;
    savingsAmount: number;
  }[];
  reports: DailyReport[];
  transactions: CommitmentTransaction[];
}

export interface CommunityComment {
  id: number;
  post_id: number;
  user_id: number;
  author_alias: string;
  content: string;
  created_at: string;
}

export interface CommunityPost {
  id: number;
  user_id: number;
  display_name: string;
  is_anonymous: boolean;
  author_streak: number;
  pillar: PillarType;
  title: string;
  content: string;
  photo_url: string | null;
  likes_count: number;
  liked_by_me: boolean;
  created_at: string;
  comments: CommunityComment[];
}

export interface CommunityMember {
  id: number;
  username: string;
  community_alias: string;
  streak_days: number;
  health_bar: number;
  focus_pillar: PillarType;
  i_follow: boolean;
  follows_me: boolean;
  is_mutual: boolean;
}

export interface NutritionistProfile {
  id: number;
  username: string;
  community_alias: string;
  specialization: string | null;
  consultation_fee: number;
}

export interface ConsultationRecord {
  id: number;
  client_id: number;
  nutritionist_id: number;
  nutritionist_username?: string;
  nutritionist_specialization?: string | null;
  client_username?: string;
  topic: string;
  fee_paid: number;
  status: 'active' | 'completed';
  created_at: string;
  health_bar?: number;
  streak_days?: number;
  focus_pillar?: PillarType;
}

export interface ConsultationMessage {
  id: number;
  consultation_id: number;
  sender_id: number;
  sender_label: string;
  content: string;
  created_at: string;
}

export interface RoutineExercise {
  id: string;
  name: string;
  reps: string;
  description: string;
  diagram: 'wall_angel' | 'chin_tuck' | 'squat' | 'plank' | 'custom';
}

export interface WeeklyDayPlan {
  day: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu';
  activity: string;
}

export interface WeeklyPlan {
  days: WeeklyDayPlan[];
  warmupNote: string;
  generalNote: string;
}

export interface StretchItem {
  id: string;
  title: string;
  detail: string;
}

export interface MealSlot {
  id: string;
  time: string;
  title: string;
  detail: string;
}

export interface WaterSlot {
  id: string;
  time: string;
  label: string;
  amountMl: number;
}

export interface SleepSlot {
  time: string;
  label: string;
  detail: string;
}

export interface UserSchedule {
  user_id: number;
  header_tag: string;
  title: string;
  subtitle: string;
  motto: string;
  exercises: RoutineExercise[];
  weekly_plan: WeeklyPlan;
  stretches: StretchItem[];
  meal_slots: MealSlot[];
  water_slots: WaterSlot[];
  sleep_slot: SleepSlot;
  late_night_title: string;
  late_night_text: string;
  stomach_tips_title: string;
  stomach_tips: string[];
  initialized_by_officer: boolean;
  customized_by_user: boolean;
  updated_at?: string;
}

export interface DailyChecklistEntry {
  slot_key: string;
  pillar: PillarType;
  scheduled_time: string;
  label: string;
  detail?: string;
  is_checked: boolean;
  checked_at: string | null;
  optional_photo_url: string | null;
  note: string;
}

