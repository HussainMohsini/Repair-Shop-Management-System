from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class InvoiceItemIn(BaseModel):
    kind: str = Field(pattern="^(service|product|labor|other)$")
    ref_id: int | None = None  # catalog id; snapshot taken server-side
    description: str = Field(min_length=1, max_length=500)
    quantity: Decimal = Field(default=Decimal("1"), gt=0)
    unit_price: Decimal = Field(ge=0)
    discount: Decimal = Field(default=Decimal("0"), ge=0)
    tax_percent: Decimal = Field(default=Decimal("0"), ge=0, le=100)


class InvoiceIn(BaseModel):
    customer_id: int
    repair_order_id: int | None = None
    currency: str = Field(default="AFN", min_length=3, max_length=3)
    issue_date: date | None = None
    due_date: date | None = None
    items: list[InvoiceItemIn] = Field(min_length=1)
    discount: Decimal = Field(default=Decimal("0"), ge=0)  # invoice-level
    notes: str | None = Field(default=None, max_length=2000)


class InvoiceUpdateIn(BaseModel):
    due_date: date | None = None
    items: list[InvoiceItemIn] | None = Field(default=None, min_length=1)
    discount: Decimal | None = Field(default=None, ge=0)
    notes: str | None = Field(default=None, max_length=2000)


class PaymentIn(BaseModel):
    invoice_id: int
    amount: Decimal = Field(gt=0)
    currency: str = Field(min_length=3, max_length=3)
    payment_method_id: int | None = None
    reference: str | None = Field(default=None, max_length=120)
    paid_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=1000)
    idempotency_key: str | None = Field(default=None, max_length=80)


class ExpenseIn(BaseModel):
    category_id: int | None = None
    description: str = Field(min_length=1, max_length=1000)
    amount: Decimal = Field(gt=0)
    currency: str = Field(min_length=3, max_length=3)
    expense_date: date | None = None
    payee: str | None = Field(default=None, max_length=200)
    supplier_id: int | None = None
    payment_method_id: int | None = None
    reference: str | None = Field(default=None, max_length=120)


class ExpenseUpdateIn(BaseModel):
    category_id: int | None = None
    description: str | None = Field(default=None, min_length=1, max_length=1000)
    amount: Decimal | None = Field(default=None, gt=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    expense_date: date | None = None
    payee: str | None = Field(default=None, max_length=200)
    supplier_id: int | None = None
    payment_method_id: int | None = None
    reference: str | None = Field(default=None, max_length=120)


class ReverseIn(BaseModel):
    reason: str = Field(min_length=1, max_length=1000)
