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

    sleep_calls = []

    async def fast_sleep(seconds):
        sleep_calls.append(seconds)
        return None

    monkeypatch.setattr(mock_courier.asyncio, "sleep", fast_sleep)

    sent_payloads = []
    monkeypatch.setattr(
        mock_courier,
        "send_order_delivered_email_safe",
        lambda **kwargs: sent_payloads.append(kwargs) or True,
    )

    await mock_courier.simulate_delivery(55)

    assert len(sleep_calls) == 4
    assert sum(sleep_calls) == 120
    assert shipment.shipment_status == "delivered"
    assert order.order_status == "delivered"
    assert len(sent_payloads) == 1
    assert sent_payloads[0]["to_email"] == "buyer@example.com"
    assert sent_payloads[0]["order_number"] == "ORD-DELIVER01"
    assert sent_payloads[0]["tracking_number"] == "SIM-ORD-DELIVER01"
    assert sent_payloads[0]["items"][0]["product_name"] == "Wireless Mouse"


@pytest.mark.anyio
async def test_mock_courier_stops_when_order_is_cancelled(monkeypatch):
    mock_db = MagicMock()
    order = SimpleNamespace(
        order_number="ORD-CANCEL01",
        order_status="cancelled",
    )
    shipment = SimpleNamespace(
        id=56,
        tracking_number="SIM-ORD-CANCEL01",
        shipment_status="not_shipped",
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

    await mock_courier.simulate_delivery(56)

    assert shipment.shipment_status == "not_shipped"
    assert order.order_status == "cancelled"
    mock_db.commit.assert_not_called()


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


def _install_fake_smtp(monkeypatch):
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
    monkeypatch.setattr(email_service.settings, "SMTP_FROM_EMAIL", "admin@example.com")
    return sent_messages


def test_send_admin_order_notification_email_message(monkeypatch):
    sent_messages = _install_fake_smtp(monkeypatch)

    ok = email_service.send_admin_order_notification_email(
        to_email="admin@example.com",
        customer_name="Asha Rao",
        customer_email="buyer@example.com",
        order_id=101,
        order_number="ORD-PAY99",
        total_amount="2500.00",
        payment_method="simulated_online",
        payment_status="paid",
        payment_reference="PAY-ORD-PAY99",
        items=[{"product_name": "Bluetooth Speaker", "quantity": 1, "subtotal": "2500.00"}],
        tracking_number="SIM-ORD-PAY99",
    )

    assert ok is True
    assert len(sent_messages) == 1
    msg = sent_messages[0]
    assert msg["To"] == "admin@example.com"
    assert msg["From"] == "admin@example.com"
    assert "ORD-PAY99" in msg["Subject"]
    assert "PAY-ORD-PAY99" in msg["Subject"]
    body = msg.get_content()
    assert "Order ID: 101" in body
    assert "Payment Number / ID: PAY-ORD-PAY99" in body
    assert "Customer Email: buyer@example.com" in body
    assert "Bluetooth Speaker x 1" in body


def test_simulate_payment_success_queues_admin_alert(monkeypatch):
    monkeypatch.setattr(customer_routes.settings, "ADMIN_EMAIL", "admin@example.com")
    mock_db = MagicMock()
    order = SimpleNamespace(
        id=101,
        order_number="ORD-ONLINE99",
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

    assert result["payment_reference"] == "PAY-ORD-ONLINE99"
    admin_tasks = [
        t for t in background_tasks.tasks
        if t.func is customer_routes.send_admin_order_notification_email_safe
    ]
    assert len(admin_tasks) == 1
    assert admin_tasks[0].kwargs["to_email"] == "admin@example.com"
    assert admin_tasks[0].kwargs["payment_reference"] == "PAY-ORD-ONLINE99"
    assert admin_tasks[0].kwargs["order_id"] == 101
    assert admin_tasks[0].kwargs["customer_email"] == "buyer@example.com"


def test_send_return_decision_email_approved_and_rejected(monkeypatch):
    sent_messages = _install_fake_smtp(monkeypatch)

    assert email_service.send_return_decision_email(
        to_email="buyer@example.com",
        customer_name="Asha Rao",
        return_number="RET-1001",
        order_number="ORD-1001",
        decision="approved",
        reason="Defective product",
    ) is True

    assert email_service.send_return_decision_email(
        to_email="buyer@example.com",
        customer_name="Asha Rao",
        return_number="RET-1002",
        order_number="ORD-1002",
        decision="rejected",
        reason="Changed mind",
        admin_note="Return window expired.",
    ) is True

    assert len(sent_messages) == 2
    assert "Approved" in sent_messages[0]["Subject"]
    assert "RET-1001" in sent_messages[0]["Subject"]
    assert "approved" in sent_messages[0].get_content().lower()

    assert "Rejected" in sent_messages[1]["Subject"]
    assert "RET-1002" in sent_messages[1]["Subject"]
    assert "Return window expired." in sent_messages[1].get_content()


def test_admin_approve_and_reject_return_queue_customer_emails():
    def make_db(return_request):
        db = MagicMock()
        q = MagicMock()
        q.filter.return_value = q
        q.with_for_update.return_value = q
        q.first.return_value = return_request
        db.query.return_value = q
        return db

    req_approve = SimpleNamespace(
        id=10,
        return_number="RET-APP-1",
        return_status="pending_review",
        reason="Damaged item",
        admin_note=None,
        updated_at=datetime.now(UTC),
        customer=SimpleNamespace(email="buyer@example.com", full_name="Asha Rao"),
        order=SimpleNamespace(order_number="ORD-APP-1"),
    )
    bg1 = BackgroundTasks()
    res1 = admin_routes.approve_return_request(
        return_id=10,
        background_tasks=bg1,
        _="admin",
        db=make_db(req_approve),
    )
    assert res1["return_status"] == "approved"
    assert len(bg1.tasks) == 1
    assert bg1.tasks[0].func is admin_routes.send_return_decision_email_safe
    assert bg1.tasks[0].kwargs["to_email"] == "buyer@example.com"
    assert bg1.tasks[0].kwargs["decision"] == "approved"
    assert bg1.tasks[0].kwargs["return_number"] == "RET-APP-1"

    req_reject = SimpleNamespace(
        id=11,
        return_number="RET-REJ-1",
        return_status="pending_review",
        reason="Wrong item",
        admin_note=None,
        updated_at=datetime.now(UTC),
        customer=SimpleNamespace(email="buyer@example.com", full_name="Asha Rao"),
        order=SimpleNamespace(order_number="ORD-REJ-1"),
    )
    bg2 = BackgroundTasks()
    res2 = admin_routes.reject_return_request(
        return_id=11,
        request=admin_routes.AdminReturnRejectRequest(reason="Seal broken by user."),
        background_tasks=bg2,
        _="admin",
        db=make_db(req_reject),
    )
    assert res2["return_status"] == "rejected"
    assert len(bg2.tasks) == 1
    assert bg2.tasks[0].func is admin_routes.send_return_decision_email_safe
    assert bg2.tasks[0].kwargs["to_email"] == "buyer@example.com"
    assert bg2.tasks[0].kwargs["decision"] == "rejected"
    assert bg2.tasks[0].kwargs["admin_note"] == "Seal broken by user."


def test_otp_emails_print_to_terminal_and_send_email(monkeypatch, capsys):
    sent_messages = _install_fake_smtp(monkeypatch)

    assert email_service.send_otp_email("newuser@example.com", "482913") is True
    assert (
        email_service.send_password_reset_otp_email("user@example.com", "917304")
        is True
    )

    captured = capsys.readouterr().out
    assert "[OTP] Registration Verification | Email: newuser@example.com | OTP: 482913" in captured
    assert "[OTP] Password Reset | Email: user@example.com | OTP: 917304" in captured
    assert len(sent_messages) == 2
    assert sent_messages[0]["To"] == "newuser@example.com"
    assert "482913" in sent_messages[0].get_content()
    assert sent_messages[1]["To"] == "user@example.com"
    assert "917304" in sent_messages[1].get_content()


def test_return_submitted_and_refund_emails(monkeypatch):
    sent_messages = _install_fake_smtp(monkeypatch)

    assert email_service.send_return_submitted_email(
        to_email="buyer@example.com",
        customer_name="Asha Rao",
        return_number="RET-5001",
        order_number="ORD-5001",
        reason="Damaged product",
        items=[{"product_name": "Wireless Mouse", "quantity": 1}],
    ) is True

    assert email_service.send_admin_return_notification_email(
        to_email="admin@example.com",
        customer_name="Asha Rao",
        customer_email="buyer@example.com",
        return_number="RET-5001",
        order_number="ORD-5001",
        reason="Damaged product",
        comments="Corner cracked",
        items=[{"product_name": "Wireless Mouse", "quantity": 1}],
    ) is True

    assert email_service.send_refund_status_email(
        to_email="buyer@example.com",
        customer_name="Asha Rao",
        refund_number="REF-5001",
        refund_amount="799.00",
        refund_status="processed",
        order_number="ORD-5001",
        return_number="RET-5001",
        payment_reference="TXN-998877",
    ) is True

    assert len(sent_messages) == 3
    assert "RET-5001" in sent_messages[0]["Subject"]
    assert "Damaged product" in sent_messages[0].get_content()

    assert sent_messages[1]["To"] == "admin@example.com"
    assert "RET-5001" in sent_messages[1]["Subject"]
    assert "buyer@example.com" in sent_messages[1].get_content()

    assert "Refund Processed (REF-5001)" in sent_messages[2]["Subject"]
    assert "TXN-998877" in sent_messages[2].get_content()
    assert "Rs. 799.00" in sent_messages[2].get_content()


def test_create_return_request_and_process_refund_queue_emails(monkeypatch):
    from app.models.return_request import ReturnRequest
    from app.schemas.return_request import ReturnRequestCreate

    monkeypatch.setattr(customer_routes.settings, "ADMIN_EMAIL", "admin@example.com")

    order = SimpleNamespace(
        id=101,
        customer_id=7,
        order_number="ORD-RET-77",
        order_status="delivered",
    )
    order_item = SimpleNamespace(
        id=10,
        order_id=101,
        product_id="ACC-1002",
        product_name="Wireless Mouse",
        quantity=1,
    )

    def make_q(first=None, all_items=None):
        q = MagicMock()
        q.filter.return_value = q
        q.with_for_update.return_value = q
        q.order_by.return_value = q
        q.join.return_value = q
        q.first.return_value = first
        q.all.return_value = all_items or []
        return q

    db_ret = MagicMock()
    db_ret.query.side_effect = [
        make_q(first=order),
        make_q(first=None),
        make_q(all_items=[order_item]),
        make_q(all_items=[]),
    ]
    added = []
    db_ret.add.side_effect = added.append
    db_ret.flush.side_effect = lambda: [
        setattr(o, "id", 501) for o in added if isinstance(o, ReturnRequest) and o.id is None
    ]

    bg_ret = BackgroundTasks()
    customer = SimpleNamespace(id=7, email="buyer@example.com", full_name="Asha Rao")
    customer_routes.create_return_request(
        order_id=101,
        request=ReturnRequestCreate(
            reason="Defective",
            comments="Left button stuck",
            items=[{"order_item_id": 10, "quantity": 1}],
        ),
        background_tasks=bg_ret,
        current_customer=customer,
        db=db_ret,
    )

    funcs = [t.func for t in bg_ret.tasks]
    assert customer_routes.send_return_submitted_email_safe in funcs
    assert customer_routes.send_admin_return_notification_email_safe in funcs

    # Test process_refund queues customer refund email
    refund = SimpleNamespace(
        id=80,
        refund_number="REF-80",
        return_id=501,
        order_id=101,
        customer_id=7,
        refund_amount=Decimal("799.00"),
        refund_status="pending",
        payment_reference=None,
        admin_note=None,
    )
    paid_order = SimpleNamespace(id=101, order_number="ORD-RET-77", payment_status="paid")
    ret_obj = SimpleNamespace(id=501, return_number="RET-501")

    db_ref = MagicMock()
    db_ref.query.side_effect = [
        make_q(first=refund),
        make_q(first=paid_order),
        make_q(first=customer),
        make_q(first=ret_obj),
    ]
    bg_ref = BackgroundTasks()
    res_ref = admin_routes.process_refund(
        refund_id=80,
        payment_reference="UTR-12345",
        background_tasks=bg_ref,
        _="admin",
        db=db_ref,
    )
    assert res_ref["refund_status"] == "processed"
    assert len(bg_ref.tasks) == 1
    assert bg_ref.tasks[0].func is admin_routes.send_refund_status_email_safe
    assert bg_ref.tasks[0].kwargs["to_email"] == "buyer@example.com"
    assert bg_ref.tasks[0].kwargs["payment_reference"] == "UTR-12345"
