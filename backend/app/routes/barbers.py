from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.appointment_removal import require_no_upcoming_appointments
from app.booking_lock import lock_booking_provider
from app.database import get_db
from app.models import (
    Appointment,
    Barber,
    Service,
    User,
)
from app.routes.auth import get_current_user
from app.schemas import BarberCreate, BarberUpdate


router = APIRouter()


def require_owner(
    current_user: User,
):
    role = str(
        current_user.role or ""
    ).strip().lower()

    if role != "owner":
        raise HTTPException(
            status_code=403,
            detail=(
                "Only the shop owner may manage "
                "staff members."
            ),
        )

    shop_slug = str(
        current_user.shop_slug or ""
    ).strip().lower()

    if not shop_slug:
        raise HTTPException(
            status_code=403,
            detail=(
                "Your account is not associated "
                "with a shop."
            ),
        )

    return shop_slug


def clean_shop_slug(
    value: str,
) -> str:
    shop_slug = str(
        value or ""
    ).strip().lower()

    if not shop_slug:
        raise HTTPException(
            status_code=400,
            detail="Shop is required.",
        )

    return shop_slug


@router.post("/barbers")
def create_barber(
    payload: BarberCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        get_current_user
    ),
):
    shop_slug = require_owner(
        current_user
    )

    payload_shop_slug = str(
        payload.shop_slug or ""
    ).strip().lower()

    if (
        payload_shop_slug
        and payload_shop_slug != shop_slug
    ):
        raise HTTPException(
            status_code=403,
            detail=(
                "You may only add staff members "
                "to your own shop."
            ),
        )

    barber_data = payload.model_dump()
    barber_data["shop_slug"] = shop_slug

    barber = Barber(
        **barber_data
    )

    db.add(barber)
    db.commit()
    db.refresh(barber)

    return barber


@router.get("/barbers")
def list_barbers(
    shop_slug: str,
    db: Session = Depends(get_db),
):
    """
    Return staff members for one specific
    business.

    A shop slug is required so an unscoped
    request can never return staff belonging
    to every ChairTime business.
    """

    requested_shop_slug = (
        clean_shop_slug(
            shop_slug
        )
    )

    return (
        db.query(Barber)
        .filter(
            Barber.shop_slug
            == requested_shop_slug,
            Barber.is_active.is_(True),
        )
        .all()
    )


@router.delete("/barbers/{barber_id}")
def delete_barber(
    barber_id: str,
    shop_slug: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        get_current_user
    ),
):
    authenticated_shop_slug = require_owner(
        current_user
    )

    requested_shop_slug = str(
        shop_slug or ""
    ).strip().lower()

    if (
        requested_shop_slug
        and requested_shop_slug
        != authenticated_shop_slug
    ):
        raise HTTPException(
            status_code=403,
            detail=(
                "You may only delete staff members "
                "from your own shop."
            ),
        )

    barber = lock_booking_provider(db, authenticated_shop_slug, barber_id)
    require_no_upcoming_appointments(
        db, authenticated_shop_slug, barber.name, Appointment.barber_id == barber.id
    )
    barber.is_active = False
    db.query(Service).filter(
        Service.shop_slug == authenticated_shop_slug,
        Service.barber_id == barber.id,
        Service.is_active.is_(True),
    ).update({Service.is_active: False}, synchronize_session=False)
    db.query(User).filter(
        User.shop_slug == authenticated_shop_slug,
        User.barber_id == barber.id,
        User.role != "owner",
    ).update({User.is_active: False}, synchronize_session=False)
    db.commit()

    return {
        "message": (
            f"{barber.name} deleted"
        ),
    }


@router.patch("/barbers/{barber_id}")
def update_barber(
    barber_id: str,
    payload: BarberUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        get_current_user
    ),
):
    authenticated_shop_slug = require_owner(
        current_user
    )

    barber = (
        db.query(Barber)
        .filter(
            Barber.id == barber_id,
            Barber.shop_slug
            == authenticated_shop_slug,
            Barber.is_active.is_(True),
        )
        .first()
    )

    if not barber:
        raise HTTPException(
            status_code=404,
            detail="Staff member not found",
        )

    updates = payload.model_dump(
        exclude_unset=True
    )

    requested_shop_slug = str(
        updates.get("shop_slug") or ""
    ).strip().lower()

    if (
        requested_shop_slug
        and requested_shop_slug
        != authenticated_shop_slug
    ):
        raise HTTPException(
            status_code=403,
            detail=(
                "You may only update staff members "
                "in your own shop."
            ),
        )

    #
    # The authenticated account, not the browser,
    # determines which shop owns this staff member.
    #
    updates["shop_slug"] = (
        authenticated_shop_slug
    )

    for key, value in updates.items():
        setattr(
            barber,
            key,
            value,
        )

    db.commit()
    db.refresh(barber)

    return barber
