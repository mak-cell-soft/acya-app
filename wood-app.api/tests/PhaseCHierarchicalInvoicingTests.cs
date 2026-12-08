using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;
using ms.webapp.api.acya.Services;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.api.Services;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.DTOs.Config;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using Xunit;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.tests
{
    public class PhaseCHierarchicalInvoicingTests
    {
        private static WoodAppContext CreateContext(string dbName, string tenantSlug = "socobois")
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

            return new WoodAppContext(options, tenantContext);
        }

        private static DocumentController CreateController(
            WoodAppContext context,
            IAccountService? accountService = null,
            int userId = 1)
        {
            var dmRepo = new DocumentMerchandiseRepository(context);
            var stockRepo = new StockRepository(context, dmRepo);
            var docRepo = new DocumentRepository(context, stockRepo);
            var merchRepo = new MerchandiseRepository(context);
            var realAccountService = accountService ?? new AccountService(context);
            var balanceService = new Mock<IBalanceService>();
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
                realAccountService,
                balanceService.Object,
                approvalService.Object,
                pdfService.Object,
                notificationService.Object,
                emailService.Object,
                invoicingService: invoicingService);

            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, "Admin")
            };
            controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"))
                }
            };

            return controller;
        }

        private sealed record SeedData(
            SalesSite Site,
            AppUser User,
            CounterPart CustomerA,
            CounterPart CustomerB,
            CounterPart Supplier,
            AppVariable Stamp1Dt,
            Merchandise InvMerch19,
            Merchandise InvMerch7,
            Merchandise NonInvMerch,
            Merchandise DeletedMerch);

        private static async Task<SeedData> SeedAsync(WoodAppContext context)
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
            var customerA = new CounterPart { Id = 10, Name = "Client Alpha", Type = CounterPartType.Customer, IsDeleted = false };
            var customerB = new CounterPart { Id = 11, Name = "Client Beta", Type = CounterPartType.Customer, IsDeleted = false };
            var supplier = new CounterPart { Id = 20, Name = "Fournisseur Gamma", Type = CounterPartType.Supplier, IsDeleted = false };

            var tva19 = new AppVariable { Id = 1, Nature = "Tva", Name = "TVA 19%", Value = 19, isActive = true, isDeleted = false };
            var tva7 = new AppVariable { Id = 2, Nature = "Tva", Name = "TVA 7%", Value = 7, isActive = true, isDeleted = false };
            var stamp1 = new AppVariable { Id = 3, Nature = "Taxe", Name = "Timbre 1 DT", Value = 1.0, isActive = true, isDeleted = false, isDefault = true };

            var parent = new ms.webapp.api.acya.core.Entities.Categories.Parent { Id = 1, Reference = "BOIS", Description = "Bois", IsDeleted = false };
            var firstChild = new ms.webapp.api.acya.core.Entities.Categories.FirstChild { Id = 1, Reference = "PL", Description = "Planches", IdParent = 1, IsDeleted = false };

            var article19 = new Article
            {
                Id = 100,
                Reference = "BOIS-19",
                Description = "Bois Rouge 19%",
                Unit = "M3",
                Type = ArticleType.Merchandise,
                ParentId = 1,
                Parents = parent,
                FirstChildId = 1,
                FirstChildren = firstChild,
                TvaId = 1,
                TVAs = tva19,
                IsDeleted = false
            };

            var article7 = new Article
            {
                Id = 101,
                Reference = "BOIS-07",
                Description = "Panneau Agricole 7%",
                Unit = "U",
                Type = ArticleType.Merchandise,
                ParentId = 1,
                Parents = parent,
                FirstChildId = 1,
                FirstChildren = firstChild,
                TvaId = 2,
                TVAs = tva7,
                IsDeleted = false
            };

            var invMerch19 = new Merchandise
            {
                Id = 500,
                ArticleId = 100,
                Articles = article19,
                PackageReference = "LOT-19",
                Description = "Bois facturable 19%",
                IsInvoicible = true,
                AllowNegativStock = true,
                IsDeleted = false
            };

            var invMerch7 = new Merchandise
            {
                Id = 501,
                ArticleId = 101,
                Articles = article7,
                PackageReference = "LOT-07",
                Description = "Panneau facturable 7%",
                IsInvoicible = true,
                AllowNegativStock = true,
                IsDeleted = false
            };

            var nonInvMerch = new Merchandise
            {
                Id = 502,
                ArticleId = 100,
                Articles = article19,
                PackageReference = "LOT-NONINV",
                Description = "Chute non facturable",
                IsInvoicible = false,
                AllowNegativStock = true,
                IsDeleted = false
            };

            var deletedMerch = new Merchandise
            {
                Id = 503,
                ArticleId = 100,
                Articles = article19,
                PackageReference = "LOT-DEL",
                Description = "Lot supprimé",
                IsInvoicible = true,
                AllowNegativStock = true,
                IsDeleted = true
            };

            context.Enterprises.Add(enterprise);
            context.SalesSites.Add(site);
            context.AppUsers.Add(user);
            context.CounterParts.AddRange(customerA, customerB, supplier);
            context.AppVariables.AddRange(tva19, tva7, stamp1);
            context.Parents.Add(parent);
            context.FirstChildren.Add(firstChild);
            context.Articles.AddRange(article19, article7);
            context.Merchandises.AddRange(invMerch19, invMerch7, nonInvMerch, deletedMerch);
            await context.SaveChangesAsync();

            return new SeedData(site, user, customerA, customerB, supplier, stamp1, invMerch19, invMerch7, nonInvMerch, deletedMerch);
        }

        private static async Task<Document> SeedBlAsync(
            WoodAppContext context,
            int blId,
            string docNumber,
            int customerId,
            DateTime creationDate,
            params (int LineId, int? MerchandiseId, LineType Type, double Qty, double UnitPriceHt, double DiscountPct, double TvaPct, string? Desc)[] lines)
        {
            double totalHtNet = 0;
            double totalDisc = 0;
            double totalTva = 0;
            double totalTtc = 0;

            var doc = new Document
            {
                Id = blId,
                Type = DocumentTypes.customerDeliveryNote,
                DocNumber = docNumber,
                CounterPartId = customerId,
                SalesSiteId = 1,
                UpdatedById = 1,
                CreationDate = creationDate,
                UpdateDate = creationDate,
                DocStatus = DocStatus.Validated,
                BillingStatus = BillingStatus.NotBilled,
                IsInvoiced = false,
                InvoicingStatus = InvoicingStatus.NotInvoiced,
                IsDeleted = false,
                Currency = "TND",
                ExchangeRate = 1.0
            };

            var dmList = new List<DocumentMerchandise>();
            foreach (var l in lines)
            {
                decimal qty = (decimal)l.Qty;
                decimal pu = (decimal)l.UnitPriceHt;
                decimal discPct = (decimal)l.DiscountPct;
                decimal tvaPct = (decimal)l.TvaPct;

                decimal costHt = Math.Round(qty * pu, 3, MidpointRounding.AwayFromZero);
                decimal discVal = Math.Round(costHt * discPct / 100m, 3, MidpointRounding.AwayFromZero);
                decimal netHt = costHt - discVal;
                decimal tvaVal = Math.Round(netHt * tvaPct / 100m, 3, MidpointRounding.AwayFromZero);
                decimal ttc = netHt + tvaVal;

                totalHtNet += (double)netHt;
                totalDisc += (double)discVal;
                totalTva += (double)tvaVal;
                totalTtc += (double)ttc;

                dmList.Add(new DocumentMerchandise
                {
                    Id = l.LineId,
                    DocumentId = blId,
                    MerchandiseId = l.MerchandiseId ?? 0,
                    Type = l.Type,
                    Description = l.Desc,
                    Quantity = l.Qty,
                    QuantityInvoiced = 0m,
                    UnitPriceHT = l.UnitPriceHt,
                    CostHT = (double)costHt,
                    DiscountPercentage = l.DiscountPct,
                    CostDiscountValue = (double)discVal,
                    CostNetHT = (double)netHt,
                    TvaValue = (double)tvaVal,
                    CostTTC = (double)ttc
                });
            }

            doc.TotalCostHTNetDoc = Math.Round(totalHtNet, 3, MidpointRounding.AwayFromZero);
            doc.TotalCostDiscountDoc = Math.Round(totalDisc, 3, MidpointRounding.AwayFromZero);
            doc.TotalCostTvaDoc = Math.Round(totalTva, 3, MidpointRounding.AwayFromZero);
            doc.TotalCostNetTTCDoc = Math.Round(totalTtc, 3, MidpointRounding.AwayFromZero);

            context.Documents.Add(doc);
            context.DocumentMerchandises.AddRange(dmList);
            await context.SaveChangesAsync();

            var accountService = new AccountService(context);
            await accountService.AddLedgerEntryAsync(
                customerId,
                DocumentTypes.customerDeliveryNote.ToString(),
                (decimal)doc.TotalCostNetTTCDoc,
                doc.Id,
                $"Bon de Livraison {doc.DocNumber}",
                isSupplierSide: false,
                transactionDate: creationDate);
            return doc;
        }

        private static GenerateInvoiceDto BuildInvoiceRequest(
            int customerId,
            int stampTaxId,
            int[] blIds,
            List<SelectedInvoiceLineDto>? selectedLines,
            decimal groupedDiscountPercent = 0m,
            bool allowCrossCustomer = false,
            double spoofedTotalTtc = 0.0)
        {
            return new GenerateInvoiceDto
            {
                invoiceDoc = new DocumentDto
                {
                    type = DocumentTypes.customerInvoice,
                    counterpart = new CounterPartDto { id = customerId },
                    sales_site = new SiteDto { id = 1 },
                    taxe = new AppVariableDto { id = stampTaxId },
                    docstatus = DocStatus.Validated,
                    billingstatus = BillingStatus.NotBilled,
                    updatedbyid = 1,
                    creationdate = DateTime.UtcNow,
                    currency = "TND",
                    exchangeRate = 1.0,
                    total_net_ttc = spoofedTotalTtc,
                    total_ht_net_doc = spoofedTotalTtc
                },
                docChildrenIds = blIds,
                selectedLines = selectedLines,
                groupedDiscountPercent = groupedDiscountPercent,
                allowCrossCustomer = allowCrossCustomer
            };
        }

        // 1. GET /api/Document/invoiceable-bls across daily, customer, single modes
        [Fact]
        public async Task GetInvoiceableBls_DailyCustomerSingleModes_ReturnsAccurateEligibilityAndTransportLines()
        {
            using var ctx = CreateContext(nameof(GetInvoiceableBls_DailyCustomerSingleModes_ReturnsAccurateEligibilityAndTransportLines));
            var seed = await SeedAsync(ctx);
            var day = new DateTime(2026, 12, 8, 10, 0, 0, DateTimeKind.Utc);

            await SeedBlAsync(ctx, 1001, "BL-2026-0001", seed.CustomerA.Id, day,
                (10001, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null),
                (10002, seed.NonInvMerch.Id, LineType.Merchandise, 5, 200, 0, 19, null),
                (10003, null, LineType.TransportFee, 1, 50, 0, 19, "Livraison camion"));

            await SeedBlAsync(ctx, 1002, "BL-2026-0002", seed.CustomerB.Id, day,
                (10004, seed.InvMerch7.Id, LineType.Merchandise, 4, 250, 0, 7, null));

            var controller = CreateController(ctx);

            // Daily mode: returns both customers' BLs
            var dailyAction = await controller.GetInvoiceableBls("daily", date: day);
            var dailyRes = Assert.IsType<OkObjectResult>(dailyAction.Result);
            var dailyList = Assert.IsAssignableFrom<List<InvoiceableBlDto>>(dailyRes.Value);
            Assert.Equal(2, dailyList.Count);

            // Customer mode: returns only Customer A
            var custAction = await controller.GetInvoiceableBls(
                "customer", customerId: seed.CustomerA.Id, startDate: day.AddDays(-1), endDate: day.AddDays(1));
            var custRes = Assert.IsType<OkObjectResult>(custAction.Result);
            var custList = Assert.IsAssignableFrom<List<InvoiceableBlDto>>(custRes.Value);
            Assert.Single(custList);
            var blA = custList[0];
            Assert.Equal(3, blA.total_line_count);
            Assert.Equal(2, blA.eligible_line_count);

            var invLine = blA.lines.Single(l => l.document_merchandise_id == 10001);
            var nonInvLine = blA.lines.Single(l => l.document_merchandise_id == 10002);
            var transportLine = blA.lines.Single(l => l.document_merchandise_id == 10003);

            Assert.True(invLine.is_selectable);
            Assert.Equal("ELIGIBLE", invLine.eligibility_status);

            Assert.False(nonInvLine.is_selectable);
            Assert.False(nonInvLine.is_invoicible);
            Assert.Equal("NON_INVOICIBLE", nonInvLine.eligibility_status);

            Assert.True(transportLine.is_selectable);
            Assert.Equal(LineType.TransportFee, transportLine.line_type);
            Assert.Equal(19m, transportLine.tva_rate);

            // Single mode
            var singleAction = await controller.GetInvoiceableBls("single", blId: 1002);
            var singleRes = Assert.IsType<OkObjectResult>(singleAction.Result);
            var singleList = Assert.IsAssignableFrom<List<InvoiceableBlDto>>(singleRes.Value);
            Assert.Single(singleList);
            Assert.Equal("BL-2026-0002", singleList[0].docnumber);
        }

        // 2. Non-invoiceable merchandise explicit selection rejected (400)
        [Fact]
        public async Task CreateInvoice_ExplicitNonInvoiceableLineSelected_Returns400AndCreatesNothing()
        {
            using var ctx = CreateContext(nameof(CreateInvoice_ExplicitNonInvoiceableLineSelected_Returns400AndCreatesNothing));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1010, "BL-NONINV-1", seed.CustomerA.Id, DateTime.UtcNow,
                (10101, seed.InvMerch19.Id, LineType.Merchandise, 5, 100, 0, 19, null),
                (10102, seed.NonInvMerch.Id, LineType.Merchandise, 2, 300, 0, 19, null));

            var controller = CreateController(ctx);
            var req = BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1010 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1010, source_bl_line_id = 10102, quantity = 2m }
            });

            var result = await controller.CreateInvoice(req);
            var badReq = Assert.IsAssignableFrom<ObjectResult>(result);
            Assert.Equal(400, badReq.StatusCode);
            Assert.Contains("MERCHANDISE_NOT_INVOICIBLE", badReq.Value!.ToString());
            Assert.Equal(0, await ctx.Documents.CountAsync(d => d.Type == DocumentTypes.customerInvoice));
            Assert.Equal(0, await ctx.InvoiceBlLineAllocations.CountAsync());
        }

        // 3. Client-side spoofed totals & prices completely ignored; server recalculates authoritatively
        [Fact]
        public async Task CreateInvoice_ClientSpoofedTotalsAndPrices_ServerRecalculatesAuthoritatively()
        {
            using var ctx = CreateContext(nameof(CreateInvoice_ClientSpoofedTotalsAndPrices_ServerRecalculatesAuthoritatively));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1020, "BL-SPOOF-1", seed.CustomerA.Id, DateTime.UtcNow,
                (10201, seed.InvMerch19.Id, LineType.Merchandise, 10, 125.335, 0, 19, null));

            var controller = CreateController(ctx);
            var req = BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1020 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1020, source_bl_line_id = 10201, quantity = 3m }
            }, spoofedTotalTtc: 0.001);

            Assert.IsType<OkObjectResult>(await controller.CreateInvoice(req));
            var invoice = await ctx.Documents.Include(d => d.DocumentMerchandises)
                .SingleAsync(d => d.Type == DocumentTypes.customerInvoice);

            // Expected: 3 * 125.335 = 376.005 HT; TVA 19% = 71.44095 -> 71.441; TTC = 447.446 + 1.000 stamp = 448.446
            Assert.Equal(376.005, invoice.TotalCostHTNetDoc, 3);
            Assert.Equal(71.441, invoice.TotalCostTvaDoc, 3);
            Assert.Equal(448.446, invoice.TotalCostNetTTCDoc, 3);
            Assert.Single(invoice.DocumentMerchandises);
            Assert.Equal(125.335, invoice.DocumentMerchandises.First().UnitPriceHT, 3);
        }

        // 4, 5, 6, 7. Structural validation guards
        [Fact]
        public async Task CreateInvoice_StructuralValidationGuards_RejectInvalidPayloadsWith400()
        {
            using var ctx = CreateContext(nameof(CreateInvoice_StructuralValidationGuards_RejectInvalidPayloadsWith400));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1030, "BL-VAL-1", seed.CustomerA.Id, DateTime.UtcNow,
                (10301, seed.InvMerch19.Id, LineType.Merchandise, 5, 100, 0, 19, null),
                (10302, seed.DeletedMerch.Id, LineType.Merchandise, 2, 100, 0, 19, null));
            await SeedBlAsync(ctx, 1031, "BL-VAL-2", seed.CustomerB.Id, DateTime.UtcNow,
                (10303, seed.InvMerch19.Id, LineType.Merchandise, 5, 100, 0, 19, null));

            var controller = CreateController(ctx);

            // Line belongs to BL 1031 but request claims BL 1030
            var mismatch = await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1030 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1030, source_bl_line_id = 10303, quantity = 1m }
            }));
            var mismatchObj = Assert.IsAssignableFrom<ObjectResult>(mismatch);
            Assert.Equal(400, mismatchObj.StatusCode);

            // Duplicate line in request
            var dup = await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1030 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1030, source_bl_line_id = 10301, quantity = 1m },
                new() { source_bl_document_id = 1030, source_bl_line_id = 10301, quantity = 1m }
            }));
            var dupBad = Assert.IsAssignableFrom<ObjectResult>(dup);
            Assert.Equal(400, dupBad.StatusCode);
            Assert.Contains("DUPLICATE_ALLOCATION_LINE", dupBad.Value!.ToString());

            // Deleted merchandise
            var del = await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1030 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1030, source_bl_line_id = 10302, quantity = 1m }
            }));
            var delBad = Assert.IsAssignableFrom<ObjectResult>(del);
            Assert.Equal(400, delBad.StatusCode);
            Assert.Contains("MERCHANDISE_DELETED", delBad.Value!.ToString());

            // Cross-customer disallowed when allowCrossCustomer = false
            var cross = await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1031 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1031, source_bl_line_id = 10303, quantity = 1m }
            }, allowCrossCustomer: false));
            var crossBad = Assert.IsAssignableFrom<ObjectResult>(cross);
            Assert.Equal(400, crossBad.StatusCode);
            Assert.Contains("BL_CUSTOMER_MISMATCH", crossBad.Value!.ToString());
        }

        // 8. Cross-tenant isolation
        [Fact]
        public async Task CreateInvoice_CrossTenantIsolation_CannotAccessOtherTenantBl()
        {
            using var ctxTenantA = CreateContext(nameof(CreateInvoice_CrossTenantIsolation_CannotAccessOtherTenantBl) + "_A", "tenant_alpha");
            using var ctxTenantB = CreateContext(nameof(CreateInvoice_CrossTenantIsolation_CannotAccessOtherTenantBl) + "_B", "tenant_beta");

            var seedA = await SeedAsync(ctxTenantA);
            var seedB = await SeedAsync(ctxTenantB);

            await SeedBlAsync(ctxTenantA, 2001, "BL-TENANT-A", seedA.CustomerA.Id, DateTime.UtcNow,
                (20001, seedA.InvMerch19.Id, LineType.Merchandise, 5, 100, 0, 19, null));

            var controllerB = CreateController(ctxTenantB);
            var listAction = await controllerB.GetInvoiceableBls("single", blId: 2001);
            var listRes = Assert.IsType<OkObjectResult>(listAction.Result);
            var bls = Assert.IsAssignableFrom<List<InvoiceableBlDto>>(listRes.Value);
            Assert.Empty(bls);

            var createRes = await controllerB.CreateInvoice(BuildInvoiceRequest(seedB.CustomerA.Id, seedB.Stamp1Dt.Id, new[] { 2001 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 2001, source_bl_line_id = 20001, quantity = 1m }
            }));
            var createErr = Assert.IsAssignableFrom<ObjectResult>(createRes);
            Assert.Equal(404, createErr.StatusCode);
        }

        // 9, 10, 11. Partial quantity split across 2 invoices + over-invoicing 409 + blocks edit & delete of PartiallyInvoiced BL
        [Fact]
        public async Task CreateInvoice_PartialQuantitySplitAcrossTwoInvoices_UpdatesStatusAndBlocksEditAndDelete()
        {
            using var ctx = CreateContext(nameof(CreateInvoice_PartialQuantitySplitAcrossTwoInvoices_UpdatesStatusAndBlocksEditAndDelete));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1040, "BL-PART-1", seed.CustomerA.Id, DateTime.UtcNow,
                (10401, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null));

            var controller = CreateController(ctx);

            // Invoice #1: 3 / 10
            Assert.IsType<OkObjectResult>(await controller.CreateInvoice(
                BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1040 }, new List<SelectedInvoiceLineDto>
                {
                    new() { source_bl_document_id = 1040, source_bl_line_id = 10401, quantity = 3m }
                })));

            var blAfter1 = await ctx.Documents.Include(d => d.DocumentMerchandises).SingleAsync(d => d.Id == 1040);
            Assert.Equal(InvoicingStatus.PartiallyInvoiced, blAfter1.InvoicingStatus);
            Assert.False(blAfter1.IsInvoiced);
            Assert.Equal(3m, blAfter1.DocumentMerchandises.Single().QuantityInvoiced);

            // PartiallyInvoiced BL cannot be soft-deleted
            var delBlRes = await controller.DeleteSoft(1040);
            Assert.IsType<BadRequestObjectResult>(delBlRes);

            // PartiallyInvoiced BL cannot be edited
            var editBlRes = await controller.Update(1040, new DocumentDto { id = 1040, type = DocumentTypes.customerDeliveryNote });
            Assert.IsType<BadRequestObjectResult>(editBlRes);

            // Over-invoicing attempt (8 > remaining 7) -> 409 Conflict
            var overRes = await controller.CreateInvoice(
                BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1040 }, new List<SelectedInvoiceLineDto>
                {
                    new() { source_bl_document_id = 1040, source_bl_line_id = 10401, quantity = 8m }
                }));
            var conflict = Assert.IsAssignableFrom<ObjectResult>(overRes);
            Assert.Equal(409, conflict.StatusCode);
            Assert.Contains("OVER_INVOICING_OR_ALREADY_INVOICED", conflict.Value!.ToString());

            // Invoice #2: remaining 7 / 10 -> FullyInvoiced
            Assert.IsType<OkObjectResult>(await controller.CreateInvoice(
                BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1040 }, new List<SelectedInvoiceLineDto>
                {
                    new() { source_bl_document_id = 1040, source_bl_line_id = 10401, quantity = 7m }
                })));

            var blAfter2 = await ctx.Documents.Include(d => d.DocumentMerchandises).SingleAsync(d => d.Id == 1040);
            Assert.Equal(InvoicingStatus.FullyInvoiced, blAfter2.InvoicingStatus);
            Assert.True(blAfter2.IsInvoiced);
            Assert.Equal(10m, blAfter2.DocumentMerchandises.Single().QuantityInvoiced);

            // Third sequential duplicate allocation attempt -> 409 Conflict
            var dupAfterFull = await controller.CreateInvoice(
                BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1040 }, new List<SelectedInvoiceLineDto>
                {
                    new() { source_bl_document_id = 1040, source_bl_line_id = 10401, quantity = 0.5m }
                }));
            var dupConflict = Assert.IsAssignableFrom<ObjectResult>(dupAfterFull);
            Assert.Equal(409, dupConflict.StatusCode);
        }

        // 12 & 13. Decision Q2: DeleteSoft paid invoice -> 409; DeleteSoft unpaid partial invoice -> restores allocations & BL ledger remainder
        [Fact]
        public async Task DeleteSoft_PaidInvoiceReturns409_UnpaidPartialInvoiceRestoresBlStatusAndLedger()
        {
            using var ctx = CreateContext(nameof(DeleteSoft_PaidInvoiceReturns409_UnpaidPartialInvoiceRestoresBlStatusAndLedger));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1050, "BL-REV-1", seed.CustomerA.Id, DateTime.UtcNow,
                (10501, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null));

            var controller = CreateController(ctx);

            await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1050 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1050, source_bl_line_id = 10501, quantity = 4m }
            }));

            var invoice = await ctx.Documents.SingleAsync(d => d.Type == DocumentTypes.customerInvoice);

            var payment = new Payment
            {
                Id = 9001,
                DocumentId = invoice.Id,
                CustomerId = seed.CustomerA.Id,
                Amount = 200m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "Espèces",
                IsDeleted = false,
                ExchangeRate = 1.0m
            };
            ctx.Payments.Add(payment);
            await ctx.SaveChangesAsync();

            var blockedRes = await controller.DeleteSoft(invoice.Id);
            var conflict = Assert.IsAssignableFrom<ObjectResult>(blockedRes);
            Assert.Equal(409, conflict.StatusCode);
            Assert.Contains("INVOICE_HAS_ACTIVE_PAYMENTS", conflict.Value!.ToString());

            Assert.False((await ctx.Documents.FindAsync(invoice.Id))!.IsDeleted);
            Assert.Equal(1, await ctx.InvoiceBlLineAllocations.CountAsync(a => !a.IsDeleted));

            payment.IsDeleted = true;
            await ctx.SaveChangesAsync();

            var deleteRes = await controller.DeleteSoft(invoice.Id);
            Assert.IsType<OkResult>(deleteRes);

            var blRestored = await ctx.Documents.Include(d => d.DocumentMerchandises).SingleAsync(d => d.Id == 1050);
            Assert.Equal(InvoicingStatus.NotInvoiced, blRestored.InvoicingStatus);
            Assert.False(blRestored.IsInvoiced);
            Assert.Equal(0m, blRestored.DocumentMerchandises.Single().QuantityInvoiced);
            Assert.Equal(0, await ctx.InvoiceBlLineAllocations.CountAsync(a => !a.IsDeleted));

            var blLedger = await ctx.AccountLedgers.SingleAsync(l =>
                l.RelatedId == 1050 && l.Type == DocumentTypes.customerDeliveryNote.ToString());
            Assert.Equal(1190m, blLedger.Debit);
        }

        // 14. Financial integrity §7.2: Mixed BL ledger remainder & ResyncAllLedgerAsync 0.000 variance
        [Fact]
        public async Task MixedBlLedgerIntegrity_AccountLedgerAndResyncAllLedgerMatchZeroVariance()
        {
            using var ctx = CreateContext(nameof(MixedBlLedgerIntegrity_AccountLedgerAndResyncAllLedgerMatchZeroVariance));
            var seed = await SeedAsync(ctx);

            await SeedBlAsync(ctx, 1060, "BL-MIX-1", seed.CustomerA.Id, DateTime.UtcNow,
                (10601, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null),
                (10602, seed.NonInvMerch.Id, LineType.Merchandise, 5, 200, 0, 19, null));

            var controller = CreateController(ctx);
            await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1060 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1060, source_bl_line_id = 10601, quantity = 10m }
            }));

            var blType = DocumentTypes.customerDeliveryNote.ToString();
            var invType = DocumentTypes.customerInvoice.ToString();

            var liveLedgers = await ctx.AccountLedgers.Where(l => l.CounterPartId == seed.CustomerA.Id).ToListAsync();
            var liveBlDebit = liveLedgers.Single(l => l.RelatedId == 1060 && l.Type == blType).Debit;
            var liveInvDebit = liveLedgers.Single(l => l.Type == invType).Debit;
            Assert.Equal(1190m, liveBlDebit);
            Assert.Equal(1191m, liveInvDebit);
            decimal liveTotalDebit = liveLedgers.Sum(l => l.Debit - l.Credit);

            var accountService = new AccountService(ctx);
            await accountService.ResyncAllLedgerAsync();

            var resyncLedgers = await ctx.AccountLedgers.Where(l => l.CounterPartId == seed.CustomerA.Id).ToListAsync();
            var resyncBlDebit = resyncLedgers.Single(l => l.RelatedId == 1060 && l.Type == blType).Debit;
            var resyncInvDebit = resyncLedgers.Single(l => l.Type == invType).Debit;
            decimal resyncTotalDebit = resyncLedgers.Sum(l => l.Debit - l.Credit);

            Assert.Equal(1190m, resyncBlDebit);
            Assert.Equal(1191m, resyncInvDebit);
            Assert.Equal(liveTotalDebit, resyncTotalDebit);
        }

        // 15. Decision D7: BL payments transfer ONLY on 100% single full-BL conversion
        [Fact]
        public async Task PaymentTransferGuard_DecisionD7_TransfersOnlyOnFullSingleBlNotPartialOrMixed()
        {
            using var ctx = CreateContext(nameof(PaymentTransferGuard_DecisionD7_TransfersOnlyOnFullSingleBlNotPartialOrMixed));
            var seed = await SeedAsync(ctx);

            await SeedBlAsync(ctx, 1070, "BL-D7-MIX", seed.CustomerA.Id, DateTime.UtcNow,
                (10701, seed.InvMerch19.Id, LineType.Merchandise, 5, 100, 0, 19, null),
                (10702, seed.NonInvMerch.Id, LineType.Merchandise, 5, 100, 0, 19, null));

            var mixPayment = new Payment
            {
                Id = 9101,
                DocumentId = 1070,
                CustomerId = seed.CustomerA.Id,
                Amount = 500m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "Espèces",
                IsDeleted = false,
                ExchangeRate = 1.0m
            };
            ctx.Payments.Add(mixPayment);
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx);
            await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1070 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1070, source_bl_line_id = 10701, quantity = 5m }
            }));

            Assert.Equal(1070, (await ctx.Payments.FindAsync(9101))!.DocumentId);

            await SeedBlAsync(ctx, 1075, "BL-D7-FULL", seed.CustomerA.Id, DateTime.UtcNow,
                (10751, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null));

            var fullPayment = new Payment
            {
                Id = 9102,
                DocumentId = 1075,
                CustomerId = seed.CustomerA.Id,
                Amount = 1191m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "Espèces",
                IsDeleted = false,
                ExchangeRate = 1.0m
            };
            ctx.Payments.Add(fullPayment);
            await ctx.SaveChangesAsync();

            await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1075 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1075, source_bl_line_id = 10751, quantity = 10m }
            }));

            var fullInvoice = await ctx.Documents
                .OrderByDescending(d => d.Id)
                .FirstAsync(d => d.Type == DocumentTypes.customerInvoice);
            Assert.Equal(fullInvoice.Id, (await ctx.Payments.FindAsync(9102))!.DocumentId);
            Assert.Equal(BillingStatus.Billed, fullInvoice.BillingStatus);
        }

        // 16. Decision C-03b: Cross-customer daily grouped invoice caps synthetic payment at min(BL_valid_paid, BL_allocated_invoiced_TTC)
        [Fact]
        public async Task CrossCustomerDailyGroupedInvoice_DecisionC03b_CapsSyntheticPaymentAndPreservesOriginalBlLedger()
        {
            using var ctx = CreateContext(nameof(CrossCustomerDailyGroupedInvoice_DecisionC03b_CapsSyntheticPaymentAndPreservesOriginalBlLedger));
            var seed = await SeedAsync(ctx);

            await SeedBlAsync(ctx, 1080, "BL-CROSS-1", seed.CustomerA.Id, DateTime.UtcNow,
                (10801, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null),
                (10802, seed.NonInvMerch.Id, LineType.Merchandise, 10, 100, 0, 19, null));

            var blPayment = new Payment
            {
                Id = 9201,
                DocumentId = 1080,
                CustomerId = seed.CustomerA.Id,
                Amount = 2380m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "Espèces",
                IsDeleted = false,
                ExchangeRate = 1.0m
            };
            ctx.Payments.Add(blPayment);
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx);
            await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerB.Id, seed.Stamp1Dt.Id, new[] { 1080 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1080, source_bl_line_id = 10801, quantity = 10m }
            }, allowCrossCustomer: true));

            var groupedInv = await ctx.Documents.SingleAsync(d => d.Type == DocumentTypes.customerInvoice);
            var syntheticPayment = await ctx.Payments.SingleAsync(p =>
                p.DocumentId == groupedInv.Id && p.PaymentMethod == "Règlement Facture Groupée");

            Assert.Equal(1190m, syntheticPayment.Amount);
            Assert.Equal(seed.CustomerB.Id, syntheticPayment.CustomerId);

            var blType = DocumentTypes.customerDeliveryNote.ToString();
            var custABlLedger = await ctx.AccountLedgers.SingleAsync(l =>
                l.CounterPartId == seed.CustomerA.Id && l.RelatedId == 1080 && l.Type == blType);
            Assert.Equal(2380m, custABlLedger.Debit);

            var accountService = new AccountService(ctx);
            await accountService.ResyncAllLedgerAsync();
            var custABlLedgerAfterResync = await ctx.AccountLedgers.SingleAsync(l =>
                l.CounterPartId == seed.CustomerA.Id && l.RelatedId == 1080 && l.Type == blType);
            Assert.Equal(2380m, custABlLedgerAfterResync.Debit);
        }

        // 17. Multi-rate VAT (7%, 19%), line + grouped discount, TransportFee (19%): Header == Sum(Lines) + Stamp
        [Fact]
        public async Task MultiRateVatAndGroupedDiscount_HeaderEqualsSumOfLinesPlusStamp()
        {
            using var ctx = CreateContext(nameof(MultiRateVatAndGroupedDiscount_HeaderEqualsSumOfLinesPlusStamp));
            var seed = await SeedAsync(ctx);

            await SeedBlAsync(ctx, 1090, "BL-MULTI-1", seed.CustomerA.Id, DateTime.UtcNow,
                (10901, seed.InvMerch19.Id, LineType.Merchandise, 5, 100, 10, 19, null),
                (10902, seed.InvMerch7.Id, LineType.Merchandise, 3, 200, 0, 7, null),
                (10903, null, LineType.TransportFee, 1, 50, 0, 19, "Transport chantier"));

            var controller = CreateController(ctx);
            await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1090 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1090, source_bl_line_id = 10901, quantity = 5m },
                new() { source_bl_document_id = 1090, source_bl_line_id = 10902, quantity = 3m },
                new() { source_bl_document_id = 1090, source_bl_line_id = 10903, quantity = 1m }
            }, groupedDiscountPercent: 5m));

            var inv = await ctx.Documents.Include(d => d.DocumentMerchandises)
                .SingleAsync(d => d.Type == DocumentTypes.customerInvoice);

            double sumNetHt = Math.Round(inv.DocumentMerchandises.Sum(l => l.CostNetHT), 3, MidpointRounding.AwayFromZero);
            double sumDisc = Math.Round(inv.DocumentMerchandises.Sum(l => l.CostDiscountValue), 3, MidpointRounding.AwayFromZero);
            double sumTva = Math.Round(inv.DocumentMerchandises.Sum(l => l.TvaValue), 3, MidpointRounding.AwayFromZero);
            double sumTtc = Math.Round(inv.DocumentMerchandises.Sum(l => l.CostTTC), 3, MidpointRounding.AwayFromZero);

            Assert.Equal(sumNetHt, inv.TotalCostHTNetDoc, 3);
            Assert.Equal(sumDisc, inv.TotalCostDiscountDoc, 3);
            Assert.Equal(sumTva, inv.TotalCostTvaDoc, 3);
            Assert.Equal(Math.Round(sumTtc + 1.0, 3, MidpointRounding.AwayFromZero), inv.TotalCostNetTTCDoc, 3);
        }

        // 18. ReportService zero double-counting for partially invoiced BL
        [Fact]
        public async Task ReportService_PartiallyInvoicedBl_ZeroDoubleCountingBetweenBlAndInvoice()
        {
            using var ctx = CreateContext(nameof(ReportService_PartiallyInvoicedBl_ZeroDoubleCountingBetweenBlAndInvoice));
            var seed = await SeedAsync(ctx);
            var day = new DateTime(2026, 12, 8, 12, 0, 0, DateTimeKind.Utc);

            await SeedBlAsync(ctx, 1100, "BL-REP-1", seed.CustomerA.Id, day,
                (11001, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null));

            var controller = CreateController(ctx);
            await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1100 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1100, source_bl_line_id = 11001, quantity = 4m }
            }));

            var reportService = new ReportService(ctx);
            var csvBytes = await reportService.ExportReportAsync("sales", "csv", day.AddDays(-1), day.AddDays(1), null);
            var csvText = Encoding.UTF8.GetString(csvBytes);

            var lines = csvText.Split('\n', StringSplitOptions.RemoveEmptyEntries).Skip(1).ToList();
            Assert.Equal(2, lines.Count);
            Assert.Contains("BL-REP-1", csvText);
            Assert.Contains(",6,", csvText);
            Assert.Contains(",4,", csvText);
        }

        // 19. ResyncAllLedger preserves bounced payment adjustment reversal
        [Fact]
        public async Task ResyncAllLedger_PreservesBouncedPaymentReversal()
        {
            using var ctx = CreateContext(nameof(ResyncAllLedger_PreservesBouncedPaymentReversal));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1110, "BL-BOUNCE-1", seed.CustomerA.Id, DateTime.UtcNow,
                (11101, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null));

            var bouncedPayment = new Payment
            {
                Id = 9301,
                DocumentId = 1110,
                CustomerId = seed.CustomerA.Id,
                Amount = 500m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "Chèque",
                IsDeleted = false,
                ExchangeRate = 1.0m
            };
            var instrument = new PaymentInstrument
            {
                Id = 7001,
                PaymentId = 9301,
                Payment = bouncedPayment,
                Type = "CHEQUE",
                InstrumentNumber = "CHK-999",
                BankSettlementStatus = "BOUNCED"
            };
            bouncedPayment.PaymentInstrument = instrument;

            ctx.Payments.Add(bouncedPayment);
            ctx.PaymentInstruments.Add(instrument);
            await ctx.SaveChangesAsync();

            var accountService = new AccountService(ctx);
            await accountService.ResyncAllLedgerAsync();

            var ledgers = await ctx.AccountLedgers.Where(l => l.CounterPartId == seed.CustomerA.Id).ToListAsync();
            Assert.Contains(ledgers, l => l.Type == "Payment" && l.Credit == 500m);
            Assert.Contains(ledgers, l => l.Type == "Adjustment" && l.Debit == 500m && l.RelatedId == 9301);
            Assert.Equal(1190m, ledgers.Sum(l => l.Debit - l.Credit));
        }

        // 20. Convert endpoint (BL -> Invoice) unified through InvoicingService with canonical direction
        [Fact]
        public async Task ConvertEndpoint_BlToInvoice_UnifiedThroughInvoicingService_CanonicalDirection()
        {
            using var ctx = CreateContext(nameof(ConvertEndpoint_BlToInvoice_UnifiedThroughInvoicingService_CanonicalDirection));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1120, "BL-CONV-1", seed.CustomerA.Id, DateTime.UtcNow,
                (11201, seed.InvMerch19.Id, LineType.Merchandise, 5, 100, 0, 19, null),
                (11202, seed.NonInvMerch.Id, LineType.Merchandise, 2, 100, 0, 19, null));

            var controller = CreateController(ctx);
            var convRes = await controller.Convert(1120, new DocumentDto
            {
                type = DocumentTypes.customerInvoice,
                counterpart = new CounterPartDto { id = seed.CustomerA.Id },
                sales_site = new SiteDto { id = 1 },
                taxe = new AppVariableDto { id = seed.Stamp1Dt.Id },
                updatedbyid = 1
            });

            Assert.IsType<OkObjectResult>(convRes);

            var inv = await ctx.Documents.Include(d => d.DocumentMerchandises)
                .SingleAsync(d => d.Type == DocumentTypes.customerInvoice);
            Assert.Single(inv.DocumentMerchandises);
            Assert.Equal(596.0, inv.TotalCostNetTTCDoc, 3);

            var rel = await ctx.DocumentDocumentRelationships.SingleAsync();
            Assert.Equal(inv.Id, rel.ParentDocumentId);
            Assert.Equal(1120, rel.ChildDocumentId);
        }

        // 21. Decision D4: Supplier invoice CreateInvoice remains unaffected by IsInvoicible and customer daily ceiling
        [Fact]
        public async Task SupplierInvoice_CreateInvoice_RemainsUnaffectedByIsInvoicibleAndDailyCeiling()
        {
            using var ctx = CreateContext(nameof(SupplierInvoice_CreateInvoice_RemainsUnaffectedByIsInvoicibleAndDailyCeiling));
            var seed = await SeedAsync(ctx);

            ctx.AppVariables.Add(new AppVariable
            {
                Id = 99,
                Nature = "Invoicing",
                Name = "DailyInvoicingCeiling",
                Value = 10,
                isActive = true,
                isDeleted = false
            });

            var receipt = new Document
            {
                Id = 1130,
                Type = DocumentTypes.supplierReceipt,
                DocNumber = "BR-SUP-1",
                CounterPartId = seed.Supplier.Id,
                SalesSiteId = 1,
                UpdatedById = 1,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow,
                DocStatus = DocStatus.Validated,
                IsInvoiced = false,
                IsDeleted = false,
                TotalCostHTNetDoc = 1000,
                TotalCostTvaDoc = 190,
                TotalCostNetTTCDoc = 1190,
                Currency = "TND",
                ExchangeRate = 1.0
            };
            ctx.Documents.Add(receipt);
            ctx.DocumentMerchandises.Add(new DocumentMerchandise
            {
                Id = 11301,
                DocumentId = 1130,
                MerchandiseId = seed.NonInvMerch.Id,
                Type = LineType.Merchandise,
                Quantity = 5,
                UnitPriceHT = 200,
                CostHT = 1000,
                CostNetHT = 1000,
                TvaValue = 190,
                CostTTC = 1190
            });
            await ctx.SaveChangesAsync();

            var controller = CreateController(ctx);
            var supReq = new GenerateInvoiceDto
            {
                invoiceDoc = new DocumentDto
                {
                    type = DocumentTypes.supplierInvoice,
                    counterpart = new CounterPartDto { id = seed.Supplier.Id },
                    sales_site = new SiteDto { id = 1 },
                    taxe = new AppVariableDto { id = seed.Stamp1Dt.Id },
                    docstatus = DocStatus.Validated,
                    billingstatus = BillingStatus.NotBilled,
                    updatedbyid = 1,
                    creationdate = DateTime.UtcNow,
                    total_ht_net_doc = 1000,
                    total_tva_doc = 190,
                    total_net_ttc = 1191
                },
                docChildrenIds = new[] { 1130 }
            };

            var res = await controller.CreateInvoice(supReq);
            Assert.IsType<OkObjectResult>(res);
            Assert.True((await ctx.Documents.FindAsync(1130))!.IsInvoiced);
        }

        // F5-01 Regression: Verify v0.48 SQL and EF migration parity include NOT EXISTS active allocations & quantity > 0 guard
        [Fact]
        public void MigrationV048_SqlAndEfMigration_ExcludeActivePhaseCAllocationsFromBackfill()
        {
            var repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", ".."));
            var sqlPath = Path.Combine(repoRoot, "db", "wood", "v0.48", "01_partial_merchandise_invoicing.sql");
            var efPath = Path.Combine(repoRoot, "src", "ms.webapp.api.acya.infrastructure", "Migrations", "20261208150000_AddPartialMerchandiseInvoicingFoundation.cs");

            Assert.True(File.Exists(sqlPath), $"Expected SQL migration at {sqlPath}");
            Assert.True(File.Exists(efPath), $"Expected EF migration at {efPath}");

            var sqlContent = File.ReadAllText(sqlPath);
            var efContent = File.ReadAllText(efPath);

            Assert.Contains("AND dm.quantity > 0", sqlContent);
            Assert.Contains("WHERE a.source_bl_document_id = d.id", sqlContent);
            Assert.Contains("AND a.is_deleted = false", sqlContent);

            Assert.Contains("AND dm.quantity > 0", efContent);
            Assert.Contains("WHERE a.source_bl_document_id = d.id", efContent);
            Assert.Contains("AND a.is_deleted = false", efContent);
        }

        // F5-02 Regression: Convert endpoint on partially invoiced BL with supplierReference invoices remaining balance cleanly
        [Fact]
        public async Task ConvertEndpoint_PartiallyInvoicedBlWithSupplierReference_InvoicesRemainingBalanceCanonicalDirection()
        {
            using var ctx = CreateContext(nameof(ConvertEndpoint_PartiallyInvoicedBlWithSupplierReference_InvoicesRemainingBalanceCanonicalDirection));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1140, "BL-F502-1", seed.CustomerA.Id, DateTime.UtcNow,
                (11401, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null));

            var controller = CreateController(ctx);

            // Step 1: Invoice 4/10 via CreateInvoice (sets SupplierReference = "BL-F502-1")
            Assert.IsType<OkObjectResult>(await controller.CreateInvoice(
                BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1140 }, new List<SelectedInvoiceLineDto>
                {
                    new() { source_bl_document_id = 1140, source_bl_line_id = 11401, quantity = 4m }
                })));

            // Step 2: Convert remaining 6/10 via POST /convert with supplierReference = "BL-F502-1"
            var convRes = Assert.IsType<OkObjectResult>(await controller.Convert(1140, new DocumentDto
            {
                type = DocumentTypes.customerInvoice,
                counterpart = new CounterPartDto { id = seed.CustomerA.Id },
                sales_site = new SiteDto { id = 1 },
                taxe = new AppVariableDto { id = seed.Stamp1Dt.Id },
                supplierReference = "BL-F502-1",
                updatedbyid = 1
            }));

            var invoices = await ctx.Documents
                .Include(d => d.DocumentMerchandises)
                .Where(d => d.Type == DocumentTypes.customerInvoice)
                .OrderBy(d => d.Id)
                .ToListAsync();
            Assert.Equal(2, invoices.Count);
            Assert.Equal(4.0, invoices[0].DocumentMerchandises.Single().Quantity, 3);
            Assert.Equal(6.0, invoices[1].DocumentMerchandises.Single().Quantity, 3);

            var bl = await ctx.Documents.Include(d => d.DocumentMerchandises).SingleAsync(d => d.Id == 1140);
            Assert.Equal(InvoicingStatus.FullyInvoiced, bl.InvoicingStatus);
            Assert.True(bl.IsInvoiced);
            Assert.Equal(10m, bl.DocumentMerchandises.Single().QuantityInvoiced);

            // Verify canonical direction ONLY (Parent = Invoice, Child = BL); ZERO inverted Parent=BL links!
            var rels = await ctx.DocumentDocumentRelationships.ToListAsync();
            Assert.Equal(2, rels.Count);
            Assert.All(rels, r =>
            {
                Assert.Equal(1140, r.ChildDocumentId);
                Assert.Contains(invoices, i => i.Id == r.ParentDocumentId);
            });
        }

        // F5-03 Regression: PUT /api/Document/{id} blocks allocated customer invoices (409) while preserving unallocated, soft-deleted, and supplier invoices
        [Fact]
        public async Task UpdateEndpoint_AllocatedCustomerInvoiceBlockedWith409_UnallocatedSoftDeletedAndSupplierAllowed()
        {
            using var ctx = CreateContext(nameof(UpdateEndpoint_AllocatedCustomerInvoiceBlockedWith409_UnallocatedSoftDeletedAndSupplierAllowed));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1150, "BL-F503-1", seed.CustomerA.Id, DateTime.UtcNow,
                (11501, seed.InvMerch19.Id, LineType.Merchandise, 10, 100, 0, 19, null));

            var controller = CreateController(ctx);
            Assert.IsType<OkObjectResult>(await controller.CreateInvoice(
                BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1150 }, new List<SelectedInvoiceLineDto>
                {
                    new() { source_bl_document_id = 1150, source_bl_line_id = 11501, quantity = 5m }
                })));

            var allocInvoice = await ctx.Documents.SingleAsync(d => d.Type == DocumentTypes.customerInvoice);

            // 1. Customer invoice WITH active allocations -> HTTP 409 INVOICE_ALLOCATED_FROM_BL_IMMUTABLE
            var blockedRes = await controller.Update(allocInvoice.Id, new DocumentDto
            {
                id = allocInvoice.Id,
                type = DocumentTypes.customerInvoice,
                counterpart = new CounterPartDto { id = seed.CustomerA.Id },
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 1,
                merchandises = new[]
                {
                    new MerchandiseDto { id = seed.InvMerch19.Id, line_type = LineType.Merchandise, quantity = 5, unit_price_ht = 100, cost_ht = 500, cost_net_ht = 500, tva_value = 95, cost_ttc = 595 }
                }
            });
            var conflict = Assert.IsType<ConflictObjectResult>(blockedRes);
            Assert.Contains("INVOICE_ALLOCATED_FROM_BL_IMMUTABLE", conflict.Value!.ToString());

            // 2. Even with only soft-deleted allocation rows, FK ON DELETE RESTRICT still references invoice lines -> blocked cleanly with 409
            var allocRow = await ctx.InvoiceBlLineAllocations.SingleAsync(a => a.InvoiceDocumentId == allocInvoice.Id);
            allocRow.IsDeleted = true;
            await ctx.SaveChangesAsync();

            var softDeletedBlocked = await controller.Update(allocInvoice.Id, new DocumentDto
            {
                id = allocInvoice.Id,
                type = DocumentTypes.customerInvoice,
                counterpart = new CounterPartDto { id = seed.CustomerA.Id },
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 1,
                total_ht_net_doc = 500,
                total_tva_doc = 95,
                total_net_ttc = 596,
                merchandises = new[]
                {
                    new MerchandiseDto { id = seed.InvMerch19.Id, line_type = LineType.Merchandise, quantity = 5, unit_price_ht = 100, cost_ht = 500, cost_net_ht = 500, tva_value = 95, cost_ttc = 595 }
                }
            });
            var softConflict = Assert.IsType<ConflictObjectResult>(softDeletedBlocked);
            Assert.Contains("INVOICE_ALLOCATED_FROM_BL_IMMUTABLE", softConflict.Value!.ToString());

            // 3. Direct customer invoice without allocations -> allowed
            var directInv = new Document
            {
                Id = 3100,
                Type = DocumentTypes.customerInvoice,
                DocNumber = "FC-DIRECT-1",
                CounterPartId = seed.CustomerA.Id,
                SalesSiteId = 1,
                UpdatedById = 1,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow,
                DocStatus = DocStatus.Validated,
                Isservice = true,
                TotalCostHTNetDoc = 100,
                TotalCostTvaDoc = 19,
                TotalCostNetTTCDoc = 119
            };
            ctx.Documents.Add(directInv);
            await ctx.SaveChangesAsync();

            var directUpd = await controller.Update(3100, new DocumentDto
            {
                id = 3100,
                type = DocumentTypes.customerInvoice,
                counterpart = new CounterPartDto { id = seed.CustomerA.Id },
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 1,
                isservice = true,
                total_ht_net_doc = 100,
                total_tva_doc = 19,
                total_net_ttc = 119,
                merchandises = new[]
                {
                    new MerchandiseDto { id = seed.InvMerch19.Id, line_type = LineType.Merchandise, quantity = 1, unit_price_ht = 100, cost_ht = 100, cost_net_ht = 100, tva_value = 19, cost_ttc = 119 }
                }
            });
            Assert.IsType<OkObjectResult>(directUpd);

            // 4. Supplier invoice -> unaffected
            var supInv = new Document
            {
                Id = 3101,
                Type = DocumentTypes.supplierInvoice,
                DocNumber = "FF-SUP-1",
                CounterPartId = seed.Supplier.Id,
                SalesSiteId = 1,
                UpdatedById = 1,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow,
                DocStatus = DocStatus.Validated,
                Isservice = true,
                TotalCostHTNetDoc = 200,
                TotalCostTvaDoc = 38,
                TotalCostNetTTCDoc = 238
            };
            ctx.Documents.Add(supInv);
            await ctx.SaveChangesAsync();

            var supUpd = await controller.Update(3101, new DocumentDto
            {
                id = 3101,
                type = DocumentTypes.supplierInvoice,
                counterpart = new CounterPartDto { id = seed.Supplier.Id },
                sales_site = new SiteDto { id = 1 },
                updatedbyid = 1,
                isservice = true,
                total_ht_net_doc = 200,
                total_tva_doc = 38,
                total_net_ttc = 238,
                merchandises = new[]
                {
                    new MerchandiseDto { id = seed.NonInvMerch.Id, article = new ArticleDto { id = 100, type = ArticleType.Merchandise }, line_type = LineType.Merchandise, quantity = 1, unit_price_ht = 200, cost_ht = 200, cost_net_ht = 200, tva_value = 38, cost_ttc = 238 }
                }
            });
            Assert.IsType<OkObjectResult>(supUpd);
        }

        // F5-05 Regression: Failure during ledger sync or balance sync triggers atomic rollback handling (500 INVOICE_CREATION_FAILED)
        [Fact]
        public async Task CreateInvoice_LedgerOrBalanceSyncFailure_TriggersAtomicErrorHandling()
        {
            using var ctx = CreateContext(nameof(CreateInvoice_LedgerOrBalanceSyncFailure_TriggersAtomicErrorHandling));
            var seed = await SeedAsync(ctx);
            await SeedBlAsync(ctx, 1160, "BL-F505-1", seed.CustomerA.Id, DateTime.UtcNow,
                (11601, seed.InvMerch19.Id, LineType.Merchandise, 5, 100, 0, 19, null));

            var failingLedger = new Mock<IAccountService>();
            failingLedger
                .Setup(a => a.SyncLedgerForInvoiceAsync(It.IsAny<Document>()))
                .ThrowsAsync(new InvalidOperationException("Simulated ledger failure"));

            var controller = CreateController(ctx, accountService: failingLedger.Object);
            var res = await controller.CreateInvoice(BuildInvoiceRequest(seed.CustomerA.Id, seed.Stamp1Dt.Id, new[] { 1160 }, new List<SelectedInvoiceLineDto>
            {
                new() { source_bl_document_id = 1160, source_bl_line_id = 11601, quantity = 5m }
            }));

            var errObj = Assert.IsAssignableFrom<ObjectResult>(res);
            Assert.Equal(500, errObj.StatusCode);
            Assert.Contains("INVOICE_CREATION_FAILED", errObj.Value!.ToString());
        }
    }
}
