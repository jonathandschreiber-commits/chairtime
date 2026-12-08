"""Curated DayTello guidance and owner-initiated support escalation."""

import logging
import os
import re
from uuid import UUID

import httpx
import redis
from fastapi import HTTPException
from pydantic import BaseModel, Field, field_validator

logger = logging.getLogger(__name__)

GUIDES = (
    (r"\bpackages?\b|\bprepaid sessions?\b|\bsessions? (?:left|remaining)\b",
     "Yes. In Shop Admin, open Staff & Services → Service Packages to create a package with a service, session count, price, and expiration date. "
     "Use Retail to send the customer a package payment link. The package becomes active after payment is confirmed. "
     "DayTello tracks the balance as sessions are used. Open Customers to see how many sessions the customer has left, or check eligible sessions on their appointment.",
     "Check whether payment was confirmed, the package has expired, and the appointment uses the service covered by the package."),
    (r"\b(delete|remove)\b.*\b(staff|employee|service)\b|\b(staff|employee|service)\b.*\b(delete|remove)\b",
     "In Shop Admin, open Shop Setup → Staff & Services. Find the staff member or service and choose Delete. "
     "Upcoming or in-progress appointments can block deletion. Review the warning on the card and resolve those appointments before retrying.",
     "If no active appointment remains, compare the appointment status, shop time zone, and assigned staff or service against the deletion check. If the API returns a conflict and the page shows no error, render the conflict beside the Delete button."),
    (r"\b(add|create)\b.*\b(staff|employee|service(?!\s+packages?\b))\b",
     "In Shop Admin, open Shop Setup → Staff & Services. Use Add Staff Member or add a service to the shop’s service list. "
     "To make a service bookable, assign it to the appropriate staff member in Shop Setup.",
     "Check whether the signed-in user is the shop owner and whether the service is assigned to the intended staff member."),
    (r"\b(booking (link|page)|qr code)\b",
     "Open Your Shop Info from Shop Admin to find your public booking link and QR code. Open the public link to check what customers see.",
     "Check whether the public link points to the right shop and whether the affected service and staff are available."),
    (r"\b(hours|availability|blocked time|closures)\b",
     "Open Shop Setup to manage shop hours, staff availability, and closures. Check both shop and staff hours for the date in question.",
     "Compare shop hours, staff hours, closures, and existing appointments for the affected date in the shop’s time zone."),
    (r"\b(invoice|invoices|subscription|billing portal)\b",
     "Open Account Options from Shop Admin to review your subscription, billing settings, and invoices.",
     "Check the owner’s account and the billing provider’s status. Avoid asking the owner to send payment card details."),
)


class ShopQuestion(BaseModel):
    shop_slug: str = Field(min_length=1, max_length=100)
    question: str = Field(min_length=8, max_length=2000)

    @field_validator("question", mode="before")
    @classmethod
    def strip_question(cls, value):
        return value.strip() if isinstance(value, str) else value


class SupportRequest(ShopQuestion):
    request_id: UUID
    follow_up: str = Field(default="", max_length=2000)


def find_guide(question):
    matches = [(answer, suggestion) for pattern, answer, suggestion in GUIDES
               if re.search(pattern, question, re.IGNORECASE)]
    return matches[0] if len(matches) == 1 else ("", "")


def send_support_request(shop, owner, request):
    api_key = os.getenv("RESEND_API_KEY")
    redis_url = os.getenv("REDIS_URL")
    if not api_key or not redis_url:
        raise HTTPException(503, "Email support directly at support@daytello.com.")

    # Count attempts per owner in a rolling one-hour window started by the first request.
    try:
        with redis.from_url(redis_url, socket_connect_timeout=3, socket_timeout=3) as client:
            count = client.eval(
                "local n=redis.call('INCR',KEYS[1]); "
                "if n==1 then redis.call('EXPIRE',KEYS[1],3600) end; return n",
                1, f"shop-questions:support:{owner.id}",
            )
    except redis.RedisError:
        logger.warning("Ask DayTello support rate limiter is unavailable")
        raise HTTPException(503, "Email support directly at support@daytello.com.") from None
    if count > 8:
        raise HTTPException(429, "Too many support requests. Email support@daytello.com if you need help now.")

    answer, suggestion = find_guide(request.question)
    reason = ("The owner requested help after guidance was available."
              if answer else "No single verified help topic matched the question.")
    body = (
        f"Shop: {shop.name} ({shop.slug})\nOwner: {owner.name} <{owner.email}>\n\n"
        f"Question\n{request.question}\n\n"
        f"Additional details\n{request.follow_up.strip() or 'None provided.'}\n\n"
        f"Reason for escalation\n{reason}\n\n"
        f"Available guidance\n{answer or 'No verified answer available.'}\n\n"
        f"Suggested next check\n{suggestion or 'Ask for the page, expected result, and exact error or steps to reproduce.'}"
    )
    try:
        response = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {api_key}",
                     "Idempotency-Key": f"daytello-support/{owner.id}/{request.request_id}"},
            json={"from": "DayTello <welcome@updates.daytello.com>",
                  "to": ["support@daytello.com"], "reply_to": owner.email,
                  "subject": "DayTello shop support request", "text": body},
            timeout=8,
        )
        if response.is_success:
            return
        logger.warning("Ask DayTello support email returned HTTP %s", response.status_code)
    except httpx.RequestError:
        logger.warning("Ask DayTello support email provider is unavailable")
    raise HTTPException(503, "The support request could not be sent. Try again or email support@daytello.com.")
