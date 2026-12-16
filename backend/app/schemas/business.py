from pydantic import BaseModel, Field


class BusinessCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    display_name: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    address: str | None = Field(default=None, max_length=500)
    timezone: str = Field(default="Asia/Kabul", max_length=60)
    currency: str = Field(default="AFN", min_length=3, max_length=3)
    language: str = Field(default="en", pattern="^(en|fa)$")


class BusinessUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    display_name: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    address: str | None = Field(default=None, max_length=500)
    timezone: str | None = Field(default=None, max_length=60)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    language: str | None = Field(default=None, pattern="^(en|fa)$")
    logo_file_id: int | None = None


class SettingsUpdateIn(BaseModel):
    """Business-specific configuration (SRS 7.4)."""
    repair_number_prefix: str | None = Field(default=None, max_length=10)
    invoice_number_prefix: str | None = Field(default=None, max_length=10)
    purchase_number_prefix: str | None = Field(default=None, max_length=10)
    default_tax_percent: float | None = Field(default=None, ge=0, le=100)
    default_discount_percent: float | None = Field(default=None, ge=0, le=100)
    enable_estimates: bool | None = None
    allow_negative_stock: bool | None = None
    enforce_unique_serial: bool | None = None
    enforce_unique_imei: bool | None = None
    enabled_currencies: list[str] | None = None
    notification_prefs: dict | None = None


class MemberAddIn(BaseModel):
    """Add an existing user account to this business, or invite by email."""
    email: str = Field(min_length=3, max_length=200)
    full_name: str | None = Field(default=None, max_length=200)
    role_ids: list[int] = []
    # If the email has no account yet a temporary password may be supplied by
    # the owner; the user must change it on first login.
    temporary_password: str | None = Field(default=None, min_length=8, max_length=128)


class MemberUpdateIn(BaseModel):
    role_ids: list[int] | None = None
    status: str | None = Field(default=None, pattern="^(active|suspended)$")
    # explicit per-user access set; when set it replaces role permissions.
    # null clears the override (field presence distinguished via model_fields_set)
    custom_permissions: list[str] | None = None


class RoleIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    permissions: list[str] = []


class RoleUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    permissions: list[str] | None = None
