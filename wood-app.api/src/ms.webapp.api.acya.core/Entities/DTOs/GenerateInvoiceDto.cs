using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace ms.webapp.api.acya.core.Entities.DTOs
{
  public class GenerateInvoiceDto
  {
    /**
     * dto : the target Document with some informations like Type
     * docChildrenIds : Ids of children Documents to store the relation and calculate some Costs
     * selectedLines : Optional line-level & partial-quantity selections (Phase C/D/E).
     *   When provided, backend strictly validates each (source_bl_document_id, source_bl_line_id, quantity).
     *   When omitted for customer BL invoicing, backend automatically selects all eligible remaining lines.
     */
    public DocumentDto? invoiceDoc { get; set; }
    public int[]? docChildrenIds { get; set; }
    public List<SelectedInvoiceLineDto>? selectedLines { get; set; }
    public decimal groupedDiscountPercent { get; set; } = 0m;
    public bool allowCrossCustomer { get; set; } = false;
  }
}
