using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.api.Services;
using ms.webapp.api.acya.api.Services.PdfTemplates;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.Categories;
using ms.webapp.api.acya.core.Entities.Chantier;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.DTOs.Analytics;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Entities.Production;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.Services;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;
using Xunit;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.tests
{
    public class ArticleMeasurementUnitsTests
    {
        static ArticleMeasurementUnitsTests()
        {
            QuestPDF.Settings.License = LicenseType.Community;
        }

        private static WoodAppContext CreateContext(string dbName, string tenantSlug = "quarry_test")
        {
            var tenantContext = new TenantContext
            {
                IsEnabled = true,
                Slug = tenantSlug,
                SchemaName = $"tenant_{tenantSlug}"
            };

            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: dbName)
                .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
                .Options;

            return new WoodAppContext(options, tenantContext);
        }

        private static ArticleController CreateArticleController(WoodAppContext ctx)
        {
            var articleRepo = new ArticleRepository(ctx);
            var priceHistoryRepo = new SellPriceHistoryRepository(ctx);
            var notificationMock = new Mock<IAppNotificationService>();
            return new ArticleController(
                articleRepo,
                priceHistoryRepo,
                ctx,
                notificationMock.Object,
                NullLogger<ArticleController>.Instance);
        }

        private static void SeedBaseReferences(WoodAppContext ctx)
        {
            ctx.AppVariables.Add(new AppVariable { Id = 1, Nature = "TVA", Name = "19%", Value = 19.0, isActive = true });
            ctx.Parents.AddRange(
                new Parent { Id = 1, Reference = "CARR", Description = "Produits de carrière", IsDeleted = false },
                new Parent { Id = 2, Reference = "BOIS", Description = "Bois", IsDeleted = false }
            );
            ctx.FirstChildren.AddRange(
                new FirstChild { Id = 10, Reference = "GRAV", Description = "Gravier", IdParent = 1, IsDeleted = false },
                new FirstChild { Id = 20, Reference = "SAP", Description = "Sapin Rouge", IdParent = 2, IsDeleted = false }
            );
            ctx.SalesSites.AddRange(
                new SalesSite { Id = 1, Gouvernorate = "Tunis", Address = "Site Carrière", IsForSale = true, IsDeleted = false },
                new SalesSite { Id = 2, Gouvernorate = "Sfax", Address = "Dépôt Sfax", IsForSale = true, IsDeleted = false }
            );
            ctx.SaveChanges();
        }

        private static ArticleDto BuildArticleDto(
            string reference,
            string? unit,
            bool isWood = false,
            ArticleType type = ArticleType.Merchandise,
            int categoryId = 1,
            int subCategoryId = 10) => new()
        {
            reference = reference,
            description = $"Article {reference}",
            unit = unit,
            iswood = isWood,
            type = type,
            categoryid = categoryId,
            subcategoryid = subCategoryId,
            tvaid = 1,
            sellprice_ht = 45,
            sellprice_ttc = 53.55,
            minquantity = 5,
            updatedby = 1
        };

        // =====================================================================
        // 1. MeasurementUnits Centralized Repository Tests
        // =====================================================================

        [Fact]
        public void MeasurementUnits_ContainsExact16MerchandiseAnd7ServiceUnits()
        {
            var expectedMerchandise = new[]
            {
                "PCS", "M3", "M2", "ML", "T", "KG", "Q",
                "SAC", "BIGBAG", "PALETTE", "BOITE", "CARTON",
                "L", "BIDON", "SEAU", "ROULEAU"
            };
            var expectedService = new[]
            {
                "FORFAIT", "HEURE", "JOUR", "PCS", "PRESTATION", "MOIS", "KM"
            };

            Assert.Equal(16, MeasurementUnits.MerchandiseUnits.Count);
            Assert.Equal(7, MeasurementUnits.ServiceUnits.Count);

            foreach (var code in expectedMerchandise)
            {
                Assert.True(MeasurementUnits.TryNormalize(code, ArticleType.Merchandise, out var normalized));
                Assert.Equal(code, normalized);
            }

            foreach (var code in expectedService)
            {
                Assert.True(MeasurementUnits.TryNormalize(code, ArticleType.Service, out var normalized));
                Assert.Equal(code, normalized);
            }
        }

        [Theory]
        [InlineData("  pcs  ", ArticleType.Merchandise, "PCS")]
        [InlineData("Pièce", ArticleType.Merchandise, "PCS")]
        [InlineData("pièces", ArticleType.Merchandise, "PCS")]
        [InlineData("m³", ArticleType.Merchandise, "M3")]
        [InlineData("  mètre   cube ", ArticleType.Merchandise, "M3")]
        [InlineData("m²", ArticleType.Merchandise, "M2")]
        [InlineData("Mètre Carré", ArticleType.Merchandise, "M2")]
        [InlineData("mètre linéaire", ArticleType.Merchandise, "ML")]
        [InlineData("tonnes", ArticleType.Merchandise, "T")]
        [InlineData("  kilo ", ArticleType.Merchandise, "KG")]
        [InlineData("quintaux", ArticleType.Merchandise, "Q")]
        [InlineData("sacs", ArticleType.Merchandise, "SAC")]
        [InlineData("Big Bag", ArticleType.Merchandise, "BIGBAG")]
        [InlineData("big-bag", ArticleType.Merchandise, "BIGBAG")]
        [InlineData("palettes", ArticleType.Merchandise, "PALETTE")]
        [InlineData("boîte", ArticleType.Merchandise, "BOITE")]
        [InlineData("cartons", ArticleType.Merchandise, "CARTON")]
        [InlineData("litres", ArticleType.Merchandise, "L")]
        [InlineData("bidons", ArticleType.Merchandise, "BIDON")]
        [InlineData("seaux", ArticleType.Merchandise, "SEAU")]
        [InlineData("rouleaux", ArticleType.Merchandise, "ROULEAU")]
        [InlineData("  heures ", ArticleType.Service, "HEURE")]
        [InlineData("kilomètres", ArticleType.Service, "KM")]
        public void MeasurementUnits_NormalizesAliasesWhitespaceAndCasing(string raw, ArticleType type, string expected)
        {
            var ok = MeasurementUnits.TryNormalize(raw, type, out var normalized);
            Assert.True(ok);
            Assert.Equal(expected, normalized);
        }

        [Theory]
        [InlineData("UNKNOWN_UNIT", ArticleType.Merchandise)]
        [InlineData("CAMION", ArticleType.Merchandise)]
        [InlineData("FORFAIT", ArticleType.Merchandise)] // Service-only unit rejected for merchandise
        [InlineData("HEURE", ArticleType.Merchandise)]   // Service-only unit rejected for merchandise
        [InlineData("BIGBAG", ArticleType.Service)]      // Merchandise-only unit rejected for service
        [InlineData("T", ArticleType.Service)]           // Merchandise-only unit rejected for service
        [InlineData("", ArticleType.Merchandise)]
        public void MeasurementUnits_RejectsUnknownAndCrossTypeUnits(string raw, ArticleType type)
        {
            Assert.False(MeasurementUnits.TryNormalize(raw, type, out _));
        }

        [Fact]
        public void MeasurementUnits_EnforcesValidatedIntegerAndDecimalRules()
        {
            var integerUnits = new[] { "PCS", "SAC", "BIGBAG", "PALETTE", "BOITE", "CARTON", "BIDON", "SEAU", "ROULEAU" };
            var decimalUnits = new[] { "M3", "M2", "ML", "T", "KG", "Q", "L" };

            foreach (var u in integerUnits)
                Assert.True(MeasurementUnits.IsIntegerUnit(u), $"Expected {u} to be integer-only.");

            foreach (var u in decimalUnits)
                Assert.False(MeasurementUnits.IsIntegerUnit(u), $"Expected {u} to allow decimals.");
        }

        [Fact]
        public void MeasurementUnits_DefaultUnitsAreCorrect()
        {
            Assert.Equal("M3", MeasurementUnits.GetDefaultUnit(ArticleType.Merchandise, isWood: true));
            Assert.Equal("PCS", MeasurementUnits.GetDefaultUnit(ArticleType.Merchandise, isWood: false));
            Assert.Equal("FORFAIT", MeasurementUnits.GetDefaultUnit(ArticleType.Service, isWood: false));
        }

        // =====================================================================
        // 2. ArticleController & Historical Immutability (HTTP 409) Tests
        // =====================================================================

        [Fact]
        public void ArticleController_GetUnits_Returns16MerchandiseAnd7Service()
        {
            using var ctx = CreateContext(nameof(ArticleController_GetUnits_Returns16MerchandiseAnd7Service));
            var controller = CreateArticleController(ctx);

            var result = Assert.IsType<OkObjectResult>(controller.GetUnits());
            var payload = result.Value!;
            var merchProp = payload.GetType().GetProperty("merchandise")!.GetValue(payload) as IReadOnlyList<MeasurementUnitDefinition>;
            var serviceProp = payload.GetType().GetProperty("service")!.GetValue(payload) as IReadOnlyList<MeasurementUnitDefinition>;

            Assert.NotNull(merchProp);
            Assert.NotNull(serviceProp);
            Assert.Equal(16, merchProp!.Count);
            Assert.Equal(7, serviceProp!.Count);
        }

        [Theory]
        [InlineData("DocumentMerchandises")]
        [InlineData("ZeroBalanceStock")]
        [InlineData("ProductionInputs")]
        [InlineData("ProductionSteps")]
        [InlineData("ChantierMaterialConsumptions")]
        [InlineData("PurchasePriceHistories")]
        [InlineData("SalesPriceHistories")]
        public async Task ArticleController_Put_Returns409_WhenChangingUnitWithAnyHistoricalSource(string historySource)
        {
            using var ctx = CreateContext($"{nameof(ArticleController_Put_Returns409_WhenChangingUnitWithAnyHistoricalSource)}_{historySource}");
            SeedBaseReferences(ctx);

            var article = new Article
            {
                Id = 100,
                Reference = "GRAV-8-15",
                Description = "Gravier 8/15",
                IsWood = false,
                Unit = "M3",
                Type = ArticleType.Merchandise,
                ParentId = 1,
                FirstChildId = 10,
                TvaId = 1,
                SellPriceHT = 45,
                SellPriceTTC = 53.55,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow
            };
            var merch = new Merchandise { Id = 200, ArticleId = 100, PackageReference = "Standard", Description = "Gravier" };
            ctx.Articles.Add(article);
            ctx.Merchandises.Add(merch);

            switch (historySource)
            {
                case "DocumentMerchandises":
                    ctx.Documents.Add(new Document { Id = 300, DocNumber = "BL-1", Type = DocumentTypes.customerDeliveryNote, SalesSiteId = 1, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow });
                    ctx.DocumentMerchandises.Add(new DocumentMerchandise { Id = 301, DocumentId = 300, MerchandiseId = 200, Quantity = 12, UnitPriceHT = 45 });
                    break;
                case "ZeroBalanceStock":
                    ctx.Stocks.Add(new Stock { Id = 302, MerchandiseId = 200, SalesSiteId = 1, Quantity = 0, MinimumStock = 0, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow });
                    break;
                case "ProductionInputs":
                    ctx.ProductionInputs.Add(new ProductionInput { Id = 303, ProductionStepId = 1, MerchandiseId = 200, PlannedQuantity = 5, Unit = "M3" });
                    break;
                case "ProductionSteps":
                    ctx.ProductionSteps.Add(new ProductionStep { Id = 304, ProductionOrderId = 1, Name = "Broyage", OutputMerchandiseId = 200, PlannedOutputQuantity = 10 });
                    break;
                case "ChantierMaterialConsumptions":
                    ctx.ChantierMaterialConsumptions.Add(new ChantierMaterialConsumption { Id = 305, ChantierId = 1, ArticleId = 100, MerchandiseId = 200, ConsumedQty = 3, Unit = "M3" });
                    break;
                case "PurchasePriceHistories":
                    ctx.PurchasePriceHistories.Add(new PurchasePriceHistory { Id = 306, ArticleId = 100, PriceValue = 30, TransactionDate = DateTime.UtcNow });
                    break;
                case "SalesPriceHistories":
                    ctx.SalesPriceHistories.Add(new SalesPriceHistory { Id = 307, ArticleId = 100, PriceValue = 45, TransactionDate = DateTime.UtcNow });
                    break;
            }
            await ctx.SaveChangesAsync();

            var controller = CreateArticleController(ctx);
            var updateDto = BuildArticleDto("GRAV-8-15", unit: "T", isWood: false);

            var response = await controller.Put(100, updateDto);

            var conflict = Assert.IsType<ConflictObjectResult>(response.Result);
            Assert.Equal(409, conflict.StatusCode);
            Assert.Contains("ARTICLE_UNIT_IMMUTABLE", conflict.Value!.ToString()!);
        }

        [Fact]
        public async Task ArticleController_Put_AllowsUnitChangeWhenNoHistory_AndAllowsUnrelatedEditWithLegacyUnit()
        {
            using var ctx = CreateContext(nameof(ArticleController_Put_AllowsUnitChangeWhenNoHistory_AndAllowsUnrelatedEditWithLegacyUnit));
            SeedBaseReferences(ctx);

            // 1. Fresh article without history -> unit change allowed
            var freshArticle = new Article
            {
                Id = 101,
                Reference = "CIM-50",
                Description = "Ciment",
                IsWood = false,
                Unit = "PCS",
                Type = ArticleType.Merchandise,
                ParentId = 1,
                FirstChildId = 10,
                TvaId = 1,
                SellPriceHT = 15,
                SellPriceTTC = 17.85,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow
            };
            // 2. Legacy article with historical document -> editing description while keeping legacy unit succeeds
            var legacyArticle = new Article
            {
                Id = 102,
                Reference = "LEG-01",
                Description = "Ancien article",
                IsWood = false,
                Unit = "CUSTOM_LEGACY",
                Type = ArticleType.Merchandise,
                ParentId = 1,
                FirstChildId = 10,
                TvaId = 1,
                SellPriceHT = 20,
                SellPriceTTC = 23.8,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow
            };
            var legacyMerch = new Merchandise { Id = 202, ArticleId = 102, PackageReference = "Standard" };
            ctx.Articles.AddRange(freshArticle, legacyArticle);
            ctx.Merchandises.Add(legacyMerch);
            ctx.Documents.Add(new Document { Id = 310, DocNumber = "FAC-1", Type = DocumentTypes.customerInvoice, SalesSiteId = 1, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow });
            ctx.DocumentMerchandises.Add(new DocumentMerchandise { Id = 311, DocumentId = 310, MerchandiseId = 202, Quantity = 5, UnitPriceHT = 20 });
            await ctx.SaveChangesAsync();

            var controller = CreateArticleController(ctx);

            var freshRes = await controller.Put(101, BuildArticleDto("CIM-50", unit: "SAC", isWood: false));
            Assert.IsType<OkObjectResult>(freshRes.Result);
            Assert.Equal("SAC", (await ctx.Articles.FindAsync(101))!.Unit);

            var legacyDto = BuildArticleDto("LEG-01", unit: "CUSTOM_LEGACY", isWood: false);
            legacyDto.description = "Ancien article mis à jour";
            var legacyRes = await controller.Put(102, legacyDto);
            Assert.IsType<OkObjectResult>(legacyRes.Result);
            var updatedLegacy = await ctx.Articles.FindAsync(102);
            Assert.Equal("CUSTOM_LEGACY", updatedLegacy!.Unit);
            Assert.Equal("Ancien article mis à jour", updatedLegacy.Description);
        }

        // =====================================================================
        // 3. Analytics Separation (Quarry M3 vs Wood M3)
        // =====================================================================

        [Fact]
        public async Task AnalyticsService_UnsoldMerchandise_SeparatesQuarryM3FromWoodM3()
        {
            using var ctx = CreateContext(nameof(AnalyticsService_UnsoldMerchandise_SeparatesQuarryM3FromWoodM3));
            SeedBaseReferences(ctx);
            var oldDate = DateTime.UtcNow.AddDays(-120);

            void SeedStockedArticle(int id, string reference, bool isWood, string unit, double qty)
            {
                ctx.Articles.Add(new Article
                {
                    Id = id, Reference = reference, Description = reference, IsWood = isWood, Unit = unit,
                    Type = ArticleType.Merchandise, ParentId = isWood ? 2 : 1, FirstChildId = isWood ? 20 : 10,
                    TvaId = 1, SellPriceHT = 50, CreationDate = oldDate, UpdateDate = oldDate
                });
                ctx.Merchandises.Add(new Merchandise { Id = id * 10, ArticleId = id, PackageReference = $"PKG-{id}" });
                ctx.Stocks.Add(new Stock { Id = id * 100, MerchandiseId = id * 10, SalesSiteId = 1, Quantity = qty, CreationDate = oldDate, UpdateDate = oldDate });
            }

            SeedStockedArticle(1, "BOIS-SAP", isWood: true, unit: "M3", qty: 10.5);
            SeedStockedArticle(2, "GRAV-8-15", isWood: false, unit: "M3", qty: 25.0);
            SeedStockedArticle(3, "SABLE-04", isWood: false, unit: "T", qty: 12.5);
            SeedStockedArticle(4, "FER-12", isWood: false, unit: "KG", qty: 500.0);
            await ctx.SaveChangesAsync();

            var service = new AnalyticsService(ctx);
            var report = await service.GetUnsoldMerchandiseAsync(
                new UnsoldMerchandiseQueryParams { Months = 3, OnlyWithStock = true },
                DateTime.UtcNow);

            Assert.Equal(10.5, report.Summary.WoodStockVolumeM3);
            Assert.True(report.Summary.NonWoodStockQuantitiesByUnit.ContainsKey("M3"));
            Assert.Equal(25.0, report.Summary.NonWoodStockQuantitiesByUnit["M3"]);
            Assert.Equal(12.5, report.Summary.NonWoodStockQuantitiesByUnit["T"]);
            Assert.Equal(500.0, report.Summary.NonWoodStockQuantitiesByUnit["KG"]);
        }

        // =====================================================================
        // 4. Stock Transfer Details IsWood Propagation (Quarry M3 vs Wood M3)
        // =====================================================================

        [Fact]
        public async Task StockRepository_GetStockTransfersInfosDetails_PropagatesIsWoodSeparatelyFromM3()
        {
            using var ctx = CreateContext(nameof(StockRepository_GetStockTransfersInfosDetails_PropagatesIsWoodSeparatelyFromM3));
            SeedBaseReferences(ctx);

            var quarryArticle = new Article { Id = 1, Reference = "GRAV-M3", Description = "Gravier 8/15", IsWood = false, Unit = "M3", ParentId = 1, FirstChildId = 10, TvaId = 1, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow };
            var woodArticle = new Article { Id = 2, Reference = "BOIS-M3", Description = "Bois Rouge", IsWood = true, Unit = "M3", ParentId = 2, FirstChildId = 20, TvaId = 1, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow };
            var quarryMerch = new Merchandise { Id = 11, ArticleId = 1, PackageReference = "Standard" };
            var woodMerch = new Merchandise { Id = 12, ArticleId = 2, PackageReference = "BR-2601-1" };
            ctx.Articles.AddRange(quarryArticle, woodArticle);
            ctx.Merchandises.AddRange(quarryMerch, woodMerch);

            var exitDoc = new Document { Id = 50, DocNumber = "ST-OUT-1", Type = DocumentTypes.stockTransfer, SalesSiteId = 1, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow };
            var receiptDoc = new Document { Id = 51, DocNumber = "ST-IN-1", Type = DocumentTypes.stockTransfer, SalesSiteId = 2, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow };
            ctx.Documents.AddRange(exitDoc, receiptDoc);

            ctx.DocumentMerchandises.AddRange(
                new DocumentMerchandise { Id = 60, DocumentId = 50, MerchandiseId = 11, Quantity = 12 },
                new DocumentMerchandise { Id = 61, DocumentId = 50, MerchandiseId = 12, Quantity = 2.5 }
            );
            ctx.StockTransfers.Add(new StockTransfer
            {
                Id = 70,
                ExitDocumentId = 50,
                ReceiptDocumentId = 51,
                TransferDate = DateTime.UtcNow,
                Status = TransferStatus.Pending,
                Reference = "TRF-001"
            });
            await ctx.SaveChangesAsync();

            var repo = new StockRepository(ctx, new DocumentMerchandiseRepository(ctx));
            var details = (await repo.GetStockTransfersInfosDetails("ST-OUT-1", "ST-IN-1")).ToList();

            Assert.Equal(2, details.Count);
            var quarryLine = details.Single(d => d.ArticleId == 1);
            var woodLine = details.Single(d => d.ArticleId == 2);

            Assert.Equal("M3", quarryLine.Unit);
            Assert.False(quarryLine.IsWood);

            Assert.Equal("M3", woodLine.Unit);
            Assert.True(woodLine.IsWood);
        }

        // =====================================================================
        // 5. Excel Import Unit Normalization, Rejection & Immutability
        // =====================================================================

        [Fact]
        public async Task ImportService_NormalizesAliases_RejectsUnknownWithRowNumber_PreservesLegacy_AndEnforcesImmutability()
        {
            using var ctx = CreateContext(nameof(ImportService_NormalizesAliases_RejectsUnknownWithRowNumber_PreservesLegacy_AndEnforcesImmutability));
            SeedBaseReferences(ctx);

            // Pre-existing legacy article (no history, unit omitted in Excel -> preserved)
            ctx.Articles.Add(new Article
            {
                Id = 400, Reference = "LEG-KEEP", Description = "Legacy", IsWood = false, Unit = "OLD_UNIT",
                ParentId = 1, FirstChildId = 10, TvaId = 1, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow
            });

            // Pre-existing article with historical document -> changing unit in Excel must fail with row error
            ctx.Articles.Add(new Article
            {
                Id = 401, Reference = "HIST-LOCK", Description = "Locked", IsWood = false, Unit = "T",
                ParentId = 1, FirstChildId = 10, TvaId = 1, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow
            });
            ctx.Merchandises.Add(new Merchandise { Id = 411, ArticleId = 401, PackageReference = "Standard" });
            ctx.Documents.Add(new Document { Id = 421, DocNumber = "BL-421", Type = DocumentTypes.customerDeliveryNote, SalesSiteId = 1, CreationDate = DateTime.UtcNow, UpdateDate = DateTime.UtcNow });
            ctx.DocumentMerchandises.Add(new DocumentMerchandise { Id = 431, DocumentId = 421, MerchandiseId = 411, Quantity = 10, UnitPriceHT = 30 });
            await ctx.SaveChangesAsync();

            using var ms = new MemoryStream();
            using (var wb = new XLWorkbook())
            {
                var ws = wb.Worksheets.Add("Articles");
                ws.Cell(1, 1).Value = "Reference";
                ws.Cell(1, 2).Value = "Designation";
                ws.Cell(1, 3).Value = "Categorie";
                ws.Cell(1, 4).Value = "SousCat";
                ws.Cell(1, 5).Value = "EstBois";
                ws.Cell(1, 9).Value = "Unite";
                ws.Cell(1, 10).Value = "PUHT";
                ws.Cell(1, 11).Value = "TVA";

                // Row 2: Alias + whitespace normalization ("  Big Bag  " -> "BIGBAG")
                ws.Cell(2, 1).Value = "ART-BB"; ws.Cell(2, 2).Value = "Sable Big Bag"; ws.Cell(2, 3).Value = "Produits de carrière"; ws.Cell(2, 4).Value = "Gravier"; ws.Cell(2, 5).Value = "Non"; ws.Cell(2, 9).Value = "  Big Bag  "; ws.Cell(2, 10).Value = 120; ws.Cell(2, 11).Value = 19;
                // Row 3: Lowercase normalization ("  tonnes " -> "T")
                ws.Cell(3, 1).Value = "ART-T"; ws.Cell(3, 2).Value = "Gravier"; ws.Cell(3, 3).Value = "Produits de carrière"; ws.Cell(3, 4).Value = "Gravier"; ws.Cell(3, 5).Value = "Non"; ws.Cell(3, 9).Value = "  tonnes "; ws.Cell(3, 10).Value = 45; ws.Cell(3, 11).Value = 19;
                // Row 4: Unknown unit -> rejected with RowIndex = 4
                ws.Cell(4, 1).Value = "ART-BAD"; ws.Cell(4, 2).Value = "Invalide"; ws.Cell(4, 3).Value = "Produits de carrière"; ws.Cell(4, 4).Value = "Gravier"; ws.Cell(4, 5).Value = "Non"; ws.Cell(4, 9).Value = "CAMION_BENNE"; ws.Cell(4, 10).Value = 100; ws.Cell(4, 11).Value = 19;
                // Row 5: Legacy unit preserved when blank on update
                ws.Cell(5, 1).Value = "LEG-KEEP"; ws.Cell(5, 2).Value = "Legacy Updated"; ws.Cell(5, 3).Value = "Produits de carrière"; ws.Cell(5, 4).Value = "Gravier"; ws.Cell(5, 5).Value = "Non"; ws.Cell(5, 9).Value = ""; ws.Cell(5, 10).Value = 25; ws.Cell(5, 11).Value = 19;
                // Row 6: Historical article unit change -> rejected with RowIndex = 6
                ws.Cell(6, 1).Value = "HIST-LOCK"; ws.Cell(6, 2).Value = "Locked Attempt"; ws.Cell(6, 3).Value = "Produits de carrière"; ws.Cell(6, 4).Value = "Gravier"; ws.Cell(6, 5).Value = "Non"; ws.Cell(6, 9).Value = "KG"; ws.Cell(6, 10).Value = 30; ws.Cell(6, 11).Value = 19;

                wb.SaveAs(ms);
            }
            ms.Position = 0;

            var importService = new ImportService(ctx);
            var report = await importService.ImportArticlesAsync(ms, "articles.xlsx", userId: 1, enterpriseId: 1);

            Assert.Equal(3, report.SuccessCount);
            Assert.Equal(2, report.ErrorCount);

            Assert.Equal("BIGBAG", (await ctx.Articles.SingleAsync(a => a.Reference == "ART-BB")).Unit);
            Assert.Equal("T", (await ctx.Articles.SingleAsync(a => a.Reference == "ART-T")).Unit);
            Assert.Null(await ctx.Articles.FirstOrDefaultAsync(a => a.Reference == "ART-BAD"));
            Assert.Equal("OLD_UNIT", (await ctx.Articles.SingleAsync(a => a.Reference == "LEG-KEEP")).Unit);
            Assert.Equal("T", (await ctx.Articles.SingleAsync(a => a.Reference == "HIST-LOCK")).Unit);

            Assert.Contains(report.Errors, e => e.RowIndex == 4 && e.Message != null && e.Message.Contains("CAMION_BENNE"));
            Assert.Contains(report.Errors, e => e.RowIndex == 6 && e.Message != null && e.Message.Contains("historique"));
        }

        // =====================================================================
        // 6. QuestPDF CommercialDocumentTemplate Unit Column & Formatting
        // =====================================================================

        [Fact]
        public void CommercialDocumentTemplate_GeneratesValidPdfWithUnitColumnAndLongUnitCodes()
        {
            var docDto = new DocumentDto
            {
                docnumber = "FAC-2026-001",
                type = DocumentTypes.customerInvoice,
                creationdate = DateTime.UtcNow,
                total_ht_net_doc = 1540,
                total_tva_doc = 292.6,
                total_net_ttc = 1832.6,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        packagereference = "GRAV-8-15",
                        description = "Gravier 8/15",
                        quantity = 12.5,
                        unit_price_ht = 45,
                        tva_value = 106.875,
                        cost_ttc = 669.375,
                        article = new ArticleDto { reference = "GRAV-8-15", description = "Gravier 8/15", unit = "M3", iswood = false }
                    },
                    new MerchandiseDto
                    {
                        packagereference = "SABLE-BB",
                        description = "Sable Big Bag",
                        quantity = 5,
                        unit_price_ht = 100,
                        tva_value = 95,
                        cost_ttc = 595,
                        article = new ArticleDto { reference = "SABLE-BB", description = "Sable Big Bag", unit = "BIGBAG", iswood = false }
                    },
                    new MerchandiseDto
                    {
                        packagereference = "BRIQUES-PAL",
                        description = "Briques rouges",
                        quantity = 4,
                        unit_price_ht = 80,
                        tva_value = 60.8,
                        cost_ttc = 380.8,
                        article = new ArticleDto { reference = "BRIQUES-PAL", description = "Briques rouges", unit = "PALETTE", iswood = false }
                    },
                    new MerchandiseDto
                    {
                        packagereference = "ETANCH-RLX",
                        description = "Membrane étanchéité",
                        quantity = 3,
                        unit_price_ht = 50,
                        tva_value = 28.5,
                        cost_ttc = 178.5,
                        article = new ArticleDto { reference = "ETANCH-RLX", description = "Membrane étanchéité", unit = "ROULEAU", iswood = false }
                    },
                    new MerchandiseDto
                    {
                        line_type = LineType.TransportFee,
                        description = "Transport chantier",
                        quantity = 1,
                        unit_price_ht = 50,
                        tva_value = 9.5,
                        cost_ttc = 59.5
                    }
                }
            };

            var template = new CommercialDocumentTemplate(docDto);
            byte[] pdfBytes = template.GeneratePdf();

            Assert.NotNull(pdfBytes);
            Assert.True(pdfBytes.Length > 1000, "Generated PDF should be non-trivial in size.");
            Assert.Equal("%PDF-", Encoding.ASCII.GetString(pdfBytes, 0, 5));
        }
    }
}
