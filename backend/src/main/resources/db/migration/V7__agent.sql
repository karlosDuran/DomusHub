-- V7__agent.sql — Agente IA Familiar (Conversaciones, Mensajes y Acciones Pendientes con Confirmación)

CREATE TABLE agent_conversations (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(180) NOT NULL DEFAULT 'Nueva consulta',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_conversations_user ON agent_conversations (user_id, updated_at DESC);

CREATE TABLE agent_messages (
    id BIGSERIAL PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL CHECK (role IN ('USER', 'ASSISTANT', 'TOOL')),
    content TEXT NOT NULL,
    model_used VARCHAR(80),
    tools_used VARCHAR(300),
    latency_ms BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_messages_conv ON agent_messages (conversation_id, created_at ASC);

CREATE TABLE agent_pending_actions (
    id BIGSERIAL PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action_type VARCHAR(32) NOT NULL CHECK (action_type IN (
        'INVENTORY_ADJUST',
        'ADD_SHOPPING_ITEM',
        'TASK_STATUS_CHANGE',
        'CREATE_CALENDAR_EVENT'
    )),
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN (
        'PENDING',
        'CONFIRMED',
        'CANCELLED',
        'BLOCKED_PHOTO'
    )),
    summary VARCHAR(300) NOT NULL,
    payload_json JSONB NOT NULL,
    result_message TEXT,
    blocked_task_id BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_agent_actions_conv ON agent_pending_actions (conversation_id, created_at ASC);
CREATE INDEX idx_agent_actions_user_status ON agent_pending_actions (user_id, status);
