using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.api.Services;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using Xunit;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.tests
{
    public class InvoicingFoundationTests
    {
        private static WoodAppContext CreateContext(string dbName, string tenantSlug = "socobois")
        {
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: dbName)
                .ConfigureWarnings(x => x.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
                .Options;

            var tenantContext = new TenantContext
            {
                IsEnabled = true,
                Slug = tenantSlug,
                SchemaName = $"tenant_{tenantSlug}"
            };

            return new WoodAppContext(options, tenantContext);
        }

        private static DocumentController CreateDocumentController(WoodAppContext context)
        {
            var dmRepo = new DocumentMerchandiseRepository(context);
            var stockRepo = new StockRepository(context, dmRepo);
            var docRepo = new DocumentRepository(context, stockRepo);
            var merchRepo = new MerchandiseRepository(context);
            var accountService = new Mock<IAccountService>();
            var balanceService = new Mock<IBalanceService>();
            var approvalService = new Mock<IApprovalService>();
            var pdfService = new Mock<IPdfGenerationService>();
            var notificationService = new Mock<IAppNotificationService>();
            var emailService = new Mock<IEmailService>();

            return new DocumentController(
                docRepo,
                merchRepo,
                stockRepo,
                context,
                accountService.Object,
                balanceService.Object,
                approvalService.Object,
                pdfService.Object,
                notificationService.Object,
                emailService.Object,
                invoicingService: new InvoicingService(context));
        }

        private static async Task<(AppUser User, SalesSite Site, CounterPart Customer, CounterPart Supplier, Article ArticleA, Article ArticleB, Merchandise InvMerch, Merchandise NonInvMerch)> SeedBaseAsync(WoodAppContext context)
        {
            var enterprise = new Enterprise { Id = 1, Name = "Socobois", Email = "test@socobois.tn" };
            var site = new SalesSite { Id = 1, EnterpriseId = 1, Address = "Depot 1", IsDeleted = false, IsForSale = true };
            var user = new AppUser
            {
                Id = 1,
                EnterpriseId = 1,
                Enterprise = enterprise,
                Login = "admin",
                Email = "admin@socobois.tn",
                IsActive = true
            };
            var customer = new CounterPart { Id = 10, Name = "Client Alpha", Type = CounterPartType.Customer, IsDeleted = false };
            var supplier = new CounterPart { Id = 20, Name = "Fournisseur Beta", Type = CounterPartType.Supplier, IsDeleted = false };
            var tva19 = new AppVariable { Id = 1, Nature = "Tva", Name = "TVA 19%", Value = 19, isActive = true, isDeleted = false };
            var tva7 = new AppVariable { Id = 2, Nature = "Tva", Name = "TVA 7%", Value = 7, isActive = true, isDeleted = false };
            var parentCat = new ms.webapp.api.acya.core.Entities.Categories.Parent { Id = 1, Reference = "MAT", Description = "Matériaux", IsDeleted = false };
            var firstChild = new ms.webapp.api.acya.core.Entities.Categories.FirstChild { Id = 1, Reference = "GEN", Description = "Général", IdParent = 1, IsDeleted = false };

            var articleA = new Article
            {
                Id = 100,
                Reference = "FER-12",
                Description = "Fer à béton 12mm",
                Unit = "U",
                Type = ArticleType.Merchandise,
                ParentId = 1,
                FirstChildId = 1,
                TvaId = 1,
                TVAs = tva19,
                IsDeleted = false
            };
            var articleB = new Article
            {
                Id = 101,
                Reference = "GRAV-01",
                Description = "Gravier non facturable",
                Unit = "M3",
                Type = ArticleType.Merchandise,
                ParentId = 1,
                FirstChildId = 1,
                TvaId = 2,
                TVAs = tva7,
                IsDeleted = false
            };

            var invMerch = new Merchandise
            {
                Id = 500,
                ArticleId = 100,
                Articles = articleA,
                PackageReference = "LOT-FER-1",
                Description = "Fer facturable",
                IsInvoicible = true,
                AllowNegativStock = true,
                IsDeleted = false
            };
            var nonInvMerch = new Merchandise
            {
                Id = 501,
                ArticleId = 101,
                Articles = articleB,
                PackageReference = "LOT-GRAV-1",
                Description = "Gravier non facturable",
                IsInvoicible = false,
                AllowNegativStock = true,
                IsDeleted = false
            };

            context.Enterprises.Add(enterprise);
            context.SalesSites.Add(site);
            context.AppUsers.Add(user);
            context.CounterParts.AddRange(customer, supplier);
            context.AppVariables.AddRange(tva19, tva7);
            context.Parents.Add(parentCat);
            context.FirstChildren.Add(firstChild);
            context.Articles.AddRange(articleA, articleB);
            context.Merchandises.AddRange(invMerch, nonInvMerch);
            await context.SaveChangesAsync();

            return (user, site, customer, supplier, articleA, articleB, invMerch, nonInvMerch);
        }

        [Fact]
        public void InvoiceCalculationEngine_GuaranteesExactDecimalInvariants_WithMultiRateVatGroupedDiscountAndStamp()
        {
            var lines = new List<InvoiceLineCalculationInput>
            {
                new()
                {
                    SourceBlDocumentId = 1,
                    SourceBlLineId = 10,
                    MerchandiseId = 500,
                    LineType = LineType.Merchandise,
                    Quantity = 3m,
                    UnitPriceHt = 125.335m, // 376.005 HT
                    LineDiscountPercentage = 10m,
                    TvaRatePercentage = 19m
                },
                new()
                {
                    SourceBlDocumentId = 1,
                    SourceBlLineId = 11,
                    MerchandiseId = 502,
                    LineType = LineType.Merchandise,
                    Quantity = 2.5m,
                    UnitPriceHt = 80m, // 200.000 HT
                    LineDiscountPercentage = 0m,
                    TvaRatePercentage = 7m
                },
                new()
                {
                    SourceBlDocumentId = 1,
                    SourceBlLineId = 12,
                    MerchandiseId = null,
                    LineType = LineType.TransportFee,
                    Quantity = 1m,
                    UnitPriceHt = 100m,
                    LineDiscountPercentage = 0m,
                    TvaRatePercentage = 0m // Must default to 19% per Decision D6
                }
            };

            var summary = InvoiceCalculationEngine.Calculate(lines, groupedDiscountPercent: 5m, fiscalStampAmount: 1.000m);

            Assert.Equal(3, summary.Lines.Count);
            // Line 1: 10% line discount + 5% grouped discount => effective 14.50%
            Assert.Equal(14.50m, summary.Lines[0].EffectiveDiscountPercentage);
            // Line 3: TransportFee defaults to 19% VAT
            Assert.Equal(19m, summary.Lines[2].TvaRatePercentage);

            // Strict Header == Sum(Lines) invariants (0.000 DT variance — eliminates DiscountDivergent)
            Assert.Equal(summary.Lines.Sum(l => l.CostNetHt), summary.TotalCostHtNetDoc);
            Assert.Equal(summary.Lines.Sum(l => l.CostDiscountValue), summary.TotalCostDiscountDoc);
            Assert.Equal(summary.Lines.Sum(l => l.TvaValue), summary.TotalCostTvaDoc);
            Assert.Equal(
                summary.TotalCostHtNetDoc + summary.TotalCostTvaDoc + 1.000m,
                summary.TotalCostNetTtcDoc);
        }

        [Fact]
        public async Task EvaluateBlLinesEligibility_ExcludesNonInvoicibleAfterPostBlFlagFlip_AndRejectsAllNonInvoicibleBl()
        {
            await using var context = CreateContext(nameof(EvaluateBlLinesEligibility_ExcludesNonInvoicibleAfterPostBlFlagFlip_AndRejectsAllNonInvoicibleBl));
            var seeded = await SeedBaseAsync(context);

            // Reproduce exact stakeholder scenario: BL created while merchandise was IsInvoicible = true
            var bl = new Document
            {
                Id = 900,
                Type = DocumentTypes.customerDeliveryNote,
                DocNumber = "BL-26-001",
                CounterPartId = seeded.Customer.Id,
                SalesSiteId = seeded.Site.Id,
                IsInvoiced = false,
                InvoicingStatus = InvoicingStatus.NotInvoiced,
                IsDeleted = false
            };
            context.Documents.Add(bl);
            context.DocumentMerchandises.Add(new DocumentMerchandise
            {
                Id = 9001,
                DocumentId = bl.Id,
                MerchandiseId = seeded.InvMerch.Id,
                Type = LineType.Merchandise,
                Quantity = 5,
                UnitPriceHT = 100,
                CostHT = 500,
                CostNetHT = 500,
                TvaValue = 95,
                CostTTC = 595
            });
            await context.SaveChangesAsync();

            // Stakeholder edits merchandise in Settings -> Stock and flips IsInvoicible = false
            seeded.InvMerch.IsInvoicible = false;
            await context.SaveChangesAsync();

            var service = new InvoicingService(context);
            var eval = await service.EvaluateBlLinesEligibilityAsync(new[] { bl.Id });

            Assert.False(eval.IsValid);
            Assert.Equal("NO_INVOICEABLE_LINES", eval.ErrorCode);
            Assert.Empty(eval.EligibleLines);
            Assert.Contains(9001, eval.ExcludedNonInvoicibleLineIds);
            Assert.Contains(seeded.InvMerch.Id, eval.ExcludedNonInvoicibleMerchandiseIds);
        }

        [Fact]
        public async Task EvaluateBlLinesEligibility_MixedBl_IncludesInvoicibleAndTransportFee_ExcludesNonInvoicible_AndRespectsAllocations()
        {
            await using var context = CreateContext(nameof(EvaluateBlLinesEligibility_MixedBl_IncludesInvoicibleAndTransportFee_ExcludesNonInvoicible_AndRespectsAllocations));
            var seeded = await SeedBaseAsync(context);

            var bl = new Document
            {
                Id = 910,
                Type = DocumentTypes.customerDeliveryNote,
                DocNumber = "BL-26-010",
                CounterPartId = seeded.Customer.Id,
                SalesSiteId = seeded.Site.Id,
                IsInvoiced = false,
                InvoicingStatus = InvoicingStatus.PartiallyInvoiced,
                IsDeleted = false
            };
            context.Documents.Add(bl);
            context.DocumentMerchandises.AddRange(
                new DocumentMerchandise
                {
                    Id = 9101,
                    DocumentId = bl.Id,
                    MerchandiseId = seeded.InvMerch.Id,
                    Type = LineType.Merchandise,
                    Quantity = 10,
                    QuantityInvoiced = 4m, // 6 remaining
                    UnitPriceHT = 50,
                    CostHT = 500,
                    CostNetHT = 500,
                    TvaValue = 95,
                    CostTTC = 595
                },
                new DocumentMerchandise
                {
                    Id = 9102,
                    DocumentId = bl.Id,
                    MerchandiseId = seeded.NonInvMerch.Id,
                    Type = LineType.Merchandise,
                    Quantity = 3,
                    UnitPriceHT = 100,
                    CostHT = 300,
                    CostNetHT = 300,
                    TvaValue = 21,
                    CostTTC = 321
                },
                new DocumentMerchandise
                {
                    Id = 9103,
                    DocumentId = bl.Id,
                    MerchandiseId = null,
                    Type = LineType.TransportFee,
                    Description = "Transport",
                    Quantity = 1,
                    UnitPriceHT = 80,
                    CostHT = 80,
                    CostNetHT = 80,
                    TvaValue = 15.2,
                    CostTTC = 95.2
                }
            );
            await context.SaveChangesAsync();

            var service = new InvoicingService(context);
            var eval = await service.EvaluateBlLinesEligibilityAsync(new[] { bl.Id });

            Assert.True(eval.IsValid);
            Assert.Equal(2, eval.EligibleLines.Count);
            Assert.Single(eval.ExcludedNonInvoicibleLineIds, 9102);

            var ferLine = Assert.Single(eval.EligibleLines, l => l.SourceBlLineId == 9101);
            Assert.Equal(6m, ferLine.Quantity);
            Assert.Equal(19m, ferLine.TvaRatePercentage);

            var transportLine = Assert.Single(eval.EligibleLines, l => l.SourceBlLineId == 9103);
            Assert.Equal(LineType.TransportFee, transportLine.LineType);
            Assert.Equal(19m, transportLine.TvaRatePercentage);
        }

        [Fact]
        public async Task EvaluateBlLinesEligibility_RejectsDeletedAndAlreadyInvoicedBls()
        {
            await using var context = CreateContext(nameof(EvaluateBlLinesEligibility_RejectsDeletedAndAlreadyInvoicedBls));
            var seeded = await SeedBaseAsync(context);

            context.Documents.AddRange(
                new Document { Id = 920, Type = DocumentTypes.customerDeliveryNote, DocNumber = "BL-DEL", CounterPartId = seeded.Customer.Id, SalesSiteId = seeded.Site.Id, IsDeleted = true },
                new Document { Id = 921, Type = DocumentTypes.customerDeliveryNote, DocNumber = "BL-INV", CounterPartId = seeded.Customer.Id, SalesSiteId = seeded.Site.Id, IsDeleted = false, IsInvoiced = true, InvoicingStatus = InvoicingStatus.FullyInvoiced }
            );
            await context.SaveChangesAsync();

            var service = new InvoicingService(context);

            var deletedEval = await service.EvaluateBlLinesEligibilityAsync(new[] { 920 });
            Assert.False(deletedEval.IsValid);
            Assert.Equal("BL_DELETED", deletedEval.ErrorCode);

            var invoicedEval = await service.EvaluateBlLinesEligibilityAsync(new[] { 921 });
            Assert.False(invoicedEval.IsValid);
            Assert.Equal("BL_ALREADY_INVOICED", invoicedEval.ErrorCode);
        }

        [Fact]
        public void InvoicingService_RowLockSqlAndAdvisoryLockKey_ValidateSchemaAndIsolateTenants()
        {
            using var context = CreateContext(nameof(InvoicingService_RowLockSqlAndAdvisoryLockKey_ValidateSchemaAndIsolateTenants));
            var service = new InvoicingService(context);

            var validSql = service.BuildSchemaSafeDocumentRowLockSql("tenant_socobois");
            Assert.Equal("SELECT id FROM \"tenant_socobois\".tbl_document WHERE id = ANY(@blIds) ORDER BY id FOR UPDATE", validSql);

            Assert.Throws<ArgumentException>(() => service.BuildSchemaSafeDocumentRowLockSql("tenant_a; DROP TABLE tbl_document;--"));
            Assert.Throws<ArgumentException>(() => service.BuildSchemaSafeDocumentRowLockSql("TENANT_UPPER"));
            Assert.Throws<ArgumentException>(() => service.BuildSchemaSafeDocumentRowLockSql(""));

            var keyA = service.ComputeTenantPrefixAdvisoryLockKey("tenant_socobois", "FC");
            var keyB = service.ComputeTenantPrefixAdvisoryLockKey("tenant_socofeb", "FC");
            var keyARepeat = service.ComputeTenantPrefixAdvisoryLockKey("tenant_socobois", "fc");
            Assert.Equal(keyA, keyARepeat);
            Assert.NotEqual(keyA, keyB);
        }

        [Fact]
        public async Task DocumentController_Add_RejectsNonInvoicibleOnDirectCustomerInvoice_EvenWhenClientSpoofsTrue()
        {
            await using var context = CreateContext(nameof(DocumentController_Add_RejectsNonInvoicibleOnDirectCustomerInvoice_EvenWhenClientSpoofsTrue));
            var seeded = await SeedBaseAsync(context);
            var controller = CreateDocumentController(context);

            var dto = new DocumentDto
            {
                type = DocumentTypes.customerInvoice,
                stocktransactiontype = TransactionType.Retrieve,
                updatedbyid = seeded.User.Id,
                counterpart = new CounterPartDto { id = seeded.Customer.Id },
                sales_site = new SiteDto { id = seeded.Site.Id },
                creationdate = DateTime.UtcNow,
                docstatus = DocStatus.Validated,
                billingstatus = BillingStatus.NotBilled,
                total_ht_net_doc = 300,
                total_tva_doc = 21,
                total_net_ttc = 321,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        id = seeded.NonInvMerch.Id,
                        line_type = LineType.Merchandise,
                        isinvoicible = true, // Spoofed by client — backend MUST ignore and read DB false!
                        quantity = 3,
                        unit_price_ht = 100,
                        cost_ht = 300,
                        cost_net_ht = 300,
                        tva_value = 21,
                        cost_ttc = 321,
                        article = new ArticleDto { id = seeded.ArticleB.Id, type = ArticleType.Merchandise }
                    }
                }
            };

            var actionResult = await controller.Add(dto);
            var badRequest = Assert.IsType<BadRequestObjectResult>(actionResult);
            var json = JsonSerializer.Serialize(badRequest.Value);
            Assert.Contains("MERCHANDISE_NOT_INVOICIBLE", json);
            Assert.Contains(seeded.NonInvMerch.Id.ToString(), json);
        }

        [Fact]
        public async Task DocumentController_Add_AllowsNonInvoicibleOnSupplierInvoiceAndCustomerDeliveryNote()
        {
            await using var context = CreateContext(nameof(DocumentController_Add_AllowsNonInvoicibleOnSupplierInvoiceAndCustomerDeliveryNote));
            var seeded = await SeedBaseAsync(context);
            var controller = CreateDocumentController(context);

            // 1. Supplier Invoice (Decision D4 — independent of IsInvoicible)
            var supplierInvoiceDto = new DocumentDto
            {
                type = DocumentTypes.supplierInvoice,
                stocktransactiontype = TransactionType.None,
                updatedbyid = seeded.User.Id,
                counterpart = new CounterPartDto { id = seeded.Supplier.Id },
                sales_site = new SiteDto { id = seeded.Site.Id },
                creationdate = DateTime.UtcNow,
                docstatus = DocStatus.Validated,
                billingstatus = BillingStatus.NotBilled,
                total_ht_net_doc = 300,
                total_tva_doc = 21,
                total_net_ttc = 321,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        id = seeded.NonInvMerch.Id,
                        line_type = LineType.Merchandise,
                        quantity = 3,
                        unit_price_ht = 100,
                        cost_ht = 300,
                        cost_net_ht = 300,
                        tva_value = 21,
                        cost_ttc = 321,
                        article = new ArticleDto { id = seeded.ArticleB.Id, type = ArticleType.Merchandise }
                    }
                }
            };

            var supplierResult = await controller.Add(supplierInvoiceDto, bypassStockUpdate: true);
            Assert.True(
                supplierResult is OkObjectResult,
                $"Expected OkObjectResult for supplierInvoice, got {supplierResult?.GetType().Name}: {(supplierResult as ObjectResult)?.Value}");

            // 2. Customer Delivery Note (BL) — allowed to deliver non-invoiceable goods
            var blDto = new DocumentDto
            {
                type = DocumentTypes.customerDeliveryNote,
                stocktransactiontype = TransactionType.None,
                updatedbyid = seeded.User.Id,
                counterpart = new CounterPartDto { id = seeded.Customer.Id },
                sales_site = new SiteDto { id = seeded.Site.Id },
                creationdate = DateTime.UtcNow,
                docstatus = DocStatus.Validated,
                billingstatus = BillingStatus.NotBilled,
                total_ht_net_doc = 300,
                total_tva_doc = 21,
                total_net_ttc = 321,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        id = seeded.NonInvMerch.Id,
                        line_type = LineType.Merchandise,
                        quantity = 3,
                        unit_price_ht = 100,
                        cost_ht = 300,
                        cost_net_ht = 300,
                        tva_value = 21,
                        cost_ttc = 321,
                        article = new ArticleDto { id = seeded.ArticleB.Id, type = ArticleType.Merchandise }
                    }
                }
            };

            var blResult = await controller.Add(blDto, bypassStockUpdate: true);
            Assert.IsType<OkObjectResult>(blResult);
        }

        [Fact]
        public async Task DocumentController_Update_RejectsAddingNonInvoicibleMerchandiseToCustomerInvoice()
        {
            await using var context = CreateContext(nameof(DocumentController_Update_RejectsAddingNonInvoicibleMerchandiseToCustomerInvoice));
            var seeded = await SeedBaseAsync(context);
            var controller = CreateDocumentController(context);

            var existingInvoice = new Document
            {
                Id = 950,
                Type = DocumentTypes.customerInvoice,
                DocNumber = "FC-26-050",
                CounterPartId = seeded.Customer.Id,
                SalesSiteId = seeded.Site.Id,
                UpdatedById = seeded.User.Id,
                CreationDate = DateTime.UtcNow,
                DocStatus = DocStatus.Validated,
                BillingStatus = BillingStatus.NotBilled,
                TotalCostHTNetDoc = 100,
                TotalCostTvaDoc = 19,
                TotalCostNetTTCDoc = 119
            };
            context.Documents.Add(existingInvoice);
            context.DocumentMerchandises.Add(new DocumentMerchandise
            {
                Id = 9501,
                DocumentId = existingInvoice.Id,
                MerchandiseId = seeded.InvMerch.Id,
                Type = LineType.Merchandise,
                Quantity = 1,
                UnitPriceHT = 100,
                CostHT = 100,
                CostNetHT = 100,
                TvaValue = 19,
                CostTTC = 119
            });
            await context.SaveChangesAsync();

            var updateDto = new DocumentDto
            {
                id = existingInvoice.Id,
                type = DocumentTypes.customerInvoice,
                updatedbyid = seeded.User.Id,
                counterpart = new CounterPartDto { id = seeded.Customer.Id },
                sales_site = new SiteDto { id = seeded.Site.Id },
                creationdate = existingInvoice.CreationDate,
                docstatus = DocStatus.Validated,
                billingstatus = BillingStatus.NotBilled,
                total_ht_net_doc = 300,
                total_tva_doc = 21,
                total_net_ttc = 321,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        id = seeded.NonInvMerch.Id,
                        line_type = LineType.Merchandise,
                        isinvoicible = true,
                        quantity = 3,
                        unit_price_ht = 100,
                        cost_ht = 300,
                        cost_net_ht = 300,
                        tva_value = 21,
                        cost_ttc = 321,
                        article = new ArticleDto { id = seeded.ArticleB.Id, type = ArticleType.Merchandise }
                    }
                }
            };

            var result = await controller.Update(existingInvoice.Id, updateDto);
            var badRequest = Assert.IsType<BadRequestObjectResult>(result);
            var json = JsonSerializer.Serialize(badRequest.Value);
            Assert.Contains("MERCHANDISE_NOT_INVOICIBLE", json);
        }

        [Fact]
        public async Task DocumentController_GetByType_ReadsOwnInvoiceLinesFirst_NeverLeakingExcludedChildBlLines()
        {
            await using var context = CreateContext(nameof(DocumentController_GetByType_ReadsOwnInvoiceLinesFirst_NeverLeakingExcludedChildBlLines));
            var seeded = await SeedBaseAsync(context);

            var bl = new Document
            {
                Id = 960,
                Type = DocumentTypes.customerDeliveryNote,
                DocNumber = "BL-26-060",
                CounterPartId = seeded.Customer.Id,
                SalesSiteId = seeded.Site.Id,
                IsDeleted = false
            };
            var invoice = new Document
            {
                Id = 961,
                Type = DocumentTypes.customerInvoice,
                DocNumber = "FC-26-061",
                CounterPartId = seeded.Customer.Id,
                SalesSiteId = seeded.Site.Id,
                IsDeleted = false
            };

            context.Documents.AddRange(bl, invoice);
            context.DocumentMerchandises.AddRange(
                // BL has BOTH invoiceable Fer and non-invoiceable Gravier
                new DocumentMerchandise { Id = 9601, DocumentId = bl.Id, MerchandiseId = seeded.InvMerch.Id, Type = LineType.Merchandise, Quantity = 5, UnitPriceHT = 100, CostHT = 500, CostNetHT = 500, TvaValue = 95, CostTTC = 595 },
                new DocumentMerchandise { Id = 9602, DocumentId = bl.Id, MerchandiseId = seeded.NonInvMerch.Id, Type = LineType.Merchandise, Quantity = 2, UnitPriceHT = 100, CostHT = 200, CostNetHT = 200, TvaValue = 14, CostTTC = 214 },
                // Invoice persists ONLY Fer
                new DocumentMerchandise { Id = 9611, DocumentId = invoice.Id, MerchandiseId = seeded.InvMerch.Id, Type = LineType.Merchandise, Quantity = 5, UnitPriceHT = 100, CostHT = 500, CostNetHT = 500, TvaValue = 95, CostTTC = 595 }
            );
            context.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
            {
                ParentDocumentId = invoice.Id,
                ChildDocumentId = bl.Id
            });
            await context.SaveChangesAsync();

            var controller = CreateDocumentController(context);
            var actionResult = await controller.GetByType(DocumentTypes.customerInvoice);
            var ok = Assert.IsType<OkObjectResult>(actionResult.Result);
            var dtos = Assert.IsAssignableFrom<IEnumerable<DocumentDto>>(ok.Value).ToList();

            var invDto = Assert.Single(dtos, d => d.id == invoice.Id);
            Assert.NotNull(invDto.merchandises);
            var line = Assert.Single(invDto.merchandises!);
            Assert.Equal(seeded.InvMerch.Id, line.id);
            Assert.DoesNotContain(invDto.merchandises!, m => m.id == seeded.NonInvMerch.Id);
            Assert.NotNull(invDto.deliveryNoteDocNumbers);
            Assert.Contains("BL-26-060", invDto.deliveryNoteDocNumbers!);
        }
    }
}
