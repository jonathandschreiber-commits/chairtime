from datetime import datetime, timezone

from fastapi import HTTPException


def shop_subscription_ended(shop):
    if shop is None:
        return False

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    return shop.subscription_status in {"canceled", "incomplete_expired"} or (
        shop.subscription_ends_at is not None and shop.subscription_ends_at <= now
    )


def require_shop_booking_access(shop):
    if shop_subscription_ended(shop):
        raise HTTPException(403, "Online booking is not available for this shop.")
