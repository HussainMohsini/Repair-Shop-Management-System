# Data Dictionary & Design Notes (SRS 24.5)

Schema proposal: `schema.sql` — **owner approval required before execution**.

## Conventions
- `BIGINT UNSIGNED` PKs; every tenant table carries `business_id` + composite
  unique keys `(business_id, code|number|sku)` for tenant isolation (SRS 5.2).
- Money: `DECIMAL(15,2)`; backend computes with `Decimal`; never `FLOAT`.
- Timestamps UTC (`DATETIME(6)`); displayed in `businesses.timezone`.
- Ledger tables (`inventory_movements`, `repair_status_history`,
  `invoice_items`, `payments`, `payment_reversals`, `audit_logs`) are
  append-only — corrections happen through reversal/ compensating records.
- Soft-delete via `is_archived` / `is_active` / `status='cancelled'`.

## Numbering
`repair_orders.order_number`, `invoices.invoice_number`,
`purchases.purchase_number` are generated server-side from per-business
sequences (unique key `uq_*_num`), e.g. `REP-2026-000001`.

## Status transitions
`repair_statuses.extra.next` holds the allowed next-status codes; the backend
validates every transition against it and appends to
`repair_status_history`.

## Polymorphic warning (SRS 20.5)
`custom_field_values(entity_type, entity_id)` cannot be fully protected by
FKs; the backend verifies entity existence + business ownership on every
read/write. If strict referential integrity is required, split into
`custom_field_values_customer`, `…_device`, `…_repair_order`, `…_product`.

## Deferred columns (do not add now, design allows them later)
`warehouse_id` on products/movements, `branch_id`, `exchange_rates`,
`credit_notes`, `customer_credits` — see SRS Appendix D.
