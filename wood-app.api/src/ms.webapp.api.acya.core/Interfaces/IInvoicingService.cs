using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities.DTOs;

namespace ms.webapp.api.acya.core.Interfaces
{
    public sealed class DirectInvoiceLineCheck
    {
        public LineType LineType { get; set; } = LineType.Merchandise;
        public int MerchandiseId { get; set; }
        public int? ArticleId { get; set; }
        public string? PackageReference { get; set; }
        public bool IsService { get; set; }
    }

    public sealed class DirectInvoiceEligibilityResult
    {
        public bool IsValid => BlockedMerchandiseIds.Count == 0;
        public List<int> BlockedMerchandiseIds { get; set; } = new();
        public List<string> BlockedMerchandiseLabels { get; set; } = new();
        public string? ErrorCode => IsValid ? null : "MERCHANDISE_NOT_INVOICIBLE";
        public string? ErrorMessage { get; set; }
    }

    public sealed class InvoiceLineCalculationInput
    {
        public int SourceBlDocumentId { get; set; }
        public int SourceBlLineId { get; set; }
        public int? MerchandiseId { get; set; }
        public LineType LineType { get; set; } = LineType.Merchandise;
        public decimal Quantity { get; set; }
        public decimal UnitPriceHt { get; set; }
        public decimal LineDiscountPercentage { get; set; }
        public decimal TvaRatePercentage { get; set; }
    }

    public sealed class CalculatedInvoiceLine
    {
        public int SourceBlDocumentId { get; set; }
        public int SourceBlLineId { get; set; }
        public int? MerchandiseId { get; set; }
        public LineType LineType { get; set; }
        public decimal Quantity { get; set; }
        public decimal UnitPriceHt { get; set; }
        public decimal EffectiveDiscountPercentage { get; set; }
        public decimal CostHt { get; set; }
        public decimal CostDiscountValue { get; set; }
        public decimal CostNetHt { get; set; }
        public decimal TvaRatePercentage { get; set; }
        public decimal TvaValue { get; set; }
        public decimal CostTtc { get; set; }
    }

    public sealed class CalculatedInvoiceSummary
    {
        public IReadOnlyList<CalculatedInvoiceLine> Lines { get; set; } = Array.Empty<CalculatedInvoiceLine>();
        public decimal TotalCostHt { get; set; }
        public decimal TotalCostDiscountDoc { get; set; }
        public decimal TotalCostHtNetDoc { get; set; }
        public decimal TotalCostTvaDoc { get; set; }
        public decimal FiscalStampAmount { get; set; }
        public decimal TotalCostNetTtcDoc { get; set; }
    }

    public sealed class BlEligibilityEvaluationResult
    {
        public bool IsValid => string.IsNullOrEmpty(ErrorCode);
        public string? ErrorCode { get; set; }
        public string? ErrorMessage { get; set; }
        public List<InvoiceLineCalculationInput> EligibleLines { get; set; } = new();
        public List<int> ExcludedNonInvoicibleLineIds { get; set; } = new();
        public List<int> ExcludedNonInvoicibleMerchandiseIds { get; set; } = new();
        public bool HasMultipleCounterparts { get; set; }
    }

    /// <summary>
    /// Unified authoritative invoicing service (Phase C/D/E foundation).
    /// Enforces server-side IsInvoicible eligibility, decimal calculation invariants,
    /// and tenant-safe PostgreSQL row-locking / numbering primitives.
    /// </summary>
    public interface IInvoicingService
    {
        Task<DirectInvoiceEligibilityResult> ValidateDirectCustomerInvoiceMerchandisesAsync(
            IEnumerable<DirectInvoiceLineCheck> lines,
            CancellationToken cancellationToken = default);

        Task<BlEligibilityEvaluationResult> EvaluateBlLinesEligibilityAsync(
            IReadOnlyCollection<int> blIds,
            CancellationToken cancellationToken = default);

        Task<List<InvoiceableBlDto>> GetInvoiceableBlsAsync(
            InvoiceableBlQueryDto query,
            CancellationToken cancellationToken = default);

        Task<InvoiceCreationResultDto> CreateCustomerInvoiceFromBlsAsync(
            GenerateInvoiceDto genDto,
            int? authenticatedUserId,
            Func<decimal, DateTime?, Task<(bool Exceeds, decimal CurrentTotal, decimal Ceiling, string Message)>>? dailyCeilingChecker = null,
            CancellationToken cancellationToken = default);

        Task<InvoiceReversalResultDto> ReverseInvoiceAllocationsAsync(
            int invoiceDocumentId,
            bool blockIfActivePaymentsExist = true,
            CancellationToken cancellationToken = default);

        CalculatedInvoiceSummary CalculateInvoice(
            IReadOnlyList<InvoiceLineCalculationInput> lines,
            decimal groupedDiscountPercent = 0m,
            decimal fiscalStampAmount = 0m);

        string BuildSchemaSafeDocumentRowLockSql(string schemaName);

        long ComputeTenantPrefixAdvisoryLockKey(string schemaName, string prefix);
    }
}
