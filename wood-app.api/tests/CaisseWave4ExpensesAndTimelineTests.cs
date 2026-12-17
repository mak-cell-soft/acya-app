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
using ms.webapp.api.acya.Services;
using Xunit;

namespace ms.webapp.api.acya.tests
{
    public class CaisseWave4ExpensesAndTimelineTests : IDisposable
    {
        private readonly WoodAppContext _context;
        private readonly CaisseMovementRepository _caisseRepo;
        private readonly SalesSitesRepository _siteRepo;
        private readonly CaisseService _service;

        public CaisseWave4ExpensesAndTimelineTests()
        {
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: $"CaisseWave4_{Guid.NewGuid()}")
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

        private async Task SeedSitesAndUserAsync()
        {
            var person = new Person { Id = 10, Firstname = "Amine", Lastname = "Ben Salah", FullName = "Amine Ben Salah", IsDeleted = false };
            var user = new AppUser { Id = 1, Login = "amine", Email = "amine@socobois.tn", Persons = person, IdSalesSite = 1 };
            _context.Persons.Add(person);
            _context.AppUsers.Add(user);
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
            if (defaultSiteId.HasValue) claims.Add(new Claim("DefaultSiteId", defaultSiteId.Value.ToString()));
            if (caissePerms != null)
            {
                claims.Add(new Claim("Permissions", JsonSerializer.Serialize(new AppPermissionsMap { Caisse = caissePerms })));
            }

            return new CaisseController(_caisseRepo, _siteRepo, _service)
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext
                    {
                        User = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestJwt"))
                    }
                }
            };
        }

        [Fact]
        public async Task GetExpenses_ReturnsMultiDayHistory_DailyTotals_ExcludesReversedFromTotals_AndEnforcesRbac()
        {
            await SeedSitesAndUserAsync();
            var day1 = DateTime.Today.AddDays(-2);
            var day2 = DateTime.Today.AddDays(-1);

            _context.CaisseMovements.AddRange(
                new CaisseMovement { SalesSiteId = 1, MovementDate = day1.AddHours(9), Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 40m, Notes = "Café bureau", Status = "ACTIVE", CreatedByUserId = 1 },
                new CaisseMovement { SalesSiteId = 1, MovementDate = day1.AddHours(14), Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 60m, Notes = "Erreur saisie", Status = "REVERSED", ReversalReason = "Doublon", CreatedByUserId = 1 },
                new CaisseMovement { SalesSiteId = 1, MovementDate = day2.AddHours(10), Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 85.5m, Notes = "Carburant livraison", Status = "ACTIVE", CreatedByUserId = 1 },
                new CaisseMovement { SalesSiteId = 1, MovementDate = day2.AddHours(11), Type = "SORTIE", Reason = "REMISE_CENTRALE", Amount = 500m, Notes = "Remise", Status = "ACTIVE", CreatedByUserId = 1 },
                new CaisseMovement { SalesSiteId = 3, MovementDate = day2.AddHours(12), Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 999m, Notes = "Autre site", Status = "ACTIVE", CreatedByUserId = 1 }
            );
            await _context.SaveChangesAsync();

            // Unauthorized cashier without CanViewExpenseHistory -> 403
            var noPermUser = CreateControllerAs(2, "Seller", 1, new CaissePermissions { CanRead = true, CanViewExpenseHistory = false });
            Assert.Equal(403, Assert.IsType<ObjectResult>((await noPermUser.GetExpenses(1, fromDate: day1, toDate: day2)).Result).StatusCode);

            // Authorized user querying another site -> 403
            var site1Viewer = CreateControllerAs(2, "Seller", 1, new CaissePermissions { CanRead = true, CanViewExpenseHistory = true });
            Assert.Equal(403, Assert.IsType<ObjectResult>((await site1Viewer.GetExpenses(3, fromDate: day1, toDate: day2)).Result).StatusCode);

            // Authorized user querying own site across 2 days -> 200 OK with exact active totals & preserved reversed item
            var ok = Assert.IsType<OkObjectResult>((await site1Viewer.GetExpenses(1, fromDate: day1, toDate: day2)).Result);
            var payload = Assert.IsType<CaisseExpenseHistoryResponseDto>(ok.Value);

            Assert.Equal(3, payload.TotalCount);
            Assert.Equal(125.5m, payload.PeriodActiveTotal); // 40 + 85.5 (60 REVERSED excluded, 500 REMISE excluded, 999 site 3 excluded)
            Assert.Equal(2, payload.DailyTotals.Count);

            var day2Summary = Assert.Single(payload.DailyTotals, d => d.Date == day2.ToString("yyyy-MM-dd"));
            Assert.Equal(85.5m, day2Summary.ActiveTotal);
            Assert.Equal(1, day2Summary.ActiveCount);
            Assert.Equal(0, day2Summary.ReversedCount);

            var day1Summary = Assert.Single(payload.DailyTotals, d => d.Date == day1.ToString("yyyy-MM-dd"));
            Assert.Equal(40m, day1Summary.ActiveTotal);
            Assert.Equal(1, day1Summary.ActiveCount);
            Assert.Equal(1, day1Summary.ReversedCount);

            // Operator full name populated (never email)
            Assert.All(payload.Items, item => Assert.Equal("Amine Ben Salah", item.CreatedByUserName));
        }

        [Fact]
        public async Task GetMovements_FiltersDateBeforePagination_AndOrdersDeterministically()
        {
            await SeedSitesAndUserAsync();
            var oldDay = DateTime.Today.AddDays(-5);
            var today = DateTime.Today;

            // Seed 3 movements on oldDay and 120 newer movements on today
            for (int i = 1; i <= 3; i++)
            {
                _context.CaisseMovements.Add(new CaisseMovement
                {
                    SalesSiteId = 1,
                    MovementDate = oldDay.AddHours(8 + i),
                    Type = "ENTREE",
                    Reason = "ENCAISSEMENT",
                    Amount = 10m * i,
                    CreatedByUserId = 1,
                    Status = "ACTIVE"
                });
            }

            for (int i = 1; i <= 120; i++)
            {
                _context.CaisseMovements.Add(new CaisseMovement
                {
                    SalesSiteId = 1,
                    MovementDate = today.AddMinutes(i),
                    Type = "ENTREE",
                    Reason = "ENCAISSEMENT",
                    Amount = 5m,
                    CreatedByUserId = 1,
                    Status = "ACTIVE"
                });
            }
            await _context.SaveChangesAsync();

            var admin = CreateControllerAs(1, "Admin", 1);

            // Previously this returned 0 rows because Take(100) ran before date filtering!
            var oldDayRes = Assert.IsType<OkObjectResult>((await admin.GetMovements(1, count: 50, date: oldDay)).Result);
            var oldItems = Assert.IsAssignableFrom<IEnumerable<CaisseMovementDto>>(oldDayRes.Value).ToList();

            Assert.Equal(3, oldItems.Count);
            Assert.Equal(new[] { 30m, 20m, 10m }, oldItems.Select(x => x.Amount).ToArray());
            Assert.All(oldItems, x => Assert.Equal("Amine Ben Salah", x.CreatedByUserName));

            // Verify pagination on today's 120 movements
            var page2Res = Assert.IsType<OkObjectResult>((await admin.GetMovements(1, count: 50, date: today, page: 2)).Result);
            var page2Items = Assert.IsAssignableFrom<IEnumerable<CaisseMovementDto>>(page2Res.Value).ToList();
            Assert.Equal(50, page2Items.Count);
        }
    }
}
