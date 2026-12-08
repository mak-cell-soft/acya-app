using ms.webapp.api.acya.core.Interfaces;

namespace ms.webapp.api.acya.core.Entities
{
  /// <summary>
  /// Permanent line-level allocation linking a generated customer invoice line to its
  /// source delivery note (BL) line. Supports both whole-line and partial-quantity
  /// invoicing without mutating original BL lines or totals.
  /// </summary>
  public class InvoiceBlLineAllocation : IEntity, IAuditable
  {
    public int Id { get; set; }

    public int InvoiceDocumentId { get; set; }
    public Document? InvoiceDocument { get; set; }

    public int InvoiceLineId { get; set; }
    public DocumentMerchandise? InvoiceLine { get; set; }

    public int SourceBlDocumentId { get; set; }
    public Document? SourceBlDocument { get; set; }

    public int SourceBlLineId { get; set; }
    public DocumentMerchandise? SourceBlLine { get; set; }

    public decimal InvoicedQuantity { get; set; }
    public decimal InvoicedNetHt { get; set; }
    public decimal InvoicedTva { get; set; }
    public decimal InvoicedTtc { get; set; }

    public bool IsDeleted { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public int? UpdatedById { get; set; }
  }
}
