-- Harvesting.Health Relational Database Schema (MySQL 8.0 Reference)
-- Supports Unique Username Identity, Onboarding Targets, Daily 4-Pillar Tracking,
-- Officer Verification, Atomic Commitment Penalty Ledger, Mutual Follow Community, and Nutritionist Consultations.

CREATE DATABASE IF NOT EXISTS harvesting_health CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE harvesting_health;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(32) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('member', 'petugas', 'ahli_gizi') NOT NULL DEFAULT 'member',
  community_alias VARCHAR(64) NOT NULL,
  onboarding_completed TINYINT(1) NOT NULL DEFAULT 0,
  focus_pillar ENUM('diet', 'exercise', 'sleep', 'water') DEFAULT 'diet',
  activity_level ENUM('ringan', 'sedang', 'aktif') DEFAULT 'sedang',
  weight_kg DECIMAL(5,2) NULL,
  height_cm DECIMAL(5,2) NULL,
  target_diet_meals INT NOT NULL DEFAULT 3,
  target_exercise_mins INT NOT NULL DEFAULT 30,
  target_sleep_hours DECIMAL(3,1) NOT NULL DEFAULT 8.0,
  target_water_liters DECIMAL(3,1) NOT NULL DEFAULT 2.0,
  penalty_rate INT NOT NULL DEFAULT 25000,
  commitment_deposit INT NOT NULL DEFAULT 250000,
  penalty_balance INT NOT NULL DEFAULT 0,
  healthy_savings INT NOT NULL DEFAULT 0,
  health_bar INT NOT NULL DEFAULT 100,
  streak_days INT NOT NULL DEFAULT 0,
  specialization VARCHAR(120) NULL,
  consultation_fee INT NOT NULL DEFAULT 75000,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE daily_reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  report_date DATE NOT NULL,
  pillar ENUM('diet', 'exercise', 'sleep', 'water') NOT NULL,
  title VARCHAR(140) NOT NULL,
  notes TEXT,
  metric_value DECIMAL(8,2) NOT NULL,
  metric_unit VARCHAR(24) NOT NULL,
  photo_url LONGTEXT,
  status ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
  verified_by INT NULL,
  verified_note VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  verified_at TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE commitment_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  report_id INT NULL,
  tx_type ENUM('deposit', 'penalty', 'reward', 'consultation') NOT NULL,
  amount INT NOT NULL,
  description VARCHAR(255) NOT NULL,
  health_bar_delta INT NOT NULL DEFAULT 0,
  streak_before INT NOT NULL DEFAULT 0,
  streak_after INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (report_id) REFERENCES daily_reports(id) ON DELETE SET NULL
);

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  notif_type ENUM('verification', 'penalty', 'reminder', 'consultation', 'system') NOT NULL,
  title VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE follows (
  follower_id INT NOT NULL,
  following_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (follower_id, following_id),
  FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE community_posts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  author_alias VARCHAR(64) NOT NULL,
  is_anonymous TINYINT(1) NOT NULL DEFAULT 1,
  pillar ENUM('diet', 'exercise', 'sleep', 'water') NOT NULL,
  title VARCHAR(140) NOT NULL,
  content TEXT NOT NULL,
  photo_url LONGTEXT,
  likes_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE community_comments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  post_id INT NOT NULL,
  user_id INT NOT NULL,
  author_alias VARCHAR(64) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE consultations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  nutritionist_id INT NOT NULL,
  topic VARCHAR(180) NOT NULL,
  fee_paid INT NOT NULL,
  status ENUM('active', 'completed') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (nutritionist_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE consultation_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  consultation_id INT NOT NULL,
  sender_id INT NOT NULL,
  sender_label VARCHAR(64) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE sessions (
  token VARCHAR(128) PRIMARY KEY,
  user_id INT NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE community_likes (
  post_id INT NOT NULL,
  user_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, user_id),
  FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE user_schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  header_tag VARCHAR(120) NOT NULL,
  title VARCHAR(180) NOT NULL,
  subtitle VARCHAR(255) NOT NULL,
  motto VARCHAR(255) NOT NULL,
  exercises_json LONGTEXT NOT NULL,
  weekly_plan_json LONGTEXT NOT NULL,
  stretches_json LONGTEXT NOT NULL,
  meal_slots_json LONGTEXT NOT NULL,
  water_slots_json LONGTEXT NOT NULL,
  sleep_slot_json TEXT NOT NULL,
  late_night_title VARCHAR(140) NOT NULL,
  late_night_text TEXT NOT NULL,
  stomach_tips_title VARCHAR(140) NOT NULL,
  stomach_tips_json LONGTEXT NOT NULL,
  initialized_by_officer TINYINT(1) NOT NULL DEFAULT 0,
  customized_by_user TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE daily_checklists (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  check_date DATE NOT NULL,
  slot_key VARCHAR(64) NOT NULL,
  pillar ENUM('diet', 'exercise', 'sleep', 'water') NOT NULL,
  scheduled_time VARCHAR(24) NOT NULL,
  label VARCHAR(180) NOT NULL,
  is_checked TINYINT(1) NOT NULL DEFAULT 0,
  checked_at TIMESTAMP NULL,
  optional_photo_url LONGTEXT NULL,
  note TEXT,
  UNIQUE KEY uq_user_date_slot (user_id, check_date, slot_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

