from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field

from app.schemas.crm import CustomerIn, DeviceIn


class RepairOrderIn(BaseModel):
    """Intake: select existing customer/device OR quick-add new ones (SRS 13.1)."""
    customer_id: int | None = None
    new_customer: CustomerIn | None = None
    device_id: int | None = None
    new_device: DeviceIn | None = None  # customer_id resolved server-side

    reported_problem: str = Field(min_length=1, max_length=4000)
    intake_condition: str | None = Field(default=None, max_length=2000)
    accessories: str | None = Field(default=None, max_length=1000)
    intake_notes: str | None = Field(default=None, max_length=2000)

    expected_completion: date | None = None
    estimated_cost: Decimal | None = Field(default=None, ge=0)
    estimate_currency: str | None = Field(default=None, min_length=3, max_length=3)
    assigned_to: int | None = None  # member_id
    custom_fields: dict | None = None


class RepairOrderUpdateIn(BaseModel):
    reported_problem: str | None = Field(default=None, min_length=1, max_length=4000)
    intake_condition: str | None = Field(default=None, max_length=2000)
    accessories: str | None = Field(default=None, max_length=1000)
    intake_notes: str | None = Field(default=None, max_length=2000)
    diagnosis: str | None = Field(default=None, max_length=4000)
    technical_notes: str | None = Field(default=None, max_length=4000)
    work_performed: str | None = Field(default=None, max_length=4000)
    testing_result: str | None = Field(default=None, max_length=2000)
    warranty_note: str | None = Field(default=None, max_length=1000)
    expected_completion: date | None = None
    estimated_cost: Decimal | None = Field(default=None, ge=0)
    estimate_currency: str | None = Field(default=None, min_length=3, max_length=3)
    estimate_approved: bool | None = None
    custom_fields: dict | None = None


class StatusChangeIn(BaseModel):
    status_id: int
    note: str | None = Field(default=None, max_length=1000)


class AssignIn(BaseModel):
    member_id: int
    note: str | None = Field(default=None, max_length=500)


class NoteIn(BaseModel):
    note: str = Field(min_length=1, max_length=2000)


class RepairServiceIn(BaseModel):
    service_id: int | None = None  # from catalog, else free-text line
    description: str | None = Field(default=None, max_length=500)
    quantity: Decimal = Field(default=Decimal("1"), gt=0)
    unit_price: Decimal = Field(ge=0)
    discount: Decimal = Field(default=Decimal("0"), ge=0)
    tax_percent: Decimal = Field(default=Decimal("0"), ge=0, le=100)


class RepairPartIn(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)
    unit_price: Decimal | None = Field(default=None, ge=0)  # defaults to product price
    idempotency_key: str | None = Field(default=None, max_length=80)


class DeliverIn(BaseModel):
    delivered_to: str | None = Field(default=None, max_length=200)
    note: str | None = Field(default=None, max_length=1000)
