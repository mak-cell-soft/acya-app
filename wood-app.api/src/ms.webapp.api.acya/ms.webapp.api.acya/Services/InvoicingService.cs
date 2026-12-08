using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.infrastructure;

namespace ms.webapp.api.acya.api.Services
{
    public class InvoicingService : IInvoicingService
    {
        private static readonly Regex ValidSchemaRegex = new("^[a-z][a-z0-9_]{0,62}$", RegexOptions.Compiled);
        private const decimal QuantityTolerance = 0.0001m;

        private readonly WoodAppContext _context;

        public InvoicingService(WoodAppContext context)
        {
            _context = context;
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
                : new Dictionary<int, core.Entities.Merchandise>();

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
                : new List<core.Entities.Merchandise>();

            var seenBlockedIds = new HashSet<int>();

            foreach (var line in lineList)
            {
                // Decision D6: TransportFee lines are always invoiceable.
                if (line.LineType == LineType.TransportFee || line.IsService)
                {
                    continue;
                }

                core.Entities.Merchandise? merch = null;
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

            // Load active allocations to support partial-invoicing readiness from day one.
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
                    // Decision D6: TransportFee lines are always invoiceable.
                    bool isLineInvoicible = dm.Type == LineType.TransportFee
                        || dm.Merchandise?.Articles?.Type == ArticleType.Service
                        || (dm.Merchandise?.IsInvoicible ?? false);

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

                    decimal tvaRate = ResolveTvaRatePercentage(dm);

                    result.EligibleLines.Add(new InvoiceLineCalculationInput
                    {
                        SourceBlDocumentId = bl.Id,
                        SourceBlLineId = dm.Id,
                        MerchandiseId = dm.MerchandiseId,
                        LineType = dm.Type,
                        Quantity = remainingQty,
                        UnitPriceHt = (decimal)dm.UnitPriceHT,
                        LineDiscountPercentage = (decimal)dm.DiscountPercentage,
                        TvaRatePercentage = tvaRate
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

            return $"SELECT id FROM \"{schemaName}\".tbl_document WHERE id = ANY(@blIds) FOR UPDATE";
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

        private static string NormalizePackageReference(string? value)
            => (value ?? string.Empty).Replace("\"", string.Empty).Trim();

        private static decimal ResolveTvaRatePercentage(core.Entities.DocumentMerchandise dm)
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

            // Fallback: infer effective rate from stored line NetHT and TvaValue when TVA nav is absent.
            if (dm.CostNetHT > 0 && dm.TvaValue > 0)
            {
                return Math.Round((decimal)(dm.TvaValue / dm.CostNetHT) * 100m, 2, MidpointRounding.AwayFromZero);
            }

            return 0m;
        }
    }
}
