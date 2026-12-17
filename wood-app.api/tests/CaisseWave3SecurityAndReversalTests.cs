using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Permissions;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.Interfaces;
using ms.webapp.api.acya.Services;
using Xunit;

namespace ms.webapp.api.acya.tests
{
    public class CaisseWave3SecurityAndReversalTests : IDisposable
    {
        private readonly WoodAppContext _context;
        private readonly CaisseMovementRepository _caisseRepo;
        private readonly SalesSitesRepository _siteRepo;
        private readonly CaisseService _service;

        public CaisseWave3SecurityAndReversalTests()
        {
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: $"CaisseWave3_{Guid.NewGuid()}")
                .Options;

            var tenantCtx = new TenantContext { IsEnabled = true, Slug = "socobois", SchemaName = "tenant_socobois" };
            _context = new WoodAppContext(options, tenantCtx);
            _caisseRepo = new CaisseMovementRepository(_context);
            _siteRepo = new SalesSitesRepository(_context);
            _service = new CaisseService(_context, _caisseRepo, _siteRepo, new PostgresCaisseLockProvider());
        }

        public void Dispose()
        {
            _context.Dispose();
        }

        private async Task SeedSitesAsync()
        {
            _context.SalesSites.AddRange(
                new SalesSite { Id = 1, Address = "Charguia I", IsForSale = true, CodePost = "2035", EnterpriseId = 1 },
                new SalesSite { Id = 3, Address = "Sidi Amor", IsForSale = true, CodePost = "2083", EnterpriseId = 1 }
            );
            await _context.SaveChangesAsync();
        }

        private CaisseController CreateControllerAs(int userId, string role, int? defaultSiteId, CaissePermissions? caissePerms = null)
        {
            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role)
            };

            if (defaultSiteId.HasValue)
            {
                claims.Add(new Claim("DefaultSiteId", defaultSiteId.Value.ToString()));
            }

            if (caissePerms != null)
            {
                var map = new AppPermissionsMap { Caisse = caissePerms };
                claims.Add(new Claim("Permissions", JsonSerializer.Serialize(map)));
            }

            var httpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestJwt"))
            };

            return new CaisseController(_caisseRepo, _siteRepo, _service)
            {
                ControllerContext = new ControllerContext { HttpContext = httpContext }
            };
        }

        [Fact]
        public async Task Cashier_WithoutSensitivePermissions_IsDeniedApprovisionnementInitAutreAndReverse()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.AddRange(
                new CaisseMovement { Id = 10, SalesSiteId = 1, MovementDate = DateTime.Now, Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 1000m, Status = "ACTIVE" },
                new CaisseMovement { Id = 11, SalesSiteId = 1, MovementDate = DateTime.Now, Type = "SORTIE", Reason = "REMISE_CENTRALE", Amount = 500m, Status = "ACTIVE" }
            );
            await _context.SaveChangesAsync();

            var cashier = CreateControllerAs(userId: 7, role: "Seller", defaultSiteId: 1, caissePerms: new CaissePermissions
            {
                CanRead = true,
                CanRemiseCentrale = true,
                CanDepenseDivers = true
            });

            // Allowed: DEPENSE_DIVERS on own site
            var depRes = await cashier.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1, Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 25m, Notes = "Fournitures"
            });
            Assert.IsType<OkObjectResult>(depRes.Result);

            // Denied: APPROVISIONNEMENT
            var approRes = await cashier.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1, Type = "ENTREE", Reason = "APPROVISIONNEMENT", Amount = 100m
            });
            Assert.Equal(403, Assert.IsType<ObjectResult>(approRes.Result).StatusCode);

            // Denied: SOLDE_INITIAL
            var initRes = await cashier.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1, Type = "ENTREE", Reason = "SOLDE_INITIAL", Amount = 100m
            });
            Assert.Equal(403, Assert.IsType<ObjectResult>(initRes.Result).StatusCode);

            // Denied: AUTRE
            var autreRes = await cashier.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1, Type = "ENTREE", Reason = "AUTRE", Amount = 100m, Notes = "Justif"
            });
            Assert.Equal(403, Assert.IsType<ObjectResult>(autreRes.Result).StatusCode);

            // Denied: Reverse
            var revRes = await cashier.ReverseMovement(11, new ReverseCaisseMovementDto { Reason = "Test" });
            Assert.Equal(403, Assert.IsType<ObjectResult>(revRes.Result).StatusCode);

            // Denied: Central balance & all balances
            Assert.Equal(403, Assert.IsType<ObjectResult>((await cashier.GetCaissePrincipaleBalance()).Result).StatusCode);
            Assert.Equal(403, Assert.IsType<ObjectResult>((await cashier.GetAllBalances()).Result).StatusCode);
        }

        [Fact]
        public async Task NonAdmin_AccessingAnotherSite_IsDenied403_OnReadWriteAndReverse()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.Add(new CaisseMovement
            {
                Id = 20, SalesSiteId = 3, MovementDate = DateTime.Now, Type = "ENTREE", Reason = "AUTRE", Amount = 200m, Notes = "Init", Status = "ACTIVE"
            });
            await _context.SaveChangesAsync();

            var site1User = CreateControllerAs(userId: 12, role: "Seller", defaultSiteId: 1, caissePerms: new CaissePermissions
            {
                CanRead = true, CanRemiseCentrale = true, CanDepenseDivers = true, CanReverse = true
            });

            Assert.Equal(403, Assert.IsType<ObjectResult>((await site1User.GetBalance(3)).Result).StatusCode);
            Assert.Equal(403, Assert.IsType<ObjectResult>((await site1User.GetMovements(3)).Result).StatusCode);
            Assert.Equal(403, Assert.IsType<ObjectResult>((await site1User.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 3, Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 10m, Notes = "Cross site"
            })).Result).StatusCode);
            Assert.Equal(403, Assert.IsType<ObjectResult>((await site1User.ReverseMovement(20, new ReverseCaisseMovementDto { Reason = "Cross site reverse" })).Result).StatusCode);

            // Multi-site Admin succeeds on Site 3
            var admin = CreateControllerAs(userId: 1, role: "Admin", defaultSiteId: 1);
            Assert.IsType<OkObjectResult>((await admin.GetBalance(3)).Result);
        }

        [Fact]
        public async Task CreatedByUserId_IsDerivedExclusivelyFromJwt_IgnoringSpoofedDtoValue()
        {
            await SeedSitesAsync();
            var admin = CreateControllerAs(userId: 42, role: "Admin", defaultSiteId: 1);

            var res = await admin.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1,
                Type = "ENTREE",
                Reason = "AUTRE",
                Amount = 150m,
                Notes = "Test JWT identity",
                CreatedByUserId = 999 // Spoofed client value must be ignored
            });

            Assert.IsType<OkObjectResult>(res.Result);
            var saved = await _context.CaisseMovements.SingleAsync();
            Assert.Equal(42, saved.CreatedByUserId);
        }

        [Fact]
        public async Task DeleteMovement_IsPermanentlyDisabled_Returning405AndPreservingRow()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.Add(new CaisseMovement
            {
                Id = 30, SalesSiteId = 1, MovementDate = DateTime.Now, Type = "ENTREE", Reason = "AUTRE", Amount = 100m, Notes = "Keep me", Status = "ACTIVE"
            });
            await _context.SaveChangesAsync();

            var admin = CreateControllerAs(userId: 1, role: "Admin", defaultSiteId: 1);
            var delRes = admin.DeleteMovement(30);
            var objRes = Assert.IsType<ObjectResult>(delRes);
            Assert.Equal(405, objRes.StatusCode);

            Assert.NotNull(await _context.CaisseMovements.FindAsync(30));
        }

        [Fact]
        public async Task ReverseMovement_PairedApprovisionnement_ReversesBothLegsAtomically_AndRestoresExactBalances()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.AddRange(
                new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-2), Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 1000m, Status = "ACTIVE" },
                new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-1), Type = "SORTIE", Reason = "REMISE_CENTRALE", Amount = 800m, Status = "ACTIVE" }
            );
            await _context.SaveChangesAsync();

            var admin = CreateControllerAs(userId: 5, role: "Admin", defaultSiteId: 1);

            // Create paired APPROVISIONNEMENT of 300 TND: POS 200 -> 500, Central 800 -> 500
            var createOk = Assert.IsType<OkObjectResult>((await admin.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1, Type = "ENTREE", Reason = "APPROVISIONNEMENT", Amount = 300m
            })).Result);
            var posDto = Assert.IsType<CaisseMovementDto>(createOk.Value);

            Assert.Equal(500m, await _caisseRepo.GetBalanceBySiteAsync(1));
            Assert.Equal(500m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());

            // Reverse the paired transfer via the POS leg ID
            var revOk = Assert.IsType<OkObjectResult>((await admin.ReverseMovement(posDto.Id, new ReverseCaisseMovementDto
            {
                Reason = "Erreur de montant sur approvisionnement"
            })).Result);
            var counters = Assert.IsAssignableFrom<IReadOnlyList<CaisseMovementDto>>(revOk.Value);
            Assert.Equal(2, counters.Count);
            Assert.All(counters, c => Assert.Equal(posDto.TransferGroupId, c.TransferGroupId));

            // Both original legs preserved & marked REVERSED; balances exactly restored to 200 (POS) & 800 (Central)
            Assert.Equal(200m, await _caisseRepo.GetBalanceBySiteAsync(1));
            Assert.Equal(800m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());

            var originals = await _context.CaisseMovements
                .Where(m => m.TransferGroupId == posDto.TransferGroupId && m.ReversalOfMovementId == null)
                .ToListAsync();
            Assert.Equal(2, originals.Count);
            Assert.All(originals, o =>
            {
                Assert.Equal("REVERSED", o.Status);
                Assert.Equal(5, o.ReversedByUserId);
                Assert.False(o.IsDeleted);
            });

            // Duplicate reversal must return 409 Conflict
            var dupRev = await admin.ReverseMovement(posDto.Id, new ReverseCaisseMovementDto { Reason = "Double annulation" });
            Assert.Equal(409, Assert.IsType<ObjectResult>(dupRev.Result).StatusCode);
        }

        [Fact]
        public async Task ReverseMovement_RemiseCentrale_ChecksCentralBalance_AndRestoresBothRegisters()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.Add(new CaisseMovement
            {
                SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-2), Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 1000m, Status = "ACTIVE"
            });
            await _context.SaveChangesAsync();

            var admin = CreateControllerAs(userId: 1, role: "Admin", defaultSiteId: 1);
            var remOk = Assert.IsType<OkObjectResult>((await admin.AddMovement(new CreateCaisseMovementDto
            {
                SalesSiteId = 1, Type = "SORTIE", Reason = "REMISE_CENTRALE", Amount = 600m
            })).Result);
            var remDto = Assert.IsType<CaisseMovementDto>(remOk.Value);

            Assert.Equal(400m, await _caisseRepo.GetBalanceBySiteAsync(1));
            Assert.Equal(600m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());

            // Reverse REMISE_CENTRALE -> POS returns to 1000, Central returns to 0
            var revOk = Assert.IsType<OkObjectResult>((await admin.ReverseMovement(remDto.Id, new ReverseCaisseMovementDto
            {
                Reason = "Remise annulée"
            })).Result);
            Assert.NotNull(revOk.Value);

            Assert.Equal(1000m, await _caisseRepo.GetBalanceBySiteAsync(1));
            Assert.Equal(0m, await _caisseRepo.GetCaissePrincipaleBalanceAsync());
        }

        [Fact]
        public async Task ReverseMovement_RejectsClosedAccountingPeriod_AndPaymentLinkedMovements()
        {
            await SeedSitesAsync();
            _context.CaisseMovements.AddRange(
                new CaisseMovement { Id = 50, SalesSiteId = 1, MovementDate = new DateTime(DateTime.Today.Year - 1, 12, 15), Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 30m, Notes = "Ancien exercice", Status = "ACTIVE" },
                new CaisseMovement { Id = 51, SalesSiteId = 1, MovementDate = DateTime.Now, Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 100m, PaymentId = 777, Status = "ACTIVE" }
            );
            await _context.SaveChangesAsync();

            var admin = CreateControllerAs(userId: 1, role: "Admin", defaultSiteId: 1);

            var closedRes = await admin.ReverseMovement(50, new ReverseCaisseMovementDto { Reason = "Correction tardive" });
            var closedObj = Assert.IsType<ObjectResult>(closedRes.Result);
            Assert.Equal(400, closedObj.StatusCode);

            var payLinkedRes = await admin.ReverseMovement(51, new ReverseCaisseMovementDto { Reason = "Test" });
            var payLinkedObj = Assert.IsType<ObjectResult>(payLinkedRes.Result);
            Assert.Equal(400, payLinkedObj.StatusCode);
        }
    }
}
