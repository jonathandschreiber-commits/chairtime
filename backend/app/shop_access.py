from fastapi import HTTPException


def shop_subscription_ended(shop):
    return shop is not None and shop.subscription_status in {"canceled", "incomplete_expired"}


def require_shop_booking_access(shop):
    if shop_subscription_ended(shop):
        raise HTTPException(403, "Online booking is not available for this shop.")
