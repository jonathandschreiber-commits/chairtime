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

    (r"\b(?:appointment|booking)s?\b.*\b(?:reschedul\w*|cancel\w*)\b|\b(?:reschedul\w*|cancel\w*)\b.*\b(?:appointment|booking)s?\b",
     "Open Calendar or Daily Agenda, select the appointment, and use Reschedule or Cancel. Choose an available slot when rescheduling. Customers can also use the manage-booking link in their confirmation when available.",
     "Check the appointment status, permissions, and availability for the replacement time."),
    (r"\b(?:daily agenda|today.s appointments|complete (?:an? |the )?appointment|no[- ]show)\b",
     "Open Daily Agenda in Shop Admin to manage the day’s appointments. Open the appointment to see customer and payment information and use the available status controls. When completing an appointment, enter the requested completion note.",
     "Check appointment status and the selected day. If package redemption applies, check the covered service and eligible balance."),
    (r"\b(?:calendar|book (?:a |an |the )?client|(?:book|add|create|schedule) (?:a |an |the |new )*appointment|appointment conflict)\b",
     "Open Calendar in Shop Admin to review the schedule and add an appointment. Choose the staff member, service, and an available time. Use Shop Setup to check working hours and blocks if a time is unavailable.",
     "Compare the shop and staff hours, blocks, and overlapping appointments."),
    (r"\b(?:customer history|appointment history|customer notes?|customer tags?|customer (?:record|profile)|find (?:a |the )?customer|customer balances?)\b",
     "Open Customers in Shop Admin, search for the customer, and open their record to view appointment history and available balances. Use the customer or appointment controls to manage notes and tags.",
     "Confirm you have the matching customer and check the appointment or purchase history."),
    (r"\b(?:time\s*sheet\w*|payroll|hourly pay|commission|paid hours|time sheet csv)\b",
     "Open Time Sheet Report and choose the date range. Scheduled hours come from staff availability minus blocks and closures. Enter owner-approved paid time, hourly pay, and commission as applicable, then save a draft or approve the period. You can export the report as CSV.",
     "Compare the date range, availability, closures, and approved paid hours. Reopen an approved period if it needs correction."),
    (r"\b(?:staff login|login access|staff access|staff permissions?|staff account|reset (?:a |the )?staff password)\b",
     "Open Staff & Services and locate the staff member. Use Give Login Access to create their login or the card controls to reset a password, disable access, or restore it. In Shop Setup, use Staff Appointment Access to control whether staff can manage other staff members’ appointments.",
     "Check that the staff login is active, linked to the correct staff member, and has the permission needed."),
    (r"\b(?:assign|unassign)\b.*\b(?:services?|staff)\b",
     "Open Shop Setup, select the staff member, and manage the services assigned to them. Add a service in Staff & Services first if it is missing from the shop’s service list.",
     "Check the shop’s service list and the selected staff member’s assignments."),
    (r"\b(?:retail|payment links?|sell a service|publish\w*.{0,25}offer|public purchases?)\b",
     "Open Sell a Service or Package in Shop Admin. Select the offer and customer to send a payment link. To make an eligible offer available directly from your public booking page, use Publish on public booking page.",
     "Check payment setup, the selected offer, and the customer’s phone number for a texted link."),
    (r"\b(?:receipt|receipts|refund\w*|sales history|record cash|cash payments?|card sales|cash sales|cash or card)\b",
     "Open Sales to find a transaction and review its available receipt or refund controls. For an appointment, use its payment screen to see available card checkout or cash-recording actions. Card refunds are made against the original payment and may be full or partial.",
     "Check the payment method, status, and remaining refundable amount. For a package, also review the effect on remaining sessions."),
    (r"\b(?:stripe|card payments?|payment settings|payment policy|require (?:a )?card)\b",
     "Open Account Options to connect or manage Stripe and choose the shop’s payment policy. The owner can review the available card-payment settings and use the Stripe Dashboard link when it is available.",
     "Verify Stripe connection and the shop’s payment policy. Ask for the on-screen error without requesting card details."),
    (r"\b(?:ai receptionist|ai phone|call forwarding|transfer calls?|live transfer|voicemail|forward (?:my |the )?calls?)\b",
     "Open AI Receptionist from Shop Admin if your plan includes it. Use Phone Setup to find your DayTello number and forwarding instructions, then call from another phone to test. Review live transfer and voicemail notification settings where available.",
     "Confirm the receptionist number is ready, check the forwarding and transfer destinations, and reproduce with a test call."),
    (r"\b(?:ai usage|ai minutes|ai charges|ai overage|automatic pause|usage alerts?)\b",
     "Open AI Usage & Billing in Shop Admin to review AI minutes, charges, and any usage controls available for your plan. The page shows your shop’s current usage and billing information.",
     "Compare the billing period and plan. Check that the reported call is attributed to the correct shop."),
    (r"\b(?:sms reminders?|text reminders?|appointment reminders?|booking confirmations?|confirmation texts?|confirmation sms)\b",
     "DayTello can send booking confirmations and appointment reminders by text. Check the customer’s phone number and the appointment status in Shop Admin. Where included, the confirmation gives the customer a link to manage the booking.",
     "Check the customer’s phone number, appointment status, and delivery logs for the specific message."),
    (r"\b(?:forgot(?:ten)? (?:my )?password|reset (?:my |your |a )?password|password reset|can.t log in)\b",
     "From the DayTello sign-in page, choose Forgot Password and enter the email associated with your account. Follow the link in the reset email. Shop owners can manage staff login access in Staff & Services.",
     "Confirm the account email and whether the account is active. Never request the user’s password."),
    (r"\b(?:trial|change (?:my )?plans?|upgrade (?:my )?(?:plan|account)|billing settings)\b",
     "Open Account Options to see your current subscription or trial and any plan changes available for your shop. Review the terms shown there before confirming a change.",
     "Check the shop’s current plan, trial status, and available actions."),
    (r"\b(?:shop (?:info|information|phone|name|details)|business (?:info|information|phone|details))\b",
     "Open Your Shop Info in Shop Admin to find your public booking link, QR code, shop phone details, and setup instructions.",
     "Check the shop record and confirm which information needs to change."),
    (r"\b(?:language selector|change (?:the |my )?language|spanish|vietnamese|simplified chinese|korean|thai)\b",
     "Use the language selector in Shop Admin to choose English, Spanish, Vietnamese, Simplified Chinese, Korean, or Thai. If a particular screen or message still appears in English, send Support the page and the text you saw.",
     "Record the selected language, screen, and exact untranslated text."),
    (r"\b(?:ask daytello|contact support|support email|report a bug|request a feature)\b",
     "In Shop Admin, open Ask DayTello. Enter your question and choose Get an answer. If you still need help, add what you tried and choose Send to DayTello Support.",
     "Review the owner’s question and ask for the page and exact steps if needed."),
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
    if not matches or len(matches) > 3:
        return "", ""
    answers, suggestions = zip(*matches)
    return "\n\n".join(answers), "\n\n".join(suggestions)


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
              if answer else "No verified answer was available for the question.")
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
