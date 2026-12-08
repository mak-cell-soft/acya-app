using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.DTOs.Config;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.api.Services
{
    public class InvoicingService : IInvoicingService
    {
        private static readonly Regex ValidSchemaRegex = new("^[a-z][a-z0-9_]{0,62}$", RegexOptions.Compiled);
        private const decimal QuantityTolerance = 0.0001m;
        private const decimal MoneyTolerance = 0.005m;

        private readonly WoodAppContext _context;
        private readonly DocumentRepository? _documentRepository;

        public InvoicingService(WoodAppContext context, DocumentRepository? documentRepository = null)
        {
            _context = context;
            _documentRepository = documentRepository;
        }

        public async Task<DirectInvoiceEligibilityResult> ValidateDirectCustomerInvoiceMerchandisesAsync(
            IEnumerable<DirectInvoiceLineCheck> lines,
            CancellationToken cancellationToken = default)
        {
            var result = new DirectInvoiceEligibilityResult();
            if (lines == null)
            {
                return result;
            }

            var lineList = lines.ToList();
            if (lineList.Count == 0)
            {
                return result;
            }

            var explicitIds = lineList
                .Where(l => l.LineType == LineType.Merchandise && !l.IsService && l.MerchandiseId > 0)
                .Select(l => l.MerchandiseId)
                .Distinct()
                .ToList();

            var lookupById = explicitIds.Count > 0
                ? await _context.Merchandises
                    .AsNoTracking()
                    .Include(m => m.Articles)
                    .Where(m => explicitIds.Contains(m.Id))
                    .ToDictionaryAsync(m => m.Id, cancellationToken)
                : new Dictionary<int, Merchandise>();

            var unresolvedArticleIds = lineList
                .Where(l => l.LineType == LineType.Merchandise && !l.IsService && l.MerchandiseId <= 0 && l.ArticleId.HasValue && l.ArticleId.Value > 0)
                .Select(l => l.ArticleId!.Value)
                .Distinct()
                .ToList();

            var candidatesByArticle = unresolvedArticleIds.Count > 0
                ? await _context.Merchandises
                    .AsNoTracking()
                    .Include(m => m.Articles)
                    .Where(m => unresolvedArticleIds.Contains(m.ArticleId) && !m.IsDeleted)
                    .ToListAsync(cancellationToken)
                : new List<Merchandise>();

            var seenBlockedIds = new HashSet<int>();

            foreach (var line in lineList)
            {
                // Decision D6: TransportFee lines are always invoiceable.
                if (line.LineType == LineType.TransportFee || line.IsService)
                {
                    continue;
                }

                Merchandise? merch = null;
                if (line.MerchandiseId > 0)
                {
                    lookupById.TryGetValue(line.MerchandiseId, out merch);
                }
                else if (line.ArticleId.HasValue && line.ArticleId.Value > 0)
                {
                    var normalizedPkg = NormalizePackageReference(line.PackageReference);
                    merch = candidatesByArticle.FirstOrDefault(m =>
                        m.ArticleId == line.ArticleId.Value &&
                        string.Equals(NormalizePackageReference(m.PackageReference), normalizedPkg, StringComparison.OrdinalIgnoreCase));
                }

                // Authoritative DB check: never trust client-submitted isinvoicible flag.
                if (merch != null && merch.Articles?.Type != ArticleType.Service && !merch.IsInvoicible)
                {
                    if (seenBlockedIds.Add(merch.Id))
                    {
                        result.BlockedMerchandiseIds.Add(merch.Id);
                        var label = !string.IsNullOrWhiteSpace(merch.Articles?.Reference)
                            ? $"{merch.Articles.Reference} ({merch.PackageReference ?? "Standard"})"
                            : $"#{merch.Id}";
                        result.BlockedMerchandiseLabels.Add(label);
                    }
                }
            }

            if (!result.IsValid)
            {
                result.ErrorMessage =
                    $"Facturation impossible : une ou plusieurs marchandises ne sont pas facturables ({string.Join(", ", result.BlockedMerchandiseLabels)}). Veuillez utiliser un Bon de Livraison ou activer leur facturabilité dans Paramètres → Stock.";
            }

            return result;
        }

        public async Task<BlEligibilityEvaluationResult> EvaluateBlLinesEligibilityAsync(
            IReadOnlyCollection<int> blIds,
            CancellationToken cancellationToken = default)
        {
            var result = new BlEligibilityEvaluationResult();

            if (blIds == null || blIds.Count == 0)
            {
                result.ErrorCode = "NO_SOURCE_DOCUMENTS";
                result.ErrorMessage = "Aucun bon de livraison sélectionné pour la facturation.";
                return result;
            }

            var distinctIds = blIds.Distinct().ToList();

            var blDocs = await _context.Documents
                .AsNoTracking()
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.Merchandise)
                        .ThenInclude(m => m!.Articles)
                            .ThenInclude(a => a!.TVAs)
                .Where(d => distinctIds.Contains(d.Id))
                .ToListAsync(cancellationToken);

            var blById = blDocs.ToDictionary(d => d.Id);
            foreach (var requestedId in distinctIds)
            {
                if (!blById.TryGetValue(requestedId, out var bl))
                {
                    result.ErrorCode = "BL_NOT_FOUND";
                    result.ErrorMessage = $"Le bon de livraison #{requestedId} est introuvable.";
                    return result;
                }

                if (bl.IsDeleted)
                {
                    result.ErrorCode = "BL_DELETED";
                    result.ErrorMessage = $"Le bon de livraison {bl.DocNumber ?? $"#{bl.Id}"} est supprimé et ne peut pas être facturé.";
                    return result;
                }

                if (bl.Type != DocumentTypes.customerDeliveryNote)
                {
                    result.ErrorCode = "INVALID_SOURCE_DOCUMENT_TYPE";
                    result.ErrorMessage = $"Le document {bl.DocNumber ?? $"#{bl.Id}"} n'est pas un bon de livraison client.";
                    return result;
                }

                if (bl.IsInvoiced || bl.InvoicingStatus == InvoicingStatus.FullyInvoiced)
                {
                    result.ErrorCode = "BL_ALREADY_INVOICED";
                    result.ErrorMessage = $"Le bon de livraison {bl.DocNumber ?? $"#{bl.Id}"} est déjà entièrement facturé.";
                    return result;
                }
            }

            var activeAllocByLineId = await _context.InvoiceBlLineAllocations
                .AsNoTracking()
                .Where(a => distinctIds.Contains(a.SourceBlDocumentId) && !a.IsDeleted)
                .GroupBy(a => a.SourceBlLineId)
                .Select(g => new { SourceBlLineId = g.Key, AllocatedQty = g.Sum(x => x.InvoicedQuantity) })
                .ToDictionaryAsync(x => x.SourceBlLineId, x => x.AllocatedQty, cancellationToken);

            var distinctCounterparts = blDocs
                .Where(d => d.CounterPartId.HasValue && d.CounterPartId.Value > 0)
                .Select(d => d.CounterPartId!.Value)
                .Distinct()
                .Count();
            result.HasMultipleCounterparts = distinctCounterparts > 1;

            foreach (var bl in blDocs)
            {
                foreach (var dm in bl.DocumentMerchandises.OrderBy(x => x.Id))
                {
                    bool isDeletedMerch = dm.Type == LineType.Merchandise && (dm.Merchandise == null || dm.Merchandise.IsDeleted);
                    bool isLineInvoicible = dm.Type == LineType.TransportFee
                        || dm.Merchandise?.Articles?.Type == ArticleType.Service
                        || (!isDeletedMerch && (dm.Merchandise?.IsInvoicible ?? false));

                    if (!isLineInvoicible)
                    {
                        result.ExcludedNonInvoicibleLineIds.Add(dm.Id);
                        if (dm.MerchandiseId.HasValue)
                        {
                            result.ExcludedNonInvoicibleMerchandiseIds.Add(dm.MerchandiseId.Value);
                        }
                        continue;
                    }

                    decimal allocatedQty = activeAllocByLineId.TryGetValue(dm.Id, out var alloc)
                        ? Math.Max(alloc, dm.QuantityInvoiced)
                        : dm.QuantityInvoiced;

                    decimal remainingQty = (decimal)dm.Quantity - allocatedQty;
                    if (remainingQty <= QuantityTolerance)
                    {
                        continue;
                    }

                    result.EligibleLines.Add(new InvoiceLineCalculationInput
                    {
                        SourceBlDocumentId = bl.Id,
                        SourceBlLineId = dm.Id,
                        MerchandiseId = dm.MerchandiseId,
                        LineType = dm.Type,
                        Quantity = remainingQty,
                        UnitPriceHt = (decimal)dm.UnitPriceHT,
                        LineDiscountPercentage = (decimal)dm.DiscountPercentage,
                        TvaRatePercentage = ResolveTvaRatePercentage(dm)
                    });
                }
            }

            if (result.EligibleLines.Count == 0)
            {
                result.ErrorCode = "NO_INVOICEABLE_LINES";
                result.ErrorMessage =
                    "Aucune ligne facturable restante dans le(s) bon(s) de livraison sélectionné(s). Toutes les marchandises sont marquées non facturables ou déjà facturées.";
            }

            return result;
        }

        public async Task<List<InvoiceableBlDto>> GetInvoiceableBlsAsync(
            InvoiceableBlQueryDto query,
            CancellationToken cancellationToken = default)
        {
            var mode = (query.Mode ?? "daily").Trim().ToLowerInvariant();

            IQueryable<Document> blQuery = _context.Documents
                .AsNoTracking()
                .AsSplitQuery()
                .Include(d => d.CounterPart)
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.Merchandise)
                        .ThenInclude(m => m!.Articles)
                            .ThenInclude(a => a!.TVAs)
                .Include(d => d.DocumentMerchandises)
                    .ThenInclude(dm => dm.Merchandise)
                        .ThenInclude(m => m!.Articles)
                            .ThenInclude(a => a!.Parents)
                .Where(d => d.Type == DocumentTypes.customerDeliveryNote && !d.IsDeleted);

            if (mode == "single")
            {
                if (!query.BlId.HasValue || query.BlId.Value <= 0)
                {
                    return new List<InvoiceableBlDto>();
                }
                blQuery = blQuery.Where(d => d.Id == query.BlId.Value);
            }
            else if (mode == "customer")
            {
                if (!query.CustomerId.HasValue || query.CustomerId.Value <= 0)
                {
                    return new List<InvoiceableBlDto>();
                }
                blQuery = blQuery.Where(d =>
                    d.CounterPartId == query.CustomerId.Value &&
                    !d.IsInvoiced &&
                    d.InvoicingStatus != InvoicingStatus.FullyInvoiced);

                if (query.StartDate.HasValue)
                {
                    var start = query.StartDate.Value.Date;
                    blQuery = blQuery.Where(d => d.CreationDate.HasValue && d.CreationDate.Value.Date >= start);
                }
                if (query.EndDate.HasValue)
                {
                    var end = query.EndDate.Value.Date;
                    blQuery = blQuery.Where(d => d.CreationDate.HasValue && d.CreationDate.Value.Date <= end);
                }
            }
            else
            {
                // Daily grouped mode (preserves cross-customer daily invoicing)
                blQuery = blQuery.Where(d => !d.IsInvoiced && d.InvoicingStatus != InvoicingStatus.FullyInvoiced);

                if (query.Date.HasValue)
                {
                    var targetDay = query.Date.Value.Date;
                    blQuery = blQuery.Where(d => d.CreationDate.HasValue && d.CreationDate.Value.Date == targetDay);
                }
                if (query.CustomerId.HasValue && query.CustomerId.Value > 0)
                {
                    blQuery = blQuery.Where(d => d.CounterPartId == query.CustomerId.Value);
                }
            }

            if (query.SiteId.HasValue && query.SiteId.Value > 0)
            {
                blQuery = blQuery.Where(d => d.SalesSiteId == query.SiteId.Value);
            }

            var blDocs = await blQuery
                .OrderByDescending(d => d.CreationDate)
                .ThenByDescending(d => d.Id)
                .ToListAsync(cancellationToken);

            if (blDocs.Count == 0)
            {
                return new List<InvoiceableBlDto>();
            }

            var blIds = blDocs.Select(d => d.Id).ToList();

            var activeAllocations = await _context.InvoiceBlLineAllocations
                .AsNoTracking()
                .Include(a => a.InvoiceDocument)
                .Where(a => blIds.Contains(a.SourceBlDocumentId) && !a.IsDeleted)
                .ToListAsync(cancellationToken);

            var allocsByLineId = activeAllocations
                .Where(a => a.InvoiceDocument == null || !a.InvoiceDocument.IsDeleted)
                .GroupBy(a => a.SourceBlLineId)
                .ToDictionary(
                    g => g.Key,
                    g => new
                    {
                        AllocatedQty = g.Sum(x => x.InvoicedQuantity),
                        InvoiceDocNumbers = g
                            .Select(x => x.InvoiceDocument?.DocNumber)
                            .Where(n => !string.IsNullOrWhiteSpace(n))
                            .Distinct()
                            .Select(n => n!)
                            .ToList()
                    });

            var results = new List<InvoiceableBlDto>(blDocs.Count);

            foreach (var bl in blDocs)
            {
                var dto = new InvoiceableBlDto
                {
                    id = bl.Id,
                    docnumber = bl.DocNumber ?? $"BL-{bl.Id}",
                    creationdate = bl.CreationDate,
                    counterpart_id = bl.CounterPartId,
                    counterpart_name = ResolveCounterPartDisplayName(bl.CounterPart),
                    sales_site_id = bl.SalesSiteId,
                    invoicing_status = bl.InvoicingStatus,
                    isinvoiced = bl.IsInvoiced,
                    original_total_ht = InvoiceCalculationEngine.Round3((decimal)bl.TotalCostHTNetDoc),
                    original_total_tva = InvoiceCalculationEngine.Round3((decimal)bl.TotalCostTvaDoc),
                    original_total_ttc = InvoiceCalculationEngine.Round3((decimal)bl.TotalCostNetTTCDoc),
                    total_line_count = bl.DocumentMerchandises.Count
                };

                var eligibleCalcInputs = new List<InvoiceLineCalculationInput>();

                foreach (var dm in bl.DocumentMerchandises.OrderBy(x => x.Id))
                {
                    bool isService = dm.Merchandise?.Articles?.Type == ArticleType.Service;
                    bool isDeletedMerch = dm.Type == LineType.Merchandise && (dm.Merchandise == null || dm.Merchandise.IsDeleted);
                    bool isInvoicible = dm.Type == LineType.TransportFee
                        || isService
                        || (!isDeletedMerch && (dm.Merchandise?.IsInvoicible ?? false));

                    decimal originalQty = Math.Round((decimal)dm.Quantity, 4, MidpointRounding.AwayFromZero);
                    decimal allocatedQty = dm.QuantityInvoiced;
                    var invoicedByDocs = new List<string>();

                    if (allocsByLineId.TryGetValue(dm.Id, out var allocInfo))
                    {
                        allocatedQty = Math.Max(allocatedQty, allocInfo.AllocatedQty);
                        invoicedByDocs = allocInfo.InvoiceDocNumbers;
                    }
                    else if (bl.IsInvoiced && allocatedQty == 0m)
                    {
                        // Pre-Phase C legacy fully invoiced BL without allocation rows
                        allocatedQty = originalQty;
                    }

                    allocatedQty = Math.Round(allocatedQty, 4, MidpointRounding.AwayFromZero);
                    decimal remainingQty = Math.Max(0m, Math.Round(originalQty - allocatedQty, 4, MidpointRounding.AwayFromZero));

                    string eligibilityStatus;
                    if (isDeletedMerch)
                    {
                        eligibilityStatus = "DELETED_MERCHANDISE";
                    }
                    else if (!isInvoicible)
                    {
                        eligibilityStatus = "NON_INVOICIBLE";
                    }
                    else if (remainingQty <= QuantityTolerance)
                    {
                        eligibilityStatus = "FULLY_INVOICED";
                    }
                    else
                    {
                        eligibilityStatus = "ELIGIBLE";
                    }

                    bool isSelectable = eligibilityStatus == "ELIGIBLE";
                    decimal tvaRate = ResolveTvaRatePercentage(dm);

                    decimal remainingNetHt = 0m;
                    decimal remainingTva = 0m;
                    decimal remainingTtc = 0m;

                    if (isSelectable)
                    {
                        var calcInput = new InvoiceLineCalculationInput
                        {
                            SourceBlDocumentId = bl.Id,
                            SourceBlLineId = dm.Id,
                            MerchandiseId = dm.MerchandiseId,
                            LineType = dm.Type,
                            Quantity = remainingQty,
                            UnitPriceHt = (decimal)dm.UnitPriceHT,
                            LineDiscountPercentage = (decimal)dm.DiscountPercentage,
                            TvaRatePercentage = tvaRate
                        };
                        var lineCalc = InvoiceCalculationEngine.Calculate(new[] { calcInput }).Lines[0];
                        remainingNetHt = lineCalc.CostNetHt;
                        remainingTva = lineCalc.TvaValue;
                        remainingTtc = lineCalc.CostTtc;
                        eligibleCalcInputs.Add(calcInput);
                    }

                    var lineDto = new InvoiceableBlLineDto
                    {
                        document_merchandise_id = dm.Id,
                        source_bl_document_id = bl.Id,
                        merchandise_id = dm.MerchandiseId,
                        line_type = dm.Type,
                        article_reference = dm.Type == LineType.TransportFee
                            ? "TRANSPORT"
                            : (dm.Merchandise?.Articles?.Reference ?? $"#{dm.MerchandiseId}"),
                        package_reference = dm.Type == LineType.TransportFee
                            ? string.Empty
                            : (dm.Merchandise?.PackageReference ?? string.Empty),
                        description = dm.Type == LineType.TransportFee
                            ? (dm.Description ?? "Frais de transport")
                            : (dm.Merchandise?.Description ?? dm.Merchandise?.Articles?.Description ?? string.Empty),
                        category_name = dm.Type == LineType.TransportFee
                            ? "Transport"
                            : (dm.Merchandise?.Articles?.Parents?.Description ?? dm.Merchandise?.Articles?.Parents?.Reference),
                        unit = dm.Type == LineType.TransportFee ? "FORFAIT" : dm.Merchandise?.Articles?.Unit,
                        is_wood = dm.Merchandise?.Articles?.IsWood ?? false,
                        is_service = isService,
                        is_invoicible = isInvoicible,
                        is_deleted_merchandise = isDeletedMerch,
                        original_quantity = originalQty,
                        quantity_invoiced = allocatedQty,
                        remaining_quantity = remainingQty,
                        unit_price_ht = InvoiceCalculationEngine.Round3((decimal)dm.UnitPriceHT),
                        discount_percentage = InvoiceCalculationEngine.Round2((decimal)dm.DiscountPercentage),
                        tva_rate = tvaRate,
                        remaining_net_ht = remainingNetHt,
                        remaining_tva = remainingTva,
                        remaining_ttc = remainingTtc,
                        is_selectable = isSelectable,
                        eligibility_status = eligibilityStatus,
                        invoiced_by_doc_numbers = invoicedByDocs
                    };

                    dto.lines.Add(lineDto);
                }

                dto.eligible_line_count = eligibleCalcInputs.Count;
                if (eligibleCalcInputs.Count > 0)
                {
                    var blRemSummary = InvoiceCalculationEngine.Calculate(eligibleCalcInputs);
                    dto.remaining_invoiceable_ht = blRemSummary.TotalCostHtNetDoc;
                    dto.remaining_invoiceable_tva = blRemSummary.TotalCostTvaDoc;
                    dto.remaining_invoiceable_ttc = blRemSummary.TotalCostNetTtcDoc;
                }

                results.Add(dto);
            }

            return results;
        }

        public async Task<InvoiceCreationResultDto> CreateCustomerInvoiceFromBlsAsync(
            GenerateInvoiceDto genDto,
            int? authenticatedUserId,
            Func<decimal, DateTime?, Task<(bool Exceeds, decimal CurrentTotal, decimal Ceiling, string Message)>>? dailyCeilingChecker = null,
            CancellationToken cancellationToken = default)
        {
            if (genDto?.invoiceDoc == null || genDto.invoiceDoc.type != DocumentTypes.customerInvoice)
            {
                return ErrorResult(400, "INVALID_INVOICE_PAYLOAD", "Données de facture client invalides.");
            }

            if (genDto.groupedDiscountPercent < 0m || genDto.groupedDiscountPercent > 100m)
            {
                return ErrorResult(400, "INVALID_GROUPED_DISCOUNT", "La remise groupée doit être comprise entre 0% et 100%.");
            }

            bool hasExplicitLineSelection = genDto.selectedLines != null && genDto.selectedLines.Count > 0;
            List<int> requestedBlIds;

            if (hasExplicitLineSelection)
            {
                var seenLineIds = new HashSet<int>();
                foreach (var sel in genDto.selectedLines!)
                {
                    if (sel.source_bl_document_id <= 0 || sel.source_bl_line_id <= 0)
                    {
                        return ErrorResult(400, "INVALID_ALLOCATION_LINE", "Chaque ligne sélectionnée doit spécifier un BL et un identifiant de ligne valides.");
                    }
                    if (!seenLineIds.Add(sel.source_bl_line_id))
                    {
                        return ErrorResult(400, "DUPLICATE_ALLOCATION_LINE", $"La ligne #{sel.source_bl_line_id} apparaît en double dans la sélection.");
                    }
                    if (sel.quantity <= 0m)
                    {
                        return ErrorResult(400, "INVALID_QUANTITY", $"La quantité à facturer doit être strictement positive (ligne #{sel.source_bl_line_id}).");
                    }
                }

                requestedBlIds = genDto.selectedLines!
                    .Select(s => s.source_bl_document_id)
                    .Distinct()
                    .OrderBy(id => id)
                    .ToList();
            }
            else if (genDto.docChildrenIds != null && genDto.docChildrenIds.Length > 0)
            {
                requestedBlIds = genDto.docChildrenIds
                    .Where(id => id > 0)
                    .Distinct()
                    .OrderBy(id => id)
                    .ToList();
            }
            else
            {
                return ErrorResult(400, "NO_SOURCE_DOCUMENTS", "Aucun bon de livraison ou ligne de marchandise sélectionné.");
            }

            if (requestedBlIds.Count == 0)
            {
                return ErrorResult(400, "NO_SOURCE_DOCUMENTS", "Aucun bon de livraison valide sélectionné.");
            }

            int? targetCustomerId = genDto.invoiceDoc.counterpart?.id;
            if (!targetCustomerId.HasValue || targetCustomerId.Value <= 0)
            {
                return ErrorResult(400, "CUSTOMER_REQUIRED", "Un client destinataire valide est requis pour générer la facture.");
            }

            int effectiveUserId = (authenticatedUserId.HasValue && authenticatedUserId.Value > 0)
                ? authenticatedUserId.Value
                : genDto.invoiceDoc.updatedbyid;

            bool ownsTransaction = _context.Database.CurrentTransaction == null;
            await using var ownedTransaction = ownsTransaction
                ? await _context.Database.BeginTransactionAsync(cancellationToken)
                : null;

            async Task RollbackIfOwnedAsync()
            {
                if (ownedTransaction != null)
                {
                    await ownedTransaction.RollbackAsync(cancellationToken);
                }
            }

            try
            {
                // 1. Concurrency protection: acquire deterministic row-level locks (ORDER BY id FOR UPDATE) on target BLs
                if (_context.Database.IsNpgsql())
                {
                    var lockSql = BuildSchemaSafeDocumentRowLockSql(_context.SchemaName);
                    var blIdsParam = new NpgsqlParameter("blIds", requestedBlIds.ToArray());
                    await _context.Database.ExecuteSqlRawAsync(lockSql, new object[] { blIdsParam }, cancellationToken);
                }

                // 2. Reload authoritative BLs, lines, merchandises, and articles inside the transaction
                var blDocs = await _context.Documents
                    .Include(d => d.DocumentMerchandises)
                        .ThenInclude(dm => dm.Merchandise)
                            .ThenInclude(m => m!.Articles)
                                .ThenInclude(a => a!.TVAs)
                    .Where(d => requestedBlIds.Contains(d.Id))
                    .ToListAsync(cancellationToken);

                var blById = blDocs.ToDictionary(d => d.Id);

                foreach (var blId in requestedBlIds)
                {
                    if (!blById.TryGetValue(blId, out var bl))
                    {
                        await RollbackIfOwnedAsync();
                        return ErrorResult(404, "BL_NOT_FOUND", $"Le bon de livraison #{blId} est introuvable dans cet espace.");
                    }

                    if (bl.IsDeleted)
                    {
                        await RollbackIfOwnedAsync();
                        return ErrorResult(400, "BL_DELETED", $"Le bon de livraison {bl.DocNumber ?? $"#{bl.Id}"} est supprimé.");
                    }

                    if (bl.Type != DocumentTypes.customerDeliveryNote)
                    {
                        await RollbackIfOwnedAsync();
                        return ErrorResult(400, "INVALID_SOURCE_DOCUMENT_TYPE", $"Le document {bl.DocNumber ?? $"#{bl.Id}"} n'est pas un bon de livraison client.");
                    }

                    // Enforce customer ownership unless cross-customer daily grouped mode is explicitly enabled
                    if (!genDto.allowCrossCustomer && bl.CounterPartId != targetCustomerId.Value)
                    {
                        await RollbackIfOwnedAsync();
                        return ErrorResult(400, "BL_CUSTOMER_MISMATCH", $"Le bon de livraison {bl.DocNumber ?? $"#{bl.Id}"} n'appartient pas au client sélectionné.");
                    }
                }

                // 3. Re-query active allocations INSIDE the locked transaction to prevent concurrent over-invoicing
                var existingAllocations = await _context.InvoiceBlLineAllocations
                    .AsNoTracking()
                    .Include(a => a.InvoiceDocument)
                    .Where(a => requestedBlIds.Contains(a.SourceBlDocumentId) && !a.IsDeleted)
                    .ToListAsync(cancellationToken);

                var activeAllocByLineId = existingAllocations
                    .Where(a => a.InvoiceDocument == null || !a.InvoiceDocument.IsDeleted)
                    .GroupBy(a => a.SourceBlLineId)
                    .ToDictionary(g => g.Key, g => g.Sum(x => x.InvoicedQuantity));

                var blHadPriorAllocations = existingAllocations
                    .Where(a => a.InvoiceDocument == null || !a.InvoiceDocument.IsDeleted)
                    .Select(a => a.SourceBlDocumentId)
                    .ToHashSet();

                // 4. Validate every line & build authoritative calculation inputs
                var calcInputs = new List<InvoiceLineCalculationInput>();
                var sourceDmByLineId = new Dictionary<int, DocumentMerchandise>();
                int excludedNonInvoicibleCount = 0;
                var excludedNonInvoicibleCountByBl = new Dictionary<int, int>();

                if (hasExplicitLineSelection)
                {
                    foreach (var bl in blDocs)
                    {
                        int nonInv = bl.DocumentMerchandises.Count(dm =>
                            dm.Type == LineType.Merchandise &&
                            dm.Merchandise?.Articles?.Type != ArticleType.Service &&
                            (dm.Merchandise == null || dm.Merchandise.IsDeleted || !dm.Merchandise.IsInvoicible));
                        excludedNonInvoicibleCountByBl[bl.Id] = nonInv;
                        excludedNonInvoicibleCount += nonInv;
                    }

                    foreach (var sel in genDto.selectedLines!)
                    {
                        var bl = blById[sel.source_bl_document_id];
                        var dm = bl.DocumentMerchandises.FirstOrDefault(x => x.Id == sel.source_bl_line_id);
                        if (dm == null)
                        {
                            await RollbackIfOwnedAsync();
                            return ErrorResult(400, "LINE_BL_MISMATCH", $"La ligne #{sel.source_bl_line_id} n'appartient pas au bon de livraison {bl.DocNumber ?? $"#{bl.Id}"}.");
                        }

                        bool isService = dm.Merchandise?.Articles?.Type == ArticleType.Service;
                        if (dm.Type == LineType.Merchandise)
                        {
                            if (dm.Merchandise == null || dm.Merchandise.IsDeleted)
                            {
                                await RollbackIfOwnedAsync();
                                return ErrorResult(400, "MERCHANDISE_DELETED", $"La marchandise associée à la ligne #{dm.Id} est supprimée ou introuvable.");
                            }

                            // CRITICAL: Authoritative DB tbl_merchandise.isinvoicible check
                            if (!isService && !dm.Merchandise.IsInvoicible)
                            {
                                await RollbackIfOwnedAsync();
                                return ErrorResult(
                                    400,
                                    "MERCHANDISE_NOT_INVOICIBLE",
                                    $"La marchandise {dm.Merchandise.Articles?.Reference ?? $"#{dm.MerchandiseId}"} ({dm.Merchandise.PackageReference}) est marquée non facturable.",
                                    new { sourceBlLineId = dm.Id, merchandiseId = dm.MerchandiseId });
                            }
                        }

                        decimal originalQty = Math.Round((decimal)dm.Quantity, 4, MidpointRounding.AwayFromZero);
                        decimal allocatedQty = activeAllocByLineId.TryGetValue(dm.Id, out var activeSum)
                            ? Math.Max(activeSum, dm.QuantityInvoiced)
                            : dm.QuantityInvoiced;

                        if (bl.IsInvoiced && allocatedQty == 0m && !blHadPriorAllocations.Contains(bl.Id))
                        {
                            allocatedQty = originalQty;
                        }

                        decimal remainingQty = Math.Max(0m, Math.Round(originalQty - allocatedQty, 4, MidpointRounding.AwayFromZero));

                        if (remainingQty <= QuantityTolerance || sel.quantity > remainingQty + QuantityTolerance)
                        {
                            await RollbackIfOwnedAsync();
                            return ErrorResult(
                                409,
                                "OVER_INVOICING_OR_ALREADY_INVOICED",
                                $"Quantité demandée ({sel.quantity:0.####}) supérieure à la quantité facturable restante ({remainingQty:0.####}) sur la ligne #{dm.Id} du BL {bl.DocNumber}.",
                                new { sourceBlLineId = dm.Id, requestedQuantity = sel.quantity, remainingQuantity = remainingQty });
                        }

                        decimal clampedQty = sel.quantity > remainingQty ? remainingQty : Math.Round(sel.quantity, 4, MidpointRounding.AwayFromZero);
                        calcInputs.Add(new InvoiceLineCalculationInput
                        {
                            SourceBlDocumentId = bl.Id,
                            SourceBlLineId = dm.Id,
                            MerchandiseId = dm.MerchandiseId,
                            LineType = dm.Type,
                            Quantity = clampedQty,
                            UnitPriceHt = (decimal)dm.UnitPriceHT,
                            LineDiscountPercentage = (decimal)dm.DiscountPercentage,
                            TvaRatePercentage = ResolveTvaRatePercentage(dm)
                        });
                        sourceDmByLineId[dm.Id] = dm;
                    }
                }
                else
                {
                    // Backward-compatible whole-BL selection: auto-exclude IsInvoicible == false lines
                    foreach (var bl in blDocs)
                    {
                        if (bl.IsInvoiced || bl.InvoicingStatus == InvoicingStatus.FullyInvoiced)
                        {
                            await RollbackIfOwnedAsync();
                            return ErrorResult(409, "BL_ALREADY_INVOICED", $"Le bon de livraison {bl.DocNumber ?? $"#{bl.Id}"} est déjà entièrement facturé.");
                        }

                        int blExcluded = 0;
                        foreach (var dm in bl.DocumentMerchandises.OrderBy(x => x.Id))
                        {
                            bool isService = dm.Merchandise?.Articles?.Type == ArticleType.Service;
                            bool isDeletedMerch = dm.Type == LineType.Merchandise && (dm.Merchandise == null || dm.Merchandise.IsDeleted);
                            bool isInvoicible = dm.Type == LineType.TransportFee
                                || isService
                                || (!isDeletedMerch && (dm.Merchandise?.IsInvoicible ?? false));

                            if (!isInvoicible)
                            {
                                blExcluded++;
                                excludedNonInvoicibleCount++;
                                continue;
                            }

                            decimal originalQty = Math.Round((decimal)dm.Quantity, 4, MidpointRounding.AwayFromZero);
                            decimal allocatedQty = activeAllocByLineId.TryGetValue(dm.Id, out var activeSum)
                                ? Math.Max(activeSum, dm.QuantityInvoiced)
                                : dm.QuantityInvoiced;

                            decimal remainingQty = Math.Max(0m, Math.Round(originalQty - allocatedQty, 4, MidpointRounding.AwayFromZero));
                            if (remainingQty <= QuantityTolerance)
                            {
                                continue;
                            }

                            calcInputs.Add(new InvoiceLineCalculationInput
                            {
                                SourceBlDocumentId = bl.Id,
                                SourceBlLineId = dm.Id,
                                MerchandiseId = dm.MerchandiseId,
                                LineType = dm.Type,
                                Quantity = remainingQty,
                                UnitPriceHt = (decimal)dm.UnitPriceHT,
                                LineDiscountPercentage = (decimal)dm.DiscountPercentage,
                                TvaRatePercentage = ResolveTvaRatePercentage(dm)
                            });
                            sourceDmByLineId[dm.Id] = dm;
                        }
                        excludedNonInvoicibleCountByBl[bl.Id] = blExcluded;
                    }
                }

                if (calcInputs.Count == 0)
                {
                    await RollbackIfOwnedAsync();
                    return ErrorResult(
                        400,
                        "NO_INVOICEABLE_LINES",
                        "Aucune ligne facturable restante dans les bons de livraison sélectionnés. Toutes les marchandises sont non facturables ou déjà facturées.");
                }

                // 5. Resolve authoritative Fiscal Stamp from DB
                AppVariable? stampTaxEntity = null;
                decimal fiscalStampAmount = 0m;
                var requestedTaxId = genDto.invoiceDoc.taxe?.id;
                if (requestedTaxId.HasValue && requestedTaxId.Value > 0)
                {
                    stampTaxEntity = await _context.AppVariables.FindAsync(new object[] { requestedTaxId.Value }, cancellationToken);
                    if (stampTaxEntity?.Value is double stampVal && stampVal > 0)
                    {
                        fiscalStampAmount = InvoiceCalculationEngine.Round3(Convert.ToDecimal(stampVal));
                    }
                }

                // 6. Server-side authoritative decimal calculation (NEVER trusting client totals)
                var calcSummary = InvoiceCalculationEngine.Calculate(calcInputs, genDto.groupedDiscountPercent, fiscalStampAmount);

                // 7. Check daily invoicing ceiling against server-calculated TTC
                var invoiceCreationDate = genDto.invoiceDoc.creationdate ?? DateTime.UtcNow;
                if (dailyCeilingChecker != null)
                {
                    var (exceeds, currentTotal, ceiling, msg) = await dailyCeilingChecker(calcSummary.TotalCostNetTtcDoc, invoiceCreationDate);
                    if (exceeds)
                    {
                        await RollbackIfOwnedAsync();
                        return ErrorResult(
                            422,
                            "DAILY_CEILING_EXCEEDED",
                            msg,
                            new
                            {
                                code = "DAILY_CEILING_EXCEEDED",
                                ceiling,
                                currentTotal,
                                newInvoiceAmount = calcSummary.TotalCostNetTtcDoc,
                                projectedTotal = currentTotal + calcSummary.TotalCostNetTtcDoc,
                                message = msg
                            });
                    }
                }

                // 8. Resolve numbering config & generate tenant-safe document number
                var user = effectiveUserId > 0
                    ? await _context.AppUsers
                        .Include(u => u.Enterprise)
                        .FirstOrDefaultAsync(u => u.Id == effectiveUserId, cancellationToken)
                    : null;

                var numberingConfig = ParseNumberingConfig(user?.Enterprise?.DocumentNumberingConfig);
                string prefix = Helpers.GetPrefixForDocumentType(DocumentTypes.customerInvoice, numberingConfig.Prefixes);
                if (string.IsNullOrEmpty(prefix))
                {
                    await RollbackIfOwnedAsync();
                    return ErrorResult(400, "INVALID_DOCUMENT_PREFIX", "Impossible de déterminer le préfixe de numérotation des factures clients.");
                }

                if (_context.Database.IsNpgsql())
                {
                    long lockKey = ComputeTenantPrefixAdvisoryLockKey(_context.SchemaName, prefix);
                    await _context.Database.ExecuteSqlRawAsync(
                        "SELECT pg_advisory_xact_lock(@p0)",
                        new object[] { lockKey },
                        cancellationToken);
                }

                string? lastDocNumber = _documentRepository != null
                    ? _documentRepository.GetLastDocNumberByPrefix(prefix)
                    : await _context.Documents
                        .AsNoTracking()
                        .Where(d => d.DocNumber != null && d.DocNumber.StartsWith(prefix))
                        .OrderByDescending(d => d.Id)
                        .Select(d => d.DocNumber)
                        .FirstOrDefaultAsync(cancellationToken);

                string newDocNumber = Helpers.GenerateNewDocNumber(
                    prefix,
                    lastDocNumber,
                    numberingConfig.YearFormat,
                    numberingConfig.IncrementLength);

                // 9. Resolve CounterPart, SalesSite, HoldingTax
                var counterPart = await _context.CounterParts.FindAsync(new object[] { targetCustomerId.Value }, cancellationToken);
                if (counterPart == null)
                {
                    await RollbackIfOwnedAsync();
                    return ErrorResult(404, "CUSTOMER_NOT_FOUND", "Le client destinataire est introuvable.");
                }

                int salesSiteId = genDto.invoiceDoc.sales_site?.id ?? 0;
                SalesSite? salesSite = salesSiteId > 0
                    ? await _context.SalesSites.FindAsync(new object[] { salesSiteId }, cancellationToken)
                    : null;
                if (salesSite == null)
                {
                    salesSite = await _context.SalesSites.FirstOrDefaultAsync(s => !s.IsDeleted, cancellationToken);
                    salesSiteId = salesSite?.Id ?? blDocs[0].SalesSiteId;
                }

                HoldingTax? holdingTax = null;
                if (genDto.invoiceDoc.holdingtax?.id > 0)
                {
                    holdingTax = await _context.HoldingTaxes.FindAsync(new object[] { genDto.invoiceDoc.holdingtax.id.Value }, cancellationToken);
                }

                var involvedBlIds = calcSummary.Lines.Select(l => l.SourceBlDocumentId).Distinct().ToList();
                var involvedBls = involvedBlIds.Select(id => blById[id]).ToList();

                var invoice = new Document
                {
                    DocNumber = newDocNumber,
                    Type = DocumentTypes.customerInvoice,
                    StockTransactionType = TransactionType.None,
                    Description = !string.IsNullOrWhiteSpace(genDto.invoiceDoc.description)
                        ? genDto.invoiceDoc.description
                        : $"Facturation des BLs: {string.Join(", ", involvedBls.Select(b => b.DocNumber))}",
                    SupplierReference = involvedBls.Count == 1
                        ? (genDto.invoiceDoc.supplierReference ?? involvedBls[0].DocNumber)
                        : genDto.invoiceDoc.supplierReference,
                    CreationDate = invoiceCreationDate,
                    UpdateDate = DateTime.UtcNow,
                    UpdatedById = user?.Id ?? (effectiveUserId > 0 ? effectiveUserId : null),
                    DocStatus = genDto.invoiceDoc.docstatus == 0 ? DocStatus.Validated : genDto.invoiceDoc.docstatus,
                    BillingStatus = BillingStatus.NotBilled, // Always derived from actual valid payments below
                    WithHoldingTax = holdingTax != null && genDto.invoiceDoc.withholdingtax,
                    HoldingTaxId = holdingTax?.Id,
                    HoldingTaxes = holdingTax,
                    TaxeId = stampTaxEntity?.Id,
                    Taxes = stampTaxEntity,
                    Isservice = genDto.invoiceDoc.isservice,
                    IsDeleted = false,
                    IsInvoiced = false,
                    InvoicingStatus = InvoicingStatus.NotInvoiced,
                    Currency = string.IsNullOrWhiteSpace(genDto.invoiceDoc.currency) ? "TND" : genDto.invoiceDoc.currency,
                    ExchangeRate = genDto.invoiceDoc.exchangeRate > 0 ? genDto.invoiceDoc.exchangeRate : 1.0,
                    CounterPartId = counterPart.Id,
                    CounterPart = counterPart,
                    SalesSiteId = salesSiteId,
                    SalesSite = salesSite,
                    TotalCostHTNetDoc = (double)calcSummary.TotalCostHtNetDoc,
                    TotalCostDiscountDoc = (double)calcSummary.TotalCostDiscountDoc,
                    TotalCostTvaDoc = (double)calcSummary.TotalCostTvaDoc,
                    TotalCostNetTTCDoc = (double)calcSummary.TotalCostNetTtcDoc
                };

                _context.Documents.Add(invoice);
                await _context.SaveChangesAsync(cancellationToken);

                // 10. Persist authoritative invoice lines (first save generates InvoiceLine.Id)
                var invoiceLinePairs = new List<(DocumentMerchandise InvoiceLine, CalculatedInvoiceLine Calc)>(calcSummary.Lines.Count);
                foreach (var calcLine in calcSummary.Lines)
                {
                    var sourceDm = sourceDmByLineId[calcLine.SourceBlLineId];
                    var invLine = new DocumentMerchandise
                    {
                        DocumentId = invoice.Id,
                        MerchandiseId = calcLine.MerchandiseId,
                        Type = calcLine.LineType,
                        TransporterId = sourceDm.TransporterId,
                        Description = sourceDm.Description,
                        Quantity = (double)calcLine.Quantity,
                        UnitPriceHT = (double)calcLine.UnitPriceHt,
                        CostHT = (double)calcLine.CostHt,
                        DiscountPercentage = (double)calcLine.EffectiveDiscountPercentage,
                        CostDiscountValue = (double)calcLine.CostDiscountValue,
                        CostNetHT = (double)calcLine.CostNetHt,
                        TvaValue = (double)calcLine.TvaValue,
                        CostTTC = (double)calcLine.CostTtc,
                        CreationDate = invoice.CreationDate,
                        UpdateDate = DateTime.UtcNow
                    };
                    _context.DocumentMerchandises.Add(invLine);
                    invoiceLinePairs.Add((invLine, calcLine));
                }

                await _context.SaveChangesAsync(cancellationToken);

                // 11. Persist permanent v0.48 line allocations & canonical DocumentDocumentRelationships
                var allocatedTtcByBlId = new Dictionary<int, decimal>();

                foreach (var (invLine, calcLine) in invoiceLinePairs)
                {
                    _context.InvoiceBlLineAllocations.Add(new InvoiceBlLineAllocation
                    {
                        InvoiceDocumentId = invoice.Id,
                        InvoiceLineId = invLine.Id,
                        SourceBlDocumentId = calcLine.SourceBlDocumentId,
                        SourceBlLineId = calcLine.SourceBlLineId,
                        InvoicedQuantity = calcLine.Quantity,
                        InvoicedNetHt = calcLine.CostNetHt,
                        InvoicedTva = calcLine.TvaValue,
                        InvoicedTtc = calcLine.CostTtc,
                        IsDeleted = false,
                        CreatedAt = DateTime.UtcNow,
                        UpdatedById = invoice.UpdatedById
                    });

                    var sourceDm = sourceDmByLineId[calcLine.SourceBlLineId];
                    decimal prevAlloc = activeAllocByLineId.TryGetValue(sourceDm.Id, out var prev) ? Math.Max(prev, sourceDm.QuantityInvoiced) : sourceDm.QuantityInvoiced;
                    sourceDm.QuantityInvoiced = Math.Round(prevAlloc + calcLine.Quantity, 4, MidpointRounding.AwayFromZero);
                    _context.Entry(sourceDm).State = EntityState.Modified;

                    allocatedTtcByBlId[calcLine.SourceBlDocumentId] =
                        (allocatedTtcByBlId.TryGetValue(calcLine.SourceBlDocumentId, out var cur) ? cur : 0m) + calcLine.CostTtc;
                }

                foreach (var blId in involvedBlIds)
                {
                    bool relExists = await _context.DocumentDocumentRelationships
                        .AnyAsync(r => r.ParentDocumentId == invoice.Id && r.ChildDocumentId == blId, cancellationToken);
                    if (!relExists)
                    {
                        _context.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
                        {
                            ParentDocumentId = invoice.Id,
                            ChildDocumentId = blId
                        });
                    }
                }

                // 12. Recompute BL InvoicingStatus and IsInvoiced across every involved BL
                foreach (var bl in involvedBls)
                {
                    UpdateBlInvoicingStatus(bl);
                    _context.Entry(bl).State = EntityState.Modified;
                }

                // 13. Payment transfer (Decision D7) & Cross-customer synthetic payment cap (Decision C-03b)
                var blPayments = await _context.Payments
                    .Include(p => p.PaymentInstrument)
                    .Where(p => p.DocumentId.HasValue && involvedBlIds.Contains(p.DocumentId.Value) && !p.IsDeleted)
                    .ToListAsync(cancellationToken);

                var paymentsByBlId = blPayments
                    .GroupBy(p => p.DocumentId!.Value)
                    .ToDictionary(g => g.Key, g => g.ToList());

                decimal invoiceNetPayable = calcSummary.TotalCostNetTtcDoc;
                if (invoice.WithHoldingTax && invoice.HoldingTaxes != null)
                {
                    invoiceNetPayable -= InvoiceCalculationEngine.Round3((decimal)invoice.HoldingTaxes.TaxValue);
                }
                invoiceNetPayable = Math.Max(0m, InvoiceCalculationEngine.Round3(invoiceNetPayable));

                decimal sameCustomerTransferred = 0m;
                decimal crossCustomerSynthetic = 0m;

                foreach (var bl in involvedBls)
                {
                    if (!paymentsByBlId.TryGetValue(bl.Id, out var thisBlPayments) || thisBlPayments.Count == 0)
                    {
                        continue;
                    }

                    var validPayments = thisBlPayments.Where(p => !IsBouncedPayment(p)).ToList();
                    decimal validPaidOnBl = InvoiceCalculationEngine.Round3(validPayments.Sum(p => p.Amount ?? 0m));
                    decimal allocatedTtcOnBl = InvoiceCalculationEngine.Round3(
                        allocatedTtcByBlId.TryGetValue(bl.Id, out var ttc) ? ttc : 0m);

                    if (bl.CounterPartId == invoice.CounterPartId)
                    {
                        // Decision D7: Transfer same-customer BL payments ONLY when the BL becomes 100% fully invoiced
                        // in a single full-BL conversion (no prior partial allocations, zero excluded non-invoicible lines).
                        int blExcluded = excludedNonInvoicibleCountByBl.TryGetValue(bl.Id, out var ex) ? ex : 0;
                        bool isSingleFullBlConversion = !blHadPriorAllocations.Contains(bl.Id)
                            && blExcluded == 0
                            && bl.InvoicingStatus == InvoicingStatus.FullyInvoiced
                            && allocatedTtcOnBl >= InvoiceCalculationEngine.Round3((decimal)bl.TotalCostNetTTCDoc) - MoneyTolerance;

                        if (isSingleFullBlConversion)
                        {
                            foreach (var payment in thisBlPayments)
                            {
                                payment.DocumentId = invoice.Id;
                                _context.Entry(payment).State = EntityState.Modified;
                            }
                            sameCustomerTransferred += validPaidOnBl;
                        }
                    }
                    else
                    {
                        // Decision C-03b: Preserve original customer's payment rows and cap synthetic grouped contribution
                        // at min(BL_valid_paid, BL_allocated_invoiced_TTC) so we never over-credit the batch customer.
                        decimal cappedContribution = Math.Min(validPaidOnBl, allocatedTtcOnBl);
                        if (cappedContribution > 0m)
                        {
                            crossCustomerSynthetic += cappedContribution;
                        }
                    }
                }

                // Never over-credit invoice beyond its net payable via synthetic grouped payment
                decimal maxAllowedSynthetic = Math.Max(0m, InvoiceCalculationEngine.Round3(invoiceNetPayable - sameCustomerTransferred));
                crossCustomerSynthetic = Math.Min(InvoiceCalculationEngine.Round3(crossCustomerSynthetic), maxAllowedSynthetic);

                if (crossCustomerSynthetic > MoneyTolerance)
                {
                    _context.Payments.Add(new Payment
                    {
                        DocumentId = invoice.Id,
                        CustomerId = invoice.CounterPartId!.Value,
                        Amount = crossCustomerSynthetic,
                        PaymentDate = invoice.CreationDate ?? DateTime.UtcNow,
                        PaymentMethod = "Règlement Facture Groupée",
                        Notes = $"Règlement automatique facture groupée {invoice.DocNumber}",
                        CreatedAt = DateTime.UtcNow,
                        IsDeleted = false,
                        ExchangeRate = 1.0m
                    });
                }

                decimal totalValidPaidOnInvoice = InvoiceCalculationEngine.Round3(sameCustomerTransferred + crossCustomerSynthetic);
                if (totalValidPaidOnInvoice >= invoiceNetPayable - MoneyTolerance && invoiceNetPayable > 0m)
                {
                    invoice.BillingStatus = BillingStatus.Billed;
                }
                else if (totalValidPaidOnInvoice > 0.001m)
                {
                    invoice.BillingStatus = BillingStatus.PartiallyBilled;
                }
                else
                {
                    invoice.BillingStatus = BillingStatus.NotBilled;
                }

                await _context.SaveChangesAsync(cancellationToken);
                if (ownedTransaction != null)
                {
                    await ownedTransaction.CommitAsync(cancellationToken);
                }

                return new InvoiceCreationResultDto
                {
                    StatusCode = 200,
                    InvoiceId = invoice.Id,
                    DocRef = invoice.DocNumber,
                    TotalHt = calcSummary.TotalCostHtNetDoc,
                    TotalDiscount = calcSummary.TotalCostDiscountDoc,
                    TotalTva = calcSummary.TotalCostTvaDoc,
                    FiscalStamp = calcSummary.FiscalStampAmount,
                    TotalTtc = calcSummary.TotalCostNetTtcDoc,
                    AllocatedLinesCount = invoiceLinePairs.Count,
                    ExcludedNonInvoicibleLinesCount = excludedNonInvoicibleCount,
                    CreatedInvoice = invoice
                };
            }
            catch (Exception ex)
            {
                await RollbackIfOwnedAsync();
                return ErrorResult(500, "INVOICE_CREATION_FAILED", $"Erreur lors de la création de la facture : {ex.Message}");
            }
        }

        public async Task<InvoiceReversalResultDto> ReverseInvoiceAllocationsAsync(
            int invoiceDocumentId,
            bool blockIfActivePaymentsExist = true,
            CancellationToken cancellationToken = default)
        {
            bool ownsTransaction = _context.Database.CurrentTransaction == null;
            await using var ownedTransaction = ownsTransaction
                ? await _context.Database.BeginTransactionAsync(cancellationToken)
                : null;

            try
            {
                // Decision Q2: Block soft-deleting an invoice that has active valid (non-bounced) payments.
                if (blockIfActivePaymentsExist)
                {
                    var activePayments = await _context.Payments
                        .AsNoTracking()
                        .Include(p => p.PaymentInstrument)
                        .Where(p => p.DocumentId == invoiceDocumentId && !p.IsDeleted)
                        .ToListAsync(cancellationToken);

                    bool hasActiveValidPayment = activePayments.Any(p => !IsBouncedPayment(p) && (p.Amount ?? 0m) > 0.001m);
                    if (hasActiveValidPayment)
                    {
                        if (ownedTransaction != null) await ownedTransaction.RollbackAsync(cancellationToken);
                        return new InvoiceReversalResultDto
                        {
                            StatusCode = 409,
                            ErrorCode = "INVOICE_HAS_ACTIVE_PAYMENTS",
                            ErrorMessage = "Suppression impossible : cette facture possède un ou plusieurs règlements actifs. Veuillez d'abord annuler ou dissocier les paiements avant de supprimer la facture."
                        };
                    }
                }

                // F5-05: Discover all affected BL IDs first and lock them deterministically (ORDER BY id FOR UPDATE)
                // on PostgreSQL BEFORE mutating allocations or recomputing BL quantities/statuses, preventing
                // concurrent invoice creation from observing a partially reversed state.
                var initialAllocBlIds = await _context.InvoiceBlLineAllocations
                    .AsNoTracking()
                    .Where(a => a.InvoiceDocumentId == invoiceDocumentId && !a.IsDeleted)
                    .Select(a => a.SourceBlDocumentId)
                    .Distinct()
                    .ToListAsync(cancellationToken);

                var legacyLinkedBlIds = await _context.DocumentDocumentRelationships
                    .AsNoTracking()
                    .Where(r =>
                        (r.ParentDocumentId == invoiceDocumentId && r.ChildDocument != null && r.ChildDocument.Type == DocumentTypes.customerDeliveryNote)
                        || (r.ChildDocumentId == invoiceDocumentId && r.ParentDocument != null && r.ParentDocument.Type == DocumentTypes.customerDeliveryNote))
                    .Select(r => r.ParentDocumentId == invoiceDocumentId ? r.ChildDocumentId : r.ParentDocumentId)
                    .Distinct()
                    .ToListAsync(cancellationToken);

                var affectedBlIds = initialAllocBlIds
                    .Concat(legacyLinkedBlIds)
                    .Where(id => id > 0)
                    .Distinct()
                    .OrderBy(id => id)
                    .ToList();

                if (_context.Database.IsNpgsql() && affectedBlIds.Count > 0)
                {
                    var lockSql = BuildSchemaSafeDocumentRowLockSql(_context.SchemaName);
                    var blIdsParam = new NpgsqlParameter("blIds", affectedBlIds.ToArray());
                    await _context.Database.ExecuteSqlRawAsync(lockSql, new object[] { blIdsParam }, cancellationToken);
                }

                // Reload active allocations under the acquired BL locks
                var invoiceAllocs = await _context.InvoiceBlLineAllocations
                    .Where(a => a.InvoiceDocumentId == invoiceDocumentId && !a.IsDeleted)
                    .ToListAsync(cancellationToken);

                var affectedBlIdSet = new HashSet<int>(affectedBlIds);
                foreach (var alloc in invoiceAllocs)
                {
                    alloc.IsDeleted = true;
                    _context.Entry(alloc).State = EntityState.Modified;
                    affectedBlIdSet.Add(alloc.SourceBlDocumentId);
                }

                if (invoiceAllocs.Count > 0)
                {
                    await _context.SaveChangesAsync(cancellationToken);
                }

                if (affectedBlIdSet.Count > 0)
                {
                    var blIdList = affectedBlIdSet.OrderBy(id => id).ToList();

                    var remainingActiveAllocs = await _context.InvoiceBlLineAllocations
                        .AsNoTracking()
                        .Include(a => a.InvoiceDocument)
                        .Where(a => blIdList.Contains(a.SourceBlDocumentId)
                            && !a.IsDeleted
                            && a.InvoiceDocumentId != invoiceDocumentId
                            && (a.InvoiceDocument == null || !a.InvoiceDocument.IsDeleted))
                        .ToListAsync(cancellationToken);

                    var remainingByLineId = remainingActiveAllocs
                        .GroupBy(a => a.SourceBlLineId)
                        .ToDictionary(g => g.Key, g => g.Sum(x => x.InvoicedQuantity));

                    var affectedBls = await _context.Documents
                        .Include(d => d.DocumentMerchandises)
                            .ThenInclude(dm => dm.Merchandise)
                                .ThenInclude(m => m!.Articles)
                        .Where(d => blIdList.Contains(d.Id))
                        .ToListAsync(cancellationToken);

                    foreach (var bl in affectedBls)
                    {
                        bool blHadAllocationModel = invoiceAllocs.Any(a => a.SourceBlDocumentId == bl.Id)
                            || remainingActiveAllocs.Any(a => a.SourceBlDocumentId == bl.Id);

                        if (blHadAllocationModel)
                        {
                            foreach (var dm in bl.DocumentMerchandises)
                            {
                                dm.QuantityInvoiced = remainingByLineId.TryGetValue(dm.Id, out var remSum)
                                    ? Math.Round(remSum, 4, MidpointRounding.AwayFromZero)
                                    : 0m;
                                _context.Entry(dm).State = EntityState.Modified;
                            }

                            UpdateBlInvoicingStatus(bl);
                            _context.Entry(bl).State = EntityState.Modified;
                        }
                        else
                        {
                            // Pre-Phase C legacy BL with 0 allocation rows
                            bool hasAnotherActiveInvoice = await _context.DocumentDocumentRelationships.AnyAsync(r =>
                                (r.ParentDocumentId == bl.Id && r.ChildDocumentId != invoiceDocumentId && r.ChildDocument != null && r.ChildDocument.Type == DocumentTypes.customerInvoice && !r.ChildDocument.IsDeleted)
                                || (r.ChildDocumentId == bl.Id && r.ParentDocumentId != invoiceDocumentId && r.ParentDocument != null && r.ParentDocument.Type == DocumentTypes.customerInvoice && !r.ParentDocument.IsDeleted),
                                cancellationToken);

                            if (!hasAnotherActiveInvoice)
                            {
                                foreach (var dm in bl.DocumentMerchandises)
                                {
                                    dm.QuantityInvoiced = 0m;
                                    _context.Entry(dm).State = EntityState.Modified;
                                }
                                bl.IsInvoiced = false;
                                bl.InvoicingStatus = InvoicingStatus.NotInvoiced;
                                _context.Entry(bl).State = EntityState.Modified;
                            }
                        }
                    }
                }

                if (ownedTransaction != null)
                {
                    await _context.SaveChangesAsync(cancellationToken);
                    await ownedTransaction.CommitAsync(cancellationToken);
                }

                return new InvoiceReversalResultDto
                {
                    StatusCode = 200,
                    ReversedAllocationsCount = invoiceAllocs.Count,
                    AffectedBlIds = affectedBlIdSet.OrderBy(id => id).ToList()
                };
            }
            catch
            {
                if (ownedTransaction != null)
                {
                    await ownedTransaction.RollbackAsync(cancellationToken);
                }
                throw;
            }
        }

        public CalculatedInvoiceSummary CalculateInvoice(
            IReadOnlyList<InvoiceLineCalculationInput> lines,
            decimal groupedDiscountPercent = 0m,
            decimal fiscalStampAmount = 0m)
            => InvoiceCalculationEngine.Calculate(lines, groupedDiscountPercent, fiscalStampAmount);

        public string BuildSchemaSafeDocumentRowLockSql(string schemaName)
        {
            if (string.IsNullOrWhiteSpace(schemaName) || !ValidSchemaRegex.IsMatch(schemaName))
            {
                throw new ArgumentException("Invalid PostgreSQL schema name for row-level locking.", nameof(schemaName));
            }

            // F5-04: Deterministic ORDER BY id prevents PostgreSQL lock-order deadlocks (40P01) on overlapping multi-BL requests.
            return $"SELECT id FROM \"{schemaName}\".tbl_document WHERE id = ANY(@blIds) ORDER BY id FOR UPDATE";
        }

        public long ComputeTenantPrefixAdvisoryLockKey(string schemaName, string prefix)
        {
            if (string.IsNullOrWhiteSpace(schemaName) || !ValidSchemaRegex.IsMatch(schemaName))
            {
                throw new ArgumentException("Invalid PostgreSQL schema name for advisory lock key.", nameof(schemaName));
            }

            var raw = $"{schemaName}:docnum:{prefix?.Trim().ToUpperInvariant() ?? string.Empty}";
            var hash = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
            return BitConverter.ToInt64(hash, 0);
        }

        private static void UpdateBlInvoicingStatus(Document bl)
        {
            bool anyInvoiced = bl.DocumentMerchandises.Any(dm => dm.QuantityInvoiced > QuantityTolerance);
            if (!anyInvoiced)
            {
                bl.InvoicingStatus = InvoicingStatus.NotInvoiced;
                bl.IsInvoiced = false;
                return;
            }

            var eligibleLines = bl.DocumentMerchandises.Where(dm =>
                dm.Type == LineType.TransportFee
                || dm.Merchandise?.Articles?.Type == ArticleType.Service
                || (dm.Merchandise != null && !dm.Merchandise.IsDeleted && dm.Merchandise.IsInvoicible))
                .ToList();

            bool allEligibleExhausted = eligibleLines.Count > 0
                && eligibleLines.All(dm => ((decimal)dm.Quantity - dm.QuantityInvoiced) <= QuantityTolerance);

            bl.InvoicingStatus = allEligibleExhausted
                ? InvoicingStatus.FullyInvoiced
                : InvoicingStatus.PartiallyInvoiced;
            bl.IsInvoiced = bl.InvoicingStatus == InvoicingStatus.FullyInvoiced;
        }

        private static bool IsBouncedPayment(Payment payment)
            => payment.PaymentInstrument != null
               && string.Equals(payment.PaymentInstrument.BankSettlementStatus, "BOUNCED", StringComparison.OrdinalIgnoreCase);

        private static InvoiceCreationResultDto ErrorResult(int statusCode, string errorCode, string message, object? details = null)
            => new()
            {
                StatusCode = statusCode,
                ErrorCode = errorCode,
                ErrorMessage = message,
                ErrorDetails = details
            };

        private static DocumentNumberingConfigDto ParseNumberingConfig(string? rawConfig)
        {
            if (string.IsNullOrWhiteSpace(rawConfig))
            {
                return new DocumentNumberingConfigDto();
            }

            try
            {
                var options = new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true,
                    NumberHandling = System.Text.Json.Serialization.JsonNumberHandling.AllowReadingFromString
                };
                return JsonSerializer.Deserialize<DocumentNumberingConfigDto>(rawConfig, options) ?? new DocumentNumberingConfigDto();
            }
            catch
            {
                return new DocumentNumberingConfigDto();
            }
        }

        private static string ResolveCounterPartDisplayName(CounterPart? cp)
        {
            if (cp == null) return "Client inconnu";
            if (!string.IsNullOrWhiteSpace(cp.Name)) return cp.Name.Trim();
            if (!string.IsNullOrWhiteSpace(cp.Fullname)) return cp.Fullname.Trim();
            var combined = $"{cp.FirstName} {cp.LastName}".Trim();
            return string.IsNullOrWhiteSpace(combined) ? $"Client #{cp.Id}" : combined;
        }

        private static string NormalizePackageReference(string? value)
            => (value ?? string.Empty).Replace("\"", string.Empty).Trim();

        private static decimal ResolveTvaRatePercentage(DocumentMerchandise dm)
        {
            if (dm.Type == LineType.TransportFee)
            {
                return InvoiceCalculationEngine.DefaultTransportFeeTvaRate;
            }

            var rawRate = dm.Merchandise?.Articles?.TVAs?.Value;
            if (rawRate.HasValue && rawRate.Value >= 0)
            {
                return Math.Round(Convert.ToDecimal(rawRate.Value), 2, MidpointRounding.AwayFromZero);
            }

            if (dm.CostNetHT > 0 && dm.TvaValue > 0)
            {
                return Math.Round((decimal)(dm.TvaValue / dm.CostNetHT) * 100m, 2, MidpointRounding.AwayFromZero);
            }

            return 0m;
        }
    }
}
