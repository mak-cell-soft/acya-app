using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Moq;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.api.Services;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using Xunit;

namespace ms.webapp.api.acya.tests
{
    public class DeliveryNotePaymentStatusTests
    {
        private static WoodAppContext CreateContext(string dbName, string schemaName = "tenant_socobois")
        {
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(databaseName: dbName)
                .ConfigureWarnings(x => x.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
                .Options;

            var tenantCtx = new TenantContext
            {
                IsEnabled = true,
                Slug = schemaName.Replace("tenant_", ""),
                SchemaName = schemaName
            };

            return new WoodAppContext(options, tenantCtx);
        }

        private static PaymentService CreatePaymentService(WoodAppContext context)
        {
            var docMerchRepo = new DocumentMerchandiseRepository(context);
            var stockRepo = new StockRepository(context, docMerchRepo);
            var paymentRepo = new PaymentRepository(context);
            var docRepo = new DocumentRepository(context, stockRepo);
            var cpRepo = new CounterPartRepository(context);
            var userRepo = new AppUserRepository(context);
            var accountMock = new Mock<IAccountService>();
            var balanceMock = new Mock<IBalanceService>();

            return new PaymentService(
                paymentRepo,
                docRepo,
                cpRepo,
                userRepo,
                accountMock.Object,
                balanceMock.Object,
                context);
        }

        private static async Task SeedTenantBaseAsync(WoodAppContext ctx)
        {
            ctx.SalesSites.Add(new SalesSite { Id = 1, Address = "Charguia I", IsForSale = true, IsDeleted = false });
            ctx.AppUsers.Add(new AppUser { Id = 1, Login = "socobois.admin", IdSalesSite = 1, IsActive = true });
            ctx.CounterParts.AddRange(
                new CounterPart { Id = 10, Type = CounterPartType.Customer, Name = "Client Alpha SARL", IsDeleted = false },
                new CounterPart { Id = 11, Type = CounterPartType.Customer, Name = "Client Beta SARL", IsDeleted = false }
            );
            await ctx.SaveChangesAsync();
        }

        [Fact]
        public async Task UninvoicedBL_CoversUnpaid_SinglePartial_MultiplePartials_AndFullyPaid()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            var blUnpaid = new Document
            {
                Id = 101,
                DocNumber = "BL-26-001",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.NotBilled,
                IsInvoiced = false,
                IsDeleted = false
            };

            var blSinglePartial = new Document
            {
                Id = 102,
                DocNumber = "BL-26-002",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.PartiallyBilled,
                IsInvoiced = false,
                IsDeleted = false
            };

            var blMultiPartial = new Document
            {
                Id = 103,
                DocNumber = "BL-26-003",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.PartiallyBilled,
                IsInvoiced = false,
                IsDeleted = false
            };

            var blFull = new Document
            {
                Id = 104,
                DocNumber = "BL-26-004",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.Billed,
                IsInvoiced = false,
                IsDeleted = false
            };

            ctx.Documents.AddRange(blUnpaid, blSinglePartial, blMultiPartial, blFull);
            ctx.Payments.AddRange(
                new Payment { Id = 1, DocumentId = 102, CustomerId = 10, Amount = 350m, PaymentMethod = "ESPECE", IsDeleted = false },
                new Payment { Id = 2, DocumentId = 103, CustomerId = 10, Amount = 300m, PaymentMethod = "ESPECE", IsDeleted = false },
                new Payment { Id = 3, DocumentId = 103, CustomerId = 10, Amount = 450m, PaymentMethod = "VIREMENT", IsDeleted = false },
                new Payment { Id = 4, DocumentId = 104, CustomerId = 10, Amount = 600m, PaymentMethod = "ESPECE", IsDeleted = false },
                new Payment { Id = 5, DocumentId = 104, CustomerId = 10, Amount = 400m, PaymentMethod = "CHEQUE", IsDeleted = false }
            );
            await ctx.SaveChangesAsync();

            var service = new DocumentPaymentSummaryService(ctx);
            var dtos = new List<DocumentDto>
            {
                new DocumentDto(blUnpaid),
                new DocumentDto(blSinglePartial),
                new DocumentDto(blMultiPartial),
                new DocumentDto(blFull)
            };

            await service.EnrichDtosAsync(dtos);

            // 1. Unpaid
            Assert.Equal(PaymentStatusCodes.Unpaid, dtos[0].payment_summary!.payment_status);
            Assert.Equal(PaymentSourceCodes.Direct, dtos[0].payment_summary!.payment_source);
            Assert.Equal(0, dtos[0].total_paid);
            Assert.Equal(1000, dtos[0].remaining_balance);
            Assert.False(dtos[0].isPaid);

            // 2. One partial payment
            Assert.Equal(PaymentStatusCodes.PartiallyPaid, dtos[1].payment_summary!.payment_status);
            Assert.Equal(350, dtos[1].total_paid);
            Assert.Equal(650, dtos[1].remaining_balance);
            Assert.Equal(1, dtos[1].payment_summary!.payment_count);

            // 3. Multiple partial payments
            Assert.Equal(PaymentStatusCodes.PartiallyPaid, dtos[2].payment_summary!.payment_status);
            Assert.Equal(750, dtos[2].total_paid);
            Assert.Equal(250, dtos[2].remaining_balance);
            Assert.Equal(2, dtos[2].payment_summary!.payment_count);

            // 4. Fully paid
            Assert.Equal(PaymentStatusCodes.Paid, dtos[3].payment_summary!.payment_status);
            Assert.Equal(1000, dtos[3].total_paid);
            Assert.Equal(0, dtos[3].remaining_balance);
            Assert.True(dtos[3].isPaid);
            Assert.Equal(BillingStatus.Billed, dtos[3].billingstatus);
        }

        [Fact]
        public async Task SingleConvertedBL_ResolvesStatusFromChildInvoice_WithoutDoubleCounting()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            // Single conversion direction: Parent = BL (201), Child = Invoice (202)
            // Note: BL has stale BillingStatus.NotBilled and 0 direct payments (transferred to Invoice)
            var bl = new Document
            {
                Id = 201,
                DocNumber = "BL-26-201",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1200,
                BillingStatus = BillingStatus.NotBilled,
                IsInvoiced = true,
                IsDeleted = false
            };

            var invoice = new Document
            {
                Id = 202,
                DocNumber = "FAC-26-202",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1200,
                BillingStatus = BillingStatus.PartiallyBilled,
                IsDeleted = false
            };

            ctx.Documents.AddRange(bl, invoice);
            ctx.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
            {
                ParentDocumentId = bl.Id,
                ChildDocumentId = invoice.Id
            });
            ctx.Payments.Add(new Payment
            {
                Id = 20,
                DocumentId = invoice.Id,
                CustomerId = 10,
                Amount = 500m,
                PaymentMethod = "VIREMENT",
                IsDeleted = false
            });
            await ctx.SaveChangesAsync();

            var service = new DocumentPaymentSummaryService(ctx);
            var dto = new DocumentDto(bl);
            await service.EnrichDtosAsync(new List<DocumentDto> { dto });

            Assert.Equal(PaymentStatusCodes.PartiallyPaid, dto.payment_summary!.payment_status);
            Assert.Equal(PaymentSourceCodes.Invoice, dto.payment_summary!.payment_source);
            Assert.Equal(500, dto.total_paid);
            Assert.Equal(700, dto.remaining_balance);
            Assert.Equal(BillingStatus.PartiallyBilled, dto.billingstatus);
            Assert.NotNull(dto.payment_summary.linked_invoice);
            Assert.Equal("FAC-26-202", dto.payment_summary.linked_invoice!.docnumber);
            Assert.False(dto.payment_summary.linked_invoice.is_grouped);
            Assert.Equal(1, dto.payment_summary.linked_invoice.linked_bl_count);

            // Pay remaining 700 on Invoice -> BL becomes PAID
            ctx.Payments.Add(new Payment
            {
                Id = 21,
                DocumentId = invoice.Id,
                CustomerId = 10,
                Amount = 700m,
                PaymentMethod = "ESPECE",
                IsDeleted = false
            });
            await ctx.SaveChangesAsync();

            var dtoAfterFull = new DocumentDto(bl);
            await service.EnrichDtosAsync(new List<DocumentDto> { dtoAfterFull });

            Assert.Equal(PaymentStatusCodes.Paid, dtoAfterFull.payment_summary!.payment_status);
            Assert.Equal(1200, dtoAfterFull.total_paid);
            Assert.Equal(0, dtoAfterFull.remaining_balance);
            Assert.True(dtoAfterFull.isPaid);
        }

        [Fact]
        public async Task GroupedInvoiceBL_OverridesCorruptedLegacyBilledStatus_AndAvoidsMultiCustomerDoubleCounting()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            // Batch invoice direction: Parent = Invoice (300), Children = BL1 (301), BL2 (302)
            // Legacy bug had set bl1.BillingStatus = BillingStatus.Billed even though invoice is unpaid!
            var groupedInvoice = new Document
            {
                Id = 300,
                DocNumber = "FAC-26-300",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 3000,
                BillingStatus = BillingStatus.NotBilled,
                IsDeleted = false
            };

            var bl1 = new Document
            {
                Id = 301,
                DocNumber = "BL-26-301",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.Billed, // Legacy corrupted status!
                IsInvoiced = true,
                IsDeleted = false
            };

            var bl2 = new Document
            {
                Id = 302,
                DocNumber = "BL-26-302",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 11, // Multi-customer batch scenario
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 2000,
                BillingStatus = BillingStatus.Billed, // Legacy corrupted status!
                IsInvoiced = true,
                IsDeleted = false
            };

            ctx.Documents.AddRange(groupedInvoice, bl1, bl2);
            ctx.DocumentDocumentRelationships.AddRange(
                new DocumentDocumentRelationship { ParentDocumentId = groupedInvoice.Id, ChildDocumentId = bl1.Id },
                new DocumentDocumentRelationship { ParentDocumentId = groupedInvoice.Id, ChildDocumentId = bl2.Id }
            );
            await ctx.SaveChangesAsync();

            var service = new DocumentPaymentSummaryService(ctx);

            // Step 1: Grouped invoice is UNPAID -> both BLs MUST show UNPAID (NOT PAID!)
            var unpaidDtos = new List<DocumentDto> { new DocumentDto(bl1), new DocumentDto(bl2) };
            await service.EnrichDtosAsync(unpaidDtos);

            foreach (var d in unpaidDtos)
            {
                Assert.Equal(PaymentStatusCodes.Unpaid, d.payment_summary!.payment_status);
                Assert.Equal(PaymentSourceCodes.GroupedInvoice, d.payment_summary.payment_source);
                Assert.False(d.isPaid);
                Assert.True(d.payment_summary.linked_invoice!.is_grouped);
                Assert.Equal(2, d.payment_summary.linked_invoice.linked_bl_count);
            }

            // Step 2: Multi-customer batch has original payment on BL2 (1500) + synthetic batch payment on Invoice (1500)
            // Must NOT double-count to 3000 (PAID)! Invoice has 1500 paid out of 3000 => PARTIALLY_PAID!
            ctx.Payments.AddRange(
                new Payment { Id = 31, DocumentId = bl2.Id, CustomerId = 11, Amount = 1500m, PaymentMethod = "ESPECE", IsDeleted = false },
                new Payment { Id = 32, DocumentId = groupedInvoice.Id, CustomerId = 10, Amount = 1500m, PaymentMethod = "Règlement Facture Groupée", IsDeleted = false }
            );
            await ctx.SaveChangesAsync();

            var partialDtos = new List<DocumentDto> { new DocumentDto(bl1), new DocumentDto(bl2) };
            await service.EnrichDtosAsync(partialDtos);

            Assert.Equal(PaymentStatusCodes.PartiallyPaid, partialDtos[1].payment_summary!.payment_status);
            Assert.Equal(1500, partialDtos[1].payment_summary!.effective_paid);
            Assert.Equal(1500, partialDtos[1].payment_summary!.effective_remaining);
            Assert.Equal(1500, partialDtos[1].payment_summary!.direct_paid);
            Assert.False(partialDtos[1].isPaid);
        }

        [Fact]
        public async Task BouncedInstrument_IsExcludedFromPaidTotals_AndReportedInBouncedAmount()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            var bl = new Document
            {
                Id = 401,
                DocNumber = "BL-26-401",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.NotBilled,
                IsDeleted = false
            };

            var bouncedPayment = new Payment
            {
                Id = 40,
                DocumentId = bl.Id,
                CustomerId = 10,
                Amount = 1000m,
                PaymentMethod = "CHEQUE",
                IsDeleted = false,
                PaymentInstrument = new PaymentInstrument
                {
                    Id = 400,
                    PaymentId = 40,
                    Type = "CHEQUE",
                    InstrumentNumber = "CHQ-999",
                    Bank = "BIAT",
                    BankSettlementStatus = "BOUNCED",
                    IsPaidAtBank = false
                }
            };

            var deletedPayment = new Payment
            {
                Id = 41,
                DocumentId = bl.Id,
                CustomerId = 10,
                Amount = 500m,
                PaymentMethod = "ESPECE",
                IsDeleted = true
            };

            ctx.Documents.Add(bl);
            ctx.Payments.AddRange(bouncedPayment, deletedPayment);
            await ctx.SaveChangesAsync();

            var paymentRepo = new PaymentRepository(ctx);
            var repoTotal = await paymentRepo.GetTotalByDocumentIdAsync(bl.Id);
            Assert.Equal(0m, repoTotal);

            var service = new DocumentPaymentSummaryService(ctx);
            var dto = new DocumentDto(bl);
            await service.EnrichDtosAsync(new List<DocumentDto> { dto });

            Assert.Equal(PaymentStatusCodes.Unpaid, dto.payment_summary!.payment_status);
            Assert.Equal(0, dto.total_paid);
            Assert.Equal(1000, dto.remaining_balance);
            Assert.Equal(1000, dto.payment_summary.bounced_amount);
            Assert.Equal(0, dto.payment_summary.payment_count);
        }

        [Fact]
        public async Task SoftDeletedLinkedInvoice_IsIgnored_AndCreditNotesAndWithholdingTaxReduceNetPayable()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            var rs = new HoldingTax { Id = 50, TaxPercentage = 1.5, TaxValue = 15, Description = "RS 1.5%" };
            var bl = new Document
            {
                Id = 501,
                DocNumber = "BL-26-501",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                WithHoldingTax = true,
                HoldingTaxId = 50,
                HoldingTaxes = rs,
                TotalCreditNotes = 200,
                IsInvoiced = false,
                IsDeleted = false
            };

            var deletedInvoice = new Document
            {
                Id = 502,
                DocNumber = "FAC-26-502-DEL",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                IsDeleted = true,
                DocStatus = DocStatus.Deleted
            };

            ctx.HoldingTaxes.Add(rs);
            ctx.Documents.AddRange(bl, deletedInvoice);
            ctx.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
            {
                ParentDocumentId = bl.Id,
                ChildDocumentId = deletedInvoice.Id
            });
            // Net payable = 1000 - 15 (RS) - 200 (Credit Note) = 785. Payment = 800 (retroactive overpayment after credit note)
            ctx.Payments.Add(new Payment
            {
                Id = 51,
                DocumentId = bl.Id,
                CustomerId = 10,
                Amount = 800m,
                PaymentMethod = "ESPECE",
                IsDeleted = false
            });
            await ctx.SaveChangesAsync();

            var service = new DocumentPaymentSummaryService(ctx);
            var dto = new DocumentDto(bl);
            await service.EnrichDtosAsync(new List<DocumentDto> { dto });

            Assert.Equal(PaymentSourceCodes.Direct, dto.payment_summary!.payment_source);
            Assert.Null(dto.payment_summary.linked_invoice);
            Assert.Equal(PaymentStatusCodes.Paid, dto.payment_summary.payment_status);
            Assert.Equal(800, dto.total_paid);
            Assert.Equal(0, dto.remaining_balance); // Clamped >= 0
        }

        [Fact]
        public async Task PaymentService_BlocksDirectPaymentOnInvoicedBL_AndFixesRecouvrementCalculations()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            var invoicedBl = new Document
            {
                Id = 601,
                DocNumber = "BL-26-601",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.NotBilled,
                IsInvoiced = true,
                IsDeleted = false
            };

            var linkedInvoice = new Document
            {
                Id = 602,
                DocNumber = "FAC-26-602",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.NotBilled,
                IsDeleted = false
            };

            var uninvoicedBl = new Document
            {
                Id = 603,
                DocNumber = "BL-26-603",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.NotBilled,
                IsInvoiced = false,
                IsDeleted = false
            };

            ctx.Documents.AddRange(invoicedBl, linkedInvoice, uninvoicedBl);
            ctx.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
            {
                ParentDocumentId = invoicedBl.Id,
                ChildDocumentId = linkedInvoice.Id
            });
            await ctx.SaveChangesAsync();

            var paymentService = CreatePaymentService(ctx);

            // 1. Direct payment on already-invoiced BL is rejected with invoice reference
            var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => paymentService.CreateAsync(new CreatePaymentDto
            {
                DocumentId = invoicedBl.Id,
                CustomerId = 10,
                Amount = 500m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "ESPECE"
            }, createdById: 1));

            Assert.Contains("FAC-26-602", ex.Message);

            // 2. GetCustomerRecouvrementAsync must exclude invoicedBl (no double-counting with linkedInvoice)
            var recouvrement = await paymentService.GetCustomerRecouvrementAsync(10);
            Assert.DoesNotContain(recouvrement.UnpaidInvoices, i => i.DocumentId == invoicedBl.Id);
            Assert.Contains(recouvrement.UnpaidInvoices, i => i.DocumentId == linkedInvoice.Id);
            Assert.Contains(recouvrement.UnpaidInvoices, i => i.DocumentId == uninvoicedBl.Id);
            Assert.Equal(2000m, recouvrement.TotalUnpaid);

            // 3. CreateRecouvrementPaymentAsync paying 600 on 1000 (>50%) must set PartiallyBilled (NOT Billed!)
            await paymentService.CreateRecouvrementPaymentAsync(new CreateRecouvrementDto
            {
                CustomerId = 10,
                DocumentId = uninvoicedBl.Id,
                Amount = 600m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "ESPECE"
            }, createdById: 1);

            var updatedBl = await ctx.Documents.FindAsync(uninvoicedBl.Id);
            Assert.Equal(BillingStatus.PartiallyBilled, updatedBl!.BillingStatus);

            // Paying remaining 400 marks it Billed
            await paymentService.CreateRecouvrementPaymentAsync(new CreateRecouvrementDto
            {
                CustomerId = 10,
                DocumentId = uninvoicedBl.Id,
                Amount = 400m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "ESPECE"
            }, createdById: 1);

            updatedBl = await ctx.Documents.FindAsync(uninvoicedBl.Id);
            Assert.Equal(BillingStatus.Billed, updatedBl!.BillingStatus);
        }

        [Fact]
        public async Task MultiTenantIsolation_SummaryServiceOnlyReadsActiveTenantContext()
        {
            await using var socoboisCtx = CreateContext(Guid.NewGuid().ToString(), "tenant_socobois");
            await using var otherCtx = CreateContext(Guid.NewGuid().ToString(), "tenant_other");

            await SeedTenantBaseAsync(socoboisCtx);
            await SeedTenantBaseAsync(otherCtx);

            var blSocobois = new Document
            {
                Id = 1,
                DocNumber = "BL-SOC-001",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                IsDeleted = false
            };

            var blOther = new Document
            {
                Id = 1, // Same numeric ID in another tenant schema
                DocNumber = "BL-OTH-001",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                IsDeleted = false
            };

            socoboisCtx.Documents.Add(blSocobois);
            socoboisCtx.Payments.Add(new Payment { Id = 1, DocumentId = 1, CustomerId = 10, Amount = 1000m, PaymentMethod = "ESPECE", IsDeleted = false });
            await socoboisCtx.SaveChangesAsync();

            otherCtx.Documents.Add(blOther);
            await otherCtx.SaveChangesAsync();

            var socoboisService = new DocumentPaymentSummaryService(socoboisCtx);
            var otherService = new DocumentPaymentSummaryService(otherCtx);

            var socoboisDto = new DocumentDto(blSocobois);
            var otherDto = new DocumentDto(blOther);

            await socoboisService.EnrichDtosAsync(new List<DocumentDto> { socoboisDto });
            await otherService.EnrichDtosAsync(new List<DocumentDto> { otherDto });

            Assert.Equal(PaymentStatusCodes.Paid, socoboisDto.payment_summary!.payment_status);
            Assert.Equal(1000, socoboisDto.total_paid);

            Assert.Equal(PaymentStatusCodes.Unpaid, otherDto.payment_summary!.payment_status);
            Assert.Equal(0, otherDto.total_paid);
        }

        [Fact]
        public async Task Finding1_GroupedAndSingleInvoice_ExposesInvoiceCounterpart_RejectsMismatchedCustomer_AndAttributesLedgerCorrectly()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            // 1. Same-customer grouped invoice (Customer #10 owns Invoice & both BLs)
            var sameCustomerInvoice = new Document
            {
                Id = 700,
                DocNumber = "FAC-26-700",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 2000,
                BillingStatus = BillingStatus.NotBilled,
                IsDeleted = false
            };
            var sameBl1 = new Document
            {
                Id = 701,
                DocNumber = "BL-26-701",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                IsInvoiced = true,
                IsDeleted = false
            };
            var sameBl2 = new Document
            {
                Id = 702,
                DocNumber = "BL-26-702",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                IsInvoiced = true,
                IsDeleted = false
            };

            // 2. Multi-customer grouped invoice (Invoice belongs to Client Alpha #10; secondary BL belongs to Client Beta #11)
            var multiCustomerInvoice = new Document
            {
                Id = 710,
                DocNumber = "FAC-26-710",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 3000,
                BillingStatus = BillingStatus.NotBilled,
                IsDeleted = false
            };
            var primaryBl = new Document
            {
                Id = 711,
                DocNumber = "BL-26-711",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                IsInvoiced = true,
                IsDeleted = false
            };
            var secondaryCustomerBl = new Document
            {
                Id = 712,
                DocNumber = "BL-26-712",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 11, // Secondary customer (Client Beta)
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 2000,
                IsInvoiced = true,
                IsDeleted = false
            };

            // 3. Single conversion BL -> Invoice (Parent=BL, Child=Invoice)
            var singleBl = new Document
            {
                Id = 720,
                DocNumber = "BL-26-720",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 11,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 500,
                IsInvoiced = true,
                IsDeleted = false
            };
            var singleInvoice = new Document
            {
                Id = 721,
                DocNumber = "FAC-26-721",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 11,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 500,
                IsDeleted = false
            };

            ctx.Documents.AddRange(
                sameCustomerInvoice, sameBl1, sameBl2,
                multiCustomerInvoice, primaryBl, secondaryCustomerBl,
                singleBl, singleInvoice);

            ctx.DocumentDocumentRelationships.AddRange(
                new DocumentDocumentRelationship { ParentDocumentId = 700, ChildDocumentId = 701 },
                new DocumentDocumentRelationship { ParentDocumentId = 700, ChildDocumentId = 702 },
                new DocumentDocumentRelationship { ParentDocumentId = 710, ChildDocumentId = 711 },
                new DocumentDocumentRelationship { ParentDocumentId = 710, ChildDocumentId = 712 },
                new DocumentDocumentRelationship { ParentDocumentId = 720, ChildDocumentId = 721 }
            );
            await ctx.SaveChangesAsync();

            var summaryService = new DocumentPaymentSummaryService(ctx);
            var dtos = new List<DocumentDto>
            {
                new DocumentDto(sameBl1),
                new DocumentDto(secondaryCustomerBl),
                new DocumentDto(singleBl)
            };
            await summaryService.EnrichDtosAsync(dtos);

            // Same-customer grouped invoice exposes authoritative counterpart
            Assert.Equal(10, dtos[0].payment_summary!.linked_invoice!.counterpart_id);
            Assert.Equal("Client Alpha SARL", dtos[0].payment_summary!.linked_invoice!.counterpart_name);

            // Secondary customer BL in multi-customer grouped invoice exposes INVOICE's counterpart (#10), NOT BL's (#11)
            var multiLinked = dtos[1].payment_summary!.linked_invoice!;
            Assert.Equal(710, multiLinked.id);
            Assert.Equal(10, multiLinked.counterpart_id);
            Assert.Equal("Client Alpha SARL", multiLinked.counterpart_name);

            // Single-converted BL exposes invoice counterpart (#11)
            Assert.Equal(11, dtos[2].payment_summary!.linked_invoice!.counterpart_id);
            Assert.Equal("Client Beta SARL", dtos[2].payment_summary!.linked_invoice!.counterpart_name);

            // Wire up PaymentService with observable IAccountService mock to verify ledger attribution
            var docMerchRepo = new DocumentMerchandiseRepository(ctx);
            var stockRepo = new StockRepository(ctx, docMerchRepo);
            var accountMock = new Mock<IAccountService>();
            var balanceMock = new Mock<IBalanceService>();
            var paymentService = new PaymentService(
                new PaymentRepository(ctx),
                new DocumentRepository(ctx, stockRepo),
                new CounterPartRepository(ctx),
                new AppUserRepository(ctx),
                accountMock.Object,
                balanceMock.Object,
                ctx);

            // Mismatched CustomerId (sending secondary BL customer #11 against Invoice owned by #10) is REJECTED
            var mismatchEx = await Assert.ThrowsAsync<ArgumentException>(() => paymentService.CreateAsync(new CreatePaymentDto
            {
                DocumentId = multiLinked.id,
                CustomerId = 11,
                Amount = 1000m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "ESPECE"
            }, createdById: 1));
            Assert.Contains("FAC-26-710", mismatchEx.Message);

            // Payment initiated from secondary BL using linked_invoice.counterpart_id (#10) succeeds and credits Customer #10's ledger
            var created = await paymentService.CreateAsync(new CreatePaymentDto
            {
                DocumentId = multiLinked.id,
                CustomerId = multiLinked.counterpart_id!.Value,
                Amount = 1000m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "ESPECE"
            }, createdById: 1);

            Assert.Equal(10, created.CustomerId);
            accountMock.Verify(
                a => a.AddLedgerEntryAsync(
                    10,
                    "Payment",
                    1000m,
                    It.IsAny<int?>(),
                    It.IsAny<string>(),
                    false,
                    It.IsAny<DateTime?>()),
                Times.Once);
            accountMock.Verify(
                a => a.AddLedgerEntryAsync(
                    11,
                    It.IsAny<string>(),
                    It.IsAny<decimal>(),
                    It.IsAny<int?>(),
                    It.IsAny<string>(),
                    It.IsAny<bool>(),
                    It.IsAny<DateTime?>()),
                Times.Never);
        }

        [Fact]
        public async Task Finding2_UpdateAsync_OnBouncedPayment_RespectsHoldingTaxes_DoesNotSubtractBouncedAmount_AndCannotSilentlyRevalidate()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            var rs = new HoldingTax { Id = 80, TaxPercentage = 10, TaxValue = 100, Description = "RS 10%" };
            var invoice = new Document
            {
                Id = 800,
                DocNumber = "FAC-26-800",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000, // Net payable = 1000 - 100 (RS) = 900
                WithHoldingTax = true,
                HoldingTaxId = 80,
                HoldingTaxes = rs,
                BillingStatus = BillingStatus.PartiallyBilled,
                IsDeleted = false
            };

            // Valid payment P1 = 500 -> remaining balance = 900 - 500 = 400
            var validPayment = new Payment
            {
                Id = 801,
                DocumentId = 800,
                CustomerId = 10,
                Amount = 500m,
                PaymentMethod = "VIREMENT",
                PaymentDate = DateTime.UtcNow,
                IsDeleted = false
            };

            // Bounced cheque P2 = 500 (excluded from valid paid totals)
            var bouncedPayment = new Payment
            {
                Id = 802,
                DocumentId = 800,
                CustomerId = 10,
                Amount = 500m,
                PaymentMethod = "CHEQUE",
                PaymentDate = DateTime.UtcNow,
                IsDeleted = false,
                PaymentInstrument = new PaymentInstrument
                {
                    Id = 8020,
                    PaymentId = 802,
                    Type = "CHEQUE",
                    InstrumentNumber = "CHQ-BOUNCE-1",
                    Bank = "BIAT",
                    BankSettlementStatus = "BOUNCED",
                    IsPaidAtBank = false
                }
            };

            // Normal pending cheque on another doc to verify existing instrument update lifecycle is preserved
            var invoice2 = new Document
            {
                Id = 810,
                DocNumber = "FAC-26-810",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                BillingStatus = BillingStatus.PartiallyBilled,
                IsDeleted = false
            };
            var pendingCheque = new Payment
            {
                Id = 811,
                DocumentId = 810,
                CustomerId = 10,
                Amount = 400m,
                PaymentMethod = "CHEQUE",
                PaymentDate = DateTime.UtcNow,
                IsDeleted = false,
                PaymentInstrument = new PaymentInstrument
                {
                    Id = 8110,
                    PaymentId = 811,
                    Type = "CHEQUE",
                    InstrumentNumber = "CHQ-PEND-1",
                    Bank = "STB",
                    BankSettlementStatus = "PENDING",
                    IsPaidAtBank = false
                }
            };

            ctx.HoldingTaxes.Add(rs);
            ctx.Documents.AddRange(invoice, invoice2);
            ctx.Payments.AddRange(validPayment, bouncedPayment, pendingCheque);
            await ctx.SaveChangesAsync();

            var docMerchRepo = new DocumentMerchandiseRepository(ctx);
            var stockRepo = new StockRepository(ctx, docMerchRepo);
            var paymentRepo = new PaymentRepository(ctx);
            var accountMock = new Mock<IAccountService>();
            var balanceMock = new Mock<IBalanceService>();
            var paymentService = new PaymentService(
                paymentRepo,
                new DocumentRepository(ctx, stockRepo),
                new CounterPartRepository(ctx),
                new AppUserRepository(ctx),
                accountMock.Object,
                balanceMock.Object,
                ctx);

            // 1. Editing BOUNCED payment to 450 (> 400 remaining after 100 RS and 500 valid paid) MUST FAIL
            //    (Previously subtracted bounced 500 from 500 -> remaining 900, and ignored 100 RS!)
            await Assert.ThrowsAsync<ArgumentException>(() => paymentService.UpdateAsync(new UpdatePaymentDto
            {
                PaymentId = 802,
                DocumentId = 800,
                Amount = 450m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "CHEQUE"
            }, updatedById: 1));

            // 2. Switching a BOUNCED payment's method to ESPECE (trying to silently revalidate it) MUST FAIL
            await Assert.ThrowsAsync<InvalidOperationException>(() => paymentService.UpdateAsync(new UpdatePaymentDto
            {
                PaymentId = 802,
                DocumentId = 800,
                Amount = 300m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "ESPECE"
            }, updatedById: 1));

            // 3. Valid metadata edit on BOUNCED payment preserves BOUNCED status, keeps it excluded from paid totals,
            //    creates no CaisseMovement, and does not rewrite the balanced ledger entry
            await paymentService.UpdateAsync(new UpdatePaymentDto
            {
                PaymentId = 802,
                DocumentId = 800,
                Amount = 300m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "CHEQUE",
                Notes = "Note mise à jour sur chèque impayé",
                InstrumentDetails = new PaymentInstrumentDto
                {
                    InstrumentNumber = "CHQ-BOUNCE-1-UPD",
                    Bank = "BIAT",
                    Owner = "Client Alpha SARL"
                }
            }, updatedById: 1);

            var reloadedBounced = await paymentRepo.GetByIdAsync(802);
            Assert.Equal("BOUNCED", reloadedBounced!.PaymentInstrument!.BankSettlementStatus);
            Assert.False(reloadedBounced.PaymentInstrument.IsPaidAtBank);
            Assert.Equal(500m, await paymentRepo.GetTotalByDocumentIdAsync(800));
            Assert.Equal(BillingStatus.PartiallyBilled, (await ctx.Documents.FindAsync(800))!.BillingStatus);
            Assert.Empty(await ctx.CaisseMovements.Where(c => c.PaymentId == 802).ToListAsync());
            accountMock.Verify(a => a.AddLedgerEntryAsync(It.IsAny<int>(), It.IsAny<string>(), It.IsAny<decimal>(), 802, It.IsAny<string>(), It.IsAny<bool>(), It.IsAny<DateTime?>()), Times.Never);

            // 4. Normal PENDING instrument update continues to work as expected
            await paymentService.UpdateAsync(new UpdatePaymentDto
            {
                PaymentId = 811,
                DocumentId = 810,
                Amount = 1000m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "CHEQUE",
                InstrumentDetails = new PaymentInstrumentDto
                {
                    InstrumentNumber = "CHQ-PEND-1-UPD",
                    Bank = "STB",
                    Owner = "Client Alpha SARL"
                }
            }, updatedById: 1);

            Assert.Equal(1000m, await paymentRepo.GetTotalByDocumentIdAsync(810));
            Assert.Equal(BillingStatus.Billed, (await ctx.Documents.FindAsync(810))!.BillingStatus);
            Assert.Equal("PENDING", (await paymentRepo.GetByIdAsync(811))!.PaymentInstrument!.BankSettlementStatus);
        }

        [Fact]
        public async Task Finding4_CreateRecouvrement_BlocksInvoicedBL_BlocksCustomerMismatch_AndAllowsUnallocatedPayment()
        {
            await using var ctx = CreateContext(Guid.NewGuid().ToString());
            await SeedTenantBaseAsync(ctx);

            var invoicedBl = new Document
            {
                Id = 901,
                DocNumber = "BL-26-901",
                Type = DocumentTypes.customerDeliveryNote,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                IsInvoiced = true,
                IsDeleted = false
            };

            var linkedInvoice = new Document
            {
                Id = 902,
                DocNumber = "FAC-26-902",
                Type = DocumentTypes.customerInvoice,
                CounterPartId = 10,
                SalesSiteId = 1,
                TotalCostNetTTCDoc = 1000,
                IsDeleted = false
            };

            ctx.Documents.AddRange(invoicedBl, linkedInvoice);
            ctx.DocumentDocumentRelationships.Add(new DocumentDocumentRelationship
            {
                ParentDocumentId = linkedInvoice.Id,
                ChildDocumentId = invoicedBl.Id
            });
            await ctx.SaveChangesAsync();

            var paymentService = CreatePaymentService(ctx);

            // 1. Recouvrement targeting an already-invoiced BL is rejected with linked invoice reference
            var invoicedEx = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                paymentService.CreateRecouvrementPaymentAsync(new CreateRecouvrementDto
                {
                    CustomerId = 10,
                    DocumentId = invoicedBl.Id,
                    Amount = 400m,
                    PaymentDate = DateTime.UtcNow,
                    PaymentMethod = "ESPECE"
                }, createdById: 1));
            Assert.Contains("FAC-26-902", invoicedEx.Message);

            // 2. Recouvrement targeting linked invoice under wrong customer (#11 instead of #10) is rejected
            var mismatchEx = await Assert.ThrowsAsync<ArgumentException>(() =>
                paymentService.CreateRecouvrementPaymentAsync(new CreateRecouvrementDto
                {
                    CustomerId = 11,
                    DocumentId = linkedInvoice.Id,
                    Amount = 400m,
                    PaymentDate = DateTime.UtcNow,
                    PaymentMethod = "ESPECE"
                }, createdById: 1));
            Assert.Contains("FAC-26-902", mismatchEx.Message);

            // 3. Legitimate unallocated customer Recouvrement (DocumentId == null) succeeds cleanly
            var unallocated = await paymentService.CreateRecouvrementPaymentAsync(new CreateRecouvrementDto
            {
                CustomerId = 10,
                DocumentId = null,
                Amount = 250m,
                PaymentDate = DateTime.UtcNow,
                PaymentMethod = "ESPECE",
                Notes = "Acompte recouvrement général"
            }, createdById: 1);

            Assert.Null(unallocated.DocumentId);
            Assert.Equal(10, unallocated.CustomerId);
            Assert.Equal(250m, unallocated.Amount);
        }
    }
}
