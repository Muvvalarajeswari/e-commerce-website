
# app/services/mock_courier.py

import asyncio
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.shipment import Shipment
from app.models.shipment_event import ShipmentEvent
from app.services.email_service import (
    build_order_email_items,
    send_order_delivered_email_safe,
)

STEP_DELAY_SECONDS = 30

COURIER_STEPS = [
    (
        "shipped",
        "Package picked up by the courier.",
        "Seller Warehouse",
    ),
    (
        "in_transit",
        "Package reached the sorting facility.",
        "Regional Sorting Center",
    ),
    (
        "out_for_delivery",
        "Package is out for delivery.",
        "Destination City",
    ),
    (
        "delivered",
        "Package delivered successfully.",
        "Customer Address",
    ),
]


async def simulate_delivery(shipment_id: int):
    expected_status = "not_shipped"

    for new_status, description, location in COURIER_STEPS:
        await asyncio.sleep(STEP_DELAY_SECONDS)

        db: Session = SessionLocal()

        try:
            shipment = (
                db.query(Shipment)
                .filter(Shipment.id == shipment_id)
                .with_for_update()
                .first()
            )

            # Stop if the shipment was removed, manually changed, or order cancelled.
            if (
                not shipment
                or shipment.shipment_status != expected_status
                or (shipment.order and shipment.order.order_status == "cancelled")
            ):
                return

            now = datetime.now(UTC)

            shipment.shipment_status = new_status

            if new_status in {
                "shipped",
                "in_transit",
                "out_for_delivery",
            }:
                shipment.order.order_status = "shipped"

            if new_status == "shipped":
                shipment.shipped_at = now

            if new_status == "delivered":
                shipment.delivered_at = now
                shipment.order.order_status = "delivered"

            db.add(
                ShipmentEvent(
                    shipment_id=shipment_id,
                    status=new_status,
                    description=description,
                    location=location,
                )
            )

            db.commit()

            if new_status == "delivered":
                order = shipment.order
                customer = order.customer if order else None
                to_email = getattr(customer, "email", None)
                if to_email:
                    delivered_items = build_order_email_items(order.items)
                    await asyncio.to_thread(
                        send_order_delivered_email_safe,
                        to_email=to_email,
                        customer_name=getattr(customer, "full_name", None),
                        order_number=order.order_number,
                        items=delivered_items,
                        tracking_number=shipment.tracking_number,
                        delivered_at=shipment.delivered_at,
                    )

            # The next step must follow the status just committed.
            expected_status = new_status

        except Exception:
            db.rollback()
            raise

        finally:
            db.close()
