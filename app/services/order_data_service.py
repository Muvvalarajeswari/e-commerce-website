from sqlalchemy.orm import Session, joinedload

from app.models import Order, Refund, ReturnItem, ReturnRequest


def _format_datetime(value):
    """Convert a datetime value into an ISO-formatted string."""
    return value.isoformat() if value else None


def _format_order(
    order: Order,
    returns_by_order: dict[int, list[dict]] | None = None,
    refunds_by_order: dict[int, list[dict]] | None = None,
) -> dict:
    """Convert an Order database record into a dictionary."""

    shipment = order.shipment

    return {
        "order_id": order.id,
        "order_number": order.order_number,
        "order_status": order.order_status,
        "payment_status": order.payment_status,
        "total_amount": str(order.total_amount),
        "created_at": _format_datetime(order.created_at),
        "items": [
            {
                "product_id": item.product_id,
                "product_name": item.product_name,
                "quantity": item.quantity,
                "unit_price": str(item.unit_price),
                "subtotal": str(item.unit_price * item.quantity),
            }
            for item in order.items
        ],
        "shipment": (
            {
                "courier_name": shipment.courier_name,
                "tracking_number": shipment.tracking_number,
                "shipment_status": shipment.shipment_status,
                "estimated_delivery": _format_datetime(shipment.estimated_delivery),
                "shipped_at": _format_datetime(shipment.shipped_at),
                "delivered_at": _format_datetime(shipment.delivered_at),
            }
            if shipment
            else None
        ),
        "returns": (returns_by_order or {}).get(order.id, []),
        "refunds": (refunds_by_order or {}).get(order.id, []),
    }


def _load_returns_and_refunds(
    db: Session,
    order_ids: list[int],
) -> tuple[dict[int, list[dict]], dict[int, list[dict]]]:
    """Load return requests and refunds grouped by order_id."""
    if not order_ids:
        return {}, {}

    return_requests = (
        db.query(ReturnRequest)
        .options(joinedload(ReturnRequest.items).joinedload(ReturnItem.order_item))
        .filter(ReturnRequest.order_id.in_(order_ids))
        .order_by(ReturnRequest.created_at.desc())
        .all()
    )

    returns_by_order: dict[int, list[dict]] = {}
    for req in return_requests:
        returns_by_order.setdefault(req.order_id, []).append(
            {
                "return_id": req.id,
                "return_number": req.return_number,
                "return_status": req.return_status,
                "inspection_status": req.inspection_status,
                "reason": req.reason,
                "admin_note": req.admin_note,
                "restocked_at": _format_datetime(req.restocked_at),
                "created_at": _format_datetime(req.created_at),
                "items": [
                    {
                        "product_id": (
                            it.order_item.product_id if it.order_item else None
                        ),
                        "product_name": (
                            it.order_item.product_name if it.order_item else None
                        ),
                        "quantity": it.quantity,
                    }
                    for it in (req.items or [])
                ],
            }
        )

    refunds = (
        db.query(Refund)
        .filter(Refund.order_id.in_(order_ids))
        .order_by(Refund.created_at.desc())
        .all()
    )

    refunds_by_order: dict[int, list[dict]] = {}
    for rf in refunds:
        refunds_by_order.setdefault(rf.order_id, []).append(
            {
                "refund_id": rf.id,
                "refund_number": rf.refund_number,
                "return_id": rf.return_id,
                "refund_amount": str(rf.refund_amount),
                "refund_status": rf.refund_status,
                "payment_reference": rf.payment_reference,
                "created_at": _format_datetime(rf.created_at),
            }
        )

    return returns_by_order, refunds_by_order


def get_customer_orders(
    db: Session,
    customer_id: int,
    limit: int = 10,
) -> list[dict]:
    """
    Retrieve orders belonging to one authenticated customer.
    """

    if customer_id <= 0:
        raise ValueError("Invalid customer ID.")

    if not 1 <= limit <= 50:
        raise ValueError("Limit must be between 1 and 50.")

    orders = (
        db.query(Order)
        .filter(Order.customer_id == customer_id)
        .order_by(Order.created_at.desc())
        .limit(limit)
        .all()
    )

    returns_by_order, refunds_by_order = _load_returns_and_refunds(
        db,
        [order.id for order in orders],
    )

    return [
        _format_order(order, returns_by_order, refunds_by_order) for order in orders
    ]


def get_customer_order_by_number(
    db: Session,
    customer_id: int,
    order_number: str,
) -> dict | None:
    """
    Retrieve a specific order only if it belongs to the customer.
    """

    if customer_id <= 0:
        raise ValueError("Invalid customer ID.")

    if not order_number or not order_number.strip():
        raise ValueError("Order number cannot be empty.")

    order = (
        db.query(Order)
        .filter(
            Order.customer_id == customer_id,
            Order.order_number == order_number.strip().upper(),
        )
        .first()
    )

    if order is None:
        return None

    returns_by_order, refunds_by_order = _load_returns_and_refunds(db, [order.id])

    return _format_order(order, returns_by_order, refunds_by_order)
