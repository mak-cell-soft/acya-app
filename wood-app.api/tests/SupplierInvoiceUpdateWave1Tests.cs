using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.api.Services;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.DTOs.Config;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.core.Permissions;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using Xunit;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.tests
{
    public class SupplierInvoiceUpdateWave1Tests
    {
        private static (WoodAppContext Context, TenantContext TenantContext) CreateContext(string dbName, string tenantSlug = "socobois")
        {
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: dbName)
                .ConfigureWarnings(x =>
                    x.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
                .Options;

            var tenantContext = new TenantContext
            {
                IsEnabled = true,
                Slug = tenantSlug,
                SchemaName = $"tenant_{tenantSlug}"
            };

            return (new WoodAppContext(options, tenantContext), tenantContext);
        }

        private static DocumentController CreateController(
            WoodAppContext context,
            TenantContext tenantContext,
            IBalanceService? balanceService = null,
            int userId = 1,
            string role = "Admin",
            string? permissionsJson = null,
            string? jwtTenantSlug = "socobois",
            bool authenticated = true)
        {
            var dmRepo = new DocumentMerchandiseRepository(context);
            var stockRepo = new StockRepository(context, dmRepo);
            var docRepo = new DocumentRepository(context, stockRepo);
            var merchRepo = new MerchandiseRepository(context);
            var accountService = new AccountService(context);
            var appVarRepo = new AppVariableRepository(context);
            var cpRepo = new CounterPartRepository(context);
            var realBalanceService = balanceService ?? new BalanceService(appVarRepo, cpRepo, accountService, context);
            var approvalService = new Mock<IApprovalService>();
            var pdfService = new Mock<IPdfGenerationService>();
            var notificationService = new Mock<IAppNotificationService>();
            var emailService = new Mock<IEmailService>();
            var invoicingService = new InvoicingService(context, docRepo);

            var controller = new DocumentController(
                docRepo,
                merchRepo,
                stockRepo,
                context,
                accountService,
                realBalanceService,
                approvalService.Object,
                pdfService.Object,
                notificationService.Object,
                emailService.Object,
                invoicingService: invoicingService,
                tenantContext: tenantContext);

            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Name, "test-user"),
                new Claim(ClaimTypes.Role, role)
            };

            if (!string.IsNullOrWhiteSpace(permissionsJson))
            {
                claims.Add(new Claim("Permissions", permissionsJson));
            }

            if (!string.IsNullOrWhiteSpace(jwtTenantSlug))
            {
                claims.Add(new Claim("tenant_slug", jwtTenantSlug));
            }

            var identity = authenticated
                ? new ClaimsIdentity(claims, "TestAuth")
                : new ClaimsIdentity();

            controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(identity)
                }
            };

            return controller;
        }

        private sealed record SeedFixtures(
            SalesSite Site,
            AppUser User,
            CounterPart SupplierA,
            CounterPart SupplierB,
            AppVariable Tva19,
            AppVariable Tva7,
            AppVariable Stamp1Dt,
            Article Article19,
            Article Article7,
            Merchandise Merch19,
            Merchandise Merch7);

        private static async Task<SeedFixtures> SeedBaseAsync(WoodAppContext context)
        {
            var enterprise = new Enterprise { Id = 1, Name = "Socobois", Email = "contact@socobois.tn" };
            var site = new SalesSite { Id = 1, EnterpriseId = 1, Address = "Depot Central", IsDeleted = false, IsForSale = true };
            var user = new AppUser
            {
                Id = 1,
                EnterpriseId = 1,
                Enterprise = enterprise,
                Login = "admin",
                Email = "admin@socobois.tn",
                IsActive = true
            };
            var supplierA = new CounterPart { Id = 100, Name = "FOUNDF_2", Type = CounterPartType.Supplier, IsDeleted = false, OpeningBalance = 0 };
            var supplierB = new CounterPart { Id = 101, Name = "FOUNDF_OTHER", Type = CounterPartType.Supplier, IsDeleted = false, OpeningBalance = 0 };
            var tva19 = new AppVariable { Id = 1, Nature = "Tva", Name = "19%", Value = 19, isActive = true, isDeleted = false };
            var tva7 = new AppVariable { Id = 2, Nature = "Tva", Name = "7%", Value = 7, isActive = true, isDeleted = false };
            var stamp1Dt = new AppVariable { Id = 3, Nature = "Taxe", Name = "Timbre Fiscal", Value = 1.0, isActive = true, isDeleted = false };

            var art19 = new Article
            {
                Id = 10,
                Reference = "BOIS-19",
                Description = "Bois Rouge",
                Type = ArticleType.Merchandise,
                TvaId = tva19.Id,
                TVAs = tva19,
                SellPriceHT = 1200,
                LastPurchasePriceTTC = 1190,
                IsDeleted = false,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow
            };
            var art7 = new Article
            {
                Id = 11,
                Reference = "MDF-07",
                Description = "Panneau MDF",
                Type = ArticleType.Merchandise,
                TvaId = tva7.Id,
                TVAs = tva7,
                SellPriceHT = 500,
                LastPurchasePriceTTC = 321,
                IsDeleted = false,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow
            };

            var merch19 = new Merchandise
            {
                Id = 20,
                PackageReference = "PKG-01",
                Description = "Bois Rouge",
                ArticleId = art19.Id,
                Articles = art19,
                IsInvoicible = true,
                AllowNegativStock = false,
                IsDeleted = false,
                UpdatedById = user.Id
            };
            var merch7 = new Merchandise
            {
                Id = 21,
                PackageReference = "PKG-02",
                Description = "Panneau MDF",
                ArticleId = art7.Id,
                Articles = art7,
                IsInvoicible = true,
                AllowNegativStock = false,
                IsDeleted = false,
                UpdatedById = user.Id
            };

            context.Enterprises.Add(enterprise);
            context.SalesSites.Add(site);
            context.AppUsers.Add(user);
            context.CounterParts.AddRange(supplierA, supplierB);
            context.AppVariables.AddRange(tva19, tva7, stamp1Dt);
            context.Articles.AddRange(art19, art7);
            context.Merchandises.AddRange(merch19, merch7);
            await context.SaveChangesAsync();

            return new SeedFixtures(site, user, supplierA, supplierB, tva19, tva7, stamp1Dt, art19, art7, merch19, merch7);
        }

        private static async Task<Document> SeedDirectSupplierInvoiceAsync(
            WoodAppContext context,
            SeedFixtures f,
            int docId = 500,
            string docNumber = "FF-26-003",
            string supplierRef = "SUP-FF-26-003",
            DateTime? creationDate = null,
            double qty = 10,
            double unitPriceHt = 10122.8746,
            bool withStamp = true,
            double initialStockQty = 10)
        {
            var date = creationDate ?? new DateTime(2026, 12, 9);
            decimal costHt = InvoiceCalculationEngine.Round3((decimal)qty * (decimal)unitPriceHt);
            decimal tvaVal = InvoiceCalculationEngine.Round3(costHt * 0.19m);
            decimal costTtc = InvoiceCalculationEngine.Round3(costHt + tvaVal);
            decimal stamp = withStamp ? 1.000m : 0m;
            decimal headerTtc = InvoiceCalculationEngine.Round3(costTtc + stamp);

            var doc = new Document
            {
                Id = docId,
                Type = DocumentTypes.supplierInvoice,
                StockTransactionType = TransactionType.Add,
                DocNumber = docNumber,
                SupplierReference = supplierRef,
                Description = "Facture Directe Fournisseur via Portail Élancé",
                CreationDate = date,
                UpdateDate = date,
                IsInvoiced = true, // Matches real Élancé creation payload!
                InvoicingStatus = InvoicingStatus.NotInvoiced,
                WithHoldingTax = false,
                TotalCostHTNetDoc = (double)costHt,
                TotalCostDiscountDoc = 0,
                TotalCostTvaDoc = (double)tvaVal,
                TotalCostNetTTCDoc = (double)headerTtc,
                TaxeId = withStamp ? f.Stamp1Dt.Id : null,
                UpdatedById = f.User.Id,
                CounterPartId = f.SupplierA.Id,
                SalesSiteId = f.Site.Id,
                DocStatus = DocStatus.Validated,
                BillingStatus = BillingStatus.NotBilled,
                IsDeleted = false,
                Isservice = false
            };

            var line = new DocumentMerchandise
            {
                Document = doc,
                DocumentId = doc.Id,
                MerchandiseId = f.Merch19.Id,
                Merchandise = f.Merch19,
                Type = LineType.Merchandise,
                Quantity = qty,
                UnitPriceHT = unitPriceHt,
                CostHT = (double)costHt,
                DiscountPercentage = 0,
                CostDiscountValue = 0,
                CostNetHT = (double)costHt,
                TvaValue = (double)tvaVal,
                CostTTC = (double)costTtc,
                CreationDate = date,
                UpdateDate = date
            };
            doc.DocumentMerchandises.Add(line);

            context.Documents.Add(doc);
            context.AccountLedgers.Add(new AccountLedger
            {
                CounterPartId = f.SupplierA.Id,
                Type = DocumentTypes.supplierInvoice.ToString(),
                RelatedId = doc.Id,
                Debit = 0,
                Credit = headerTtc,
                TransactionDate = date,
                Description = $"Initial movement for {docNumber}"
            });

            if (initialStockQty > 0)
            {
                var existingStock = await context.Stocks.FirstOrDefaultAsync(s => s.MerchandiseId == f.Merch19.Id && s.SalesSiteId == f.Site.Id);
                if (existingStock == null)
                {
                    context.Stocks.Add(new Stock
                    {
                        MerchandiseId = f.Merch19.Id,
                        SalesSiteId = f.Site.Id,
                        Quantity = initialStockQty,
                        Type = TransactionType.Add,
                        UpdatedById = f.User.Id,
                        CreationDate = date,
                        UpdateDate = date
                    });
                }
                else
                {
                    existingStock.Quantity += initialStockQty;
                }
            }

            await context.SaveChangesAsync();
            return doc;
        }

        private static DocumentDto BuildUpdateDto(
            Document doc,
            SeedFixtures f,
            double newUnitPriceHt,
            double? newQty = null,
            double discountPct = 0,
            CounterPart? supplierOverride = null,
            Merchandise? merchOverride = null,
            Article? articleOverride = null,
            bool includeStamp = true,
            double? tamperedTotalTtc = null)
        {
            var merch = merchOverride ?? f.Merch19;
            var art = articleOverride ?? f.Article19;
            var qty = newQty ?? 10;
            var supplier = supplierOverride ?? f.SupplierA;

            return new DocumentDto
            {
                id = doc.Id,
                type = DocumentTypes.supplierInvoice,
                docnumber = doc.DocNumber,
                supplierReference = doc.SupplierReference,
                description = doc.Description,
                creationdate = doc.CreationDate,
                updatedbyid = f.User.Id,
                isinvoiced = true,
                docstatus = DocStatus.Validated,
                billingstatus = doc.BillingStatus,
                counterpart = new CounterPartDto { id = supplier.Id, name = supplier.Name },
                sales_site = new SiteDto { id = f.Site.Id, address = f.Site.Address },
                taxe = includeStamp ? new AppVariableDto { id = f.Stamp1Dt.Id, name = f.Stamp1Dt.Name, value = "1" } : null,
                // Deliberately pass tampered or dummy totals to verify server recalculates
                total_ht_net_doc = tamperedTotalTtc ?? 0,
                total_discount_doc = tamperedTotalTtc ?? 0,
                total_tva_doc = tamperedTotalTtc ?? 0,
                total_net_ttc = tamperedTotalTtc ?? 0,
                merchandises = new[]
                {
                    new MerchandiseDto
                    {
                        id = merch.Id,
                        line_type = LineType.Merchandise,
                        packagereference = merch.PackageReference,
                        description = merch.Description,
                        quantity = qty,
                        unit_price_ht = newUnitPriceHt,
                        discount_percentage = discountPct,
                        cost_ht = tamperedTotalTtc ?? 0,
                        cost_net_ht = tamperedTotalTtc ?? 0,
                        tva_value = tamperedTotalTtc ?? 0,
                        cost_ttc = tamperedTotalTtc ?? 0,
                        updatedbyid = f.User.Id,
                        article = new ArticleDto { id = art.Id, reference = art.Reference, type = ArticleType.Merchandise }
                    }
                }
            };
        }

        private static string? ExtractErrorCode(object? value)
        {
            if (value == null) return null;
            var json = JsonSerializer.Serialize(value);
            using var doc = JsonDocument.Parse(json);
            return doc.RootElement.TryGetProperty("code", out var prop) ? prop.GetString() : null;
        }

        // 1. Unpaid direct invoice modification
        [Fact]
        public async Task Test01_UnpaidDirectInvoiceModification_SucceedsAndUpdatesAllSubsystems()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test01_UnpaidDirectInvoiceModification_SucceedsAndUpdatesAllSubsystems));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f);
            var controller = CreateController(ctx, tenantCtx);

            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 1000.0, newQty: 10);
            var result = await controller.Update(doc.Id, dto);

            var ok = Assert.IsType<OkObjectResult>(result);
            var updated = await ctx.Documents.Include(d => d.DocumentMerchandises).FirstAsync(d => d.Id == doc.Id);

            // 10 * 1000 = 10000 HT, 19% TVA = 1900, + 1 DT stamp = 11901.000 TTC
            Assert.Equal(10000.0, updated.TotalCostHTNetDoc);
            Assert.Equal(1900.0, updated.TotalCostTvaDoc);
            Assert.Equal(11901.0, updated.TotalCostNetTTCDoc);
            Assert.Equal(BillingStatus.NotBilled, updated.BillingStatus);

            var line = Assert.Single(updated.DocumentMerchandises);
            Assert.Equal(1000.0, line.UnitPriceHT);
            Assert.Equal(10000.0, line.CostNetHT);
            Assert.Equal(11900.0, line.CostTTC);

            var priceHistory = await ctx.PurchasePriceHistories.Where(h => h.DocumentId == doc.Id).ToListAsync();
            Assert.Single(priceHistory);
            Assert.Equal(1000.0, priceHistory[0].PriceValue);

            var art = await ctx.Articles.FindAsync(f.Article19.Id);
            Assert.Equal(1190.0, art!.LastPurchasePriceTTC);

            var audit = await ctx.AuditLogs.FirstOrDefaultAsync(a => a.Action == "UpdateSupplierInvoice");
            Assert.NotNull(audit);
        }

        // 2. Partially paid invoice modification (FF-26-003 exact scenario: 12,500 DT paid)
        [Fact]
        public async Task Test02_PartiallyPaidInvoice_FF26003_PreservesPaymentRecalculatesBillingAndFixesMargin()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test02_PartiallyPaidInvoice_FF26003_PreservesPaymentRecalculatesBillingAndFixesMargin));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 10122.8746);

            // Seed existing 12,500 DT partial payment on FF-26-003
            ctx.Payments.Add(new Payment
            {
                Id = 900,
                DocumentId = doc.Id,
                CustomerId = f.SupplierA.Id,
                Amount = 12500.000m,
                PaymentDate = new DateTime(2026, 12, 9),
                PaymentMethod = "VIREMENT",
                IsDeleted = false
            });
            ctx.AccountLedgers.Add(new AccountLedger
            {
                CounterPartId = f.SupplierA.Id,
                Type = "Payment",
                RelatedId = 900,
                Debit = 12500.000m,
                Credit = 0,
                TransactionDate = new DateTime(2026, 12, 9)
            });
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            // Correct price from 10,122.8746 DT/u down to 2,000.000 DT/u (10 * 2000 = 20,000 HT -> 23,801.000 TTC >= 12,500 DT)
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 2000.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            Assert.IsType<OkObjectResult>(result);

            var updated = await ctx.Documents.FirstAsync(d => d.Id == doc.Id);
            Assert.Equal(20000.0, updated.TotalCostHTNetDoc);
            Assert.Equal(23801.0, updated.TotalCostNetTTCDoc);
            Assert.Equal(BillingStatus.PartiallyBilled, updated.BillingStatus);

            // Payment untouched
            var payment = await ctx.Payments.FindAsync(900);
            Assert.NotNull(payment);
            Assert.Equal(12500.000m, payment!.Amount);
            Assert.False(payment.IsDeleted);

            // Payment summary shows exact remaining balance: 23801 - 12500 = 11301
            var summarySvc = new DocumentPaymentSummaryService(ctx);
            var docDto = new DocumentDto(updated);
            await summarySvc.EnrichDtosAsync(new List<DocumentDto> { docDto });
            Assert.Equal(12500.0, docDto.total_paid);
            Assert.Equal(11301.0, docDto.remaining_balance);
            Assert.Equal(BillingStatus.PartiallyBilled, docDto.billingstatus);
        }

        // 3. New TTC below paid amount -> HTTP 409
        [Fact]
        public async Task Test03_NewTtcBelowPaidAmount_Returns409Conflict()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test03_NewTtcBelowPaidAmount_Returns409Conflict));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 10122.8746);

            ctx.Payments.Add(new Payment
            {
                Id = 901,
                DocumentId = doc.Id,
                CustomerId = f.SupplierA.Id,
                Amount = 12500.000m,
                PaymentDate = new DateTime(2026, 12, 9),
                IsDeleted = false
            });
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            // 10 * 1000 = 10,000 HT -> 11,901 TTC < 12,500 paid
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 1000.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var conflict = Assert.IsType<ConflictObjectResult>(result);
            Assert.Equal("NEW_TOTAL_BELOW_PAID_AMOUNT", ExtractErrorCode(conflict.Value));

            // Original DB total untouched
            var unchanged = await ctx.Documents.AsNoTracking().FirstAsync(d => d.Id == doc.Id);
            Assert.Equal(120463.208, unchanged.TotalCostNetTTCDoc);
        }

        // 4. Fully paid invoice rejection -> HTTP 409
        [Fact]
        public async Task Test04_FullyPaidInvoice_Returns409Conflict()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test04_FullyPaidInvoice_Returns409Conflict));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0); // 11901 TTC

            ctx.Payments.Add(new Payment
            {
                Id = 902,
                DocumentId = doc.Id,
                CustomerId = f.SupplierA.Id,
                Amount = 11901.000m,
                IsDeleted = false
            });
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 1200.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(409, obj.StatusCode);
            Assert.Equal("SUPPLIER_INVOICE_FULLY_PAID", ExtractErrorCode(obj.Value));
        }

        // 5. RS (Holding Tax) invoice rejection -> HTTP 409
        [Fact]
        public async Task Test05_InvoiceWithHoldingTaxRS_Returns409Conflict()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test05_InvoiceWithHoldingTaxRS_Returns409Conflict));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);

            var rs = new HoldingTax
            {
                Id = 70,
                Description = "RS 1%",
                TaxPercentage = 1,
                TaxValue = 119.01,
                NewAmountDocValue = 11781.99,
                isSigned = false,
                IsDeleted = false,
                UpdatedById = f.User.Id
            };
            ctx.HoldingTaxes.Add(rs);
            doc.WithHoldingTax = true;
            doc.HoldingTaxId = rs.Id;
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 900.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(409, obj.StatusCode);
            Assert.Equal("SUPPLIER_INVOICE_HAS_HOLDING_TAX", ExtractErrorCode(obj.Value));
        }

        // 6. Credit note rejection -> HTTP 409
        [Fact]
        public async Task Test06_InvoiceWithCreditNote_Returns409Conflict()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test06_InvoiceWithCreditNote_Returns409Conflict));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);

            var creditNote = new Document
            {
                Id = 600,
                Type = DocumentTypes.supplierInvoiceReturn,
                DocNumber = "AVF-26-001",
                TotalCostNetTTCDoc = 1190,
                CounterPartId = f.SupplierA.Id,
                SalesSiteId = f.Site.Id,
                UpdatedById = f.User.Id,
                DocStatus = DocStatus.Validated,
                IsDeleted = false
            };
            ctx.Documents.Add(creditNote);
            ctx.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
            {
                ParentDocumentId = doc.Id,
                ChildDocumentId = creditNote.Id
            });
            doc.TotalCreditNotes = 1190;
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 900.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(409, obj.StatusCode);
            Assert.Equal("SUPPLIER_INVOICE_HAS_CREDIT_NOTES", ExtractErrorCode(obj.Value));
        }

        // 7. Linked receipt rejection in BOTH relationship directions -> HTTP 409
        [Theory]
        [InlineData(true)]  // CreateInvoice direction: Parent = Invoice, Child = Receipt
        [InlineData(false)] // Convert direction: Parent = Receipt, Child = Invoice
        public async Task Test07_InvoiceLinkedToGoodsReceipt_BothDirections_Returns409Conflict(bool invoiceIsParent)
        {
            var (ctx, tenantCtx) = CreateContext($"{nameof(Test07_InvoiceLinkedToGoodsReceipt_BothDirections_Returns409Conflict)}_{invoiceIsParent}");
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);

            var receipt = new Document
            {
                Id = 610,
                Type = DocumentTypes.supplierReceipt,
                DocNumber = "BR-26-001",
                CounterPartId = f.SupplierA.Id,
                SalesSiteId = f.Site.Id,
                UpdatedById = f.User.Id,
                DocStatus = DocStatus.Validated,
                IsDeleted = false
            };
            ctx.Documents.Add(receipt);
            ctx.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
            {
                ParentDocumentId = invoiceIsParent ? doc.Id : receipt.Id,
                ChildDocumentId = invoiceIsParent ? receipt.Id : doc.Id
            });
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 900.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(409, obj.StatusCode);
            Assert.Equal("SUPPLIER_INVOICE_LINKED_TO_RECEIPT", ExtractErrorCode(obj.Value));
        }

        // 8. Merchandise return rejection -> HTTP 409
        [Fact]
        public async Task Test08_InvoiceWithMerchandiseReturn_Returns409Conflict()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test08_InvoiceWithMerchandiseReturn_Returns409Conflict));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);

            var retDoc = new Document
            {
                Id = 620,
                Type = DocumentTypes.supplierMerchandiseReturn,
                DocNumber = "RF-26-001",
                CounterPartId = f.SupplierA.Id,
                SalesSiteId = f.Site.Id,
                UpdatedById = f.User.Id,
                DocStatus = DocStatus.Validated,
                IsDeleted = false
            };
            ctx.Documents.Add(retDoc);
            ctx.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
            {
                ParentDocumentId = doc.Id,
                ChildDocumentId = retDoc.Id
            });
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 900.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(409, obj.StatusCode);
            Assert.Equal("SUPPLIER_INVOICE_HAS_RETURNS", ExtractErrorCode(obj.Value));
        }

        // 9. Supplier change rejection when payments exist -> HTTP 409
        [Fact]
        public async Task Test09_SupplierChangeWithExistingPayments_Returns409Conflict()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test09_SupplierChangeWithExistingPayments_Returns409Conflict));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 2000.0); // 23801 TTC

            ctx.Payments.Add(new Payment
            {
                Id = 905,
                DocumentId = doc.Id,
                CustomerId = f.SupplierA.Id,
                Amount = 5000.000m,
                IsDeleted = false
            });
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 2000.0, supplierOverride: f.SupplierB);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(409, obj.StatusCode);
            Assert.Equal("SUPPLIER_CHANGE_FORBIDDEN_WITH_PAYMENTS", ExtractErrorCode(obj.Value));
        }

        // 10 & 11. Server-side monetary recalculation & tampered frontend totals ignored
        [Fact]
        public async Task Test10_11_ServerSideMonetaryRecalculation_IgnoresTamperedFrontendTotals()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test10_11_ServerSideMonetaryRecalculation_IgnoresTamperedFrontendTotals));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);

            var controller = CreateController(ctx, tenantCtx);
            // Qty=3, UnitPriceHT=333.333, Discount=10%
            // CostHT = Round3(3 * 333.333) = 999.999
            // Discount = Round3(999.999 * 0.10) = 100.000
            // NetHT = 899.999
            // TVA (19%) = Round3(899.999 * 0.19) = 171.000
            // Line TTC = 1070.999; + 1.000 Stamp = 1071.999
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 333.333, newQty: 3, discountPct: 10, includeStamp: true, tamperedTotalTtc: 0.001);

            var result = await controller.Update(doc.Id, dto);
            Assert.IsType<OkObjectResult>(result);

            var updated = await ctx.Documents.Include(d => d.DocumentMerchandises).FirstAsync(d => d.Id == doc.Id);
            Assert.Equal(899.999, updated.TotalCostHTNetDoc);
            Assert.Equal(100.000, updated.TotalCostDiscountDoc);
            Assert.Equal(171.000, updated.TotalCostTvaDoc);
            Assert.Equal(1071.999, updated.TotalCostNetTTCDoc);

            var line = Assert.Single(updated.DocumentMerchandises);
            Assert.Equal(999.999, line.CostHT);
            Assert.Equal(100.000, line.CostDiscountValue);
            Assert.Equal(899.999, line.CostNetHT);
            Assert.Equal(171.000, line.TvaValue);
            Assert.Equal(1070.999, line.CostTTC);
        }

        // 12. Zero stock delta for price-only modifications
        [Fact]
        public async Task Test12_ZeroStockDelta_PriceOnlyModification_SkipsStockMutation()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test12_ZeroStockDelta_PriceOnlyModification_SkipsStockMutation));
            var f = await SeedBaseAsync(ctx);
            var originalDate = new DateTime(2026, 12, 1, 8, 0, 0, DateTimeKind.Utc);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, creationDate: originalDate, qty: 10, unitPriceHt: 1000.0, initialStockQty: 10);

            var stockBefore = await ctx.Stocks.AsNoTracking().FirstAsync(s => s.MerchandiseId == f.Merch19.Id && s.SalesSiteId == f.Site.Id);
            var controller = CreateController(ctx, tenantCtx);

            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 850.0, newQty: 10);
            var result = await controller.Update(doc.Id, dto);
            var ok = Assert.IsType<OkObjectResult>(result);

            var json = JsonSerializer.Serialize(ok.Value);
            using var parsed = JsonDocument.Parse(json);
            Assert.False(parsed.RootElement.GetProperty("stockMutated").GetBoolean());

            var stockAfter = await ctx.Stocks.AsNoTracking().FirstAsync(s => s.MerchandiseId == f.Merch19.Id && s.SalesSiteId == f.Site.Id);
            Assert.Equal(stockBefore.Quantity, stockAfter.Quantity);
            Assert.Equal(stockBefore.UpdateDate, stockAfter.UpdateDate);
        }

        // 13. Negative stock protection (AllowNegativStock = false blocks; true allows)
        [Fact]
        public async Task Test13_NegativeStockProtection_BlocksUnsafeQuantityReduction()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test13_NegativeStockProtection_BlocksUnsafeQuantityReduction));
            var f = await SeedBaseAsync(ctx);
            // Invoice originally added 10 units, but 8 were already sold so only 2 remain in stock
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0, initialStockQty: 2);

            var controller = CreateController(ctx, tenantCtx);
            // Reducing qty from 10 to 5 means netDelta = -5; resulting stock = 2 - 5 = -3 < 0 -> MUST BLOCK!
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 1000.0, newQty: 5);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(409, obj.StatusCode);
            Assert.Equal("INSUFFICIENT_STOCK_FOR_UPDATE", ExtractErrorCode(obj.Value));

            // Stock must remain untouched at 2
            var stockAfter = await ctx.Stocks.AsNoTracking().FirstAsync(s => s.MerchandiseId == f.Merch19.Id && s.SalesSiteId == f.Site.Id);
            Assert.Equal(2.0, stockAfter.Quantity);
        }

        // 14. Chronological purchase price recalculation (older invoice never overwrites newer price)
        [Fact]
        public async Task Test14_ChronologicalPurchasePrice_OlderInvoiceDoesNotOverwriteNewerPrice()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test14_ChronologicalPurchasePrice_OlderInvoiceDoesNotOverwriteNewerPrice));
            var f = await SeedBaseAsync(ctx);

            var olderDoc = await SeedDirectSupplierInvoiceAsync(
                ctx, f, docId: 510, docNumber: "FF-26-001", supplierRef: "SUP-OLD",
                creationDate: new DateTime(2026, 11, 1), qty: 10, unitPriceHt: 800.0, initialStockQty: 10);

            var newerDoc = await SeedDirectSupplierInvoiceAsync(
                ctx, f, docId: 511, docNumber: "FF-26-002", supplierRef: "SUP-NEW",
                creationDate: new DateTime(2026, 12, 1), qty: 10, unitPriceHt: 1000.0, initialStockQty: 10);

            var controller = CreateController(ctx, tenantCtx);
            // Edit the OLDER invoice to 700 HT (833 TTC/unit)
            var dto = BuildUpdateDto(olderDoc, f, newUnitPriceHt: 700.0, newQty: 10);

            var result = await controller.Update(olderDoc.Id, dto);
            Assert.IsType<OkObjectResult>(result);

            // Article.LastPurchasePriceTTC MUST remain 1190.000 (from newerDoc @ 1000 HT * 1.19), NOT 833.000!
            var art = await ctx.Articles.AsNoTracking().FirstAsync(a => a.Id == f.Article19.Id);
            Assert.Equal(1190.0, art.LastPurchasePriceTTC);
        }

        // 15. Removed invoice lines recompute LastPurchasePriceTTC for removed article
        [Fact]
        public async Task Test15_RemovedInvoiceLine_RecomputesLastPurchasePriceForRemovedArticle()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test15_RemovedInvoiceLine_RecomputesLastPurchasePriceForRemovedArticle));
            var f = await SeedBaseAsync(ctx);

            // Earlier valid invoice for Article19 at 500 HT (595 TTC)
            await SeedDirectSupplierInvoiceAsync(
                ctx, f, docId: 520, docNumber: "FF-26-010", supplierRef: "SUP-520",
                creationDate: new DateTime(2026, 11, 1), qty: 5, unitPriceHt: 500.0, initialStockQty: 5);

            // Newer invoice for Article19 at 900 HT (1071 TTC)
            var newerDoc = await SeedDirectSupplierInvoiceAsync(
                ctx, f, docId: 521, docNumber: "FF-26-011", supplierRef: "SUP-521",
                creationDate: new DateTime(2026, 12, 5), qty: 5, unitPriceHt: 900.0, initialStockQty: 10);

            f.Article19.LastPurchasePriceTTC = 1071.0;
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            // Replace Article19 line on newerDoc with Article7 (300 HT -> 321 TTC) — removing Article19 from newerDoc
            var dto = BuildUpdateDto(newerDoc, f, newUnitPriceHt: 300.0, newQty: 5, merchOverride: f.Merch7, articleOverride: f.Article7);

            var result = await controller.Update(newerDoc.Id, dto);
            Assert.IsType<OkObjectResult>(result);

            // Article19's LastPurchasePriceTTC must fall back to earlier invoice (500 * 1.19 = 595.000)
            var art19 = await ctx.Articles.AsNoTracking().FirstAsync(a => a.Id == f.Article19.Id);
            Assert.Equal(595.0, art19.LastPurchasePriceTTC);

            // Article7's LastPurchasePriceTTC updated to 300 * 1.07 = 321.000
            var art7 = await ctx.Articles.AsNoTracking().FirstAsync(a => a.Id == f.Article7.Id);
            Assert.Equal(321.0, art7.LastPurchasePriceTTC);
        }

        // 16. Ledger and supplier balance consistency
        [Fact]
        public async Task Test16_LedgerAndSupplierBalanceConsistency()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test16_LedgerAndSupplierBalanceConsistency));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0); // 11901 TTC

            var controller = CreateController(ctx, tenantCtx);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 1500.0, newQty: 10); // 17851 TTC

            var result = await controller.Update(doc.Id, dto);
            Assert.IsType<OkObjectResult>(result);

            var ledgerEntries = await ctx.AccountLedgers
                .Where(l => l.RelatedId == doc.Id && l.Type == DocumentTypes.supplierInvoice.ToString())
                .ToListAsync();

            Assert.Single(ledgerEntries);
            Assert.Equal(17851.000m, ledgerEntries[0].Credit);
            Assert.Equal(0m, ledgerEntries[0].Debit);

            var balanceVar = await ctx.AppVariables
                .FirstOrDefaultAsync(v => v.Nature == "supplierBalance" && v.Name != null && v.Name.StartsWith($"{f.SupplierA.Id}|"));
            Assert.NotNull(balanceVar);
            Assert.Equal(17851.0, balanceVar!.Value);
        }

        // 17. Transaction rollback on failure inside atomic boundary
        [Fact]
        public async Task Test17_FailureInsideTransaction_Returns500GenericAndDoesNotLeakInternalError()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test17_FailureInsideTransaction_Returns500GenericAndDoesNotLeakInternalError));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);

            var failingBalance = new Mock<IBalanceService>();
            failingBalance
                .Setup(b => b.UpdateSupplierBalanceAsync(It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()))
                .ThrowsAsync(new Exception("Simulated DB failure: secret SQL error"));

            var controller = CreateController(ctx, tenantCtx, balanceService: failingBalance.Object);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 1200.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(500, obj.StatusCode);
            Assert.Equal("INTERNAL_SERVER_ERROR", ExtractErrorCode(obj.Value));
            Assert.DoesNotContain("secret SQL error", JsonSerializer.Serialize(obj.Value));
        }

        // 18. Tenant isolation enforcement
        [Fact]
        public async Task Test18_TenantIsolation_CrossTenantJwtRejectedWith403()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test18_TenantIsolation_CrossTenantJwtRejectedWith403), tenantSlug: "socobois");
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);

            // JWT belongs to another tenant ("piqbit") while active tenant context is "socobois"
            var controller = CreateController(ctx, tenantCtx, jwtTenantSlug: "piqbit");
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 900.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(403, obj.StatusCode);
            Assert.Equal("TENANT_MISMATCH", ExtractErrorCode(obj.Value));
        }

        // 19. Backend RBAC enforcement (purchases.canUpdate) + anti-spoofing
        [Fact]
        public async Task Test19_BackendRbacEnforcement_RequiresPurchasesCanUpdate()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test19_BackendRbacEnforcement_RequiresPurchasesCanUpdate));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);

            var deniedPerms = JsonSerializer.Serialize(new AppPermissionsMap
            {
                Purchases = new ModulePermissions { CanRead = true, CanAdd = true, CanUpdate = false, CanDelete = false }
            });

            // 19a. User with Purchases.CanUpdate = false -> 403 Forbidden
            var deniedController = CreateController(ctx, tenantCtx, role: "User", permissionsJson: deniedPerms);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 900.0, newQty: 10);
            var deniedResult = await deniedController.Update(doc.Id, dto);
            var forbidden = Assert.IsType<ObjectResult>(deniedResult);
            Assert.Equal(403, forbidden.StatusCode);
            Assert.Equal("FORBIDDEN_PURCHASES_UPDATE", ExtractErrorCode(forbidden.Value));

            // 19b. Spoofing dto.type = customerInvoice on a supplierInvoice ID -> 400 DOCUMENT_TYPE_MISMATCH (cannot bypass RBAC)
            dto.type = DocumentTypes.customerInvoice;
            var spoofResult = await deniedController.Update(doc.Id, dto);
            var badReq = Assert.IsType<BadRequestObjectResult>(spoofResult);
            Assert.Equal("DOCUMENT_TYPE_MISMATCH", ExtractErrorCode(badReq.Value));

            // 19c. User with Purchases.CanUpdate = true -> 200 OK
            var allowedPerms = JsonSerializer.Serialize(new AppPermissionsMap
            {
                Purchases = new ModulePermissions { CanRead = true, CanUpdate = true }
            });
            var allowedController = CreateController(ctx, tenantCtx, role: "User", permissionsJson: allowedPerms);
            dto.type = DocumentTypes.supplierInvoice;
            var allowedResult = await allowedController.Update(doc.Id, dto);
            Assert.IsType<OkObjectResult>(allowedResult);
        }

        // 20. Deleted invoice rejection -> HTTP 409
        [Fact]
        public async Task Test20_DeletedInvoice_Returns409Conflict()
        {
            var (ctx, tenantCtx) = CreateContext(nameof(Test20_DeletedInvoice_Returns409Conflict));
            var f = await SeedBaseAsync(ctx);
            var doc = await SeedDirectSupplierInvoiceAsync(ctx, f, qty: 10, unitPriceHt: 1000.0);
            doc.IsDeleted = true;
            doc.DocStatus = DocStatus.Deleted;
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx, tenantCtx);
            var dto = BuildUpdateDto(doc, f, newUnitPriceHt: 900.0, newQty: 10);

            var result = await controller.Update(doc.Id, dto);
            var obj = Assert.IsType<ObjectResult>(result);
            Assert.Equal(409, obj.StatusCode);
            Assert.Equal("SUPPLIER_INVOICE_DELETED", ExtractErrorCode(obj.Value));
        }
    }
}
