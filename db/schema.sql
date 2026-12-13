-- ImlekKu SaaS PostgreSQL Schema
-- Fokus: Multi-tenant user, verifikasi nomor WA keluarga (anti-spam),
--        pengingat Lunar/Masehi, status harian stopped_today, & log biaya Meta API.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Pengguna SaaS
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  full_name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta', -- Asia/Jakarta (WIB), Asia/Makassar (WITA), Asia/Jayapura (WIT)
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'family')),
  wa_credits_monthly INT NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Nomor WhatsApp Penerima (termasuk anggota keluarga + status opt-in)
CREATE TABLE wa_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,                 -- Contoh: "Saya", "Pasangan", "Mama"
  phone_e164 TEXT NOT NULL,            -- Contoh: "6281234567890"
  opt_in_verified BOOLEAN NOT NULL DEFAULT false,
  opt_in_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, phone_e164)
);

-- 3. Definisi Pengingat (Lunar / Masehi + Multi-Slot 07:00, 13:00, 17:00)
CREATE TABLE reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'sembahyang', -- sembahyang | ultah | sejit | leluhur | pribadi
  calendar_type TEXT NOT NULL CHECK (calendar_type IN ('lunar', 'gregorian')),
  recurrence TEXT NOT NULL CHECK (recurrence IN ('once', 'monthly', 'yearly')),
  lunar_month SMALLINT CHECK (lunar_month BETWEEN 1 AND 12),
  lunar_day SMALLINT CHECK (lunar_day BETWEEN 1 AND 30),
  leap_month_policy TEXT NOT NULL DEFAULT 'normal_only'
    CHECK (leap_month_policy IN ('normal_only', 'leap_only', 'both')),
  gregorian_date DATE,
  lead_days SMALLINT NOT NULL DEFAULT 0 CHECK (lead_days BETWEEN 0 AND 14),
  slots TEXT[] NOT NULL DEFAULT ARRAY['07:00', '13:00', '17:00'],
  note TEXT DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Relasi many-to-many: 1 pengingat bisa dikirim ke beberapa nomor WA keluarga
CREATE TABLE reminder_recipients (
  reminder_id UUID NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES wa_recipients(id) ON DELETE CASCADE,
  PRIMARY KEY (reminder_id, recipient_id)
);

-- 4. Status Harian per Pengingat & Penerima (Kunci fitur "Stop Notif Hari Ini")
CREATE TABLE reminder_daily_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id UUID NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES wa_recipients(id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,        -- Tanggal Masehi saat reminder dieksekusi (sesuai timezone user)
  stopped_today BOOLEAN NOT NULL DEFAULT false,
  stopped_at TIMESTAMPTZ,
  sent_slots TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  UNIQUE (reminder_id, recipient_id, occurrence_date)
);

CREATE INDEX idx_daily_status_lookup
  ON reminder_daily_status (occurrence_date, stopped_today);

-- 5. Audit & Billing Log Meta WhatsApp Cloud API (plus idempotensi webhook)
CREATE TABLE wa_message_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  recipient_phone TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  billing_category TEXT NOT NULL CHECK (billing_category IN ('utility', 'authentication', 'service', 'inbound_free')),
  meta_message_id TEXT UNIQUE,
  slot_time TEXT,
  occurrence_date DATE,
  payload_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  estimated_cost_idr NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
