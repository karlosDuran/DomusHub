-- V4__receipts_expenses.sql — Recibos, Renglones de Ticket y Gastos Familiares

CREATE TABLE receipts (
    id BIGSERIAL PRIMARY KEY,
    mode VARCHAR(24) NOT NULL CHECK (mode IN ('INVENTORY_PURCHASE', 'DIRECT_EXPENSE')),
    store_name VARCHAR(160) NOT NULL,
    category VARCHAR(48) NOT NULL DEFAULT 'Despensa',
    purchase_date DATE NOT NULL,
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    paid_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    photo_path VARCHAR(300),
    model_used VARCHAR(120),
    raw_ai_json JSONB,
    notes TEXT,
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_receipts_purchase_date ON receipts (purchase_date DESC, created_at DESC);
CREATE INDEX idx_receipts_paid_by ON receipts (paid_by_user_id);
CREATE INDEX idx_receipts_category ON receipts (category);

CREATE TABLE receipt_items (
    id BIGSERIAL PRIMARY KEY,
    receipt_id BIGINT NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
    raw_ticket_name VARCHAR(220) NOT NULL,
    normalized_name VARCHAR(200) NOT NULL,
    quantity NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    pack_multiplier NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (pack_multiplier > 0),
    unit_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
    added_to_inventory BOOLEAN NOT NULL DEFAULT FALSE,
    product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
    expiry_date DATE
);

CREATE INDEX idx_receipt_items_receipt ON receipt_items (receipt_id);
CREATE INDEX idx_receipt_items_product ON receipt_items (product_id) WHERE product_id IS NOT NULL;
