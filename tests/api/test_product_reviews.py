from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from app.api.routes import customer_routes, product_routes
from app.schemas.review import ProductReviewUpsert


def test_upsert_product_review_rejects_missing_product():
    db = MagicMock()
    query = db.query.return_value
    query.filter.return_value = query
    query.first.return_value = None

    with pytest.raises(HTTPException) as exc_info:
        customer_routes.upsert_product_review(
            product_id="MOB-9999",
            payload=ProductReviewUpsert(rating=5, review_text="Great phone"),
            current_customer=SimpleNamespace(id=1),
            db=db,
        )

    assert exc_info.value.status_code == 404


def test_upsert_product_review_requires_purchase(monkeypatch):
    db = MagicMock()
    query = db.query.return_value
    query.filter.return_value = query
    query.first.return_value = SimpleNamespace(product_id="MOB-1001", is_active=True)

    monkeypatch.setattr(customer_routes, "customer_has_purchased_product", lambda *_: False)

    with pytest.raises(HTTPException) as exc_info:
        customer_routes.upsert_product_review(
            product_id="MOB-1001",
            payload=ProductReviewUpsert(rating=4, review_text="Good"),
            current_customer=SimpleNamespace(id=1),
            db=db,
        )

    assert exc_info.value.status_code == 403
    assert "purchased" in exc_info.value.detail.lower()


def test_upsert_product_review_create_and_update(monkeypatch):
    db = MagicMock()
    now = datetime.now(UTC)
    existing_review = SimpleNamespace(
        id=11,
        product_id="MOB-1001",
        customer_id=1,
        rating=3,
        review_text="Okay",
        created_at=now,
        updated_at=now,
    )

    product_query = MagicMock()
    product_query.filter.return_value = product_query
    product_query.first.return_value = SimpleNamespace(product_id="MOB-1001", is_active=True)

    review_query = MagicMock()
    review_query.filter.return_value = review_query
    review_query.with_for_update.return_value = review_query
    review_query.first.return_value = existing_review

    db.query.side_effect = [product_query, review_query]

    monkeypatch.setattr(customer_routes, "customer_has_purchased_product", lambda *_: True)
    monkeypatch.setattr(customer_routes, "ensure_review_table", lambda *_: None)
    monkeypatch.setattr(
        customer_routes,
        "get_rating_summaries",
        lambda *_: {"MOB-1001": (5.0, 1)},
    )

    res = customer_routes.upsert_product_review(
        product_id="mob-1001",
        payload=ProductReviewUpsert(rating=5, review_text="  Excellent after update!  "),
        current_customer=SimpleNamespace(id=1),
        db=db,
    )

    assert res["updated"] is True
    assert res["message"] == "Review updated successfully."
    assert existing_review.rating == 5
    assert existing_review.review_text == "Excellent after update!"
    assert res["average_rating"] == 5.0
    assert res["review_count"] == 1
    db.commit.assert_called_once()


def test_list_product_reviews_returns_payload(monkeypatch):
    db = MagicMock()
    query = db.query.return_value
    query.filter.return_value = query
    query.first.return_value = SimpleNamespace(product_id="MOB-1001", is_active=True)

    expected = {
        "product_id": "MOB-1001",
        "average_rating": 4.5,
        "review_count": 2,
        "reviews": [],
    }
    monkeypatch.setattr(product_routes, "get_product_reviews_payload", lambda *_: expected)

    res = product_routes.list_product_reviews(product_id="mob-1001", db=db)
    assert res == expected
