using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Permissions;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.Interfaces;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace ms.webapp.api.acya.api.Controllers
{
    public class CaisseController : BaseApiController
    {
        private readonly CaisseMovementRepository _caisseRepository;
        private readonly SalesSitesRepository _siteRepository;
        private readonly ICaisseService _caisseService;

        public CaisseController(
            CaisseMovementRepository caisseRepository,
            SalesSitesRepository siteRepository,
            ICaisseService caisseService)
        {
            _caisseRepository = caisseRepository;
            _siteRepository = siteRepository;
            _caisseService = caisseService;
        }

        private CaisseActorContext BuildActorContext()
        {
            var user = HttpContext?.User;
            if (user == null || user.Identity?.IsAuthenticated != true)
            {
                return new CaisseActorContext();
            }

            int? userId = null;
            var idClaim = user.FindFirst(ClaimTypes.NameIdentifier)?.Value
                          ?? user.FindFirst("nameid")?.Value;
            if (int.TryParse(idClaim, out var parsedUserId))
            {
                userId = parsedUserId;
            }

            int? defaultSiteId = null;
            var siteClaim = user.FindFirst("DefaultSiteId")?.Value;
            if (int.TryParse(siteClaim, out var parsedSiteId))
            {
                defaultSiteId = parsedSiteId;
            }

            bool isAdmin = user.IsInRole("SuperAdmin") || user.IsInRole("Admin");
            var caissePerms = new CaissePermissions();

            if (isAdmin)
            {
                caissePerms = new CaissePermissions
                {
                    CanRead = true,
                    CanAdd = true,
                    CanUpdate = true,
                    CanDelete = true,
                    CanApprovisionner = true,
                    CanRemiseCentrale = true,
                    CanDepenseDivers = true,
                    CanInitSolde = true,
                    CanAutreEntree = true,
                    CanReverse = true,
                    CanViewExpenseHistory = true
                };
            }
            else
            {
                var permissionsClaim = user.FindFirst("Permissions")?.Value;
                if (!string.IsNullOrWhiteSpace(permissionsClaim))
                {
                    try
                    {
                        var map = JsonSerializer.Deserialize<AppPermissionsMap>(
                            permissionsClaim,
                            new JsonSerializerOptions { PropertyNameCaseInsensitive = true });

                        if (map?.Caisse != null)
                        {
                            caissePerms = map.Caisse;
                        }
                    }
                    catch
                    {
                        // Fail-closed on malformed Permissions claim
                    }
                }
                else
                {
                    // Legacy fallback without explicit Permissions claim: Read-only on own site
                    caissePerms.CanRead = true;
                }
            }

            return new CaisseActorContext
            {
                UserId = userId,
                IsAdmin = isAdmin,
                DefaultSiteId = defaultSiteId,
                Permissions = caissePerms
            };
        }

        [HttpGet("site/{siteId}")]
        [Authorize(Policy = "Caisse.CanRead")]
        public async Task<ActionResult<CaisseBalanceDto>> GetBalance(int siteId)
        {
            var actor = BuildActorContext();
            if (!actor.CanAccessSite(siteId))
            {
                return StatusCode(403, new
                {
                    code = "FORBIDDEN_SITE_ACCESS",
                    message = "Vous n'êtes pas autorisé à consulter la caisse de ce point de vente."
                });
            }

            var site = await _siteRepository.Get(siteId);
            if (site == null) return NotFound();

            var movements = await _caisseRepository.GetBySiteIdAsync(siteId);
            var entrees = movements.Where(m => m.Type == "ENTREE").Sum(m => m.Amount);
            var sorties = movements.Where(m => m.Type == "SORTIE" && m.Reason != "REGLEMENT_FOURNISSEUR").Sum(m => m.Amount);

            return Ok(new CaisseBalanceDto
            {
                SalesSiteId = site.Id,
                SalesSiteName = site.Address,
                TotalEntrees = entrees,
                TotalSorties = sorties,
                CurrentBalance = entrees - sorties,
                LastMovementDate = movements.FirstOrDefault()?.MovementDate
            });
        }

        [HttpGet("all")]
        public async Task<ActionResult<IEnumerable<CaisseBalanceDto>>> GetAllBalances()
        {
            var actor = BuildActorContext();
            if (!actor.IsAdmin && !actor.Permissions.CanApprovisionner)
            {
                return StatusCode(403, new
                {
                    code = "FORBIDDEN_MULTI_SITE_ACCESS",
                    message = "Accès réservé aux administrateurs ou utilisateurs autorisés en trésorerie."
                });
            }

            var sites = await _siteRepository.GetAll();
            var results = new List<CaisseBalanceDto>();

            foreach (var site in sites)
            {
                if (!site.IsForSale) continue;

                var balance = await _caisseRepository.GetBalanceBySiteAsync(site.Id);
                results.Add(new CaisseBalanceDto
                {
                    SalesSiteId = site.Id,
                    SalesSiteName = site.Address,
                    CurrentBalance = balance
                });
            }

            return Ok(results);
        }

        [HttpGet("principale/balance")]
        public async Task<ActionResult<decimal>> GetCaissePrincipaleBalance()
        {
            var actor = BuildActorContext();
            if (!actor.IsAdmin && !actor.Permissions.CanApprovisionner)
            {
                return StatusCode(403, new
                {
                    code = "FORBIDDEN_CENTRAL_ACCESS",
                    message = "Accès au solde de la Caisse Principale réservé aux utilisateurs autorisés."
                });
            }

            var balance = await _caisseRepository.GetCaissePrincipaleBalanceAsync();
            return Ok(balance);
        }

        [HttpPost("movement")]
        public async Task<ActionResult<CaisseMovementDto>> AddMovement(
            [FromBody] CreateCaisseMovementDto dto,
            CancellationToken ct = default)
        {
            if (dto != null && string.IsNullOrWhiteSpace(dto.IdempotencyKey)
                && Request?.Headers != null
                && Request.Headers.TryGetValue("Idempotency-Key", out var headerKey)
                && !string.IsNullOrWhiteSpace(headerKey))
            {
                dto.IdempotencyKey = headerKey.ToString().Trim();
            }

            var actor = BuildActorContext();
            var result = await _caisseService.AddMovementAsync(dto!, actor, ct);
            if (!result.IsSuccess)
            {
                return StatusCode(result.StatusCode, new
                {
                    code = result.ErrorCode,
                    message = result.ErrorMessage
                });
            }

            return Ok(result.Data);
        }

        /// <summary>
        /// Annulation comptable auditable d'un mouvement manuel (remplace définitivement la suppression physique).
        /// Pour un transfert bi-registre (APPROVISIONNEMENT), annule atomiquement les deux jambes liées par TransferGroupId.
        /// </summary>
        [HttpPost("movement/{id}/reverse")]
        [Authorize(Policy = "Caisse.CanReverse")]
        public async Task<ActionResult<IReadOnlyList<CaisseMovementDto>>> ReverseMovement(
            int id,
            [FromBody] ReverseCaisseMovementDto dto,
            CancellationToken ct = default)
        {
            var actor = BuildActorContext();
            var result = await _caisseService.ReverseMovementAsync(id, dto, actor, ct);
            if (!result.IsSuccess)
            {
                return StatusCode(result.StatusCode, new
                {
                    code = result.ErrorCode,
                    message = result.ErrorMessage
                });
            }

            return Ok(result.Data);
        }

        /// <summary>
        /// Retourne le plafond restant (conservé pour compatibilité ascendante lecture seule).
        /// </summary>
        [HttpGet("appro-limit/{siteId}")]
        [Authorize(Policy = "Caisse.CanRead")]
        public async Task<ActionResult<object>> GetApproLimit(int siteId)
        {
            var actor = BuildActorContext();
            if (!actor.CanAccessSite(siteId))
            {
                return StatusCode(403, new
                {
                    code = "FORBIDDEN_SITE_ACCESS",
                    message = "Vous n'êtes pas autorisé à consulter ce point de vente."
                });
            }

            var especeTotal = await _caisseRepository.GetTodayEspeceTotalBySiteAsync(siteId);
            var alreadyIn   = await _caisseRepository.GetTodayManualEntreeTotalBySiteAsync(siteId);
            var remaining   = Math.Max(0, especeTotal - alreadyIn);

            return Ok(new
            {
                especeTotal  = especeTotal,
                alreadyIn    = alreadyIn,
                remaining    = remaining
            });
        }

        [HttpGet("next-reference")]
        [Authorize(Policy = "Caisse.CanRead")]
        public async Task<ActionResult<object>> GetNextReference()
        {
            var lastRef = await _caisseRepository.GetLastReferenceAsync();
            var nextRef = ms.webapp.api.acya.common.Helpers.GenerateDailyDocNumber("REF", lastRef);
            return Ok(new { reference = nextRef });
        }

        [HttpGet("movements/{siteId}")]
        [Authorize(Policy = "Caisse.CanRead")]
        public async Task<ActionResult<IEnumerable<CaisseMovementDto>>> GetMovements(
            int siteId,
            [FromQuery] int count = 100,
            [FromQuery] DateTime? date = null,
            [FromQuery] int page = 1,
            CancellationToken ct = default)
        {
            var actor = BuildActorContext();
            if (!actor.CanAccessSite(siteId))
            {
                return StatusCode(403, new
                {
                    code = "FORBIDDEN_SITE_ACCESS",
                    message = "Vous n'êtes pas autorisé à consulter les mouvements de ce point de vente."
                });
            }

            var targetDate = (date ?? DateTime.Today).Date;
            var filtered = await _caisseRepository.GetMovementsBySiteAndDateAsync(siteId, targetDate, count, page, ct);
            var userNames = await _caisseRepository.ResolveUserFullNamesAsync(
                filtered.Where(m => m.CreatedByUserId.HasValue).Select(m => m.CreatedByUserId!.Value),
                ct);

            return Ok(filtered.Select(m => new CaisseMovementDto
            {
                Id                   = m.Id,
                SalesSiteId          = m.SalesSiteId,
                TransferGroupId      = m.TransferGroupId,
                MovementDate         = m.MovementDate,
                Type                 = m.Type,
                Reason               = m.Reason,
                Amount               = m.Amount,
                Reference            = m.Reference,
                Notes                = m.Notes,
                PaymentId            = m.PaymentId,
                Status               = m.Status,
                ReversalOfMovementId = m.ReversalOfMovementId,
                ReversedAt           = m.ReversedAt,
                ReversedByUserId     = m.ReversedByUserId,
                ReversalReason       = m.ReversalReason,
                CreatedByUserId      = m.CreatedByUserId,
                CreatedByUserName    = m.CreatedByUserId.HasValue && userNames.TryGetValue(m.CreatedByUserId.Value, out var fullName)
                    ? fullName
                    : null
            }));
        }

        /// <summary>
        /// Wave 4: Historique auditable des dépenses diverses (DEPENSE_DIVERS) avec totaux journaliers,
        /// filtrage SQL par plage de dates et pagination. Exclut les mouvements annulés des totaux actifs
        /// tout en conservant leur visibilité dans l'historique.
        /// </summary>
        [HttpGet("expenses/{siteId}")]
        [Authorize(Policy = "Caisse.CanViewExpenseHistory")]
        public async Task<ActionResult<CaisseExpenseHistoryResponseDto>> GetExpenses(
            int siteId,
            [FromQuery] DateTime? date = null,
            [FromQuery] DateTime? fromDate = null,
            [FromQuery] DateTime? toDate = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 50,
            CancellationToken ct = default)
        {
            var actor = BuildActorContext();
            if (!actor.IsAdmin && !actor.Permissions.CanViewExpenseHistory)
            {
                return StatusCode(403, new
                {
                    code = "FORBIDDEN_EXPENSE_HISTORY",
                    message = "Vous n'avez pas la permission de consulter l'historique des dépenses de caisse."
                });
            }

            if (!actor.CanAccessSite(siteId))
            {
                return StatusCode(403, new
                {
                    code = "FORBIDDEN_SITE_ACCESS",
                    message = "Vous n'êtes pas autorisé à consulter les dépenses de ce point de vente."
                });
            }

            DateTime effectiveFrom;
            DateTime effectiveTo;
            if (date.HasValue)
            {
                effectiveFrom = date.Value.Date;
                effectiveTo = date.Value.Date;
            }
            else
            {
                effectiveFrom = (fromDate ?? toDate ?? DateTime.Today).Date;
                effectiveTo = (toDate ?? fromDate ?? DateTime.Today).Date;
            }

            if (effectiveFrom > effectiveTo)
            {
                return BadRequest(new
                {
                    code = "INVALID_DATE_RANGE",
                    message = "La date de début doit être antérieure ou égale à la date de fin."
                });
            }

            var history = await _caisseRepository.GetExpenseHistoryAsync(siteId, effectiveFrom, effectiveTo, page, pageSize, ct);
            return Ok(history);
        }

        /// <summary>
        /// Suppression physique définitivement désactivée (Wave 3) :
        /// les mouvements financiers sont immuables et doivent être annulés via POST /api/Caisse/movement/{id}/reverse.
        /// </summary>
        [HttpDelete("movement/{id}")]
        public IActionResult DeleteMovement(int id)
        {
            return StatusCode(405, new
            {
                code = "HARD_DELETE_FORBIDDEN",
                message = "La suppression physique des mouvements de caisse est interdite. Utilisez POST /api/Caisse/movement/{id}/reverse avec un motif d'annulation."
            });
        }
    }
}
