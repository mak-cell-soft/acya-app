using ms.webapp.api.acya.common;

namespace ms.webapp.api.acya.core.Entities.DTOs
{
    public class InvoiceableBlQueryDto
    {
        public string Mode { get; set; } = "daily"; // "daily" | "customer" | "single"
        public DateTime? Date { get; set; }
        public DateTime? StartDate { get; set; }
        public DateTime? EndDate { get; set; }
        public int? CustomerId { get; set; }
        public int? BlId { get; set; }
        public int? SiteId { get; set; }
    }

    public class InvoiceableBlDto
    {
        public int id { get; set; }
        public string docnumber { get; set; } = string.Empty;
        public DateTime? creationdate { get; set; }
        public int? counterpart_id { get; set; }
        public string counterpart_name { get; set; } = string.Empty;
        public int sales_site_id { get; set; }
        public InvoicingStatus invoicing_status { get; set; } = InvoicingStatus.NotInvoiced;
        public bool isinvoiced { get; set; }
        public decimal original_total_ht { get; set; }
        public decimal original_total_tva { get; set; }
        public decimal original_total_ttc { get; set; }
        public decimal remaining_invoiceable_ht { get; set; }
        public decimal remaining_invoiceable_tva { get; set; }
        public decimal remaining_invoiceable_ttc { get; set; }
        public int total_line_count { get; set; }
        public int eligible_line_count { get; set; }
        public bool has_eligible_lines => eligible_line_count > 0;
        public List<InvoiceableBlLineDto> lines { get; set; } = new();
    }

    public class InvoiceableBlLineDto
    {
        public int document_merchandise_id { get; set; }
        public int source_bl_document_id { get; set; }
        public int? merchandise_id { get; set; }
        public LineType line_type { get; set; } = LineType.Merchandise;
        public string article_reference { get; set; } = string.Empty;
        public string package_reference { get; set; } = string.Empty;
        public string description { get; set; } = string.Empty;
        public string? category_name { get; set; }
        public string? unit { get; set; }
        public bool is_wood { get; set; }
        public bool is_service { get; set; }
        public bool is_invoicible { get; set; }
        public bool is_deleted_merchandise { get; set; }
        public decimal original_quantity { get; set; }
        public decimal quantity_invoiced { get; set; }
        public decimal remaining_quantity { get; set; }
        public decimal unit_price_ht { get; set; }
        public decimal discount_percentage { get; set; }
        public decimal tva_rate { get; set; }
        public decimal remaining_net_ht { get; set; }
        public decimal remaining_tva { get; set; }
        public decimal remaining_ttc { get; set; }
        public bool is_selectable { get; set; }
        public string eligibility_status { get; set; } = "ELIGIBLE"; // "ELIGIBLE" | "NON_INVOICIBLE" | "FULLY_INVOICED" | "DELETED_MERCHANDISE"
        public List<string> invoiced_by_doc_numbers { get; set; } = new();
    }

    public class SelectedInvoiceLineDto
    {
        public int source_bl_document_id { get; set; }
        public int source_bl_line_id { get; set; }
        public decimal quantity { get; set; }
    }

    public class InvoiceCreationResultDto
    {
        public bool Success => StatusCode == 200;
        public int StatusCode { get; set; } = 200;
        public string? ErrorCode { get; set; }
        public string? ErrorMessage { get; set; }
        public object? ErrorDetails { get; set; }
        public int InvoiceId { get; set; }
        public string? DocRef { get; set; }
        public decimal TotalHt { get; set; }
        public decimal TotalDiscount { get; set; }
        public decimal TotalTva { get; set; }
        public decimal FiscalStamp { get; set; }
        public decimal TotalTtc { get; set; }
        public int AllocatedLinesCount { get; set; }
        public int ExcludedNonInvoicibleLinesCount { get; set; }
        public Document? CreatedInvoice { get; set; }
    }

    public class InvoiceReversalResultDto
    {
        public bool Success => StatusCode == 200;
        public int StatusCode { get; set; } = 200;
        public string? ErrorCode { get; set; }
        public string? ErrorMessage { get; set; }
        public int ReversedAllocationsCount { get; set; }
        public List<int> AffectedBlIds { get; set; } = new();
    }
}
