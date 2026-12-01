from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import MagicMock

from fastapi import BackgroundTasks

from app.api.routes import admin_routes, customer_routes
from app.models import Order, Shipment
from app.models.shipment_event import ShipmentEvent
from app.schemas.order import OrderCreate
from app.schemas.payment import SimulatedPaymentRequest
from app.schemas.shipment import ShipmentStatusUpdate


def test_cod_order_queues_confirmation_email_and_auto_delivery(monkeypatch):
    mock_db = MagicMock()
    query = mock_db.query.return_value
    query.filter.return_value = query
    query.order_by.return_value = query
    query.with_for_update.return_value = query

    product = SimpleNamespace(
        product_id="MOB-1001",
        product_name="Samsung Mobile",
        price=Decimal("15000.00"),
        stock_quantity=5,
        is_active=True,
    )
    query.all.return_value = [product]

    created_shipments = []

    def add_side_effect(obj):
        if isinstance(obj, Order):
            obj.id = 101
            obj.order_status = "processing"
            obj.payment_status = "pending"
        elif isinstance(obj, Shipment):
            obj.id = 55
            created_shipments.append(obj)

    mock_db.add.side_effect = add_side_effect
    monkeypatch.setattr(
        customer_routes,
        "uuid4",
        lambda: SimpleNamespace(hex="MANUAL1234567890"),
    )

    background_tasks = BackgroundTasks()
    customer = SimpleNamespace(
        id=7,
        email="buyer@example.com",
        full_name="Asha Rao",
    )

    result = customer_routes.create_customer_order(
        order_data=OrderCreate(
            payment_method="cod",
            items=[{"product_id": "MOB-1001", "quantity": 1}],
        ),
        background_tasks=background_tasks,
        current_customer=customer,
        db=mock_db,
    )

    assert result["order_status"] == "processing"
    assert len(created_shipments) == 1
    assert created_shipments[0].shipment_status == "not_shipped"
    task_funcs = [t.func for t in background_tasks.tasks]
    assert customer_routes.send_order_confirmation_email_safe in task_funcs
    assert customer_routes.simulate_delivery in task_funcs
    delivery_tasks = [t for t in background_tasks.tasks if t.func is customer_routes.simulate_delivery]
    assert delivery_tasks[0].args == (55,)


def test_online_payment_queues_confirmation_email_and_auto_delivery():
    mock_db = MagicMock()
    order = SimpleNamespace(
        id=101,
        order_number="ORD-ONL-MANUAL",
        customer_id=7,
        order_status="processing",
        payment_status="pending",
        payment_method="simulated_online",
        total_amount=Decimal("2500.00"),
        items=[
            SimpleNamespace(
                product_name="Bluetooth Speaker",
                quantity=1,
                unit_price=Decimal("2500.00"),
            )
        ],
    )

    order_query = MagicMock()
    order_query.filter.return_value = order_query
    order_query.with_for_update.return_value = order_query
    order_query.first.return_value = order

    shipment_query = MagicMock()
    shipment_query.filter.return_value = shipment_query
    shipment_query.first.return_value = None

    mock_db.query.side_effect = [order_query, shipment_query]

    background_tasks = BackgroundTasks()
    customer = SimpleNamespace(
        id=7,
        email="buyer@example.com",
        full_name="Asha Rao",
    )

    result = customer_routes.simulate_customer_payment(
        order_id=101,
        payment_data=SimulatedPaymentRequest(outcome="success"),
        background_tasks=background_tasks,
        current_customer=customer,
        db=mock_db,
    )

    assert result["order_status"] == "processing"
    assert result["shipment_status"] == "not_shipped"
    task_funcs = [t.func for t in background_tasks.tasks]
    assert customer_routes.send_order_confirmation_email_safe in task_funcs
    assert customer_routes.simulate_delivery in task_funcs


def test_admin_manual_shipment_progression_shipped_in_transit_delivered():
    order = SimpleNamespace(
        id=101,
        order_number="ORD-STEP-1",
        order_status="processing",
        customer=SimpleNamespace(
            email="buyer@example.com",
            full_name="Asha Rao",
        ),
        items=[
            SimpleNamespace(
                product_name="Wireless Mouse",
                quantity=1,
                unit_price=Decimal("799.00"),
            )
        ],
    )
    shipment = SimpleNamespace(
        id=88,
        order_id=101,
        tracking_number="SIM-ORD-STEP-1",
        shipment_status="not_shipped",
        shipped_at=None,
        delivered_at=None,
    )

    def make_db():
        db = MagicMock()
        s_q = MagicMock()
        s_q.filter.return_value = s_q
        s_q.with_for_update.return_value = s_q
        s_q.first.return_value = shipment
        o_q = MagicMock()
        o_q.filter.return_value = o_q
        o_q.with_for_update.return_value = o_q
        o_q.first.return_value = order
        db.query.side_effect = [s_q, o_q]
        return db

    # 1. Admin marks Shipped
    db1 = make_db()
    bg1 = BackgroundTasks()
    res1 = admin_routes.update_shipment_status(
        shipment_id=88,
        status_data=ShipmentStatusUpdate(shipment_status="shipped"),
        background_tasks=bg1,
        _="admin",
        db=db1,
    )
    assert res1["shipment_status"] == "shipped"
    assert res1["order_status"] == "shipped"
    assert len(bg1.tasks) == 0
    events1 = [c.args[0] for c in db1.add.call_args_list if isinstance(c.args[0], ShipmentEvent)]
    assert len(events1) == 1 and events1[0].status == "shipped"

    # 2. Admin marks In Transit
    db2 = make_db()
    bg2 = BackgroundTasks()
    res2 = admin_routes.update_shipment_status(
        shipment_id=88,
        status_data=ShipmentStatusUpdate(shipment_status="in_transit"),
        background_tasks=bg2,
        _="admin",
        db=db2,
    )
    assert res2["shipment_status"] == "in_transit"
    assert res2["order_status"] == "shipped"
    assert len(bg2.tasks) == 0
    events2 = [c.args[0] for c in db2.add.call_args_list if isinstance(c.args[0], ShipmentEvent)]
    assert len(events2) == 1 and events2[0].status == "in_transit"

    # 3. Admin marks Delivered directly from In Transit
    db3 = make_db()
    bg3 = BackgroundTasks()
    res3 = admin_routes.update_shipment_status(
        shipment_id=88,
        status_data=ShipmentStatusUpdate(shipment_status="delivered"),
        background_tasks=bg3,
        _="admin",
        db=db3,
    )
    assert res3["shipment_status"] == "delivered"
    assert res3["order_status"] == "delivered"
    assert len(bg3.tasks) == 1
    assert bg3.tasks[0].func is admin_routes.send_order_delivered_email_safe
    events3 = [c.args[0] for c in db3.add.call_args_list if isinstance(c.args[0], ShipmentEvent)]
    assert len(events3) == 1 and events3[0].status == "delivered"
