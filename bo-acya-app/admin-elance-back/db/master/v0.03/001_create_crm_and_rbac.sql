-- ACYA CRM & Admin RBAC Migration (v0.03)
-- Idempotent migration on public schema (central ACYA administration domain).
-- Zero-regression: preserves all existing bo_tbl_enterprise and bo_tbl_super_admin_users data.

-- 1. Extend bo_tbl_super_admin_users with FullName, Role, UpdatedAt
ALTER TABLE public.bo_tbl_super_admin_users
    ADD COLUMN IF NOT EXISTS "FullName" VARCHAR(150),
    ADD COLUMN IF NOT EXISTS "Role" VARCHAR(50) NOT NULL DEFAULT 'SUPER_ADMIN',
    ADD COLUMN IF NOT EXISTS "UpdatedAt" TIMESTAMPTZ;

-- Ensure all existing admin users keep SUPER_ADMIN privileges
UPDATE public.bo_tbl_super_admin_users
SET "Role" = 'SUPER_ADMIN'
WHERE "Role" IS NULL OR TRIM("Role") = '';

-- 2. CRM Customers (Companies & Prospects — independent of Élancé tenant provisioning)
CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_customers (
    "Id" BIGSERIAL PRIMARY KEY,
    "CompanyName" VARCHAR(255) NOT NULL,
    "Status" VARCHAR(50) NOT NULL DEFAULT 'Prospect',
    "LeadSource" VARCHAR(50) NOT NULL DEFAULT 'Other',
    "Industry" VARCHAR(120),
    "TaxId" VARCHAR(100),
    "Address" VARCHAR(500),
    "City" VARCHAR(120),
    "Governorate" VARCHAR(120),
    "Country" VARCHAR(120) DEFAULT 'Tunisie',
    "Website" VARCHAR(255),
    "EnterpriseId" BIGINT UNIQUE REFERENCES public.bo_tbl_enterprise("Id") ON DELETE SET NULL,
    "OwnerUserId" BIGINT REFERENCES public.bo_tbl_super_admin_users("Id") ON DELETE SET NULL,
    "InternalNotes" TEXT,
    "ConvertedAt" TIMESTAMPTZ,
    "IsDeleted" BOOLEAN NOT NULL DEFAULT FALSE,
    "CreatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "UpdatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_customers_status ON public.bo_tbl_crm_customers ("Status") WHERE "IsDeleted" = FALSE;
CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_customers_owner ON public.bo_tbl_crm_customers ("OwnerUserId") WHERE "IsDeleted" = FALSE;
CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_customers_created ON public.bo_tbl_crm_customers ("CreatedAt");

-- 3. CRM Contacts (Multiple contact persons per company with roles)
CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_contacts (
    "Id" BIGSERIAL PRIMARY KEY,
    "CustomerId" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers("Id") ON DELETE CASCADE,
    "FirstName" VARCHAR(120) NOT NULL,
    "LastName" VARCHAR(120) NOT NULL,
    "Role" VARCHAR(50) NOT NULL DEFAULT 'Manager',
    "JobTitle" VARCHAR(120),
    "Email" VARCHAR(255),
    "Phone" VARCHAR(60),
    "IsPrimary" BOOLEAN NOT NULL DEFAULT FALSE,
    "Notes" TEXT,
    "IsDeleted" BOOLEAN NOT NULL DEFAULT FALSE,
    "CreatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_contacts_customer ON public.bo_tbl_crm_contacts ("CustomerId") WHERE "IsDeleted" = FALSE;

-- 4. CRM Contact Channels (Multiple phone numbers and email addresses per customer/contact)
CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_contact_channels (
    "Id" BIGSERIAL PRIMARY KEY,
    "CustomerId" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers("Id") ON DELETE CASCADE,
    "ContactId" BIGINT REFERENCES public.bo_tbl_crm_contacts("Id") ON DELETE SET NULL,
    "ChannelType" VARCHAR(30) NOT NULL DEFAULT 'Phone',
    "Value" VARCHAR(255) NOT NULL,
    "Label" VARCHAR(100),
    "IsPrimary" BOOLEAN NOT NULL DEFAULT FALSE,
    "CreatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_channels_customer ON public.bo_tbl_crm_contact_channels ("CustomerId");

-- 5. CRM Opportunities (Sales Pipeline)
CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_opportunities (
    "Id" BIGSERIAL PRIMARY KEY,
    "CustomerId" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers("Id") ON DELETE CASCADE,
    "Title" VARCHAR(255) NOT NULL,
    "Stage" VARCHAR(50) NOT NULL DEFAULT 'NewLead',
    "ExpectedRevenue" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "Currency" VARCHAR(10) NOT NULL DEFAULT 'TND',
    "Probability" INTEGER NOT NULL DEFAULT 20,
    "ExpectedCloseDate" TIMESTAMPTZ,
    "LeadSource" VARCHAR(50) NOT NULL DEFAULT 'Other',
    "OwnerUserId" BIGINT REFERENCES public.bo_tbl_super_admin_users("Id") ON DELETE SET NULL,
    "Notes" TEXT,
    "LostReason" VARCHAR(500),
    "ClosedAt" TIMESTAMPTZ,
    "IsDeleted" BOOLEAN NOT NULL DEFAULT FALSE,
    "CreatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "UpdatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_opportunities_customer ON public.bo_tbl_crm_opportunities ("CustomerId") WHERE "IsDeleted" = FALSE;
CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_opportunities_stage ON public.bo_tbl_crm_opportunities ("Stage") WHERE "IsDeleted" = FALSE;

-- 6. CRM Interactions (Calls, Meetings, Notes, Commercial Emails, System Events)
CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_interactions (
    "Id" BIGSERIAL PRIMARY KEY,
    "CustomerId" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers("Id") ON DELETE CASCADE,
    "OpportunityId" BIGINT REFERENCES public.bo_tbl_crm_opportunities("Id") ON DELETE SET NULL,
    "ContactId" BIGINT REFERENCES public.bo_tbl_crm_contacts("Id") ON DELETE SET NULL,
    "Type" VARCHAR(50) NOT NULL DEFAULT 'Note',
    "Subject" VARCHAR(255) NOT NULL,
    "Content" TEXT,
    "OccurredAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "CreatedByUserId" BIGINT REFERENCES public.bo_tbl_super_admin_users("Id") ON DELETE SET NULL,
    "CreatedByName" VARCHAR(150) NOT NULL DEFAULT '',
    "CreatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_interactions_customer ON public.bo_tbl_crm_interactions ("CustomerId", "OccurredAt" DESC);

-- 7. CRM Activities & Follow-ups (Tasks, Calls, Meetings, Reminders)
CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_activities (
    "Id" BIGSERIAL PRIMARY KEY,
    "CustomerId" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers("Id") ON DELETE CASCADE,
    "OpportunityId" BIGINT REFERENCES public.bo_tbl_crm_opportunities("Id") ON DELETE SET NULL,
    "ContactId" BIGINT REFERENCES public.bo_tbl_crm_contacts("Id") ON DELETE SET NULL,
    "Type" VARCHAR(50) NOT NULL DEFAULT 'Call',
    "Title" VARCHAR(255) NOT NULL,
    "Description" TEXT,
    "DueDate" TIMESTAMPTZ NOT NULL,
    "Status" VARCHAR(50) NOT NULL DEFAULT 'Pending',
    "Priority" VARCHAR(30) NOT NULL DEFAULT 'Medium',
    "AssignedToUserId" BIGINT REFERENCES public.bo_tbl_super_admin_users("Id") ON DELETE SET NULL,
    "CompletedAt" TIMESTAMPTZ,
    "CompletionNotes" TEXT,
    "CreatedByUserId" BIGINT REFERENCES public.bo_tbl_super_admin_users("Id") ON DELETE SET NULL,
    "CreatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_activities_due ON public.bo_tbl_crm_activities ("Status", "DueDate");
CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_activities_assigned ON public.bo_tbl_crm_activities ("AssignedToUserId", "Status");

-- 8. Backfill existing Élancé tenants into bo_tbl_crm_customers (idempotent, zero duplication)
INSERT INTO public.bo_tbl_crm_customers ("CompanyName", "Status", "LeadSource", "EnterpriseId", "ConvertedAt", "CreatedAt", "UpdatedAt")
SELECT
    e."Name",
    CASE
        WHEN e."Status" IN ('Active', 'Trial') OR e."IsActive" = TRUE THEN 'Active'
        WHEN e."Status" = 'Pending' THEN 'Prospect'
        WHEN e."Status" IN ('Suspended', 'Expired') THEN 'Inactive'
        ELSE 'Former'
    END,
    'Inbound',
    e."Id",
    COALESCE(e."ActivatedAt", e."CreatedAt"),
    COALESCE(e."CreatedAt", NOW()),
    NOW()
FROM public.bo_tbl_enterprise e
WHERE NOT EXISTS (
    SELECT 1 FROM public.bo_tbl_crm_customers c WHERE c."EnterpriseId" = e."Id"
);

-- Seed primary email channel for backfilled tenants if missing
INSERT INTO public.bo_tbl_crm_contact_channels ("CustomerId", "ChannelType", "Value", "Label", "IsPrimary")
SELECT c."Id", 'Email', e."Email", 'Principal', TRUE
FROM public.bo_tbl_crm_customers c
INNER JOIN public.bo_tbl_enterprise e ON e."Id" = c."EnterpriseId"
WHERE e."Email" IS NOT NULL AND TRIM(e."Email") <> ''
  AND NOT EXISTS (
      SELECT 1 FROM public.bo_tbl_crm_contact_channels ch
      WHERE ch."CustomerId" = c."Id" AND ch."ChannelType" = 'Email' AND LOWER(ch."Value") = LOWER(e."Email")
  );

-- Seed primary phone channel for backfilled tenants if missing
INSERT INTO public.bo_tbl_crm_contact_channels ("CustomerId", "ChannelType", "Value", "Label", "IsPrimary")
SELECT c."Id", 'Phone', e."Phone", 'Principal', TRUE
FROM public.bo_tbl_crm_customers c
INNER JOIN public.bo_tbl_enterprise e ON e."Id" = c."EnterpriseId"
WHERE e."Phone" IS NOT NULL AND TRIM(e."Phone") <> ''
  AND NOT EXISTS (
      SELECT 1 FROM public.bo_tbl_crm_contact_channels ch
      WHERE ch."CustomerId" = c."Id" AND ch."ChannelType" = 'Phone' AND ch."Value" = e."Phone"
  );
