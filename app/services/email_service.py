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


def send_otp_email(to_email: str, otp: str) -> bool:
    """Send an email verification OTP using Gmail SMTP."""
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


def send_order_confirmation_email_safe(**kwargs) -> bool:
    """Send order confirmation email without letting SMTP failures break callers."""
    to_email = (kwargs.get("to_email") or "").strip()
    if not to_email:
        logger.warning("Skipping order confirmation email: missing recipient email.")
        return False

    try:
        return send_order_confirmation_email(**kwargs)
    except Exception:
        logger.exception(
            "Failed to send order confirmation email for order %s to %s.",
            kwargs.get("order_number"),
            to_email,
        )
        return False


def send_order_delivered_email_safe(**kwargs) -> bool:
    """Send order delivered email without letting SMTP failures break callers."""
    to_email = (kwargs.get("to_email") or "").strip()
    if not to_email:
        logger.warning("Skipping order delivered email: missing recipient email.")
        return False

    try:
        return send_order_delivered_email(**kwargs)
    except Exception:
        logger.exception(
            "Failed to send order delivered email for order %s to %s.",
            kwargs.get("order_number"),
            to_email,
        )
        return False
