using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ms.webapp.api.acya.core.Entities;

namespace ms.webapp.api.acya.infrastructure.Configurations.Documents
{
    public class InvoiceBlLineAllocationConfiguration : IEntityTypeConfiguration<InvoiceBlLineAllocation>
    {
        public void Configure(EntityTypeBuilder<InvoiceBlLineAllocation> entity)
        {
            entity.ToTable("tbl_invoice_bl_line_allocation", t =>
            {
                t.HasCheckConstraint("chk_tbl_invoice_bl_line_allocation_qty_positive", "invoiced_quantity > 0");
            });

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");

            entity.Property(e => e.InvoiceDocumentId).HasColumnName("invoice_document_id").IsRequired();
            entity.Property(e => e.InvoiceLineId).HasColumnName("invoice_line_id").IsRequired();
            entity.Property(e => e.SourceBlDocumentId).HasColumnName("source_bl_document_id").IsRequired();
            entity.Property(e => e.SourceBlLineId).HasColumnName("source_bl_line_id").IsRequired();

            entity.Property(e => e.InvoicedQuantity).HasColumnName("invoiced_quantity").HasColumnType("numeric(19,4)").IsRequired();
            entity.Property(e => e.InvoicedNetHt).HasColumnName("invoiced_net_ht").HasColumnType("numeric(19,4)").IsRequired();
            entity.Property(e => e.InvoicedTva).HasColumnName("invoiced_tva").HasColumnType("numeric(19,4)").IsRequired();
            entity.Property(e => e.InvoicedTtc).HasColumnName("invoiced_ttc").HasColumnType("numeric(19,4)").IsRequired();

            entity.Property(e => e.IsDeleted).HasColumnName("is_deleted").HasDefaultValue(false).ValueGeneratedNever();
            entity.Property(e => e.CreatedAt).HasColumnName("created_at").HasDefaultValueSql("NOW()");
            entity.Property(e => e.UpdatedById).HasColumnName("updated_by_id").IsRequired(false);

            entity.HasOne(e => e.InvoiceDocument)
                .WithMany()
                .HasForeignKey(e => e.InvoiceDocumentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_tbl_invoice_bl_line_allocation_invoice_doc");

            entity.HasOne(e => e.InvoiceLine)
                .WithMany()
                .HasForeignKey(e => e.InvoiceLineId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_tbl_invoice_bl_line_allocation_invoice_line");

            entity.HasOne(e => e.SourceBlDocument)
                .WithMany()
                .HasForeignKey(e => e.SourceBlDocumentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_tbl_invoice_bl_line_allocation_source_bl_doc");

            entity.HasOne(e => e.SourceBlLine)
                .WithMany()
                .HasForeignKey(e => e.SourceBlLineId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_tbl_invoice_bl_line_allocation_source_bl_line");

            entity.HasIndex(e => e.SourceBlLineId)
                .HasDatabaseName("idx_tbl_invoice_bl_line_allocation_source_line_active")
                .HasFilter("is_deleted = false");

            entity.HasIndex(e => e.SourceBlDocumentId)
                .HasDatabaseName("idx_tbl_invoice_bl_line_allocation_source_bl_active")
                .HasFilter("is_deleted = false");

            entity.HasIndex(e => e.InvoiceDocumentId)
                .HasDatabaseName("idx_tbl_invoice_bl_line_allocation_invoice_active")
                .HasFilter("is_deleted = false");
        }
    }
}
