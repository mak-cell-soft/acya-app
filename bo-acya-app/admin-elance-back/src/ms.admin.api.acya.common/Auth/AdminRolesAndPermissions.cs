using System;
using System.Collections.Generic;
using System.Linq;

namespace ms.admin.api.acya.common.Auth
{
    public static class AdminRoles
    {
        public const string SuperAdmin = "SUPER_ADMIN";
        public const string Sales = "SALES";
        public const string AccountManager = "ACCOUNT_MANAGER";
        public const string Support = "SUPPORT";
        public const string Viewer = "VIEWER";

        public static readonly IReadOnlyList<string> All = new[]
        {
            SuperAdmin,
            Sales,
            AccountManager,
            Support,
            Viewer
        };

        public static bool IsValid(string? role) =>
            !string.IsNullOrWhiteSpace(role) && All.Contains(role.Trim().ToUpperInvariant());

        public static string Normalize(string? role) =>
            IsValid(role) ? role!.Trim().ToUpperInvariant() : Viewer;
    }

    public static class AdminPermissions
    {
        public const string DashboardRead = "dashboard.read";
        public const string CrmRead = "crm.read";
        public const string CrmWrite = "crm.write";
        public const string CrmDelete = "crm.delete";
        public const string CrmPipeline = "crm.pipeline";
        public const string CrmConvert = "crm.convert";
        public const string SupportRead = "support.read";
        public const string SupportManage = "support.manage";
        public const string TenantsRead = "tenants.read";
        public const string TenantsManage = "tenants.manage";
        public const string BillingRead = "billing.read";
        public const string BillingManage = "billing.manage";
        public const string AuditRead = "audit.read";
        public const string UsersManage = "users.manage";

        public static readonly IReadOnlyList<string> All = new[]
        {
            DashboardRead,
            CrmRead,
            CrmWrite,
            CrmDelete,
            CrmPipeline,
            CrmConvert,
            SupportRead,
            SupportManage,
            TenantsRead,
            TenantsManage,
            BillingRead,
            BillingManage,
            AuditRead,
            UsersManage
        };

        public static IReadOnlyList<string> GetPermissionsForRole(string? role)
        {
            var normalized = string.IsNullOrWhiteSpace(role)
                ? AdminRoles.SuperAdmin
                : role.Trim().ToUpperInvariant();

            return normalized switch
            {
                AdminRoles.SuperAdmin => All,
                AdminRoles.AccountManager => new[]
                {
                    DashboardRead,
                    CrmRead, CrmWrite, CrmPipeline, CrmConvert,
                    SupportRead, SupportManage,
                    TenantsRead, BillingRead, AuditRead
                },
                AdminRoles.Sales => new[]
                {
                    DashboardRead,
                    CrmRead, CrmWrite, CrmPipeline, CrmConvert,
                    SupportRead, TenantsRead
                },
                AdminRoles.Support => new[]
                {
                    DashboardRead,
                    CrmRead, CrmWrite,
                    SupportRead, SupportManage,
                    TenantsRead
                },
                AdminRoles.Viewer => new[]
                {
                    DashboardRead,
                    CrmRead,
                    SupportRead,
                    TenantsRead
                },
                _ => Array.Empty<string>()
            };
        }
    }
}
