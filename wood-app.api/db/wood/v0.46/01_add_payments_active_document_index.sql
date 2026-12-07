-- Migration: v0.46/01_add_payments_active_document_index.sql
-- Description: Add partial index on tbl_payments (documentid) WHERE isdeleted = false
--              across all tenant schemas and public to accelerate batch document payment
--              summary aggregation on Delivery Notes (BL) and Invoices lists.
-- Safety: Strictly idempotent (IF EXISTS / IF NOT EXISTS), no schema/column modifications, no data mutations.

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (
        SELECT schema_name
        FROM information_schema.schemata
        WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public'
    ) LOOP
        IF EXISTS (
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = r.schema_name
              AND table_name = 'tbl_payments'
        ) THEN
            EXECUTE format('
                CREATE INDEX IF NOT EXISTS idx_tbl_payments_documentid_active
                ON %I.tbl_payments (documentid)
                WHERE isdeleted = false;
            ', r.schema_name);
        END IF;
    END LOOP;
END $$;
