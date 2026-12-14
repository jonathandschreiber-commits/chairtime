from datetime import date, datetime, time
from typing import Literal, Optional

from pydantic import BaseModel, Field


class ShopCreate(BaseModel):
    slug: Optional[str] = None
    name: str
    business_type: str = "service_business"
    phone: Optional[str] = None
    timezone: str = "America/New_York"


class ShopAppointmentStartIntervalUpdate(BaseModel):
    appointment_start_interval: Literal[15, 30, 60]


class ShopPaymentPolicyUpdate(BaseModel):
    payment_policy: Literal[
        "none",
        "accept_cards",
        "card_required",
    ]


class ShopStaffAppointmentPermissionUpdate(BaseModel):
    staff_can_manage_other_staff_appointments: bool


class SignupCreate(BaseModel):
    business_name: str
    slug: Optional[str] = None
    business_type: str = "service_business"
    phone: Optional[str] = None
    timezone: str = "America/New_York"
    owner_name: str
    email: str
    password: str


class UserCreate(BaseModel):
    shop_id: Optional[str] = None
    shop_slug: Optional[str] = None
    name: str
    email: str
    password: str
    role: str = "owner"


class UserLogin(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: str
    shop_id: Optional[str] = None
    shop_slug: Optional[str] = None
    name: str
    email: str
    role: str
    is_active: bool


class BarberCreate(BaseModel):
    shop_slug: Optional[str] = None
    name: str
    shop_name: str
    phone: Optional[str] = None
    timezone: str = "America/New_York"


class BarberUpdate(BaseModel):
    shop_slug: Optional[str] = None
    name: Optional[str] = None
    shop_name: Optional[str] = None
    phone: Optional[str] = None
    timezone: Optional[str] = None


class ServiceCatalogCreate(BaseModel):
    shop_slug: str
    name: str


class ServiceCatalogUpdate(BaseModel):
    name: str


class ServiceCreate(BaseModel):
    shop_slug: Optional[str] = None
    barber_id: Optional[str] = None
    name: str
    duration_minutes: int
    price: float


class ServiceUpdate(BaseModel):
    shop_slug: Optional[str] = None
    barber_id: Optional[str] = None
    name: Optional[str] = None
    duration_minutes: Optional[int] = None
    price: Optional[float] = None


class ShopAvailabilityRuleCreate(BaseModel):
    shop_slug: str
    weekday: int
    start_time: time
    end_time: time


class ShopBlockedTimeCreate(BaseModel):
    shop_slug: str
    reason: str
    start_datetime: datetime
    end_datetime: datetime


class ShopRecurringBlockedTimeCreate(BaseModel):
    shop_slug: str
    reason: str
    start_date: date
    end_date: date
    start_time: time
    end_time: time
    weekdays: list[int] = Field(
        min_length=1,
        max_length=7,
    )


class AvailabilityCreate(BaseModel):
    shop_slug: Optional[str] = None
    barber_id: str
    weekday: int
    start_time: time
    end_time: time


class AvailabilityRuleCreate(BaseModel):
    shop_slug: Optional[str] = None
    barber_id: str
    weekday: int
    start_time: time
    end_time: time


class BlockedTimeCreate(BaseModel):
    shop_slug: Optional[str] = None
    barber_id: str
    reason: str
    start_datetime: datetime
    end_datetime: datetime


class RecurringBlockedTimeCreate(BaseModel):
    barber_id: str
    reason: str
    start_date: date
    end_date: date
    start_time: time
    end_time: time
    weekdays: list[int] = Field(
        min_length=1,
        max_length=7,
    )


class AppointmentCreate(BaseModel):
    shop_slug: Optional[str] = None
    barber_id: str
    service_id: str
    customer_name: str
    customer_phone: str
    customer_tags: Optional[str] = None
    customer_notes: Optional[str] = None
    notes: Optional[str] = None
    start_datetime: datetime

    # Required by the backend only when the shop's
    # payment_policy is "card_required".
    stripe_setup_intent_id: Optional[str] = None


class AppointmentUpdate(BaseModel):
    shop_slug: Optional[str] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    customer_tags: Optional[str] = None
    customer_notes: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None
    start_datetime: Optional[datetime] = None
