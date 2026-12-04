from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.appointment_removal import require_no_upcoming_appointments
from app.booking_lock import lock_booking_provider
from app.database import get_db
from app.models import Appointment, Barber, Service, ServiceCatalog, User
from app.routes.auth import get_current_user
from app.schemas import (
    ServiceCatalogCreate,
    ServiceCatalogUpdate,
    ServiceCreate,
    ServiceUpdate,
)


router = APIRouter()


def require_owner(current_user: User):
    role = str(
        current_user.role or ""
    ).strip().lower()

    if role != "owner":
        raise HTTPException(
            status_code=403,
            detail=(
                "Only the shop owner may "
                "manage services."
            ),
        )

    shop_slug = str(
        current_user.shop_slug or ""
    ).strip().lower()

    if not shop_slug:
        raise HTTPException(
            status_code=403,
            detail=(
                "Your account is not "
                "associated with a shop."
            ),
        )

    return shop_slug


def clean_shop_slug(value: str) -> str:
    shop_slug = str(
        value or ""
    ).strip().lower()

    if not shop_slug:
        raise HTTPException(
            status_code=400,
            detail="Shop is required.",
        )

    return shop_slug


def clean_name(value: str):
    return " ".join(
        value.strip().split()
    )


def normalized_name(value: str):
    return clean_name(value).lower()


def find_catalog_item_by_name(
    db: Session,
    shop_slug: str,
    name: str,
):
    return (
        db.query(ServiceCatalog)
        .filter(
            ServiceCatalog.shop_slug
            == shop_slug,
            func.lower(
                ServiceCatalog.name
            )
            == normalized_name(name),
        )
        .first()
    )


def seed_catalog_from_existing_services(
    db: Session,
    shop_slug: str,
):
    existing_services = (
        db.query(Service)
        .filter(
            Service.shop_slug
            == shop_slug,
            Service.is_active.is_(True),
        )
        .all()
    )

    added = False

    for service in existing_services:
        service_name = clean_name(
            service.name
        )

        if not service_name:
            continue

        existing_catalog_item = (
            find_catalog_item_by_name(
                db=db,
                shop_slug=shop_slug,
                name=service_name,
            )
        )

        if existing_catalog_item:
            continue

        db.add(
            ServiceCatalog(
                shop_slug=shop_slug,
                name=service_name,
            )
        )

        added = True

    if added:
        db.commit()


def remove_duplicate_catalog_items(
    db: Session,
    shop_slug: str,
):
    """
    Keep one catalog entry for each service name,
    ignoring capitalization and extra spaces.

    Catalog IDs are not used by appointments or
    staff assignments, so duplicate catalog rows
    can safely be removed.
    """

    catalog_items = (
        db.query(ServiceCatalog)
        .filter(
            ServiceCatalog.shop_slug
            == shop_slug,
        )
        .order_by(
            ServiceCatalog.name,
            ServiceCatalog.id,
        )
        .all()
    )

    seen = {}
    duplicates = []

    for item in catalog_items:
        key = normalized_name(
            item.name
        )

        if key in seen:
            duplicates.append(
                item
            )
        else:
            seen[key] = item

    if duplicates:
        for item in duplicates:
            db.delete(item)

        db.commit()


def get_assignment_details(
    db: Session,
    shop_slug: str,
    service_name: str,
):
    assignments = (
        db.query(Service)
        .filter(
            Service.shop_slug
            == shop_slug,
            func.lower(Service.name)
            == normalized_name(
                service_name
            ),
            Service.is_active.is_(True),
        )
        .all()
    )

    barber_ids = {
        service.barber_id
        for service in assignments
        if service.barber_id
    }

    if not barber_ids:
        return []

    barbers = (
        db.query(Barber)
        .filter(
            Barber.shop_slug
            == shop_slug,
            Barber.id.in_(
                barber_ids
            ),
        )
        .order_by(
            Barber.name
        )
        .all()
    )

    return [
        barber.name
        for barber in barbers
    ]


#
# MASTER SHOP SERVICE CATALOG
#


@router.get("/service-catalog")
def list_service_catalog(
    shop_slug: str,
    db: Session = Depends(get_db),
):
    requested_shop_slug = (
        clean_shop_slug(
            shop_slug
        )
    )

    seed_catalog_from_existing_services(
        db=db,
        shop_slug=requested_shop_slug,
    )

    remove_duplicate_catalog_items(
        db=db,
        shop_slug=requested_shop_slug,
    )

    catalog_items = (
        db.query(ServiceCatalog)
        .filter(
            ServiceCatalog.shop_slug
            == requested_shop_slug,
        )
        .order_by(
            ServiceCatalog.name
        )
        .all()
    )

    results = []

    for item in catalog_items:
        assigned_staff = (
            get_assignment_details(
                db=db,
                shop_slug=(
                    requested_shop_slug
                ),
                service_name=item.name,
            )
        )

        results.append(
            {
                "id": item.id,
                "shop_slug": (
                    item.shop_slug
                ),
                "name": item.name,
                "assignment_count": len(
                    assigned_staff
                ),
                "assigned_staff": (
                    assigned_staff
                ),
            }
        )

    return results


@router.post("/service-catalog")
def create_service_catalog_item(
    payload: ServiceCatalogCreate,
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
        and payload_shop_slug
        != shop_slug
    ):
        raise HTTPException(
            status_code=403,
            detail=(
                "You may only manage "
                "services for your own shop."
            ),
        )

    name = clean_name(
        payload.name
    )

    if not name:
        raise HTTPException(
            status_code=400,
            detail=(
                "Service name is required"
            ),
        )

    existing = (
        find_catalog_item_by_name(
            db=db,
            shop_slug=shop_slug,
            name=name,
        )
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail=(
                "That service already exists"
            ),
        )

    catalog_item = ServiceCatalog(
        shop_slug=shop_slug,
        name=name,
    )

    db.add(
        catalog_item
    )
    db.commit()
    db.refresh(
        catalog_item
    )

    return catalog_item


@router.patch(
    "/service-catalog/{catalog_id}"
)
def update_service_catalog_item(
    catalog_id: str,
    payload: ServiceCatalogUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        get_current_user
    ),
):
    shop_slug = require_owner(
        current_user
    )

    catalog_item = (
        db.query(ServiceCatalog)
        .filter(
            ServiceCatalog.id
            == catalog_id,
            ServiceCatalog.shop_slug
            == shop_slug,
        )
        .first()
    )

    if not catalog_item:
        raise HTTPException(
            status_code=404,
            detail="Service not found",
        )

    new_name = clean_name(
        payload.name
    )

    if not new_name:
        raise HTTPException(
            status_code=400,
            detail=(
                "Service name is required"
            ),
        )

    duplicate = (
        db.query(ServiceCatalog)
        .filter(
            ServiceCatalog.shop_slug
            == shop_slug,
            func.lower(
                ServiceCatalog.name
            )
            == normalized_name(
                new_name
            ),
            ServiceCatalog.id
            != catalog_item.id,
        )
        .first()
    )

    if duplicate:
        raise HTTPException(
            status_code=409,
            detail=(
                "That service already exists"
            ),
        )

    old_name = (
        catalog_item.name
    )

    catalog_item.name = (
        new_name
    )

    assigned_services = (
        db.query(Service)
        .filter(
            Service.shop_slug
            == shop_slug,
            func.lower(Service.name)
            == normalized_name(
                old_name
            ),
        )
        .all()
    )

    for service in assigned_services:
        service.name = (
            new_name
        )

    db.commit()
    db.refresh(
        catalog_item
    )

    return catalog_item


@router.delete(
    "/service-catalog/{catalog_id}"
)
def delete_service_catalog_item(
    catalog_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        get_current_user
    ),
):
    shop_slug = require_owner(
        current_user
    )

    catalog_item = db.query(ServiceCatalog).filter(
        ServiceCatalog.id == catalog_id, ServiceCatalog.shop_slug == shop_slug
    ).with_for_update().first()
    if not catalog_item:
        raise HTTPException(404, "Service not found")

    assignments = db.query(Service).filter(
        Service.shop_slug == shop_slug,
        func.lower(Service.name) == normalized_name(catalog_item.name),
    )
    db.query(Barber.id).filter(
        Barber.shop_slug == shop_slug,
        Barber.id.in_(assignments.with_entities(Service.barber_id).statement),
    ).order_by(Barber.id).with_for_update().all()

    require_no_upcoming_appointments(
        db, shop_slug, catalog_item.name,
        Appointment.service_id.in_(assignments.with_entities(Service.id).statement),
    )
    assignments.filter(Service.is_active.is_(True)).update(
        {Service.is_active: False}, synchronize_session=False
    )
    db.delete(
        catalog_item
    )
    db.commit()

    return {
        "message": (
            "Service deleted"
        ),
    }


#
# STAFF-SPECIFIC SERVICE ASSIGNMENTS
#


@router.post("/services")
def create_service(
    payload: ServiceCreate,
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
        and payload_shop_slug
        != shop_slug
    ):
        raise HTTPException(
            status_code=403,
            detail=(
                "You may only manage "
                "services for your own shop."
            ),
        )

    service_name = clean_name(
        payload.name
    )

    if not service_name:
        raise HTTPException(
            status_code=400,
            detail=(
                "Service name is required"
            ),
        )

    catalog_item = db.query(ServiceCatalog).filter(
        ServiceCatalog.shop_slug == shop_slug,
        func.lower(ServiceCatalog.name) == normalized_name(service_name),
    ).with_for_update().first()

    if not catalog_item:
        raise HTTPException(
            status_code=400,
            detail=(
                "This service is not in "
                "the shop service list. "
                "Add it from Staff & "
                "Services first."
            ),
        )

    #
    # Always use the catalog spelling.
    #

    service_name = (
        catalog_item.name
    )

    if payload.barber_id:
        lock_booking_provider(db, shop_slug, payload.barber_id)
        existing_assignment = (
            db.query(Service)
            .filter(
                Service.shop_slug
                == shop_slug,
                Service.barber_id
                == payload.barber_id,
                func.lower(
                    Service.name
                )
                == normalized_name(
                    service_name
                ),
            )
            .first()
        )

        if existing_assignment:
            if (
                existing_assignment
                .is_active
            ):
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "This service is "
                        "already assigned "
                        "to this staff "
                        "member"
                    ),
                )

            service_data = (
                payload.model_dump()
            )

            service_data[
                "shop_slug"
            ] = shop_slug

            service_data[
                "name"
            ] = service_name

            for (
                key,
                value,
            ) in service_data.items():
                setattr(
                    existing_assignment,
                    key,
                    value,
                )

            existing_assignment.is_active = (
                True
            )

            db.commit()
            db.refresh(
                existing_assignment
            )

            return (
                existing_assignment
            )

    service_data = (
        payload.model_dump()
    )

    service_data[
        "shop_slug"
    ] = shop_slug

    service_data[
        "name"
    ] = service_name

    service = Service(
        **service_data,
        is_active=True,
    )

    db.add(
        service
    )
    db.commit()
    db.refresh(
        service
    )

    return service


@router.get("/services")
def list_services(
    shop_slug: str,
    db: Session = Depends(get_db),
):
    """
    Return active services for one specific
    business.

    A shop slug is required so an unscoped
    request can never return services belonging
    to every ChairTime business.
    """

    requested_shop_slug = (
        clean_shop_slug(
            shop_slug
        )
    )

    return (
        db.query(Service)
        .filter(
            Service.shop_slug
            == requested_shop_slug,
            Service.is_active.is_(True),
        )
        .all()
    )


@router.delete(
    "/services/{service_id}"
)
def delete_service(
    service_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        get_current_user
    ),
):
    shop_slug = require_owner(
        current_user
    )

    service = (
        db.query(Service)
        .filter(
            Service.id == service_id,
            Service.shop_slug
            == shop_slug,
            Service.is_active.is_(True),
        )
        .first()
    )

    if not service:
        raise HTTPException(
            status_code=404,
            detail="Service not found",
        )

    if service.barber_id:
        lock_booking_provider(db, shop_slug, service.barber_id, allow_inactive=True)

    require_no_upcoming_appointments(
        db, shop_slug, service.name, Appointment.service_id == service.id
    )
    service.is_active = False

    db.commit()
    db.refresh(
        service
    )

    return {
        "message": (
            "Service assignment removed"
        ),
    }


@router.patch(
    "/services/{service_id}"
)
def update_service(
    service_id: str,
    payload: ServiceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        get_current_user
    ),
):
    shop_slug = require_owner(
        current_user
    )

    service = (
        db.query(Service)
        .filter(
            Service.id == service_id,
            Service.shop_slug
            == shop_slug,
            Service.is_active.is_(True),
        )
        .first()
    )

    if not service:
        raise HTTPException(
            status_code=404,
            detail="Service not found",
        )

    updates = payload.model_dump(
        exclude_unset=True
    )

    requested_shop_slug = str(
        updates.get(
            "shop_slug"
        )
        or ""
    ).strip().lower()

    if (
        requested_shop_slug
        and requested_shop_slug
        != shop_slug
    ):
        raise HTTPException(
            status_code=403,
            detail=(
                "You may only manage "
                "services for your own shop."
            ),
        )

    updates[
        "shop_slug"
    ] = shop_slug

    if (
        "barber_id" in updates
        and updates["barber_id"]
    ):
        barber = (
            db.query(Barber)
            .filter(
                Barber.id
                == updates[
                    "barber_id"
                ],
                Barber.shop_slug
                == shop_slug,
            )
            .first()
        )

        if not barber:
            raise HTTPException(
                status_code=404,
                detail=(
                    "Staff member not found"
                ),
            )

    if "name" in updates:
        new_name = clean_name(
            updates["name"]
        )

        if not new_name:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Service name "
                    "is required"
                ),
            )

        catalog_item = (
            find_catalog_item_by_name(
                db=db,
                shop_slug=shop_slug,
                name=new_name,
            )
        )

        if not catalog_item:
            raise HTTPException(
                status_code=400,
                detail=(
                    "This service is not "
                    "in the shop service "
                    "list."
                ),
            )

        new_name = (
            catalog_item.name
        )

        updates[
            "name"
        ] = new_name

    for (
        key,
        value,
    ) in updates.items():
        setattr(
            service,
            key,
            value,
        )

    db.commit()
    db.refresh(
        service
    )

    return service
