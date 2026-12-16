using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.infrastructure;
using System.Linq.Expressions;

namespace ms.webapp.api.acya.api.Services
{
    public class StockMovementService : IStockMovementService
    {
        private readonly WoodAppContext _context;

        public StockMovementService(WoodAppContext context)
        {
            _context = context;
        }

        public async Task<IEnumerable<StockMovementTimelineDto>> GetTimelineAsync(int merchandiseId, int salesSiteId, DateTime? from = null, DateTime? to = null)
        {
            return await BuildTimeline(m => m.Id == merchandiseId, salesSiteId, from, to);
        }

        public async Task<IEnumerable<StockMovementTimelineDto>> GetTimelineByPackageAsync(string packageNumber, int salesSiteId, DateTime? from = null, DateTime? to = null)
        {
            var search = packageNumber?.Trim().Trim('"').ToLower();
            if (string.IsNullOrEmpty(search)) return new List<StockMovementTimelineDto>();

            return await BuildTimeline(m => 
                m.PackageReference != null && 
                (m.PackageReference.ToLower() == search || 
                 m.PackageReference.ToLower() == "\"" + search + "\""), 
                salesSiteId, from, to);
        }

        private static bool IsStandardPackageReference(string? packageRef)
        {
            var normalized = packageRef?.Trim().Trim('"');
            return string.IsNullOrEmpty(normalized) ||
                   normalized.Equals("Standart", StringComparison.OrdinalIgnoreCase) ||
                   normalized.Equals("Standard", StringComparison.OrdinalIgnoreCase);
        }

        private async Task<List<int>> ResolveMatchingMerchandiseIdsAsync(Expression<Func<Merchandise, bool>> merchPredicate)
        {
            var targetMerch = await _context.Merchandises
                .Where(merchPredicate)
                .Where(m => !m.IsDeleted)
                .FirstOrDefaultAsync();

            if (targetMerch != null && IsStandardPackageReference(targetMerch.PackageReference))
            {
                // NOTE: Focus count on the article itself by combining all standard/empty package records
                return await _context.Merchandises
                    .Where(m => m.ArticleId == targetMerch.ArticleId &&
                               (string.IsNullOrEmpty(m.PackageReference) ||
                                m.PackageReference.ToLower() == "standart" ||
                                m.PackageReference.ToLower() == "standard" ||
                                m.PackageReference.ToLower() == "\"standart\"" ||
                                m.PackageReference.ToLower() == "\"standard\""))
                    .Where(m => !m.IsDeleted)
                    .Select(m => m.Id)
                    .ToListAsync();
            }

            return await _context.Merchandises
                .Where(merchPredicate)
                .Where(m => !m.IsDeleted)
                .Select(m => m.Id)
                .ToListAsync();
        }

        private async Task<List<StockMovementTimelineDto>> BuildChronologicalTimelineAsync(Expression<Func<Merchandise, bool>> merchPredicate, int salesSiteId)
        {
            var matchingMerchandiseIds = await ResolveMatchingMerchandiseIdsAsync(merchPredicate);

            if (!matchingMerchandiseIds.Any())
            {
                return new List<StockMovementTimelineDto>();
            }

            // Physical stock-impacting document types.
            // Note: supplierInvoiceReturn (AVF) is a financial credit note in DocumentController.noStockTypes
            // and never mutates tbl_stock; physical supplier returns use supplierMerchandiseReturn (RMF).
            var stockImpactingTypes = new[]
            {
                DocumentTypes.supplierReceipt,
                DocumentTypes.customerDeliveryNote,
                DocumentTypes.stockTransfer,
                DocumentTypes.customerInvoiceReturn,
                DocumentTypes.supplierMerchandiseReturn,
                DocumentTypes.inventory,
                DocumentTypes.supplierInvoice,
                DocumentTypes.customerInvoice
            };

            var movementsQuery = from dm in _context.DocumentMerchandises
                                 join d in _context.Documents on dm.DocumentId equals d.Id
                                 join m in _context.Merchandises on dm.MerchandiseId equals m.Id
                                 where dm.MerchandiseId.HasValue && matchingMerchandiseIds.Contains(dm.MerchandiseId.Value)
                                       && d.SalesSiteId == salesSiteId
                                       && !d.IsDeleted
                                       && !m.IsDeleted
                                       && d.Isservice != true
                                       && dm.Type == LineType.Merchandise
                                       && d.Type.HasValue && stockImpactingTypes.Contains(d.Type.Value)
                                 select new
                                 {
                                     DocumentMerchandiseId = dm.Id,
                                     dm.DocumentId,
                                     d.CreationDate,
                                     dm.Quantity,
                                     d.StockTransactionType,
                                     d.Type,
                                     d.DocStatus,
                                     d.DocNumber,
                                     d.Description,
                                     m.PackageReference
                                 };

            // Deterministic chronological order: CreationDate ASC, then DocumentId ASC, then DocumentMerchandiseId ASC
            var movements = await movementsQuery
                .OrderBy(x => x.CreationDate)
                .ThenBy(x => x.DocumentId)
                .ThenBy(x => x.DocumentMerchandiseId)
                .ToListAsync();

            var movementDocumentIds = movements.Select(m => m.DocumentId).Distinct().ToList();

            // Retrieve relationships to exclude invoices that are linked to delivery notes/receipts
            var relationships = await _context.DocumentDocumentRelationships
                .Include(r => r.ChildDocument)
                .Include(r => r.ParentDocument)
                .Where(r => movementDocumentIds.Contains(r.ParentDocumentId) || movementDocumentIds.Contains(r.ChildDocumentId))
                .ToListAsync();

            // Resolve transfers in bulk for movement filtering and display
            var transferIds = movements.Where(m => m.Type == DocumentTypes.stockTransfer).Select(m => m.DocumentId).Distinct().ToList();
            var transfers = new List<StockTransfer>();
            if (transferIds.Any())
            {
                transfers = await _context.StockTransfers
                    .Include(st => st.ExitDocument).ThenInclude(ed => ed!.SalesSite)
                    .Include(st => st.ReceiptDocument).ThenInclude(rd => rd!.SalesSite)
                    .Where(st => transferIds.Contains(st.ExitDocumentId) || transferIds.Contains(st.ReceiptDocumentId))
                    .ToListAsync();
            }

            var filteredMovements = movements.Where(mov =>
            {
                // Inventories only mutate tbl_stock upon validation (InventoryController.ValidateInventory sets DocStatus.Validated and TransactionType.Add).
                // Unvalidated (Pending/Created/etc.) inventories do not affect physical stock.
                if (mov.Type == DocumentTypes.inventory)
                {
                    if (mov.DocStatus != DocStatus.Validated || mov.StockTransactionType == TransactionType.None)
                    {
                        return false;
                    }
                }

                if (mov.Type == DocumentTypes.customerInvoice || mov.Type == DocumentTypes.supplierInvoice)
                {
                    // Check if this invoice is linked to a delivery note / receipt (either parent or child of a BL/SR)
                    bool hasLinkedDeliveryNote = relationships.Any(r =>
                        (r.ParentDocumentId == mov.DocumentId &&
                         r.ChildDocument != null &&
                         (r.ChildDocument.Type == DocumentTypes.customerDeliveryNote || r.ChildDocument.Type == DocumentTypes.supplierReceipt))
                        ||
                        (r.ChildDocumentId == mov.DocumentId &&
                         r.ParentDocument != null &&
                         (r.ParentDocument.Type == DocumentTypes.customerDeliveryNote || r.ParentDocument.Type == DocumentTypes.supplierReceipt))
                    );

                    if (hasLinkedDeliveryNote)
                    {
                        // Skip this invoice, because the physical stock movement was already recorded by the BL/SR
                        return false;
                    }
                }

                if (mov.Type == DocumentTypes.stockTransfer)
                {
                    var transfer = transfers.FirstOrDefault(st => st.ExitDocumentId == mov.DocumentId || st.ReceiptDocumentId == mov.DocumentId);
                    if (transfer != null)
                    {
                        // P0-2: Rejected or Cancelled transfers:
                        // Source stock was restored in tbl_stock, and destination stock was never added.
                        // Neither the exit document nor receipt document represents an effective stock movement.
                        if (transfer.Status == TransferStatus.Rejected || transfer.Status == TransferStatus.Cancelled)
                        {
                            return false;
                        }

                        // P0-1: Pending transfers at destination:
                        // The receipt document is created during initiation, but destination stock is NOT increased until confirmation.
                        // Therefore, a receipt document belonging to a StockTransfer only contributes a positive movement when Confirmed.
                        if (transfer.ReceiptDocumentId == mov.DocumentId && transfer.Status != TransferStatus.Confirmed)
                        {
                            return false;
                        }
                    }
                }

                return true;
            }).ToList();

            var result = new List<StockMovementTimelineDto>();
            double runningTotal = 0;

            foreach (var mov in filteredMovements)
            {
                double delta;
                if (mov.Type == DocumentTypes.inventory)
                {
                    // Inventory represents the absolute stock level at that point in time.
                    // The difference (delta) is the inventory level minus the previous running total.
                    delta = mov.Quantity - runningTotal;
                    runningTotal = mov.Quantity;
                }
                else
                {
                    // Calculate signed delta based on StockTransactionType (Add=1, Retrieve=2)
                    delta = mov.Quantity;
                    if (mov.StockTransactionType == TransactionType.Retrieve)
                    {
                        delta = -delta;
                    }
                    runningTotal += delta;
                }

                string counterpartSiteName = "";
                bool isTransfer = mov.Type == DocumentTypes.stockTransfer;
                if (isTransfer)
                {
                    var transfer = transfers.FirstOrDefault(st => st.ExitDocumentId == mov.DocumentId || st.ReceiptDocumentId == mov.DocumentId);
                    if (transfer != null)
                    {
                        if (transfer.ExitDocumentId == mov.DocumentId)
                            counterpartSiteName = transfer.ReceiptDocument?.SalesSite?.Address ?? "Inconnu";
                        else
                            counterpartSiteName = transfer.ExitDocument?.SalesSite?.Address ?? "Inconnu";
                    }
                }

                result.Add(new StockMovementTimelineDto
                {
                    DocumentId = mov.DocumentId,
                    Date = mov.CreationDate ?? DateTime.MinValue,
                    QuantityDelta = delta,
                    QuantityAfter = runningTotal,
                    DocumentType = mov.Type?.ToString() ?? "Unknown",
                    DocumentNumber = mov.DocNumber,
                    Description = mov.Description,
                    PackageNumber = mov.PackageReference,
                    IsTransfer = isTransfer,
                    CounterpartSiteName = counterpartSiteName
                });
            }

            return result;
        }

        private async Task<IEnumerable<StockMovementTimelineDto>> BuildTimeline(Expression<Func<Merchandise, bool>> merchPredicate, int salesSiteId, DateTime? from, DateTime? to)
        {
            var chronological = await BuildChronologicalTimelineAsync(merchPredicate, salesSiteId);

            // Apply date filters AFTER computing the running total from full chronological history
            IEnumerable<StockMovementTimelineDto> filtered = chronological;
            if (from.HasValue)
            {
                filtered = filtered.Where(r => r.Date >= from.Value);
            }
            if (to.HasValue)
            {
                // Include the full day for 'to' date
                var toDate = to.Value.Date.AddDays(1).AddTicks(-1);
                filtered = filtered.Where(r => r.Date <= toDate);
            }

            // Reverse the already-ordered chronological sequence so latest movements appear first
            // and equal-timestamp movements preserve exact inverse chronological running balances.
            var displayList = filtered.ToList();
            displayList.Reverse();
            return displayList;
        }

        public async Task<StockMovementSummaryDto> GetSummaryAsync(int merchandiseId, int salesSiteId)
        {
            var targetMerch = await _context.Merchandises
                .Include(m => m.Articles)
                .FirstOrDefaultAsync(m => m.Id == merchandiseId && !m.IsDeleted);

            double currentStock = 0;
            string? unit = null;

            if (targetMerch != null && IsStandardPackageReference(targetMerch.PackageReference))
            {
                // NOTE: standard packages (Standard/Standart/null) are grouped to sum total stock
                var standardMerchIds = await ResolveMatchingMerchandiseIdsAsync(m => m.Id == merchandiseId);

                currentStock = await _context.Stocks
                    .Where(s => standardMerchIds.Contains(s.MerchandiseId) && s.SalesSiteId == salesSiteId)
                    .SumAsync(s => s.Quantity);

                unit = targetMerch.Articles?.Unit;
            }
            else
            {
                var stock = await _context.Stocks
                    .Include(s => s.Merchandises).ThenInclude(m => m!.Articles)
                    .FirstOrDefaultAsync(s => s.MerchandiseId == merchandiseId && s.SalesSiteId == salesSiteId);

                currentStock = stock?.Quantity ?? 0;
                unit = stock?.Merchandises?.Articles?.Unit;
            }

            // Get all time history to compute totals
            var timeline = await BuildChronologicalTimelineAsync(m => m.Id == merchandiseId, salesSiteId);

            return new StockMovementSummaryDto
            {
                CurrentStock = currentStock,
                TotalIn = timeline.Where(t => t.QuantityDelta > 0).Sum(t => t.QuantityDelta),
                TotalOut = Math.Abs(timeline.Where(t => t.QuantityDelta < 0).Sum(t => t.QuantityDelta)),
                Unit = unit
            };
        }

        public async Task<StockMovementReconciliationDto> ReconcileAsync(int merchandiseId, int salesSiteId)
        {
            // Derive computed stock strictly from the final chronological running balance,
            // never from presentation/display ordering.
            var chronologicalTimeline = await BuildChronologicalTimelineAsync(m => m.Id == merchandiseId, salesSiteId);
            double computed = chronologicalTimeline.LastOrDefault()?.QuantityAfter ?? 0;

            double actual = 0;
            var targetMerch = await _context.Merchandises
                .FirstOrDefaultAsync(m => m.Id == merchandiseId && !m.IsDeleted);

            if (targetMerch != null && IsStandardPackageReference(targetMerch.PackageReference))
            {
                // NOTE: standard packages (Standard/Standart/null) are grouped to sum actual stock for reconciliation
                var standardMerchIds = await ResolveMatchingMerchandiseIdsAsync(m => m.Id == merchandiseId);

                actual = await _context.Stocks
                    .Where(s => standardMerchIds.Contains(s.MerchandiseId) && s.SalesSiteId == salesSiteId)
                    .SumAsync(s => s.Quantity);
            }
            else
            {
                var stock = await _context.Stocks
                    .FirstOrDefaultAsync(s => s.MerchandiseId == merchandiseId && s.SalesSiteId == salesSiteId);
                actual = stock?.Quantity ?? 0;
            }

            return new StockMovementReconciliationDto
            {
                ComputedQuantity = computed,
                StockQuantity = actual,
                IsReconciled = Math.Abs(computed - actual) < 0.001
            };
        }
    }
}
