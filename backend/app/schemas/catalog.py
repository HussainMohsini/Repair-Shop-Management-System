from decimal import Decimal

from pydantic import BaseModel, Field


class MasterDataIn(BaseModel):
    """Generic master-data option (SRS 9.2). Stable code + localized labels."""
    code: str | None = Field(default=None, max_length=60)
    label_en: str = Field(min_length=1, max_length=200)
    label_fa: str | None = Field(default=None, max_length=200)
    sort_order: int = 0
    # dependent fields (device_models -> brand/category; services -> category)
    parent_id: int | None = None
    extra: dict | None = None


class MasterDataUpdateIn(BaseModel):
    label_en: str | None = Field(default=None, min_length=1, max_length=200)
    label_fa: str | None = Field(default=None, max_length=200)
    sort_order: int | None = None
    is_active: bool | None = None
    parent_id: int | None = None
    extra: dict | None = None


class ServiceIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    code: str | None = Field(default=None, max_length=60)
    description: str | None = Field(default=None, max_length=2000)
    category_id: int | None = None
    default_price: Decimal = Field(default=Decimal("0"), ge=0)
    currency: str = Field(default="AFN", min_length=3, max_length=3)
    estimated_minutes: int | None = Field(default=None, ge=0)


class ServiceUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    code: str | None = Field(default=None, max_length=60)
    description: str | None = Field(default=None, max_length=2000)
    category_id: int | None = None
    default_price: Decimal | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    estimated_minutes: int | None = Field(default=None, ge=0)
    is_active: bool | None = None


class ProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    sku: str | None = Field(default=None, max_length=80)
    barcode: str | None = Field(default=None, max_length=80)
    category_id: int | None = None
    description: str | None = Field(default=None, max_length=2000)
    unit: str = Field(default="piece", max_length=40)
    purchase_cost: Decimal = Field(default=Decimal("0"), ge=0)
    selling_price: Decimal = Field(default=Decimal("0"), ge=0)
    currency: str = Field(default="AFN", min_length=3, max_length=3)
    min_stock: int = Field(default=0, ge=0)
    brand: str | None = Field(default=None, max_length=120)
    compatibility_notes: str | None = Field(default=None, max_length=2000)
    supplier_id: int | None = None
    custom_fields: dict | None = None


class ProductUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    sku: str | None = Field(default=None, max_length=80)
    barcode: str | None = Field(default=None, max_length=80)
    category_id: int | None = None
    description: str | None = Field(default=None, max_length=2000)
    unit: str | None = Field(default=None, max_length=40)
    purchase_cost: Decimal | None = Field(default=None, ge=0)
    selling_price: Decimal | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    min_stock: int | None = Field(default=None, ge=0)
    brand: str | None = Field(default=None, max_length=120)
    compatibility_notes: str | None = Field(default=None, max_length=2000)
    supplier_id: int | None = None
    is_active: bool | None = None
    custom_fields: dict | None = None


class SupplierIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    address: str | None = Field(default=None, max_length=500)
    reference_code: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=2000)


class SupplierUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    address: str | None = Field(default=None, max_length=500)
    reference_code: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=2000)
    is_active: bool | None = None
