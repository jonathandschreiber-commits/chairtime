"""Send checkout emails once per live shop, even when Stripe retries checkout."""
import logging
import os
import re
from datetime import datetime, timedelta, timezone
from html import escape
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from sqlalchemy import Column, DateTime, JSON, String

from app.database import Base
from app.models import Shop, User

logger = logging.getLogger(__name__)

SUBJECTS = {
    "scheduling": "Welcome to DayTello — your trial has started",
    "scheduling_ai": "Welcome to DayTello — your AI Receptionist trial has started",
}


class ShopWelcomeEmail(Base):
    __tablename__ = "shop_welcome_emails"

    shop_id = Column(String, primary_key=True)
    created_at = Column(DateTime, nullable=False)
    sent_at = Column(DateTime, nullable=True)
    payload = Column(JSON, nullable=True)


class ShopSignupNotification(Base):
    __tablename__ = "shop_signup_notifications"

    shop_id = Column(String, primary_key=True)
    created_at = Column(DateTime, nullable=False)
    sent_at = Column(DateTime, nullable=True)
    payload = Column(JSON, nullable=True)


class ShopSubscriptionNotification(Base):
    __tablename__ = "shop_subscription_notifications"

    event_id = Column(String, primary_key=True)
    created_at = Column(DateTime, nullable=False)
    sent_at = Column(DateTime, nullable=True)
    payload = Column(JSON, nullable=True)


def _utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _message(shop, owner, plan, frontend_url, *, metered_ai=False):
    try:
        shop_timezone = ZoneInfo(shop.timezone or "America/New_York")
    except ZoneInfoNotFoundError:
        shop_timezone = ZoneInfo("America/New_York")
    trial_end = shop.trial_ends_at
    if trial_end.tzinfo is None:
        trial_end = trial_end.replace(tzinfo=timezone.utc)
    billing_day = trial_end.astimezone(shop_timezone).date()
    shop_url = f"{frontend_url.rstrip('/')}/{quote(shop.slug, safe='')}"
    values = {
        "owner_first_name": ((owner.name or "").split() or ["there"])[0],
        "shop_name": shop.name,
        "first_billing_date": f"{billing_day:%B} {billing_day.day}, {billing_day.year}",
        "ai_monthly_price": "$98 per month" if metered_ai else "$198 per month",
        "ai_usage_terms": (
            " Your paid plan includes 250 AI voice minutes per billing cycle, then $0.29 per additional minute."
            if metered_ai else ""
        ),
        "admin_url": f"{shop_url}/admin",
        "booking_url": shop_url,
        "shop_phone": shop.phone or "No shop phone on file yet.",
        "setup_url": f"{shop_url}/onboarding",
        "account_options_url": f"{shop_url}/admin/account",
    }
    template = Path(__file__).with_name("email_templates") / f"welcome_{plan}.html"
    html = re.sub(r"\{\{(\w+)\}\}", lambda match: escape(values[match[1]]),
                  template.read_text(encoding="utf-8"))
    return {
        "from": "DayTello <welcome@updates.daytello.com>",
        "reply_to": "info@daytello.com",
        "to": [owner.email],
        "subject": SUBJECTS[plan],
        "html": html,
    }


def send_checkout_welcome(db, shop, *, owner_id, plan, frontend_url, metered_ai=False):
    _deliver_checkout_email(
        db, shop, owner_id, plan, ShopWelcomeEmail, "welcome",
        lambda owner: _message(shop, owner, plan, frontend_url, metered_ai=metered_ai),
    )


def send_shop_signup_notification(db, shop, *, owner_id, plan):
    plan_names = {
        "scheduling": "Business Management",
        "scheduling_ai": "AI Receptionist + Business Management",
    }
    if plan not in plan_names:
        return

    plan_name = plan_names[plan]

    def message(owner):
        trial_end = shop.trial_ends_at
        if trial_end.tzinfo is None:
            trial_end = trial_end.replace(tzinfo=timezone.utc)
        return {
            "from": "DayTello <welcome@updates.daytello.com>",
            "to": ["support@daytello.com"],
            "subject": f"New DayTello shop: {plan_name}",
            "text": (
                f"Shop: {shop.name}\n"
                f"Owner email: {owner.email}\n"
                f"Plan: {plan_name}\n"
                f"Trial ends: {trial_end.astimezone(timezone.utc):%Y-%m-%d %H:%M UTC}"
            ),
        }

    _deliver_checkout_email(
        db, shop, owner_id, plan, ShopSignupNotification, "signup-notification", message,
    )


def _deliver_checkout_email(db, shop, owner_id, plan, delivery_model, kind, build_message):
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    if not api_key or plan not in SUBJECTS or not owner_id or not shop.trial_ends_at:
        logger.warning("Checkout email skipped because checkout email configuration is incomplete")
        return

    shop_id = shop.id
    db.query(Shop).filter_by(id=shop_id).with_for_update().one()
    delivery = db.get(delivery_model, shop_id)
    if delivery is None:
        owner = db.query(User).filter_by(id=owner_id, shop_id=shop_id, role="owner").one_or_none()
        if owner is None:
            logger.warning("Checkout email skipped because checkout owner could not be verified")
            return
        delivery = delivery_model(
            shop_id=shop_id, created_at=_utc_now(),
            payload=build_message(owner),
        )
        db.add(delivery)
        db.commit()

    delivery = db.query(delivery_model).filter_by(shop_id=shop_id).with_for_update().one()
    _send_delivery(db, delivery, api_key, f"daytello-{kind}/{shop_id}")


def send_shop_subscription_notification(db, shop, event_id, changes):
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("Subscription notification email provider is not configured")

    db.query(Shop).filter_by(id=shop.id).with_for_update().one()
    delivery = db.get(ShopSubscriptionNotification, event_id)
    if delivery is None:
        delivery = ShopSubscriptionNotification(
            event_id=event_id,
            created_at=_utc_now(),
            payload={
                "from": "DayTello <welcome@updates.daytello.com>",
                "to": ["support@daytello.com"],
                "subject": f"DayTello subscription: {changes[0][0]}",
                "text": f"Shop: {shop.name} ({shop.slug})\n" + "\n".join(
                    detail for _, detail in changes
                ),
            },
        )
        db.add(delivery)
        db.commit()

    delivery = db.query(ShopSubscriptionNotification).filter_by(event_id=event_id).with_for_update().one()
    _send_delivery(db, delivery, api_key, f"daytello-subscription/{event_id}")


def _send_delivery(db, delivery, api_key, idempotency_key):
    if delivery.sent_at is not None:
        return
    # Resend deduplicates for 24 hours. An older ambiguous attempt requires review.
    if _utc_now() - delivery.created_at >= timedelta(hours=23):
        logger.error("Checkout email delivery requires reconciliation")
        return

    try:
        response = httpx.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Idempotency-Key": idempotency_key,
            },
            json=delivery.payload,
            timeout=8,
        )
    except httpx.RequestError:
        raise RuntimeError("Checkout email provider request failed") from None
    if not response.is_success:
        logger.warning("Checkout email provider returned HTTP %s", response.status_code)
        raise RuntimeError("Checkout email provider rejected the request")

    delivery.sent_at = _utc_now()
    delivery.payload = None
    db.commit()
