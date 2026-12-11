import hmac
import os
import re
from datetime import datetime, timedelta, timezone

import jwt
import redis
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Request,
    Security,
    status,
)
from fastapi.security import (
    HTTPAuthorizationCredentials,
    HTTPBearer,
)
from jwt.exceptions import InvalidTokenError
from passlib.context import CryptContext
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.shop_access import shop_subscription_ended
from app.database import get_db
from app.models import Shop, User
from app.password_reset import (
    PasswordReset,
    allow_reset_request,
    consume_password_reset,
    issue_password_reset,
    session_fingerprint,
)
from app.schemas import SignupCreate, UserLogin


router = APIRouter()

password_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto",
)

bearer_scheme = HTTPBearer()

JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 60 * 24 * 7


def get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET")

    if not secret:
        raise RuntimeError(
            "JWT_SECRET environment variable is missing."
        )

    return secret


def normalize_slug(value: str) -> str:
    slug = value.strip().lower()

    # Apostrophes should disappear rather than become
    # separators: "Mike's" -> "mikes".
    slug = re.sub(
        r"['’]",
        "",
        slug,
    )

    slug = re.sub(
        r"[^a-z0-9]+",
        "-",
        slug,
    )
    slug = slug.strip("-")

    return slug


def hash_password(password: str) -> str:
    return password_context.hash(password)


def verify_password(
    password: str,
    stored_hash: str,
) -> bool:
    try:
        return password_context.verify(
            password,
            stored_hash,
        )
    except (TypeError, ValueError):
        return False


def create_access_token(user: User) -> str:
    expires_at = (
        datetime.now(timezone.utc)
        + timedelta(
            minutes=ACCESS_TOKEN_MINUTES
        )
    )

    payload = {
        "sub": str(user.id),
        "shop_slug": user.shop_slug,
        "role": user.role,
        "exp": expires_at,
        "session": session_fingerprint(user, get_jwt_secret()),
    }

    return jwt.encode(
        payload,
        get_jwt_secret(),
        algorithm=JWT_ALGORITHM,
    )


def is_platform_admin(user: User) -> bool:
    # Privilege is configured on the server, never by signup or a browser flag.
    allowed = {email.strip().lower() for email in
               os.getenv("PLATFORM_ADMIN_EMAILS", "").split(",") if email.strip()}
    return bool(user.is_active and str(user.email or "").strip().lower() in allowed)


def user_response(user: User) -> dict:
    role = str(
        user.role or ""
    ).strip().lower()

    return {
        "id": str(user.id),
        "name": user.name,
        "email": user.email,
        "shop_id": user.shop_id,
        "shop_slug": user.shop_slug,
        "role": role,
        "barber_id": user.barber_id,
        "can_accept_payments": (
            role == "owner"
            or bool(
                user.can_accept_payments
            )
        ),
        "is_active": user.is_active,
        "platform_admin": is_platform_admin(user),
    }


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Security(
        bearer_scheme
    ),
    db: Session = Depends(get_db),
) -> User:
    unauthorized_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=(
            "Invalid or expired authentication token."
        ),
        headers={
            "WWW-Authenticate": "Bearer"
        },
    )

    try:
        payload = jwt.decode(
            credentials.credentials,
            get_jwt_secret(),
            algorithms=[JWT_ALGORITHM],
        )

        user_id = payload.get("sub")

        if not user_id:
            raise unauthorized_error

    except InvalidTokenError:
        raise unauthorized_error

    user = (
        db.query(User)
        .filter(
            User.id == user_id
        )
        .first()
    )

    if (
        not user
        or not user.is_active
    ):
        raise unauthorized_error

    fingerprint = payload.get("session")
    if fingerprint is None:
        # Keep pre-release sessions valid until this account resets its password.
        reset = db.get(PasswordReset, user.id)
        if reset is not None and reset.completed_at is not None:
            raise unauthorized_error
    elif not isinstance(fingerprint, str) or not hmac.compare_digest(
        fingerprint, session_fingerprint(user, get_jwt_secret())
    ):
        raise unauthorized_error

    path = request.url.path
    if request.method not in {"GET", "HEAD", "OPTIONS"} and not (
        path in {"/api/account/billing-portal", "/api/account/questions", "/api/account/questions/escalate"}
        or path.startswith("/api/business/")
        or path.endswith(("/cancel", "/refund"))
    ):
        shop = db.get(Shop, user.shop_id) if user.shop_id else (
            db.query(Shop).filter_by(slug=user.shop_slug).first() if user.shop_slug else None
        )
        if shop_subscription_ended(shop):
            raise HTTPException(403, "This shop’s subscription has ended. Open Account Options to manage billing.")

    return user


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=43, max_length=43, pattern=r"^[A-Za-z0-9_-]+$")
    password: str = Field(min_length=8, max_length=72)


@router.post("/forgot-password", status_code=202)
def forgot_password(payload: ForgotPasswordRequest, background_tasks: BackgroundTasks):
    email = payload.email.strip().lower()
    if not os.getenv("RESEND_API_KEY") or not os.getenv("REDIS_URL"):
        raise HTTPException(503, "Password reset is temporarily unavailable. Please try again later.")
    try:
        allowed = allow_reset_request(email)
    except redis.RedisError:
        raise HTTPException(503, "Password reset is temporarily unavailable. Please try again later.") from None
    if allowed:
        background_tasks.add_task(issue_password_reset, email)
    return {"success": True}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    if len(payload.password.encode("utf-8")) > 72:
        raise HTTPException(400, "This password is too long. Use fewer characters.")
    if not consume_password_reset(db, payload.token, payload.password, hash_password):
        raise HTTPException(400, "This reset link is invalid or has expired. Request a new link.")
    return {"success": True}


@router.post("/signup")
def signup(
    payload: SignupCreate,
    db: Session = Depends(get_db),
):
    business_name = (
        payload.business_name.strip()
    )

    owner_name = (
        payload.owner_name.strip()
    )

    email = (
        payload.email.strip().lower()
    )

    if not business_name:
        raise HTTPException(
            status_code=(
                status.HTTP_400_BAD_REQUEST
            ),
            detail=(
                "Business name is required."
            ),
        )

    if not owner_name:
        raise HTTPException(
            status_code=(
                status.HTTP_400_BAD_REQUEST
            ),
            detail="Your name is required.",
        )

    if not email:
        raise HTTPException(
            status_code=(
                status.HTTP_400_BAD_REQUEST
            ),
            detail="Email is required.",
        )

    if len(payload.password) < 8:
        raise HTTPException(
            status_code=(
                status.HTTP_400_BAD_REQUEST
            ),
            detail=(
                "Password must be at least "
                "8 characters."
            ),
        )

    requested_slug = (
        payload.slug.strip()
        if payload.slug
        else business_name
    )

    shop_slug = normalize_slug(
        requested_slug
    )

    if not shop_slug:
        raise HTTPException(
            status_code=(
                status.HTTP_400_BAD_REQUEST
            ),
            detail=(
                "Please choose a valid "
                "business URL."
            ),
        )

    existing_user = (
        db.query(User)
        .filter(
            User.email == email
        )
        .first()
    )

    if existing_user:
        raise HTTPException(
            status_code=(
                status.HTTP_400_BAD_REQUEST
            ),
            detail=(
                "An account already exists "
                "for this email."
            ),
        )

    existing_shop = (
        db.query(Shop)
        .filter(
            Shop.slug == shop_slug
        )
        .first()
    )

    if existing_shop:
        raise HTTPException(
            status_code=(
                status.HTTP_400_BAD_REQUEST
            ),
            detail=(
                "That business URL is already "
                "in use. Please choose a "
                "slightly different URL."
            ),
        )

    business_type = (
        payload.business_type
        .strip()
        .lower()
    )

    if not business_type:
        business_type = (
            "service_business"
        )

    shop = Shop(
        slug=shop_slug,
        name=business_name,
        business_type=business_type,
        phone=payload.phone,
        timezone=payload.timezone,
    )

    try:
        db.add(shop)

        # Flush creates the shop ID
        # without permanently committing.
        # This lets the shop and owner
        # be created together as one
        # transaction.
        db.flush()

        user = User(
            shop_id=shop.id,
            shop_slug=shop.slug,
            name=owner_name,
            email=email,
            password_hash=hash_password(
                payload.password
            ),
            role="owner",
            barber_id=None,
            can_accept_payments=False,
            is_active=True,
        )

        db.add(user)

        db.commit()

        db.refresh(shop)
        db.refresh(user)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=(
                status.HTTP_400_BAD_REQUEST
            ),
            detail=(
                "The account could not be "
                "created because the email "
                "address or business URL is "
                "already in use."
            ),
        )

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=(
                status.HTTP_500_INTERNAL_SERVER_ERROR
            ),
            detail=(
                "The account could not "
                "be created."
            ),
        )

    access_token = create_access_token(
        user
    )

    return {
        "success": True,
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": (
            ACCESS_TOKEN_MINUTES * 60
        ),
        "user": user_response(user),
        "shop": {
            "id": str(shop.id),
            "slug": shop.slug,
            "name": shop.name,
            "business_type": (
                shop.business_type
            ),
            "phone": shop.phone,
            "timezone": shop.timezone,
        },
    }


@router.post("/login")
def login(
    payload: UserLogin,
    db: Session = Depends(get_db),
):
    email = (
        payload.email
        .strip()
        .lower()
    )

    user = (
        db.query(User)
        .filter(
            User.email == email
        )
        .first()
    )

    if (
        not user
        or not verify_password(
            payload.password,
            user.password_hash,
        )
    ):
        raise HTTPException(
            status_code=(
                status.HTTP_401_UNAUTHORIZED
            ),
            detail=(
                "Invalid email or password."
            ),
            headers={
                "WWW-Authenticate": "Bearer"
            },
        )

    if not user.is_active:
        raise HTTPException(
            status_code=(
                status.HTTP_403_FORBIDDEN
            ),
            detail=(
                "This account is inactive."
            ),
        )

    access_token = create_access_token(
        user
    )

    return {
        "success": True,
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": (
            ACCESS_TOKEN_MINUTES * 60
        ),
        "user": user_response(user),
    }


@router.get("/me")
def read_current_user(
    current_user: User = Depends(
        get_current_user
    ),
):
    return user_response(
        current_user
    )
