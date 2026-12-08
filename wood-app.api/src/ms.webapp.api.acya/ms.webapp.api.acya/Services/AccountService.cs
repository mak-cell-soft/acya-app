using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.core.Entities.DTOs;
using System;
using System.Linq;
using System.Threading.Tasks;

namespace ms.webapp.api.acya.api.Services
{
    public class AccountService : IAccountService
    {
        private readonly WoodAppContext _context;

        public AccountService(WoodAppContext context)
        {
            _context = context;
        }

        public async Task AddLedgerEntryAsync(int counterpartId, string type, decimal amount, int? relatedId, string? description = null, bool? isSupplierSide = null, DateTime? transactionDate = null)
        {
            var counterpart = await _context.CounterParts.FindAsync(counterpartId);
            if (counterpart == null) throw new ArgumentException("Counterpart not found");

            // Prevent duplicates for the same document/payment/RS
            if (relatedId.HasValue)
            {
                await DeleteLedgerEntryAsync(relatedId.Value, type);
            }

            var entry = new AccountLedger
            {
                CounterPartId = counterpartId,
                Type = type,
                RelatedId = relatedId,
                Description = description,
                TransactionDate = transactionDate ?? DateTime.UtcNow
            };

            // Determine if we should treat this as a Customer or Supplier transaction
            bool isCustomerTarget = false;
            bool isSupplierTarget = false;

            if (isSupplierSide.HasValue)
            {
                isSupplierTarget = isSupplierSide.Value;
                isCustomerTarget = !isSupplierSide.Value;
            }
            else if (counterpart.Type == CounterPartType.Customer)
            {
                isCustomerTarget = true;
            }
            else if (counterpart.Type == CounterPartType.Supplier)
            {
                isSupplierTarget = true;
            }
            else if (counterpart.Type == CounterPartType.Both)
            {
                // For "Both", use transaction type hints
                if (type.StartsWith("supplier", StringComparison.OrdinalIgnoreCase) || type == "Receipt")
                    isSupplierTarget = true;
                else if (type.StartsWith("customer", StringComparison.OrdinalIgnoreCase) || type == "Invoice")
                    isCustomerTarget = true;
                else
                    // Default to Customer if ambiguous
                    isCustomerTarget = true;
            }
            else
            {
                isCustomerTarget = true;
            }

            decimal roundedAmount = Math.Round(amount, 3, MidpointRounding.AwayFromZero);
            if (isCustomerTarget)
            {
                // Invoices/Delivery Notes/Debit adjustments increase debt (Debit)
                // Payments/Returns/RS decrease debt (Credit)
                if (type == "Invoice" || type == "customerInvoice" || type == "customerDeliveryNote" || (type == "Adjustment" && amount > 0))
                {
                    entry.Debit = Math.Abs(roundedAmount);
                    entry.Credit = 0;
                }
                else
                {
                    // Includes Type == "RS", "Payment", "customerInvoiceReturn", etc.
                    entry.Credit = Math.Abs(roundedAmount);
                    entry.Debit = 0;
                }
            }
            else if (isSupplierTarget)
            {
                // Supplier Invoices/Receipts increase what we owe (Credit)
                // Payments to supplier / RS decrease what we owe (Debit)
                if (type == "Invoice" || type == "supplierInvoice" || type == "supplierReceipt" || (type == "Adjustment" && amount < 0))
                {
                    entry.Credit = Math.Abs(roundedAmount);
                    entry.Debit = 0;
                }
                else
                {
                    // Includes Type == "RS", "Payment", "supplierInvoiceReturn", etc.
                    entry.Debit = Math.Abs(roundedAmount);
                    entry.Credit = 0;
                }
            }

            _context.AccountLedgers.Add(entry);
            await _context.SaveChangesAsync();
        }

        public async Task DeleteLedgerEntryAsync(int relatedId, string type)
        {
            var entries = await _context.AccountLedgers
                .Where(l => l.RelatedId == relatedId && l.Type == type)
                .ToListAsync();

            if (entries.Any())
            {
                _context.AccountLedgers.RemoveRange(entries);
                await _context.SaveChangesAsync();
            }
        }

        public async Task UpdateLedgerEntryAsync(int oldRelatedId, string oldType, int newRelatedId, string newType, string newDescription)
        {
            var entries = await _context.AccountLedgers
                .Where(l => l.RelatedId == oldRelatedId && l.Type == oldType)
                .ToListAsync();

            if (!entries.Any()) return;

            foreach (var entry in entries)
            {
                entry.RelatedId = newRelatedId;
                entry.Type = newType;
                entry.Description = newDescription;
                entry.UpdatedAt = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();
        }

        public async Task<decimal> GetCurrentBalanceAsync(int counterpartId)
        {
            var counterpart = await _context.CounterParts.FindAsync(counterpartId);
            if (counterpart == null) throw new ArgumentException("Counterpart not found");

            var ledgerEntries = await _context.AccountLedgers
                .Where(l => l.CounterPartId == counterpartId)
                .ToListAsync();

            decimal openingBalance = Math.Round(counterpart.OpeningBalance ?? 0, 3, MidpointRounding.AwayFromZero);
            decimal totalDebit = Math.Round(ledgerEntries.Sum(l => l.Debit), 3, MidpointRounding.AwayFromZero);
            decimal totalCredit = Math.Round(ledgerEntries.Sum(l => l.Credit), 3, MidpointRounding.AwayFromZero);

            if (counterpart.Type == CounterPartType.Customer)
            {
                return Math.Round(openingBalance + totalDebit - totalCredit, 3, MidpointRounding.AwayFromZero);
            }
            else // Supplier or Both (treat Both as Supplier balance for consistency)
            {
                return Math.Round(openingBalance + totalCredit - totalDebit, 3, MidpointRounding.AwayFromZero);
            }
        }

        public async Task<AccountStatementDto> GetStatementAsync(int counterpartId, DateTime startDate, DateTime endDate)
        {
            // Ensure end date covers the full day
            if (endDate.TimeOfDay == TimeSpan.Zero)
            {
                endDate = endDate.Date.AddDays(1).AddTicks(-1);
            }

            var counterpart = await _context.CounterParts.FindAsync(counterpartId);
            if (counterpart == null) throw new ArgumentException("Counterpart not found");

            var allEntries = await _context.AccountLedgers
                .Where(l => l.CounterPartId == counterpartId)
                .OrderBy(l => l.TransactionDate)
                .ToListAsync();

            var openingBalance = counterpart.OpeningBalance ?? 0;
            
            // Calculate balance before the requested period
            var entriesBefore = allEntries.Where(l => l.TransactionDate < startDate).ToList();
            decimal balanceBefore;
            if (counterpart.Type == CounterPartType.Customer)
                balanceBefore = openingBalance + entriesBefore.Sum(l => l.Debit) - entriesBefore.Sum(l => l.Credit);
            else
                balanceBefore = openingBalance + entriesBefore.Sum(l => l.Credit) - entriesBefore.Sum(l => l.Debit);

            var periodEntries = allEntries.Where(l => l.TransactionDate >= startDate && l.TransactionDate <= endDate).ToList();
            
            // Fetch related documents to check paid status and link delivery notes
            var docTypes = new[] { "CustomerInvoice", "customerInvoice", "customerDeliveryNote", "Invoice", "supplierInvoice", "supplierReceipt" };
            var docIds = periodEntries
                .Where(e => e.RelatedId.HasValue && docTypes.Contains(e.Type))
                .Select(e => e.RelatedId!.Value)
                .Distinct()
                .ToList();

            var relatedDocs = await _context.Documents
                .Include(d => d.ChildDocuments)
                    .ThenInclude(cd => cd.ChildDocument)
                .Where(d => docIds.Contains(d.Id))
                .ToDictionaryAsync(d => d.Id);

            var result = new AccountStatementDto
            {
                CounterPartId = counterpartId,
                CounterPartName = counterpart.Fullname,
                OpeningBalance = openingBalance,
                BalanceBeforePeriod = balanceBefore,
                Transactions = new List<LedgerEntryDto>()
            };

            decimal currentRunningBalance = balanceBefore;
            foreach (var entry in periodEntries)
            {
                if (counterpart.Type == CounterPartType.Customer)
                    currentRunningBalance += (entry.Debit - entry.Credit);
                else // Supplier or Both
                    currentRunningBalance += (entry.Credit - entry.Debit);

                var transactionDto = new LedgerEntryDto
                {
                    Id = entry.Id,
                    TransactionDate = entry.TransactionDate,
                    Type = entry.Type,
                    RelatedId = entry.RelatedId,
                    Debit = entry.Debit,
                    Credit = entry.Credit,
                    Description = entry.Description,
                    RunningBalance = currentRunningBalance
                };

                if (entry.RelatedId.HasValue && relatedDocs.TryGetValue(entry.RelatedId.Value, out var doc))
                {
                    // A document is considered paid if its status is Billed (fully paid)
                    transactionDto.IsPaid = doc.BillingStatus == BillingStatus.Billed;

                    // If it's an invoice, add related delivery note references
                    if (doc.Type == DocumentTypes.customerInvoice && doc.ChildDocuments != null)
                    {
                        transactionDto.RelatedDeliveryNoteRefs = doc.ChildDocuments
                            .Where(cd => cd.ChildDocument != null)
                            .Select(cd => cd.ChildDocument!.DocNumber ?? "")
                            .ToList();
                    }
                }

                result.Transactions.Add(transactionDto);
            }

            result.TotalDebit = Math.Round(periodEntries.Sum(l => l.Debit), 3, MidpointRounding.AwayFromZero);
            result.TotalCredit = Math.Round(periodEntries.Sum(l => l.Credit), 3, MidpointRounding.AwayFromZero);
            result.ClosingBalance = Math.Round(currentRunningBalance, 3, MidpointRounding.AwayFromZero);

            return result;
        }
        public async Task SyncBlLedgerRemainderAsync(Document blDocument)
        {
            if (blDocument == null || blDocument.Type != DocumentTypes.customerDeliveryNote || (blDocument.CounterPartId ?? 0) <= 0)
            {
                return;
            }

            if (blDocument.IsDeleted)
            {
                await DeleteLedgerEntryAsync(blDocument.Id, DocumentTypes.customerDeliveryNote.ToString());
                return;
            }

            // Revision 1.5 §7.2: Compute BL_Uninvoiced_Gross_TTC strictly from active same-customer allocations.
            // NEVER subtract TotalCreditNotes here — credit notes post their own standalone Credit entries.
            var activeAllocs = await _context.InvoiceBlLineAllocations
                .AsNoTracking()
                .Include(a => a.InvoiceDocument)
                .Where(a => a.SourceBlDocumentId == blDocument.Id && !a.IsDeleted)
                .ToListAsync();

            decimal uninvoicedGrossTtc;
            if (activeAllocs.Count > 0)
            {
                decimal sameCustomerInvoicedTtc = activeAllocs
                    .Where(a => a.InvoiceDocument != null
                        && !a.InvoiceDocument.IsDeleted
                        && a.InvoiceDocument.CounterPartId == blDocument.CounterPartId)
                    .Sum(a => a.InvoicedTtc);

                uninvoicedGrossTtc = Math.Max(
                    0m,
                    Math.Round((decimal)blDocument.TotalCostNetTTCDoc - sameCustomerInvoicedTtc, 3, MidpointRounding.AwayFromZero));
            }
            else if (blDocument.IsInvoiced)
            {
                // Pre-Phase C legacy invoiced BL (0 allocation rows): remove ledger entry ONLY if linked
                // to an active same-customer invoice (preserving cross-customer BL debits on original customer).
                bool hasSameCustomerActiveInvoice = await _context.DocumentDocumentRelationships
                    .AsNoTracking()
                    .AnyAsync(r =>
                        (r.ChildDocumentId == blDocument.Id
                            && r.ParentDocument != null
                            && r.ParentDocument.Type == DocumentTypes.customerInvoice
                            && !r.ParentDocument.IsDeleted
                            && r.ParentDocument.CounterPartId == blDocument.CounterPartId)
                        || (r.ParentDocumentId == blDocument.Id
                            && r.ChildDocument != null
                            && r.ChildDocument.Type == DocumentTypes.customerInvoice
                            && !r.ChildDocument.IsDeleted
                            && r.ChildDocument.CounterPartId == blDocument.CounterPartId));

                uninvoicedGrossTtc = hasSameCustomerActiveInvoice
                    ? 0m
                    : Math.Round((decimal)blDocument.TotalCostNetTTCDoc, 3, MidpointRounding.AwayFromZero);
            }
            else
            {
                uninvoicedGrossTtc = Math.Round((decimal)blDocument.TotalCostNetTTCDoc, 3, MidpointRounding.AwayFromZero);
            }

            string blType = DocumentTypes.customerDeliveryNote.ToString();
            if (uninvoicedGrossTtc <= 0.005m)
            {
                await DeleteLedgerEntryAsync(blDocument.Id, blType);
                return;
            }

            decimal exchangeRate = blDocument.ExchangeRate > 0 ? (decimal)blDocument.ExchangeRate : 1.0m;
            decimal ledgerDebit = Math.Round(uninvoicedGrossTtc * exchangeRate, 3, MidpointRounding.AwayFromZero);
            string description = uninvoicedGrossTtc < Math.Round((decimal)blDocument.TotalCostNetTTCDoc, 3, MidpointRounding.AwayFromZero) - 0.005m
                ? $"Solde BL non facturé - document {blDocument.DocNumber}"
                : $"Mouvement - document {blDocument.DocNumber}";

            await AddLedgerEntryAsync(
                blDocument.CounterPartId!.Value,
                blType,
                ledgerDebit,
                blDocument.Id,
                description,
                isSupplierSide: false,
                transactionDate: blDocument.CreationDate);
        }

        public async Task SyncLedgerForInvoiceAsync(Document invoice)
        {
            if (invoice == null || (invoice.CounterPartId ?? 0) <= 0) return;

            bool isSupplier = invoice.Type == DocumentTypes.supplierInvoice || invoice.Type == DocumentTypes.supplierReceipt;

            // 1. Resolve linked source documents in BOTH relationship directions (canonical Parent=Invoice, Child=BL
            //    and legacy Parent=BL, Child=Invoice) plus any active allocation rows.
            var relChildIds = await _context.DocumentDocumentRelationships
                .AsNoTracking()
                .Where(r => r.ParentDocumentId == invoice.Id)
                .Select(r => r.ChildDocumentId)
                .ToListAsync();

            var relParentBlIds = await _context.DocumentDocumentRelationships
                .AsNoTracking()
                .Where(r => r.ChildDocumentId == invoice.Id
                    && r.ParentDocument != null
                    && (r.ParentDocument.Type == DocumentTypes.customerDeliveryNote || r.ParentDocument.Type == DocumentTypes.supplierReceipt))
                .Select(r => r.ParentDocumentId)
                .ToListAsync();

            var allocBlIds = await _context.InvoiceBlLineAllocations
                .AsNoTracking()
                .Where(a => a.InvoiceDocumentId == invoice.Id && !a.IsDeleted)
                .Select(a => a.SourceBlDocumentId)
                .Distinct()
                .ToListAsync();

            var allSourceIds = relChildIds
                .Concat(relParentBlIds)
                .Concat(allocBlIds)
                .Distinct()
                .ToList();

            var children = allSourceIds.Count > 0
                ? await _context.Documents
                    .Where(d => allSourceIds.Contains(d.Id))
                    .ToListAsync()
                : new List<Document>();

            foreach (var child in children)
            {
                // Preserve cross-customer BL ledger debits on their original customers' accounts.
                if (child.CounterPartId != invoice.CounterPartId)
                {
                    continue;
                }

                if (child.Type == DocumentTypes.customerDeliveryNote)
                {
                    // Update BL ledger entry to BL_Uninvoiced_Gross_TTC (delete only if <= 0.005 DT).
                    await SyncBlLedgerRemainderAsync(child);
                }
                else
                {
                    await DeleteLedgerEntryAsync(child.Id, child.Type.ToString()!);
                }
            }

            // 2. Build a description mentioning source documents
            string description = children.Any()
                ? $"Facture - document {invoice.DocNumber} (depuis: {string.Join(", ", children.Select(c => c.DocNumber))})"
                : $"Facture - document {invoice.DocNumber}";

            // 3. Add a SINGLE ledger entry for the invoice itself
            decimal exchangeRate = invoice.ExchangeRate > 0 ? (decimal)invoice.ExchangeRate : 1.0m;
            await AddLedgerEntryAsync(
                invoice.CounterPartId ?? 0,
                invoice.Type.ToString()!,
                Math.Round((decimal)invoice.TotalCostNetTTCDoc * exchangeRate, 3, MidpointRounding.AwayFromZero),
                invoice.Id,
                description,
                isSupplier,
                invoice.CreationDate);
        }
        public async Task ResyncAllLedgerAsync()
        {
            // 1. Clear the ledger
            _context.AccountLedgers.RemoveRange(_context.AccountLedgers);
            await _context.SaveChangesAsync();

            // 2. Preload active allocations & invoice relationships for accurate BL_Uninvoiced_Gross_TTC
            var activeAllocations = await _context.InvoiceBlLineAllocations
                .AsNoTracking()
                .Include(a => a.InvoiceDocument)
                .Where(a => !a.IsDeleted)
                .ToListAsync();

            var allocsByBlId = activeAllocations
                .GroupBy(a => a.SourceBlDocumentId)
                .ToDictionary(g => g.Key, g => g.ToList());

            var docRelationships = await _context.DocumentDocumentRelationships
                .AsNoTracking()
                .Include(r => r.ParentDocument)
                .Include(r => r.ChildDocument)
                .ToListAsync();

            // 3. Re-sync all non-deleted Documents
            var documents = await _context.Documents
                .Where(d => d.IsDeleted == false)
                .Include(d => d.HoldingTaxes)
                .ToListAsync();

            foreach (var doc in documents)
            {
                if (doc.Type == DocumentTypes.customerInvoice || doc.Type == DocumentTypes.customerDeliveryNote || 
                    doc.Type == DocumentTypes.supplierInvoice || doc.Type == DocumentTypes.supplierReceipt ||
                    doc.Type == DocumentTypes.customerInvoiceReturn || doc.Type == DocumentTypes.supplierInvoiceReturn ||
                    doc.Type == DocumentTypes.supplierMerchandiseReturn)
                {
                    if (doc.Type == DocumentTypes.supplierReceipt && doc.IsInvoiced)
                    {
                        continue;
                    }

                    decimal docAmount = Math.Round((decimal)doc.TotalCostNetTTCDoc, 3, MidpointRounding.AwayFromZero);

                    if (doc.Type == DocumentTypes.customerDeliveryNote)
                    {
                        if (allocsByBlId.TryGetValue(doc.Id, out var blAllocs) && blAllocs.Count > 0)
                        {
                            decimal sameCustInvoiced = blAllocs
                                .Where(a => a.InvoiceDocument != null
                                    && !a.InvoiceDocument.IsDeleted
                                    && a.InvoiceDocument.CounterPartId == doc.CounterPartId)
                                .Sum(a => a.InvoicedTtc);

                            docAmount = Math.Max(0m, Math.Round(docAmount - sameCustInvoiced, 3, MidpointRounding.AwayFromZero));
                        }
                        else if (doc.IsInvoiced)
                        {
                            // Legacy pre-Phase C invoiced BL: suppress debit ONLY if linked to a same-customer active invoice.
                            bool hasSameCustomerActiveInvoice = docRelationships.Any(r =>
                                (r.ChildDocumentId == doc.Id
                                    && r.ParentDocument != null
                                    && r.ParentDocument.Type == DocumentTypes.customerInvoice
                                    && !r.ParentDocument.IsDeleted
                                    && r.ParentDocument.CounterPartId == doc.CounterPartId)
                                || (r.ParentDocumentId == doc.Id
                                    && r.ChildDocument != null
                                    && r.ChildDocument.Type == DocumentTypes.customerInvoice
                                    && !r.ChildDocument.IsDeleted
                                    && r.ChildDocument.CounterPartId == doc.CounterPartId));

                            if (hasSameCustomerActiveInvoice)
                            {
                                continue;
                            }
                        }

                        if (docAmount <= 0.005m)
                        {
                            continue;
                        }
                    }

                    bool isSupplier = doc.Type == DocumentTypes.supplierInvoice || doc.Type == DocumentTypes.supplierReceipt || doc.Type == DocumentTypes.supplierInvoiceReturn || doc.Type == DocumentTypes.supplierMerchandiseReturn;
                    decimal exchangeRate = doc.ExchangeRate > 0 ? (decimal)doc.ExchangeRate : 1.0m;

                    await AddLedgerEntryAsync(
                        doc.CounterPartId ?? 0, 
                        doc.Type.ToString()!, 
                        Math.Round(docAmount * exchangeRate, 3, MidpointRounding.AwayFromZero), 
                        doc.Id, 
                        $"Mouvement - document {doc.DocNumber}",
                        isSupplier,
                        doc.CreationDate);

                    // Add Holding Tax entry if exists
                    if (doc.WithHoldingTax && doc.HoldingTaxes != null)
                    {
                        await AddLedgerEntryAsync(
                            doc.CounterPartId ?? 0,
                            "RS",
                            Math.Round((decimal)doc.HoldingTaxes.TaxValue * exchangeRate, 3, MidpointRounding.AwayFromZero),
                            doc.HoldingTaxes.Id,
                            $"Retenue à la source ({doc.HoldingTaxes.TaxPercentage}%) - document {doc.DocNumber}",
                            isSupplier,
                            doc.CreationDate
                        );
                    }
                }
            }

            // 4. Re-sync all Payments (preserving bounced PAYMENT_REJECTED reversals)
            var payments = await _context.Payments
                .Where(p => p.IsDeleted == false)
                .Include(p => p.Document)
                .Include(p => p.PaymentInstrument)
                .ToListAsync();

            foreach (var payment in payments)
            {
                bool isSupplier = false;
                if (payment.Document != null)
                {
                    isSupplier = payment.Document.Type == DocumentTypes.supplierInvoice || 
                                 payment.Document.Type == DocumentTypes.supplierReceipt || 
                                 payment.Document.Type == DocumentTypes.supplierInvoiceReturn;
                }
                else
                {
                    var cp = await _context.CounterParts.FindAsync(payment.CustomerId);
                    isSupplier = cp?.Type == CounterPartType.Supplier;
                }

                decimal amountTnd = Math.Round((decimal)(payment.Amount ?? 0) * payment.ExchangeRate, 3, MidpointRounding.AwayFromZero);

                await AddLedgerEntryAsync(
                    payment.CustomerId,
                    "Payment",
                    amountTnd,
                    payment.Id,
                    $"Paiement ({payment.PaymentMethod}) - document {payment.Document?.DocNumber ?? payment.Reference}",
                    isSupplier,
                    payment.PaymentDate);

                // Preserve bounced instrument accounting (re-create PAYMENT_REJECTED reversal)
                bool isBounced = payment.PaymentInstrument != null
                    && string.Equals(payment.PaymentInstrument.BankSettlementStatus, "BOUNCED", StringComparison.OrdinalIgnoreCase);

                if (isBounced)
                {
                    await AddLedgerEntryAsync(
                        payment.CustomerId,
                        "Adjustment",
                        isSupplier ? -Math.Abs(amountTnd) : Math.Abs(amountTnd),
                        payment.Id,
                        $"Impayé / Rejet ({payment.PaymentMethod}) - {payment.Document?.DocNumber ?? payment.Reference}",
                        isSupplier,
                        payment.PaymentInstrument!.UpdatedAt);
                }
            }

            // Note: Balances should be updated by the caller (e.g. controller) calling BalanceService.RefreshAllBalancesAsync()
        }
    }
}
