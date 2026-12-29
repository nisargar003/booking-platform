CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    full_name     text NOT NULL,
    role          text NOT NULL CHECK (role IN ('customer', 'provider')),
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE providers (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id               uuid NOT NULL UNIQUE REFERENCES users(id),
    business_name         text NOT NULL,
    description           text,
    time_zone             text NOT NULL,              -- IANA name, e.g. 'Asia/Kolkata'
    slot_duration_minutes int  NOT NULL DEFAULT 30 CHECK (slot_duration_minutes BETWEEN 5 AND 480),
    created_at            timestamptz NOT NULL DEFAULT now()
);

-- Weekly recurring availability, in the provider's local time
CREATE TABLE availability (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),  -- 0 = Sunday
    start_time  time NOT NULL,
    end_time    time NOT NULL,
    CHECK (end_time > start_time)
);

CREATE TABLE bookings (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id  uuid NOT NULL REFERENCES providers(id),
    customer_id  uuid NOT NULL REFERENCES users(id),
    start_at     timestamptz NOT NULL,   -- always stored in UTC
    end_at       timestamptz NOT NULL,
    status       text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    created_at   timestamptz NOT NULL DEFAULT now(),
    cancelled_at timestamptz,
    CHECK (end_at > start_at)
);

-- THE double-booking guard: only one CONFIRMED booking per provider per start time.
-- A cancelled booking does not block the slot being booked again.
CREATE UNIQUE INDEX ux_bookings_provider_slot
    ON bookings (provider_id, start_at)
    WHERE status = 'confirmed';

CREATE INDEX ix_bookings_customer ON bookings (customer_id, start_at DESC);
CREATE INDEX ix_availability_provider ON availability (provider_id, day_of_week);