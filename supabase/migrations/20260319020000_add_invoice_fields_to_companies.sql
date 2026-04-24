-- Migration 54-1a: Add invoice-related fields to companies

ALTER TABLE companies
  ADD COLUMN invoice_registration_number TEXT,
  ADD COLUMN last_invoice_seq BIGINT NOT NULL DEFAULT 0;

ALTER TABLE companies
  ADD CONSTRAINT chk_invoice_registration_number
  CHECK (
    invoice_registration_number IS NULL
    OR invoice_registration_number ~ '^T[0-9]{13}$'
  );

CREATE INDEX idx_companies_invoice_reg_number
  ON companies(invoice_registration_number)
  WHERE invoice_registration_number IS NOT NULL;
