using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.Interfaces;

namespace ms.webapp.api.acya.Services
{
    public class CaisseService : ICaisseService
    {
        private static readonly HashSet<string> SystemOnlyReasons = new(StringComparer.OrdinalIgnoreCase)
        {
            "ENCAISSEMENT",
            "RECOUVREMENT",
            "REGLEMENT_FOURNISSEUR",
            "VERSEMENT_BANQUE",
            "ANNULATION",
            "REMISE_CENTRALE_ANNULATION",
            "APPROVISIONNEMENT_CENTRALE",
            "APPROVISIONNEMENT_CENTRALE_ANNULATION"
        };

        private static readonly HashSet<string> AllowedManualEntreeReasons = new(StringComparer.OrdinalIgnoreCase)
        {
            "SOLDE_INITIAL",
            "APPROVISIONNEMENT",
            "AUTRE"
        };

        private static readonly HashSet<string> AllowedManualSortieReasons = new(StringComparer.OrdinalIgnoreCase)
        {
            "REMISE_CENTRALE",
            "DEPENSE_DIVERS"
        };

        private readonly WoodAppContext _context;
        private readonly CaisseMovementRepository _caisseRepository;
        private readonly SalesSitesRepository _siteRepository;
        private readonly ICaisseLockProvider _lockProvider;

        public CaisseService(
            WoodAppContext context,
            CaisseMovementRepository caisseRepository,
            SalesSitesRepository siteRepository,
            ICaisseLockProvider lockProvider)
        {
            _context = context;
            _caisseRepository = caisseRepository;
            _siteRepository = siteRepository;
            _lockProvider = lockProvider;
        }

        public async Task<CaisseOperationResult<CaisseMovementDto>> AddMovementAsync(
            CreateCaisseMovementDto dto,
            CaisseActorContext? actor = null,
            CancellationToken ct = default)
        {
            if (dto == null)
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400, "INVALID_REQUEST", "Le corps de la requête est obligatoire.");
            }

            if (dto.SalesSiteId <= 0)
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400, "INVALID_SALES_SITE", "Identifiant de point de vente invalide.");
            }

            if (dto.Amount <= 0)
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400, "INVALID_AMOUNT", "Le montant doit être strictement supérieur à zéro.");
            }

            if (Math.Round(dto.Amount, 3, MidpointRounding.AwayFromZero) != dto.Amount)
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400, "INVALID_AMOUNT_PRECISION", "Le montant ne peut pas dépasser 3 décimales (millimes TND).");
            }

            var type = dto.Type?.Trim().ToUpperInvariant() ?? string.Empty;
            var reason = dto.Reason?.Trim().ToUpperInvariant() ?? string.Empty;
            var reference = NormalizeNullable(dto.Reference);
            var notes = NormalizeNullable(dto.Notes);
            var idempotencyKey = NormalizeNullable(dto.IdempotencyKey);

            if (idempotencyKey != null && idempotencyKey.Length > 100)
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400, "INVALID_IDEMPOTENCY_KEY", "La clé d'idempotence ne peut pas dépasser 100 caractères.");
            }

            if (type != "ENTREE" && type != "SORTIE")
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400, "INVALID_MOVEMENT_TYPE", "Le type de mouvement doit être 'ENTREE' ou 'SORTIE'.");
            }

            if (string.IsNullOrEmpty(reason))
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400, "INVALID_MOVEMENT_REASON", "Le motif du mouvement est obligatoire.");
            }

            if (SystemOnlyReasons.Contains(reason))
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400,
                    "SYSTEM_REASON_FORBIDDEN",
                    $"Le motif '{reason}' est généré automatiquement par le système et ne peut pas être saisi manuellement.");
            }

            var isAllowedPair = (type == "ENTREE" && AllowedManualEntreeReasons.Contains(reason))
                             || (type == "SORTIE" && AllowedManualSortieReasons.Contains(reason));

            if (!isAllowedPair)
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400,
                    "INVALID_TYPE_REASON_COMBINATION",
                    $"La combinaison Type='{type}' et Motif='{reason}' n'est pas autorisée.");
            }

            if (reason == "AUTRE" && string.IsNullOrWhiteSpace(notes))
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400,
                    "JUSTIFICATION_REQUIRED",
                    "Une justification est obligatoire pour une entrée exceptionnelle (AUTRE).");
            }

            if (reason == "DEPENSE_DIVERS" && string.IsNullOrWhiteSpace(notes))
            {
                return CaisseOperationResult<CaisseMovementDto>.Failure(
                    400,
                    "EXPENSE_DESCRIPTION_REQUIRED",
                    "Un libellé / motif de dépense est obligatoire pour DEPENSE_DIVERS.");
            }

            // Wave 3 Security: Enforce site ownership, granular Caisse permissions, and JWT-derived UserId
            int? effectiveCreatedByUserId = dto.CreatedByUserId;
            if (actor != null)
            {
                if (!actor.CanAccessSite(dto.SalesSiteId))
                {
                    return CaisseOperationResult<CaisseMovementDto>.Failure(
                        403,
                        "FORBIDDEN_SITE_ACCESS",
                        "Vous n'êtes pas autorisé à effectuer des opérations sur la caisse de ce point de vente.");
                }

                bool hasReasonPermission = reason switch
                {
                    "APPROVISIONNEMENT" => actor.IsAdmin || actor.Permissions.CanApprovisionner,
                    "SOLDE_INITIAL" => actor.IsAdmin || actor.Permissions.CanInitSolde,
                    "AUTRE" => actor.IsAdmin || actor.Permissions.CanAutreEntree,
                    "REMISE_CENTRALE" => actor.IsAdmin || actor.Permissions.CanRemiseCentrale || actor.Permissions.CanAdd,
                    "DEPENSE_DIVERS" => actor.IsAdmin || actor.Permissions.CanDepenseDivers || actor.Permissions.CanAdd,
                    _ => false
                };

                if (!hasReasonPermission)
                {
                    return CaisseOperationResult<CaisseMovementDto>.Failure(
                        403,
                        "FORBIDDEN_CAISSE_OPERATION",
                        $"Vous n'avez pas la permission requise pour effectuer l'opération '{reason}'.");
                }

                // Always derive CreatedByUserId exclusively from JWT NameIdentifier (never trust client input)
                effectiveCreatedByUserId = actor.UserId;
            }

            // Build canonical lock keys scoped by tenant schema.
            // Both REMISE_CENTRALE and APPROVISIONNEMENT affect Caisse Principale AND POS site ->
            // acquire BOTH locks in canonical order (CAISSE_PRINCIPALE first, then CAISSE_SITE:{siteId}).
            var schema = _context.SchemaName;
            var lockKeys = new List<string>();
            if (reason == "REMISE_CENTRALE" || reason == "APPROVISIONNEMENT")
            {
                lockKeys.Add($"{schema}:CAISSE_PRINCIPALE");
            }
            lockKeys.Add($"{schema}:CAISSE_SITE:{dto.SalesSiteId}");

            IDbContextTransaction? transaction = null;
            if (_context.Database.IsRelational())
            {
                transaction = await _context.Database.BeginTransactionAsync(ct);
            }

            try
            {
                await using (await _lockProvider.AcquireLocksAsync(_context, lockKeys, ct))
                {
                    // 1. Idempotency check inside locked transaction
                    if (idempotencyKey != null)
                    {
                        var existing = await _context.CaisseMovements
                            .AsNoTracking()
                            .FirstOrDefaultAsync(m => m.IdempotencyKey == idempotencyKey, ct);

                        if (existing != null)
                        {
                            var conflict = CheckIdempotencyConflict(existing, dto.SalesSiteId, type, reason, dto.Amount, reference, notes);
                            if (transaction != null)
                            {
                                await transaction.RollbackAsync(ct);
                            }

                            if (conflict != null)
                            {
                                return conflict;
                            }

                            return CaisseOperationResult<CaisseMovementDto>.Success(MapToDto(existing));
                        }
                    }

                    // 2. Verify sales site exists and is a Point de Vente (IsForSale == true)
                    var site = await _siteRepository.Get(dto.SalesSiteId);
                    if (site == null)
                    {
                        if (transaction != null) await transaction.RollbackAsync(ct);
                        return CaisseOperationResult<CaisseMovementDto>.Failure(
                            404, "SALES_SITE_NOT_FOUND", $"Point de vente introuvable (ID={dto.SalesSiteId}).");
                    }

                    if (!site.IsForSale)
                    {
                        if (transaction != null) await transaction.RollbackAsync(ct);
                        return CaisseOperationResult<CaisseMovementDto>.Failure(
                            400, "INVALID_SALES_SITE", "Les opérations de caisse ne sont autorisées que sur un Point de Vente actif.");
                    }

                    // 3. Enforce lifetime uniqueness for SOLDE_INITIAL (ignores IsDeleted and Status)
                    if (reason == "SOLDE_INITIAL")
                    {
                        var alreadyInitialized = await _context.CaisseMovements
                            .AnyAsync(m => m.SalesSiteId == dto.SalesSiteId && m.Reason == "SOLDE_INITIAL", ct);

                        if (alreadyInitialized)
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<CaisseMovementDto>.Failure(
                                400,
                                "SOLDE_INITIAL_ALREADY_EXISTS",
                                "Ce point de vente possède déjà un solde initial historique et ne peut plus être réinitialisé.");
                        }
                    }

                    // 4. Enforce sufficient balance inside the locked transaction
                    if (reason == "APPROVISIONNEMENT")
                    {
                        var mainCaisseBalance = await _caisseRepository.GetCaissePrincipaleBalanceAsync();
                        if (dto.Amount > mainCaisseBalance)
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<CaisseMovementDto>.Failure(
                                400,
                                "INSUFFICIENT_MAIN_CAISSE_BALANCE",
                                $"Solde insuffisant dans la Caisse Principale. Solde disponible : {mainCaisseBalance:F3} TND, montant demandé : {dto.Amount:F3} TND.");
                        }
                    }
                    else if (type == "SORTIE")
                    {
                        var currentPosBalance = await _caisseRepository.GetBalanceBySiteAsync(dto.SalesSiteId);
                        if (dto.Amount > currentPosBalance)
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<CaisseMovementDto>.Failure(
                                400,
                                "INSUFFICIENT_POS_BALANCE",
                                $"Solde insuffisant dans la caisse. Solde disponible : {currentPosBalance:F3} TND, montant demandé : {dto.Amount:F3} TND.");
                        }
                    }

                    // 5. Persist movement(s) atomically inside the locked transaction
                    var now = DateTime.Now;
                    CaisseMovement primaryMovement;

                    if (reason == "APPROVISIONNEMENT")
                    {
                        var transferGroupId = Guid.NewGuid();
                        var sharedReference = reference
                            ?? ms.webapp.api.acya.common.Helpers.GenerateDailyDocNumber(
                                "APP",
                                await _caisseRepository.GetLastReferenceAsync("APP"));

                        var centralLeg = new CaisseMovement
                        {
                            SalesSiteId = null,
                            MovementDate = now,
                            Type = "SORTIE",
                            Reason = "APPROVISIONNEMENT_CENTRALE",
                            Amount = dto.Amount,
                            Reference = sharedReference,
                            Notes = notes ?? $"Approvisionnement caisse {site.Address}",
                            CreatedByUserId = effectiveCreatedByUserId,
                            TransferGroupId = transferGroupId,
                            Status = "ACTIVE",
                            IsDeleted = false
                        };

                        primaryMovement = new CaisseMovement
                        {
                            SalesSiteId = dto.SalesSiteId,
                            MovementDate = now,
                            Type = "ENTREE",
                            Reason = "APPROVISIONNEMENT",
                            Amount = dto.Amount,
                            Reference = sharedReference,
                            Notes = notes,
                            CreatedByUserId = effectiveCreatedByUserId,
                            IdempotencyKey = idempotencyKey,
                            TransferGroupId = transferGroupId,
                            Status = "ACTIVE",
                            IsDeleted = false
                        };

                        _context.CaisseMovements.AddRange(centralLeg, primaryMovement);
                    }
                    else
                    {
                        Guid? transferGroupId = reason == "REMISE_CENTRALE" ? Guid.NewGuid() : null;
                        var effectiveReference = reference;
                        if (reason == "REMISE_CENTRALE" && effectiveReference == null)
                        {
                            effectiveReference = ms.webapp.api.acya.common.Helpers.GenerateDailyDocNumber(
                                "REM",
                                await _caisseRepository.GetLastReferenceAsync("REM"));
                        }

                        primaryMovement = new CaisseMovement
                        {
                            SalesSiteId = dto.SalesSiteId,
                            MovementDate = now,
                            Type = type,
                            Reason = reason,
                            Amount = dto.Amount,
                            Reference = effectiveReference,
                            Notes = notes,
                            CreatedByUserId = effectiveCreatedByUserId,
                            IdempotencyKey = idempotencyKey,
                            TransferGroupId = transferGroupId,
                            Status = "ACTIVE",
                            IsDeleted = false
                        };

                        _context.CaisseMovements.Add(primaryMovement);
                    }

                    await _context.SaveChangesAsync(ct);

                    if (transaction != null)
                    {
                        await transaction.CommitAsync(ct);
                    }

                    return CaisseOperationResult<CaisseMovementDto>.Success(MapToDto(primaryMovement));
                }
            }
            catch (DbUpdateException)
            {
                if (transaction != null)
                {
                    await transaction.RollbackAsync(ct);
                }

                // Clear tracked failed entity before re-querying DB state
                _context.ChangeTracker.Clear();

                // Handle unique index race on IdempotencyKey (e.g., same key sent concurrently to two different sites)
                if (idempotencyKey != null)
                {
                    var existing = await _context.CaisseMovements
                        .AsNoTracking()
                        .FirstOrDefaultAsync(m => m.IdempotencyKey == idempotencyKey, ct);

                    if (existing != null)
                    {
                        var conflict = CheckIdempotencyConflict(existing, dto.SalesSiteId, type, reason, dto.Amount, reference, notes);
                        return conflict ?? CaisseOperationResult<CaisseMovementDto>.Success(MapToDto(existing));
                    }
                }

                // Handle unique index race on SOLDE_INITIAL
                if (reason == "SOLDE_INITIAL")
                {
                    var alreadyInitialized = await _context.CaisseMovements
                        .AsNoTracking()
                        .AnyAsync(m => m.SalesSiteId == dto.SalesSiteId && m.Reason == "SOLDE_INITIAL", ct);

                    if (alreadyInitialized)
                    {
                        return CaisseOperationResult<CaisseMovementDto>.Failure(
                            400,
                            "SOLDE_INITIAL_ALREADY_EXISTS",
                            "Ce point de vente possède déjà un solde initial historique et ne peut plus être réinitialisé.");
                    }
                }

                throw;
            }
            catch
            {
                if (transaction != null)
                {
                    await transaction.RollbackAsync(ct);
                }
                throw;
            }
            finally
            {
                if (transaction != null)
                {
                    await transaction.DisposeAsync();
                }
            }
        }

        public async Task<CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>> ReverseMovementAsync(
            int movementId,
            ReverseCaisseMovementDto dto,
            CaisseActorContext actor,
            CancellationToken ct = default)
        {
            if (actor == null || (!actor.IsAdmin && !actor.Permissions.CanReverse))
            {
                return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                    403,
                    "FORBIDDEN_REVERSAL",
                    "Vous n'avez pas l'autorisation d'annuler des mouvements de caisse.");
            }

            var reversalReason = NormalizeNullable(dto?.Reason);
            if (string.IsNullOrWhiteSpace(reversalReason))
            {
                return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                    400,
                    "REVERSAL_REASON_REQUIRED",
                    "Un motif d'annulation est obligatoire.");
            }

            if (reversalReason.Length > 500)
            {
                return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                    400,
                    "REVERSAL_REASON_TOO_LONG",
                    "Le motif d'annulation ne peut pas dépasser 500 caractères.");
            }

            // Pre-fetch target movement to determine affected transfer group and canonical lock keys
            var preFetch = await _context.CaisseMovements
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.Id == movementId && !m.IsDeleted, ct);

            if (preFetch == null)
            {
                return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                    404, "MOVEMENT_NOT_FOUND", "Mouvement introuvable.");
            }

            List<CaisseMovement> preGroup;
            if (preFetch.TransferGroupId.HasValue)
            {
                preGroup = await _context.CaisseMovements
                    .AsNoTracking()
                    .Where(m => m.TransferGroupId == preFetch.TransferGroupId && !m.IsDeleted && m.ReversalOfMovementId == null)
                    .ToListAsync(ct);
            }
            else
            {
                preGroup = new List<CaisseMovement> { preFetch };
            }

            // Site ownership check across all POS legs in the group
            foreach (var leg in preGroup)
            {
                if (leg.SalesSiteId.HasValue && !actor.CanAccessSite(leg.SalesSiteId.Value))
                {
                    return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                        403,
                        "FORBIDDEN_SITE_ACCESS",
                        "Vous n'êtes pas autorisé à annuler un mouvement sur la caisse de ce point de vente.");
                }
                if (!leg.SalesSiteId.HasValue && !actor.IsAdmin && !actor.Permissions.CanApprovisionner)
                {
                    return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                        403,
                        "FORBIDDEN_CENTRAL_REVERSAL",
                        "Seul un administrateur ou utilisateur autorisé peut annuler un transfert impliquant la Caisse Principale.");
                }
            }

            // Build canonical lock keys for all affected registers
            var schema = _context.SchemaName;
            var lockKeys = new List<string>();
            bool touchesCentral = preGroup.Any(m =>
                !m.SalesSiteId.HasValue
                || string.Equals(m.Reason, "REMISE_CENTRALE", StringComparison.OrdinalIgnoreCase)
                || string.Equals(m.Reason, "APPROVISIONNEMENT", StringComparison.OrdinalIgnoreCase)
                || string.Equals(m.Reason, "APPROVISIONNEMENT_CENTRALE", StringComparison.OrdinalIgnoreCase));

            if (touchesCentral)
            {
                lockKeys.Add($"{schema}:CAISSE_PRINCIPALE");
            }
            foreach (var siteId in preGroup.Where(m => m.SalesSiteId.HasValue).Select(m => m.SalesSiteId!.Value).Distinct())
            {
                lockKeys.Add($"{schema}:CAISSE_SITE:{siteId}");
            }

            // Pre-fetch optional tenant accounting-period cutoff BEFORE opening the DB transaction
            var closedBeforeDate = await GetClosedBeforeDateAsync(ct);

            IDbContextTransaction? transaction = null;
            if (_context.Database.IsRelational())
            {
                transaction = await _context.Database.BeginTransactionAsync(ct);
            }

            try
            {
                await using (await _lockProvider.AcquireLocksAsync(_context, lockKeys, ct))
                {
                    // Re-load authoritative tracked entities inside locked transaction
                    var target = await _context.CaisseMovements
                        .FirstOrDefaultAsync(m => m.Id == movementId && !m.IsDeleted, ct);

                    if (target == null)
                    {
                        if (transaction != null) await transaction.RollbackAsync(ct);
                        return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                            404, "MOVEMENT_NOT_FOUND", "Mouvement introuvable.");
                    }

                    if (target.ReversalOfMovementId != null)
                    {
                        if (transaction != null) await transaction.RollbackAsync(ct);
                        return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                            400, "CANNOT_REVERSE_REVERSAL", "Une écriture d'annulation ne peut pas être annulée.");
                    }

                    var legsToReverse = target.TransferGroupId.HasValue
                        ? await _context.CaisseMovements
                            .Where(m => m.TransferGroupId == target.TransferGroupId && !m.IsDeleted && m.ReversalOfMovementId == null)
                            .OrderBy(m => m.Id)
                            .ToListAsync(ct)
                        : new List<CaisseMovement> { target };

                    // Validate every leg before modifying anything (never partially reverse a transfer!)
                    foreach (var leg in legsToReverse)
                    {
                        if (leg.PaymentId != null)
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                                400, "PAYMENT_LINKED_MOVEMENT", "Impossible d'annuler directement un encaissement lié à un règlement.");
                        }

                        if (leg.BankDepositId != null)
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                                400, "DEPOSIT_LINKED_MOVEMENT", "Impossible d'annuler directement un mouvement lié à un versement bancaire.");
                        }

                        var alreadyHasReversalRow = await _context.CaisseMovements
                            .AsNoTracking()
                            .AnyAsync(m => m.ReversalOfMovementId == leg.Id, ct);

                        if (string.Equals(leg.Status, "REVERSED", StringComparison.OrdinalIgnoreCase) || alreadyHasReversalRow)
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                                409, "ALREADY_REVERSED", "Ce mouvement (ou son transfert associé) a déjà été annulé.");
                        }

                        // Accounting period restriction check
                        if (IsInClosedAccountingPeriod(leg.MovementDate, closedBeforeDate))
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                                400,
                                "CLOSED_ACCOUNTING_PERIOD",
                                "Ce mouvement appartient à une période comptable clôturée et doit faire l'objet d'une régularisation comptable explicite.");
                        }
                    }

                    // Validate resulting balances for all affected registers
                    var posDeductions = new Dictionary<int, decimal>();
                    decimal centralDeduction = 0m;

                    foreach (var leg in legsToReverse)
                    {
                        if (leg.SalesSiteId.HasValue && string.Equals(leg.Type, "ENTREE", StringComparison.OrdinalIgnoreCase))
                        {
                            // Reversing a POS ENTREE deducts Amount from that POS site
                            posDeductions[leg.SalesSiteId.Value] = posDeductions.GetValueOrDefault(leg.SalesSiteId.Value) + leg.Amount;
                        }

                        if (string.Equals(leg.Reason, "REMISE_CENTRALE", StringComparison.OrdinalIgnoreCase)
                            && string.Equals(leg.Type, "SORTIE", StringComparison.OrdinalIgnoreCase))
                        {
                            // Reversing a REMISE_CENTRALE deducts Amount from Caisse Principale
                            centralDeduction += leg.Amount;
                        }
                    }

                    foreach (var (siteId, requiredAmount) in posDeductions)
                    {
                        var currentPosBal = await _caisseRepository.GetBalanceBySiteAsync(siteId);
                        if (requiredAmount > currentPosBal)
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                                400,
                                "INSUFFICIENT_POS_BALANCE_FOR_REVERSAL",
                                $"Annulation impossible : solde POS insuffisant ({currentPosBal:F3} TND disponible, {requiredAmount:F3} TND requis).");
                        }
                    }

                    if (centralDeduction > 0m)
                    {
                        var currentMainBal = await _caisseRepository.GetCaissePrincipaleBalanceAsync();
                        if (centralDeduction > currentMainBal)
                        {
                            if (transaction != null) await transaction.RollbackAsync(ct);
                            return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                                400,
                                "INSUFFICIENT_MAIN_CAISSE_BALANCE_FOR_REVERSAL",
                                $"Annulation impossible : solde Caisse Principale insuffisant ({currentMainBal:F3} TND disponible, {centralDeduction:F3} TND requis).");
                        }
                    }

                    // Mark originals REVERSED and insert compensating counter-entries atomically
                    var now = DateTime.Now;
                    var nowUtc = DateTime.UtcNow;
                    var counterEntries = new List<CaisseMovement>(legsToReverse.Count);

                    foreach (var leg in legsToReverse)
                    {
                        leg.Status = "REVERSED";
                        leg.ReversedAt = nowUtc;
                        leg.ReversedByUserId = actor.UserId;
                        leg.ReversalReason = reversalReason;

                        var counterType = string.Equals(leg.Type, "ENTREE", StringComparison.OrdinalIgnoreCase) ? "SORTIE" : "ENTREE";
                        var counterReason = leg.Reason.ToUpperInvariant() switch
                        {
                            "REMISE_CENTRALE" => "REMISE_CENTRALE_ANNULATION",
                            "APPROVISIONNEMENT_CENTRALE" => "APPROVISIONNEMENT_CENTRALE_ANNULATION",
                            _ => "ANNULATION"
                        };

                        var counter = new CaisseMovement
                        {
                            SalesSiteId = leg.SalesSiteId,
                            TransferGroupId = leg.TransferGroupId,
                            MovementDate = now,
                            Type = counterType,
                            Reason = counterReason,
                            Amount = leg.Amount,
                            Reference = leg.Reference != null ? $"ANN-{leg.Reference}" : $"ANN-{leg.Id}",
                            Notes = $"Annulation #{leg.Id}: {reversalReason}",
                            CreatedByUserId = actor.UserId,
                            ReversalOfMovementId = leg.Id,
                            Status = "ACTIVE",
                            IsDeleted = false
                        };

                        counterEntries.Add(counter);
                    }

                    _context.CaisseMovements.AddRange(counterEntries);
                    await _context.SaveChangesAsync(ct);

                    if (transaction != null)
                    {
                        await transaction.CommitAsync(ct);
                    }

                    return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Success(
                        counterEntries.Select(MapToDto).ToList());
                }
            }
            catch (DbUpdateException)
            {
                if (transaction != null)
                {
                    await transaction.RollbackAsync(ct);
                }
                _context.ChangeTracker.Clear();

                var alreadyReversed = await _context.CaisseMovements
                    .AsNoTracking()
                    .AnyAsync(m => m.ReversalOfMovementId == movementId, ct);

                if (alreadyReversed)
                {
                    return CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>.Failure(
                        409, "ALREADY_REVERSED", "Ce mouvement a déjà été annulé.");
                }

                throw;
            }
            catch
            {
                if (transaction != null)
                {
                    await transaction.RollbackAsync(ct);
                }
                throw;
            }
            finally
            {
                if (transaction != null)
                {
                    await transaction.DisposeAsync();
                }
            }
        }

        private static bool IsInClosedAccountingPeriod(DateTime movementDate, DateTime? closedBeforeDate)
        {
            // Default safeguard: prior fiscal/calendar years are closed and require explicit accounting regularization
            if (movementDate.Year < DateTime.Today.Year)
            {
                return true;
            }

            if (closedBeforeDate.HasValue && movementDate.Date <= closedBeforeDate.Value.Date)
            {
                return true;
            }

            return false;
        }

        private async Task<DateTime?> GetClosedBeforeDateAsync(CancellationToken ct)
        {
            // Optional tenant-configurable cutoff date via AppVariable (Nature = "CaisseClosedBeforeDate", ValueText/Name = "yyyy-MM-dd")
            try
            {
                var cutoffVar = await _context.AppVariables
                    .AsNoTracking()
                    .FirstOrDefaultAsync(v => v.Nature == "CaisseClosedBeforeDate" && v.isActive == true && v.isDeleted != true, ct);

                var rawDate = !string.IsNullOrWhiteSpace(cutoffVar?.ValueText) ? cutoffVar!.ValueText : cutoffVar?.Name;
                if (!string.IsNullOrWhiteSpace(rawDate)
                    && DateTime.TryParseExact(rawDate.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var cutoffDate))
                {
                    return cutoffDate.Date;
                }
            }
            catch
            {
                // Safe fallback to fiscal-year check when AppVariables table is absent in minimal test schemas
            }

            return null;
        }

        private static CaisseOperationResult<CaisseMovementDto>? CheckIdempotencyConflict(
            CaisseMovement existing,
            int salesSiteId,
            string type,
            string reason,
            decimal amount,
            string? reference,
            string? notes)
        {
            var existingRef = NormalizeNullable(existing.Reference);
            bool referenceMatches = reference != null
                ? string.Equals(existingRef, reference, StringComparison.Ordinal)
                : existingRef == null
                    || (reason == "APPROVISIONNEMENT" && existingRef.StartsWith("APP-", StringComparison.Ordinal))
                    || (reason == "REMISE_CENTRALE" && existingRef.StartsWith("REM-", StringComparison.Ordinal));

            var matches = existing.SalesSiteId == salesSiteId
                && string.Equals(existing.Type, type, StringComparison.OrdinalIgnoreCase)
                && string.Equals(existing.Reason, reason, StringComparison.OrdinalIgnoreCase)
                && existing.Amount == amount
                && referenceMatches
                && string.Equals(NormalizeNullable(existing.Notes), notes, StringComparison.Ordinal);

            if (matches)
            {
                return null;
            }

            return CaisseOperationResult<CaisseMovementDto>.Failure(
                409,
                "IDEMPOTENCY_KEY_CONFLICT",
                "Cette clé d'idempotence a déjà été utilisée pour une opération différente.");
        }

        private static string? NormalizeNullable(string? value)
        {
            return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
        }

        private static CaisseMovementDto MapToDto(CaisseMovement m)
        {
            return new CaisseMovementDto
            {
                Id = m.Id,
                SalesSiteId = m.SalesSiteId,
                TransferGroupId = m.TransferGroupId,
                MovementDate = m.MovementDate,
                Type = m.Type,
                Reason = m.Reason,
                Amount = m.Amount,
                Reference = m.Reference,
                Notes = m.Notes,
                BankDepositId = m.BankDepositId,
                PaymentId = m.PaymentId,
                IdempotencyKey = m.IdempotencyKey,
                Status = m.Status,
                ReversalOfMovementId = m.ReversalOfMovementId,
                ReversedAt = m.ReversedAt,
                ReversedByUserId = m.ReversedByUserId,
                ReversalReason = m.ReversalReason,
                CreatedAt = m.CreatedAt
            };
        }
    }
}
