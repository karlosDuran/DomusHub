-- V6__calendar_meals.sql — Calendario Familiar (Horarios Fijos y Salidas) + Menú Semanal y Recetario

CREATE TABLE calendar_schedules (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(160) NOT NULL,
    category VARCHAR(24) NOT NULL DEFAULT 'OTHER' CHECK (category IN (
        'SCHOOL', 'WORK', 'SPORT', 'MEDICAL', 'OTHER'
    )),
    days_of_week VARCHAR(32) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    location VARCHAR(160),
    is_paused BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_time > start_time)
);

CREATE INDEX idx_calendar_schedules_user ON calendar_schedules (user_id, is_paused);

CREATE TABLE calendar_events (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    category VARCHAR(24) NOT NULL DEFAULT 'FAMILY' CHECK (category IN (
        'FAMILY', 'OUTING', 'MEDICAL', 'SCHOOL', 'BIRTHDAY', 'OTHER'
    )),
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    all_day BOOLEAN NOT NULL DEFAULT FALSE,
    location VARCHAR(180),
    all_family BOOLEAN NOT NULL DEFAULT TRUE,
    participant_ids VARCHAR(120),
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_at >= start_at)
);

CREATE INDEX idx_calendar_events_range ON calendar_events (start_at, end_at);

CREATE TABLE recipes (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    description TEXT,
    servings INTEGER NOT NULL DEFAULT 7 CHECK (servings BETWEEN 1 AND 50),
    prep_minutes INTEGER CHECK (prep_minutes IS NULL OR prep_minutes >= 0),
    instructions TEXT,
    tags VARCHAR(200),
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recipes_name ON recipes (name);

CREATE TABLE recipe_ingredients (
    id BIGSERIAL PRIMARY KEY,
    recipe_id BIGINT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
    name VARCHAR(180) NOT NULL,
    quantity NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit VARCHAR(24) NOT NULL DEFAULT 'pzas',
    notes VARCHAR(160)
);

CREATE INDEX idx_recipe_ingredients_recipe ON recipe_ingredients (recipe_id);

CREATE TABLE meal_plans (
    id BIGSERIAL PRIMARY KEY,
    plan_date DATE NOT NULL,
    meal_type VARCHAR(16) NOT NULL CHECK (meal_type IN ('BREAKFAST', 'LUNCH', 'DINNER')),
    recipe_id BIGINT REFERENCES recipes(id) ON DELETE SET NULL,
    custom_title VARCHAR(180),
    cook_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    servings INTEGER NOT NULL DEFAULT 7 CHECK (servings BETWEEN 1 AND 50),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (plan_date, meal_type)
);

CREATE INDEX idx_meal_plans_date ON meal_plans (plan_date ASC);
