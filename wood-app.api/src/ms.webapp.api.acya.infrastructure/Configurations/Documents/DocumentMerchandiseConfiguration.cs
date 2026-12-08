using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.Product;

namespace ms.webapp.api.acya.infrastructure.Configurations.Documents
{
    public class DocumentMerchandiseConfiguration : IEntityTypeConfiguration<DocumentMerchandise>
    {
        public void Configure(EntityTypeBuilder<DocumentMerchandise> entity)
        {
            entity.ToTable("tbl_document_merchandise");

            // Primary key
            entity.Property(e => e.Id).HasColumnName("id");

            // Moved properties
            entity.Property(e => e.CreationDate).HasColumnName("creation_date");
            entity.Property(e => e.UpdateDate).HasColumnName("update_date");
            entity.Property(e => e.Quantity).HasColumnName("quantity").HasColumnType("numeric(19,4)");
            entity.Property(e => e.UnitPriceHT).HasColumnName("unitprice_ht").HasColumnType("numeric(19,4)");
            entity.Property(e => e.CostHT).HasColumnName("cost_ht").HasColumnType("numeric(19,4)");
            entity.Property(e => e.DiscountPercentage).HasColumnName("discount_percentage").HasColumnType("numeric(5,2)");
            entity.Property(e => e.CostNetHT).HasColumnName("cost_net_ht").HasColumnType("numeric(19,4)");
            entity.Property(e => e.CostDiscountValue).HasColumnName("cost_discount_value").HasColumnType("numeric(19,4)");
            entity.Property(e => e.TvaValue).HasColumnName("tva_value").HasColumnType("numeric(19,4)");
            entity.Property(e => e.CostTTC).HasColumnName("cost_ttc").HasColumnType("numeric(19,4)");

            // §5.5 — Reliquats : quantité livrée (colonne déjà présente en base depuis la migration précédente)
            // NOTE: column is named "QuantityDelivered" (PascalCase) because the first migration used the default EF naming
            entity.Property(e => e.QuantityDelivered).HasColumnName("QuantityDelivered").HasDefaultValue(0.0);

            // §5.5 — QuantityRemaining est une propriété calculée, non stockée en base
            entity.Ignore(e => e.QuantityRemaining);

            // Phase C/D/E (v0.48) — Quantité facturée cumulée & reliquat facturable
            entity.Property(e => e.QuantityInvoiced)
                .HasColumnName("quantity_invoiced")
                .HasColumnType("numeric(19,4)")
                .HasDefaultValue(0m)
                .ValueGeneratedNever();
            entity.Ignore(e => e.QuantityRemainingToInvoice);

            // Foreign keys
            entity.Property(e => e.DocumentId).HasColumnName("documentid");
            entity.Property(e => e.MerchandiseId).HasColumnName("merchandiseid").IsRequired(false);
            entity.Property(e => e.TransporterId).HasColumnName("transporterid").IsRequired(false);
            entity.Property(e => e.Type).HasColumnName("line_type").HasDefaultValue(LineType.Merchandise);
            entity.Property(e => e.Description).HasColumnName("description");

            // Relationships
            entity.HasOne(dm => dm.Document)
                .WithMany(d => d.DocumentMerchandises)
                .HasForeignKey(dm => dm.DocumentId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(dm => dm.Merchandise)
                .WithMany(m => m.DocumentMerchandises)
                .HasForeignKey(dm => dm.MerchandiseId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(dm => dm.Transporter)
                .WithMany()
                .HasForeignKey(dm => dm.TransporterId)
                .OnDelete(DeleteBehavior.SetNull);

            // Fix the relationship naming (remove the 's' from DocumentMerchandises)
            entity.HasOne(dm => dm.QuantityMovements)
                .WithOne(qm => qm.DocumentMerchandise)
                .HasForeignKey<QuantityMovement>(qm => qm.DocumentMerchandiseId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
