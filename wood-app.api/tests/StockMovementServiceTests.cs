using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.api.Services;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.infrastructure;
using Xunit;

namespace ms.webapp.api.acya.tests
{
    public class StockMovementServiceTests
    {
        private static WoodAppContext CreateContext(string dbName, string? tenantSlug = null)
        {
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: dbName)
                .ConfigureWarnings(x => x.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
                .Options;

            if (tenantSlug != null)
            {
                var tenantContext = new TenantContext
                {
                    Slug = tenantSlug,
                    SchemaName = $"tenant_{tenantSlug}",
                    IsEnabled = true
                };
                return new WoodAppContext(options, tenantContext);
            }

            return new WoodAppContext(options);
        }

        [Fact]
        public async Task ReconcileAndTimeline_EqualTimestampSixMovements_ShouldCompute430AndReverseDeterministically()
        {
            // Arrange: Regression fixture reproducing the 6 movements sharing 2026-12-09 00:00:00
            // Total entries = 300 + 30 + 250 = 580 PCS
            // Total exits   = 104 (prior) + (10 + 15 + 10 + 5 + 6 = 46) = 150 PCS
            // Actual stock  = 430 PCS
            using var context = CreateContext(Guid.NewGuid().ToString());
            var service = new StockMovementService(context);

            var site = new SalesSite { Id = 1, Address = "Dépôt Principal" };
            var article = new Article { Id = 10, Reference = "MS-18280-BLANC", Description = "MDF STR BLANC 18MM", Unit = "PCS" };
            var merch = new Merchandise { Id = 4, ArticleId = 10, Articles = article, PackageReference = "Standard", IsDeleted = false };
            var stock = new Stock { Id = 1, MerchandiseId = 4, SalesSiteId = 1, Quantity = 430 };

            context.SalesSites.Add(site);
            context.Articles.Add(article);
            context.Merchandises.Add(merch);
            context.Stocks.Add(stock);

            var dPrior1 = new DateTime(2026, 8, 19, 0, 0, 0, DateTimeKind.Utc);
            var dPrior2 = new DateTime(2026, 11, 16, 0, 0, 0, DateTimeKind.Utc);
            var dPrior3 = new DateTime(2026, 12, 8, 0, 0, 0, DateTimeKind.Utc);
            var dTied = new DateTime(2026, 12, 9, 0, 0, 0, DateTimeKind.Utc);

            // Insert in deliberately non-sequential order to verify deterministic ordering by (CreationDate, DocumentId, DocumentMerchandiseId)
            var docs = new List<(Document doc, DocumentMerchandise dm)>
            {
                (
                    new Document { Id = 56, DocNumber = "BL-26-030", Type = DocumentTypes.customerDeliveryNote, StockTransactionType = TransactionType.Retrieve, SalesSiteId = 1, CreationDate = dTied, IsDeleted = false },
                    new DocumentMerchandise { Id = 99, DocumentId = 56, MerchandiseId = 4, Quantity = 6, Type = LineType.Merchandise }
                ),
                (
                    new Document { Id = 48, DocNumber = "BL-26-026", Type = DocumentTypes.customerDeliveryNote, StockTransactionType = TransactionType.Retrieve, SalesSiteId = 1, CreationDate = dTied, IsDeleted = false },
                    new DocumentMerchandise { Id = 80, DocumentId = 48, MerchandiseId = 4, Quantity = 10, Type = LineType.Merchandise }
                ),
                (
                    new Document { Id = 2, DocNumber = "BR-26-002", Type = DocumentTypes.supplierReceipt, StockTransactionType = TransactionType.Add, SalesSiteId = 1, CreationDate = dPrior1, IsDeleted = false },
                    new DocumentMerchandise { Id = 4, DocumentId = 2, MerchandiseId = 4, Quantity = 300, Type = LineType.Merchandise }
                ),
                (
                    new Document { Id = 45, DocNumber = "FF-26-003", Type = DocumentTypes.supplierInvoice, StockTransactionType = TransactionType.Add, SalesSiteId = 1, CreationDate = dTied, IsDeleted = false },
                    new DocumentMerchandise { Id = 110, DocumentId = 45, MerchandiseId = 4, Quantity = 250, Type = LineType.Merchandise }
                ),
                (
                    new Document { Id = 20, DocNumber = "FF-26-002", Type = DocumentTypes.supplierInvoice, StockTransactionType = TransactionType.Add, SalesSiteId = 1, CreationDate = dPrior2, IsDeleted = false },
                    new DocumentMerchandise { Id = 30, DocumentId = 20, MerchandiseId = 4, Quantity = 30, Type = LineType.Merchandise }
                ),
                (
                    new Document { Id = 43, DocNumber = "BL-PRIOR-SUM", Type = DocumentTypes.customerDeliveryNote, StockTransactionType = TransactionType.Retrieve, SalesSiteId = 1, CreationDate = dPrior3, IsDeleted = false },
                    new DocumentMerchandise { Id = 69, DocumentId = 43, MerchandiseId = 4, Quantity = 104, Type = LineType.Merchandise }
                ),
                (
                    new Document { Id = 47, DocNumber = "BL-26-025", Type = DocumentTypes.customerDeliveryNote, StockTransactionType = TransactionType.Retrieve, SalesSiteId = 1, CreationDate = dTied, IsDeleted = false },
                    new DocumentMerchandise { Id = 77, DocumentId = 47, MerchandiseId = 4, Quantity = 15, Type = LineType.Merchandise }
                ),
                (
                    new Document { Id = 55, DocNumber = "BL-26-029", Type = DocumentTypes.customerDeliveryNote, StockTransactionType = TransactionType.Retrieve, SalesSiteId = 1, CreationDate = dTied, IsDeleted = false },
                    new DocumentMerchandise { Id = 95, DocumentId = 55, MerchandiseId = 4, Quantity = 5, Type = LineType.Merchandise }
                ),
                (
                    new Document { Id = 46, DocNumber = "BL-26-024", Type = DocumentTypes.customerDeliveryNote, StockTransactionType = TransactionType.Retrieve, SalesSiteId = 1, CreationDate = dTied, IsDeleted = false },
                    new DocumentMerchandise { Id = 75, DocumentId = 46, MerchandiseId = 4, Quantity = 10, Type = LineType.Merchandise }
                )
            };

            foreach (var (doc, dm) in docs)
            {
                context.Documents.Add(doc);
                context.DocumentMerchandises.Add(dm);
            }
            await context.SaveChangesAsync();

            // Act
            var summary = await service.GetSummaryAsync(4, 1);
            var reconciliation = await service.ReconcileAsync(4, 1);
            var timeline = (await service.GetTimelineAsync(4, 1)).ToList();

            // Assert Summary
            Assert.Equal(580, summary.TotalIn);
            Assert.Equal(150, summary.TotalOut);
            Assert.Equal(430, summary.CurrentStock);

            // Assert Reconciliation (0 PCS difference — no longer 220 vs 430)
            Assert.Equal(430, reconciliation.ComputedQuantity);
            Assert.Equal(430, reconciliation.StockQuantity);
            Assert.True(reconciliation.IsReconciled);

            // Assert Reverse Chronological Display Order for the 6 tied 2026-12-09 movements:
            // Chronological order: FF-26-003 (476) -> BL-26-024 (466) -> BL-26-025 (451) -> BL-26-026 (441) -> BL-26-029 (436) -> BL-26-030 (430)
            // Display order (latest first): BL-26-030 (430) -> BL-26-029 (436) -> BL-26-026 (441) -> BL-26-025 (451) -> BL-26-024 (466) -> FF-26-003 (476)
            Assert.Equal("BL-26-030", timeline[0].DocumentNumber);
            Assert.Equal(430, timeline[0].QuantityAfter);

            Assert.Equal("BL-26-029", timeline[1].DocumentNumber);
            Assert.Equal(436, timeline[1].QuantityAfter);

            Assert.Equal("BL-26-026", timeline[2].DocumentNumber);
            Assert.Equal(441, timeline[2].QuantityAfter);

            Assert.Equal("BL-26-025", timeline[3].DocumentNumber);
            Assert.Equal(451, timeline[3].QuantityAfter);

            Assert.Equal("BL-26-024", timeline[4].DocumentNumber);
            Assert.Equal(466, timeline[4].QuantityAfter);

            Assert.Equal("FF-26-003", timeline[5].DocumentNumber);
            Assert.Equal(476, timeline[5].QuantityAfter);
        }

        [Fact]
        public async Task ReconcileAsync_EmptyTimeline_ShouldReturnZeroComputed()
        {
            using var context = CreateContext(Guid.NewGuid().ToString());
            var service = new StockMovementService(context);

            var article = new Article { Id = 1, Reference = "EMPTY-01", Unit = "PCS" };
            var merch = new Merchandise { Id = 1, ArticleId = 1, Articles = article, PackageReference = "Standard", IsDeleted = false };
            context.Articles.Add(article);
            context.Merchandises.Add(merch);
            await context.SaveChangesAsync();

            var reconciliation = await service.ReconcileAsync(1, 1);

            Assert.Equal(0, reconciliation.ComputedQuantity);
            Assert.Equal(0, reconciliation.StockQuantity);
            Assert.True(reconciliation.IsReconciled);
        }

        [Fact]
        public async Task TimelineAndReconcile_PendingInventoryExcluded_ValidatedInventoryIncluded()
        {
            using var context = CreateContext(Guid.NewGuid().ToString());
            var service = new StockMovementService(context);

            var article = new Article { Id = 2, Reference = "INV-TEST", Unit = "PCS" };
            var merch = new Merchandise { Id = 2, ArticleId = 2, Articles = article, PackageReference = "Standard", IsDeleted = false };
            // Receipt +100, Validated inventory sets stock to 85, Pending inventory drafts 20 (must NOT affect stock)
            var stock = new Stock { Id = 2, MerchandiseId = 2, SalesSiteId = 1, Quantity = 85 };

            context.Articles.Add(article);
            context.Merchandises.Add(merch);
            context.Stocks.Add(stock);

            var docReceipt = new Document
            {
                Id = 10,
                DocNumber = "BR-26-010",
                Type = DocumentTypes.supplierReceipt,
                StockTransactionType = TransactionType.Add,
                DocStatus = DocStatus.Created,
                SalesSiteId = 1,
                CreationDate = new DateTime(2026, 10, 1, 0, 0, 0, DateTimeKind.Utc),
                IsDeleted = false
            };
            var docValidatedInv = new Document
            {
                Id = 11,
                DocNumber = "INV-26-001",
                Type = DocumentTypes.inventory,
                StockTransactionType = TransactionType.Add,
                DocStatus = DocStatus.Validated,
                SalesSiteId = 1,
                CreationDate = new DateTime(2026, 10, 5, 0, 0, 0, DateTimeKind.Utc),
                IsDeleted = false
            };
            var docPendingInv = new Document
            {
                Id = 12,
                DocNumber = "INV-26-002",
                Type = DocumentTypes.inventory,
                StockTransactionType = TransactionType.None,
                DocStatus = DocStatus.Pending,
                SalesSiteId = 1,
                CreationDate = new DateTime(2026, 10, 10, 0, 0, 0, DateTimeKind.Utc),
                IsDeleted = false
            };

            context.Documents.AddRange(docReceipt, docValidatedInv, docPendingInv);
            context.DocumentMerchandises.AddRange(
                new DocumentMerchandise { Id = 1, DocumentId = 10, MerchandiseId = 2, Quantity = 100, Type = LineType.Merchandise },
                new DocumentMerchandise { Id = 2, DocumentId = 11, MerchandiseId = 2, Quantity = 85, Type = LineType.Merchandise },
                new DocumentMerchandise { Id = 3, DocumentId = 12, MerchandiseId = 2, Quantity = 20, Type = LineType.Merchandise }
            );
            await context.SaveChangesAsync();

            var timeline = (await service.GetTimelineAsync(2, 1)).ToList();
            var reconciliation = await service.ReconcileAsync(2, 1);

            Assert.Equal(2, timeline.Count);
            Assert.DoesNotContain(timeline, t => t.DocumentNumber == "INV-26-002");
            Assert.Equal("INV-26-001", timeline[0].DocumentNumber);
            Assert.Equal(-15, timeline[0].QuantityDelta);
            Assert.Equal(85, timeline[0].QuantityAfter);

            Assert.Equal(85, reconciliation.ComputedQuantity);
            Assert.Equal(85, reconciliation.StockQuantity);
            Assert.True(reconciliation.IsReconciled);
        }

        [Fact]
        public async Task TimelineAndReconcile_FinancialAvfExcluded_PhysicalRmfIncluded()
        {
            using var context = CreateContext(Guid.NewGuid().ToString());
            var service = new StockMovementService(context);

            var article = new Article { Id = 3, Reference = "AVF-TEST", Unit = "PCS" };
            var merch = new Merchandise { Id = 3, ArticleId = 3, Articles = article, PackageReference = "Standard", IsDeleted = false };
            // Receipt +100, RMF physical return -25 -> actual stock = 75. AVF financial credit note (30) must NOT deduct stock.
            var stock = new Stock { Id = 3, MerchandiseId = 3, SalesSiteId = 1, Quantity = 75 };

            context.Articles.Add(article);
            context.Merchandises.Add(merch);
            context.Stocks.Add(stock);

            var docReceipt = new Document
            {
                Id = 20,
                DocNumber = "BR-26-020",
                Type = DocumentTypes.supplierReceipt,
                StockTransactionType = TransactionType.Add,
                SalesSiteId = 1,
                CreationDate = new DateTime(2026, 11, 1, 0, 0, 0, DateTimeKind.Utc),
                IsDeleted = false
            };
            var docAvf = new Document
            {
                Id = 21,
                DocNumber = "AVF-26-001",
                Type = DocumentTypes.supplierInvoiceReturn,
                StockTransactionType = TransactionType.Retrieve,
                SalesSiteId = 1,
                CreationDate = new DateTime(2026, 11, 2, 0, 0, 0, DateTimeKind.Utc),
                IsDeleted = false
            };
            var docRmf = new Document
            {
                Id = 22,
                DocNumber = "RMF-26-001",
                Type = DocumentTypes.supplierMerchandiseReturn,
                StockTransactionType = TransactionType.Retrieve,
                SalesSiteId = 1,
                CreationDate = new DateTime(2026, 11, 3, 0, 0, 0, DateTimeKind.Utc),
                IsDeleted = false
            };

            context.Documents.AddRange(docReceipt, docAvf, docRmf);
            context.DocumentMerchandises.AddRange(
                new DocumentMerchandise { Id = 10, DocumentId = 20, MerchandiseId = 3, Quantity = 100, Type = LineType.Merchandise },
                new DocumentMerchandise { Id = 11, DocumentId = 21, MerchandiseId = 3, Quantity = 30, Type = LineType.Merchandise },
                new DocumentMerchandise { Id = 12, DocumentId = 22, MerchandiseId = 3, Quantity = 25, Type = LineType.Merchandise }
            );
            await context.SaveChangesAsync();

            var timeline = (await service.GetTimelineAsync(3, 1)).ToList();
            var reconciliation = await service.ReconcileAsync(3, 1);

            Assert.Equal(2, timeline.Count);
            Assert.DoesNotContain(timeline, t => t.DocumentNumber == "AVF-26-001");
            Assert.Contains(timeline, t => t.DocumentNumber == "RMF-26-001" && t.QuantityDelta == -25);

            Assert.Equal(75, reconciliation.ComputedQuantity);
            Assert.Equal(75, reconciliation.StockQuantity);
            Assert.True(reconciliation.IsReconciled);
        }

        [Fact]
        public async Task MultiTenantContexts_ShouldReconcileIndependentlyPerTenant()
        {
            using var tenantAlphaCtx = CreateContext($"tenant_alpha_{Guid.NewGuid()}", "alpha");
            using var tenantBetaCtx = CreateContext($"tenant_beta_{Guid.NewGuid()}", "beta");

            var alphaService = new StockMovementService(tenantAlphaCtx);
            var betaService = new StockMovementService(tenantBetaCtx);

            // Seed tenant alpha: +50 - 12 = 38
            tenantAlphaCtx.Articles.Add(new Article { Id = 1, Reference = "ART-A", Unit = "PCS" });
            tenantAlphaCtx.Merchandises.Add(new Merchandise { Id = 1, ArticleId = 1, PackageReference = "Standard", IsDeleted = false });
            tenantAlphaCtx.Stocks.Add(new Stock { Id = 1, MerchandiseId = 1, SalesSiteId = 1, Quantity = 38 });
            tenantAlphaCtx.Documents.AddRange(
                new Document { Id = 1, DocNumber = "BR-A-1", Type = DocumentTypes.supplierReceipt, StockTransactionType = TransactionType.Add, SalesSiteId = 1, CreationDate = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Document { Id = 2, DocNumber = "BL-A-1", Type = DocumentTypes.customerDeliveryNote, StockTransactionType = TransactionType.Retrieve, SalesSiteId = 1, CreationDate = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc) }
            );
            tenantAlphaCtx.DocumentMerchandises.AddRange(
                new DocumentMerchandise { Id = 1, DocumentId = 1, MerchandiseId = 1, Quantity = 50, Type = LineType.Merchandise },
                new DocumentMerchandise { Id = 2, DocumentId = 2, MerchandiseId = 1, Quantity = 12, Type = LineType.Merchandise }
            );
            await tenantAlphaCtx.SaveChangesAsync();

            // Seed tenant beta: +200 - 75 = 125 (same IDs, different tenant)
            tenantBetaCtx.Articles.Add(new Article { Id = 1, Reference = "ART-B", Unit = "m3" });
            tenantBetaCtx.Merchandises.Add(new Merchandise { Id = 1, ArticleId = 1, PackageReference = "Standard", IsDeleted = false });
            tenantBetaCtx.Stocks.Add(new Stock { Id = 1, MerchandiseId = 1, SalesSiteId = 1, Quantity = 125 });
            tenantBetaCtx.Documents.AddRange(
                new Document { Id = 1, DocNumber = "BR-B-1", Type = DocumentTypes.supplierReceipt, StockTransactionType = TransactionType.Add, SalesSiteId = 1, CreationDate = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Document { Id = 2, DocNumber = "BL-B-1", Type = DocumentTypes.customerDeliveryNote, StockTransactionType = TransactionType.Retrieve, SalesSiteId = 1, CreationDate = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc) }
            );
            tenantBetaCtx.DocumentMerchandises.AddRange(
                new DocumentMerchandise { Id = 1, DocumentId = 1, MerchandiseId = 1, Quantity = 200, Type = LineType.Merchandise },
                new DocumentMerchandise { Id = 2, DocumentId = 2, MerchandiseId = 1, Quantity = 75, Type = LineType.Merchandise }
            );
            await tenantBetaCtx.SaveChangesAsync();

            var alphaRec = await alphaService.ReconcileAsync(1, 1);
            var betaRec = await betaService.ReconcileAsync(1, 1);

            Assert.Equal("tenant_alpha", tenantAlphaCtx.SchemaName);
            Assert.Equal("tenant_beta", tenantBetaCtx.SchemaName);
            Assert.Equal(38, alphaRec.ComputedQuantity);
            Assert.True(alphaRec.IsReconciled);
            Assert.Equal(125, betaRec.ComputedQuantity);
            Assert.True(betaRec.IsReconciled);
        }
    }
}
