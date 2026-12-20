using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ms.admin.api.acya.core.Entities;

namespace ms.admin.api.acya.infrastructure.Configurations
{
    public class CrmCustomerConfiguration : IEntityTypeConfiguration<CrmCustomer>
    {
        public void Configure(EntityTypeBuilder<CrmCustomer> builder)
        {
            builder.ToTable("bo_tbl_crm_customers", "public");
            builder.HasKey(x => x.Id);

            builder.Property(x => x.CompanyName).IsRequired().HasMaxLength(255);
            builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(50);
            builder.Property(x => x.LeadSource).HasConversion<string>().HasMaxLength(50);
            builder.Property(x => x.Industry).HasMaxLength(120);
            builder.Property(x => x.TaxId).HasMaxLength(100);
            builder.Property(x => x.Address).HasMaxLength(500);
            builder.Property(x => x.City).HasMaxLength(120);
            builder.Property(x => x.Governorate).HasMaxLength(120);
            builder.Property(x => x.Country).HasMaxLength(120);
            builder.Property(x => x.Website).HasMaxLength(255);
            builder.Property(x => x.CreatedAt).HasDefaultValueSql("NOW()");
            builder.Property(x => x.UpdatedAt).HasDefaultValueSql("NOW()");

            builder.HasIndex(x => x.EnterpriseId).IsUnique();

            builder.HasOne(x => x.Enterprise)
                .WithMany()
                .HasForeignKey(x => x.EnterpriseId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.HasOne(x => x.OwnerUser)
                .WithMany()
                .HasForeignKey(x => x.OwnerUserId)
                .OnDelete(DeleteBehavior.SetNull);
        }
    }

    public class CrmContactConfiguration : IEntityTypeConfiguration<CrmContact>
    {
        public void Configure(EntityTypeBuilder<CrmContact> builder)
        {
            builder.ToTable("bo_tbl_crm_contacts", "public");
            builder.HasKey(x => x.Id);

            builder.Property(x => x.FirstName).IsRequired().HasMaxLength(120);
            builder.Property(x => x.LastName).IsRequired().HasMaxLength(120);
            builder.Property(x => x.Role).HasConversion<string>().HasMaxLength(50);
            builder.Property(x => x.JobTitle).HasMaxLength(120);
            builder.Property(x => x.Email).HasMaxLength(255);
            builder.Property(x => x.Phone).HasMaxLength(60);
            builder.Property(x => x.CreatedAt).HasDefaultValueSql("NOW()");

            builder.HasOne(x => x.Customer)
                .WithMany(c => c.Contacts)
                .HasForeignKey(x => x.CustomerId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }

    public class CrmContactChannelConfiguration : IEntityTypeConfiguration<CrmContactChannel>
    {
        public void Configure(EntityTypeBuilder<CrmContactChannel> builder)
        {
            builder.ToTable("bo_tbl_crm_contact_channels", "public");
            builder.HasKey(x => x.Id);

            builder.Property(x => x.ChannelType).HasConversion<string>().HasMaxLength(30);
            builder.Property(x => x.Value).IsRequired().HasMaxLength(255);
            builder.Property(x => x.Label).HasMaxLength(100);
            builder.Property(x => x.CreatedAt).HasDefaultValueSql("NOW()");

            builder.HasOne(x => x.Customer)
                .WithMany(c => c.Channels)
                .HasForeignKey(x => x.CustomerId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasOne(x => x.Contact)
                .WithMany()
                .HasForeignKey(x => x.ContactId)
                .OnDelete(DeleteBehavior.SetNull);
        }
    }

    public class CrmOpportunityConfiguration : IEntityTypeConfiguration<CrmOpportunity>
    {
        public void Configure(EntityTypeBuilder<CrmOpportunity> builder)
        {
            builder.ToTable("bo_tbl_crm_opportunities", "public");
            builder.HasKey(x => x.Id);

            builder.Property(x => x.Title).IsRequired().HasMaxLength(255);
            builder.Property(x => x.Stage).HasConversion<string>().HasMaxLength(50);
            builder.Property(x => x.ExpectedRevenue).HasPrecision(18, 2);
            builder.Property(x => x.Currency).IsRequired().HasMaxLength(10);
            builder.Property(x => x.LeadSource).HasConversion<string>().HasMaxLength(50);
            builder.Property(x => x.LostReason).HasMaxLength(500);
            builder.Property(x => x.CreatedAt).HasDefaultValueSql("NOW()");
            builder.Property(x => x.UpdatedAt).HasDefaultValueSql("NOW()");

            builder.HasOne(x => x.Customer)
                .WithMany(c => c.Opportunities)
                .HasForeignKey(x => x.CustomerId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasOne(x => x.OwnerUser)
                .WithMany()
                .HasForeignKey(x => x.OwnerUserId)
                .OnDelete(DeleteBehavior.SetNull);
        }
    }

    public class CrmInteractionConfiguration : IEntityTypeConfiguration<CrmInteraction>
    {
        public void Configure(EntityTypeBuilder<CrmInteraction> builder)
        {
            builder.ToTable("bo_tbl_crm_interactions", "public");
            builder.HasKey(x => x.Id);

            builder.Property(x => x.Type).HasConversion<string>().HasMaxLength(50);
            builder.Property(x => x.Subject).IsRequired().HasMaxLength(255);
            builder.Property(x => x.CreatedByName).IsRequired().HasMaxLength(150);
            builder.Property(x => x.OccurredAt).HasDefaultValueSql("NOW()");
            builder.Property(x => x.CreatedAt).HasDefaultValueSql("NOW()");

            builder.HasOne(x => x.Customer)
                .WithMany(c => c.Interactions)
                .HasForeignKey(x => x.CustomerId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasOne(x => x.Opportunity)
                .WithMany()
                .HasForeignKey(x => x.OpportunityId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.HasOne(x => x.Contact)
                .WithMany()
                .HasForeignKey(x => x.ContactId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.HasOne(x => x.CreatedByUser)
                .WithMany()
                .HasForeignKey(x => x.CreatedByUserId)
                .OnDelete(DeleteBehavior.SetNull);
        }
    }

    public class CrmActivityConfiguration : IEntityTypeConfiguration<CrmActivity>
    {
        public void Configure(EntityTypeBuilder<CrmActivity> builder)
        {
            builder.ToTable("bo_tbl_crm_activities", "public");
            builder.HasKey(x => x.Id);

            builder.Property(x => x.Type).HasConversion<string>().HasMaxLength(50);
            builder.Property(x => x.Title).IsRequired().HasMaxLength(255);
            builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(50);
            builder.Property(x => x.Priority).HasConversion<string>().HasMaxLength(30);
            builder.Property(x => x.CreatedAt).HasDefaultValueSql("NOW()");

            builder.HasOne(x => x.Customer)
                .WithMany(c => c.Activities)
                .HasForeignKey(x => x.CustomerId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasOne(x => x.Opportunity)
                .WithMany()
                .HasForeignKey(x => x.OpportunityId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.HasOne(x => x.Contact)
                .WithMany()
                .HasForeignKey(x => x.ContactId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.HasOne(x => x.AssignedToUser)
                .WithMany()
                .HasForeignKey(x => x.AssignedToUserId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.HasOne(x => x.CreatedByUser)
                .WithMany()
                .HasForeignKey(x => x.CreatedByUserId)
                .OnDelete(DeleteBehavior.SetNull);
        }
    }
}
