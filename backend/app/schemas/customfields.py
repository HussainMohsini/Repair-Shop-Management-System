from pydantic import BaseModel, Field

FIELD_TYPES = {"text", "textarea", "number", "date", "boolean", "select"}
ENTITY_TYPES = {"customer", "device", "repair_order", "product"}


class FieldOptionIn(BaseModel):
    label: str = Field(min_length=1, max_length=200)
    sort_order: int = 0


class CustomFieldIn(BaseModel):
    entity_type: str = Field(pattern="^(customer|device|repair_order|product)$")
    field_key: str = Field(min_length=1, max_length=60, pattern="^[a-z][a-z0-9_]*$")
    label: str = Field(min_length=1, max_length=200)
    label_fa: str | None = Field(default=None, max_length=200)
    field_type: str = Field(pattern="^(text|textarea|number|date|boolean|select)$")
    help_text: str | None = Field(default=None, max_length=500)
    placeholder: str | None = Field(default=None, max_length=200)
    required: bool = False
    sort_order: int = 0
    section: str | None = Field(default=None, max_length=100)
    # validation config: min/max for number, max_length for text/textarea
    validation: dict | None = None
    options: list[FieldOptionIn] = []


class CustomFieldUpdateIn(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=200)
    label_fa: str | None = Field(default=None, max_length=200)
    help_text: str | None = Field(default=None, max_length=500)
    placeholder: str | None = Field(default=None, max_length=200)
    required: bool | None = None
    sort_order: int | None = None
    section: str | None = Field(default=None, max_length=100)
    is_active: bool | None = None
    validation: dict | None = None
    # field_type changes are blocked when values exist (SRS 20.4)
    field_type: str | None = Field(default=None,
                                   pattern="^(text|textarea|number|date|boolean|select)$")
