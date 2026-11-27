from datetime import UTC, datetime
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import BackgroundTasks

from app.api.routes import admin_routes, customer_routes
from app.models import Order
from app.schemas.order import OrderCreate
from app.schemas.payment import SimulatedPaymentRequest
from app.schemas.shipment import ShipmentStatusUpdate
from app.services import email_service, mock_courier


def test_send_order_confirmation_email_sends_expected_message(monkeypatch):
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=20):
            self.host = host
            self.port = port
            self.timeout = timeout

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            pass

        def starttls(self):
            pass

        def login(self, username, password):
            self.username = username

        def send_message(self, message):
            sent_messages.append(message)

    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(email_service.settings, "SMTP_HOST", "smtp.example.com")
    monkeypatch.setattr(email_service.settings, "SMTP_PORT", 587)
    monkeypatch.setattr(email_service.settings, "SMTP_USERNAME", "user@example.com")
    monkeypatch.setattr(email_service.settings, "SMTP_PASSWORD", "secret")
    monkeypatch.setattr(email_service.settings, "SMTP_FROM_EMAIL", "store@example.com")

    ok = email_service.send_order_confirmation_email(
        to_email="buyer@example.com",
        customer_name="Asha Rao",
        order_number="ORD-123456",
        total_amount="1500.00",
        payment_method="cod",
        payment_status="pending",
        items=[{"product_name": "Cotton Kurta", "quantity": 2, "subtotal": "1500.00"}],
        tracking_number="SIM-ORD-123456",
    )

    assert ok is True
    assert len(sent_messages) == 1
    msg = sent_messages[0]
    assert msg["To"] == "buyer@example.com"
    assert msg["From"] == "store@example.com"
    assert "ORD-123456" in msg["Subject"]
    body = msg.get_content()
    assert "Asha Rao" in body
    assert "Cotton Kurta x 2" in body
    assert "Cash on Delivery (COD)" in body
    assert "SIM-ORD-123456" in body
    assert "Rs. 1500.00" in body


def test_send_order_delivered_email_sends_expected_message(monkeypatch):
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=20):
            pass

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            pass

        def starttls(self):
            pass

        def login(self, username, password):
            pass

        def send_message(self, message):
            sent_messages.append(message)

    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(email_service.settings, "SMTP_HOST", "smtp.example.com")
    monkeypatch.setattr(email_service.settings, "SMTP_PORT", 587)
    monkeypatch.setattr(email_service.settings, "SMTP_USERNAME", "user@example.com")
    monkeypatch.setattr(email_service.settings, "SMTP_PASSWORD", "secret")
    monkeypatch.setattr(email_service.settings, "SMTP_FROM_EMAIL", "store@example.com")

    delivered_at = datetime(2026, 11, 27, 6, 0, 0, tzinfo=UTC)
    ok = email_service.send_order_delivered_email(
        to_email="buyer@example.com",
        customer_name="Asha Rao",
        order_number="ORD-123456",
        items=[{"product_name": "Cotton Kurta", "quantity": 2, "subtotal": "1500.00"}],
        tracking_number="SIM-ORD-123456",
        delivered_at=delivered_at,
    )

    assert ok is True
    assert len(sent_messages) == 1
    msg = sent_messages[0]
    assert msg["To"] == "buyer@example.com"
    assert "Delivered" in msg["Subject"]
    assert "ORD-123456" in msg["Subject"]
    body = msg.get_content()
    assert "Your product has been delivered." in body
    assert "Cotton Kurta x 2" in body
    assert "SIM-ORD-123456" in body
    assert "2026-11-27 06:00:00 UTC" in body


def test_safe_email_wrappers_do_not_raise_on_failure(monkeypatch):
    assert email_service.send_order_confirmation_email_safe(
        to_email="",
        customer_name="Asha",
        order_number="ORD-1",
        total_amount="100.00",
        payment_method="cod",
        payment_status="pending",
    ) is False

    def boom(**kwargs):
        raise RuntimeError("SMTP down")

    monkeypatch.setattr(email_service, "send_order_delivered_email", boom)

    assert email_service.send_order_delivered_email_safe(
        to_email="buyer@example.com",
        customer_name="Asha",
        order_number="ORD-1",
    ) is False


def test_create_cod_order_queues_confirmation_email(monkeypatch):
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

    def add_side_effect(obj):
        if isinstance(obj, Order):
            obj.id = 101
            obj.order_status = "processing"
            obj.payment_status = "pending"

    mock_db.add.side_effect = add_side_effect
    monkeypatch.setattr(
        customer_routes,
        "uuid4",
        lambda: SimpleNamespace(hex="ABCDEF1234567890"),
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

    assert result["order_number"] == "ORD-ABCDEF123456"
    email_tasks = [
        t for t in background_tasks.tasks
        if t.func is customer_routes.send_order_confirmation_email_safe
    ]
    assert len(email_tasks) == 1
    assert email_tasks[0].kwargs["to_email"] == "buyer@example.com"
    assert email_tasks[0].kwargs["order_number"] == "ORD-ABCDEF123456"
    assert email_tasks[0].kwargs["tracking_number"] == "SIM-ORD-ABCDEF123456"


def test_create_online_order_waits_for_payment_before_email(monkeypatch):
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

    def add_side_effect(obj):
        if isinstance(obj, Order):
            obj.id = 101
            obj.order_status = "processing"
            obj.payment_status = "pending"

    mock_db.add.side_effect = add_side_effect

    background_tasks = BackgroundTasks()
    customer = SimpleNamespace(
        id=7,
        email="buyer@example.com",
        full_name="Asha Rao",
    )

    customer_routes.create_customer_order(
        order_data=OrderCreate(
            payment_method="simulated_online",
            items=[{"product_id": "MOB-1001", "quantity": 1}],
        ),
        background_tasks=background_tasks,
        current_customer=customer,
        db=mock_db,
    )

    email_tasks = [
        t for t in background_tasks.tasks
        if t.func is customer_routes.send_order_confirmation_email_safe
    ]
    assert len(email_tasks) == 0


def test_simulate_payment_success_queues_confirmation_email():
    mock_db = MagicMock()
    order = SimpleNamespace(
        id=101,
        order_number="ORD-ONLINE01",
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

    assert result["payment_result"] == "success"
    email_tasks = [
        t for t in background_tasks.tasks
        if t.func is customer_routes.send_order_confirmation_email_safe
    ]
    assert len(email_tasks) == 1
    assert email_tasks[0].kwargs["to_email"] == "buyer@example.com"
    assert email_tasks[0].kwargs["order_number"] == "ORD-ONLINE01"
    assert email_tasks[0].kwargs["payment_status"] == "paid"
    assert email_tasks[0].kwargs["tracking_number"] == "SIM-ORD-ONLINE01"


@pytest.mark.anyio
async def test_mock_courier_sends_delivered_email_on_delivery(monkeypatch):
    mock_db = MagicMock()
    order = SimpleNamespace(
        order_number="ORD-DELIVER01",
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
        id=55,
        tracking_number="SIM-ORD-DELIVER01",
        shipment_status="not_shipped",
        shipped_at=None,
        delivered_at=None,
        order=order,
    )

    query = mock_db.query.return_value
    query.filter.return_value = query
    query.with_for_update.return_value = query
    query.first.return_value = shipment

    monkeypatch.setattr(mock_courier, "SessionLocal", lambda: mock_db)

    async def fast_sleep(_seconds):
        return None

    monkeypatch.setattr(mock_courier.asyncio, "sleep", fast_sleep)

    sent_payloads = []
    monkeypatch.setattr(
        mock_courier,
        "send_order_delivered_email_safe",
        lambda **kwargs: sent_payloads.append(kwargs) or True,
    )

    await mock_courier.simulate_delivery(55)

    assert shipment.shipment_status == "delivered"
    assert order.order_status == "delivered"
    assert len(sent_payloads) == 1
    assert sent_payloads[0]["to_email"] == "buyer@example.com"
    assert sent_payloads[0]["order_number"] == "ORD-DELIVER01"
    assert sent_payloads[0]["tracking_number"] == "SIM-ORD-DELIVER01"
    assert sent_payloads[0]["items"][0]["product_name"] == "Wireless Mouse"


def test_admin_mark_shipment_delivered_queues_delivery_email():
    mock_db = MagicMock()
    order = SimpleNamespace(
        id=101,
        order_number="ORD-ADMIN01",
        order_status="shipped",
        customer=SimpleNamespace(
            email="buyer@example.com",
            full_name="Asha Rao",
        ),
        items=[
            SimpleNamespace(
                product_name="USB-C Hub",
                quantity=1,
                unit_price=Decimal("1299.00"),
            )
        ],
    )
    shipment = SimpleNamespace(
        id=88,
        order_id=101,
        tracking_number="TRK-88",
        shipment_status="out_for_delivery",
        shipped_at=datetime.now(UTC),
        delivered_at=None,
    )

    shipment_query = MagicMock()
    shipment_query.filter.return_value = shipment_query
    shipment_query.with_for_update.return_value = shipment_query
    shipment_query.first.return_value = shipment

    order_query = MagicMock()
    order_query.filter.return_value = order_query
    order_query.with_for_update.return_value = order_query
    order_query.first.return_value = order

    mock_db.query.side_effect = [shipment_query, order_query]

    background_tasks = BackgroundTasks()
    result = admin_routes.update_shipment_status(
        shipment_id=88,
        status_data=ShipmentStatusUpdate(shipment_status="delivered"),
        background_tasks=background_tasks,
        _="admin",
        db=mock_db,
    )

    assert result["order_status"] == "delivered"
    assert result["shipment_status"] == "delivered"
    email_tasks = [
        t for t in background_tasks.tasks
        if t.func is admin_routes.send_order_delivered_email_safe
    ]
    assert len(email_tasks) == 1
    assert email_tasks[0].kwargs["to_email"] == "buyer@example.com"
    assert email_tasks[0].kwargs["order_number"] == "ORD-ADMIN01"
    assert email_tasks[0].kwargs["tracking_number"] == "TRK-88"
