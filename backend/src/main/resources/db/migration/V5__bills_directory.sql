-- V5__bills_directory.sql — Servicios Fijos, Monitor CFE kWh/DAC, Directorio de Casa y Mantenimientos

CREATE TABLE bills (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    category VARCHAR(48) NOT NULL DEFAULT 'Servicios',
    frequency VARCHAR(16) NOT NULL DEFAULT 'MONTHLY' CHECK (frequency IN ('MONTHLY', 'BIMONTHLY')),
    due_day INTEGER NOT NULL DEFAULT 15 CHECK (due_day BETWEEN 1 AND 31),
    next_due_date DATE NOT NULL,
    estimated_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (estimated_amount >= 0),
    tracks_kwh BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bills_active_due ON bills (is_active, next_due_date ASC);

CREATE TABLE bill_payments (
    id BIGSERIAL PRIMARY KEY,
    bill_id BIGINT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
    period_label VARCHAR(80) NOT NULL,
    due_date DATE NOT NULL,
    paid_date DATE NOT NULL,
    amount_paid NUMERIC(12,2) NOT NULL CHECK (amount_paid >= 0),
    kwh_consumed INTEGER CHECK (kwh_consumed >= 0),
    paid_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    proof_path VARCHAR(300),
    linked_receipt_id BIGINT REFERENCES receipts(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bill_payments_bill_date ON bill_payments (bill_id, paid_date DESC);

CREATE TABLE directory_contacts (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    service_type VARCHAR(24) NOT NULL DEFAULT 'OTHER' CHECK (service_type IN (
        'GAS', 'WATER', 'PLUMBER', 'AC_TECH', 'ELECTRICIAN', 'FUMIGATOR', 'MECHANIC', 'OTHER'
    )),
    phone VARCHAR(40),
    whatsapp VARCHAR(40),
    account_number VARCHAR(100),
    schedule_notes VARCHAR(200),
    notes TEXT,
    is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_directory_contacts_type_fav ON directory_contacts (is_favorite DESC, service_type, name);

CREATE TABLE home_assets_maintenance (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    category VARCHAR(24) NOT NULL DEFAULT 'OTHER' CHECK (category IN ('AC', 'TINACO', 'APPLIANCE', 'CAR', 'OTHER')),
    last_service_date DATE,
    interval_months INTEGER NOT NULL DEFAULT 6 CHECK (interval_months >= 1),
    next_service_date DATE NOT NULL,
    warranty_expiry DATE,
    warranty_photo_path VARCHAR(300),
    contact_id BIGINT REFERENCES directory_contacts(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_home_assets_next_service ON home_assets_maintenance (next_service_date ASC);
