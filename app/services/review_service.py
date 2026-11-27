# app/services/review_service.py

from sqlalchemy import func
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, joinedload

from app.models import Customer, Order, OrderItem, Product, ProductReview

_review_table_verified = False


def ensure_review_table(db: Session) -> None:
    """Create the product_reviews table if it does not yet exist on a real DB engine."""
    global _review_table_verified
    if _review_table_verified:
        return

    try:
        bind = db.get_bind()
    except Exception:
        return

    if isinstance(bind, Engine):
        ProductReview.__table__.create(bind=bind, checkfirst=True)
        _review_table_verified = True


def get_rating_summaries(
    db: Session,
    product_ids: list[str],
) -> dict[str, tuple[float | None, int]]:
    """Return {product_id: (average_rating, review_count)} for the given products."""
    if not product_ids:
        return {}

    ensure_review_table(db)

    rows = (
        db.query(
            ProductReview.product_id,
            func.avg(ProductReview.rating),
            func.count(ProductReview.id),
        )
        .filter(ProductReview.product_id.in_(product_ids))
        .group_by(ProductReview.product_id)
        .all()
    )

    summaries: dict[str, tuple[float | None, int]] = {}
    for prod_id, avg_val, count_val in rows:
        count_int = int(count_val or 0)
        avg_float = round(float(avg_val), 1) if avg_val is not None and count_int > 0 else None
        summaries[prod_id] = (avg_float, count_int)
    return summaries


def serialize_product_with_rating(
    product: Product,
    summary: tuple[float | None, int] | None = None,
) -> dict:
    """Build a dict matching ProductResponse with rating summary fields."""
    avg_rating, review_count = summary if summary else (None, 0)
    return {
        "id": product.id,
        "product_id": product.product_id,
        "product_name": product.product_name,
        "description": product.description,
        "category": product.category,
        "price": product.price,
        "stock_quantity": product.stock_quantity,
        "is_active": product.is_active,
        "average_rating": avg_rating,
        "review_count": review_count,
        "created_at": product.created_at,
        "updated_at": product.updated_at,
    }


def customer_has_purchased_product(
    db: Session,
    customer_id: int,
    product_id: str,
) -> bool:
    """Return True if the customer has a non-cancelled order containing product_id."""
    match = (
        db.query(OrderItem.id)
        .join(Order, OrderItem.order_id == Order.id)
        .filter(
            Order.customer_id == customer_id,
            Order.order_status != "cancelled",
            OrderItem.product_id == product_id,
        )
        .first()
    )
    return match is not None


def get_product_reviews_payload(
    db: Session,
    product_id: str,
) -> dict:
    """Return all reviews and summary stats for a product."""
    ensure_review_table(db)

    reviews = (
        db.query(ProductReview)
        .options(joinedload(ProductReview.customer))
        .filter(ProductReview.product_id == product_id)
        .order_by(ProductReview.updated_at.desc(), ProductReview.id.desc())
        .all()
    )

    summary = get_rating_summaries(db, [product_id]).get(product_id, (None, 0))

    return {
        "product_id": product_id,
        "average_rating": summary[0],
        "review_count": summary[1],
        "reviews": [
            {
                "review_id": rev.id,
                "product_id": rev.product_id,
                "customer_id": rev.customer_id,
                "customer_name": (
                    rev.customer.full_name
                    if rev.customer and isinstance(rev.customer, Customer)
                    else getattr(rev.customer, "full_name", None) or "Verified Buyer"
                ),
                "rating": rev.rating,
                "review_text": rev.review_text,
                "verified_purchase": True,
                "created_at": rev.created_at,
                "updated_at": rev.updated_at,
            }
            for rev in reviews
        ],
    }


def get_customer_reviews_list(
    db: Session,
    customer_id: int,
) -> list[dict]:
    """Return all reviews submitted by one authenticated customer."""
    ensure_review_table(db)

    reviews = (
        db.query(ProductReview)
        .filter(ProductReview.customer_id == customer_id)
        .order_by(ProductReview.updated_at.desc(), ProductReview.id.desc())
        .all()
    )

    return [
        {
            "review_id": rev.id,
            "product_id": rev.product_id,
            "rating": rev.rating,
            "review_text": rev.review_text,
            "created_at": rev.created_at,
            "updated_at": rev.updated_at,
        }
        for rev in reviews
    ]
