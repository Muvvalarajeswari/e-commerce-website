# app/api/routes/customer_routes.py
import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.core.dependencies import get_current_customer
from app.db.session import get_db
from app.models import (
    ActivityLog,
    ChatLog,
    Customer,
    Order,
    OrderItem,
    Product,
    ProductReview,
    Refund,
    ReturnItem,
    ReturnRequest,
    Shipment,
)
from app.models.shipment_event import ShipmentEvent
from app.schemas.order import OrderCreate
from app.schemas.payment import SimulatedPaymentRequest
from app.schemas.return_request import ReturnRequestCreate
from app.schemas.review import ProductReviewUpsert
from app.services.email_service import (
    build_order_email_items,
    send_admin_order_notification_email_safe,
    send_admin_return_notification_email_safe,
    send_order_confirmation_email_safe,
    send_return_submitted_email_safe,
)
from app.services.mock_courier import simulate_delivery
from app.services.review_service import (
    customer_has_purchased_product,
    ensure_review_table,
    get_customer_reviews_list,
    get_rating_summaries,
)

router = APIRouter(prefix="/customer", tags=["Customer"])


def create_simulated_shipment(db: Session, order: Order) -> Shipment:
    """Create a test shipment and its initial tracking event."""

    now = datetime.now(UTC)

    shipment = Shipment(
        order_id=order.id,
        courier_name="SIMULATED COURIER",
        tracking_number=f"SIM-{order.order_number}",
        estimated_delivery=now + timedelta(days=3),
        shipment_status="not_shipped",
    )

    db.add(shipment)
    db.flush()

    db.add(
        ShipmentEvent(
            shipment_id=shipment.id,
            status="not_shipped",
            description="Order confirmed. Awaiting seller dispatch.",
            location="Seller Warehouse",
        )
    )

    return shipment


def _schedule_order_confirmation_email(
    background_tasks: BackgroundTasks,
    customer: Customer,
    order: Order,
    items: list[dict],
    tracking_number: str | None = None,
) -> None:
    """Queue customer confirmation and admin alert emails when a purchase is confirmed."""
    to_email = getattr(customer, "email", None)
    customer_name = getattr(customer, "full_name", None)

    if to_email:
        background_tasks.add_task(
            send_order_confirmation_email_safe,
            to_email=to_email,
            customer_name=customer_name,
            order_number=order.order_number,
            total_amount=str(order.total_amount),
            payment_method=order.payment_method,
            payment_status=order.payment_status,
            items=items,
            tracking_number=tracking_number,
        )

    admin_email = (getattr(settings, "ADMIN_EMAIL", "") or "").strip()
    if admin_email:
        payment_reference = (
            f"PAY-{order.order_number}"
            if str(order.payment_status).lower() == "paid"
            else f"COD-{order.order_number}"
        )
        background_tasks.add_task(
            send_admin_order_notification_email_safe,
            to_email=admin_email,
            customer_name=customer_name,
            customer_email=to_email,
            order_id=order.id,
            order_number=order.order_number,
            total_amount=str(order.total_amount),
            payment_method=order.payment_method,
            payment_status=order.payment_status,
            payment_reference=payment_reference,
            items=items,
            tracking_number=tracking_number,
        )

# ---------------------------------------------------------
# 1. CUSTOMER PROFILE
# ---------------------------------------------------------


@router.get("/profile")
def get_customer_profile(
    current_customer: Customer = Depends(get_current_customer),
):
    return {
        "id": current_customer.id,
        "username": current_customer.username,
        "full_name": current_customer.full_name,
        "email": current_customer.email,
        "is_active": current_customer.is_active,
        "is_email_verified": current_customer.is_email_verified,
        "created_at": current_customer.created_at,
    }


# ---------------------------------------------------------
# 2. CUSTOMER ORDERS
# ---------------------------------------------------------


@router.get("/orders")
def get_customer_orders(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    orders = (
        db.query(Order)
        .options(
            joinedload(Order.items),
            joinedload(Order.shipment),
        )
        .filter(Order.customer_id == current_customer.id)
        .order_by(Order.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    results = []

    for order in orders:
        shipment = order.shipment

        results.append(
            {
                "id": order.id,
                "order_number": order.order_number,
                "order_status": order.order_status,
                "payment_status": order.payment_status,
                "payment_method": order.payment_method,
                "total_amount": order.total_amount,
                "created_at": order.created_at,
                "updated_at": order.updated_at,
                "products": [
                    {
                        "id": item.id,
                        "product_id": item.product_id,
                        "product_name": item.product_name,
                        "quantity": item.quantity,
                        "unit_price": item.unit_price,
                        "subtotal": item.quantity * item.unit_price,
                    }
                    for item in order.items
                ],
                "shipment": (
                    {
                        "courier_name": shipment.courier_name,
                        "tracking_number": shipment.tracking_number,
                        "shipment_status": shipment.shipment_status,
                        "estimated_delivery": shipment.estimated_delivery,
                        "shipped_at": shipment.shipped_at,
                        "delivered_at": shipment.delivered_at,
                    }
                    if shipment
                    else None
                ),
            }
        )

    return {
        "total_returned": len(results),
        "limit": limit,
        "offset": offset,
        "orders": results,
    }


# ---------------------------------------------------------
# 3. CUSTOMER CHAT HISTORY
# ---------------------------------------------------------


@router.get("/chats")
def get_customer_chats(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    chats = (
        db.query(ChatLog)
        .filter(ChatLog.customer_id == current_customer.id)
        .order_by(ChatLog.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    results = []

    for chat in chats:
        sources = []

        if chat.source_details:
            try:
                sources = json.loads(chat.source_details)
            except (json.JSONDecodeError, TypeError):
                sources = []

        results.append(
            {
                "id": chat.id,
                "session_id": chat.session_id,
                "question": chat.question,
                "answer": chat.answer,
                "sources": sources,
                "feedback": chat.feedback,
                "created_at": chat.created_at,
            }
        )

    return {
        "total_returned": len(results),
        "limit": limit,
        "offset": offset,
        "chats": results,
    }


# ---------------------------------------------------------
# 4. CUSTOMER ACTIVITY HISTORY
# ---------------------------------------------------------


@router.get("/activity")
def get_customer_activity(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    activities = (
        db.query(ActivityLog)
        .filter(ActivityLog.customer_id == current_customer.id)
        .order_by(ActivityLog.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return {
        "total_returned": len(activities),
        "limit": limit,
        "offset": offset,
        "activities": [
            {
                "id": activity.id,
                "action": activity.action,
                "details": activity.details,
                "created_at": activity.created_at,
            }
            for activity in activities
        ],
    }


# ---------------------------------------------------------
# 5. CREATE CUSTOMER ORDER AND REDUCE INVENTORY
# ---------------------------------------------------------


@router.post("/orders", status_code=status.HTTP_201_CREATED)
def create_customer_order(
    order_data: OrderCreate,
    background_tasks: BackgroundTasks,
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    try:
        requested_ids = [item.product_id for item in order_data.items]

        # Lock product rows in a consistent order to prevent
        # concurrent purchases from overselling inventory.
        products = (
            db.query(Product)
            .filter(
                Product.product_id.in_(requested_ids),
                Product.is_active.is_(True),
            )
            .order_by(Product.product_id)
            .with_for_update()
            .all()
        )

        products_by_id = {product.product_id: product for product in products}

        # Validate product existence and available stock.
        for requested_item in order_data.items:
            product = products_by_id.get(requested_item.product_id)

            if product is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=(
                        f"Product {requested_item.product_id} "
                        "was not found or is inactive."
                    ),
                )

            if product.stock_quantity < requested_item.quantity:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "message": "Insufficient product stock.",
                        "product_id": product.product_id,
                        "available_stock": product.stock_quantity,
                        "requested_quantity": requested_item.quantity,
                    },
                )

        # Calculate the order total using database prices.
        total_amount = sum(
            (
                products_by_id[item.product_id].price * item.quantity
                for item in order_data.items
            ),
            Decimal("0.00"),
        )

        # Create the order.
        order = Order(
            order_number=f"ORD-{uuid4().hex[:12].upper()}",
            customer_id=current_customer.id,
            total_amount=total_amount,
            payment_method=order_data.payment_method,
        )

        db.add(order)
        db.flush()

        response_items = []

        # Create order items and reduce inventory.
        for requested_item in order_data.items:
            product = products_by_id[requested_item.product_id]

            product.stock_quantity -= requested_item.quantity

            order_item = OrderItem(
                order_id=order.id,
                product_id=product.product_id,
                product_name=product.product_name,
                quantity=requested_item.quantity,
                unit_price=product.price,
            )

            db.add(order_item)

            response_items.append(
                {
                    "product_id": product.product_id,
                    "product_name": product.product_name,
                    "quantity": requested_item.quantity,
                    "unit_price": product.price,
                    "subtotal": (product.price * requested_item.quantity),
                    "remaining_stock": product.stock_quantity,
                }
            )

        # Create a shipment immediately for COD orders.
        shipment = None

        if order.payment_method == "cod":
            shipment = create_simulated_shipment(db, order)

        # Commit order, items, inventory and shipment together.
        db.commit()
        db.refresh(order)

        # Send confirmation email and start 2-minute simulated delivery for COD orders.
        if shipment:
            _schedule_order_confirmation_email(
                background_tasks=background_tasks,
                customer=current_customer,
                order=order,
                items=response_items,
                tracking_number=shipment.tracking_number,
            )
            background_tasks.add_task(simulate_delivery, shipment.id)

        return {
            "message": "Order placed successfully.",
            "order_id": order.id,
            "order_number": order.order_number,
            "order_status": order.order_status,
            "payment_status": order.payment_status,
            "payment_method": order.payment_method,
            "total_amount": order.total_amount,
            "products": response_items,
        }

    except Exception:
        db.rollback()
        raise


@router.post("/orders/{order_id}/simulate-payment")
def simulate_customer_payment(
    order_id: int,
    payment_data: SimulatedPaymentRequest,
    background_tasks: BackgroundTasks,
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    try:
        order = (
            db.query(Order)
            .filter(
                Order.id == order_id,
                Order.customer_id == current_customer.id,
            )
            .with_for_update()
            .first()
        )

        if order is None:
            raise HTTPException(
                status_code=404,
                detail="Order not found.",
            )

        if order.payment_method != "simulated_online":
            raise HTTPException(
                status_code=409,
                detail="Payment simulation is only available for simulated online orders.",
            )

        if order.payment_status != "pending" or order.order_status != "processing":
            raise HTTPException(
                status_code=409,
                detail="This order is no longer awaiting payment.",
            )

        # SIMULATED PAYMENT SUCCESS
        if payment_data.outcome == "success":
            existing_shipment = (
                db.query(Shipment)
                .filter(Shipment.order_id == order.id)
                .first()
            )

            if existing_shipment:
                raise HTTPException(
                    status_code=409,
                    detail="A shipment already exists for this order.",
                )

            order.payment_status = "paid"

            shipment = create_simulated_shipment(db, order)

            db.commit()
            db.refresh(order)

            email_items = build_order_email_items(order.items)

            _schedule_order_confirmation_email(
                background_tasks=background_tasks,
                customer=current_customer,
                order=order,
                items=email_items,
                tracking_number=shipment.tracking_number,
            )
            background_tasks.add_task(simulate_delivery, shipment.id)

            return {
                "message": "Simulated payment successful. Order confirmed.",
                "payment_result": "success",
                "order_id": order.id,
                "order_number": order.order_number,
                "payment_reference": f"PAY-{order.order_number}",
                "order_status": order.order_status,
                "payment_status": order.payment_status,
                "payment_method": order.payment_method,
                "total_amount": order.total_amount,
                "tracking_number": shipment.tracking_number,
                "shipment_status": shipment.shipment_status,
            }

        # SIMULATED PAYMENT FAILURE
        order_items = (
            db.query(OrderItem)
            .filter(OrderItem.order_id == order.id)
            .order_by(OrderItem.product_id)
            .all()
        )

        if not order_items:
            raise HTTPException(
                status_code=409,
                detail="No order items were found. Inventory cannot be restored.",
            )

        product_ids = sorted({item.product_id for item in order_items})

        products = (
            db.query(Product)
            .filter(Product.product_id.in_(product_ids))
            .order_by(Product.product_id)
            .with_for_update()
            .all()
        )

        products_by_id = {
            product.product_id: product
            for product in products
        }

        for item in order_items:
            if item.product_id not in products_by_id:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Cannot restore inventory: product "
                        f"{item.product_id} was not found."
                    ),
                )

        restored_items = []

        for item in order_items:
            product = products_by_id[item.product_id]
            product.stock_quantity += item.quantity

            restored_items.append(
                {
                    "product_id": product.product_id,
                    "restored_quantity": item.quantity,
                    "available_stock": product.stock_quantity,
                }
            )

        order.payment_status = "failed"
        order.order_status = "cancelled"

        db.commit()
        db.refresh(order)

        return {
            "message": "Simulated payment failed. Order cancelled and inventory restored.",
            "payment_result": "failure",
            "order_id": order.id,
            "order_number": order.order_number,
            "order_status": order.order_status,
            "payment_status": order.payment_status,
            "restored_products": restored_items,
        }

    except Exception:
        db.rollback()
        raise


# ---------------------------------------------------------
# 6. CANCEL CUSTOMER ORDER AND RESTORE INVENTORY
# ---------------------------------------------------------


@router.post("/orders/{order_id}/cancel")
def cancel_customer_order(
    order_id: int,
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    try:
        # Lock the order to prevent concurrent cancellation.
        order = (
            db.query(Order)
            .filter(
                Order.id == order_id,
                Order.customer_id == current_customer.id,
            )
            .with_for_update()
            .first()
        )

        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found.",
            )

        # Prevent cancelling the same order more than once.
        if order.order_status == "cancelled":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This order has already been cancelled.",
            )

        # Only processing orders can be cancelled.
        if order.order_status != "processing":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only processing orders can be cancelled.",
            )

        # This version supports unpaid orders only.
        if order.payment_status != "pending":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only orders with pending payment can be cancelled.",
            )

        # Check shipment status.
        shipment = order.shipment

        if shipment and shipment.shipment_status != "not_shipped":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This order can no longer be cancelled because shipment has started.",
            )

        # Load purchased items.
        order_items = (
            db.query(OrderItem)
            .filter(OrderItem.order_id == order.id)
            .order_by(OrderItem.product_id)
            .all()
        )

        if not order_items:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="No order items were found.",
            )

        # Lock all corresponding products in a consistent order.
        product_ids = sorted({item.product_id for item in order_items})

        products = (
            db.query(Product)
            .filter(Product.product_id.in_(product_ids))
            .order_by(Product.product_id)
            .with_for_update()
            .all()
        )

        products_by_id = {product.product_id: product for product in products}

        # Do not cancel if any product record is missing.
        for item in order_items:
            if item.product_id not in products_by_id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Cannot restore inventory: "
                        f"product {item.product_id} was not found."
                    ),
                )

        # Restore the purchased quantities.
        restored_items = []

        for item in order_items:
            product = products_by_id[item.product_id]

            product.stock_quantity += item.quantity

            restored_items.append(
                {
                    "product_id": product.product_id,
                    "product_name": product.product_name,
                    "restored_quantity": item.quantity,
                    "available_stock": product.stock_quantity,
                }
            )

        # Mark the order as cancelled.
        order.order_status = "cancelled"

        # Commit cancellation and inventory restoration together.
        db.commit()
        db.refresh(order)

        return {
            "message": "Order cancelled successfully.",
            "order_id": order.id,
            "order_number": order.order_number,
            "order_status": order.order_status,
            "restored_products": restored_items,
        }

    except Exception:
        db.rollback()
        raise


# ---------------------------------------------------------
# 7. CUSTOMER ORDER TRACKING
# ---------------------------------------------------------


@router.get("/orders/{order_id}/tracking")
def track_customer_order(
    order_id: int,
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    order = (
        db.query(Order)
        .options(joinedload(Order.shipment))
        .filter(
            Order.id == order_id,
            Order.customer_id == current_customer.id,
        )
        .first()
    )

    if order is None:
        raise HTTPException(
            status_code=404,
            detail="Order not found.",
        )

    shipment = order.shipment

    if shipment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shipment has not been created for this order yet.",
        )

    events = (
        db.query(ShipmentEvent)
        .filter(ShipmentEvent.shipment_id == shipment.id)
        .order_by(
            ShipmentEvent.created_at.asc(),
            ShipmentEvent.id.asc(),
        )
        .all()
    )

    return {
        "order_id": order.id,
        "order_number": order.order_number,
        "order_status": order.order_status,
        "shipment": {
            "courier_name": shipment.courier_name,
            "tracking_number": shipment.tracking_number,
            "shipment_status": shipment.shipment_status,
            "estimated_delivery": shipment.estimated_delivery,
            "shipped_at": shipment.shipped_at,
            "delivered_at": shipment.delivered_at,
            "events": [
                {
                    "status": event.status,
                    "location": event.location,
                    "description": event.description,
                    "created_at": event.created_at,
                }
                for event in events
            ],
        },
    }


# ---------------------------------------------------------
# 8. CUSTOMER RETURN REQUESTS (ITEM-LEVEL)
# ---------------------------------------------------------


@router.post(
    "/orders/{order_id}/returns",
    status_code=status.HTTP_201_CREATED,
)
def create_return_request(
    order_id: int,
    request: ReturnRequestCreate,
    background_tasks: BackgroundTasks = None,
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    try:
        # 1. Lock and verify the customer's order.
        order = (
            db.query(Order)
            .filter(
                Order.id == order_id,
                Order.customer_id == current_customer.id,
            )
            .with_for_update()
            .first()
        )

        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found.",
            )

        # 2. Only delivered orders can be returned.
        if order.order_status.lower() != "delivered":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Return requests can only be submitted for delivered orders.",
            )

        # 3. Prevent another active return request.
        existing_request = (
            db.query(ReturnRequest)
            .filter(
                ReturnRequest.order_id == order_id,
                ReturnRequest.customer_id == current_customer.id,
                ReturnRequest.return_status.in_(["pending_review", "approved"]),
            )
            .first()
        )

        if existing_request:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An active return request already exists for this order.",
            )

        # 4. Validate duplicate order item IDs.
        requested_ids = [item.order_item_id for item in request.items]

        if len(requested_ids) != len(set(requested_ids)):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Duplicate order item IDs are not allowed.",
            )

        # 5. Retrieve and lock only the requested order items.
        order_items = (
            db.query(OrderItem)
            .filter(
                OrderItem.order_id == order.id,
                OrderItem.id.in_(requested_ids),
            )
            .order_by(OrderItem.id)
            .with_for_update()
            .all()
        )

        order_items_by_id = {item.id: item for item in order_items}

        if len(order_items_by_id) != len(requested_ids):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="One or more items do not belong to this order.",
            )

        # 6. Calculate quantities already returned or reserved.
        previous_returns = (
            db.query(ReturnItem, ReturnRequest)
            .join(
                ReturnRequest,
                ReturnItem.return_id == ReturnRequest.id,
            )
            .filter(
                ReturnRequest.order_id == order.id,
                ReturnRequest.return_status != "rejected",
            )
            .all()
        )

        previously_returned = {}

        for return_item, previous_request in previous_returns:
            item_id = return_item.order_item_id

            previously_returned[item_id] = (
                previously_returned.get(item_id, 0) + return_item.quantity
            )

        # 7. Validate requested quantities.
        for requested_item in request.items:
            purchased_item = order_items_by_id[requested_item.order_item_id]

            already_returned = previously_returned.get(purchased_item.id, 0)

            remaining_quantity = purchased_item.quantity - already_returned

            if requested_item.quantity > remaining_quantity:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "message": (
                            "Return quantity exceeds the remaining eligible quantity."
                        ),
                        "order_item_id": purchased_item.id,
                        "purchased_quantity": purchased_item.quantity,
                        "previously_returned": already_returned,
                        "remaining_quantity": remaining_quantity,
                        "requested_quantity": requested_item.quantity,
                    },
                )

        # 8. Create the return request.
        return_request = ReturnRequest(
            return_number=f"RET-{uuid4().hex[:12].upper()}",
            order_id=order.id,
            customer_id=current_customer.id,
            reason=request.reason.strip(),
            comments=(
                request.comments.strip()
                if request.comments and request.comments.strip()
                else None
            ),
            return_status="pending_review",
        )

        db.add(return_request)

        # Generate the return_request.id before creating child records.
        db.flush()

        # 9. Create individual return item records.
        response_items = []

        for requested_item in request.items:
            purchased_item = order_items_by_id[requested_item.order_item_id]

            return_item = ReturnItem(
                return_id=return_request.id,
                order_item_id=purchased_item.id,
                quantity=requested_item.quantity,
            )

            db.add(return_item)

            response_items.append(
                {
                    "order_item_id": purchased_item.id,
                    "product_id": purchased_item.product_id,
                    "product_name": purchased_item.product_name,
                    "purchased_quantity": purchased_item.quantity,
                    "return_quantity": requested_item.quantity,
                }
            )

        # 10. Commit parent and child records in one transaction.
        db.commit()
        db.refresh(return_request)

        if background_tasks is not None:
            email_items = [
                {
                    "product_name": item["product_name"],
                    "quantity": item["return_quantity"],
                }
                for item in response_items
            ]
            to_email = getattr(current_customer, "email", None)
            customer_name = getattr(current_customer, "full_name", None)
            if to_email:
                background_tasks.add_task(
                    send_return_submitted_email_safe,
                    to_email=to_email,
                    customer_name=customer_name,
                    return_number=return_request.return_number,
                    order_number=order.order_number,
                    reason=return_request.reason,
                    items=email_items,
                )

            admin_email = (getattr(settings, "ADMIN_EMAIL", "") or "").strip()
            if admin_email:
                background_tasks.add_task(
                    send_admin_return_notification_email_safe,
                    to_email=admin_email,
                    customer_name=customer_name,
                    customer_email=to_email,
                    return_number=return_request.return_number,
                    order_number=order.order_number,
                    reason=return_request.reason,
                    comments=return_request.comments,
                    items=email_items,
                )

        return {
            "message": "Return request submitted successfully.",
            "return_id": return_request.id,
            "return_number": return_request.return_number,
            "order_id": order.id,
            "order_number": order.order_number,
            "reason": return_request.reason,
            "comments": return_request.comments,
            "return_status": return_request.return_status,
            "items": response_items,
            "created_at": return_request.created_at,
        }

    except Exception:
        db.rollback()
        raise


# ---------------------------------------------------------
# 9. VIEW CUSTOMER RETURN REQUESTS
# ---------------------------------------------------------


@router.get("/returns")
def get_customer_return_requests(
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    return_requests = (
        db.query(ReturnRequest)
        .options(
            joinedload(ReturnRequest.order),
            joinedload(ReturnRequest.items).joinedload(ReturnItem.order_item),
        )
        .filter(ReturnRequest.customer_id == current_customer.id)
        .order_by(ReturnRequest.created_at.desc())
        .all()
    )

    return {
        "total": len(return_requests),
        "returns": [
            {
                "return_id": req.id,
                "return_number": req.return_number,
                "order_id": req.order_id,
                "order_number": req.order.order_number if req.order else None,
                "reason": req.reason,
                "comments": req.comments,
                "admin_note": req.admin_note,
                "return_status": req.return_status,
                "inspection_status": req.inspection_status,
                "restocked_at": req.restocked_at,
                "items": [
                    {
                        "order_item_id": item.order_item_id,
                        "product_id": (
                            item.order_item.product_id if item.order_item else None
                        ),
                        "product_name": (
                            item.order_item.product_name if item.order_item else None
                        ),
                        "quantity": item.quantity,
                    }
                    for item in (req.items or [])
                ],
                "created_at": req.created_at,
                "updated_at": req.updated_at,
            }
            for req in return_requests
        ],
    }


# ---------------------------------------------------------
# 10. VIEW SINGLE CUSTOMER RETURN REQUEST
# ---------------------------------------------------------


@router.get("/returns/{return_number}")
def get_customer_return_request(
    return_number: str,
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    return_request = (
        db.query(ReturnRequest)
        .filter(
            ReturnRequest.return_number == return_number,
            ReturnRequest.customer_id == current_customer.id,
        )
        .first()
    )

    if return_request is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Return request not found.",
        )

    return {
        "return_id": return_request.id,
        "return_number": return_request.return_number,
        "order_id": return_request.order_id,
        "reason": return_request.reason,
        "comments": return_request.comments,
        "return_status": return_request.return_status,
        "created_at": return_request.created_at,
        "updated_at": return_request.updated_at,
    }


# ---------------------------------------------------------
# 11. CUSTOMER REFUND HISTORY
# ---------------------------------------------------------


@router.get("/refunds")
def get_customer_refunds(
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    refunds = (
        db.query(Refund)
        .filter(Refund.customer_id == current_customer.id)
        .order_by(Refund.created_at.desc())
        .all()
    )

    return {
        "total": len(refunds),
        "refunds": [
            {
                "refund_id": item.id,
                "refund_number": item.refund_number,
                "return_id": item.return_id,
                "order_id": item.order_id,
                "refund_amount": str(item.refund_amount),
                "refund_status": item.refund_status,
                "payment_reference": item.payment_reference,
                "admin_note": item.admin_note,
                "created_at": item.created_at,
                "updated_at": item.updated_at,
            }
            for item in refunds
        ],
    }


# ---------------------------------------------------------
# 12. CUSTOMER PRODUCT REVIEWS & RATINGS
# ---------------------------------------------------------


@router.get("/reviews")
def get_my_reviews(
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    reviews = get_customer_reviews_list(db, current_customer.id)
    return {
        "total": len(reviews),
        "reviews": reviews,
    }


@router.put("/products/{product_id}/review")
def upsert_product_review(
    product_id: str,
    payload: ProductReviewUpsert,
    current_customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    normalized_id = product_id.strip().upper()

    product = (
        db.query(Product)
        .filter(
            Product.product_id == normalized_id,
            Product.is_active.is_(True),
        )
        .first()
    )

    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found or currently unavailable.",
        )

    if not customer_has_purchased_product(db, current_customer.id, normalized_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only customers who have purchased this product can review or rate it.",
        )

    ensure_review_table(db)

    try:
        review = (
            db.query(ProductReview)
            .filter(
                ProductReview.product_id == normalized_id,
                ProductReview.customer_id == current_customer.id,
            )
            .with_for_update()
            .first()
        )

        is_update = review is not None
        if review is None:
            review = ProductReview(
                product_id=normalized_id,
                customer_id=current_customer.id,
                rating=payload.rating,
                review_text=payload.review_text,
            )
            db.add(review)
        else:
            review.rating = payload.rating
            review.review_text = payload.review_text

        db.commit()
        db.refresh(review)

        avg_rating, review_count = get_rating_summaries(db, [normalized_id]).get(
            normalized_id, (float(review.rating), 1)
        )

        return {
            "message": (
                "Review updated successfully."
                if is_update
                else "Review submitted successfully."
            ),
            "updated": is_update,
            "review": {
                "review_id": review.id,
                "product_id": review.product_id,
                "rating": review.rating,
                "review_text": review.review_text,
                "created_at": review.created_at,
                "updated_at": review.updated_at,
            },
            "average_rating": avg_rating,
            "review_count": review_count,
        }
    except Exception:
        db.rollback()
        raise
