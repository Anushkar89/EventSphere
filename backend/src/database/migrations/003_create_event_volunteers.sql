CREATE TABLE IF NOT EXISTS event_volunteers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL,
  volunteer_id UUID NOT NULL,
  assigned_by UUID NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_event_volunteers_event FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT fk_event_volunteers_volunteer FOREIGN KEY (volunteer_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_event_volunteers_assigned_by FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT uq_event_volunteers_event_volunteer UNIQUE (event_id, volunteer_id)
);

CREATE INDEX IF NOT EXISTS idx_event_volunteers_event_id ON event_volunteers (event_id);
CREATE INDEX IF NOT EXISTS idx_event_volunteers_volunteer_id ON event_volunteers (volunteer_id);
