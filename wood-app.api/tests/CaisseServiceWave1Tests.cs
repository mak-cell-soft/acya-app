using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.Interfaces;
using ms.webapp.api.acya.Services;
using Xunit;

namespace ms.webapp.api.acya.tests
{
    public class CaisseServiceWave1Tests : IDisposable
    {
        private readonly WoodAppContext _context;
        private readonly CaisseMovementRepository _caisseRepo;
        private readonly SalesSitesRepository _siteRepo;
        private readonly RecordingLockProvider _lockProvider;
        private readonly CaisseService _service;

        public CaisseServiceWave1Tests()
        {
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: $"CaisseWave1_{Guid.NewGuid()}")
                .Options;

            var tenantCtx = new TenantContext { IsEnabled = true, Slug = "socobois", SchemaName = "tenant_socobois" };
            _context = new WoodAppContext(options, tenantCtx);
            _caisseRepo = new CaisseMovementRepository(_context);
            _siteRepo = new SalesSitesRepository(_context);
            _lockProvider = new RecordingLockProvider(new PostgresCaisseLockProvider());
            _service = new CaisseService(_context, _caisseRepo, _siteRepo, _lockProvider);
        }

        public void Dispose()
        {
            _context.Dispose();
        }

        private async Task SeedSitesAsync()
        {
            _context.SalesSites.AddRange(
                new SalesSite { Id = 1, Address = "Charguia I", IsForSale = true, CodePost = "2035" },
                new SalesSite { Id = 2, Address = "El Omrane III", IsForSale = false, CodePost = "1005" }
            );
            await _context.SaveChangesAsync();
        }

        [Theory]
        [InlineData(0)]
        [InlineData(-50)]
        [InlineData(-0.001)]
        public async Task AddMovement_RejectsNonPositiveAmount(decimal amount)
        {
            await SeedSitesAsync();
            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "SOLDE_INITIAL",
                Amount = amount
            });

            Assert.False(res.IsSuccess);
            Assert.Equal(400, res.StatusCode);
            Assert.Equal("INVALID_AMOUNT", res.ErrorCode);
        }

        [Fact]
        public async Task AddMovement_RejectsMoreThanThreeDecimals()
        {
            await SeedSitesAsync();
            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "SOLDE_INITIAL",
                Amount = 10.1234m
            });

            Assert.False(res.IsSuccess);
            Assert.Equal(400, res.StatusCode);
            Assert.Equal("INVALID_AMOUNT_PRECISION", res.ErrorCode);
        }

        [Theory]
        [InlineData("ENCAISSEMENT")]
        [InlineData("RECOUVREMENT")]
        [InlineData("REGLEMENT_FOURNISSEUR")]
        [InlineData("VERSEMENT_BANQUE")]
        [InlineData("ANNULATION")]
        public async Task AddMovement_RejectsSystemOnlyReasons(string reason)
        {
            await SeedSitesAsync();
            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = reason,
                Amount = 100m
            });

            Assert.False(res.IsSuccess);
            Assert.Equal(400, res.StatusCode);
            Assert.Equal("SYSTEM_REASON_FORBIDDEN", res.ErrorCode);
        }

        [Fact]
        public async Task AddMovement_Approvisionnement_CreatesAtomicTwoLeggedTransfer_AndUpdatesBothBalances()
        {
            await SeedSitesAsync();
            // Seed Caisse Principale with 1000 TND via an existing REMISE_CENTRALE
            _context.CaisseMovements.AddRange(
                new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-2), Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 1200m, Status = "ACTIVE", IsDeleted = false },
                new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-1), Type = "SORTIE", Reason = "REMISE_CENTRALE", Amount = 1000m, Status = "ACTIVE", IsDeleted = false }
            );
            await _context.SaveChangesAsync();

            Assert.Equal(200m, await _caisseRepo.GetBalanceBySiteAsync(1));
            Assert.Equal(1000m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());

            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "APPROVISIONNEMENT",
                Amount = 350m,
                Notes = "Fonds de caisse matin"
            });

            Assert.True(res.IsSuccess);
            Assert.NotNull(res.Data);
            Assert.NotNull(res.Data!.TransferGroupId);
            Assert.StartsWith("APP-", res.Data.Reference);

            // Verify both legs exist with identical TransferGroupId, Reference, and Amount
            var pairedLegs = await _context.CaisseMovements
                .Where(m => m.TransferGroupId == res.Data.TransferGroupId)
                .ToListAsync();
            Assert.Equal(2, pairedLegs.Count);

            var centralLeg = Assert.Single(pairedLegs, m => m.SalesSiteId == null);
            Assert.Equal("SORTIE", centralLeg.Type);
            Assert.Equal("APPROVISIONNEMENT_CENTRALE", centralLeg.Reason);
            Assert.Equal(350m, centralLeg.Amount);
            Assert.Equal(res.Data.Reference, centralLeg.Reference);

            var posLeg = Assert.Single(pairedLegs, m => m.SalesSiteId == 1);
            Assert.Equal("ENTREE", posLeg.Type);
            Assert.Equal("APPROVISIONNEMENT", posLeg.Reason);
            Assert.Equal(350m, posLeg.Amount);
            Assert.Equal(res.Data.Reference, posLeg.Reference);

            // Verify exact balances: POS = 200 + 350 = 550, Caisse Principale = 1000 - 350 = 650
            Assert.Equal(550m, await _caisseRepo.GetBalanceBySiteAsync(1));
            Assert.Equal(650m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());

            // Verify canonical locks acquired: CAISSE_PRINCIPALE before CAISSE_SITE:1
            Assert.Single(_lockProvider.AcquiredBatches);
            Assert.Equal(
                new[] { "tenant_socobois:CAISSE_PRINCIPALE", "tenant_socobois:CAISSE_SITE:1" },
                _lockProvider.AcquiredBatches[0]);
        }

        [Fact]
        public async Task AddMovement_Approvisionnement_RejectsInsufficientMainCaisseBalance_LeavingBalancesUnchanged()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.Add(new CaisseMovement
            {
                SalesSiteId = 1,
                MovementDate = DateTime.Now,
                Type = "SORTIE",
                Reason = "REMISE_CENTRALE",
                Amount = 200m,
                Status = "ACTIVE",
                IsDeleted = false
            });
            await _context.SaveChangesAsync();

            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "APPROVISIONNEMENT",
                Amount = 250m
            });

            Assert.False(res.IsSuccess);
            Assert.Equal(400, res.StatusCode);
            Assert.Equal("INSUFFICIENT_MAIN_CAISSE_BALANCE", res.ErrorCode);
            Assert.Equal(200m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());
            Assert.Equal(1, await _context.CaisseMovements.CountAsync());
        }

        [Fact]
        public async Task AddMovement_Approvisionnement_IdempotencyKey_ReplaysWithoutDuplicatingLegs_And409OnMismatch()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.Add(new CaisseMovement
            {
                SalesSiteId = 1,
                MovementDate = DateTime.Now,
                Type = "SORTIE",
                Reason = "REMISE_CENTRALE",
                Amount = 1000m,
                Status = "ACTIVE",
                IsDeleted = false
            });
            await _context.SaveChangesAsync();

            const string key = "appro-idem-001";
            var first = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "APPROVISIONNEMENT",
                Amount = 300m,
                IdempotencyKey = key
            });
            Assert.True(first.IsSuccess);

            // Replay with omitted Reference (auto-generated APP-...) must return same movement without duplicating
            var replay = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "APPROVISIONNEMENT",
                Amount = 300m,
                IdempotencyKey = key
            });
            Assert.True(replay.IsSuccess);
            Assert.Equal(first.Data!.Id, replay.Data!.Id);
            Assert.Equal(first.Data.TransferGroupId, replay.Data.TransferGroupId);
            Assert.Equal(700m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());

            // Conflict on amount mismatch -> 409 Conflict
            var conflict = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "APPROVISIONNEMENT",
                Amount = 400m,
                IdempotencyKey = key
            });
            Assert.False(conflict.IsSuccess);
            Assert.Equal(409, conflict.StatusCode);
            Assert.Equal("IDEMPOTENCY_KEY_CONFLICT", conflict.ErrorCode);
            Assert.Equal(700m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());
        }

        [Fact]
        public async Task UnifiedCentralBalance_ReconcilesRemiseApprovisionnementBankDepositAndSupplierCash()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.AddRange(
                new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-4), Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 2000m, Status = "ACTIVE", IsDeleted = false },
                new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-3), Type = "SORTIE", Reason = "REMISE_CENTRALE", Amount = 1500m, Status = "ACTIVE", IsDeleted = false },
                new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-2), Type = "SORTIE", Reason = "REGLEMENT_FOURNISSEUR", Amount = 200m, Status = "ACTIVE", IsDeleted = false }
            );
            _context.BankDeposits.Add(new BankDeposit
            {
                BankId = 1,
                DepositDate = DateTime.Now.AddHours(-1),
                DepositType = "ESPECE",
                AmountHT = 400m,
                NetAmount = 400m,
                SalesSiteId = null,
                IsDeleted = false
            });
            await _context.SaveChangesAsync();

            // Before APPROVISIONNEMENT: Central = 1500 - 200 - 400 = 900, POS = 2000 - 1500 = 500
            Assert.Equal(900m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());
            Assert.Equal(500m, await _caisseRepo.GetBalanceBySiteAsync(1));

            // Transfer 250 TND from Central -> POS
            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "APPROVISIONNEMENT",
                Amount = 250m
            });
            Assert.True(res.IsSuccess);

            // After APPROVISIONNEMENT: Central = 900 - 250 = 650, POS = 500 + 250 = 750
            Assert.Equal(650m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());
            Assert.Equal(750m, await _caisseRepo.GetBalanceBySiteAsync(1));
        }

        [Theory]
        [InlineData("ENTREE", "REMISE_CENTRALE")]
        [InlineData("ENTREE", "DEPENSE_DIVERS")]
        [InlineData("SORTIE", "SOLDE_INITIAL")]
        [InlineData("SORTIE", "AUTRE")]
        public async Task AddMovement_RejectsInvalidTypeReasonCombinations(string type, string reason)
        {
            await SeedSitesAsync();
            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = type,
                Reason = reason,
                Amount = 100m,
                Notes = "Test"
            });

            Assert.False(res.IsSuccess);
            Assert.Equal(400, res.StatusCode);
            Assert.Equal("INVALID_TYPE_REASON_COMBINATION", res.ErrorCode);
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("   ")]
        public async Task AddMovement_RequiresJustificationForAutreAndDepenseDivers(string? notes)
        {
            await SeedSitesAsync();

            var resAutre = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "AUTRE",
                Amount = 50m,
                Notes = notes
            });
            Assert.False(resAutre.IsSuccess);
            Assert.Equal("JUSTIFICATION_REQUIRED", resAutre.ErrorCode);

            var resDepense = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "SORTIE",
                Reason = "DEPENSE_DIVERS",
                Amount = 50m,
                Notes = notes
            });
            Assert.False(resDepense.IsSuccess);
            Assert.Equal("EXPENSE_DESCRIPTION_REQUIRED", resDepense.ErrorCode);
        }

        [Fact]
        public async Task AddMovement_RejectsNonSaleDepotSite()
        {
            await SeedSitesAsync();
            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 2,
                Type = "ENTREE",
                Reason = "SOLDE_INITIAL",
                Amount = 500m
            });

            Assert.False(res.IsSuccess);
            Assert.Equal(400, res.StatusCode);
            Assert.Equal("INVALID_SALES_SITE", res.ErrorCode);
        }

        [Fact]
        public async Task AddMovement_SoldeInitial_EnforcesLifetimeUniquenessEvenIfReversedOrDeleted()
        {
            await SeedSitesAsync();

            // First initialization succeeds
            var first = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "SOLDE_INITIAL",
                Amount = 500m
            });
            Assert.True(first.IsSuccess);

            // Second attempt fails
            var second = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "SOLDE_INITIAL",
                Amount = 300m
            });
            Assert.False(second.IsSuccess);
            Assert.Equal("SOLDE_INITIAL_ALREADY_EXISTS", second.ErrorCode);

            // Mark original as REVERSED and soft-deleted — STILL must not allow re-initialization
            var orig = await _context.CaisseMovements.FirstAsync();
            orig.Status = "REVERSED";
            orig.IsDeleted = true;
            await _context.SaveChangesAsync();

            var third = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "SOLDE_INITIAL",
                Amount = 200m
            });
            Assert.False(third.IsSuccess);
            Assert.Equal("SOLDE_INITIAL_ALREADY_EXISTS", third.ErrorCode);
        }

        [Fact]
        public async Task AddMovement_RemiseCentrale_AcquiresBothCentralAndPosLocksInCanonicalOrder_AndPreservesBalances()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.Add(new CaisseMovement
            {
                SalesSiteId = 1,
                MovementDate = DateTime.Now,
                Type = "ENTREE",
                Reason = "ENCAISSEMENT",
                Amount = 1000m,
                IsDeleted = false,
                Status = "ACTIVE"
            });
            await _context.SaveChangesAsync();

            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "SORTIE",
                Reason = "REMISE_CENTRALE",
                Amount = 600m,
                Reference = "REM-001",
                Notes = "Remise fin journée"
            });

            Assert.True(res.IsSuccess);
            Assert.Equal(400m, await _caisseRepo.GetBalanceBySiteAsync(1));
            Assert.Equal(600m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());

            // Verify canonical lock acquisition: CAISSE_PRINCIPALE before CAISSE_SITE:1
            Assert.Single(_lockProvider.AcquiredBatches);
            Assert.Equal(
                new[] { "tenant_socobois:CAISSE_PRINCIPALE", "tenant_socobois:CAISSE_SITE:1" },
                _lockProvider.AcquiredBatches[0]);
        }

        [Fact]
        public async Task AddMovement_Sortie_RejectsInsufficientBalance_LeavingBalancesUnchanged()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.Add(new CaisseMovement
            {
                SalesSiteId = 1,
                MovementDate = DateTime.Now,
                Type = "ENTREE",
                Reason = "ENCAISSEMENT",
                Amount = 100m,
                IsDeleted = false,
                Status = "ACTIVE"
            });
            await _context.SaveChangesAsync();

            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "SORTIE",
                Reason = "REMISE_CENTRALE",
                Amount = 150m
            });

            Assert.False(res.IsSuccess);
            Assert.Equal(400, res.StatusCode);
            Assert.Equal("INSUFFICIENT_POS_BALANCE", res.ErrorCode);
            Assert.Equal(100m, await _caisseRepo.GetBalanceBySiteAsync(1));
            Assert.Equal(0m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());
        }

        [Fact]
        public async Task AddMovement_IdempotencyKey_ReturnsOriginalOnExactMatch_And409ConflictOnMismatch()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.Add(new CaisseMovement
            {
                SalesSiteId = 1,
                MovementDate = DateTime.Now,
                Type = "ENTREE",
                Reason = "ENCAISSEMENT",
                Amount = 500m,
                IsDeleted = false,
                Status = "ACTIVE"
            });
            await _context.SaveChangesAsync();

            const string key = "idem-test-001";
            var first = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "SORTIE",
                Reason = "DEPENSE_DIVERS",
                Amount = 50m,
                Notes = "Fournitures",
                Reference = "DEP-01",
                IdempotencyKey = key
            });
            Assert.True(first.IsSuccess);
            Assert.NotNull(first.Data);

            // Exact replay returns same ID without inserting a duplicate
            var replay = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "SORTIE",
                Reason = "DEPENSE_DIVERS",
                Amount = 50m,
                Notes = "Fournitures",
                Reference = "DEP-01",
                IdempotencyKey = key
            });
            Assert.True(replay.IsSuccess);
            Assert.Equal(first.Data!.Id, replay.Data!.Id);
            Assert.Equal(450m, await _caisseRepo.GetBalanceBySiteAsync(1));

            // Reusing key with different amount returns 409 Conflict
            var conflict = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "SORTIE",
                Reason = "DEPENSE_DIVERS",
                Amount = 75m,
                Notes = "Fournitures",
                Reference = "DEP-01",
                IdempotencyKey = key
            });
            Assert.False(conflict.IsSuccess);
            Assert.Equal(409, conflict.StatusCode);
            Assert.Equal("IDEMPOTENCY_KEY_CONFLICT", conflict.ErrorCode);
            Assert.Equal(450m, await _caisseRepo.GetBalanceBySiteAsync(1));
        }

        [Fact]
        public async Task AddMovement_Autre_SucceedsOnZeroSalesDay_NoDoubleCountingCap()
        {
            await SeedSitesAsync();

            var res = await _service.AddMovementAsync(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "AUTRE",
                Amount = 120m,
                Notes = "Remboursement frais exceptionnel"
            });

            Assert.True(res.IsSuccess);
            Assert.Equal(120m, await _caisseRepo.GetBalanceBySiteAsync(1));
        }

        [Fact]
        public async Task Controller_ReadsIdempotencyKeyHeader_AndReturns409OnConflict()
        {
            await SeedSitesAsync();
            var httpContext = new DefaultHttpContext
            {
                User = new System.Security.Claims.ClaimsPrincipal(
                    new System.Security.Claims.ClaimsIdentity(new[]
                    {
                        new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.NameIdentifier, "1"),
                        new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Role, "Admin"),
                        new System.Security.Claims.Claim("DefaultSiteId", "1")
                    }, "TestAuth"))
            };
            var controller = new CaisseController(_caisseRepo, _siteRepo, _service)
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = httpContext
                }
            };
            controller.Request.Headers["Idempotency-Key"] = "hdr-key-1";

            var first = await controller.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "AUTRE",
                Amount = 100m,
                Notes = "Justification"
            });
            Assert.IsType<OkObjectResult>(first.Result);

            var conflict = await controller.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "AUTRE",
                Amount = 200m,
                Notes = "Justification"
            });
            var statusResult = Assert.IsType<ObjectResult>(conflict.Result);
            Assert.Equal(409, statusResult.StatusCode);
        }

        [Fact]
        public void LockProvider_CanonicalOrdering_AlwaysPlacesPrincipaleBeforeSitesAscending()
        {
            var ordered = PostgresCaisseLockProvider.OrderLockKeysCanonically(new[]
            {
                "tenant_socobois:CAISSE_SITE:10",
                "tenant_socobois:CAISSE_SITE:2",
                "tenant_socobois:CAISSE_PRINCIPALE",
                "tenant_socobois:CAISSE_SITE:2"
            });

            Assert.Equal(
                new[]
                {
                    "tenant_socobois:CAISSE_PRINCIPALE",
                    "tenant_socobois:CAISSE_SITE:2",
                    "tenant_socobois:CAISSE_SITE:10"
                },
                ordered);
        }

        private sealed class RecordingLockProvider : ICaisseLockProvider
        {
            private readonly ICaisseLockProvider _inner;
            public List<IReadOnlyList<string>> AcquiredBatches { get; } = new();

            public RecordingLockProvider(ICaisseLockProvider inner)
            {
                _inner = inner;
            }

            public Task<IAsyncDisposable> AcquireLocksAsync(WoodAppContext context, IEnumerable<string> lockKeys, CancellationToken ct = default)
            {
                var ordered = PostgresCaisseLockProvider.OrderLockKeysCanonically(lockKeys);
                AcquiredBatches.Add(ordered);
                return _inner.AcquireLocksAsync(context, ordered, ct);
            }
        }
    }
}
