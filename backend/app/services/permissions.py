"""RBAC permission catalog and default role seeding (SRS 8).

Permissions attach to roles; users receive permissions through roles within a
specific business. A user may hold multiple roles — permissions are the union.
"""
from __future__ import annotations

from app.repositories.memory import store, utcnow

# Complete permission catalog (SRS 8.2)
PERMISSION_CATALOG: dict[str, list[str]] = {
    "Dashboard": ["dashboard.view"],
    "Customers": ["customers.view", "customers.create", "customers.update",
                  "customers.archive", "customers.export"],
    "Devices": ["devices.view", "devices.create", "devices.update",
                "devices.archive"],
    "Repairs": ["repairs.view", "repairs.create", "repairs.update",
                "repairs.assign", "repairs.change_status", "repairs.add_notes",
                "repairs.complete", "repairs.deliver"],
    "Services": ["services.view", "services.manage"],
    "Products": ["products.view", "products.manage"],
    "Inventory": ["inventory.view", "inventory.manage", "inventory.adjust",
                  "inventory.export"],
    "Suppliers & Purchases": ["suppliers.view", "suppliers.manage",
                              "purchases.view", "purchases.create",
                              "purchases.receive", "purchases.cancel"],
    "Invoices": ["invoices.view", "invoices.create", "invoices.issue",
                 "invoices.cancel", "invoices.print"],
    "Payments": ["payments.view", "payments.create", "payments.reverse"],
    "Expenses": ["expenses.view", "expenses.create", "expenses.update",
                 "expenses.reverse"],
    "Reports": ["reports.view", "reports.operational", "reports.financial",
                "reports.export"],
    "Employees & Access": ["employees.view", "employees.manage",
                           "roles.manage", "permissions.manage"],
    "Settings": ["settings.view", "settings.manage", "master_data.manage",
                 "custom_fields.manage"],
    "Audit": ["audit_logs.view"],
}

ALL_PERMISSIONS: list[str] = [p for perms in PERMISSION_CATALOG.values() for p in perms]

# Suggested default roles per SRS 2.4. Owner gets everything.
DEFAULT_ROLES: dict[str, list[str]] = {
    "Owner": ALL_PERMISSIONS,
    "Manager": [p for p in ALL_PERMISSIONS if not p.startswith("permissions.")],
    "Receptionist": [
        "dashboard.view", "customers.view", "customers.create", "customers.update",
        "devices.view", "devices.create", "devices.update",
        "repairs.view", "repairs.create", "repairs.update", "repairs.deliver",
        "services.view", "products.view", "invoices.view", "invoices.print",
        "payments.view", "payments.create",
    ],
    "Technician": [
        "dashboard.view", "customers.view", "devices.view",
        "repairs.view", "repairs.update", "repairs.change_status",
        "repairs.add_notes", "repairs.complete",
        "services.view", "products.view", "inventory.view",
    ],
    "Inventory Manager": [
        "dashboard.view", "products.view", "products.manage",
        "inventory.view", "inventory.manage", "inventory.adjust", "inventory.export",
        "suppliers.view", "suppliers.manage",
        "purchases.view", "purchases.create", "purchases.receive", "purchases.cancel",
    ],
    "Accountant": [
        "dashboard.view", "customers.view",
        "invoices.view", "invoices.create", "invoices.issue", "invoices.cancel",
        "invoices.print", "payments.view", "payments.create", "payments.reverse",
        "expenses.view", "expenses.create", "expenses.update", "expenses.reverse",
        "reports.view", "reports.financial", "reports.export",
    ],
}


def seed_default_roles(business_id: int) -> dict[str, int]:
    """Create the suggested default roles for a new business. Returns name->id."""
    ids = {}
    for name, perms in DEFAULT_ROLES.items():
        role = store.insert("roles", {
            "business_id": business_id, "name": name, "is_system": True,
            "permissions": sorted(perms), "created_at": utcnow(),
        })
        ids[name] = role["id"]
    return ids


def member_permissions(member_id: int) -> set[str]:
    """Effective permissions: a custom per-user set replaces the union of the
    member's roles; otherwise permissions come from roles (SRS 8.3)."""
    member = store.get("business_users", member_id)
    if member and member.get("custom_permissions") is not None:
        return set(member["custom_permissions"])
    perms: set[str] = set()
    for ur in store.find("user_roles", member_id=member_id):
        role = store.get("roles", ur["role_id"])
        if role:
            perms.update(role.get("permissions", []))
    return perms


def set_member_roles(member_id: int, role_ids: list[int], business_id: int) -> None:
    for ur in store.find("user_roles", member_id=member_id):
        store.delete("user_roles", ur["id"])
    for rid in role_ids:
        role = store.get("roles", rid)
        if role and role.get("business_id") == business_id:
            store.insert("user_roles", {"member_id": member_id, "role_id": rid})
