# app/schemas/review.py

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ProductReviewUpsert(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: int = Field(ge=1, le=5)
    review_text: str | None = Field(default=None, max_length=2000)

    @field_validator("review_text")
    @classmethod
    def normalize_review_text(cls, value: str | None) -> str | None:
        if value is not None:
            cleaned = value.strip()
            return cleaned or None
        return value
