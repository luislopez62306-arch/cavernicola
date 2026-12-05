CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone VARCHAR(30) UNIQUE NOT NULL,
  name VARCHAR(150),
  zernio_contact_id VARCHAR(120),
  crm_tags TEXT[] DEFAULT ARRAY['Nueva consulta'],
  review_requested BOOLEAN DEFAULT FALSE,
  review_left BOOLEAN DEFAULT FALSE,
  has_open_complaint BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  zernio_conversation_id VARCHAR(120) UNIQUE NOT NULL,
  channel VARCHAR(30) DEFAULT 'whatsapp',
  bot_paused BOOLEAN DEFAULT FALSE,
  paused_reason VARCHAR(100),
  paused_at TIMESTAMPTZ,
  crm_stage VARCHAR(60) DEFAULT 'Nueva consulta',
  interested_service VARCHAR(120),
  last_client_msg_at TIMESTAMPTZ,
  last_bot_msg_at TIMESTAMPTZ,
  debounce_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_conv_debounce ON conversations(debounce_until) WHERE debounce_until IS NOT NULL;

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  zernio_message_id VARCHAR(150) UNIQUE,
  sender_type VARCHAR(20) NOT NULL CHECK (sender_type IN ('client', 'bot', 'human')),
  content TEXT,
  media_url TEXT,
  media_type VARCHAR(30),
  processed_by_bot BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_msg_unprocessed ON messages(conversation_id, created_at)
  WHERE sender_type = 'client' AND processed_by_bot = FALSE;

CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  service_name VARCHAR(150) NOT NULL,
  preferred_slot_text VARCHAR(150),
  scheduled_at TIMESTAMPTZ,
  status VARCHAR(40) NOT NULL DEFAULT 'pending_agenda_check' CHECK (
    status IN (
      'pending_agenda_check', 'hold_pending_deposit', 'receipt_sent',
      'confirmed', 'reschedule_requested', 'completed', 'cancelled', 'expired'
    )
  ),
  deposit_amount NUMERIC(10,2) DEFAULT 200.00,
  hold_expires_at TIMESTAMPTZ,
  deposit_receipt_url TEXT,
  deposit_verified_by VARCHAR(100),
  deposit_verified_at TIMESTAMPTZ,
  attendance_confirmed BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE scheduled_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  job_type VARCHAR(50) NOT NULL CHECK (
    job_type IN (
      'deposit_expiring_reminder', 'deposit_expire_release',
      'appt_reminder_24h', 'followup_price_24h', 'followup_price_4d',
      'post_service_check', 'laser_next_session'
    )
  ),
  run_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'cancelled', 'failed')),
  template_name VARCHAR(100),
  payload JSONB DEFAULT '{}'::jsonb,
  attempts INT DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_jobs_due ON scheduled_jobs(run_at, status) WHERE status = 'pending';

-- Añadido: registro de migraciones aplicadas.
CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT NOW());
