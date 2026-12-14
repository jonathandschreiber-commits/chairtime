import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.database import Base, engine
from app.routes.timesheets import router as timesheets_router
from app.routes.account import router as account_router
from app.routes.ai_setup import router as ai_setup_router
from app.routes.appointments import router as appointments_router
from app.routes.auth import router as auth_router
from app.routes.business import router as business_router
from app.routes.availability import router as availability_router
from app.routes.barbers import router as barbers_router
from app.routes.billing import router as billing_router
from app.routes.payments import router as payments_router
from app.routes.sales import router as sales_router
from app.routes.completion import router as completion_router
from app.routes.blocked_times import router as blocked_times_router
from app.routes.customers import router as customers_router
from app.routes.customer_verification import (
    router as customer_verification_router,
)
from app.routes.migration import router as migration_router
from app.routes.reminders import router as reminders_router
from app.routes.services import router as services_router
from app.routes.shop_availability import (
    router as shop_availability_router,
)
from app.routes.shop_blocked_times import (
    router as shop_blocked_times_router,
)
from app.routes.shops import router as shops_router
from app.routes.team import router as team_router
from app.routes.voice import router as voice_router


def add_sqlite_column_if_missing(
    conn,
    table_name,
    column_name,
    column_definition,
):
    existing_columns = conn.execute(
        text(f"PRAGMA table_info({table_name})")
    ).fetchall()

    column_names = {
        row[1]
        for row in existing_columns
    }

    if column_name not in column_names:
        conn.execute(
            text(
                f"""
                ALTER TABLE {table_name}
                ADD COLUMN {column_name} {column_definition}
                """
            )
        )


def run_startup_migrations():
    with engine.begin() as conn:
        dialect_name = engine.dialect.name

        if dialect_name == "postgresql":
            conn.execute(text(
                "ALTER TABLE shops ADD COLUMN IF NOT EXISTS "
                "appointment_start_interval INTEGER NOT NULL DEFAULT 15"
            ))
            conn.execute(text(
                "ALTER TABLE shops ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMP"
            ))

            conn.execute(text(
                "ALTER TABLE barbers ADD COLUMN IF NOT EXISTS "
                "is_active BOOLEAN NOT NULL DEFAULT TRUE"
            ))

            conn.execute(
                text(
                    """
                    ALTER TABLE blocked_times
                    ADD COLUMN IF NOT EXISTS series_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS ix_blocked_times_series_id
                    ON blocked_times (series_id)
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE services
                    ADD COLUMN IF NOT EXISTS is_active BOOLEAN
                    NOT NULL DEFAULT TRUE
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS stripe_subscription_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS subscription_status VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMP
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS ai_voice_enabled BOOLEAN
                    NOT NULL DEFAULT FALSE
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS highlevel_location_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS highlevel_phone_number VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS highlevel_agent_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS highlevel_webhook_secret VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS payment_policy VARCHAR
                    NOT NULL DEFAULT 'none'
                    """
                )
            )

            # Controls whether staff may manage appointments
            # assigned to other staff members.
            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS
                    staff_can_manage_other_staff_appointments BOOLEAN
                    NOT NULL DEFAULT FALSE
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE shops
                    ADD COLUMN IF NOT EXISTS stripe_connect_account_id VARCHAR
                    """
                )
            )

            # Employee login / staff-provider relationship.
            conn.execute(
                text(
                    """
                    ALTER TABLE users
                    ADD COLUMN IF NOT EXISTS barber_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE users
                    ADD COLUMN IF NOT EXISTS can_accept_payments BOOLEAN
                    NOT NULL DEFAULT FALSE
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS ix_users_barber_id
                    ON users (barber_id)
                    """
                )
            )

            # Stripe card-on-file information for appointments.
            conn.execute(
                text(
                    """
                    ALTER TABLE appointments
                    ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE appointments
                    ADD COLUMN IF NOT EXISTS stripe_setup_intent_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    ALTER TABLE appointments
                    ADD COLUMN IF NOT EXISTS stripe_payment_method_id VARCHAR
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_stripe_customer_id
                    ON shops (stripe_customer_id)
                    WHERE stripe_customer_id IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_stripe_subscription_id
                    ON shops (stripe_subscription_id)
                    WHERE stripe_subscription_id IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_stripe_connect_account_id
                    ON shops (stripe_connect_account_id)
                    WHERE stripe_connect_account_id IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_highlevel_agent_id
                    ON shops (highlevel_agent_id)
                    WHERE highlevel_agent_id IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_highlevel_webhook_secret
                    ON shops (highlevel_webhook_secret)
                    WHERE highlevel_webhook_secret IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS
                    ix_appointments_stripe_customer_id
                    ON appointments (stripe_customer_id)
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS
                    ix_appointments_stripe_setup_intent_id
                    ON appointments (stripe_setup_intent_id)
                    """
                )
            )

        elif dialect_name == "sqlite":
            add_sqlite_column_if_missing(
                conn, "shops", "appointment_start_interval", "INTEGER NOT NULL DEFAULT 15"
            )
            add_sqlite_column_if_missing(conn, "shops", "subscription_ends_at", "DATETIME")

            add_sqlite_column_if_missing(
                conn, "barbers", "is_active", "BOOLEAN NOT NULL DEFAULT 1"
            )
            add_sqlite_column_if_missing(
                conn,
                "blocked_times",
                "series_id",
                "VARCHAR",
            )

            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS ix_blocked_times_series_id
                    ON blocked_times (series_id)
                    """
                )
            )

            add_sqlite_column_if_missing(
                conn,
                "services",
                "is_active",
                "BOOLEAN NOT NULL DEFAULT 1",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "stripe_customer_id",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "stripe_subscription_id",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "subscription_status",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "trial_ends_at",
                "DATETIME",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "ai_voice_enabled",
                "BOOLEAN NOT NULL DEFAULT 0",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "highlevel_location_id",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "highlevel_phone_number",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "highlevel_agent_id",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "highlevel_webhook_secret",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "payment_policy",
                "VARCHAR NOT NULL DEFAULT 'none'",
            )

            # Controls whether staff may manage appointments
            # assigned to other staff members.
            add_sqlite_column_if_missing(
                conn,
                "shops",
                "staff_can_manage_other_staff_appointments",
                "BOOLEAN NOT NULL DEFAULT 0",
            )

            add_sqlite_column_if_missing(
                conn,
                "shops",
                "stripe_connect_account_id",
                "VARCHAR",
            )

            # Employee login / staff-provider relationship.
            add_sqlite_column_if_missing(
                conn,
                "users",
                "barber_id",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "users",
                "can_accept_payments",
                "BOOLEAN NOT NULL DEFAULT 0",
            )

            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS ix_users_barber_id
                    ON users (barber_id)
                    """
                )
            )

            # Stripe card-on-file information for appointments.
            add_sqlite_column_if_missing(
                conn,
                "appointments",
                "stripe_customer_id",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "appointments",
                "stripe_setup_intent_id",
                "VARCHAR",
            )

            add_sqlite_column_if_missing(
                conn,
                "appointments",
                "stripe_payment_method_id",
                "VARCHAR",
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_stripe_customer_id
                    ON shops (stripe_customer_id)
                    WHERE stripe_customer_id IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_stripe_subscription_id
                    ON shops (stripe_subscription_id)
                    WHERE stripe_subscription_id IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_stripe_connect_account_id
                    ON shops (stripe_connect_account_id)
                    WHERE stripe_connect_account_id IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_highlevel_agent_id
                    ON shops (highlevel_agent_id)
                    WHERE highlevel_agent_id IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS
                    ix_shops_highlevel_webhook_secret
                    ON shops (highlevel_webhook_secret)
                    WHERE highlevel_webhook_secret IS NOT NULL
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS
                    ix_appointments_stripe_customer_id
                    ON appointments (stripe_customer_id)
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS
                    ix_appointments_stripe_setup_intent_id
                    ON appointments (stripe_setup_intent_id)
                    """
                )
            )

from app.voice_relay_mode import production_relay_enabled


relay_enabled = production_relay_enabled()
if relay_enabled:
    from app.routes.voice_relay import router as voice_relay_router
    from app.routes.voicemail_contact_number import router as owner_voicemail_router
    from app.voice_relay_delivery import router as relay_recording_router


if os.getenv("DAYTELLO_AI_USAGE_WORKER_ENABLED") == "true":
    from threading import Event, Thread

    from app.ai_usage_feed import run_live_meter_worker

    ai_meter_stop = Event()


from app.ai_usage_alerts import AIUsageLimitAlert


Base.metadata.create_all(
    bind=engine
)


run_startup_migrations()


app = FastAPI(
    title="ChairTime API"
)


if os.getenv("DAYTELLO_AI_USAGE_WORKER_ENABLED") == "true":
    @app.on_event("startup")
    def start_ai_meter_worker():
        ai_meter_stop.clear()
        Thread(target=run_live_meter_worker, args=(ai_meter_stop,), daemon=True).start()

    @app.on_event("shutdown")
    def stop_ai_meter_worker():
        ai_meter_stop.set()


if relay_enabled:
    from threading import Thread
    from app.voice_relay_provisioning import sync_assigned_relay_names

    @app.on_event("startup")
    def sync_production_relay_names():
        Thread(target=sync_assigned_relay_names, daemon=True).start()


if relay_enabled:
    app.include_router(voice_relay_router, prefix="/api")
    app.include_router(owner_voicemail_router, prefix="/api")
    app.include_router(relay_recording_router, prefix="/api")


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(
    auth_router,
    prefix="/api/auth",
    tags=["Authentication"],
)


app.include_router(
    billing_router,
    prefix="/api/billing",
    tags=["Billing"],
)


app.include_router(
    account_router,
    prefix="/api/account",
    tags=["Account"],
)


app.include_router(
    ai_setup_router,
    prefix="/api/ai-setup",
    tags=["AI Setup"],
)


app.include_router(
    customer_verification_router,
    prefix="/api/customer-verification",
    tags=["Customer Verification"],
)


app.include_router(
    team_router,
    prefix="/api/team",
    tags=["Team"],
)


app.include_router(
    barbers_router,
    prefix="/api",
)


app.include_router(
    services_router,
    prefix="/api",
)


app.include_router(
    shops_router,
    prefix="/api",
)


app.include_router(
    availability_router,
    prefix="/api",
)


app.include_router(
    shop_availability_router,
    prefix="/api",
)


app.include_router(
    blocked_times_router,
    prefix="/api",
)


app.include_router(
    shop_blocked_times_router,
    prefix="/api",
)


app.include_router(
    appointments_router,
    prefix="/api",
)


app.include_router(
    customers_router,
    prefix="/api",
)


app.include_router(
    reminders_router,
    prefix="/api",
)


app.include_router(
    migration_router,
    prefix="/api",
)


app.include_router(
    voice_router,
    prefix="/api",
)


app.include_router(payments_router, prefix="/api/payments", tags=["Service Payments"])
app.include_router(sales_router, prefix="/api/payments", tags=["Service Payments"])
app.include_router(completion_router, prefix="/api/payments", tags=["Service Payments"])


@app.get("/")
def healthcheck():
    return {
        "status": "ChairTime backend is running"
    }

app.include_router(business_router, prefix="/api/business", tags=["Private Business Report"])

app.include_router(timesheets_router, prefix="/api/timesheets", tags=["Timesheets"])
