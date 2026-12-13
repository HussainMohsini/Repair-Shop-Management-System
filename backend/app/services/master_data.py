"""Master data registry + default seeds (SRS 9).

All configurable dropdown values are business-managed rows loaded via the API.
Nothing is hardcoded in the frontend. Options referenced by historical records
are deactivated, never deleted.
"""
from __future__ import annotations

from app.core.errors import bad_request, conflict, not_found
from app.repositories.memory import store, utcnow

# resource name -> (table, parent resource or None for dependent dropdowns)
RESOURCES: dict[str, tuple[str, str | None]] = {
    "device-categories": ("device_categories", None),
    "device-brands": ("device_brands", None),
    "device-models": ("device_models", "device-brands"),      # parent = brand
    "repair-statuses": ("repair_statuses", None),
    "service-categories": ("service_categories", None),
    "product-categories": ("product_categories", None),
    "payment-methods": ("payment_methods", None),
    "currencies": ("currencies", None),
    "expense-categories": ("expense_categories", None),
}

DEFAULT_SEED: dict[str, list[dict]] = {
    "device_categories": [
        {"code": "mobile", "label_en": "Mobile Phone", "label_fa": "موبایل"},
        {"code": "laptop", "label_en": "Laptop", "label_fa": "لپ‌تاپ"},
        {"code": "desktop", "label_en": "Desktop Computer", "label_fa": "کامپیوتر دسکتاپ"},
        {"code": "tablet", "label_en": "Tablet", "label_fa": "تیبلیت"},
        {"code": "printer", "label_en": "Printer", "label_fa": "پرینتر"},
        {"code": "other", "label_en": "Other", "label_fa": "سایر"},
    ],
    "device_brands": [
        {"code": "samsung", "label_en": "Samsung", "label_fa": "سامسونگ"},
        {"code": "apple", "label_en": "Apple", "label_fa": "اپل"},
        {"code": "lenovo", "label_en": "Lenovo", "label_fa": "لنوو"},
        {"code": "hp", "label_en": "HP", "label_fa": "اچ‌پی"},
        {"code": "dell", "label_en": "Dell", "label_fa": "دل"},
        {"code": "xiaomi", "label_en": "Xiaomi", "label_fa": "شیائومی"},
        {"code": "huawei", "label_en": "Huawei", "label_fa": "هوآوی"},
        {"code": "other", "label_en": "Other", "label_fa": "سایر"},
    ],
    "service_categories": [
        {"code": "screen", "label_en": "Screen Replacement", "label_fa": "تعویض سکرین"},
        {"code": "charging", "label_en": "Charging Repair", "label_fa": "ترمیم شارژ"},
        {"code": "software", "label_en": "Software Service", "label_fa": "خدمات نرم‌افزار"},
        {"code": "diagnostics", "label_en": "Diagnostics", "label_fa": "تشخیص"},
        {"code": "battery", "label_en": "Battery Service", "label_fa": "خدمات باتری"},
        {"code": "board", "label_en": "Board Repair", "label_fa": "ترمیم بورد"},
    ],
    "product_categories": [
        {"code": "screens", "label_en": "Screens", "label_fa": "سکرین‌ها"},
        {"code": "batteries", "label_en": "Batteries", "label_fa": "باتری‌ها"},
        {"code": "chargers", "label_en": "Chargers", "label_fa": "چارجرها"},
        {"code": "cables", "label_en": "Cables", "label_fa": "کابل‌ها"},
        {"code": "connectors", "label_en": "Connectors", "label_fa": "کانکتورها"},
        {"code": "tools", "label_en": "Tools", "label_fa": "ابزار"},
    ],
    "payment_methods": [
        {"code": "cash", "label_en": "Cash", "label_fa": "نقد"},
        {"code": "bank_transfer", "label_en": "Bank Transfer", "label_fa": "حواله بانکی"},
        {"code": "card", "label_en": "Card", "label_fa": "کارت"},
    ],
    "currencies": [
        {"code": "AFN", "label_en": "Afghan Afghani", "label_fa": "افغانی",
         "extra": {"precision": 0}},
        {"code": "USD", "label_en": "US Dollar", "label_fa": "دالر",
         "extra": {"precision": 2}},
    ],
    "expense_categories": [
        {"code": "rent", "label_en": "Rent", "label_fa": "کرایه"},
        {"code": "electricity", "label_en": "Electricity", "label_fa": "برق"},
        {"code": "salaries", "label_en": "Salaries", "label_fa": "معاشات"},
        {"code": "transport", "label_en": "Transport", "label_fa": "ترانسپورت"},
        {"code": "supplies", "label_en": "Supplies", "label_fa": "تدارکات"},
        {"code": "tools", "label_en": "Tools", "label_fa": "ابزار"},
        {"code": "other", "label_en": "Other", "label_fa": "سایر"},
    ],
}

# Default repair statuses with allowed next-transition codes (SRS 13.3)
DEFAULT_REPAIR_STATUSES = [
    {"code": "received", "label_en": "Received", "label_fa": "دریافت شد",
     "extra": {"next": ["waiting_diagnosis", "cancelled"], "color": "#64748b"}},
    {"code": "waiting_diagnosis", "label_en": "Waiting for Diagnosis",
     "label_fa": "در انتظار تشخیص",
     "extra": {"next": ["diagnosing", "cancelled"], "color": "#f59e0b"}},
    {"code": "diagnosing", "label_en": "Diagnosing", "label_fa": "در حال تشخیص",
     "extra": {"next": ["waiting_parts", "in_progress", "cancelled"],
               "color": "#f59e0b"}},
    {"code": "waiting_parts", "label_en": "Waiting for Parts",
     "label_fa": "در انتظار قطعات",
     "extra": {"next": ["in_progress", "cancelled"], "color": "#fb923c"}},
    {"code": "in_progress", "label_en": "In Progress", "label_fa": "در حال ترمیم",
     "extra": {"next": ["testing", "waiting_parts", "completed", "cancelled"],
               "color": "#3b82f6"}},
    {"code": "testing", "label_en": "Testing", "label_fa": "در حال تست",
     "extra": {"next": ["completed", "in_progress", "cancelled"],
               "color": "#8b5cf6"}},
    {"code": "completed", "label_en": "Completed", "label_fa": "تکمیل شد",
     "extra": {"next": ["delivered"], "color": "#22c55e"}},
    {"code": "delivered", "label_en": "Delivered", "label_fa": "تحویل شد",
     "extra": {"next": [], "terminal": True, "color": "#16a34a"}},
    {"code": "cancelled", "label_en": "Cancelled", "label_fa": "لغو شد",
     "extra": {"next": [], "terminal": True, "color": "#ef4444"}},
]


def seed_master_data(business_id: int) -> None:
    for resource, (table, _) in RESOURCES.items():
        seeds = DEFAULT_REPAIR_STATUSES if table == "repair_statuses" \
            else DEFAULT_SEED.get(table, [])
        for i, item in enumerate(seeds):
            store.insert(table, {
                "business_id": business_id, "is_active": True,
                "sort_order": i, "parent_id": None,
                "created_at": utcnow(), **item,
            })


def resource_table(resource: str) -> tuple[str, str | None]:
    if resource not in RESOURCES:
        raise not_found(f"Unknown master-data resource: {resource}")
    return RESOURCES[resource]


def validate_parent(business_id: int, resource: str, parent_id: int | None) -> None:
    """Dependent option integrity: e.g. a model must belong to a brand (SRS 9.2)."""
    table, parent_resource = resource_table(resource)
    if parent_id is None:
        if parent_resource:
            raise bad_request(f"{resource} requires parent_id "
                              f"({parent_resource}).")
        return
    if not parent_resource:
        return
    parent_table, _ = resource_table(parent_resource)
    parent = store.get(parent_table, parent_id)
    if not parent or parent.get("business_id") != business_id:
        raise bad_request("Parent option does not belong to this business.")


def check_referenced(table: str, business_id: int, row_id: int) -> bool:
    """Is this option referenced by any record? Used to block physical delete."""
    refs = {
        "device_categories": ("devices", "category_id"),
        "device_brands": ("devices", "brand_id"),
        "device_models": ("devices", "model_id"),
        "repair_statuses": ("repair_orders", "status_id"),
        "service_categories": ("services", "category_id"),
        "product_categories": ("products", "category_id"),
        "payment_methods": ("payments", "payment_method_id"),
        "expense_categories": ("expenses", "category_id"),
    }
    ref = refs.get(table)
    if not ref:
        return False
    rt, rf = ref
    return any(r.get(rf) == row_id
               for r in store.find(rt, business_id=business_id))


def delete_option(table: str, business_id: int, row_id: int) -> None:
    """Physical delete allowed only when unreferenced (SRS 9.2)."""
    row = store.get(table, row_id)
    if not row or row.get("business_id") != business_id:
        raise not_found("Option not found.")
    if check_referenced(table, business_id, row_id):
        raise conflict("This option is referenced by existing records and "
                       "cannot be deleted. Deactivate it instead.")
    store.delete(table, row_id)
