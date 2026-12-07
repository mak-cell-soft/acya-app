using ms.webapp.api.acya.core.Entities.DTOs;

namespace ms.webapp.api.acya.api.Interfaces
{
    public interface IDocumentPaymentSummaryService
    {
        /// <summary>
        /// Batch-enriches a list of DocumentDtos with authoritative payment summaries
        /// (excluding bounced instruments and resolving bi-directional BL-to-Invoice links)
        /// without introducing N+1 database queries.
        /// </summary>
        Task EnrichDtosAsync(IList<DocumentDto> dtos, CancellationToken cancellationToken = default);
    }
}
