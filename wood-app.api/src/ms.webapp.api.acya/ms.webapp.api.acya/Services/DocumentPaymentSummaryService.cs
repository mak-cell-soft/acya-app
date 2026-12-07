using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.infrastructure;

namespace ms.webapp.api.acya.api.Services
{
    public class DocumentPaymentSummaryService : IDocumentPaymentSummaryService
    {
        private const string BouncedStatus = "BOUNCED";
        private const decimal UnpaidTolerance = 0.001m;
        private const decimal PaidTolerance = 0.005m;

        private readonly WoodAppContext _context;

        public DocumentPaymentSummaryService(WoodAppContext context)
        {
            _context = context;
        }

        public async Task EnrichDtosAsync(IList<DocumentDto> dtos, CancellationToken cancellationToken = default)
        {
            if (dtos == null || dtos.Count == 0)
            {
                return;
            }

            var docIds = dtos
                .Where(d => d.id.HasValue && d.id.Value > 0)
                .Select(d => d.id!.Value)
                .Distinct()
                .ToList();

            if (docIds.Count == 0)
            {
                return;
            }

            // Batch Query 1: All non-deleted direct payments for the requested documents (with instrument bounce status)
            var directPaymentRows = await _context.Payments
                .AsNoTracking()
                .Where(p => p.DocumentId.HasValue && docIds.Contains(p.DocumentId.Value) && !p.IsDeleted)
                .Select(p => new PaymentAggregateRow
                {
                    DocumentId = p.DocumentId!.Value,
                    Amount = p.Amount ?? 0m,
                    BankSettlementStatus = p.PaymentInstrument != null ? p.PaymentInstrument.BankSettlementStatus : null
                })
                .ToListAsync(cancellationToken);

            var paymentStatsByDocId = BuildPaymentStats(directPaymentRows);

            // Batch Query 2: For Delivery Notes (BL), resolve active linked Customer Invoices in BOTH relationship directions
            // - Single conversion: Parent = BL, Child = Invoice
            // - Batch/grouped invoice: Parent = Invoice, Child = BL
            var blIds = dtos
                .Where(d => d.id.HasValue && d.id.Value > 0 && d.type == DocumentTypes.customerDeliveryNote)
                .Select(d => d.id!.Value)
                .Distinct()
                .ToList();

            var linkedInvoiceByBlId = new Dictionary<int, LinkedInvoiceProjection>();
            var invoiceBlCounts = new Dictionary<int, int>();

            if (blIds.Count > 0)
            {
                var blRelationships = await _context.DocumentDocumentRelationships
                    .AsNoTracking()
                    .Where(r => blIds.Contains(r.ParentDocumentId) || blIds.Contains(r.ChildDocumentId))
                    .Select(r => new RelationshipProjection
                    {
                        ParentId = r.ParentDocumentId,
                        ParentDocNumber = r.ParentDocument != null ? r.ParentDocument.DocNumber : null,
                        ParentType = r.ParentDocument != null ? r.ParentDocument.Type : null,
                        ParentIsDeleted = r.ParentDocument != null && r.ParentDocument.IsDeleted,
                        ParentCounterPartId = r.ParentDocument != null ? r.ParentDocument.CounterPartId : null,
                        ParentCounterPartName = r.ParentDocument != null && r.ParentDocument.CounterPart != null ? r.ParentDocument.CounterPart.Name : null,
                        ParentCounterPartFullname = r.ParentDocument != null && r.ParentDocument.CounterPart != null ? r.ParentDocument.CounterPart.Fullname : null,
                        ParentCounterPartFirstName = r.ParentDocument != null && r.ParentDocument.CounterPart != null ? r.ParentDocument.CounterPart.FirstName : null,
                        ParentCounterPartLastName = r.ParentDocument != null && r.ParentDocument.CounterPart != null ? r.ParentDocument.CounterPart.LastName : null,
                        ParentTotalTtc = r.ParentDocument != null ? r.ParentDocument.TotalCostNetTTCDoc : 0,
                        ParentWithHoldingTax = r.ParentDocument != null && r.ParentDocument.WithHoldingTax,
                        ParentHoldingTaxValue = r.ParentDocument != null && r.ParentDocument.HoldingTaxes != null ? r.ParentDocument.HoldingTaxes.TaxValue : 0,
                        ParentTotalCreditNotes = r.ParentDocument != null ? r.ParentDocument.TotalCreditNotes : 0,

                        ChildId = r.ChildDocumentId,
                        ChildDocNumber = r.ChildDocument != null ? r.ChildDocument.DocNumber : null,
                        ChildType = r.ChildDocument != null ? r.ChildDocument.Type : null,
                        ChildIsDeleted = r.ChildDocument != null && r.ChildDocument.IsDeleted,
                        ChildCounterPartId = r.ChildDocument != null ? r.ChildDocument.CounterPartId : null,
                        ChildCounterPartName = r.ChildDocument != null && r.ChildDocument.CounterPart != null ? r.ChildDocument.CounterPart.Name : null,
                        ChildCounterPartFullname = r.ChildDocument != null && r.ChildDocument.CounterPart != null ? r.ChildDocument.CounterPart.Fullname : null,
                        ChildCounterPartFirstName = r.ChildDocument != null && r.ChildDocument.CounterPart != null ? r.ChildDocument.CounterPart.FirstName : null,
                        ChildCounterPartLastName = r.ChildDocument != null && r.ChildDocument.CounterPart != null ? r.ChildDocument.CounterPart.LastName : null,
                        ChildTotalTtc = r.ChildDocument != null ? r.ChildDocument.TotalCostNetTTCDoc : 0,
                        ChildWithHoldingTax = r.ChildDocument != null && r.ChildDocument.WithHoldingTax,
                        ChildHoldingTaxValue = r.ChildDocument != null && r.ChildDocument.HoldingTaxes != null ? r.ChildDocument.HoldingTaxes.TaxValue : 0,
                        ChildTotalCreditNotes = r.ChildDocument != null ? r.ChildDocument.TotalCreditNotes : 0
                    })
                    .ToListAsync(cancellationToken);

                var blIdSet = new HashSet<int>(blIds);

                foreach (var rel in blRelationships)
                {
                    // Single conversion: Parent = BL, Child = active customerInvoice
                    if (blIdSet.Contains(rel.ParentId)
                        && rel.ChildType == DocumentTypes.customerInvoice
                        && !rel.ChildIsDeleted
                        && !linkedInvoiceByBlId.ContainsKey(rel.ParentId))
                    {
                        linkedInvoiceByBlId[rel.ParentId] = new LinkedInvoiceProjection
                        {
                            Id = rel.ChildId,
                            DocNumber = rel.ChildDocNumber ?? string.Empty,
                            CounterPartId = rel.ChildCounterPartId,
                            CounterPartName = ResolveCounterPartDisplayName(
                                rel.ChildCounterPartName,
                                rel.ChildCounterPartFullname,
                                rel.ChildCounterPartFirstName,
                                rel.ChildCounterPartLastName),
                            TotalTtc = rel.ChildTotalTtc,
                            WithHoldingTax = rel.ChildWithHoldingTax,
                            HoldingTaxValue = rel.ChildHoldingTaxValue,
                            TotalCreditNotes = rel.ChildTotalCreditNotes
                        };
                    }

                    // Batch invoice: Parent = active customerInvoice, Child = BL
                    if (blIdSet.Contains(rel.ChildId)
                        && rel.ParentType == DocumentTypes.customerInvoice
                        && !rel.ParentIsDeleted
                        && !linkedInvoiceByBlId.ContainsKey(rel.ChildId))
                    {
                        linkedInvoiceByBlId[rel.ChildId] = new LinkedInvoiceProjection
                        {
                            Id = rel.ParentId,
                            DocNumber = rel.ParentDocNumber ?? string.Empty,
                            CounterPartId = rel.ParentCounterPartId,
                            CounterPartName = ResolveCounterPartDisplayName(
                                rel.ParentCounterPartName,
                                rel.ParentCounterPartFullname,
                                rel.ParentCounterPartFirstName,
                                rel.ParentCounterPartLastName),
                            TotalTtc = rel.ParentTotalTtc,
                            WithHoldingTax = rel.ParentWithHoldingTax,
                            HoldingTaxValue = rel.ParentHoldingTaxValue,
                            TotalCreditNotes = rel.ParentTotalCreditNotes
                        };
                    }
                }

                var linkedInvoiceIds = linkedInvoiceByBlId.Values
                    .Select(inv => inv.Id)
                    .Distinct()
                    .ToList();

                if (linkedInvoiceIds.Count > 0)
                {
                    // Batch Query 3a: Valid & bounced payments on linked invoices not already fetched
                    var missingInvoiceIds = linkedInvoiceIds
                        .Where(id => !docIds.Contains(id))
                        .ToList();

                    if (missingInvoiceIds.Count > 0)
                    {
                        var invoicePaymentRows = await _context.Payments
                            .AsNoTracking()
                            .Where(p => p.DocumentId.HasValue && missingInvoiceIds.Contains(p.DocumentId.Value) && !p.IsDeleted)
                            .Select(p => new PaymentAggregateRow
                            {
                                DocumentId = p.DocumentId!.Value,
                                Amount = p.Amount ?? 0m,
                                BankSettlementStatus = p.PaymentInstrument != null ? p.PaymentInstrument.BankSettlementStatus : null
                            })
                            .ToListAsync(cancellationToken);

                        foreach (var kvp in BuildPaymentStats(invoicePaymentRows))
                        {
                            paymentStatsByDocId[kvp.Key] = kvp.Value;
                        }
                    }

                    // Batch Query 3b: Count active linked BLs per invoice (both directions) to identify grouped invoices
                    var invoiceBlLinks = await _context.DocumentDocumentRelationships
                        .AsNoTracking()
                        .Where(r => linkedInvoiceIds.Contains(r.ParentDocumentId) || linkedInvoiceIds.Contains(r.ChildDocumentId))
                        .Select(r => new
                        {
                            r.ParentDocumentId,
                            ParentType = r.ParentDocument != null ? r.ParentDocument.Type : null,
                            ParentIsDeleted = r.ParentDocument != null && r.ParentDocument.IsDeleted,
                            r.ChildDocumentId,
                            ChildType = r.ChildDocument != null ? r.ChildDocument.Type : null,
                            ChildIsDeleted = r.ChildDocument != null && r.ChildDocument.IsDeleted
                        })
                        .ToListAsync(cancellationToken);

                    var linkedInvoiceIdSet = new HashSet<int>(linkedInvoiceIds);
                    var blSetByInvoiceId = new Dictionary<int, HashSet<int>>();

                    foreach (var link in invoiceBlLinks)
                    {
                        if (linkedInvoiceIdSet.Contains(link.ParentDocumentId)
                            && link.ChildType == DocumentTypes.customerDeliveryNote
                            && !link.ChildIsDeleted)
                        {
                            if (!blSetByInvoiceId.TryGetValue(link.ParentDocumentId, out var set))
                            {
                                set = new HashSet<int>();
                                blSetByInvoiceId[link.ParentDocumentId] = set;
                            }
                            set.Add(link.ChildDocumentId);
                        }

                        if (linkedInvoiceIdSet.Contains(link.ChildDocumentId)
                            && link.ParentType == DocumentTypes.customerDeliveryNote
                            && !link.ParentIsDeleted)
                        {
                            if (!blSetByInvoiceId.TryGetValue(link.ChildDocumentId, out var set))
                            {
                                set = new HashSet<int>();
                                blSetByInvoiceId[link.ChildDocumentId] = set;
                            }
                            set.Add(link.ParentDocumentId);
                        }
                    }

                    foreach (var invId in linkedInvoiceIds)
                    {
                        invoiceBlCounts[invId] = blSetByInvoiceId.TryGetValue(invId, out var set) ? set.Count : 1;
                    }
                }
            }

            // Enrich each DTO authoritatively
            foreach (var dto in dtos)
            {
                if (!dto.id.HasValue || dto.id.Value <= 0)
                {
                    continue;
                }

                int docId = dto.id.Value;
                paymentStatsByDocId.TryGetValue(docId, out var directStats);

                decimal directPaid = Round3(directStats.ValidPaid);
                decimal directBounced = Round3(directStats.BouncedAmount);
                decimal docCreditNotes = Round3((decimal)dto.total_credit_notes);
                decimal docNetPayable = ComputeNetPayable(
                    dto.total_net_ttc,
                    dto.withholdingtax,
                    dto.holdingtax?.taxvalue,
                    dto.total_credit_notes);

                if (dto.type == DocumentTypes.customerDeliveryNote
                    && linkedInvoiceByBlId.TryGetValue(docId, out var linkedInv))
                {
                    paymentStatsByDocId.TryGetValue(linkedInv.Id, out var invStats);

                    decimal invPaid = Round3(invStats.ValidPaid);
                    decimal invBounced = Round3(invStats.BouncedAmount);
                    decimal invCreditNotes = Round3((decimal)linkedInv.TotalCreditNotes);
                    decimal invNetPayable = ComputeNetPayable(
                        linkedInv.TotalTtc,
                        linkedInv.WithHoldingTax,
                        linkedInv.HoldingTaxValue,
                        linkedInv.TotalCreditNotes);
                    decimal invRemaining = Math.Max(0m, Round3(invNetPayable - invPaid));
                    string invStatus = ComputePaymentStatus(invPaid, invNetPayable, invCreditNotes);

                    int linkedBlCount = invoiceBlCounts.TryGetValue(linkedInv.Id, out var cnt) ? Math.Max(1, cnt) : 1;
                    bool isGrouped = linkedBlCount > 1;

                    var linkedDto = new LinkedInvoicePaymentDto
                    {
                        id = linkedInv.Id,
                        docnumber = linkedInv.DocNumber,
                        counterpart_id = linkedInv.CounterPartId,
                        counterpart_name = linkedInv.CounterPartName,
                        is_grouped = isGrouped,
                        linked_bl_count = linkedBlCount,
                        net_payable = (double)invNetPayable,
                        total_paid = (double)invPaid,
                        total_credit_notes = (double)invCreditNotes,
                        remaining_balance = (double)invRemaining,
                        payment_status = invStatus
                    };

                    // Authoritative settlement comes from the linked invoice (never double-counting direct + synthetic batch payments)
                    dto.payment_summary = new DocumentPaymentSummaryDto
                    {
                        payment_status = invStatus,
                        payment_source = isGrouped ? PaymentSourceCodes.GroupedInvoice : PaymentSourceCodes.Invoice,
                        effective_paid = (double)invPaid,
                        effective_remaining = (double)invRemaining,
                        direct_paid = (double)directPaid,
                        bounced_amount = (double)Round3(invBounced + directBounced),
                        payment_count = invStats.ValidCount,
                        linked_invoice = linkedDto
                    };

                    dto.isinvoiced = true;
                    dto.billingstatus = ToBillingStatus(invStatus);
                    dto.isPaid = invStatus == PaymentStatusCodes.Paid;

                    if (!isGrouped)
                    {
                        dto.total_paid = (double)invPaid;
                        dto.remaining_balance = (double)invRemaining;
                    }
                    else
                    {
                        // For grouped invoices, avoid stamping full multi-BL invoice paid/remaining onto each individual BL's
                        // flat numeric fields; callers should read payment_summary.linked_invoice for grouped invoice totals.
                        dto.total_paid = (double)directPaid;
                        dto.remaining_balance = (double)Math.Max(0m, Round3(docNetPayable - directPaid));
                    }
                }
                else
                {
                    decimal remaining = Math.Max(0m, Round3(docNetPayable - directPaid));
                    string status = ComputePaymentStatus(directPaid, docNetPayable, docCreditNotes);

                    dto.payment_summary = new DocumentPaymentSummaryDto
                    {
                        payment_status = status,
                        payment_source = PaymentSourceCodes.Direct,
                        effective_paid = (double)directPaid,
                        effective_remaining = (double)remaining,
                        direct_paid = (double)directPaid,
                        bounced_amount = (double)directBounced,
                        payment_count = directStats.ValidCount,
                        linked_invoice = null
                    };

                    dto.total_paid = (double)directPaid;
                    dto.remaining_balance = (double)remaining;

                    // Preserve supplierReceipt BillingStatus semantics used by Purchases receipt invoicing badges;
                    // synchronize payment-bearing document types cleanly.
                    if (dto.type == DocumentTypes.customerDeliveryNote
                        || dto.type == DocumentTypes.customerInvoice
                        || dto.type == DocumentTypes.supplierInvoice)
                    {
                        dto.billingstatus = ToBillingStatus(status);
                        dto.isPaid = status == PaymentStatusCodes.Paid;
                    }
                }
            }
        }

        public static decimal ComputeNetPayable(double totalTtc, bool withHoldingTax, double? holdingTaxValue, double totalCreditNotes)
        {
            decimal ttc = Round3((decimal)totalTtc);
            decimal rs = (withHoldingTax && holdingTaxValue.HasValue) ? Round3((decimal)holdingTaxValue.Value) : 0m;
            decimal creditNotes = Round3((decimal)totalCreditNotes);
            return Round3(ttc - rs - creditNotes);
        }

        public static string ComputePaymentStatus(decimal validPaid, decimal netPayable, decimal creditNotes = 0m)
        {
            if (netPayable <= PaidTolerance && (validPaid > UnpaidTolerance || creditNotes > UnpaidTolerance))
            {
                return PaymentStatusCodes.Paid;
            }

            if (validPaid <= UnpaidTolerance)
            {
                return PaymentStatusCodes.Unpaid;
            }

            if (validPaid >= netPayable - PaidTolerance)
            {
                return PaymentStatusCodes.Paid;
            }

            return PaymentStatusCodes.PartiallyPaid;
        }

        public static BillingStatus ToBillingStatus(string paymentStatus)
        {
            return paymentStatus switch
            {
                PaymentStatusCodes.Paid => BillingStatus.Billed,
                PaymentStatusCodes.PartiallyPaid => BillingStatus.PartiallyBilled,
                _ => BillingStatus.NotBilled
            };
        }

        private static decimal Round3(decimal value)
        {
            return Math.Round(value, 3, MidpointRounding.AwayFromZero);
        }

        private static Dictionary<int, PaymentStats> BuildPaymentStats(IEnumerable<PaymentAggregateRow> rows)
        {
            var result = new Dictionary<int, PaymentStats>();

            foreach (var row in rows)
            {
                result.TryGetValue(row.DocumentId, out var stats);
                bool isBounced = string.Equals(row.BankSettlementStatus, BouncedStatus, StringComparison.OrdinalIgnoreCase);

                if (isBounced)
                {
                    stats.BouncedAmount += row.Amount;
                }
                else
                {
                    stats.ValidPaid += row.Amount;
                    stats.ValidCount += 1;
                }

                result[row.DocumentId] = stats;
            }

            return result;
        }

        private struct PaymentStats
        {
            public decimal ValidPaid;
            public decimal BouncedAmount;
            public int ValidCount;
        }

        private sealed class PaymentAggregateRow
        {
            public int DocumentId { get; set; }
            public decimal Amount { get; set; }
            public string? BankSettlementStatus { get; set; }
        }

        private static string? ResolveCounterPartDisplayName(string? name, string? fullname, string? firstName, string? lastName)
        {
            if (!string.IsNullOrWhiteSpace(name))
            {
                return name.Trim();
            }

            if (!string.IsNullOrWhiteSpace(fullname))
            {
                return fullname.Trim();
            }

            var combined = $"{firstName} {lastName}".Trim();
            return string.IsNullOrWhiteSpace(combined) ? null : combined;
        }

        private sealed class RelationshipProjection
        {
            public int ParentId { get; set; }
            public string? ParentDocNumber { get; set; }
            public DocumentTypes? ParentType { get; set; }
            public bool ParentIsDeleted { get; set; }
            public int? ParentCounterPartId { get; set; }
            public string? ParentCounterPartName { get; set; }
            public string? ParentCounterPartFullname { get; set; }
            public string? ParentCounterPartFirstName { get; set; }
            public string? ParentCounterPartLastName { get; set; }
            public double ParentTotalTtc { get; set; }
            public bool ParentWithHoldingTax { get; set; }
            public double ParentHoldingTaxValue { get; set; }
            public double ParentTotalCreditNotes { get; set; }

            public int ChildId { get; set; }
            public string? ChildDocNumber { get; set; }
            public DocumentTypes? ChildType { get; set; }
            public bool ChildIsDeleted { get; set; }
            public int? ChildCounterPartId { get; set; }
            public string? ChildCounterPartName { get; set; }
            public string? ChildCounterPartFullname { get; set; }
            public string? ChildCounterPartFirstName { get; set; }
            public string? ChildCounterPartLastName { get; set; }
            public double ChildTotalTtc { get; set; }
            public bool ChildWithHoldingTax { get; set; }
            public double ChildHoldingTaxValue { get; set; }
            public double ChildTotalCreditNotes { get; set; }
        }

        private sealed class LinkedInvoiceProjection
        {
            public int Id { get; set; }
            public string DocNumber { get; set; } = string.Empty;
            public int? CounterPartId { get; set; }
            public string? CounterPartName { get; set; }
            public double TotalTtc { get; set; }
            public bool WithHoldingTax { get; set; }
            public double HoldingTaxValue { get; set; }
            public double TotalCreditNotes { get; set; }
        }
    }
}
