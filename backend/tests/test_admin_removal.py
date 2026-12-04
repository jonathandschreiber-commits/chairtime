import unittest
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.booking_lock import lock_booking_provider, require_active_booking_service
from app.database import Base
from app.models import Appointment, Barber, Service, ServiceCatalog, Shop, User
from app.routes.barbers import delete_barber, list_barbers
from app.routes.services import delete_service, delete_service_catalog_item, list_service_catalog


class AdminRemovalTests(unittest.TestCase):
    def test_upcoming_bookings_block_removal_and_history_survives(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            owner = User(shop_slug="shop", role="owner")
            staff = User(id="user", shop_slug="shop", role="staff", barber_id="staff",
                         name="Bea", email="bea@example.com", password_hash="test")
            barber = Barber(id="staff", shop_slug="shop", name="Bea", shop_name="Shop")
            catalog = ServiceCatalog(id="catalog", shop_slug="shop", name="Cut")
            service = Service(id="service", shop_slug="shop", barber_id="staff",
                              name="Cut", duration_minutes=30, price=40)
            now = datetime.now(ZoneInfo("America/Los_Angeles")).replace(tzinfo=None)
            upcoming = Appointment(
                id="upcoming", shop_slug="shop", barber_id="staff", service_id="service",
                customer_name="Sam", customer_phone="5555555555",
                start_datetime=now + timedelta(days=1), end_datetime=now + timedelta(days=1, minutes=30),
            )
            past = Appointment(
                id="past", shop_slug="shop", barber_id="staff", service_id="service",
                customer_name="Sam", customer_phone="5555555555",
                start_datetime=now - timedelta(days=1), end_datetime=now - timedelta(hours=23),
            )
            db.add_all([Shop(slug="shop", name="Shop", timezone="America/Los_Angeles"),
                        staff, barber, catalog, service, upcoming, past])
            db.commit()

            for delete, args in (
                (delete_barber, ("staff", "shop", db, owner)),
                (delete_service, ("service", db, owner)),
                (delete_service_catalog_item, ("catalog", db, owner)),
            ):
                with self.assertRaises(HTTPException) as conflict:
                    delete(*args)
                self.assertEqual(conflict.exception.status_code, 409)
                self.assertIn("1 upcoming", conflict.exception.detail)
                db.rollback()

            upcoming.status = "canceled"
            db.commit()
            delete_service_catalog_item("catalog", db, owner)
            self.assertFalse(service.is_active)
            with self.assertRaises(HTTPException):
                require_active_booking_service(db, service)

            delete_barber("staff", "shop", db, owner)
            self.assertEqual(list_barbers("shop", db), [])
            self.assertFalse(staff.is_active)
            with self.assertRaises(HTTPException):
                lock_booking_provider(db, "shop", "staff")
            self.assertEqual(db.query(Appointment).count(), 2)
            self.assertEqual(past.service_id, service.id)
            self.assertEqual(past.barber_id, barber.id)
            self.assertEqual(list_service_catalog("shop", db), [])
