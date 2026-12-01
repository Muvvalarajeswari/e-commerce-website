# app/services/email_service.py
import logging
import smtplib
from datetime import datetime
from decimal import Decimal
from email.message import EmailMessage

from app.config import settings

logger = logging.getLogger(__name__)


def _ensure_smtp_configured() -> None:
    """Validate that required SMTP settings are present."""
    if not all(
        [
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            settings.SMTP_USERNAME,
            settings.SMTP_PASSWORD,
            settings.SMTP_FROM_EMAIL,
        ]
    ):
        raise RuntimeError("SMTP configuration is incomplete.")


def _send_email(to_email: str, subject: str, body: str) -> bool:
    """Send a plain-text email using configured SMTP settings."""
    _ensure_smtp_configured()

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = to_email
    message.set_content(body)

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as server:
        server.ehlo()
        server.starttls()
        server.ehlo()
        server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        server.send_message(message)

    return True


def _format_order_items(items: list[dict] | None) -> str:
    """Format order line items for plain-text email bodies."""
    if not items:
        return "- Order items available in your Order Tracking page"

    lines: list[str] = []
    for item in items:
        name = item.get("product_name") or item.get("product_id") or "Product"
        quantity = item.get("quantity", 1)
        subtotal = item.get("subtotal")
        if subtotal is not None:
            lines.append(f"- {name} x {quantity} (Rs. {subtotal})")
        else:
            lines.append(f"- {name} x {quantity}")
    return "\n".join(lines)


def build_order_email_items(order_items) -> list[dict]:
    """Serialize ORM order items into plain dicts for email background tasks."""
    return [
        {
            "product_name": item.product_name,
            "quantity": item.quantity,
            "subtotal": str(item.unit_price * item.quantity),
        }
        for item in (order_items or [])
    ]


def _format_payment_method(payment_method: str | None) -> str:
    """Return a human-readable payment method label."""
    labels = {
        "cod": "Cash on Delivery (COD)",
        "simulated_online": "Online Payment",
    }
    if not payment_method:
        return "N/A"
    return labels.get(payment_method, str(payment_method))


def _log_otp_to_terminal(purpose: str, to_email: str, otp: str) -> None:
    """Print customer OTP details to the backend terminal alongside email delivery."""
    print(f"[OTP] {purpose} | Email: {to_email} | OTP: {otp}", flush=True)


def send_otp_email(to_email: str, otp: str) -> bool:
    """Send an email verification OTP using Gmail SMTP."""
    _log_otp_to_terminal("Registration Verification", to_email, otp)
    body = f"""
Hello,

Thank you for registering with our e-commerce platform.

Your email verification OTP is: {otp}

This OTP is valid for 5 minutes.

Please do not share this OTP with anyone.

If you did not request this verification, please ignore this email.

Regards,
E-commerce Support Team
"""
    return _send_email(
        to_email=to_email,
        subject="Verify Your Email - E-commerce Support",
        body=body,
    )


def send_password_reset_otp_email(to_email: str, otp: str) -> bool:
    """Send a password-reset OTP using Gmail SMTP."""
    _log_otp_to_terminal("Password Reset", to_email, otp)
    body = f"""
Hello,

We received a request to reset your e-commerce account password.

Your password reset OTP is: {otp}

This OTP is valid for 5 minutes.

Do not share this OTP with anyone.

If you did not request a password reset, please ignore this email.

Regards,
E-commerce Support Team
"""
    return _send_email(
        to_email=to_email,
        subject="Password Reset OTP - E-commerce Support",
        body=body,
    )


def send_order_confirmation_email(
    to_email: str,
    customer_name: str | None,
    order_number: str,
    total_amount: str | Decimal,
    payment_method: str,
    payment_status: str,
    items: list[dict] | None = None,
    tracking_number: str | None = None,
) -> bool:
    """Send an order confirmation email when a customer purchases a product."""
    greeting_name = (customer_name or "").strip() or "Customer"
    items_block = _format_order_items(items)
    tracking_line = (
        f"Tracking Number: {tracking_number}\n" if tracking_number else ""
    )

    body = f"""
Hello {greeting_name},

Thank you for your purchase! Your order has been confirmed.

Order Number: {order_number}
Payment Method: {_format_payment_method(payment_method)}
Payment Status: {payment_status}
{tracking_line}Total Amount: Rs. {total_amount}

Items Ordered:
{items_block}

We will send you another email once your product has been delivered.

Regards,
E-commerce Support Team
"""
    return _send_email(
        to_email=to_email,
        subject=f"Order Confirmed ({order_number}) - E-commerce Support",
        body=body,
    )


def send_order_delivered_email(
    to_email: str,
    customer_name: str | None,
    order_number: str,
    items: list[dict] | None = None,
    tracking_number: str | None = None,
    delivered_at: datetime | str | None = None,
) -> bool:
    """Send a delivery notification email when an order is delivered."""
    greeting_name = (customer_name or "").strip() or "Customer"
    items_block = _format_order_items(items)
    tracking_line = (
        f"Tracking Number: {tracking_number}\n" if tracking_number else ""
    )
    if isinstance(delivered_at, datetime):
        delivered_str = delivered_at.strftime("%Y-%m-%d %H:%M:%S UTC")
    elif delivered_at:
        delivered_str = str(delivered_at)
    else:
        delivered_str = ""
    delivered_line = (
        f"Delivered At: {delivered_str}\n" if delivered_str else ""
    )

    body = f"""
Hello {greeting_name},

Great news! Your product has been delivered.

Order Number: {order_number}
{tracking_line}{delivered_line}
Delivered Items:
{items_block}

Thank you for shopping with us! If you need any help with your order, please reach out through our support chat.

Regards,
E-commerce Support Team
"""
    return _send_email(
        to_email=to_email,
        subject=f"Product Delivered ({order_number}) - E-commerce Support",
        body=body,
    )


def _safe_send_email(
    recipient: str | None,
    email_label: str,
    reference: str | None,
    sender_fn,
) -> bool:
    """Run an email sender safely without letting SMTP failures break callers."""
    clean_recipient = (recipient or "").strip()
    if not clean_recipient:
        logger.warning("Skipping %s email: missing recipient email.", email_label)
        return False

    try:
        return sender_fn(clean_recipient)
    except Exception:
        logger.exception(
            "Failed to send %s email for %s to %s.",
            email_label,
            reference or "N/A",
            clean_recipient,
        )
        return False


def send_admin_order_notification_email(
    to_email: str,
    customer_name: str | None,
    customer_email: str | None,
    order_id: int | str,
    order_number: str,
    total_amount: str | Decimal,
    payment_method: str,
    payment_status: str,
    payment_reference: str | None = None,
    items: list[dict] | None = None,
    tracking_number: str | None = None,
) -> bool:
    """Notify the admin email when a customer places an order or completes payment."""
    buyer_name = (customer_name or "").strip() or "Customer"
    buyer_email = (customer_email or "").strip() or "N/A"
    items_block = _format_order_items(items)
    payment_ref = (
        payment_reference
        or (f"PAY-{order_number}" if str(payment_status).lower() == "paid" else f"COD-{order_number}")
    )
    tracking_line = (
        f"Tracking Number: {tracking_number}\n" if tracking_number else ""
    )

    body = f"""
Hello Admin,

A customer order / payment has been recorded.

Order ID: {order_id}
Order Number: {order_number}
Payment Number / ID: {payment_ref}
Payment Method: {_format_payment_method(payment_method)}
Payment Status: {payment_status}
{tracking_line}Total Amount: Rs. {total_amount}

Customer Name: {buyer_name}
Customer Email: {buyer_email}

Items Ordered:
{items_block}

Regards,
E-commerce Support System
"""
    status_tag = "Payment Received" if str(payment_status).lower() == "paid" else "New Order"
    return _send_email(
        to_email=to_email,
        subject=f"{status_tag} ({order_number} | {payment_ref}) - Admin Alert",
        body=body,
    )


def send_return_submitted_email(
    to_email: str,
    customer_name: str | None,
    return_number: str,
    order_number: str | None,
    reason: str | None = None,
    items: list[dict] | None = None,
) -> bool:
    """Confirm to the customer that their return request was submitted."""
    greeting_name = (customer_name or "").strip() or "Customer"
    order_line = f"Order Number: {order_number}\n" if order_number else ""
    reason_line = f"Reason: {reason}\n" if reason else ""
    items_block = _format_order_items(items)

    body = f"""
Hello {greeting_name},

We have received your return request and it is currently pending review.

Return Number: {return_number}
{order_line}{reason_line}
Items Requested for Return:
{items_block}

We will notify you by email once our team approves or rejects your return request.

Regards,
E-commerce Support Team
"""
    return _send_email(
        to_email=to_email,
        subject=f"Return Request Submitted ({return_number}) - E-commerce Support",
        body=body,
    )


def send_admin_return_notification_email(
    to_email: str,
    customer_name: str | None,
    customer_email: str | None,
    return_number: str,
    order_number: str | None,
    reason: str | None = None,
    comments: str | None = None,
    items: list[dict] | None = None,
) -> bool:
    """Notify the admin email when a customer submits a return request."""
    buyer_name = (customer_name or "").strip() or "Customer"
    buyer_email = (customer_email or "").strip() or "N/A"
    order_line = f"Order Number: {order_number}\n" if order_number else ""
    reason_line = f"Reason: {reason}\n" if reason else ""
    comments_line = f"Comments: {comments}\n" if comments else ""
    items_block = _format_order_items(items)

    body = f"""
Hello Admin,

A customer has submitted a return request.

Return Number: {return_number}
{order_line}{reason_line}{comments_line}
Customer Name: {buyer_name}
Customer Email: {buyer_email}

Returned Items:
{items_block}

Please review and approve or reject this return in the Admin Returns panel.

Regards,
E-commerce Support System
"""
    return _send_email(
        to_email=to_email,
        subject=f"New Return Request ({return_number}) - Admin Alert",
        body=body,
    )


def send_refund_status_email(
    to_email: str,
    customer_name: str | None,
    refund_number: str,
    refund_amount: str | Decimal,
    refund_status: str,
    order_number: str | None = None,
    return_number: str | None = None,
    payment_reference: str | None = None,
    admin_note: str | None = None,
) -> bool:
    """Notify a customer when a refund is initiated, processed, or failed."""
    greeting_name = (customer_name or "").strip() or "Customer"
    status_norm = (refund_status or "").strip().lower()
    status_labels = {
        "pending": ("Initiated", "Your refund has been initiated and is pending processing."),
        "processed": ("Processed", "Great news! Your refund has been processed."),
        "failed": ("Failed", "Unfortunately, your refund could not be processed."),
    }
    status_label, summary_line = status_labels.get(
        status_norm,
        (status_norm.title() or "Updated", f"Your refund status is now: {status_norm}."),
    )

    order_line = f"Order Number: {order_number}\n" if order_number else ""
    return_line = f"Return Number: {return_number}\n" if return_number else ""
    ref_line = (
        f"Payment Reference / ID: {payment_reference}\n"
        if payment_reference and payment_reference.strip()
        else ""
    )
    note_line = (
        f"Note / Reason: {admin_note}\n"
        if admin_note and admin_note.strip()
        else ""
    )

    body = f"""
Hello {greeting_name},

{summary_line}

Refund Number: {refund_number}
Refund Status: {status_label}
Refund Amount: Rs. {refund_amount}
{order_line}{return_line}{ref_line}{note_line}
If you have any questions, please reach out through our support chat.

Regards,
E-commerce Support Team
"""
    return _send_email(
        to_email=to_email,
        subject=f"Refund {status_label} ({refund_number}) - E-commerce Support",
        body=body,
    )


def send_return_decision_email(
    to_email: str,
    customer_name: str | None,
    return_number: str,
    order_number: str | None,
    decision: str,
    reason: str | None = None,
    admin_note: str | None = None,
) -> bool:
    """Notify a customer when an admin approves or rejects their return request."""
    greeting_name = (customer_name or "").strip() or "Customer"
    normalized_decision = (decision or "").strip().lower()
    is_approved = normalized_decision == "approved"
    decision_label = "Approved" if is_approved else "Rejected"

    order_line = f"Order Number: {order_number}\n" if order_number else ""
    reason_line = f"Return Reason: {reason}\n" if reason else ""
    note_line = (
        f"Admin Note / Rejection Reason: {admin_note}\n"
        if admin_note and admin_note.strip()
        else ""
    )
    next_steps = (
        "Your return request has been accepted. Once the returned product is received "
        "and inspected, your refund will be initiated."
        if is_approved
        else "Unfortunately, your return request was rejected. Please review the reason "
        "above or contact support chat if you need further assistance."
    )

    body = f"""
Hello {greeting_name},

Your return request status has been updated to: {decision_label}.

Return Number: {return_number}
{order_line}{reason_line}{note_line}
{next_steps}

Regards,
E-commerce Support Team
"""
    return _send_email(
        to_email=to_email,
        subject=f"Return Request {decision_label} ({return_number}) - E-commerce Support",
        body=body,
    )


def send_order_confirmation_email_safe(**kwargs) -> bool:
    """Send order confirmation email without letting SMTP failures break callers."""
    return _safe_send_email(
        recipient=kwargs.get("to_email"),
        email_label="order confirmation",
        reference=kwargs.get("order_number"),
        sender_fn=lambda recipient: send_order_confirmation_email(
            **{**kwargs, "to_email": recipient}
        ),
    )


def send_order_delivered_email_safe(**kwargs) -> bool:
    """Send order delivered email without letting SMTP failures break callers."""
    return _safe_send_email(
        recipient=kwargs.get("to_email"),
        email_label="order delivered",
        reference=kwargs.get("order_number"),
        sender_fn=lambda recipient: send_order_delivered_email(
            **{**kwargs, "to_email": recipient}
        ),
    )


def send_admin_order_notification_email_safe(**kwargs) -> bool:
    """Send admin order/payment alert without letting SMTP failures break callers."""
    recipient = kwargs.get("to_email") or settings.ADMIN_EMAIL
    return _safe_send_email(
        recipient=recipient,
        email_label="admin order notification",
        reference=kwargs.get("order_number"),
        sender_fn=lambda clean_recipient: send_admin_order_notification_email(
            **{**kwargs, "to_email": clean_recipient}
        ),
    )


def send_return_decision_email_safe(**kwargs) -> bool:
    """Send return approve/reject email without letting SMTP failures break callers."""
    return _safe_send_email(
        recipient=kwargs.get("to_email"),
        email_label="return decision",
        reference=kwargs.get("return_number"),
        sender_fn=lambda recipient: send_return_decision_email(
            **{**kwargs, "to_email": recipient}
        ),
    )


def send_return_submitted_email_safe(**kwargs) -> bool:
    """Send return submitted email without letting SMTP failures break callers."""
    return _safe_send_email(
        recipient=kwargs.get("to_email"),
        email_label="return submitted",
        reference=kwargs.get("return_number"),
        sender_fn=lambda recipient: send_return_submitted_email(
            **{**kwargs, "to_email": recipient}
        ),
    )


def send_admin_return_notification_email_safe(**kwargs) -> bool:
    """Send admin return alert without letting SMTP failures break callers."""
    recipient = kwargs.get("to_email") or settings.ADMIN_EMAIL
    return _safe_send_email(
        recipient=recipient,
        email_label="admin return notification",
        reference=kwargs.get("return_number"),
        sender_fn=lambda clean_recipient: send_admin_return_notification_email(
            **{**kwargs, "to_email": clean_recipient}
        ),
    )


def send_refund_status_email_safe(**kwargs) -> bool:
    """Send refund status email without letting SMTP failures break callers."""
    return _safe_send_email(
        recipient=kwargs.get("to_email"),
        email_label="refund status",
        reference=kwargs.get("refund_number"),
        sender_fn=lambda recipient: send_refund_status_email(
            **{**kwargs, "to_email": recipient}
        ),
    )
