using Microsoft.EntityFrameworkCore;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.infrastructure.Configurations;

namespace ms.admin.api.acya.infrastructure
{
    public class MasterDbContext : DbContext
    {
        public MasterDbContext(DbContextOptions<MasterDbContext> options) : base(options)
        {
        }

        public DbSet<MasterEnterprise> Enterprises { get; set; } = null!;
        public DbSet<SuperAdminUser> SuperAdminUsers { get; set; } = null!;
        public DbSet<TenantSubscription> TenantSubscriptions { get; set; } = null!;
        public DbSet<TenantInvoice> TenantInvoices { get; set; } = null!;
        public DbSet<TenantPayment> TenantPayments { get; set; } = null!;
        public DbSet<MasterAuditLog> MasterAuditLogs { get; set; } = null!;
        public DbSet<BackupJob> BackupJobs { get; set; } = null!;
        public DbSet<PlatformSetting> PlatformSettings { get; set; } = null!;
        public DbSet<EmailLog> EmailLogs { get; set; } = null!;
        public DbSet<EmailLogEvent> EmailLogEvents { get; set; } = null!;
        public DbSet<TenantActiveSession> TenantActiveSessions { get; set; } = null!;
        public DbSet<CrmCustomer> CrmCustomers { get; set; } = null!;
        public DbSet<CrmContact> CrmContacts { get; set; } = null!;
        public DbSet<CrmContactChannel> CrmContactChannels { get; set; } = null!;
        public DbSet<CrmOpportunity> CrmOpportunities { get; set; } = null!;
        public DbSet<CrmInteraction> CrmInteractions { get; set; } = null!;
        public DbSet<CrmActivity> CrmActivities { get; set; } = null!;

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            
            modelBuilder.ApplyConfiguration(new MasterEnterpriseConfiguration());
            modelBuilder.ApplyConfiguration(new SuperAdminUserConfiguration());
            modelBuilder.ApplyConfiguration(new TenantSubscriptionConfiguration());
            modelBuilder.ApplyConfiguration(new TenantInvoiceConfiguration());
            modelBuilder.ApplyConfiguration(new TenantPaymentConfiguration());
            modelBuilder.ApplyConfiguration(new MasterAuditLogConfiguration());
            modelBuilder.ApplyConfiguration(new BackupJobConfiguration());
            modelBuilder.ApplyConfiguration(new EmailLogConfiguration());
            modelBuilder.ApplyConfiguration(new EmailLogEventConfiguration());
            modelBuilder.ApplyConfiguration(new TenantActiveSessionConfiguration());
            modelBuilder.ApplyConfiguration(new CrmCustomerConfiguration());
            modelBuilder.ApplyConfiguration(new CrmContactConfiguration());
            modelBuilder.ApplyConfiguration(new CrmContactChannelConfiguration());
            modelBuilder.ApplyConfiguration(new CrmOpportunityConfiguration());
            modelBuilder.ApplyConfiguration(new CrmInteractionConfiguration());
            modelBuilder.ApplyConfiguration(new CrmActivityConfiguration());

            modelBuilder.Entity<PlatformSetting>(entity =>
            {
                entity.ToTable("bo_tbl_platform_settings", "public");
                entity.HasKey(e => e.Key);
                entity.Property(e => e.Key).HasColumnName("Key").HasMaxLength(100);
                entity.Property(e => e.Value).HasColumnName("Value");
                entity.Property(e => e.UpdatedAt).HasColumnName("UpdatedAt");
            });
        }
    }
}
