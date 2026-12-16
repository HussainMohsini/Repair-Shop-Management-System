from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field


class PurchaseItemIn(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)
    unit_cost: Decimal = Field(ge=0)
    discount: Decimal = Field(default=Decimal("0"), ge=0)


class PurchaseIn(BaseModel):
    supplier_id: int
    purchase_date: date | None = None  # defaults to today
    currency: str = Field(default="AFN", min_length=3, max_length=3)
    items: list[PurchaseItemIn] = Field(min_length=1)
    other_charges: Decimal = Field(default=Decimal("0"), ge=0)
    discount: Decimal = Field(default=Decimal("0"), ge=0)
    notes: str | None = Field(default=None, max_length=2000)


class PurchaseUpdateIn(BaseModel):
    supplier_id: int | None = None
    purchase_date: date | None = None
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    items: list[PurchaseItemIn] | None = Field(default=None, min_length=1)
    other_charges: Decimal | None = Field(default=None, ge=0)
    discount: Decimal | None = Field(default=None, ge=0)
    notes: str | None = Field(default=None, max_length=2000)


class AdjustmentIn(BaseModel):
    """Manual stock adjustment — requires reason, actor, timestamp (SRS 15.3)."""
    product_id: int
    quantity: int  # signed; positive increases, negative decreases
    reason: str = Field(min_length=1, max_length=1000)
    idempotency_key: str | None = Field(default=None, max_length=80)


class ReceiveIn(BaseModel):
    """All-at-once receiving (partial receiving deferred, SRS 16.3/D)."""
    idempotency_key: str | None = Field(default=None, max_length=80)
    note: str | None = Field(default=None, max_length=500)


class ReversalIn(BaseModel):
    reason: str = Field(min_length=1, max_length=1000)
