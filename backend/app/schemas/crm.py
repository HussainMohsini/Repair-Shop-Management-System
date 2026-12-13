from pydantic import BaseModel, Field


class AddressIn(BaseModel):
    address_type: str = Field(default="main", max_length=40)
    line1: str = Field(min_length=1, max_length=300)
    line2: str | None = Field(default=None, max_length=300)
    city: str | None = Field(default=None, max_length=120)
    country: str | None = Field(default=None, max_length=120)


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    phone: str = Field(min_length=3, max_length=40)
    alt_phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    reference_code: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=2000)
    addresses: list[AddressIn] = []
    custom_fields: dict | None = None


class CustomerUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    phone: str | None = Field(default=None, min_length=3, max_length=40)
    alt_phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    reference_code: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=2000)
    addresses: list[AddressIn] | None = None
    custom_fields: dict | None = None


class DeviceIn(BaseModel):
    customer_id: int
    category_id: int | None = None
    brand_id: int | None = None
    model_id: int | None = None
    serial_number: str | None = Field(default=None, max_length=120)
    imei: str | None = Field(default=None, max_length=40)
    color: str | None = Field(default=None, max_length=80)
    condition: str | None = Field(default=None, max_length=1000)
    accessories: str | None = Field(default=None, max_length=1000)
    description: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=2000)
    custom_fields: dict | None = None


class DeviceUpdateIn(BaseModel):
    category_id: int | None = None
    brand_id: int | None = None
    model_id: int | None = None
    serial_number: str | None = Field(default=None, max_length=120)
    imei: str | None = Field(default=None, max_length=40)
    color: str | None = Field(default=None, max_length=80)
    condition: str | None = Field(default=None, max_length=1000)
    accessories: str | None = Field(default=None, max_length=1000)
    description: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=2000)
    custom_fields: dict | None = None
