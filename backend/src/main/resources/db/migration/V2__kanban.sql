-- V2__kanban.sql — Módulo Kanban Familiar, Plantillas, Rotación, Evidencia Fotográfica, Cortes y Bitácora

CREATE TABLE task_templates (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    description TEXT,
    priority VARCHAR(16) NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
    recurrence VARCHAR(16) NOT NULL DEFAULT 'WEEKLY' CHECK (recurrence IN ('WEEKLY', 'MONTHLY', 'QUARTERLY')),
    assignment_mode VARCHAR(16) NOT NULL DEFAULT 'FIXED' CHECK (assignment_mode IN ('FIXED', 'ROTATION')),
    fixed_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    rotation_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    rotation_cursor INTEGER NOT NULL DEFAULT 0,
    require_photo BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_templates_active_rec ON task_templates (is_active, recurrence);

CREATE TABLE task_cycles (
    id BIGSERIAL PRIMARY KEY,
    recurrence_type VARCHAR(16) NOT NULL CHECK (recurrence_type IN ('WEEKLY', 'MONTHLY', 'QUARTERLY')),
    label VARCHAR(140) NOT NULL,
    started_at TIMESTAMPTZ NOT NULL,
    cutoff_at TIMESTAMPTZ NOT NULL,
    closed_at TIMESTAMPTZ,
    total_tasks INTEGER NOT NULL DEFAULT 0,
    completed_tasks INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_task_cycles_open ON task_cycles (recurrence_type, closed_at);
CREATE INDEX idx_task_cycles_started ON task_cycles (started_at DESC);

CREATE TABLE tasks (
    id BIGSERIAL PRIMARY KEY,
    template_id BIGINT REFERENCES task_templates(id) ON DELETE SET NULL,
    cycle_id BIGINT REFERENCES task_cycles(id) ON DELETE SET NULL,
    title VARCHAR(180) NOT NULL,
    description TEXT,
    priority VARCHAR(16) NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
    status VARCHAR(20) NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'IN_PROGRESS', 'DONE')),
    assigned_to BIGINT REFERENCES users(id) ON DELETE SET NULL,
    delegated_from BIGINT REFERENCES users(id) ON DELETE SET NULL,
    delegated_reason VARCHAR(280),
    require_photo BOOLEAN NOT NULL DEFAULT FALSE,
    due_date DATE,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    completed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_active_status ON tasks (is_archived, status);
CREATE INDEX idx_tasks_assigned_active ON tasks (assigned_to, is_archived);
CREATE INDEX idx_tasks_cycle ON tasks (cycle_id);

CREATE TABLE task_photos (
    id BIGSERIAL PRIMARY KEY,
    task_id BIGINT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    file_path VARCHAR(300) NOT NULL,
    uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    caption VARCHAR(240),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_photos_task ON task_photos (task_id, created_at DESC);

CREATE TABLE task_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    task_id BIGINT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(32) NOT NULL CHECK (action IN (
        'CREATED',
        'STATUS_CHANGED',
        'REASSIGNED',
        'DELEGATED',
        'PHOTO_ADDED',
        'EDITED',
        'ARCHIVED_CUTOFF'
    )),
    old_value JSONB,
    new_value JSONB,
    note VARCHAR(300),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_audit_task ON task_audit_logs (task_id, created_at DESC);
