using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Update;
using Moq;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.Categories;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.DTOs.Config;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Configurations.Audit;
using ms.webapp.api.acya.infrastructure.Repositories;
using Xunit;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.tests
{
    public class MerchandiseSettingsTests
    {
        private static WoodAppContext CreateContext(
            string dbName,
            string tenantSlug = "socobois",
            IHttpContextAccessor? httpContextAccessor = null)
        {
            var optionsBuilder = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: dbName)
                .ConfigureWarnings(x => x.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning));

            if (httpContextAccessor != null)
            {
                optionsBuilder.AddInterceptors(new AuditTrailInterceptor(httpContextAccessor));
            }

            var tenantContext = new TenantContext
            {
                IsEnabled = true,
                Slug = tenantSlug,
                SchemaName = $"tenant_{tenantSlug}"
            };

            return new WoodAppContext(optionsBuilder.Options, tenantContext);
        }

        private static ClaimsPrincipal CreatePrincipal(int userId, string role = "Admin", string name = "admin.user")
        {
            return new ClaimsPrincipal(new ClaimsIdentity(new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role),
                new Claim(ClaimTypes.Name, name)
            }, "TestAuth"));
        }

        private static MerchandiseController CreateMerchandiseController(WoodAppContext context, ClaimsPrincipal? principal = null)
        {
            var merchRepo = new MerchandiseRepository(context);
            var articleRepo = new ArticleRepository(context);
            var controller = new MerchandiseController(merchRepo, articleRepo)
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext
                    {
                        User = principal ?? CreatePrincipal(42, "Admin")
                    }
                }
            };
            return controller;
        }

        private static async Task SeedCatalogAsync(WoodAppContext context)
        {
            var admin = new AppUser { Id = 42, Login = "admin", Email = "admin@acya.site", IsActive = true };
            var catBois = new Parent { Id = 1, Reference = "BOIS", Description = "Bois & Dérivés" };
            var catFer = new Parent { Id = 2, Reference = "FER", Description = "Ferraille & Acier" };
            var sub1 = new FirstChild { Id = 1, Reference = "SAP", Description = "Sapin", IdParent = 1 };
            var sub2 = new FirstChild { Id = 2, Reference = "FER", Description = "Fer Rond", IdParent = 2 };
            var site1 = new SalesSite { Id = 1, Address = "Dépôt Nord", Gouvernorate = "Tunis" };
            var site2 = new SalesSite { Id = 2, Address = "Dépôt Sud", Gouvernorate = "Sousse" };

            var artWood = new Article
            {
                Id = 10, Reference = "BOIS-SAP-01", Description = "Sapin Rouge 38x115",
                IsWood = true, Type = ArticleType.Merchandise, Unit = "M3",
                ParentId = 1, FirstChildId = 1, TvaId = 1
            };
            var artIron = new Article
            {
                Id = 20, Reference = "FER-12", Description = "Fer à béton 12mm",
                IsWood = false, Type = ArticleType.Merchandise, Unit = "U",
                ParentId = 2, FirstChildId = 2, TvaId = 1
            };
            var artService = new Article
            {
                Id = 30, Reference = "SRV-COUPE", Description = "Prestation de découpe",
                IsWood = false, Type = ArticleType.Service, Unit = "FORFAIT",
                ParentId = 2, FirstChildId = 2, TvaId = 1
            };

            var m1 = new Merchandise
            {
                Id = 101, ArticleId = 10, PackageReference = "BR-2601-1", Description = "Lot Sapin A",
                IsInvoicible = true, AllowNegativStock = false, IsDeleted = false, UpdatedById = 42
            };
            var m2 = new Merchandise
            {
                Id = 102, ArticleId = 20, PackageReference = "FER-2601-1", Description = "Lot Fer B",
                IsInvoicible = false, AllowNegativStock = true, IsDeleted = false, UpdatedById = 42
            };
            var m3 = new Merchandise
            {
                Id = 103, ArticleId = 30, PackageReference = "SERVICE", Description = "Découpe atelier",
                IsInvoicible = true, AllowNegativStock = true, IsDeleted = false, UpdatedById = 42
            };
            var mDeleted = new Merchandise
            {
                Id = 104, ArticleId = 20, PackageReference = "OLD-DEL", Description = "Archivé",
                IsInvoicible = false, AllowNegativStock = false, IsDeleted = true, UpdatedById = 42
            };

            var s1 = new Stock { Id = 1, MerchandiseId = 101, SalesSiteId = 1, Quantity = 12.5, UpdatedById = 42 };
            var s2 = new Stock { Id = 2, MerchandiseId = 101, SalesSiteId = 2, Quantity = 7.5, UpdatedById = 42 };
            var s3 = new Stock { Id = 3, MerchandiseId = 102, SalesSiteId = 1, Quantity = 50, UpdatedById = 42 };

            context.AppUsers.Add(admin);
            context.Parents.AddRange(catBois, catFer);
            context.FirstChildren.AddRange(sub1, sub2);
            context.SalesSites.AddRange(site1, site2);
            context.Articles.AddRange(artWood, artIron, artService);
            context.Merchandises.AddRange(m1, m2, m3, mDeleted);
            context.Stocks.AddRange(s1, s2, s3);
            await context.SaveChangesAsync();
        }

        [Fact]
        public async Task GetPagedForSettings_ReturnsPaginatedFilteredResultsAndTenantWideSummary()
        {
            await using var context = CreateContext(Guid.NewGuid().ToString());
            await SeedCatalogAsync(context);
            var controller = CreateMerchandiseController(context);

            // 1. Unfiltered page 1, pageSize 2 (excludes soft-deleted m4 -> 3 active items)
            var page1Result = await controller.GetPagedForSettings(new MerchandiseSettingsQueryDto { Page = 1, PageSize = 2 });
            var ok1 = Assert.IsType<OkObjectResult>(page1Result.Result);
            var payload1 = Assert.IsType<PagedMerchandiseSettingsDto>(ok1.Value);

            Assert.Equal(3, payload1.TotalCount);
            Assert.Equal(2, payload1.Items.Count);
            Assert.Equal(1, payload1.Page);
            Assert.Equal(2, payload1.PageSize);
            Assert.Equal(3, payload1.Summary.Total);
            Assert.Equal(2, payload1.Summary.InvoicibleCount);
            Assert.Equal(1, payload1.Summary.NonInvoicibleCount);
            Assert.Equal(2, payload1.Summary.NegativeStockAllowedCount);

            // Verify stock aggregation across 2 sites for m1 (12.5 + 7.5 = 20)
            var sapin = payload1.Items.First(i => i.Id == 101);
            Assert.Equal(20.0, sapin.TotalStockQuantity);
            Assert.Equal("Bois & Dérivés", sapin.CategoryName);
            Assert.True(sapin.IsWood);
            Assert.False(sapin.IsService);

            // 2. Search + boolean + category filters
            var filteredResult = await controller.GetPagedForSettings(new MerchandiseSettingsQueryDto
            {
                Search = "fer",
                CategoryId = 2,
                IsWood = false,
                IsInvoicible = false,
                AllowNegativStock = true
            });
            var okFiltered = Assert.IsType<OkObjectResult>(filteredResult.Result);
            var filteredPayload = Assert.IsType<PagedMerchandiseSettingsDto>(okFiltered.Value);

            Assert.Equal(1, filteredPayload.TotalCount);
            var onlyItem = Assert.Single(filteredPayload.Items);
            Assert.Equal(102, onlyItem.Id);
            Assert.Equal(50.0, onlyItem.TotalStockQuantity);
            // Summary remains tenant-wide
            Assert.Equal(3, filteredPayload.Summary.Total);
        }

        [Fact]
        public async Task UpdateFlags_ValidRequest_PersistsFlagsUsesJwtUserIdAndWritesAuditLog()
        {
            var principal = CreatePrincipal(77, "Admin", "admin.audit");
            var httpAccessorMock = new Mock<IHttpContextAccessor>();
            httpAccessorMock.Setup(a => a.HttpContext).Returns(new DefaultHttpContext { User = principal });

            await using var context = CreateContext(Guid.NewGuid().ToString(), "socofeb", httpAccessorMock.Object);
            await SeedCatalogAsync(context);
            var controller = CreateMerchandiseController(context, principal);

            var result = await controller.UpdateFlags(102, new UpdateMerchandiseFlagsDto
            {
                IsInvoicible = true,
                AllowNegativStock = false
            });

            var ok = Assert.IsType<OkObjectResult>(result.Result);
            var updatedDto = Assert.IsType<MerchandiseSettingsItemDto>(ok.Value);
            Assert.True(updatedDto.IsInvoicible);
            Assert.False(updatedDto.AllowNegativStock);
            Assert.Equal(77, updatedDto.UpdatedById);

            var dbMerch = await context.Merchandises.FindAsync(102);
            Assert.NotNull(dbMerch);
            Assert.True(dbMerch!.IsInvoicible);
            Assert.False(dbMerch.AllowNegativStock);
            Assert.Equal(77, dbMerch.UpdatedById);

            // Audit trail verification
            var auditLogs = await context.AuditLogs
                .Where(l => l.TableName == "tbl_merchandise" && l.Action == "Update")
                .ToListAsync();
            var log = Assert.Single(auditLogs);
            Assert.Equal(77, log.UserId);
            Assert.Contains("IsInvoicible", log.ChangedColumns ?? string.Empty);
            Assert.Contains("AllowNegativStock", log.ChangedColumns ?? string.Empty);
        }

        [Fact]
        public async Task UpdateFlags_RejectsServiceArticleDisablingFlags_AndMissingJwtOrMissingEntity()
        {
            await using var context = CreateContext(Guid.NewGuid().ToString());
            await SeedCatalogAsync(context);
            var controller = CreateMerchandiseController(context);

            // Service article restriction
            var serviceRes = await controller.UpdateFlags(103, new UpdateMerchandiseFlagsDto { IsInvoicible = false });
            Assert.IsType<BadRequestObjectResult>(serviceRes.Result);

            var serviceNegRes = await controller.UpdateFlags(103, new UpdateMerchandiseFlagsDto { AllowNegativStock = false });
            Assert.IsType<BadRequestObjectResult>(serviceNegRes.Result);

            // Service entity remained untouched
            var dbService = await context.Merchandises.FindAsync(103);
            Assert.True(dbService!.IsInvoicible);
            Assert.True(dbService.AllowNegativStock);

            // Deleted / nonexistent ID -> 404
            var notFoundRes = await controller.UpdateFlags(104, new UpdateMerchandiseFlagsDto { IsInvoicible = true });
            Assert.IsType<NotFoundObjectResult>(notFoundRes.Result);

            // Empty payload -> 400
            var emptyRes = await controller.UpdateFlags(101, new UpdateMerchandiseFlagsDto());
            Assert.IsType<BadRequestObjectResult>(emptyRes.Result);

            // Missing JWT NameIdentifier claim -> 401
            var unauthController = CreateMerchandiseController(context, new ClaimsPrincipal(new ClaimsIdentity()));
            var unauthRes = await unauthController.UpdateFlags(101, new UpdateMerchandiseFlagsDto { IsInvoicible = false });
            Assert.IsType<UnauthorizedObjectResult>(unauthRes.Result);
        }

        [Fact]
        public async Task BulkUpdateFlags_UpdatesNonServiceItemsSkipsServicesAndWritesAuditLogs()
        {
            var principal = CreatePrincipal(88, "SuperAdmin", "superadmin");
            var httpAccessorMock = new Mock<IHttpContextAccessor>();
            httpAccessorMock.Setup(a => a.HttpContext).Returns(new DefaultHttpContext { User = principal });

            await using var context = CreateContext(Guid.NewGuid().ToString(), "socofeb", httpAccessorMock.Object);
            await SeedCatalogAsync(context);
            var controller = CreateMerchandiseController(context, principal);

            var result = await controller.BulkUpdateFlags(new BulkUpdateMerchandiseFlagsDto
            {
                MerchandiseIds = new List<int> { 101, 102, 103, 9999 },
                IsInvoicible = false
            });

            var ok = Assert.IsType<OkObjectResult>(result.Result);
            var summary = Assert.IsType<BulkUpdateMerchandiseFlagsResultDto>(ok.Value);

            Assert.Equal(2, summary.UpdatedCount);
            Assert.Equal(1, summary.SkippedServiceCount);
            Assert.Equal(1, summary.NotFoundCount);

            Assert.False((await context.Merchandises.FindAsync(101))!.IsInvoicible);
            Assert.False((await context.Merchandises.FindAsync(102))!.IsInvoicible);
            Assert.True((await context.Merchandises.FindAsync(103))!.IsInvoicible); // Service skipped
            Assert.Equal(88, (await context.Merchandises.FindAsync(101))!.UpdatedById);

            // Audit logs created for modified records
            var updateLogs = await context.AuditLogs
                .Where(l => l.TableName == "tbl_merchandise" && l.Action == "Update")
                .ToListAsync();
            Assert.NotEmpty(updateLogs);
            Assert.All(updateLogs, l => Assert.Equal(88, l.UserId));
        }

        [Fact]
        public void MerchandiseController_SettingsEndpoints_RequireAdminOrSuperAdminRole()
        {
            var controllerType = typeof(MerchandiseController);
            var methods = new[]
            {
                nameof(MerchandiseController.GetPagedForSettings),
                nameof(MerchandiseController.UpdateFlags),
                nameof(MerchandiseController.BulkUpdateFlags)
            };

            foreach (var methodName in methods)
            {
                var method = controllerType.GetMethod(methodName);
                Assert.NotNull(method);
                var authAttr = method!.GetCustomAttribute<AuthorizeAttribute>();
                Assert.NotNull(authAttr);
                Assert.Equal("Admin,SuperAdmin", authAttr!.Roles);
            }
        }

        [Fact]
        public async Task MultiTenantIsolation_UpdatingFlagsInTenantA_DoesNotAffectTenantB()
        {
            await using var contextTenantA = CreateContext($"tenantA_{Guid.NewGuid()}", "tenant_a");
            await using var contextTenantB = CreateContext($"tenantB_{Guid.NewGuid()}", "tenant_b");
            await SeedCatalogAsync(contextTenantA);
            await SeedCatalogAsync(contextTenantB);

            var controllerA = CreateMerchandiseController(contextTenantA, CreatePrincipal(10, "Admin"));
            var controllerB = CreateMerchandiseController(contextTenantB, CreatePrincipal(20, "Admin"));

            // Mutate ID 101 in Tenant A
            var resA = await controllerA.UpdateFlags(101, new UpdateMerchandiseFlagsDto
            {
                IsInvoicible = false,
                AllowNegativStock = true
            });
            Assert.IsType<OkObjectResult>(resA.Result);

            // Verify Tenant A updated, Tenant B completely unaffected
            var merchA = await contextTenantA.Merchandises.FindAsync(101);
            var merchB = await contextTenantB.Merchandises.FindAsync(101);
            Assert.False(merchA!.IsInvoicible);
            Assert.True(merchA.AllowNegativStock);
            Assert.True(merchB!.IsInvoicible);
            Assert.False(merchB.AllowNegativStock);

            // Verify querying Tenant B reflects unchanged summary
            var listB = await controllerB.GetPagedForSettings(new MerchandiseSettingsQueryDto());
            var payloadB = Assert.IsType<PagedMerchandiseSettingsDto>(Assert.IsType<OkObjectResult>(listB.Result).Value);
            Assert.Equal(2, payloadB.Summary.InvoicibleCount);
        }

        [Fact]
        public async Task DocumentController_AddAndUpdate_SalesBL_PreserveExistingMerchandiseFlags()
        {
            await using var context = CreateContext(Guid.NewGuid().ToString());
            await SeedCatalogAsync(context);

            var customer = new CounterPart
            {
                Id = 50, Type = CounterPartType.Customer, Name = "Client Test", IsDeleted = false
            };
            context.CounterParts.Add(customer);
            await context.SaveChangesAsync();

            var docMerchRepo = new DocumentMerchandiseRepository(context);
            var stockRepo = new StockRepository(context, docMerchRepo);
            var merchRepo = new MerchandiseRepository(context);
            var docRepo = new DocumentRepository(context, stockRepo);

            var docController = new DocumentController(
                docRepo,
                merchRepo,
                stockRepo,
                context,
                new Mock<IAccountService>().Object,
                new Mock<IBalanceService>().Object,
                new Mock<IApprovalService>().Object,
                new Mock<IPdfGenerationService>().Object,
                new Mock<IAppNotificationService>().Object,
                new Mock<IEmailService>().Object
            )
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext { User = CreatePrincipal(42, "Admin") }
                }
            };

            // Merchandise 101 starts with IsInvoicible = true, AllowNegativStock = false
            // Sales BL DTO tries to send inverted flags (isinvoicible = false, allownegativstock = true)
            var createDto = new DocumentDto
            {
                type = DocumentTypes.customerDeliveryNote,
                docnumber = "BL-FLAG-001",
                counterpart = new CounterPartDto { id = 50 },
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 42,
                creationdate = DateTime.UtcNow,
                updatedate = DateTime.UtcNow,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        id = 101,
                        packagereference = "BR-2601-1",
                        description = "Client Attempted Overwrite",
                        isinvoicible = false,
                        allownegativstock = true,
                        quantity = 2,
                        unit_price_ht = 100,
                        cost_ht = 200,
                        cost_net_ht = 200,
                        tva_value = 38,
                        cost_ttc = 238,
                        article = new ArticleDto { id = 10, reference = "BOIS-SAP-01", iswood = false }
                    }
                }
            };

            var addResult = await docController.Add(createDto);
            Assert.IsType<OkObjectResult>(addResult);
            var createdDoc = await context.Documents.AsNoTracking().FirstOrDefaultAsync(d => d.Type == DocumentTypes.customerDeliveryNote);
            Assert.NotNull(createdDoc);
            var createdDocId = createdDoc!.Id;

            var afterAddMerch = await context.Merchandises.AsNoTracking().FirstAsync(m => m.Id == 101);
            Assert.True(afterAddMerch.IsInvoicible);
            Assert.False(afterAddMerch.AllowNegativStock);
            Assert.Equal("Lot Sapin A", afterAddMerch.Description);

            // Now edit the sales BL via Update with attempted flag overwrite
            var updateDto = new DocumentDto
            {
                id = createdDocId,
                type = DocumentTypes.customerDeliveryNote,
                docnumber = "BL-FLAG-001",
                counterpart = new CounterPartDto { id = 50 },
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 42,
                creationdate = DateTime.UtcNow,
                updatedate = DateTime.UtcNow,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        id = 101,
                        packagereference = "BR-2601-1",
                        description = "Client Attempted Update Overwrite",
                        isinvoicible = false,
                        allownegativstock = true,
                        quantity = 3,
                        unit_price_ht = 100,
                        cost_ht = 300,
                        cost_net_ht = 300,
                        tva_value = 57,
                        cost_ttc = 357,
                        article = new ArticleDto { id = 10, reference = "BOIS-SAP-01", iswood = false }
                    }
                }
            };

            var updateResult = await docController.Update(createdDocId, updateDto);
            Assert.IsType<OkObjectResult>(updateResult);

            var afterUpdateMerch = await context.Merchandises.AsNoTracking().FirstAsync(m => m.Id == 101);
            Assert.True(afterUpdateMerch.IsInvoicible);
            Assert.False(afterUpdateMerch.AllowNegativStock);
            Assert.Equal("Lot Sapin A", afterUpdateMerch.Description);
        }

        [Fact]
        public async Task InventoryController_CreateAndUpdateInventory_InitializesNewMerchandiseFlagsSafely()
        {
            await using var context = CreateContext(Guid.NewGuid().ToString());
            await SeedCatalogAsync(context);

            var docMerchRepo = new DocumentMerchandiseRepository(context);
            var stockRepo = new StockRepository(context, docMerchRepo);
            var merchRepo = new MerchandiseRepository(context);
            var docRepo = new DocumentRepository(context, stockRepo);

            var invController = new InventoryController(context, docRepo, merchRepo)
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext { User = CreatePrincipal(42, "Admin") }
                }
            };

            // 1. CreateInventory creates brand-new Merchandise -> must default IsInvoicible = true, AllowNegativStock = false
            var createInvDto = new DocumentDto
            {
                type = DocumentTypes.inventory,
                docnumber = "INV-TEST-001",
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 42,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        packagereference = "NEW-INV-PKG-1",
                        description = "Nouveau colis inventaire",
                        quantity = 15,
                        article = new ArticleDto { id = 20, reference = "FER-12" }
                    }
                }
            };

            var createRes = await invController.AddInventory(createInvDto);
            Assert.IsType<OkObjectResult>(createRes);
            var createdInv = await context.Documents.FirstOrDefaultAsync(d => d.Type == DocumentTypes.inventory);
            Assert.NotNull(createdInv);
            var createdInvId = createdInv!.Id;

            var createdMerch = await context.Merchandises.FirstOrDefaultAsync(m => m.PackageReference == "NEW-INV-PKG-1");
            Assert.NotNull(createdMerch);
            Assert.True(createdMerch!.IsInvoicible);
            Assert.False(createdMerch.AllowNegativStock);

            // 2. UpdateInventory creates another brand-new Merchandise -> must also default IsInvoicible = true, AllowNegativStock = false
            var updateInvDto = new DocumentDto
            {
                id = createdInvId,
                type = DocumentTypes.inventory,
                docnumber = "INV-TEST-001",
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 42,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        packagereference = "NEW-INV-PKG-2",
                        description = "Deuxième colis inventaire",
                        quantity = 8,
                        article = new ArticleDto { id = 20, reference = "FER-12" }
                    }
                }
            };

            var updateRes = await invController.UpdateInventory(createdInvId, updateInvDto);
            Assert.IsType<OkObjectResult>(updateRes);

            var updatedMerch = await context.Merchandises.FirstOrDefaultAsync(m => m.PackageReference == "NEW-INV-PKG-2");
            Assert.NotNull(updatedMerch);
            Assert.True(updatedMerch!.IsInvoicible);
            Assert.False(updatedMerch.AllowNegativStock);
        }

        [Fact]
        public void MigrationV047_AndBaselineSql_AreIdempotentAndNeverMutateHistoricalFlags()
        {
            var repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", ".."));
            var v047Path = Path.Combine(repoRoot, "db", "wood", "v0.47", "01_merchandise_flags_defaults_and_index.sql");
            var baselinePath = Path.Combine(repoRoot, "db", "FullDb_Migration", "full_migration.sql");

            Assert.True(File.Exists(v047Path), $"Missing v0.47 migration at {v047Path}");
            Assert.True(File.Exists(baselinePath), $"Missing baseline SQL at {baselinePath}");

            var v047Sql = File.ReadAllText(v047Path);
            Assert.Contains("ALTER COLUMN isinvoicible SET DEFAULT TRUE", v047Sql);
            Assert.Contains("ALTER COLUMN allownegativstock SET DEFAULT FALSE", v047Sql);
            Assert.Contains("CREATE INDEX IF NOT EXISTS idx_tbl_merchandise_settings_flags", v047Sql);
            Assert.Contains("schema_name LIKE 'tenant_%' OR schema_name = 'public'", v047Sql);
            // Critical D1 guarantee: ZERO UPDATE statements (never touch existing FALSE rows or backfill NULLs)
            Assert.DoesNotContain("UPDATE ", v047Sql, StringComparison.OrdinalIgnoreCase);

            var baselineSql = File.ReadAllText(baselinePath);
            Assert.Contains("isinvoicible boolean NOT NULL DEFAULT true", baselineSql);
            Assert.Contains("allownegativstock boolean NOT NULL DEFAULT false", baselineSql);
            Assert.Contains("idx_tbl_merchandise_settings_flags", baselineSql);
        }

        [Fact]
        public void MerchandiseIsInvoicible_NpgsqlModelAndInsertSql_ExplicitlyWritesFalseAndPreservesDbDefaultTrue()
        {
            // F-01 regression test: Use real Npgsql provider (without opening a DB connection)
            // to verify actual PostgreSQL INSERT SQL generation and DDL default metadata.
            var npgsqlOptions = new DbContextOptionsBuilder<WoodAppContext>()
                .UseNpgsql("Host=127.0.0.1;Port=5432;Database=sql_gen_only;Username=postgres;Password=unused")
                .ReplaceService<IModelCacheKeyFactory, TenantModelCacheKeyFactory>()
                .Options;

            var tenantContext = new TenantContext
            {
                IsEnabled = true,
                Slug = "socobois",
                SchemaName = "tenant_socobois"
            };

            using var npgsqlContext = new WoodAppContext(npgsqlOptions, tenantContext);

            // 1. Assert EF Core metadata: ValueGenerated.Never + DB DefaultValue(true) preserved
            var entityType = npgsqlContext.Model.FindEntityType(typeof(Merchandise));
            Assert.NotNull(entityType);
            var isInvoicibleProp = entityType!.FindProperty(nameof(Merchandise.IsInvoicible));
            Assert.NotNull(isInvoicibleProp);
            Assert.Equal(ValueGenerated.Never, isInvoicibleProp!.ValueGenerated);
            Assert.Equal(true, isInvoicibleProp.GetDefaultValue());
            Assert.Equal(PropertySaveBehavior.Save, isInvoicibleProp.GetBeforeSaveBehavior());

            // 2. Assert PostgreSQL DDL still emits DEFAULT TRUE for direct SQL INSERTs omitting isinvoicible
            var createScript = npgsqlContext.Database.GenerateCreateScript();
            Assert.Contains("isinvoicible boolean NOT NULL DEFAULT TRUE", createScript);
            Assert.Contains("allownegativstock boolean NOT NULL DEFAULT FALSE", createScript);

            // 3. Generate the ACTUAL PostgreSQL INSERT SQL for a new Merchandise with explicit IsInvoicible = false
            var explicitFalseMerch = new Merchandise
            {
                ArticleId = 10,
                PackageReference = "PG-EXPLICIT-FALSE-1",
                Description = "Marchandise non facturable",
                IsInvoicible = false,
                AllowNegativStock = false,
                IsMergedWith = false,
                IsDeleted = false,
                UpdatedById = 42
            };
            var entry = npgsqlContext.Merchandises.Add(explicitFalseMerch);

            var batchPreparer = npgsqlContext.GetService<ICommandBatchPreparer>();
            var sqlGenerator = npgsqlContext.GetService<IUpdateSqlGenerator>();
            var batches = batchPreparer.BatchCommands(
                new IUpdateEntry[] { ((IInfrastructure<Microsoft.EntityFrameworkCore.ChangeTracking.Internal.InternalEntityEntry>)entry).Instance },
                npgsqlContext.GetService<IUpdateAdapterFactory>().CreateStandalone()).ToList();

            var batch = Assert.Single(batches);
            var modCommand = Assert.Single(batch.ModificationCommands);

            var sqlBuilder = new StringBuilder();
            sqlGenerator.AppendInsertOperation(sqlBuilder, modCommand, 0);
            var generatedInsertSql = sqlBuilder.ToString();

            // Verify generated PostgreSQL INSERT explicitly includes isinvoicible column and passes false
            Assert.Contains("INSERT INTO tenant_socobois.tbl_merchandise", generatedInsertSql);
            Assert.Contains("isinvoicible", generatedInsertSql);

            var isInvoicibleColMod = modCommand.ColumnModifications
                .SingleOrDefault(cm => cm.ColumnName == "isinvoicible");
            Assert.NotNull(isInvoicibleColMod);
            Assert.True(isInvoicibleColMod!.IsWrite);
            Assert.Equal(false, isInvoicibleColMod.Value);
        }

        [Fact]
        public void MerchandiseDto_JsonDeserialization_DefaultsIsInvoicibleToTrueAndPreservesExplicitFalse()
        {
            // F-03: Omitting isinvoicible in JSON must default to true; allownegativstock defaults to false
            var omittedDto = JsonSerializer.Deserialize<MerchandiseDto>(
                "{\"packagereference\":\"PKG-DEFAULT-1\",\"quantity\":5}");
            Assert.NotNull(omittedDto);
            Assert.True(omittedDto!.isinvoicible);
            Assert.False(omittedDto.allownegativstock);

            // Explicitly supplying isinvoicible: false must remain false
            var explicitFalseDto = JsonSerializer.Deserialize<MerchandiseDto>(
                "{\"packagereference\":\"PKG-FALSE-1\",\"isinvoicible\":false,\"allownegativstock\":true}");
            Assert.NotNull(explicitFalseDto);
            Assert.False(explicitFalseDto!.isinvoicible);
            Assert.True(explicitFalseDto.allownegativstock);
        }

        [Fact]
        public async Task DocumentController_Update_NewMerchandise_UsesTrueWhenOmittedAndPreservesExplicitFalse()
        {
            await using var context = CreateContext(Guid.NewGuid().ToString());
            await SeedCatalogAsync(context);

            var supplier = new CounterPart
            {
                Id = 60, Type = CounterPartType.Supplier, Name = "Fournisseur Test", IsDeleted = false
            };
            var existingReceipt = new Document
            {
                Id = 600,
                Type = DocumentTypes.supplierReceipt,
                DocNumber = "BR-F03-001",
                CounterPartId = 60,
                SalesSiteId = 1,
                UpdatedById = 42,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow,
                IsDeleted = false
            };
            context.CounterParts.Add(supplier);
            context.Documents.Add(existingReceipt);
            await context.SaveChangesAsync();

            var docMerchRepo = new DocumentMerchandiseRepository(context);
            var stockRepo = new StockRepository(context, docMerchRepo);
            var merchRepo = new MerchandiseRepository(context);
            var docRepo = new DocumentRepository(context, stockRepo);

            var docController = new DocumentController(
                docRepo,
                merchRepo,
                stockRepo,
                context,
                new Mock<IAccountService>().Object,
                new Mock<IBalanceService>().Object,
                new Mock<IApprovalService>().Object,
                new Mock<IPdfGenerationService>().Object,
                new Mock<IAppNotificationService>().Object,
                new Mock<IEmailService>().Object
            )
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext { User = CreatePrincipal(42, "Admin") }
                }
            };

            // Deserialize DTOs from JSON to test real ASP.NET Core JSON binding behavior
            var omittedMerchDto = JsonSerializer.Deserialize<MerchandiseDto>(
                "{\"packagereference\":\"BR-OMITTED-INV\",\"description\":\"Omitted flag\",\"quantity\":10,\"unit_price_ht\":50,\"cost_ht\":500,\"cost_net_ht\":500,\"tva_value\":95,\"cost_ttc\":595,\"updatedbyid\":42,\"article\":{\"id\":20,\"reference\":\"FER-12\"}}")!;
            var explicitFalseMerchDto = JsonSerializer.Deserialize<MerchandiseDto>(
                "{\"packagereference\":\"BR-EXPLICIT-FALSE\",\"description\":\"Explicit false flag\",\"isinvoicible\":false,\"allownegativstock\":true,\"quantity\":5,\"unit_price_ht\":20,\"cost_ht\":100,\"cost_net_ht\":100,\"tva_value\":19,\"cost_ttc\":119,\"updatedbyid\":42,\"article\":{\"id\":20,\"reference\":\"FER-12\"}}")!;

            // Also verify direct entity construction used by DocumentController.Add (L1257)
            var constructedOmitted = new Merchandise(omittedMerchDto);
            var constructedExplicitFalse = new Merchandise(explicitFalseMerchDto);
            Assert.True(constructedOmitted.IsInvoicible);
            Assert.False(constructedOmitted.AllowNegativStock);
            Assert.False(constructedExplicitFalse.IsInvoicible);
            Assert.True(constructedExplicitFalse.AllowNegativStock);

            var updateDto = new DocumentDto
            {
                id = 600,
                type = DocumentTypes.supplierReceipt,
                docnumber = "BR-F03-001",
                counterpart = new CounterPartDto { id = 60 },
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 42,
                creationdate = DateTime.UtcNow,
                updatedate = DateTime.UtcNow,
                merchandises = new[] { omittedMerchDto, explicitFalseMerchDto }
            };

            var updateResult = await docController.Update(600, updateDto);
            Assert.IsType<OkObjectResult>(updateResult);

            var createdOmitted = await context.Merchandises.AsNoTracking()
                .FirstOrDefaultAsync(m => m.PackageReference == "BR-OMITTED-INV");
            Assert.NotNull(createdOmitted);
            Assert.True(createdOmitted!.IsInvoicible);
            Assert.False(createdOmitted.AllowNegativStock);

            var createdExplicitFalse = await context.Merchandises.AsNoTracking()
                .FirstOrDefaultAsync(m => m.PackageReference == "BR-EXPLICIT-FALSE");
            Assert.NotNull(createdExplicitFalse);
            Assert.False(createdExplicitFalse!.IsInvoicible);
            Assert.True(createdExplicitFalse.AllowNegativStock);
        }
    }
}
