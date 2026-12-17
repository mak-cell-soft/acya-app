using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace ms.webapp.api.acya.infrastructure.Repositories
{
    public class CaisseMovementRepository : CoreRepository<CaisseMovement, WoodAppContext>
    {
        public CaisseMovementRepository(WoodAppContext context) : base(context)
        {
        }

        public async Task<CaisseMovement?> GetByIdAsync(int id)
        {
            return await context.CaisseMovements
                .FirstOrDefaultAsync(m => m.Id == id && !m.IsDeleted);
        }

        /// <summary>
        /// Suppression physique (hard delete) — réservée aux mouvements manuels uniquement.
        /// Le contrôleur s'assure que PaymentId == null avant d'appeler cette méthode.
        /// </summary>
        public async Task HardDeleteAsync(int id)
        {
            var movement = await context.CaisseMovements.FindAsync(id);
            if (movement != null)
            {
                context.CaisseMovements.Remove(movement);
                await context.SaveChangesAsync();
            }
        }

        public async Task<IEnumerable<CaisseMovement>> GetBySiteIdAsync(int siteId)
        {
            return await context.CaisseMovements
                .Where(m => m.SalesSiteId == siteId && !m.IsDeleted)
                .OrderByDescending(m => m.MovementDate)
                .ToListAsync();
        }

        public async Task<decimal> GetBalanceBySiteAsync(int siteId)
        {
            var entrees = await context.CaisseMovements
                .Where(m => m.SalesSiteId == siteId && m.Type == "ENTREE" && !m.IsDeleted)
                .SumAsync(m => m.Amount);

            // Exclude REGLEMENT_FOURNISSEUR from POS site balance because supplier cash payments are disbursed from Caisse Principale
            var sorties = await context.CaisseMovements
                .Where(m => m.SalesSiteId == siteId && m.Type == "SORTIE" && m.Reason != "REGLEMENT_FOURNISSEUR" && !m.IsDeleted)
                .SumAsync(m => m.Amount);

            return entrees - sorties;
        }

        public async Task<IEnumerable<CaisseMovement>> GetRecentMovementsAsync(int siteId, int count)
        {
            return await context.CaisseMovements
                .Where(m => m.SalesSiteId == siteId && !m.IsDeleted)
                .OrderByDescending(m => m.MovementDate)
                .ThenByDescending(m => m.Id)
                .Take(count)
                .ToListAsync();
        }

        /// <summary>
        /// Wave 4: SQL-side date-filtered, deterministically ordered, paginated movements for a POS site.
        /// Filters by [dayStart, dayEnd) BEFORE applying Skip/Take so historical dates with >100 subsequent
        /// movements are never truncated.
        /// </summary>
        public async Task<List<CaisseMovement>> GetMovementsBySiteAndDateAsync(
            int siteId,
            DateTime targetDate,
            int count = 100,
            int page = 1,
            CancellationToken ct = default)
        {
            var dayStart = targetDate.Date;
            var dayEnd = dayStart.AddDays(1);
            var safeCount = Math.Clamp(count, 1, 500);
            var safePage = Math.Max(1, page);

            return await context.CaisseMovements
                .AsNoTracking()
                .Where(m => m.SalesSiteId == siteId
                         && !m.IsDeleted
                         && m.MovementDate >= dayStart
                         && m.MovementDate < dayEnd)
                .OrderByDescending(m => m.MovementDate)
                .ThenByDescending(m => m.Id)
                .Skip((safePage - 1) * safeCount)
                .Take(safeCount)
                .ToListAsync(ct);
        }

        /// <summary>
        /// Wave 4: SQL-side filtered, paginated DEPENSE_DIVERS expense history with daily & period active totals.
        /// Reversed expenses remain visible for auditability but are excluded from active totals.
        /// </summary>
        public async Task<CaisseExpenseHistoryResponseDto> GetExpenseHistoryAsync(
            int siteId,
            DateTime fromDate,
            DateTime toDate,
            int page = 1,
            int pageSize = 50,
            CancellationToken ct = default)
        {
            var start = fromDate.Date;
            var endExclusive = toDate.Date.AddDays(1);
            var safePage = Math.Max(1, page);
            var safePageSize = Math.Clamp(pageSize, 1, 200);

            var baseQuery = context.CaisseMovements
                .AsNoTracking()
                .Where(m => m.SalesSiteId == siteId
                         && !m.IsDeleted
                         && m.Type == "SORTIE"
                         && m.Reason == "DEPENSE_DIVERS"
                         && m.MovementDate >= start
                         && m.MovementDate < endExclusive);

            var totalCount = await baseQuery.CountAsync(ct);

            var periodActiveTotal = await baseQuery
                .Where(m => m.Status != "REVERSED")
                .SumAsync(m => (decimal?)m.Amount ?? 0m, ct);

            // Daily aggregates computed in SQL (only date + status + amount projected)
            var dailyRows = await baseQuery
                .Select(m => new { Day = m.MovementDate.Date, m.Status, m.Amount })
                .ToListAsync(ct);

            var dailyTotals = dailyRows
                .GroupBy(x => x.Day)
                .OrderByDescending(g => g.Key)
                .Select(g => new CaisseDailyExpenseTotalDto
                {
                    Date = g.Key.ToString("yyyy-MM-dd"),
                    ActiveTotal = g.Where(x => !string.Equals(x.Status, "REVERSED", StringComparison.OrdinalIgnoreCase)).Sum(x => x.Amount),
                    ActiveCount = g.Count(x => !string.Equals(x.Status, "REVERSED", StringComparison.OrdinalIgnoreCase)),
                    ReversedCount = g.Count(x => string.Equals(x.Status, "REVERSED", StringComparison.OrdinalIgnoreCase))
                })
                .ToList();

            var pageItems = await baseQuery
                .OrderByDescending(m => m.MovementDate)
                .ThenByDescending(m => m.Id)
                .Skip((safePage - 1) * safePageSize)
                .Take(safePageSize)
                .ToListAsync(ct);

            var userNames = await ResolveUserFullNamesAsync(
                pageItems.Where(m => m.CreatedByUserId.HasValue).Select(m => m.CreatedByUserId!.Value),
                ct);

            return new CaisseExpenseHistoryResponseDto
            {
                SalesSiteId = siteId,
                FromDate = start.ToString("yyyy-MM-dd"),
                ToDate = toDate.Date.ToString("yyyy-MM-dd"),
                Page = safePage,
                PageSize = safePageSize,
                TotalCount = totalCount,
                PeriodActiveTotal = periodActiveTotal,
                DailyTotals = dailyTotals,
                Items = pageItems.Select(m => new CaisseExpenseItemDto
                {
                    Id = m.Id,
                    SalesSiteId = m.SalesSiteId ?? siteId,
                    MovementDate = m.MovementDate,
                    Amount = m.Amount,
                    Description = m.Notes ?? string.Empty,
                    Reference = m.Reference,
                    Status = m.Status,
                    CreatedByUserId = m.CreatedByUserId,
                    CreatedByUserName = m.CreatedByUserId.HasValue && userNames.TryGetValue(m.CreatedByUserId.Value, out var fullName)
                        ? fullName
                        : null,
                    ReversedAt = m.ReversedAt,
                    ReversalReason = m.ReversalReason
                }).ToList()
            };
        }

        public async Task<Dictionary<int, string>> ResolveUserFullNamesAsync(
            IEnumerable<int> userIds,
            CancellationToken ct = default)
        {
            var distinctIds = userIds.Distinct().ToList();
            if (distinctIds.Count == 0) return new Dictionary<int, string>();

            try
            {
                var users = await context.AppUsers
                    .AsNoTracking()
                    .Include(u => u.Persons)
                    .Where(u => distinctIds.Contains(u.Id))
                    .Select(u => new
                    {
                        u.Id,
                        FullName = u.Persons != null ? u.Persons.FullName : null
                    })
                    .ToListAsync(ct);

                var map = new Dictionary<int, string>();
                foreach (var u in users)
                {
                    if (!string.IsNullOrWhiteSpace(u.FullName) && !u.FullName.Contains('@'))
                    {
                        map[u.Id] = u.FullName.Trim();
                    }
                }
                return map;
            }
            catch
            {
                return new Dictionary<int, string>();
            }
        }

        public async Task<string?> GetLastReferenceAsync(string prefix = "REF")
        {
            var today = DateTime.Today;
            var tomorrow = today.AddDays(1);
            var prefixWithDash = $"{prefix}-";
            var lastMovement = await context.CaisseMovements
                .Where(m => !m.IsDeleted && m.Reference != null && m.Reference.StartsWith(prefixWithDash) && m.MovementDate >= today && m.MovementDate < tomorrow)
                .OrderByDescending(m => m.Id)
                .FirstOrDefaultAsync();

            return lastMovement?.Reference;
        }

        /// <summary>
        /// Total des paiements ESPECE/CASH clients reçus aujourd'hui pour un site donné.
        /// Source de vérité : table tbl_payments filtrée par SalesSiteId, documents clients, et date du jour.
        /// </summary>
        public async Task<decimal> GetTodayEspeceTotalBySiteAsync(int siteId)
        {
            var today = DateTime.Today;
            var tomorrow = today.AddDays(1);
            var customerDocTypes = new[]
            {
                DocumentTypes.customerOrder,
                DocumentTypes.customerDeliveryNote,
                DocumentTypes.customerInvoice,
                DocumentTypes.customerInvoiceReturn,
                DocumentTypes.customerQuote
            };

            // Payment n'a pas de SalesSiteId direct — on joint via Document (uniquement documents clients)
            return await context.Payments
                .Where(p => !p.IsDeleted
                         && p.PaymentMethod != null
                         && (p.PaymentMethod.ToUpper() == "ESPECE" || p.PaymentMethod.ToUpper() == "CASH")
                         && p.PaymentDate >= today
                         && p.PaymentDate < tomorrow
                         && p.Document != null
                         && p.Document.SalesSiteId == siteId
                         && p.Document.Type.HasValue
                         && customerDocTypes.Contains(p.Document.Type.Value))
                .SumAsync(p => (decimal?)p.Amount ?? 0m);
        }

        /// <summary>
        /// Total des mouvements ENTREE manuels (non liés à un paiement) déjà enregistrés
        /// aujourd'hui pour un site donné. Utilisé pour vérifier le plafond d'approvisionnement.
        /// </summary>
        public async Task<decimal> GetTodayManualEntreeTotalBySiteAsync(int siteId)
        {
            var today = DateTime.Today;
            var tomorrow = today.AddDays(1);

            return await context.CaisseMovements
                .Where(m => m.SalesSiteId == siteId
                         && !m.IsDeleted
                         && m.Type == "ENTREE"
                         && m.PaymentId == null          // manuel uniquement (pas auto depuis vente)
                         && m.MovementDate >= today
                         && m.MovementDate < tomorrow)
                .SumAsync(m => (decimal?)m.Amount ?? 0m);
        }

        /// <summary>
        /// Solde consolidé faisant autorité de la Caisse Principale :
        /// Somme des remises centrales (SORTIE / REMISE_CENTRALE depuis POS)
        /// - Somme des annulations de remises centrales (ENTREE / REMISE_CENTRALE_ANNULATION)
        /// - Somme des approvisionnements centraux vers POS (SalesSiteId == null, SORTIE / APPROVISIONNEMENT_CENTRALE)
        /// + Somme des annulations d'approvisionnements centraux (SalesSiteId == null, ENTREE / APPROVISIONNEMENT_CENTRALE_ANNULATION)
        /// - Somme des versements espèces en banque depuis le coffre central
        /// - Somme des règlements fournisseurs en espèces (SORTIE / REGLEMENT_FOURNISSEUR).
        /// </summary>
        public async Task<decimal> GetCaissePrincipaleBalanceAsync()
        {
            var totalRemises = await context.CaisseMovements
                .Where(m => m.Reason == "REMISE_CENTRALE" && m.Type == "SORTIE" && !m.IsDeleted)
                .SumAsync(m => (decimal?)m.Amount ?? 0m);

            var totalRemiseReversals = await context.CaisseMovements
                .Where(m => m.Reason == "REMISE_CENTRALE_ANNULATION" && m.Type == "ENTREE" && !m.IsDeleted)
                .SumAsync(m => (decimal?)m.Amount ?? 0m);

            var totalCentralApproOutflows = await context.CaisseMovements
                .Where(m => m.SalesSiteId == null
                         && m.Reason == "APPROVISIONNEMENT_CENTRALE"
                         && m.Type == "SORTIE"
                         && !m.IsDeleted)
                .SumAsync(m => (decimal?)m.Amount ?? 0m);

            var totalCentralApproReversals = await context.CaisseMovements
                .Where(m => m.SalesSiteId == null
                         && m.Reason == "APPROVISIONNEMENT_CENTRALE_ANNULATION"
                         && m.Type == "ENTREE"
                         && !m.IsDeleted)
                .SumAsync(m => (decimal?)m.Amount ?? 0m);

            var totalVersements = await context.BankDeposits
                .Where(d => (d.DepositType.ToUpper() == "ESPECE" || d.DepositType.ToUpper() == "CASH") && d.SalesSiteId == null && !d.IsDeleted)
                .SumAsync(d => (decimal?)d.AmountHT ?? 0m);

            var totalSupplierCashPayments = await context.CaisseMovements
                .Where(m => m.Reason == "REGLEMENT_FOURNISSEUR" && m.Type == "SORTIE" && !m.IsDeleted)
                .SumAsync(m => (decimal?)m.Amount ?? 0m);

            return (totalRemises - totalRemiseReversals)
                 - (totalCentralApproOutflows - totalCentralApproReversals)
                 - totalVersements
                 - totalSupplierCashPayments;
        }
    }
}
