BEGIN;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_users_email UNIQUE (email),
  CONSTRAINT chk_users_role CHECK (role IN ('PARTICIPANT', 'ORGANIZER', 'VOLUNTEER', 'ADMIN'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON public.users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);

CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id UUID NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category VARCHAR(80) NOT NULL,
  venue VARCHAR(255) NOT NULL,
  location VARCHAR(255) NOT NULL DEFAULT '',
  poster_url TEXT,
  poster_storage_key TEXT,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  capacity INTEGER NOT NULL,
  registration_deadline TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_events_organizer FOREIGN KEY (organizer_id) REFERENCES public.users (id) ON DELETE RESTRICT,
  CONSTRAINT chk_events_capacity CHECK (capacity > 0),
  CONSTRAINT chk_events_time_range CHECK (end_time > start_time),
  CONSTRAINT chk_events_deadline CHECK (registration_deadline IS NULL OR registration_deadline <= start_time),
  CONSTRAINT chk_events_status CHECK (status IN ('DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED'))
);

CREATE INDEX IF NOT EXISTS idx_events_organizer_id ON public.events (organizer_id);
CREATE INDEX IF NOT EXISTS idx_events_status_start_time ON public.events (status, start_time);
CREATE INDEX IF NOT EXISTS idx_events_category ON public.events (category);

CREATE TABLE IF NOT EXISTS public.registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL,
  participant_id UUID NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_registrations_event FOREIGN KEY (event_id) REFERENCES public.events (id) ON DELETE CASCADE,
  CONSTRAINT fk_registrations_participant FOREIGN KEY (participant_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT uq_registrations_event_participant UNIQUE (event_id, participant_id),
  CONSTRAINT chk_registrations_status CHECK (status IN ('CONFIRMED', 'CANCELLED', 'WAITLISTED'))
);

CREATE INDEX IF NOT EXISTS idx_registrations_event_id ON public.registrations (event_id);
CREATE INDEX IF NOT EXISTS idx_registrations_participant_id ON public.registrations (participant_id);
CREATE INDEX IF NOT EXISTS idx_registrations_status ON public.registrations (status);
CREATE INDEX IF NOT EXISTS idx_registrations_event_status_time ON public.registrations (event_id, status, registered_at ASC);

CREATE TABLE IF NOT EXISTS public.passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL,
  pass_code VARCHAR(128) NOT NULL,
  qr_token TEXT NOT NULL,
  token_ciphertext TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  CONSTRAINT fk_passes_registration FOREIGN KEY (registration_id) REFERENCES public.registrations (id) ON DELETE CASCADE,
  CONSTRAINT uq_passes_registration UNIQUE (registration_id),
  CONSTRAINT uq_passes_code UNIQUE (pass_code),
  CONSTRAINT uq_passes_qr_token UNIQUE (qr_token),
  CONSTRAINT chk_passes_status CHECK (status IN ('ACTIVE', 'USED', 'REVOKED')),
  CONSTRAINT chk_passes_revoked_at CHECK (
    (status = 'REVOKED' AND revoked_at IS NOT NULL)
    OR (status <> 'REVOKED' AND revoked_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_passes_status ON public.passes (status);

CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL,
  pass_id UUID NOT NULL,
  registration_id UUID NOT NULL,
  verified_by UUID NOT NULL,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_in_method VARCHAR(20) NOT NULL DEFAULT 'QR_SCAN',
  CONSTRAINT fk_attendance_event FOREIGN KEY (event_id) REFERENCES public.events (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_pass FOREIGN KEY (pass_id) REFERENCES public.passes (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_registration FOREIGN KEY (registration_id) REFERENCES public.registrations (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_verified_by FOREIGN KEY (verified_by) REFERENCES public.users (id) ON DELETE RESTRICT,
  CONSTRAINT uq_attendance_pass UNIQUE (pass_id),
  CONSTRAINT uq_attendance_registration UNIQUE (registration_id),
  CONSTRAINT chk_attendance_method CHECK (check_in_method IN ('QR_SCAN', 'MANUAL_CODE'))
);

CREATE INDEX IF NOT EXISTS idx_attendance_event_id ON public.attendance (event_id);
CREATE INDEX IF NOT EXISTS idx_attendance_verified_by ON public.attendance (verified_by);
CREATE INDEX IF NOT EXISTS idx_attendance_checked_in_at ON public.attendance (checked_in_at);

CREATE TABLE IF NOT EXISTS public.event_volunteers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL,
  volunteer_id UUID NOT NULL,
  assigned_by UUID NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_event_volunteers_event FOREIGN KEY (event_id) REFERENCES public.events (id) ON DELETE CASCADE,
  CONSTRAINT fk_event_volunteers_volunteer FOREIGN KEY (volunteer_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT fk_event_volunteers_assigned_by FOREIGN KEY (assigned_by) REFERENCES public.users (id) ON DELETE RESTRICT,
  CONSTRAINT uq_event_volunteers_event_volunteer UNIQUE (event_id, volunteer_id)
);

CREATE INDEX IF NOT EXISTS idx_event_volunteers_event_id ON public.event_volunteers (event_id);
CREATE INDEX IF NOT EXISTS idx_event_volunteers_volunteer_id ON public.event_volunteers (volunteer_id);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_audit_logs_actor FOREIGN KEY (actor_id) REFERENCES public.users (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  related_event_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_event FOREIGN KEY (related_event_id) REFERENCES public.events (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_time
  ON public.notifications (user_id, is_read, created_at DESC);

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
BEFORE UPDATE ON public.events
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_registrations_updated_at ON public.registrations;
CREATE TRIGGER trg_registrations_updated_at
BEFORE UPDATE ON public.registrations
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

COMMIT;
