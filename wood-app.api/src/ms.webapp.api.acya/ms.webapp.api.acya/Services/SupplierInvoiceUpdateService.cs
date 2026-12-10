using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.core.Permissions;
using ms.webapp.api.acya.infrastructure;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.api.Services
{
    public sealed class SupplierInvoiceValidationResult
    {
        public bool IsValid { get; init; }
        public int StatusCode { get; init; } = 200;
        public string? ErrorCode { get; init; }
        public string? ErrorMessage { get; init; }
        public decimal ValidPaid { get; init; }
        public decimal CurrentNetPayable { get; init; }
        public object? Details { get; init; }

        public static SupplierInvoiceValidationResult Ok(decimal validPaid = 0m, decimal currentNetPayable = 0m)
            => new() { IsValid = true, StatusCode = 200, ValidPaid = validPaid, CurrentNetPayable = currentNetPayable };

        public static SupplierInvoiceValidationResult Fail(int statusCode, string errorCode, string message, object? details = null)
            => new() { IsValid = false, StatusCode = statusCode, ErrorCode = errorCode, ErrorMessage = message, Details = details };
    }

    public sealed class SupplierInvoiceCalculationResult
    {
        public bool IsValid { get; init; }
        public int StatusCode { get; init; } = 200;
        public string? ErrorCode { get; init; }
        public string? ErrorMessage { get; init; }
        public CalculatedInvoiceSummary? Summary { get; init; }
        public int? ResolvedTaxeId { get; init; }
        public decimal FiscalStampAmount { get; init; }

        public static SupplierInvoiceCalculationResult Fail(int statusCode, string errorCode, string message)
            => new() { IsValid = false, StatusCode = statusCode, ErrorCode = errorCode, ErrorMessage = message };
    }

    public sealed class StockDeltaEvaluationResult
    {
        public bool IsValid { get; init; }
        public bool SkipStockMutation { get; init; }
        public int StatusCode { get; init; } = 200;
        public string? ErrorCode { get; init; }
        public string? ErrorMessage { get; init; }

        public static StockDeltaEvaluationResult NoChange()
            => new() { IsValid = true, SkipStockMutation = true };

        public static StockDeltaEvaluationResult RequiresMutation()
            => new() { IsValid = true, SkipStockMutation = false };

        public static StockDeltaEvaluationResult Fail(int statusCode, string errorCode, string message)
            => new() { IsValid = false, SkipStockMutation = true, StatusCode = statusCode, ErrorCode = errorCode, ErrorMessage = message };
    }

    /// <summary>
    /// Encapsulates Wave 1 backend hardening rules for supplier invoice modification:
    /// - Tenant isolation & RBAC authorization (purchases.canUpdate)
    /// - Accounting & relationship eligibility guards (HTTP 409)
    /// - Authoritative server-side monetary recalculation (3-decimal precision)
    /// - Zero-delta stock optimization & AllowNegativStock enforcement
    /// - Chronological Article.LastPurchasePriceTTC recomputation
    /// </summary>
    public static class SupplierInvoiceUpdateService
    {
        private const string BouncedStatus = "BOUNCED";
        private const decimal UnpaidTolerance = 0.001m;
        private const decimal PaidTolerance = 0.005m;
        private static readonly Regex ValidSchemaNameRegex = new("^[a-zA-Z_][a-zA-Z0-9_]*$", RegexOptions.Compiled);

        /// <summary>
        /// Phase 8 (Concurrency Hardening): Acquires pessimistic PostgreSQL row-level locks
        /// (SELECT ... FOR UPDATE) on tbl_document inside the active transaction using the
        /// validated tenant schema. Acquires locks in ascending document ID order to prevent deadlocks.
        /// No-op on non-relational providers (e.g., EF Core InMemory).
        /// </summary>
        public static async Task LockDocumentsForUpdateAsync(WoodAppContext context, params int[] documentIds)
        {
            if (context == null || !context.Database.IsRelational())
            {
                return;
            }

            var distinctIds = documentIds
                .Where(id => id > 0)
                .Distinct()
                .OrderBy(id => id)
                .ToList();

            if (distinctIds.Count == 0)
            {
                return;
            }

            var schemaName = string.IsNullOrWhiteSpace(context.SchemaName) ? "public" : context.SchemaName.Trim();
            if (!ValidSchemaNameRegex.IsMatch(schemaName))
            {
                throw new InvalidOperationException("Invalid tenant schema identifier for document row locking.");
            }

            foreach (var docId in distinctIds)
            {
                // Schema identifier is strictly validated against ^[a-zA-Z_][a-zA-Z0-9_]*$;
                // docId is passed as a parameterized argument ({0}) to prevent SQL injection.
                var sql = $"SELECT id FROM \"{schemaName}\".tbl_document WHERE id = {{0}} FOR UPDATE";
                await context.Database.ExecuteSqlRawAsync(sql, docId);
            }
        }

        public static bool IsSupplierDocumentType(DocumentTypes? type)
            => type == DocumentTypes.supplierOrder
               || type == DocumentTypes.supplierReceipt
               || type == DocumentTypes.supplierInvoice
               || type == DocumentTypes.supplierInvoiceReturn
               || type == DocumentTypes.supplierMerchandiseReturn;

        /// <summary>
        /// Phase 1: Verifies that the authenticated JWT's tenant_slug claim matches the active tenant context/schema.
        /// Fails closed on cross-tenant mismatch.
        /// </summary>
        public static SupplierInvoiceValidationResult ValidateTenantIsolation(
            ClaimsPrincipal? user,
            TenantContext? tenantContext,
            string? dbSchemaName)
        {
            var jwtTenantSlug = user?.FindFirst("tenant_slug")?.Value?.Trim().ToLowerInvariant();
            if (string.IsNullOrWhiteSpace(jwtTenantSlug))
            {
                return SupplierInvoiceValidationResult.Ok();
            }

            string? activeSlug = null;
            if (tenantContext != null && tenantContext.IsEnabled && !string.IsNullOrWhiteSpace(tenantContext.Slug))
            {
                activeSlug = tenantContext.Slug.Trim().ToLowerInvariant();
            }
            else if (!string.IsNullOrWhiteSpace(dbSchemaName) && dbSchemaName.StartsWith("tenant_", StringComparison.OrdinalIgnoreCase))
            {
                activeSlug = dbSchemaName.Substring("tenant_".Length).Trim().ToLowerInvariant();
            }

            if (!string.IsNullOrWhiteSpace(activeSlug) && !string.Equals(jwtTenantSlug, activeSlug, StringComparison.OrdinalIgnoreCase))
            {
                return SupplierInvoiceValidationResult.Fail(
                    403,
                    "TENANT_MISMATCH",
                    "Accès refusé : le jeton d'authentification ne correspond pas au locataire actif.");
            }

            return SupplierInvoiceValidationResult.Ok();
        }

        /// <summary>
        /// Phase 1: Enforces server-side RBAC (purchases.canUpdate) matching PermissionHandler semantics,
        /// with database UserPermissions fallback and fail-closed default.
        /// </summary>
        public static async Task<bool> HasPurchasesUpdatePermissionAsync(ClaimsPrincipal? user, WoodAppContext context)
        {
            if (user == null || user.Identity?.IsAuthenticated != true)
            {
                return false;
            }

            // SuperAdmin implicitly passes all module permission checks
            if (user.IsInRole("SuperAdmin"))
            {
                return true;
            }

            var permissionsClaim = user.FindFirst("Permissions")?.Value;
            if (!string.IsNullOrWhiteSpace(permissionsClaim))
            {
                try
                {
                    var map = JsonSerializer.Deserialize<AppPermissionsMap>(
                        permissionsClaim,
                        new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                    return map?.Purchases?.CanUpdate == true;
                }
                catch
                {
                    return false;
                }
            }

            // Fallback to persisted tbl_user_permissions if the JWT did not embed Permissions
            var userIdStr = user.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (int.TryParse(userIdStr, out var userId) && userId > 0)
            {
                var dbPerms = await context.UserPermissions
                    .AsNoTracking()
                    .FirstOrDefaultAsync(p => p.UserId == userId);

                if (dbPerms != null && !string.IsNullOrWhiteSpace(dbPerms.Permissions))
                {
                    try
                    {
                        var map = JsonSerializer.Deserialize<AppPermissionsMap>(
                            dbPerms.Permissions,
                            new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                        return map?.Purchases?.CanUpdate == true;
                    }
                    catch
                    {
                        return false;
                    }
                }
            }

            // Matching PermissionHandler: Admin without explicit permission override defaults to allowed;
            // all other users default to denied for write actions.
            return user.IsInRole("Admin");
        }

        /// <summary>
        /// Phase 2: Validates supplier invoice modification eligibility against deleted state,
        /// linked receipts, credit notes, merchandise returns, holding tax (RS), payments, and supplier lock.
        /// </summary>
        public static async Task<SupplierInvoiceValidationResult> ValidateEligibilityAsync(
            Document doc,
            DocumentDto dto,
            WoodAppContext context)
        {
            // 1. Deleted invoice
            if (doc.IsDeleted || doc.DocStatus == DocStatus.Deleted)
            {
                return SupplierInvoiceValidationResult.Fail(
                    409,
                    "SUPPLIER_INVOICE_DELETED",
                    "Modification impossible : cette facture fournisseur est supprimée.");
            }

            // 2. Load all relationships in both directions for this invoice
            var relationships = await context.DocumentDocumentRelationships
                .AsNoTracking()
                .Where(r => r.ParentDocumentId == doc.Id || r.ChildDocumentId == doc.Id)
                .Select(r => new
                {
                    r.ParentDocumentId,
                    ParentType = r.ParentDocument != null ? r.ParentDocument.Type : null,
                    ParentIsDeleted = r.ParentDocument != null && (r.ParentDocument.IsDeleted || r.ParentDocument.DocStatus == DocStatus.Deleted),
                    r.ChildDocumentId,
                    ChildType = r.ChildDocument != null ? r.ChildDocument.Type : null,
                    ChildIsDeleted = r.ChildDocument != null && (r.ChildDocument.IsDeleted || r.ChildDocument.DocStatus == DocStatus.Deleted)
                })
                .ToListAsync();

            bool HasActiveRelatedType(DocumentTypes targetType) => relationships.Any(r =>
                (r.ParentDocumentId == doc.Id && r.ChildType == targetType && !r.ChildIsDeleted) ||
                (r.ChildDocumentId == doc.Id && r.ParentType == targetType && !r.ParentIsDeleted));

            // 3. Linked goods receipt (both directions: CreateInvoice Parent=Invoice/Child=Receipt, Convert Parent=Receipt/Child=Invoice)
            if (HasActiveRelatedType(DocumentTypes.supplierReceipt))
            {
                return SupplierInvoiceValidationResult.Fail(
                    409,
                    "SUPPLIER_INVOICE_LINKED_TO_RECEIPT",
                    "Modification impossible : cette facture fournisseur est liée à un ou plusieurs bons de réception.");
            }

            // 4. Financial credit notes (avoir fournisseur)
            if (doc.TotalCreditNotes > 0.001 || HasActiveRelatedType(DocumentTypes.supplierInvoiceReturn))
            {
                return SupplierInvoiceValidationResult.Fail(
                    409,
                    "SUPPLIER_INVOICE_HAS_CREDIT_NOTES",
                    "Modification impossible : cette facture fournisseur possède un ou plusieurs avoirs financiers associés.");
            }

            // 5. Merchandise returns (retour marchandise fournisseur)
            if (HasActiveRelatedType(DocumentTypes.supplierMerchandiseReturn))
            {
                return SupplierInvoiceValidationResult.Fail(
                    409,
                    "SUPPLIER_INVOICE_HAS_RETURNS",
                    "Modification impossible : cette facture fournisseur est associée à un ou plusieurs retours de marchandises.");
            }

            // 6. Withholding tax (Retenue à la source - RS)
            if (doc.WithHoldingTax || doc.HoldingTaxId.HasValue)
            {
                return SupplierInvoiceValidationResult.Fail(
                    409,
                    "SUPPLIER_INVOICE_HAS_HOLDING_TAX",
                    "Modification impossible : une retenue à la source (RS) est appliquée à cette facture fournisseur. Veuillez la retirer avant toute modification.");
            }

            // 7. Payment state (exclude soft-deleted and bounced payments)
            var paymentRows = await context.Payments
                .AsNoTracking()
                .Where(p => p.DocumentId == doc.Id && !p.IsDeleted)
                .Select(p => new
                {
                    Amount = p.Amount ?? 0m,
                    BankSettlementStatus = p.PaymentInstrument != null ? p.PaymentInstrument.BankSettlementStatus : null
                })
                .ToListAsync();

            decimal validPaid = InvoiceCalculationEngine.Round3(
                paymentRows
                    .Where(p => !string.Equals(p.BankSettlementStatus, BouncedStatus, StringComparison.OrdinalIgnoreCase))
                    .Sum(p => p.Amount));

            decimal currentNetPayable = DocumentPaymentSummaryService.ComputeNetPayable(
                doc.TotalCostNetTTCDoc,
                doc.WithHoldingTax,
                doc.HoldingTaxes?.TaxValue,
                doc.TotalCreditNotes);

            // 8. Fully paid invoice
            if (validPaid > UnpaidTolerance && validPaid >= currentNetPayable - PaidTolerance)
            {
                return SupplierInvoiceValidationResult.Fail(
                    409,
                    "SUPPLIER_INVOICE_FULLY_PAID",
                    "Modification impossible : cette facture fournisseur est entièrement réglée.",
                    new { validPaid, currentNetPayable });
            }

            // 9. Partially paid invoice: lock supplier
            if (validPaid > UnpaidTolerance)
            {
                if (dto.counterpart?.id > 0 && doc.CounterPartId.HasValue && dto.counterpart.id != doc.CounterPartId.Value)
                {
                    return SupplierInvoiceValidationResult.Fail(
                        409,
                        "SUPPLIER_CHANGE_FORBIDDEN_WITH_PAYMENTS",
                        "Modification impossible : le fournisseur ne peut pas être changé lorsqu'un règlement existe déjà sur la facture.",
                        new { existingSupplierId = doc.CounterPartId.Value, requestedSupplierId = dto.counterpart.id, validPaid });
                }
            }

            // 10. Duplicate supplier reference check (excluding self and deleted documents)
            if (!string.IsNullOrWhiteSpace(dto.supplierReference))
            {
                var trimmedRef = dto.supplierReference.Trim();
                bool duplicateRef = await context.Documents
                    .AsNoTracking()
                    .AnyAsync(d => d.Id != doc.Id
                                && d.Type == DocumentTypes.supplierInvoice
                                && !d.IsDeleted
                                && d.DocStatus != DocStatus.Deleted
                                && d.SupplierReference != null
                                && d.SupplierReference == trimmedRef);
                if (duplicateRef)
                {
                    return SupplierInvoiceValidationResult.Fail(
                        400,
                        "DUPLICATE_SUPPLIER_REFERENCE",
                        $"La référence fournisseur '{trimmedRef}' est déjà utilisée par une autre facture fournisseur.");
                }
            }

            return SupplierInvoiceValidationResult.Ok(validPaid, currentNetPayable);
        }

        /// <summary>
        /// Phase 3: Server-side monetary recalculation for supplier invoices using authoritative
        /// Article TVA rates and InvoiceCalculationEngine (3-decimal Tunisian millime precision).
        /// Never trusts client-supplied line or header monetary totals.
        /// </summary>
        public static async Task<SupplierInvoiceCalculationResult> RecalculateSupplierInvoiceAsync(
            Document doc,
            DocumentDto dto,
            WoodAppContext context)
        {
            if (dto.merchandises == null || dto.merchandises.Length == 0)
            {
                return SupplierInvoiceCalculationResult.Fail(
                    400,
                    "EMPTY_INVOICE_LINES",
                    "La facture fournisseur doit contenir au moins une ligne.");
            }

            // Load authoritative articles with their TVA AppVariable
            var articleIds = dto.merchandises
                .Where(m => m.line_type == LineType.Merchandise && m.article?.id > 0)
                .Select(m => m.article!.id!.Value)
                .Distinct()
                .ToList();

            var articlesById = articleIds.Count > 0
                ? await context.Articles
                    .AsNoTracking()
                    .Include(a => a.TVAs)
                    .Where(a => articleIds.Contains(a.Id))
                    .ToDictionaryAsync(a => a.Id)
                : new Dictionary<int, Article>();

            // Also preload existing merchandise->article mappings in case a DTO line references merchandise.id without article.id
            var merchIds = dto.merchandises
                .Where(m => m.line_type == LineType.Merchandise && m.id > 0)
                .Select(m => m.id!.Value)
                .Distinct()
                .ToList();

            var merchArticlesById = merchIds.Count > 0
                ? await context.Merchandises
                    .AsNoTracking()
                    .Include(m => m.Articles)
                        .ThenInclude(a => a!.TVAs)
                    .Where(m => merchIds.Contains(m.Id))
                    .ToDictionaryAsync(m => m.Id, m => m.Articles)
                : new Dictionary<int, Article?>();

            var calcInputs = new List<InvoiceLineCalculationInput>(dto.merchandises.Length);

            for (int i = 0; i < dto.merchandises.Length; i++)
            {
                var line = dto.merchandises[i];
                if (line.quantity <= 0)
                {
                    return SupplierInvoiceCalculationResult.Fail(
                        400,
                        "INVALID_LINE_QUANTITY",
                        $"La quantité de la ligne #{i + 1} doit être strictement positive.");
                }

                if (line.unit_price_ht < 0)
                {
                    return SupplierInvoiceCalculationResult.Fail(
                        400,
                        "INVALID_LINE_UNIT_PRICE",
                        $"Le prix unitaire HT de la ligne #{i + 1} ne peut pas être négatif.");
                }

                if (line.discount_percentage < 0 || line.discount_percentage > 100)
                {
                    return SupplierInvoiceCalculationResult.Fail(
                        400,
                        "INVALID_LINE_DISCOUNT",
                        $"La remise de la ligne #{i + 1} doit être comprise entre 0% et 100%.");
                }

                decimal tvaRate = 0m;
                if (line.line_type == LineType.TransportFee)
                {
                    tvaRate = InvoiceCalculationEngine.DefaultTransportFeeTvaRate;
                }
                else
                {
                    Article? article = null;
                    if (line.article?.id > 0 && articlesById.TryGetValue(line.article.id.Value, out var foundArt))
                    {
                        article = foundArt;
                    }
                    else if (line.id > 0 && merchArticlesById.TryGetValue(line.id.Value, out var merchArt))
                    {
                        article = merchArt;
                    }

                    if (article?.TVAs?.Value != null && article.TVAs.Value.Value >= 0)
                    {
                        tvaRate = InvoiceCalculationEngine.Round2(Convert.ToDecimal(article.TVAs.Value.Value));
                    }
                    else if (article != null && article.TvaId > 0)
                    {
                        var tvaVar = await context.AppVariables.AsNoTracking().FirstOrDefaultAsync(v => v.Id == article.TvaId);
                        if (tvaVar?.Value != null && tvaVar.Value.Value >= 0)
                        {
                            tvaRate = InvoiceCalculationEngine.Round2(Convert.ToDecimal(tvaVar.Value.Value));
                        }
                    }
                }

                calcInputs.Add(new InvoiceLineCalculationInput
                {
                    SourceBlDocumentId = doc.Id,
                    SourceBlLineId = i + 1,
                    MerchandiseId = line.id,
                    LineType = line.line_type,
                    Quantity = Convert.ToDecimal(line.quantity),
                    UnitPriceHt = Convert.ToDecimal(line.unit_price_ht),
                    LineDiscountPercentage = Convert.ToDecimal(line.discount_percentage),
                    TvaRatePercentage = tvaRate
                });
            }

            // Resolve authoritative fiscal stamp duty (Droit de Timbre)
            int? resolvedTaxeId = doc.TaxeId;
            decimal stampAmount = 0m;

            if (dto.taxe != null && dto.taxe.id > 0)
            {
                var taxVar = await context.AppVariables.AsNoTracking().FirstOrDefaultAsync(v => v.Id == dto.taxe.id);
                if (taxVar != null)
                {
                    resolvedTaxeId = taxVar.Id;
                    if (taxVar.Value.HasValue && taxVar.Value.Value > 0)
                    {
                        stampAmount = InvoiceCalculationEngine.Round3(Convert.ToDecimal(taxVar.Value.Value));
                    }
                }
            }
            else if (doc.TaxeId.HasValue && doc.TaxeId.Value > 0)
            {
                var existingTaxVar = doc.Taxes ?? await context.AppVariables.AsNoTracking().FirstOrDefaultAsync(v => v.Id == doc.TaxeId.Value);
                if (existingTaxVar?.Value != null && existingTaxVar.Value.Value > 0)
                {
                    stampAmount = InvoiceCalculationEngine.Round3(Convert.ToDecimal(existingTaxVar.Value.Value));
                }
            }

            var summary = InvoiceCalculationEngine.Calculate(calcInputs, groupedDiscountPercent: 0m, fiscalStampAmount: stampAmount);

            return new SupplierInvoiceCalculationResult
            {
                IsValid = true,
                StatusCode = 200,
                Summary = summary,
                ResolvedTaxeId = resolvedTaxeId,
                FiscalStampAmount = stampAmount
            };
        }

        /// <summary>
        /// Phase 4: Evaluates whether stock mutation can be safely skipped (zero-delta optimization)
        /// and validates resulting stock levels against AllowNegativStock when quantities/sites change.
        /// </summary>
        public static async Task<StockDeltaEvaluationResult> EvaluateStockImpactAsync(
            Document doc,
            int targetSalesSiteId,
            IReadOnlyList<(Merchandise? Merchandise, MerchandiseDto Dto, bool IsService)> resolvedLines,
            WoodAppContext context)
        {
            // Build old stock map & dimensional signature
            var oldQtyByMerch = new Dictionary<int, double>();
            var oldDimsByMerch = new Dictionary<int, List<string>>();

            foreach (var oldLine in doc.DocumentMerchandises.Where(dm => dm.Type == LineType.Merchandise && dm.Merchandise != null))
            {
                bool oldIsService = oldLine.Merchandise!.Articles?.Type == ArticleType.Service;
                if (!oldIsService && oldLine.Merchandise.Articles == null && oldLine.Merchandise.ArticleId > 0)
                {
                    var art = await context.Articles.AsNoTracking().FirstOrDefaultAsync(a => a.Id == oldLine.Merchandise.ArticleId);
                    oldIsService = art?.Type == ArticleType.Service;
                }
                if (oldIsService) continue;

                int mId = oldLine.Merchandise.Id;
                oldQtyByMerch[mId] = oldQtyByMerch.GetValueOrDefault(mId) + oldLine.Quantity;

                if (!oldDimsByMerch.TryGetValue(mId, out var list))
                {
                    list = new List<string>();
                    oldDimsByMerch[mId] = list;
                }
                list.Add(BuildDimensionsSignature(oldLine.QuantityMovements?.ListOfLengths));
            }

            // Build new stock map & dimensional signature
            var newQtyByMerch = new Dictionary<int, double>();
            var newDimsByMerch = new Dictionary<int, List<string>>();
            var merchById = new Dictionary<int, Merchandise>();

            foreach (var (merch, lineDto, isService) in resolvedLines)
            {
                if (lineDto.line_type != LineType.Merchandise || isService) continue;

                // Brand new unsaved merchandise always requires stock mutation
                if (merch == null || merch.Id <= 0)
                {
                    return StockDeltaEvaluationResult.RequiresMutation();
                }

                int mId = merch.Id;
                merchById[mId] = merch;
                newQtyByMerch[mId] = newQtyByMerch.GetValueOrDefault(mId) + lineDto.quantity;

                if (!newDimsByMerch.TryGetValue(mId, out var list))
                {
                    list = new List<string>();
                    newDimsByMerch[mId] = list;
                }
                list.Add(BuildDimensionsSignature(lineDto.lisoflengths));
            }

            // Zero-delta check: same sales site, identical merchandise IDs, identical quantities, identical dimensional lengths
            bool sameSite = doc.SalesSiteId == targetSalesSiteId;
            bool sameMerchsAndQty = oldQtyByMerch.Count == newQtyByMerch.Count
                && oldQtyByMerch.All(kvp =>
                    newQtyByMerch.TryGetValue(kvp.Key, out var newQty)
                    && Math.Abs(kvp.Value - newQty) <= 0.0001);

            bool sameDimensions = sameMerchsAndQty && oldDimsByMerch.All(kvp =>
            {
                if (!newDimsByMerch.TryGetValue(kvp.Key, out var newSigs)) return false;
                var a = kvp.Value.OrderBy(s => s, StringComparer.Ordinal).ToList();
                var b = newSigs.OrderBy(s => s, StringComparer.Ordinal).ToList();
                return a.SequenceEqual(b);
            });

            if (sameSite && sameMerchsAndQty && sameDimensions)
            {
                return StockDeltaEvaluationResult.NoChange();
            }

            // Quantities, merchandises, or site changed: validate resulting stock against AllowNegativStock
            var originalTxType = Helpers.GetTransactionType(doc.Type!.Value);
            int sign = originalTxType == TransactionType.Add ? 1 : -1;

            // Compute net delta per (MerchandiseId, SalesSiteId)
            var deltas = new Dictionary<(int MerchId, int SiteId), double>();

            foreach (var kvp in oldQtyByMerch)
            {
                var key = (kvp.Key, doc.SalesSiteId);
                deltas[key] = deltas.GetValueOrDefault(key) - (sign * kvp.Value);
            }

            foreach (var kvp in newQtyByMerch)
            {
                var key = (kvp.Key, targetSalesSiteId);
                deltas[key] = deltas.GetValueOrDefault(key) + (sign * kvp.Value);
            }

            foreach (var kvp in deltas)
            {
                if (kvp.Value >= -0.0001) continue; // Net increase or zero delta is always safe

                int mId = kvp.Key.MerchId;
                int sId = kvp.Key.SiteId;

                var merch = merchById.TryGetValue(mId, out var cached)
                    ? cached
                    : await context.Merchandises.AsNoTracking().FirstOrDefaultAsync(m => m.Id == mId);

                if (merch != null && merch.AllowNegativStock)
                {
                    continue;
                }

                var currentStockRow = await context.Stocks
                    .AsNoTracking()
                    .FirstOrDefaultAsync(s => s.MerchandiseId == mId && s.SalesSiteId == sId);

                double currentQty = currentStockRow?.Quantity ?? 0.0;
                double resultingQty = currentQty + kvp.Value;

                if (resultingQty < -0.0001)
                {
                    return StockDeltaEvaluationResult.Fail(
                        409,
                        "INSUFFICIENT_STOCK_FOR_UPDATE",
                        $"Modification impossible : la réduction de quantité entraînerait un stock négatif ({Math.Round(resultingQty, 3)}) pour la marchandise #{mId} (stock négatif non autorisé).");
                }
            }

            return StockDeltaEvaluationResult.RequiresMutation();
        }

        /// <summary>
        /// Phase 5: Recomputes Article.LastPurchasePriceTTC chronologically across all valid
        /// non-deleted purchase documents (supplierReceipt and unlinked supplierInvoice) for all
        /// affected articles, including articles from removed lines.
        /// </summary>
        public static async Task RecomputeArticleLastPurchasePricesAsync(
            IEnumerable<int> affectedArticleIds,
            WoodAppContext context)
        {
            var articleIds = affectedArticleIds.Where(id => id > 0).Distinct().ToList();
            if (articleIds.Count == 0) return;

            // Load candidate purchase lines for these articles
            var candidateLines = await context.DocumentMerchandises
                .AsNoTracking()
                .Include(dm => dm.Document)
                .Include(dm => dm.Merchandise)
                .Where(dm => dm.Type == LineType.Merchandise
                          && dm.Quantity > 0
                          && dm.Merchandise != null
                          && articleIds.Contains(dm.Merchandise.ArticleId)
                          && dm.Document != null
                          && !dm.Document.IsDeleted
                          && dm.Document.DocStatus != DocStatus.Deleted
                          && dm.Document.DocStatus != DocStatus.Abandoned
                          && dm.Document.DocStatus != DocStatus.Rejected
                          && (dm.Document.Type == DocumentTypes.supplierReceipt || dm.Document.Type == DocumentTypes.supplierInvoice))
                .ToListAsync();

            // Exclude supplierInvoice lines that are linked to any non-deleted supplierReceipt (in either direction)
            var invoiceDocIds = candidateLines
                .Where(l => l.Document?.Type == DocumentTypes.supplierInvoice)
                .Select(l => l.DocumentId)
                .Distinct()
                .ToList();

            var receiptLinkedInvoiceIds = new HashSet<int>();
            if (invoiceDocIds.Count > 0)
            {
                var rels = await context.DocumentDocumentRelationships
                    .AsNoTracking()
                    .Where(r => invoiceDocIds.Contains(r.ParentDocumentId) || invoiceDocIds.Contains(r.ChildDocumentId))
                    .Select(r => new
                    {
                        r.ParentDocumentId,
                        ParentType = r.ParentDocument != null ? r.ParentDocument.Type : null,
                        ParentIsDeleted = r.ParentDocument != null && (r.ParentDocument.IsDeleted || r.ParentDocument.DocStatus == DocStatus.Deleted),
                        r.ChildDocumentId,
                        ChildType = r.ChildDocument != null ? r.ChildDocument.Type : null,
                        ChildIsDeleted = r.ChildDocument != null && (r.ChildDocument.IsDeleted || r.ChildDocument.DocStatus == DocStatus.Deleted)
                    })
                    .ToListAsync();

                foreach (var r in rels)
                {
                    if (invoiceDocIds.Contains(r.ParentDocumentId) && r.ChildType == DocumentTypes.supplierReceipt && !r.ChildIsDeleted)
                    {
                        receiptLinkedInvoiceIds.Add(r.ParentDocumentId);
                    }
                    if (invoiceDocIds.Contains(r.ChildDocumentId) && r.ParentType == DocumentTypes.supplierReceipt && !r.ParentIsDeleted)
                    {
                        receiptLinkedInvoiceIds.Add(r.ChildDocumentId);
                    }
                }
            }

            var validLinesByArticle = candidateLines
                .Where(l => l.Document?.Type != DocumentTypes.supplierInvoice || !receiptLinkedInvoiceIds.Contains(l.DocumentId))
                .GroupBy(l => l.Merchandise!.ArticleId)
                .ToDictionary(g => g.Key, g => g.ToList());

            var articles = await context.Articles
                .Where(a => articleIds.Contains(a.Id))
                .ToListAsync();

            foreach (var article in articles)
            {
                if (validLinesByArticle.TryGetValue(article.Id, out var lines) && lines.Count > 0)
                {
                    var latest = lines
                        .OrderByDescending(l => l.Document?.CreationDate ?? DateTime.MinValue)
                        .ThenByDescending(l => l.DocumentId)
                        .ThenByDescending(l => l.Id)
                        .First();

                    article.LastPurchasePriceTTC = Math.Round(latest.CostTTC / latest.Quantity, 3, MidpointRounding.AwayFromZero);
                }
                else
                {
                    article.LastPurchasePriceTTC = 0;
                }

                context.Entry(article).State = EntityState.Modified;
            }
        }

        private static string BuildDimensionsSignature(IEnumerable<ListOfLength>? lengths)
        {
            if (lengths == null) return string.Empty;
            var parts = lengths
                .Where(l => l.NumberOfPieces > 0)
                .Select(l => $"{l.AppVarLengthId ?? 0}:{l.NumberOfPieces}:{Math.Round(l.Quantity, 4)}:{Math.Round(l.CustomLengthCm ?? 0, 2)}:{Math.Round(l.TotalWidthCm ?? 0, 2)}")
                .OrderBy(s => s, StringComparer.Ordinal);
            return string.Join("|", parts);
        }

        private static string BuildDimensionsSignature(IEnumerable<ListOflengthDto>? lengths)
        {
            if (lengths == null) return string.Empty;
            var parts = lengths
                .Where(l => l.nbpieces > 0)
                .Select(l => $"{l.length?.id ?? 0}:{l.nbpieces}:{Math.Round(l.quantity, 4)}:{Math.Round(l.customLength ?? 0, 2)}:{Math.Round(l.totalWidth ?? 0, 2)}")
                .OrderBy(s => s, StringComparer.Ordinal);
            return string.Join("|", parts);
        }
    }
}
