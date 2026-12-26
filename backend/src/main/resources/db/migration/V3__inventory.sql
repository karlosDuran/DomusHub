-- V3__inventory.sql — Inventario, Historial de Movimientos, Alias de Tickets (pg_trgm) y Lista de Compras

CREATE TABLE products (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    category VARCHAR(24) NOT NULL DEFAULT 'DESPENSA' CHECK (category IN ('DESPENSA', 'LIMPIEZA', 'HIGIENE', 'CASA', 'OTROS')),
    location VARCHAR(24) NOT NULL DEFAULT 'ALACENA' CHECK (location IN ('REFRI', 'ALACENA', 'BODEGA', 'COCINA', 'BANO', 'OTRA')),
    quantity NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    unit VARCHAR(16) NOT NULL DEFAULT 'pzas' CHECK (unit IN ('pzas', 'kg', 'g', 'L', 'ml', 'paq')),
    min_stock NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (min_stock >= 0),
    barcode VARCHAR(80) UNIQUE,
    expiry_date DATE,
    default_pack_multiplier NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (default_pack_multiplier > 0),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_products_name_trgm ON products USING gin (name gin_trgm_ops);
CREATE INDEX idx_products_location ON products (location);
CREATE INDEX idx_products_category ON products (category);
CREATE INDEX idx_products_expiry ON products (expiry_date) WHERE expiry_date IS NOT NULL;

CREATE TABLE inventory_logs (
    id BIGSERIAL PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    delta NUMERIC(10,2) NOT NULL,
    quantity_after NUMERIC(10,2) NOT NULL,
    source VARCHAR(20) NOT NULL CHECK (source IN ('RECEIPT', 'BARCODE', 'MANUAL', 'SHOPPING', 'AGENT')),
    reference_id BIGINT,
    note VARCHAR(280),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_inventory_logs_product ON inventory_logs (product_id, created_at DESC);

CREATE TABLE product_aliases (
    id BIGSERIAL PRIMARY KEY,
    normalized_ticket_text VARCHAR(200) NOT NULL,
    raw_sample VARCHAR(240),
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    store_name VARCHAR(120),
    pack_multiplier NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (pack_multiplier > 0),
    times_used INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_product_aliases_norm_trgm ON product_aliases USING gin (normalized_ticket_text gin_trgm_ops);
CREATE INDEX idx_product_aliases_norm ON product_aliases (normalized_ticket_text);
CREATE INDEX idx_product_aliases_product ON product_aliases (product_id);

CREATE TABLE shopping_list_items (
    id BIGSERIAL PRIMARY KEY,
    product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
    name VARCHAR(180) NOT NULL,
    quantity NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit VARCHAR(16) NOT NULL DEFAULT 'pzas',
    category VARCHAR(24) NOT NULL DEFAULT 'DESPENSA' CHECK (category IN ('DESPENSA', 'LIMPIEZA', 'HIGIENE', 'CASA', 'OTROS')),
    source VARCHAR(24) NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('AUTO_LOW_STOCK', 'MANUAL', 'MEAL_PLAN', 'AGENT')),
    is_checked BOOLEAN NOT NULL DEFAULT FALSE,
    added_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    checked_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    checked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shopping_checked_cat ON shopping_list_items (is_checked, category, created_at DESC);
CREATE INDEX idx_shopping_product_open ON shopping_list_items (product_id) WHERE is_checked = FALSE;
