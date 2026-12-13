-- =====================================================================
-- Repair Shop Management System — PROPOSED MySQL 8 schema (SRS 24)
-- STATUS: DRAFT FOR OWNER REVIEW. Do NOT execute against production
-- without explicit written approval of this DDL, the ERD and the data
-- dictionary. No ORM / migration tool may create or alter tables.
-- Engine: InnoDB · Charset: utf8mb4 · Money: DECIMAL(15,2) · Times: UTC
-- =====================================================================

CREATE DATABASE IF NOT EXISTS repair_shop
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE repair_shop;

-- ---------------------------------------------------------------------
-- Core & tenancy
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email           VARCHAR(200) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  full_name       VARCHAR(200) NOT NULL,
  phone           VARCHAR(40)  NULL,
  language        VARCHAR(5)   NOT NULL DEFAULT 'en',
  is_active       TINYINT(1)   NOT NULL DEFAULT 1,
  is_system_admin TINYINT(1)   NOT NULL DEFAULT 0,
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  created_at      DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB;

CREATE TABLE businesses (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(200) NOT NULL,
  display_name  VARCHAR(200) NULL,
  phone         VARCHAR(40)  NULL,
  email         VARCHAR(200) NULL,
  address       VARCHAR(500) NULL,
  timezone      VARCHAR(60)  NOT NULL DEFAULT 'Asia/Kabul',
  currency      CHAR(3)      NOT NULL DEFAULT 'AFN',
  language      VARCHAR(5)   NOT NULL DEFAULT 'en',
  logo_file_id  BIGINT UNSIGNED NULL,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB;

CREATE TABLE business_users (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  user_id     BIGINT UNSIGNED NOT NULL,
  status      ENUM('active','suspended','revoked') NOT NULL DEFAULT 'active',
  is_owner    TINYINT(1) NOT NULL DEFAULT 0,
  joined_at   DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_membership (business_id, user_id),
  KEY ix_bu_user (user_id),
  CONSTRAINT fk_bu_biz FOREIGN KEY (business_id) REFERENCES businesses(id),
  CONSTRAINT fk_bu_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE business_settings (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL UNIQUE,
  settings    JSON NOT NULL,
  CONSTRAINT fk_bset_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

CREATE TABLE refresh_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL UNIQUE,
  revoked     TINYINT(1) NOT NULL DEFAULT 0,
  expires_at  DATETIME(6) NOT NULL,
  created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  revoked_at  DATETIME(6) NULL,
  KEY ix_rt_user (user_id),
  CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  used       TINYINT(1) NOT NULL DEFAULT 0,
  expires_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Access control (SRS 8)
-- ---------------------------------------------------------------------
CREATE TABLE roles (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(100) NOT NULL,
  is_system   TINYINT(1) NOT NULL DEFAULT 0,
  permissions JSON NOT NULL,           -- list of permission keys
  created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_role_name (business_id, name),
  CONSTRAINT fk_roles_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

CREATE TABLE user_roles (
  id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  member_id BIGINT UNSIGNED NOT NULL,
  role_id   BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_user_role (member_id, role_id),
  CONSTRAINT fk_ur_member FOREIGN KEY (member_id) REFERENCES business_users(id),
  CONSTRAINT fk_ur_role   FOREIGN KEY (role_id)   REFERENCES roles(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Master data (SRS 9). All tenant-scoped, deactivation not deletion.
-- The pattern below repeats for each master-data table.
-- ---------------------------------------------------------------------
CREATE TABLE device_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(60) NOT NULL, label_en VARCHAR(200) NOT NULL,
  label_fa VARCHAR(200) NULL, sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_dc (business_id, code),
  CONSTRAINT fk_dc_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

CREATE TABLE device_brands     LIKE device_categories;
ALTER TABLE device_brands
  DROP FOREIGN KEY fk_dc_biz,
  ADD CONSTRAINT fk_db_biz FOREIGN KEY (business_id) REFERENCES businesses(id);

CREATE TABLE device_models (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  parent_id BIGINT UNSIGNED NULL,          -- -> device_brands.id
  code VARCHAR(60) NOT NULL, label_en VARCHAR(200) NOT NULL,
  label_fa VARCHAR(200) NULL, sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_dm (business_id, parent_id, code),
  KEY ix_dm_parent (parent_id),
  CONSTRAINT fk_dm_biz FOREIGN KEY (business_id) REFERENCES businesses(id),
  CONSTRAINT fk_dm_brand FOREIGN KEY (parent_id) REFERENCES device_brands(id)
) ENGINE=InnoDB;

CREATE TABLE repair_statuses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(60) NOT NULL, label_en VARCHAR(200) NOT NULL,
  label_fa VARCHAR(200) NULL, sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  extra JSON NULL,          -- {"next": ["diagnosing"], "terminal": false, "color": "#…"}
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_rs (business_id, code),
  CONSTRAINT fk_rs_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

CREATE TABLE service_categories LIKE device_categories;
CREATE TABLE product_categories LIKE device_categories;
CREATE TABLE payment_methods    LIKE device_categories;
CREATE TABLE currencies         LIKE device_categories;
CREATE TABLE expense_categories LIKE device_categories;
-- NOTE: LIKE copies column structure only; re-add FKs per table in final DDL.

CREATE TABLE services (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  name VARCHAR(200) NOT NULL, code VARCHAR(60) NULL,
  description VARCHAR(2000) NULL,
  default_price DECIMAL(15,2) NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL,
  estimated_minutes INT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_svc (business_id, code),
  KEY ix_svc_cat (category_id),
  CONSTRAINT fk_svc_biz FOREIGN KEY (business_id) REFERENCES businesses(id),
  CONSTRAINT fk_svc_cat FOREIGN KEY (category_id) REFERENCES service_categories(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Customers & devices (SRS 11/12)
-- ---------------------------------------------------------------------
CREATE TABLE customers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(200) NOT NULL,
  phone VARCHAR(40) NOT NULL, alt_phone VARCHAR(40) NULL,
  email VARCHAR(200) NULL, reference_code VARCHAR(80) NULL,
  notes VARCHAR(2000) NULL,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NULL, created_by BIGINT UNSIGNED NULL,
  KEY ix_cust_search (business_id, name),
  KEY ix_cust_phone (business_id, phone),
  CONSTRAINT fk_cust_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

CREATE TABLE customer_addresses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  address_type VARCHAR(40) NOT NULL DEFAULT 'main',
  line1 VARCHAR(300) NOT NULL, line2 VARCHAR(300) NULL,
  city VARCHAR(120) NULL, country VARCHAR(120) NULL,
  KEY ix_ca (customer_id),
  CONSTRAINT fk_ca_biz FOREIGN KEY (business_id) REFERENCES businesses(id),
  CONSTRAINT fk_ca_cust FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB;

CREATE TABLE devices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NULL, brand_id BIGINT UNSIGNED NULL,
  model_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(120) NULL, imei VARCHAR(40) NULL,
  color VARCHAR(80) NULL, `condition` VARCHAR(1000) NULL,
  accessories VARCHAR(1000) NULL,
  description VARCHAR(2000) NULL, notes VARCHAR(2000) NULL,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  created_by BIGINT UNSIGNED NULL,
  KEY ix_dev_cust (customer_id),
  KEY ix_dev_serial (business_id, serial_number),
  KEY ix_dev_imei (business_id, imei),
  CONSTRAINT fk_dev_biz  FOREIGN KEY (business_id) REFERENCES businesses(id),
  CONSTRAINT fk_dev_cust FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_dev_cat  FOREIGN KEY (category_id) REFERENCES device_categories(id),
  CONSTRAINT fk_dev_brand FOREIGN KEY (brand_id)  REFERENCES device_brands(id),
  CONSTRAINT fk_dev_model FOREIGN KEY (model_id)  REFERENCES device_models(id)
) ENGINE=InnoDB;
-- NO columns for PIN/password — storing device secrets is prohibited (SRS 25.2)

-- ---------------------------------------------------------------------
-- Repairs (SRS 13)
-- ---------------------------------------------------------------------
CREATE TABLE repair_orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  order_number VARCHAR(30) NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  device_id BIGINT UNSIGNED NOT NULL,
  reported_problem VARCHAR(4000) NOT NULL,
  intake_condition VARCHAR(2000) NULL, accessories VARCHAR(1000) NULL,
  intake_notes VARCHAR(2000) NULL,
  diagnosis VARCHAR(4000) NULL, technical_notes VARCHAR(4000) NULL,
  work_performed VARCHAR(4000) NULL, testing_result VARCHAR(2000) NULL,
  warranty_note VARCHAR(1000) NULL,
  status_id BIGINT UNSIGNED NOT NULL,
  assigned_to BIGINT UNSIGNED NULL,      -- business_users.id
  created_by_member BIGINT UNSIGNED NULL,
  expected_completion DATE NULL,
  estimated_cost DECIMAL(15,2) NULL, estimate_currency CHAR(3) NULL,
  estimate_approved TINYINT(1) NULL,
  received_at DATETIME(6) NOT NULL, started_at DATETIME(6) NULL,
  completed_at DATETIME(6) NULL, delivered_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NULL,
  UNIQUE KEY uq_ro_num (business_id, order_number),
  KEY ix_ro_status (business_id, status_id),
  KEY ix_ro_cust (business_id, customer_id),
  CONSTRAINT fk_ro_biz  FOREIGN KEY (business_id) REFERENCES businesses(id),
  CONSTRAINT fk_ro_cust FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_ro_dev  FOREIGN KEY (device_id)   REFERENCES devices(id),
  CONSTRAINT fk_ro_st   FOREIGN KEY (status_id)   REFERENCES repair_statuses(id)
) ENGINE=InnoDB;

CREATE TABLE repair_status_history (      -- immutable; never UPDATE/DELETE
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  repair_order_id BIGINT UNSIGNED NOT NULL,
  from_status_id BIGINT UNSIGNED NULL, to_status_id BIGINT UNSIGNED NOT NULL,
  actor_id BIGINT UNSIGNED NOT NULL, note VARCHAR(1000) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY ix_rsh (repair_order_id, created_at),
  CONSTRAINT fk_rsh_ro FOREIGN KEY (repair_order_id) REFERENCES repair_orders(id)
) ENGINE=InnoDB;

CREATE TABLE repair_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  repair_order_id BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL, assigned_by BIGINT UNSIGNED NOT NULL,
  note VARCHAR(500) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ra_ro FOREIGN KEY (repair_order_id) REFERENCES repair_orders(id)
) ENGINE=InnoDB;

CREATE TABLE repair_order_services (      -- price snapshots (SRS 14)
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  repair_order_id BIGINT UNSIGNED NOT NULL,
  service_id BIGINT UNSIGNED NULL,
  description VARCHAR(500) NOT NULL,
  quantity DECIMAL(12,2) NOT NULL, unit_price DECIMAL(15,2) NOT NULL,
  discount DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(15,2) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ros_ro FOREIGN KEY (repair_order_id) REFERENCES repair_orders(id)
) ENGINE=InnoDB;

CREATE TABLE repair_order_parts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  repair_order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  quantity INT NOT NULL, unit_price DECIMAL(15,2) NOT NULL,
  line_total DECIMAL(15,2) NOT NULL,
  movement_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_rop_ro FOREIGN KEY (repair_order_id) REFERENCES repair_orders(id)
) ENGINE=InnoDB;

CREATE TABLE repair_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  repair_order_id BIGINT UNSIGNED NOT NULL,
  author_id BIGINT UNSIGNED NOT NULL, note VARCHAR(2000) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_rn_ro FOREIGN KEY (repair_order_id) REFERENCES repair_orders(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Products, suppliers, purchases, inventory ledger (SRS 15/16)
-- ---------------------------------------------------------------------
CREATE TABLE products (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  name VARCHAR(200) NOT NULL, sku VARCHAR(80) NULL, barcode VARCHAR(80) NULL,
  description VARCHAR(2000) NULL, unit VARCHAR(40) NOT NULL DEFAULT 'piece',
  purchase_cost DECIMAL(15,2) NOT NULL DEFAULT 0,
  selling_price DECIMAL(15,2) NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL,
  min_stock INT NOT NULL DEFAULT 0,
  brand VARCHAR(120) NULL, compatibility_notes VARCHAR(2000) NULL,
  supplier_id BIGINT UNSIGNED NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_prod_sku (business_id, sku),
  KEY ix_prod_name (business_id, name),
  CONSTRAINT fk_prod_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;
-- warehouse_id can be added later without redesigning (SRS 15.3/D)

CREATE TABLE suppliers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(200) NOT NULL, phone VARCHAR(40) NULL, email VARCHAR(200) NULL,
  address VARCHAR(500) NULL, reference_code VARCHAR(80) NULL,
  notes VARCHAR(2000) NULL, is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_sup_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

CREATE TABLE purchases (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  purchase_number VARCHAR(30) NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  purchase_date DATE NOT NULL, currency CHAR(3) NOT NULL,
  status ENUM('draft','ordered','received','cancelled') NOT NULL DEFAULT 'draft',
  subtotal DECIMAL(15,2) NOT NULL, other_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  discount DECIMAL(15,2) NOT NULL DEFAULT 0, grand_total DECIMAL(15,2) NOT NULL,
  notes VARCHAR(2000) NULL,
  created_by BIGINT UNSIGNED NULL, received_by BIGINT UNSIGNED NULL,
  received_at DATETIME(6) NULL, cancel_reason VARCHAR(1000) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_pur_num (business_id, purchase_number),
  CONSTRAINT fk_pur_biz FOREIGN KEY (business_id) REFERENCES businesses(id),
  CONSTRAINT fk_pur_sup FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
) ENGINE=InnoDB;

CREATE TABLE purchase_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  purchase_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  quantity INT NOT NULL, unit_cost DECIMAL(15,2) NOT NULL,
  discount DECIMAL(15,2) NOT NULL DEFAULT 0, line_total DECIMAL(15,2) NOT NULL,
  CONSTRAINT fk_pi_pur FOREIGN KEY (purchase_id) REFERENCES purchases(id)
) ENGINE=InnoDB;

CREATE TABLE inventory_movements (        -- ledger; never UPDATE/DELETE
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  movement_type ENUM('purchase_receipt','repair_consumption','sale',
                     'return_in','return_out','adjustment','reversal') NOT NULL,
  quantity INT NOT NULL,                   -- signed
  ref_type VARCHAR(40) NULL, ref_id BIGINT UNSIGNED NULL,
  reason VARCHAR(1000) NULL,
  reversed_movement_id BIGINT UNSIGNED NULL,
  idempotency_key VARCHAR(80) NULL,
  actor_id BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_im_idem (business_id, idempotency_key),
  KEY ix_im_prod (business_id, product_id),
  KEY ix_im_ref (ref_type, ref_id),
  CONSTRAINT fk_im_prod FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Finance (SRS 17/18/19)
-- ---------------------------------------------------------------------
CREATE TABLE invoices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  invoice_number VARCHAR(30) NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  repair_order_id BIGINT UNSIGNED NULL,
  currency CHAR(3) NOT NULL,
  status ENUM('draft','issued','cancelled') NOT NULL DEFAULT 'draft',
  issue_date DATE NULL, due_date DATE NULL,
  subtotal DECIMAL(15,2) NOT NULL, invoice_discount DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_total DECIMAL(15,2) NOT NULL, grand_total DECIMAL(15,2) NOT NULL,
  notes VARCHAR(2000) NULL,
  created_by BIGINT UNSIGNED NULL, issued_by BIGINT UNSIGNED NULL,
  issued_at DATETIME(6) NULL, cancelled_at DATETIME(6) NULL,
  cancel_reason VARCHAR(1000) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_inv_num (business_id, invoice_number),
  KEY ix_inv_cust (business_id, customer_id),
  KEY ix_inv_status (business_id, status),
  CONSTRAINT fk_inv_biz  FOREIGN KEY (business_id) REFERENCES businesses(id),
  CONSTRAINT fk_inv_cust FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB;

CREATE TABLE invoice_items (              -- immutable issued snapshots
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('service','product','labor','other') NOT NULL,
  ref_id BIGINT UNSIGNED NULL,
  description VARCHAR(500) NOT NULL,
  quantity DECIMAL(12,2) NOT NULL, unit_price DECIMAL(15,2) NOT NULL,
  discount DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  gross DECIMAL(15,2) NOT NULL, tax_amount DECIMAL(15,2) NOT NULL,
  line_total DECIMAL(15,2) NOT NULL,
  CONSTRAINT fk_ii_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id)
) ENGINE=InnoDB;

CREATE TABLE payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(15,2) NOT NULL, currency CHAR(3) NOT NULL,
  payment_method_id BIGINT UNSIGNED NULL, reference VARCHAR(120) NULL,
  notes VARCHAR(1000) NULL, paid_at DATETIME(6) NOT NULL,
  status ENUM('posted','reversed') NOT NULL DEFAULT 'posted',
  received_by BIGINT UNSIGNED NULL,
  idempotency_key VARCHAR(80) NULL, reversal_reason VARCHAR(1000) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_pay_idem (business_id, idempotency_key),
  KEY ix_pay_inv (invoice_id),
  CONSTRAINT fk_pay_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id)
) ENGINE=InnoDB;

CREATE TABLE payment_reversals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  payment_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(15,2) NOT NULL, currency CHAR(3) NOT NULL,
  reason VARCHAR(1000) NOT NULL, reversed_by BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_pr_pay FOREIGN KEY (payment_id) REFERENCES payments(id)
) ENGINE=InnoDB;

CREATE TABLE expenses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  description VARCHAR(1000) NOT NULL,
  amount DECIMAL(15,2) NOT NULL, currency CHAR(3) NOT NULL,
  expense_date DATE NOT NULL,
  payee VARCHAR(200) NULL, supplier_id BIGINT UNSIGNED NULL,
  payment_method_id BIGINT UNSIGNED NULL, reference VARCHAR(120) NULL,
  status ENUM('posted','reversed') NOT NULL DEFAULT 'posted',
  reversal_reason VARCHAR(1000) NULL, reversed_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY ix_exp_date (business_id, expense_date),
  CONSTRAINT fk_exp_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Dynamic custom fields (SRS 20)
-- ---------------------------------------------------------------------
CREATE TABLE custom_field_definitions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  entity_type ENUM('customer','device','repair_order','product') NOT NULL,
  field_key VARCHAR(60) NOT NULL, label VARCHAR(200) NOT NULL,
  label_fa VARCHAR(200) NULL,
  field_type ENUM('text','textarea','number','date','boolean','select') NOT NULL,
  help_text VARCHAR(500) NULL, placeholder VARCHAR(200) NULL,
  required TINYINT(1) NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0,
  section VARCHAR(100) NULL, validation JSON NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_cf (business_id, entity_type, field_key),
  CONSTRAINT fk_cf_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

CREATE TABLE custom_field_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  field_id BIGINT UNSIGNED NOT NULL,
  label VARCHAR(200) NOT NULL, sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  KEY ix_cfo (field_id),
  CONSTRAINT fk_cfo_f FOREIGN KEY (field_id)
    REFERENCES custom_field_definitions(id)
) ENGINE=InnoDB;

CREATE TABLE custom_field_values (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  entity_type VARCHAR(40) NOT NULL,      -- polymorphic; backend enforces
  entity_id BIGINT UNSIGNED NOT NULL,    -- ownership + existence (SRS 20.5)
  field_id BIGINT UNSIGNED NOT NULL,
  value JSON NULL,
  UNIQUE KEY uq_cfv (entity_type, entity_id, field_id),
  KEY ix_cfv_biz (business_id),
  CONSTRAINT fk_cfv_f FOREIGN KEY (field_id)
    REFERENCES custom_field_definitions(id)
) ENGINE=InnoDB;
-- For strict FK integrity, entity-specific value tables may replace this
-- single table at schema review (SRS 20.5).

-- ---------------------------------------------------------------------
-- Audit, files, notifications
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (                  -- append-only
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NULL, actor_user_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL, entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(80) NULL, summary JSON NULL,
  request_id VARCHAR(40) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY ix_audit (business_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE file_attachments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  entity_type VARCHAR(40) NOT NULL, entity_id BIGINT UNSIGNED NOT NULL,
  stored_name VARCHAR(120) NOT NULL, original_name VARCHAR(200) NOT NULL,
  mime_type VARCHAR(100) NOT NULL, size BIGINT NOT NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY ix_fa (business_id, entity_type, entity_id),
  CONSTRAINT fk_fa_biz FOREIGN KEY (business_id) REFERENCES businesses(id)
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(60) NOT NULL, title VARCHAR(300) NOT NULL,
  body VARCHAR(1000) NULL,
  entity_type VARCHAR(40) NULL, entity_id BIGINT UNSIGNED NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY ix_notif (member_id, is_read),
  CONSTRAINT fk_notif_member FOREIGN KEY (member_id) REFERENCES business_users(id)
) ENGINE=InnoDB;
