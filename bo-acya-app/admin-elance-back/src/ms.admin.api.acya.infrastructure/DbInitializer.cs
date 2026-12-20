using Microsoft.EntityFrameworkCore;
using ms.admin.api.acya.core.Entities;
using System;
using System.Linq;

namespace ms.admin.api.acya.infrastructure
{
    public static class DbInitializer
    {
        public static void Initialize(MasterDbContext context)
        {
            // 1. Create tables if not exist using raw SQL (preserving exact case for EF compatibility)
            context.Database.ExecuteSqlRaw(@"
                CREATE TABLE IF NOT EXISTS public.bo_tbl_enterprise (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""Slug"" VARCHAR(100) UNIQUE NOT NULL,
                    ""Name"" VARCHAR(255) NOT NULL,
                    ""Email"" VARCHAR(255),
                    ""Phone"" VARCHAR(50),
                    ""SchemaName"" VARCHAR(100) UNIQUE NOT NULL,
                    ""ConnectionString"" TEXT NOT NULL,
                    ""IsActive"" BOOLEAN DEFAULT FALSE,
                    ""Plan"" VARCHAR(50) DEFAULT 'Trial',
                    ""Status"" VARCHAR(50) DEFAULT 'Pending',
                    ""CreatedAt"" TIMESTAMPTZ DEFAULT NOW(),
                    ""ActivatedAt"" TIMESTAMPTZ,
                    ""Notes"" TEXT,
                    ""LogoUrl"" VARCHAR(255),
                    ""FaviconUrl"" VARCHAR(255),
                    ""PrimaryColor"" VARCHAR(50),
                    ""CustomDomain"" VARCHAR(255),
                    ""Language"" VARCHAR(10),
                    ""Currency"" VARCHAR(10),
                    ""CustomDomainConfigured"" BOOLEAN DEFAULT FALSE,
                    ""IsSalingWood"" BOOLEAN DEFAULT FALSE,
                    ""IsManagingConstructions"" BOOLEAN DEFAULT FALSE,
                    ""IsManagingProduction"" BOOLEAN DEFAULT FALSE,
                    ""PlanPrice"" NUMERIC(18, 2) DEFAULT 0
                );
            ");

            // Ensure columns added in updates exist in case the table was created manually before
            context.Database.ExecuteSqlRaw(@"
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""ActivatedAt"" TIMESTAMPTZ;
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""Status"" VARCHAR(50) DEFAULT 'Pending';
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""Notes"" TEXT;
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""LogoUrl"" VARCHAR(255);
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""FaviconUrl"" VARCHAR(255);
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""PrimaryColor"" VARCHAR(50);
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""CustomDomain"" VARCHAR(255);
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""Language"" VARCHAR(10);
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""Currency"" VARCHAR(10);
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""CustomDomainConfigured"" BOOLEAN DEFAULT FALSE;
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""IsManagingConstructions"" BOOLEAN DEFAULT FALSE;
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""IsManagingProduction"" BOOLEAN DEFAULT FALSE;
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""PlanPrice"" NUMERIC(18, 2) DEFAULT 0;
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""RneDocumentUrl"" TEXT;
                ALTER TABLE public.bo_tbl_enterprise ADD COLUMN IF NOT EXISTS ""MaxConnectedUsers"" INTEGER NOT NULL DEFAULT 5;
            ");

            // Create SaaS lifecycle tables
            context.Database.ExecuteSqlRaw(@"
                CREATE TABLE IF NOT EXISTS public.bo_tbl_tenant_active_sessions (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""SessionId"" VARCHAR(100) UNIQUE NOT NULL,
                    ""TenantId"" BIGINT NOT NULL REFERENCES public.bo_tbl_enterprise(""Id"") ON DELETE CASCADE,
                    ""TenantSlug"" VARCHAR(100) NOT NULL,
                    ""UserId"" INTEGER NOT NULL,
                    ""Username"" VARCHAR(150) NOT NULL,
                    ""CreatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    ""ExpiresAt"" TIMESTAMPTZ NOT NULL,
                    ""LastActivityAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    ""IsRevoked"" BOOLEAN NOT NULL DEFAULT FALSE,
                    ""RevokedAt"" TIMESTAMPTZ
                );

                CREATE INDEX IF NOT EXISTS idx_bo_tbl_tenant_active_sessions_tenant_active
                    ON public.bo_tbl_tenant_active_sessions (""TenantId"", ""IsRevoked"", ""ExpiresAt"");

                CREATE INDEX IF NOT EXISTS idx_bo_tbl_tenant_active_sessions_slug_active
                    ON public.bo_tbl_tenant_active_sessions (""TenantSlug"", ""IsRevoked"", ""ExpiresAt"");

                CREATE TABLE IF NOT EXISTS public.bo_tbl_tenant_subscriptions (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""TenantId"" BIGINT NOT NULL REFERENCES public.bo_tbl_enterprise(""Id"") ON DELETE CASCADE,
                    ""Plan"" VARCHAR(50) NOT NULL,
                    ""Status"" VARCHAR(50) NOT NULL,
                    ""StartDate"" TIMESTAMPTZ NOT NULL,
                    ""EndDate"" TIMESTAMPTZ NOT NULL,
                    ""Price"" NUMERIC(18, 2) NOT NULL,
                    ""CreatedAt"" TIMESTAMPTZ DEFAULT NOW()
                );

                CREATE TABLE IF NOT EXISTS public.bo_tbl_tenant_invoices (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""TenantId"" BIGINT NOT NULL REFERENCES public.bo_tbl_enterprise(""Id"") ON DELETE CASCADE,
                    ""InvoiceNumber"" VARCHAR(100) UNIQUE NOT NULL,
                    ""Amount"" NUMERIC(18, 2) NOT NULL,
                    ""Currency"" VARCHAR(10) NOT NULL,
                    ""Status"" VARCHAR(50) NOT NULL,
                    ""BillingDate"" TIMESTAMPTZ NOT NULL,
                    ""DueDate"" TIMESTAMPTZ NOT NULL,
                    ""CreatedAt"" TIMESTAMPTZ DEFAULT NOW()
                );

                CREATE TABLE IF NOT EXISTS public.bo_tbl_tenant_payments (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""TenantId"" BIGINT NOT NULL REFERENCES public.bo_tbl_enterprise(""Id"") ON DELETE CASCADE,
                    ""InvoiceId"" BIGINT NOT NULL REFERENCES public.bo_tbl_tenant_invoices(""Id"") ON DELETE CASCADE,
                    ""Amount"" NUMERIC(18, 2) NOT NULL,
                    ""PaymentDate"" TIMESTAMPTZ NOT NULL,
                    ""PaymentMethod"" VARCHAR(50) NOT NULL,
                    ""TransactionId"" VARCHAR(100),
                    ""Status"" VARCHAR(50) NOT NULL,
                    ""CreatedAt"" TIMESTAMPTZ DEFAULT NOW()
                );

                CREATE TABLE IF NOT EXISTS public.bo_tbl_master_audit_logs (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""TenantId"" BIGINT REFERENCES public.bo_tbl_enterprise(""Id"") ON DELETE SET NULL,
                    ""Action"" VARCHAR(100) NOT NULL,
                    ""Details"" TEXT,
                    ""PerformedBy"" VARCHAR(100) NOT NULL,
                    ""Timestamp"" TIMESTAMPTZ DEFAULT NOW()
                );

                CREATE TABLE IF NOT EXISTS public.bo_tbl_backup_jobs (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""TenantId"" BIGINT NOT NULL REFERENCES public.bo_tbl_enterprise(""Id"") ON DELETE CASCADE,
                    ""Type"" VARCHAR(50) NOT NULL,
                    ""Status"" VARCHAR(50) NOT NULL,
                    ""FilePath"" VARCHAR(255) NOT NULL,
                    ""CreatedAt"" TIMESTAMPTZ DEFAULT NOW(),
                    ""CompletedAt"" TIMESTAMPTZ,
                    ""ErrorMessage"" TEXT
                );
            ");

            context.Database.ExecuteSqlRaw(@"
                CREATE TABLE IF NOT EXISTS public.bo_tbl_super_admin_users (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""Username"" VARCHAR(100) UNIQUE NOT NULL,
                    ""PasswordHash"" VARCHAR(255) NOT NULL,
                    ""FullName"" VARCHAR(150),
                    ""Email"" VARCHAR(255),
                    ""Role"" VARCHAR(50) NOT NULL DEFAULT 'SUPER_ADMIN',
                    ""IsActive"" BOOLEAN DEFAULT TRUE,
                    ""CreatedAt"" TIMESTAMPTZ DEFAULT NOW(),
                    ""UpdatedAt"" TIMESTAMPTZ
                );

                ALTER TABLE public.bo_tbl_super_admin_users
                    ADD COLUMN IF NOT EXISTS ""FullName"" VARCHAR(150),
                    ADD COLUMN IF NOT EXISTS ""Role"" VARCHAR(50) NOT NULL DEFAULT 'SUPER_ADMIN',
                    ADD COLUMN IF NOT EXISTS ""UpdatedAt"" TIMESTAMPTZ;

                UPDATE public.bo_tbl_super_admin_users
                SET ""Role"" = 'SUPER_ADMIN'
                WHERE ""Role"" IS NULL OR TRIM(""Role"") = '';

                CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_customers (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""CompanyName"" VARCHAR(255) NOT NULL,
                    ""Status"" VARCHAR(50) NOT NULL DEFAULT 'Prospect',
                    ""LeadSource"" VARCHAR(50) NOT NULL DEFAULT 'Other',
                    ""Industry"" VARCHAR(120),
                    ""TaxId"" VARCHAR(100),
                    ""Address"" VARCHAR(500),
                    ""City"" VARCHAR(120),
                    ""Governorate"" VARCHAR(120),
                    ""Country"" VARCHAR(120) DEFAULT 'Tunisie',
                    ""Website"" VARCHAR(255),
                    ""EnterpriseId"" BIGINT UNIQUE REFERENCES public.bo_tbl_enterprise(""Id"") ON DELETE SET NULL,
                    ""OwnerUserId"" BIGINT REFERENCES public.bo_tbl_super_admin_users(""Id"") ON DELETE SET NULL,
                    ""InternalNotes"" TEXT,
                    ""ConvertedAt"" TIMESTAMPTZ,
                    ""IsDeleted"" BOOLEAN NOT NULL DEFAULT FALSE,
                    ""CreatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    ""UpdatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );

                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_customers_status ON public.bo_tbl_crm_customers (""Status"") WHERE ""IsDeleted"" = FALSE;
                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_customers_owner ON public.bo_tbl_crm_customers (""OwnerUserId"") WHERE ""IsDeleted"" = FALSE;
                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_customers_created ON public.bo_tbl_crm_customers (""CreatedAt"");

                CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_contacts (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""CustomerId"" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers(""Id"") ON DELETE CASCADE,
                    ""FirstName"" VARCHAR(120) NOT NULL,
                    ""LastName"" VARCHAR(120) NOT NULL,
                    ""Role"" VARCHAR(50) NOT NULL DEFAULT 'Manager',
                    ""JobTitle"" VARCHAR(120),
                    ""Email"" VARCHAR(255),
                    ""Phone"" VARCHAR(60),
                    ""IsPrimary"" BOOLEAN NOT NULL DEFAULT FALSE,
                    ""Notes"" TEXT,
                    ""IsDeleted"" BOOLEAN NOT NULL DEFAULT FALSE,
                    ""CreatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );

                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_contacts_customer ON public.bo_tbl_crm_contacts (""CustomerId"") WHERE ""IsDeleted"" = FALSE;

                CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_contact_channels (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""CustomerId"" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers(""Id"") ON DELETE CASCADE,
                    ""ContactId"" BIGINT REFERENCES public.bo_tbl_crm_contacts(""Id"") ON DELETE SET NULL,
                    ""ChannelType"" VARCHAR(30) NOT NULL DEFAULT 'Phone',
                    ""Value"" VARCHAR(255) NOT NULL,
                    ""Label"" VARCHAR(100),
                    ""IsPrimary"" BOOLEAN NOT NULL DEFAULT FALSE,
                    ""CreatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );

                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_channels_customer ON public.bo_tbl_crm_contact_channels (""CustomerId"");

                CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_opportunities (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""CustomerId"" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers(""Id"") ON DELETE CASCADE,
                    ""Title"" VARCHAR(255) NOT NULL,
                    ""Stage"" VARCHAR(50) NOT NULL DEFAULT 'NewLead',
                    ""ExpectedRevenue"" NUMERIC(18, 2) NOT NULL DEFAULT 0,
                    ""Currency"" VARCHAR(10) NOT NULL DEFAULT 'TND',
                    ""Probability"" INTEGER NOT NULL DEFAULT 20,
                    ""ExpectedCloseDate"" TIMESTAMPTZ,
                    ""LeadSource"" VARCHAR(50) NOT NULL DEFAULT 'Other',
                    ""OwnerUserId"" BIGINT REFERENCES public.bo_tbl_super_admin_users(""Id"") ON DELETE SET NULL,
                    ""Notes"" TEXT,
                    ""LostReason"" VARCHAR(500),
                    ""ClosedAt"" TIMESTAMPTZ,
                    ""IsDeleted"" BOOLEAN NOT NULL DEFAULT FALSE,
                    ""CreatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    ""UpdatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );

                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_opportunities_customer ON public.bo_tbl_crm_opportunities (""CustomerId"") WHERE ""IsDeleted"" = FALSE;
                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_opportunities_stage ON public.bo_tbl_crm_opportunities (""Stage"") WHERE ""IsDeleted"" = FALSE;

                CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_interactions (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""CustomerId"" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers(""Id"") ON DELETE CASCADE,
                    ""OpportunityId"" BIGINT REFERENCES public.bo_tbl_crm_opportunities(""Id"") ON DELETE SET NULL,
                    ""ContactId"" BIGINT REFERENCES public.bo_tbl_crm_contacts(""Id"") ON DELETE SET NULL,
                    ""Type"" VARCHAR(50) NOT NULL DEFAULT 'Note',
                    ""Subject"" VARCHAR(255) NOT NULL,
                    ""Content"" TEXT,
                    ""OccurredAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    ""CreatedByUserId"" BIGINT REFERENCES public.bo_tbl_super_admin_users(""Id"") ON DELETE SET NULL,
                    ""CreatedByName"" VARCHAR(150) NOT NULL DEFAULT '',
                    ""CreatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );

                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_interactions_customer ON public.bo_tbl_crm_interactions (""CustomerId"", ""OccurredAt"" DESC);

                CREATE TABLE IF NOT EXISTS public.bo_tbl_crm_activities (
                    ""Id"" BIGSERIAL PRIMARY KEY,
                    ""CustomerId"" BIGINT NOT NULL REFERENCES public.bo_tbl_crm_customers(""Id"") ON DELETE CASCADE,
                    ""OpportunityId"" BIGINT REFERENCES public.bo_tbl_crm_opportunities(""Id"") ON DELETE SET NULL,
                    ""ContactId"" BIGINT REFERENCES public.bo_tbl_crm_contacts(""Id"") ON DELETE SET NULL,
                    ""Type"" VARCHAR(50) NOT NULL DEFAULT 'Call',
                    ""Title"" VARCHAR(255) NOT NULL,
                    ""Description"" TEXT,
                    ""DueDate"" TIMESTAMPTZ NOT NULL,
                    ""Status"" VARCHAR(50) NOT NULL DEFAULT 'Pending',
                    ""Priority"" VARCHAR(30) NOT NULL DEFAULT 'Medium',
                    ""AssignedToUserId"" BIGINT REFERENCES public.bo_tbl_super_admin_users(""Id"") ON DELETE SET NULL,
                    ""CompletedAt"" TIMESTAMPTZ,
                    ""CompletionNotes"" TEXT,
                    ""CreatedByUserId"" BIGINT REFERENCES public.bo_tbl_super_admin_users(""Id"") ON DELETE SET NULL,
                    ""CreatedAt"" TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );

                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_activities_due ON public.bo_tbl_crm_activities (""Status"", ""DueDate"");
                CREATE INDEX IF NOT EXISTS idx_bo_tbl_crm_activities_assigned ON public.bo_tbl_crm_activities (""AssignedToUserId"", ""Status"");

                INSERT INTO public.bo_tbl_crm_customers (""CompanyName"", ""Status"", ""LeadSource"", ""EnterpriseId"", ""ConvertedAt"", ""CreatedAt"", ""UpdatedAt"")
                SELECT
                    e.""Name"",
                    CASE
                        WHEN e.""Status"" IN ('Active', 'Trial') OR e.""IsActive"" = TRUE THEN 'Active'
                        WHEN e.""Status"" = 'Pending' THEN 'Prospect'
                        WHEN e.""Status"" IN ('Suspended', 'Expired') THEN 'Inactive'
                        ELSE 'Former'
                    END,
                    'Inbound',
                    e.""Id"",
                    COALESCE(e.""ActivatedAt"", e.""CreatedAt""),
                    COALESCE(e.""CreatedAt"", NOW()),
                    NOW()
                FROM public.bo_tbl_enterprise e
                WHERE NOT EXISTS (
                    SELECT 1 FROM public.bo_tbl_crm_customers c WHERE c.""EnterpriseId"" = e.""Id""
                );

                INSERT INTO public.bo_tbl_crm_contact_channels (""CustomerId"", ""ChannelType"", ""Value"", ""Label"", ""IsPrimary"")
                SELECT c.""Id"", 'Email', e.""Email"", 'Principal', TRUE
                FROM public.bo_tbl_crm_customers c
                INNER JOIN public.bo_tbl_enterprise e ON e.""Id"" = c.""EnterpriseId""
                WHERE e.""Email"" IS NOT NULL AND TRIM(e.""Email"") <> ''
                  AND NOT EXISTS (
                      SELECT 1 FROM public.bo_tbl_crm_contact_channels ch
                      WHERE ch.""CustomerId"" = c.""Id"" AND ch.""ChannelType"" = 'Email' AND LOWER(ch.""Value"") = LOWER(e.""Email"")
                  );

                INSERT INTO public.bo_tbl_crm_contact_channels (""CustomerId"", ""ChannelType"", ""Value"", ""Label"", ""IsPrimary"")
                SELECT c.""Id"", 'Phone', e.""Phone"", 'Principal', TRUE
                FROM public.bo_tbl_crm_customers c
                INNER JOIN public.bo_tbl_enterprise e ON e.""Id"" = c.""EnterpriseId""
                WHERE e.""Phone"" IS NOT NULL AND TRIM(e.""Phone"") <> ''
                  AND NOT EXISTS (
                      SELECT 1 FROM public.bo_tbl_crm_contact_channels ch
                      WHERE ch.""CustomerId"" = c.""Id"" AND ch.""ChannelType"" = 'Phone' AND ch.""Value"" = e.""Phone""
                  );

                CREATE TABLE IF NOT EXISTS public.bo_tbl_platform_settings (
                    ""Key"" VARCHAR(100) PRIMARY KEY,
                    ""Value"" TEXT NOT NULL,
                    ""UpdatedAt"" TIMESTAMPTZ DEFAULT NOW()
                );

                INSERT INTO public.bo_tbl_platform_settings (""Key"", ""Value"", ""UpdatedAt"")
                VALUES ('RneRequired', 'true', NOW())
                ON CONFLICT (""Key"") DO NOTHING;

                INSERT INTO public.bo_tbl_platform_settings (""Key"", ""Value"", ""UpdatedAt"")
                VALUES ('BillingReminderIntervals', '{""beforeDueDays"":[7,3],""onDueDate"":true,""afterDueIntervalDays"":7,""subscriptionExpiringBeforeDays"":[7,3]}', NOW())
                ON CONFLICT (""Key"") DO NOTHING;
            ");

            // 2. Seed super admin user if not exists or upgrade legacy plaintext password
            var adminUser = context.SuperAdminUsers.FirstOrDefault(u => u.Username == "admin");
            if (adminUser == null)
            {
                context.SuperAdminUsers.Add(new SuperAdminUser
                {
                    Username = "admin",
                    PasswordHash = HashInitialPassword("adminpassword"),
                    Email = "admin@acya.site",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                });
                context.SaveChanges();
            }
            else if (!adminUser.PasswordHash.StartsWith("PBKDF2$"))
            {
                adminUser.PasswordHash = HashInitialPassword(adminUser.PasswordHash);
                context.SaveChanges();
            }
        }

        private static string HashInitialPassword(string password)
        {
            byte[] salt = System.Security.Cryptography.RandomNumberGenerator.GetBytes(16);
            byte[] hash = System.Security.Cryptography.Rfc2898DeriveBytes.Pbkdf2(
                System.Text.Encoding.UTF8.GetBytes(password),
                salt,
                100_000,
                System.Security.Cryptography.HashAlgorithmName.SHA512,
                64
            );
            return $"PBKDF2$SHA512$100000${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
        }
    }
}
