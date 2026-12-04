from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func

from app.models import Appointment, Shop


def require_no_upcoming_appointments(db, shop_slug, name, appointment_filter):
    timezone = db.query(Shop.timezone).filter(Shop.slug == shop_slug).scalar()
    now = datetime.now(ZoneInfo(timezone or "America/New_York")).replace(tzinfo=None)

    count, first_start = db.query(
        func.count(Appointment.id), func.min(Appointment.start_datetime)
    ).filter(
        Appointment.shop_slug == shop_slug,
        Appointment.end_datetime > now,
        Appointment.status.notin_(("canceled", "completed", "no_show")),
        appointment_filter,
    ).one()

    if count:
        raise HTTPException(
            status_code=409,
            detail=(
                f"{name} has {count} upcoming or in-progress "
                f"{'appointment' if count == 1 else 'appointments'}. "
                f"The first starts on {first_start:%Y-%m-%d at %H:%M} (shop time). "
                "Reschedule or cancel the affected appointments before deleting."
            ),
        )
